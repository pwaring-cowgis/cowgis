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
function locationValue(value) { const v = value.trim(); return /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(v) || /wichita|,\s*[A-Z]{2}\b/i.test(v) ? v : `${v}, Wichita, KS`; }
function valid() { if (!origin || !destination) { $('status').textContent = 'Choose a starting location and destination.'; selectTab('plan'); return false; } return true; }
function directionsLink() {
    const params = new URLSearchParams({api:'1', origin:locationValue(origin), destination:locationValue(destination), travelmode:'transit'});
    return `https://www.google.com/maps/dir/?${params}`;
}
function selectTab(id) { document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== id; }); document.querySelectorAll('[data-tab]').forEach(el => { if (el.dataset.tab === id) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); }); $('panel').scrollTop = 0; }
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => selectTab(b.dataset.tab)));
function updateLocations() { $('from').textContent = origin || 'Choose starting location'; $('to').textContent = destination || 'Choose destination'; }
function addRecent(value) { store.recent = [value,...store.recent.filter(x => x !== value)].slice(0,10); persist(); }
function choose(value) { value = value.trim(); if (!value) return; if (activeField === 'from') origin = value; else destination = value; addRecent(value); updateLocations(); $('search').close(); }
function button(text, handler) { const b = document.createElement('button'); b.type='button'; b.textContent=text; b.onclick=handler; return b; }
function searchRow(icon, title, detail, action) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'search-row';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#icon-${icon}`);
    svg.append(use);
    const labels = document.createElement('span');
    labels.className = 'row-label';
    const name = document.createElement('strong');
    name.textContent = title;
    labels.append(name);
    if (detail) { const sub = document.createElement('small'); sub.textContent = detail; labels.append(sub); }
    const chevron = document.createElement('span');
    chevron.className = 'chevron'; chevron.setAttribute('aria-hidden', 'true'); chevron.textContent = '›';
    row.append(svg, labels, chevron); row.onclick = action;
    return row;
}
function editQuickPlace(key) {
    const value = prompt(`Enter your ${key} address:`, store[key] || '');
    if (value && value.trim()) { store[key] = value.trim(); persist(); renderQuick(); renderSaved(); }
}
function renderQuick() {
    const box = $('quick'); box.replaceChildren();
    box.append(searchRow('home', 'Home', store.home || 'Set home address', () => store.home ? choose(store.home) : editQuickPlace('home')));
    box.append(searchRow('work', 'Work', store.work || 'Set work address', () => store.work ? choose(store.work) : editQuickPlace('work')));
    box.append(searchRow('star', 'Favorites', store.favorites.length ? `${store.favorites.length} saved` : 'Manage saved places', () => {
        $('search').close(); selectTab('saved'); renderSaved();
    }));
    if (store.favorites.length) for (const value of store.favorites) box.append(searchRow('star', value, 'Favorite', () => choose(value)));
    if (store.recent.length) {
        const heading = document.createElement('h3'); heading.textContent = 'Recent locations'; heading.className = 'recent-heading'; box.append(heading);
        for (const value of store.recent) box.append(searchRow('history', value, '', () => choose(value)));
    }
}
function openSearch(field) {
    activeField = field;
    $('search-title').textContent = field === 'from' ? 'Search for a starting location' : 'Search for a destination';
    $('query').placeholder = field === 'from' ? 'Search for a starting location' : 'Search for a destination';
    $('query').value = ''; $('suggestions').replaceChildren(); $('suggest-status').textContent = '';
    $('use-text').hidden = true; renderQuick(); $('search').showModal(); $('query').focus();
}
$('from').onclick=()=>openSearch('from'); $('to').onclick=()=>openSearch('to'); $('close-search').onclick=()=>$('search').close();
$('use-text').onclick=()=>choose($('query').value);
// Match the external Wichita Maps viewer: suggest road names from Aerial Labels.
const roads = 'https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/Aerial_Labels/MapServer/2';
let roadFieldPromise;
async function jsonRequest(url, params) {
    const response = await fetch(`${url}?${new URLSearchParams(params)}`, {credentials: 'omit'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data.error) throw new Error(data.error.message || 'Service error');
    return data;
}
async function roadField() {
    if (!roadFieldPromise) roadFieldPromise = jsonRequest(roads, {f:'json'}).then(data => {
        const fields = (data.fields || []).filter(field => /string/i.test(field.type || ''));
        const norm = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const preferred = ['rd','fullname','fullstreet','roadname','streetname','stname','street','road','name','label'];
        let field;
        for (const name of preferred) { field = fields.find(f => norm(f.name) === name || norm(f.alias) === name); if (field) break; }
        field ||= fields.find(f => /street|road|name/i.test(`${f.name} ${f.alias}`));
        if (!field || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field.name)) throw new Error('No road name field found');
        return field.name;
    }).catch(error => { roadFieldPromise = null; throw error; });
    return roadFieldPromise;
}
async function roadSuggestions(input) {
    const tokens = input.replace(/,.*$/, '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
    let house = '', direction = '';
    if (/^\d+[a-z]?$/i.test(tokens[0] || '')) house = tokens.shift();
    if (/^(n|s|e|w|ne|nw|se|sw)$/i.test(tokens[0] || '')) direction = tokens.shift().toUpperCase();
    const prefix = tokens.join(' ').trim();
    if (!prefix) return [];
    const field = await roadField();
    const escape = value => value.replace(/'/g, "''");
    const patterns = new Set([prefix.toUpperCase() + '%']);
    for (const dir of (direction ? [direction] : ['N','S','E','W','NE','NW','SE','SW'])) patterns.add(dir + ' ' + prefix.toUpperCase() + '%');
    const where = [...patterns].map(pattern => `${field} LIKE '${escape(pattern)}'`).join(' OR ');
    const data = await jsonRequest(`${roads}/query`, {f:'json',where,outFields:field,returnGeometry:'false',resultRecordCount:'500'});
    const result = [], seen = new Set();
    for (const feature of data.features || []) {
        let road = String(feature.attributes?.[field] || '').trim().replace(/\s+/g, ' ');
        if (!road) continue;
        if (!road.replace(/^(N|S|E|W|NE|NW|SE|SW)\s+/i, '').toLowerCase().startsWith(prefix.toLowerCase())) continue;
        if (direction && !new RegExp(`^${direction}\\b`, 'i').test(road)) road = `${direction} ${road}`;
        const label = `${house ? house + ' ' : ''}${road.toUpperCase()}, WICHITA`;
        if (!seen.has(label)) {seen.add(label);result.push(label);}
        if (result.length >= 10) break;
    }
    return result;
}
$('query').addEventListener('input', () => {
    clearTimeout(timer);
    const query = $('query').value.trim();
    $('use-text').hidden = !query;
    const id = ++requestId;
    $('suggestions').replaceChildren();
    if (query.length < 3) { $('suggest-status').textContent = 'Enter at least 3 characters for street suggestions.'; return; }
    timer = setTimeout(async () => {
        try {
            const suggestions = await roadSuggestions(query);
            if (id !== requestId) return;
            $('suggest-status').textContent = suggestions.length ? 'Street suggestions — check the address before selecting.' : 'No street suggestions. You can use the entered location.';
            for (const text of suggestions) $('suggestions').append(button(text, () => choose(text)));
        } catch (error) {
            if (id === requestId) $('suggest-status').textContent = 'Street suggestions unavailable. Use the entered location or choose on the map.';
            console.warn('Street suggestions unavailable', error);
        }
    }, 350);
});
$('gps').onclick=()=>{ if(!navigator.geolocation){$('suggest-status').textContent='Location unavailable.';return;} $('suggest-status').textContent='Requesting location…'; navigator.geolocation.getCurrentPosition(p=>choose(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`),()=>{$('suggest-status').textContent='Location denied or unavailable.';},{timeout:12000}); };
$('swap').onclick=()=>{[origin,destination]=[destination,origin];updateLocations();};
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
