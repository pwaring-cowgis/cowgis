'use strict';
const BASE = 'https://bus.wichitatransit.org/InfoPoint/Minimal/';
const $ = id => document.getElementById(id); let route = null, stop = null, items = [], generation = 0, mapApi = null;
let routeStops = [], routeCatalog = [];
const media = matchMedia('(prefers-color-scheme: dark)'); function theme() { document.documentElement.dataset.theme = $('theme').value === 'system' ? (media.matches ? 'dark' : 'light') : $('theme').value; } try { $('theme').value = localStorage.getItem('transit-theme') || 'system' } catch { } theme(); media.addEventListener('change', theme); $('theme').onchange = () => { theme(); try { localStorage.setItem('transit-theme', $('theme').value) } catch { } };
const config = window.TRANSIT_CONFIG || {};
async function get(url) { const r = await fetch(config.proxy ? config.proxy + encodeURIComponent(url) : url, { cache: 'no-store' }); if (!r.ok) throw Error('HTTP ' + r.status); return new DOMParser().parseFromString(await r.text(), 'text/html'); }
function links(doc, url, key) { const found = new Map(); for (const a of doc.querySelectorAll('a[href]')) { let u; try { u = new URL(a.getAttribute('href'), url) } catch { continue } const id = u.searchParams.get(key); if (!id || u.origin !== new URL(BASE).origin) continue; const name = a.textContent.trim(); if (!name) continue; const old = found.get(id); if (!old || name.length > old.name.length) found.set(id, { id, name, url: u.href }); } return [...found.values()]; }
function render() { const q = $('search').value.toLowerCase(); $('list').replaceChildren(); for (const item of items.filter(x => (x.id + ' ' + x.name).toLowerCase().includes(q))) { const b = document.createElement('button'); b.className = 'item'; const n = document.createElement('span'); n.className = 'number'; n.textContent = item.id; const t = document.createElement('span'); t.textContent = item.name; b.append(n, t); b.onclick = () => { if (route) { stop = item; load() } else { route = item; routeStops = []; load() } }; $('list').append(b) } }
$('search').oninput = render; $('back').onclick = () => { if (stop) stop = null; else { route = null; routeStops = []; } load() }; $('refresh').onclick = () => load();
async function load() { const token = ++generation; const url = stop?.url || route?.url || BASE; $('source').href = url; $('heading').textContent = stop ? stop.name : route ? route.name : 'Bus routes'; $('back').hidden = !route && !stop; $('search').hidden = !!stop; $('search').value = ''; $('search').placeholder = route ? 'Find a stop' : 'Find a route'; $('list').replaceChildren(); items = []; $('status').textContent = 'Loading current information…'; updateMap(); try { const doc = await get(url); if (token !== generation) return; if (stop) { const body = doc.body.cloneNode(true); body.querySelectorAll('script,style,nav,footer').forEach(e => e.remove()); const lines = body.textContent.split(/\n/).map(x => x.trim()).filter(Boolean); const text = lines.join('\n'); const panel = document.createElement('div'); panel.className = 'departure'; panel.textContent = text || 'No departures returned.'; $('list').append(panel); $('status').textContent = 'Retrieved ' + new Date().toLocaleTimeString('en-US', { timeZone: 'America/Chicago', timeZoneName: 'short' }); } else { items = links(doc, url, route ? 'stopId' : 'routeId'); if (!items.length) throw Error('No matching links returned'); if (route) routeStops = items.slice(); else routeCatalog = items.slice(); render(); $('status').textContent = items.length + (route ? ' stops' : ' routes'); updateMap() } } catch (e) { if (token !== generation) return; $('status').textContent = 'Unable to retrieve InfoPoint data. The source may block cross-origin requests. Open the Wichita Transit page below for current information.'; const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'View current information on InfoPoint ↗'; $('list').append(a) } }
// City GIS geometry and selection synchronization.
function updateMap() {
    if (mapApi) mapApi.update(route, stop, routeStops);
}

const TRANSIT = 'https://gismaps.wichita.gov/ageweb/rest/services/MISC/Transit/MapServer';
const sql = value => "'" + String(value).replace(/'/g, "''") + "'";
const norm = value => String(value ?? '').trim().toLowerCase();

if (typeof require === 'function') {
    require(['esri/Map', 'esri/views/MapView', 'esri/layers/TileLayer', 'esri/layers/FeatureLayer'],
        (EsriMap, MapView, TileLayer, FeatureLayer) => {
            const routes = new FeatureLayer({ url: TRANSIT + '/20', outFields: ['*'], popupEnabled: false });
            const stops = new FeatureLayer({ url: TRANSIT + '/0', outFields: ['*'], popupEnabled: false });
            const map = new EsriMap({ layers: [
                new TileLayer({ url: 'https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/Non_Aerial_Basemap/MapServer' }),
                routes, stops
            ] });
            const view = new MapView({ container: 'map', map, center: [-97.3375, 37.6872], zoom: 12, popupEnabled: false });
            let revision = 0, routeHighlight, stopHighlight, lastRoute, lastStop;
            Promise.all([view.when(), routes.load(), stops.load(), view.whenLayerView(routes), view.whenLayerView(stops)])
                .then(([, , , routeView, stopView]) => {
                    mapApi = {
                        async update(r, s, list) {
                            const token = ++revision;
                            routeHighlight?.remove();
                            stopHighlight?.remove();
                            const routeChanged = lastRoute !== r?.id;
                            const stopChanged = lastStop !== s?.id;
                            
                            routes.definitionExpression = '1=1';
                            stops.definitionExpression = '1=1';
                            $('mapnote').textContent = '';
                            if (!r) lastRoute = undefined;
                            if (!s) lastStop = undefined;
                            try {
                                if (r) {
                                    const where = 'line_id = ' + sql(r.id) + ' OR line_name = ' + sql(r.name) + ' OR line_name = ' + sql(r.id + ' ' + r.name);
                                    const ids = await routes.queryObjectIds({ where });
                                    if (token !== revision) return;
                                    if (ids.length) {
                                        lastRoute = r.id;
                                        routes.definitionExpression = 'OBJECTID IN (' + ids.join(',') + ')';
                                        routeHighlight = routeView.highlight(ids);
                                        if (routeChanged && !s) {
                                            const result = await routes.queryExtent();
                                            if (token !== revision) return;
                                            if (result.extent) view.goTo(result.extent.expand(1.2)).catch(() => {});
                                        }
                                    } else {
                                        $('mapnote').textContent = 'No GIS route matched InfoPoint route ' + r.id + '.';
                                    }
                                    if (list.length) {
                                        stops.definitionExpression = 'stop_id IN (' + list.map(i => sql(i.id)).join(',') + ')';
                                    }
                                }
                                if (s) {
                                    const result = await stops.queryFeatures({ where: 'stop_id = ' + sql(s.id), outFields: ['*'], returnGeometry: true });
                                    if (token !== revision) return;
                                    if (result.features.length) {
                                        lastStop = s.id;
                                        stopHighlight = stopView.highlight(result.features);
                                        if (stopChanged) view.goTo({ target: result.features[0].geometry, zoom: 16 }).catch(() => {});
                                    } else {
                                        $('mapnote').textContent = 'No GIS stop matched InfoPoint stop ' + s.id + '.';
                                    }
                                }
                            } catch (error) {
                                if (token === revision) $('mapnote').textContent = 'Map selection failed: ' + error.message;
                            }
                        }
                    };
                    view.on('click', async event => {
                        const hit = await view.hitTest(event, { include: [stops, routes] });
                        const graphic = hit.results.find(x => x.graphic?.layer === stops)?.graphic || hit.results.find(x => x.graphic?.layer === routes)?.graphic;
                        if (!graphic) return;
                        const a = graphic.attributes;
                        if (graphic.layer === stops) {
                            const id = String(a.stop_id || '');
                            if (!id) return;
                            stop = routeStops.find(x => norm(x.id) === norm(id)) || { id, name: a.stop_name || a.map_name || id, url: BASE + 'Departures/ForStop?stopId=' + encodeURIComponent(id) };
                        } else {
                            const match = routeCatalog.find(x => norm(x.id) === norm(a.line_id) || norm(x.name) === norm(a.line_name) || norm(x.id + ' ' + x.name) === norm(a.line_name));
                            if (!match) {
                                $('mapnote').textContent = 'No InfoPoint route matched ' + a.line_name + '. Select a route from the list.';
                                return;
                            }
                            route = match;
                            stop = null;
                            routeStops = [];
                        }
                        load();
                    });
                    updateMap();
                }).catch(error => { $('mapnote').textContent = 'Transit map unavailable: ' + error.message; });
        }, error => { $('mapnote').textContent = 'Map library unavailable: ' + error.message; });
} else {
    $('mapnote').textContent = 'Map library unavailable.';
}
load();
