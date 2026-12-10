'use strict';
const SERVICE='https://services5.arcgis.com/lOHEurd1BgncOSk1/arcgis/rest/services/Park_Locator_Data/FeatureServer';
const CITY_LOCATOR='https://gismaps.wichita.gov/ageweb/rest/services/Geocode/AGSComposite/GeocodeServer';
const WORLD_LOCATOR='https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer';
// Change this address to update the feedback recipient.
const FEEDBACK_EMAIL='gisadmins@wichita.gov';
const $=s=>document.querySelector(s);
$('#feedback-link').href=`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Wichita Park Finder Feedback')}`;
const icons={tree:'M12 22v-5M6 17h12l-4-5h3l-5-8-5 8h3l-4 5Z',search:'m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',arrow:'M4 12h16m-6-6 6 6-6 6',pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',locate:'M12 2v3m0 14v3M2 12h3m14 0h3M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',layers:'m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',play:'M4 20V4h12v16M2 20h18M4 5l12 9M11 20l7-7 4 7M7 9v5',walk:'M13 4a1.5 1.5 0 1 0 0-.1M8 22l3-8 3 4 1 4M7 12l3-5h3l3 6h4M11 8l-1 6',dog:'m4 8 1-5 5 4h5l4-4 1 5v8l-4 5H8l-4-5V8ZM8 12h.01M16 12h.01M10 16h4l-2 2-2-2Z',ball:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3v18M6 5c8 4 8 10 0 14M18 5c-8 4-8 10 0 14',water:'M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13ZM8 15c0 2 1 3 3 4',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',trail:'M4 21c12-2 13-6 5-10S10 4 16 3M3 4h3m-1-2v4M19 15h3m-1-2v4'};
icons.filter='M3 5h18M6 12h12M9 19h6M8 3v4M16 10v4M11 17v4';
icons.calendar='M5 3v4M19 3v4M3 9h18M3 5h18v16H3V5ZM7 13h3M14 13h3M7 17h3';
const svg=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]||icons.tree}"></path></svg>`;
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=svg(e.dataset.icon));
const groups=[['Play & sports',[['playground','Playground','play'],['pickle','Pickleball','ball'],['basketball','Basketball','ball'],['tennis','Tennis','ball'],['volleyball','Volleyball','ball'],['Horseshoes','Horseshoes'],['Shuffleboard','Shuffleboard'],['softball','Softball'],['baseball','Baseball'],['football','Football'],['soccer','Soccer'],['discgolf','Disc golf'],['cricket','Cricket'],['lacrosse','Lacrosse'],['rugby','Rugby'],['skatepark','Skate park'],['bmxtrack','BMX track'],['rctrack','RC track']]],['Trails & outdoors',[['WalkingPath','Walking paths','walk'],['bikepath','Bike paths'],['NatureTrail','Nature trails','trail'],['horsepath','Equestrian paths'],['dogpark','Dog park','dog'],['wildlife','Wildlife center'],['NatureCenter','Nature center'],['Gardens','Gardens']]],['Water & adventure',[['SwimingPool','Swimming pool','water'],['fountain','Splash pad','water'],['pondlake','Pond / lake'],['fishing','Fishing'],['CanoeLaunch','Canoe launch']]],['Amenities & gathering',[['parkinglot','Parking'],['restrooms','Restrooms'],['RecCenter','Recreation center'],['CommunityCenter','Community center'],['EnclosedShelter','Enclosed shelter'],['OpenShelter','Open shelter'],['ShadeShelter','Shade shelter'],['gazebo','Gazebo'],['EventCenter','Event center'],['EducationCenter','Education center']]]];
const activities=groups.flatMap(g=>g[1]);
const quick=['playground','WalkingPath','dogpark','pickle','fountain','restrooms'];
const state={parks:[],filtered:[],selected:new Set(),match:'all',origin:null,radius:2,sort:'name',pick:false,active:null};
let map,markers,boundaries,originLayers,street,satellite,toastTimer,searchSequence=0,savedParkView=null;
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=value=>String(value??'').trim();
const has=(p,key)=>text(p.properties[key])==='1';
const safeUrl=value=>{try{const u=new URL(text(value));return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
const miles=(a,b)=>{const r=Math.PI/180,dlat=(b[0]-a[0])*r,dlon=(b[1]-a[1])*r,v=Math.sin(dlat/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dlon/2)**2;return 3958.7613*2*Math.atan2(Math.sqrt(v),Math.sqrt(Math.max(0,1-v)))};
function notify(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,6500)}
async function fetchJSON(url,timeout=15000){const response=await fetch(url,{signal:AbortSignal.timeout(timeout)});if(!response.ok)throw Error(`Service returned ${response.status}`);const data=await response.json();if(data.error)throw Error(data.error.message||'Service unavailable');return data}
function initMap(){
  if(!window.L){$('#map').innerHTML='<div class="empty"><h3>The map could not load</h3><p>Check your connection and reload. You can still browse parks in the list.</p></div>';return}
  map=L.map('map',{zoomControl:false,center:[37.688,-97.345],zoom:12,minZoom:3,maxZoom:23});
  map.attributionControl.setPrefix(false);
  const basemapService='https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/';
  // Wichita cache level 0 is standard Web Mercator zoom 1; x/y retain the standard tile grid.
  const tileOptions={zoomOffset:-1,minZoom:1,maxZoom:23,maxNativeZoom:23,noWrap:true,attribution:'Basemap data: City of Wichita'};
  street=L.tileLayer(basemapService+'Non_Aerial_Basemap/MapServer/tile/{z}/{y}/{x}',{...tileOptions,className:'wichita-street'}).addTo(map);
  const aerialOverview=L.tileLayer(basemapService+'Non_Aerial_Basemap/MapServer/tile/{z}/{y}/{x}',{...tileOptions,maxZoom:13,className:'wichita-street'});
  const imagery=L.tileLayer(basemapService+'Aerials_Current/MapServer/tile/{z}/{y}/{x}',{...tileOptions,minZoom:14});
  map.createPane('aerialLabels');map.getPane('aerialLabels').style.zIndex=450;map.getPane('aerialLabels').style.pointerEvents='none';
  const labels=L.tileLayer(basemapService+'Aerial_Labels/MapServer/tile/{z}/{y}/{x}',{...tileOptions,minZoom:14,pane:'aerialLabels'});
  satellite=L.layerGroup([aerialOverview,imagery,labels]);
  L.control.zoom({position:'bottomright'}).addTo(map);markers=L.layerGroup().addTo(map);boundaries=L.layerGroup().addTo(map);originLayers=L.layerGroup().addTo(map);
  map.on('click',e=>{if(state.pick){setPick(false);setOrigin([e.latlng.lat,e.latlng.lng],'Selected map location')}});
}
function filterUI(){
  if(!$('#quick-filters').children.length)$('#quick-filters').innerHTML=quick.map(key=>{const a=activities.find(a=>a[0]===key);return `<button class="chip" data-filter="${key}" aria-pressed="false">${svg(a[2])}${a[1]}</button>`}).join('');
  if(!$('#filter-grid').children.length)$('#filter-grid').innerHTML=groups.map(([name,items])=>`<section class="filter-group"><h3>${name}</h3><div class="filter-options">${items.map(([key,label])=>`<label><input type="checkbox" data-filter="${key}"> ${label}</label>`).join('')}</div></section>`).join('');
  document.querySelectorAll('[data-filter]').forEach(el=>{if(el.tagName==='INPUT')el.checked=state.selected.has(el.dataset.filter);else el.setAttribute('aria-pressed',String(state.selected.has(el.dataset.filter)))});
  $('#filter-count').textContent=state.selected.size?`(${state.selected.size})`:'';
  $('#tab-filter-count').textContent=state.selected.size;$('#tab-filter-count').hidden=!state.selected.size;
  const extra=[...state.selected].filter(key=>!quick.includes(key));
  $('#active-filters').textContent=extra.length?extra.map(key=>activities.find(a=>a[0]===key)[1]).join(' · '):'';
}
function render(){
  const listScroll=$('#results').scrollTop;
  const selected=[...state.selected];
  state.filtered=state.parks.map(p=>({...p,distance:state.origin?miles(state.origin.coords,p.coords):null})).filter(p=>{
    const match=!selected.length||(state.match==='all'?selected.every(k=>has(p,k)):selected.some(k=>has(p,k)));
    return match&&(!state.origin||state.radius===Infinity||p.distance<=state.radius);
  }).sort((a,b)=>state.sort==='distance'&&state.origin?a.distance-b.distance:a.properties.name.localeCompare(b.properties.name));
  if(!state.filtered.some(p=>p.id===state.active)){state.active=null;savedParkView=null;}
  $('#result-count').textContent=`${state.filtered.length} park${state.filtered.length===1?'':'s'} to explore`;
  $('#result-description').textContent=state.origin?`${state.radius===Infinity?'Any distance':`Within ${state.radius} mile${state.radius===1?'':'s'}`} · ${selected.length?`${state.match==='all'?'All':'Any'} selected activities`:'All activities'}`:selected.length?`Matching ${state.match==='all'?'all':'any'} selected activities`:'A little something for everyone';
  $('#distance-note').textContent=state.origin?'Straight-line distance to park points; travel distance will vary.':'Choose a location to find your nearest parks.';
  if(!state.filtered.length){$('#results').innerHTML='<div class="empty">'+svg('tree')+'<h3>A little farther afield?</h3><p>No parks match these choices. Try a larger distance or fewer activities.</p><button class="primary" id="empty-clear">Clear activities</button></div>'}
  else $('#results').innerHTML=state.filtered.map(p=>{
    const tags=activities.filter(([k])=>has(p,k)),expanded=state.active===p.id;
    return `<article class="park-entry ${expanded?'selected':''}"><button id="park-heading-${p.id}" class="park-card" data-park="${escapeHTML(p.id)}" aria-expanded="${expanded}" aria-controls="park-details-${p.id}"><span class="card-top"><span class="card-title"><span class="park-name">${escapeHTML(p.properties.name)}</span><span class="park-type">${escapeHTML(text(p.properties.Type)||'Wichita park')}</span></span>${p.distance!==null?`<span class="card-distance">${p.distance<.1?'< 0.1':p.distance.toFixed(1)} mi</span>`:''}<span class="card-chevron" aria-hidden="true">${expanded?'−':'+'}</span></span><span class="card-address">${escapeHTML(text(p.properties.Address)||'Wichita, Kansas')}</span>${!expanded?`<span class="card-tags">${tags.slice(0,3).map(a=>`<span>${a[1]}</span>`).join('')}${tags.length>3?`<span>+${tags.length-3} more</span>`:''}</span>`:''}</button><div id="park-details-${p.id}" class="park-inline-details" role="region" aria-labelledby="park-heading-${p.id}" ${expanded?'':'hidden'}>${expanded?parkDetails(p):''}</div></article>`;
  }).join('');
  $('#results').scrollTop=listScroll;
  $('#results').querySelectorAll('.detail-image').forEach(img=>img.addEventListener('error',()=>img.remove()));
  $('#filter-result-count').textContent=`(${state.filtered.length})`;
  renderMap();
}
function renderMap(){
  if(!map)return;markers.clearLayers();boundaries.clearLayers();
  for(const [i,p] of state.filtered.entries()){
    if(p.polygon)L.geoJSON(p.polygon,{interactive:false,style:{color:state.active===p.id?'#234f3a':'#799c4c',weight:state.active===p.id?3:1,fillColor:'#98b864',fillOpacity:state.active===p.id?.36:.24}}).addTo(boundaries);
    L.marker(p.coords,{icon:L.divIcon({className:`park-marker ${state.active===p.id?'selected':''}`,html:state.origin?String(i+1):svg('tree'),iconSize:[25,25],iconAnchor:[12,12]}),title:p.properties.name,keyboard:true}).on('click',()=>{if(state.pick){setPick(false);setOrigin(p.coords,p.properties.name)}else showPark(p.id)}).addTo(markers);
  }
  originLayers.clearLayers();
  if(state.origin){L.marker(state.origin.coords,{icon:L.divIcon({className:'origin-marker',iconSize:[16,16],iconAnchor:[8,8]}),title:state.origin.label,interactive:false}).addTo(originLayers);if(state.radius!==Infinity)L.circle(state.origin.coords,{radius:state.radius*1609.344,color:'#668cb0',weight:1,dashArray:'5 6',fillOpacity:.035,interactive:false}).addTo(originLayers)}
}
function fitParks(){if(!map)return;const coords=state.filtered.map(p=>p.coords);if(state.origin)coords.push(state.origin.coords);if(coords.length){const bounds=L.latLngBounds(coords).pad(.12);map.fitBounds(bounds,{maxZoom:14,padding:[35,65]})}else if(state.origin)map.setView(state.origin.coords,12)}
function setOrigin(coords,label){state.active=null;savedParkView=null;state.origin={coords,label};state.sort='distance';$('#sort').value='distance';$('#origin-row').hidden=false;$('#origin-label').textContent=label;$('#search').value='';$('#suggestions').hidden=true;render();fitParks()}
function setPick(value){if(!map&&value){notify('The map is unavailable. Please use address search.');return}state.pick=value;$('#map-instruction').hidden=!value;$('#pick').setAttribute('aria-pressed',String(value));if(map)map.getContainer().style.cursor=value?'crosshair':'';if(value&&innerWidth<=760){$('.explorer').classList.add('map-visible');$('#mobile-toggle').textContent='Show park list';setTimeout(()=>map.invalidateSize(),0)}}
function parkDetails(p){
  const props=p.properties,tags=activities.filter(([k])=>has(p,k));
  const origin=state.origin?`&origin=${encodeURIComponent(state.origin.coords.join(','))}`:'';
  const directions=`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.coords.join(','))}${origin}`;
  const url=safeUrl(props.phone),photo=safeUrl(props.Image1);
  return `<div class="inline-info">${text(props.Hours)?`<p><strong>Hours</strong><span>${escapeHTML(props.Hours)}</span></p>`:''}${p.distance!=null?`<p><strong>Distance</strong><span>${p.distance.toFixed(1)} miles from ${escapeHTML(state.origin.label)}</span></p>`:''}<h3>Activities & amenities</h3><div class="detail-tags">${tags.map(a=>`<span>${a[1]}</span>`).join('')||'<span>Amenities not listed</span>'}</div>${photo?`<img class="detail-image" src="${escapeHTML(photo)}" alt="${escapeHTML(props.name)}" loading="lazy" referrerpolicy="no-referrer">`:''}<div class="detail-actions"><a class="primary" target="_blank" rel="noopener" href="${escapeHTML(directions)}">Get directions ↗</a>${url?`<a class="secondary" target="_blank" rel="noopener" href="${escapeHTML(url)}">Park website ↗</a>`:''}<button class="secondary" data-near-park="${escapeHTML(p.id)}">Find parks near here</button></div><p class="detail-note">Park details provided by the City of Wichita. Distances are straight-line estimates to the mapped park point.</p><button class="collapse-details" data-collapse-park="${escapeHTML(p.id)}">Close details ↑</button></div>`;
}
function showPark(id){
  const p=state.filtered.find(p=>p.id===id);if(!p)return;
  const closing=state.active===id;
  if(map)map.stop();
  if(closing){
    state.active=null;const previous=savedParkView;savedParkView=null;render();
    if(map&&previous){if(map.hasLayer(satellite)!==previous.aerial)setBasemap(previous.aerial);map.setView(previous.center,previous.zoom,{animate:false})}
  }else{
    if(map&&!savedParkView)savedParkView={center:map.getCenter(),zoom:map.getZoom(),aerial:map.hasLayer(satellite)};
    state.active=id;if(innerWidth<=760){$('.explorer').classList.remove('map-visible');$('#mobile-toggle').textContent='Show map'}setPanel('parks');render();
    if(map){const bounds=p.polygon?L.geoJSON(p.polygon).getBounds():null;if(bounds?.isValid())map.fitBounds(bounds.pad(.12),{padding:[35,40],maxZoom:17,animate:false});else map.setView(p.coords,16,{animate:false})}
  }
  const heading=document.getElementById('park-heading-'+id);
  if(heading){heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'})}
}
async function loadData(){
  try{
    const query='/query?where=1%3D1&outFields=*&outSR=4326&f=geojson&resultRecordCount=2000';
    const [areas,points]=await Promise.all([fetchJSON(SERVICE+'/0'+query),fetchJSON(SERVICE+'/1'+query)]);
    if(!Array.isArray(areas.features)||!Array.isArray(points.features))throw Error('Invalid park response');
    if(areas.exceededTransferLimit||points.exceededTransferLimit)throw Error('Park data exceeds the supported record limit');
    const polygons=new Map(areas.features.filter(f=>text(f.properties.facilityid)).map(f=>[text(f.properties.facilityid),f]));
    const namedPolygons=new Map(areas.features.map(f=>[text(f.properties.name).toLowerCase(),f]));
    state.parks=points.features.filter(f=>f.geometry?.type==='Point'&&f.geometry.coordinates.every(Number.isFinite)).map(f=>{const polygon=polygons.get(text(f.properties.facilityid))||namedPolygons.get(text(f.properties.name).toLowerCase());return{id:String(f.properties.OBJECTID),properties:polygon?polygon.properties:f.properties,coords:[f.geometry.coordinates[1],f.geometry.coordinates[0]],polygon}}).filter(p=>text(p.properties.name));
    if(!state.parks.length)throw Error('No parks returned');
    $('#data-status').textContent='Live City of Wichita data';render();if(innerWidth<=760&&map&&!state.origin)map.setView([37.688,-97.345],11,{animate:false});else fitParks();
  }catch(error){console.error('Park data could not load',error);$('#result-count').textContent='Parks are temporarily unavailable';$('#data-status').textContent='Connection unavailable';$('#results').innerHTML='<div class="empty"><h3>Let’s reconnect.</h3><p>We couldn’t reach the City of Wichita park service. Check your connection and try again.</p><button class="primary" id="retry">Try again</button></div>';$('#retry').onclick=()=>{$('#results').innerHTML='<div class="loading"><span class="spinner"></span>Connecting…</div>';loadData()}}
}
function showParkSuggestions(query){
  const matches=state.parks.filter(p=>p.properties.name.toLowerCase().includes(query.toLowerCase())).slice(0,6);
  $('#suggestions').innerHTML=matches.map(p=>`<button type="button" data-suggestion="${escapeHTML(p.id)}">${svg('tree')} ${escapeHTML(p.properties.name)} <small>· Park</small></button>`).join('')+`<button type="button" id="address-suggestion">${svg('search')} Search address or place: ${escapeHTML(query)}</button>`;
  $('#suggestions').hidden=false;
}
async function searchLocation(){
  const query=text($('#search').value);if(!query)return;const sequence=++searchSequence;
  const exact=state.parks.find(p=>p.properties.name.toLowerCase()===query.toLowerCase());
  if(exact){setOrigin(exact.coords,exact.properties.name);return}
  const submit=$('#search-form button');submit.disabled=true;$('#suggestions').innerHTML='<div class="loading">Searching locations…</div>';$('#suggestions').hidden=false;
  const params=new URLSearchParams({SingleLine:query,f:'json',outSR:'4326',maxLocations:'5',location:JSON.stringify({x:-97.3375,y:37.6872,spatialReference:{wkid:4326}})});
  try{
    let result,source='city';
    try{result=await fetchJSON(`${CITY_LOCATOR}/findAddressCandidates?${params}`,4500);if(!result.candidates?.length)throw Error('No local matches')}catch{source='esri';params.set('SingleLine',/wichita|kansas|\bks\b/i.test(query)?query:`${query}, Wichita, Kansas`);params.set('sourceCountry','USA');result=await fetchJSON(`${WORLD_LOCATOR}/findAddressCandidates?${params}`,10000)}
    if(sequence!==searchSequence)return;
    const seenAddresses=new Set();
    const candidates=(result.candidates||[]).filter(c=>{const key=text(c.address).toLowerCase();if(!Number.isFinite(c.location?.x)||!Number.isFinite(c.location?.y)||seenAddresses.has(key))return false;seenAddresses.add(key);return true});
    const parks=state.parks.filter(p=>p.properties.name.toLowerCase().includes(query.toLowerCase())).slice(0,4);
    $('#suggestions').innerHTML=parks.map(p=>`<button type="button" data-suggestion="${escapeHTML(p.id)}">${svg('tree')} ${escapeHTML(p.properties.name)} <small>· Park</small></button>`).join('')+candidates.map((c,i)=>`<button type="button" data-address="${i}">${svg('pin')} ${escapeHTML(c.address)}</button>`).join('');
    if(!candidates.length&&!parks.length)$('#suggestions').innerHTML='<div class="empty">No locations found. Try a full street address in Wichita.</div>';
    $('#suggestions').querySelectorAll('[data-address]').forEach(b=>b.onclick=()=>{const c=candidates[Number(b.dataset.address)];setOrigin([c.location.y,c.location.x],c.address)});
    if(source==='esri')notify('Address results provided by Esri; the city address service did not return a match.');
  }catch(error){if(sequence===searchSequence){$('#suggestions').hidden=true;notify('Address search is unavailable. Try a park name, your location, or a point on the map.')}}finally{if(sequence===searchSequence)submit.disabled=false}
}
$('#search-form').addEventListener('submit',e=>{e.preventDefault();searchLocation()});
$('#search').addEventListener('input',()=>{searchSequence++;$('#search-form button').disabled=false;const q=text($('#search').value);if(q.length>=2)showParkSuggestions(q);else $('#suggestions').hidden=true});
$('#suggestions').addEventListener('click',e=>{const b=e.target.closest('[data-suggestion]');if(b){const p=state.parks.find(p=>p.id===b.dataset.suggestion);setOrigin(p.coords,p.properties.name)}if(e.target.closest('#address-suggestion'))searchLocation()});
document.addEventListener('click',e=>{
  const f=e.target.closest('[data-filter]');if(f){const key=f.dataset.filter;if(state.selected.has(key))state.selected.delete(key);else state.selected.add(key);filterUI();render()}
  const park=e.target.closest('[data-park]');if(park)showPark(park.dataset.park);
  const collapse=e.target.closest('[data-collapse-park]');if(collapse)showPark(collapse.dataset.collapsePark);
  const near=e.target.closest('[data-near-park]');if(near){const p=state.parks.find(p=>p.id===near.dataset.nearPark);if(p)setOrigin(p.coords,p.properties.name)}
  if(!e.target.closest('.search-panel'))$('#suggestions').hidden=true;
  if(e.target.closest('#empty-clear')){state.selected.clear();filterUI();render()}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#suggestions').hidden=true;setPick(false)}});
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));
$('#all-filters').onclick=()=>$('#filter-grid').scrollIntoView({block:'start',behavior:'smooth'});
document.querySelectorAll('[name=match]').forEach(r=>r.onchange=()=>{state.match=r.value;render()});
$('#clear-filters').onclick=()=>{state.selected.clear();filterUI();render()};
$('#radius').onchange=e=>{state.radius=e.target.value==='all'?Infinity:Number(e.target.value);render();fitParks()};
$('#sort').onchange=e=>{if(e.target.value==='distance'&&!state.origin){notify('Choose an address, your location, or a point on the map to sort by distance.');e.target.value='name';return}state.sort=e.target.value;render()};
$('#clear-origin').onclick=()=>{searchSequence++;state.origin=null;state.active=null;savedParkView=null;state.sort='name';$('#sort').value='name';$('#origin-row').hidden=true;$('#search').value='';render();fitParks()};
$('#pick').onclick=()=>setPick(!state.pick);$('#cancel-pick').onclick=()=>setPick(false);
$('#locate').onclick=()=>{if(!navigator.geolocation){notify('Your browser does not support location. Please use address search.');return}const button=$('#locate');button.disabled=true;navigator.geolocation.getCurrentPosition(pos=>{button.disabled=false;setOrigin([pos.coords.latitude,pos.coords.longitude],'My current location')},error=>{button.disabled=false;notify(error.code===1?'Location permission was declined. You can search an address or choose a point on the map.':'Your location could not be determined. Try an address or a point on the map.')},{enableHighAccuracy:true,timeout:12000,maximumAge:60000})};
$('#fit').onclick=fitParks;
function setBasemap(aerial){if(!map)return;if(aerial){map.removeLayer(street);satellite.addTo(map);$('#basemap').innerHTML=svg('layers')+' Non-aerial';$('#basemap').setAttribute('aria-label','Switch to Wichita non-aerial basemap');$('#basemap').title='Aerial mode: non-aerial tiles at wider zooms, aerial imagery with labels when closer.'}else{map.removeLayer(satellite);street.addTo(map);$('#basemap').innerHTML=svg('layers')+' Aerial + labels';$('#basemap').setAttribute('aria-label','Switch to Wichita aerial imagery with labels');$('#basemap').title='Use aerial imagery and labels when zoomed in, with non-aerial tiles for wider views.'}}
$('#basemap').onclick=()=>{if(!map){notify('The map is currently unavailable.');return}setBasemap(map.hasLayer(street))};
$('#reset').onclick=()=>{searchSequence++;state.origin=null;state.selected.clear();state.radius=2;state.sort='name';state.match='all';state.active=null;savedParkView=null;$('#sort').value='name';$('#radius').value='2';$('#origin-row').hidden=true;$('#search').value='';$('#suggestions').hidden=true;$('#search-form button').disabled=false;document.querySelector('[name=match][value=all]').checked=true;setPick(false);filterUI();render();fitParks()};
$('#mobile-toggle').onclick=()=>{if($('.explorer').classList.contains('map-visible'))setPanel('parks');else{setPanel('parks');$('.explorer').classList.add('map-visible');$('#mobile-toggle').textContent='Show park list';if(map)setTimeout(()=>map.invalidateSize(),0)}};
initMap();filterUI();loadData();

function setPanel(name,focus=false){
  const tabs=[...document.querySelectorAll('.tool-tab')];
  tabs.forEach(tab=>{const selected=tab.dataset.panel===name;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!selected;if(selected&&focus)tab.focus()});
  if(innerWidth<=760){$('.explorer').classList.remove('map-visible');$('#mobile-toggle').textContent='Show map'}
  if(map)setTimeout(()=>map.invalidateSize(),0);
}
$('.tool-tabs').addEventListener('click',e=>{const tab=e.target.closest('[data-panel]');if(tab)setPanel(tab.dataset.panel)});
$('.tool-tabs').addEventListener('keydown',e=>{const tabs=[...document.querySelectorAll('.tool-tab')],current=tabs.indexOf(document.activeElement);let next;if(e.key==='ArrowDown'||e.key==='ArrowRight')next=(current+1)%tabs.length;else if(e.key==='ArrowUp'||e.key==='ArrowLeft')next=(current+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;if(next!==undefined){e.preventDefault();setPanel(tabs[next].dataset.panel,true)}});
document.querySelectorAll('[data-show-panel]').forEach(button=>button.onclick=()=>setPanel(button.dataset.showPanel));
document.querySelectorAll('[data-program-keyword]').forEach(button=>button.onclick=()=>{$('#program-keyword').value=button.dataset.programKeyword;updateProgramLink();$('#program-keyword').focus()});
function updateProgramLink(){const keyword=$('#program-keyword').value.trim();const params=new URLSearchParams({module:'AR',keyword,keywordoption:'Match One',display:'Detail',Action:'Start',arwebsearch_buttonsearch:'yes'});$('#program-link').href='https://kswichitaweb.myvscloud.com/webtrac/web/search.html?'+params.toString()}
$('#program-keyword').addEventListener('input',updateProgramLink);
$('#program-link').addEventListener('click',e=>{const input=$('#program-keyword');input.value=input.value.trim();if(!input.value){e.preventDefault();input.reportValidity()}else updateProgramLink()});
$('#program-form').addEventListener('submit',e=>{e.preventDefault();if($('#program-keyword').reportValidity())$('#program-link').click()});
updateProgramLink();

