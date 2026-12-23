'use strict';
const $ = id => document.getElementById(id);
const config = window.TRANSIT_CONFIG || {};
const locator = 'https://gismaps.wichita.gov/ageweb/rest/services/Geocode/AGSComposite/GeocodeServer';
const defaults = {home:'', work:'', favorites:[], recent:[]};
let store = structuredClone(defaults);
try { store = {...defaults, ...JSON.parse(localStorage.getItem('wichita-transit-places') || '{}')}; } catch {}
function persist() { try { localStorage.setItem('wichita-transit-places', JSON.stringify(store)); } catch { $('status').textContent = 'Unable to save on this device.'; } }
let activeField = 'from';
let origin = ''; let destination = ''; let pickerView; let selectedPoint; let timer; let requestId = 0;
const wichita = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function parts(date) { return Object.fromEntries(wichita.formatToParts(date).map(p => [p.type,p.value])); }
const now = parts(new Date()); $('date').value = `${now.year}-${now.month}-${now.day}`; $('time').value = `${now.hour}:${now.minute}`;
function timestamp() {
    const local = $('date').value + 'T' + $('time').value;
    const utc = Date.parse(local + 'Z');
    for (const offset of [5, 6]) {
        const instant = utc + offset * 3600000; const p = parts(new Date(instant));
        if (`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` === local) return Math.floor(instant / 1000);
    }
    throw new Error('Select a valid Wichita departure date and time.');
}
function locationValue(value) { const v = value.trim(); return /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(v) || /wichita|,\s*[A-Z]{2}\b/i.test(v) ? v : `${v}, Wichita, KS`; }
function valid() { if (!origin || !destination) { $('status').textContent = 'Choose a starting location and destination.'; selectTab('plan'); return false; } return $('trip').reportValidity(); }
function directionsLink() { return `https://www.google.com/maps/dir/${encodeURIComponent(locationValue(origin))}/${encodeURIComponent(locationValue(destination))}/data=!4m6!4m5!2m3!6e0!7e2!8j${timestamp()}!3e3?travelmode=transit`; }
function selectTab(id) { document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== id; }); document.querySelectorAll('[data-tab]').forEach(el => { if (el.dataset.tab === id) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); }); $('panel').scrollTop = 0; }
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => selectTab(b.dataset.tab)));
function updateLocations() { $('from').textContent = origin || 'Choose starting location'; $('to').textContent = destination || 'Choose destination'; $('summary').textContent = origin && destination ? `${origin} → ${destination} · ${$('date').value} ${$('time').value} (Wichita time)` : 'Choose your starting point and destination to plan a trip.'; }
function addRecent(value) { store.recent = [value,...store.recent.filter(x => x !== value)].slice(0,10); persist(); }
function choose(value) { value = value.trim(); if (!value) return; if (activeField === 'from') origin = value; else destination = value; addRecent(value); updateLocations(); $('search').close(); }
function button(text, handler) { const b = document.createElement('button'); b.type='button'; b.textContent=text; b.onclick=handler; return b; }
function renderQuick() {
    const box = $('quick'); box.replaceChildren();
    for (const [label,value] of [['Home',store.home],['Work',store.work],...store.favorites.map(v=>['Favorite',v]),...store.recent.map(v=>['Recent',v])]) if (value) box.append(button(`${label}: ${value}`,()=>choose(value)));
    if (!box.childElementCount) box.textContent = 'No saved or recent places yet.';
}
function openSearch(field) { activeField=field; $('search-title').textContent = field === 'from' ? 'Starting location' : 'Destination'; $('query').value=''; $('suggestions').replaceChildren(); $('suggest-status').textContent=''; renderQuick(); $('search').showModal(); $('query').focus(); }
$('from').onclick=()=>openSearch('from'); $('to').onclick=()=>openSearch('to'); $('close-search').onclick=()=>$('search').close();
$('use-text').onclick=()=>choose($('query').value);
$('query').addEventListener('input', () => {
    clearTimeout(timer); const query=$('query').value.trim(); const id=++requestId; $('suggestions').replaceChildren();
    if (query.length < 3) { $('suggest-status').textContent='Enter at least 3 characters for address suggestions.'; return; }
    timer=setTimeout(async()=>{ try {
        const params=new URLSearchParams({text:query, f:'json',maxSuggestions:'6'});
        const response=await fetch(`${locator}/suggest?${params}`,{credentials:'omit',redirect:'error'}); if (!response.ok) throw Error('Locator unavailable');
        const data=await response.json(); if(data.error) throw Error(data.error.message); if(id!==requestId)return;
        const suggestions=data.suggestions || []; $('suggest-status').textContent=suggestions.length ? 'Address suggestions' : 'No suggestions. You can use the entered location.';
        for(const item of suggestions) $('suggestions').append(button(item.text,()=>choose(item.text)));
    } catch { if(id===requestId) $('suggest-status').textContent='Address suggestions unavailable. Use the entered location or choose on the map.'; } }, 350);
});
$('gps').onclick=()=>{ if(!navigator.geolocation){$('suggest-status').textContent='Location unavailable.';return;} $('suggest-status').textContent='Requesting location…'; navigator.geolocation.getCurrentPosition(p=>choose(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`),()=>{$('suggest-status').textContent='Location denied or unavailable.';},{timeout:12000}); };
$('swap').onclick=()=>{[origin,destination]=[destination,origin];updateLocations();};
$('date').onchange=updateLocations; $('time').onchange=updateLocations;
function showMap(mode, parameters) { const key=(config.embedKey || '').trim(); if(!key || key==='YOUR_MAPS_EMBED_API_KEY') { $('map').hidden=true; $('map-message').hidden=false; $('map-message').textContent='Add your existing Maps Embed API key in config.js to display the map.'; return false; } $('map').src=`https://www.google.com/maps/embed/v1/${mode}?${new URLSearchParams({key,...parameters})}`; $('map').hidden=false; $('map-message').hidden=true; return true; }
showMap('view',{center:'37.69285,-97.33901',zoom:'12'});
$('trip').onsubmit=e=>{e.preventDefault();if(!valid())return;showMap('directions',{origin:locationValue(origin),destination:locationValue(destination),mode:'transit'}); addRecent(origin);addRecent(destination);updateLocations();$('status').textContent='Map requested. Google controls the embedded departure time.';};
$('open-google').onclick=()=>{if(!valid())return;try{window.open(directionsLink(),'_blank','noopener');}catch(e){$('status').textContent=e.message;selectTab('plan');}};
function renderSaved() { const box=$('saved-list');box.replaceChildren(); for(const [label,value] of [['Home',store.home],['Work',store.work],...store.favorites.map(v=>['Favorite',v])]) {if(!value)continue;const row=document.createElement('div');row.className='saved-row';const txt=document.createElement('span');txt.textContent=`${label}: ${value}`;row.append(txt,button('Remove',()=>{if(label==='Home')store.home='';else if(label==='Work')store.work='';else store.favorites=store.favorites.filter(x=>x!==value);persist();renderSaved();}));box.append(row);} for(const [label,fn] of [['Set Home',v=>store.home=v],['Set Work',v=>store.work=v],['Add favorite',v=>{if(!store.favorites.includes(v))store.favorites.push(v);}]] ) box.append(button(label,()=>{const v=prompt('Enter an address, business name, or coordinates:');if(v?.trim()){fn(v.trim());persist();renderSaved();}})); }
$('clear-recent').onclick=()=>{store.recent=[];persist();renderSaved();}; $('clear-saved').onclick=()=>{store.home='';store.work='';store.favorites=[];persist();renderSaved();};renderSaved();
const theme=$('theme'), media=matchMedia('(prefers-color-scheme: dark)'); try{theme.value=localStorage.getItem('transit-theme')||'system';}catch{} function applyTheme(){document.documentElement.dataset.theme=theme.value==='system'?(media.matches?'dark':'light'):theme.value;}theme.onchange=()=>{try{localStorage.setItem('transit-theme',theme.value);}catch{}applyTheme();};media.addEventListener('change',applyTheme);applyTheme();
if(config.ticketUrl && /^https:\/\//i.test(config.ticketUrl)) {$('ticket-link').href=config.ticketUrl;$('ticket-link').hidden=false;}
$('choose-map').onclick=()=>{ $('picker').showModal(); if(pickerView){pickerView.resize();return;} if(typeof require!=='function'){$('picker-status').textContent='City map unavailable. Enter a location instead.';return;} require(['esri/Map','esri/views/MapView','esri/layers/TileLayer','esri/Graphic'],(Map,MapView,TileLayer,Graphic)=>{pickerView=new MapView({container:'city-map',map:new Map({layers:[new TileLayer({url:'https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/Non_Aerial_Basemap/MapServer'})]}),center:[-97.339,37.69285],zoom:12});pickerView.when(()=>{$('picker-status').textContent='Tap the map to select a location.';},()=>{$('picker-status').textContent='City map unavailable.';});pickerView.on('click',event=>{selectedPoint=event.mapPoint;pickerView.graphics.removeAll();pickerView.graphics.add(new Graphic({geometry:selectedPoint,symbol:{type:'simple-marker',color:'#005277',size:12,outline:{color:'white',width:2}}}));$('picker-status').textContent=`Selected ${selectedPoint.latitude.toFixed(6)}, ${selectedPoint.longitude.toFixed(6)}`;$('confirm-map').disabled=false;});},()=>{$('picker-status').textContent='City map unavailable.';});};
$('close-picker').onclick=()=>$('picker').close();$('confirm-map').onclick=()=>{if(selectedPoint){$('picker').close();choose(`${selectedPoint.latitude.toFixed(6)},${selectedPoint.longitude.toFixed(6)}`);}};
setTimeout(()=>{$('splash').hidden=true;},5000);
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
