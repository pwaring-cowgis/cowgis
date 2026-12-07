import {normalize,fetchLayer,filterProperties,cityLink,streetViewLink,validLocation,getJSON} from './data.js';
import {populateZipCodes} from './zipcodes.js';
const config=window.PROPERTY_CONFIG;
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v).toLocaleString('en-US');
const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
const mapIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/></svg>';
let features=[],shown=[],selected=null,refreshing=false,lastRender='';
let dataWarnings=[],savedAt=null;
const zipCache=new Map();
$('cityAppHeader').href=config.cityAppUrl;
$('helpLink').href=new URL('help.html',location.href).href;
function options(){return {city:$('city').checked,hud:$('hud').checked,price:$('price').value,beds:Number($('beds').value),hideContract:$('hideContract').checked,sort:$('sort').value};}
function preview(f){if(!validLocation(f))return '';const {x,y}=f.geometry;const params=new URLSearchParams({f:'image',bbox:[x-.002,y-.0013,x+.002,y+.0013].join(','),bboxSR:'4326',imageSR:'3857',size:'500,220',format:'jpg'});return `${config.basemapUrl}/export?${params}`;}
function field(label,value){return `<div><dt>${esc(label)}</dt><dd>${esc(value||'Not available')}</dd></div>`;}
function parcelField(control){
  const pin=String(control??'').trim();
  if(!pin)return field('Parcel / PIN',null);
  const url='https://ssc.sedgwickcounty.org/propertytax/disclaimer.aspx?returnURL=/propertytax/realproperty.aspx%3fpin%3d'+encodeURIComponent(pin);
  return `<div><dt>Parcel / PIN</dt><dd><a href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="County Appraiser" aria-label="County Appraiser record for parcel ${esc(pin)}">${esc(pin)} ↗</a></dd></div>`;
}
function mapLink(f){const url=new URL('map.html',location.href);url.search=new URL(cityLink(f,config.cityAppUrl)).search;return url.href;}
function reportButton(f,expanded=false){
  const url=new URL('report.html',location.href);url.searchParams.set('property',f.id);url.searchParams.set('address',f.address);if(f.attributes.Control)url.searchParams.set('pin',String(f.attributes.Control));
  const label=expanded?'Create '+(f.type==='hud'?'HUD':'City Real Estate')+' report ↗':'Create report ↗';
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></svg>';
  return '<a class="'+(expanded?'report-text-link':'map-link report-icon')+'" href="'+esc(url.href)+'" target="_blank" rel="noopener" title="Open property report" aria-label="Create '+(f.type==='hud'?'HUD':'City Real Estate')+' report for '+esc(f.address)+'">'+(expanded?esc(label):icon)+'</a>';
}
function cityOfferNotice(f){return f.type==='city'?`<p class="city-offer-notice">No list price for this property, City will review offers. See '<a href="https://www.wichita.gov/260/Process-for-Purchasing-City-Owned-Proper" target="_blank" rel="noopener">How to Purchase City-owned Property</a>' for more information about the process.</p>`:'';}
function details(f){const a=f.attributes;const image=streetViewLink(f,config.googleApiKey);
  return `<div class="details" id="details-${esc(f.id)}"><h4>A look from the street</h4><figure class="streetview">${image?`<img src="${esc(image)}" alt="Google Street View near ${esc(f.address)}" referrerpolicy="strict-origin-when-cross-origin"><figcaption>Google Maps · Street View may show a nearby location and older conditions.</figcaption>`:'<div class="unavailable">'+(config.googleApiKey?'Street View location unavailable.':'Street View needs a Google API key in config.js.')+'</div>'}</figure>
  ${cityOfferNotice(f)}<h4>Public listing notes</h4><p class="notes">${esc(f.notes||'No public notes provided.')}</p><p class="data-note">Cards use structured GIS facts. Public notes may describe more recent renovations or different measurements. Verify discrepancies, pricing, and availability with the listing contact.</p>
  <dl class="fields">${parcelField(a.Control)}${field('ZIP code',a.ZipCode)}${field('Year built',a.YrBuilt)}${field('Zoning',a.Zoning)}${field('Lot area',f.acres?num(f.acres)+' acres':null)}${f.type==='hud'?field('Assessed value (not asking price)',a.AssessedValue?money(a.AssessedValue):null)+field('Listing type',a.PropListType):field('Land use',a.Landuse)+field('Legal description',a.Legal)}${field('Opportunity zone',a.OpportunityZone)}${field('Redevelopment area',a.RedevArea)}</dl>
  <div class="detail-links">${reportButton(f,true)}<a href="${esc(mapLink(f))}" target="_blank" rel="noopener">${mapIcon} Open parcel in City Real Estate ↗</a><a href="tel:3162684237">Contact Real Estate Services</a>${validLocation(f)?`<a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${f.geometry.y},${f.geometry.x}" target="_blank" rel="noopener">Open Google Street View ↗</a>`:''}</div></div>`;
}
function card(f){const src=preview(f);
  const title='<h3 class="address primary-address">'+esc(f.address)+'</h3>'+(f.type==='hud'?'<p class="price sale-price '+(f.price===null?'unknown':'')+'">'+(f.price===null?'Price on request':money(f.price))+'</p>':'');
  return '<article class="property '+f.type+'" data-id="'+esc(f.id)+'"><button type="button" class="visual" data-select="'+esc(f.id)+'" aria-label="Expand '+esc(f.address)+'" aria-expanded="false" aria-controls="propertyDetails">'+(src?'<img src="'+esc(src)+'" alt="" loading="lazy" class="map-preview">':'')+'<span class="preview-pin" aria-hidden="true"></span><span class="preview-label">NEIGHBORHOOD MAP · WICHITA GIS</span></button><div class="card-body"><div class="card-top"><span class="badge"><i class="dot '+f.type+'"></i>'+(f.type==='hud'?'HUD property':'City Real Estate')+'</span><div class="card-actions">'+reportButton(f)+'<a class="map-link" href="'+esc(mapLink(f))+'" target="_blank" rel="noopener" title="Open this parcel in City Real Estate" aria-label="Open '+esc(f.address)+' in City Real Estate">'+mapIcon+'</a></div></div>'+title+(f.contract?'<span class="contract">Under contract</span>':'')+'<div class="facts">'+(f.beds?'<span><b>'+num(f.beds)+'</b> beds</span>':'')+(f.sqft?'<span><b>'+num(f.sqft)+'</b> sqft</span>':'')+(f.acres?'<span><b>'+num(f.acres)+'</b> acres</span>':'')+(!f.beds&&!f.sqft&&!f.acres?'<span>See public listing notes</span>':'')+'</div>'+'<p class="city-line">'+esc(f.attributes.City||'Wichita')+', KS '+esc(f.attributes.ZipCode||'')+'</p>'+cityOfferNotice(f)+'<p class="details-hint" data-select="'+esc(f.id)+'" >Click on Tab to View Property Details</p></div></article>';
}
let detailSignature='';
function renderCards(){
  const signature=JSON.stringify(shown);
  if(signature!==lastRender){
    lastRender=signature;
    const focused=document.activeElement?.dataset?.select;
    $('cards').innerHTML=shown.length?shown.map(card).join(''):'<div class="empty"><h3>'+ (features.length?'No matching properties':'No properties available')+'</h3><p>'+(features.length?'Try another address or adjust your filters.':'Use Retry above to reconnect to Wichita GIS.')+'</p></div>';
    $('cards').querySelectorAll('.map-preview').forEach(img=>img.onerror=()=>img.remove());
    if(focused)[...$('cards').children].find(el=>el.dataset.id===focused)?.querySelector('.visual')?.focus({preventScroll:true});
  }
  for(const article of $('cards').querySelectorAll('.property')){
    const active=article.dataset.id===selected;article.classList.toggle('selected',active);
    article.querySelectorAll('[data-select]').forEach(button=>{if(button.classList.contains('visual')){button.setAttribute('aria-expanded',String(active));button.setAttribute('aria-label',(active?'Collapse ':'Expand ')+shown.find(f=>f.id===article.dataset.id).address);}else button.textContent=active?'Click on Tab for Minimize':'Click on Tab to View Property Details';});
  }
  const f=shown.find(f=>f.id===selected),panel=$('propertyDetails');
  panel.hidden=!f;document.querySelector('.workspace').classList.toggle('has-selection',!!f);
  const next=JSON.stringify(f||null);
  if(next!==detailSignature){
    detailSignature=next;
    panel.innerHTML=f?'<div class="detail-heading"><div><span class="badge">'+(f.type==='hud'?'HUD property':'City Real Estate')+'</span><h2 id="detailTitle">'+esc(f.address)+'</h2></div><button id="closeDetails" type="button" aria-label="Close property details">×</button></div>'+details(f):'';
    if(f){$('closeDetails').onclick=closeDetails;panel.scrollTop=0;panel.querySelectorAll('.streetview img').forEach(img=>img.onerror=()=>{img.closest('figure').innerHTML='<div class="unavailable">Street View image unavailable. Use the Google Street View link below.</div>';});}
  }
}
function centerListing(id){
  requestAnimationFrame(()=>{
    const inventory=document.querySelector('.inventory'),cards=$('cards');
    const article=[...cards.children].find(el=>el.dataset.id===id);if(!article)return;
    cards.style.paddingTop='';cards.style.paddingBottom='';
    const centerDelta=()=>{const item=article.getBoundingClientRect(),pane=inventory.getBoundingClientRect();return item.top+item.height/2-pane.top-inventory.clientTop-inventory.clientHeight/2;};
    const target=inventory.scrollTop+centerDelta();
    const topSpace=Math.max(0,-target),bottomSpace=Math.max(0,target-(inventory.scrollHeight-inventory.clientHeight));
    if(topSpace)cards.style.paddingTop=topSpace+'px';
    if(bottomSpace)cards.style.paddingBottom=(parseFloat(getComputedStyle(cards).paddingBottom)+bottomSpace)+'px';
    inventory.scrollTop+=centerDelta();
  });
}
function closeDetails(){const previous=selected;selected=null;renderCards();[...$('cards').children].find(el=>el.dataset.id===previous)?.querySelector('.visual')?.focus({preventScroll:true});centerListing(previous);}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&selected)closeDetails();});

function render(){shown=filterProperties(features,options());if(selected&&!shown.some(f=>f.id===selected)){selected=null;} $('resultCount').textContent=`${shown.length} properties · ${savedAt?'records '+new Date(savedAt).toLocaleDateString('en-US'):'live inventory'}`;$('cityCount').textContent=features.filter(f=>f.type==='city').length;$('hudCount').textContent=features.filter(f=>f.type==='hud').length;renderCards();}
function select(id){if(!shown.some(f=>f.id===id))return;selected=selected===id?null:id;renderCards();centerListing(id);}
$('cards').onclick=event=>{
  const target=event.target instanceof Element?event.target:null;
  if(!target||target.closest('a'))return;
  const article=target.closest('.property[data-id]');
  if(article&&$('cards').contains(article))select(article.dataset.id);
};
function showNotice(){const messages=dataWarnings.filter(Boolean);$('notice').hidden=!messages.length;$('notice').innerHTML=messages.map(esc).join(' ') + (dataWarnings.length?' <button id="retry" type="button">Retry live data</button>':'');if($('retry'))$('retry').onclick=refresh;}
async function refresh(){if(refreshing)return;refreshing=true;dataWarnings=[];showNotice();
  $('syncStatus').textContent='Checking both REST layers for new and modified properties…';
  const results=await Promise.allSettled(['city','hud'].map(type=>fetchLayer(config.serviceUrl,type)));
  for(let i=0;i<results.length;i++){const type=i===0?'city':'hud',result=results[i];if(result.status==='fulfilled'){features=features.filter(f=>f.type!==type).concat(result.value);}else{dataWarnings.push(`${type==='city'?'City Real Estate':'HUD'} live data unavailable. ${features.some(f=>f.type===type)?'Showing saved records; availability may have changed.':'This source is missing from the results.'}`);console.warn(type,result.reason.message);}}
  if(results.every(r=>r.status==='fulfilled'))savedAt=new Date().toISOString();
  render();
  const enriched=await populateZipCodes(features,config.zipLayerUrl,{cache:zipCache});
  features=enriched.features;
  if(enriched.failed)dataWarnings.push('ZIP-code lookup unavailable. Existing ZIP codes are retained; missing ZIP codes will be retried automatically.');
  refreshing=false;showNotice();render();
  $('syncStatus').textContent=dataWarnings.length?'Live sync incomplete · retrying automatically every minute.':`Live inventory checked ${new Date().toLocaleTimeString('en-US')} · updates every ${Math.round((config.refreshIntervalMs||60000)/1000)} seconds`;
}
for(const id of ['city','hud','price','beds','hideContract','sort'])$(id).onchange=render;
$('filters').onsubmit=e=>e.preventDefault();
$('reset').onclick=()=>{HTMLFormElement.prototype.reset.call($('filters'));selected=null;render();};
async function start(){
  try{const snapshot=await getJSON('properties.json');features=snapshot.features.map(f=>normalize(f,f.type));savedAt=snapshot.fetchedAt;render();dataWarnings=['Showing saved Wichita GIS records while live inventory loads.'];showNotice();}catch{render();}
  await refresh();
}
start();
// Requery every visible minute. Full replacement of each successful source reflects
// modifications, additions and deletions without requiring editor-tracking fields.
const interval=Math.max(15000,Number(config.refreshIntervalMs)||60000);
setInterval(()=>{if(document.visibilityState==='visible')refresh();},interval);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
window.addEventListener('focus',()=>refresh());

