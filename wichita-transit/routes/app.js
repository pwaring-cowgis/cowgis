'use strict';
const BASE = 'https://bus.wichitatransit.org/InfoPoint/Minimal/';
const $ = id => document.getElementById(id); let route = null, stop = null, items = [], generation = 0, mapApi = null;
let routeStops = [], routeCatalog = [];
const media = matchMedia('(prefers-color-scheme: dark)'); function theme() { document.documentElement.dataset.theme = $('theme').value === 'system' ? (media.matches ? 'dark' : 'light') : $('theme').value; } try { $('theme').value = localStorage.getItem('transit-theme') || 'system' } catch { } theme(); media.addEventListener('change', theme); $('theme').onchange = () => { theme(); try { localStorage.setItem('transit-theme', $('theme').value) } catch { } };
const config = window.TRANSIT_CONFIG || {};
async function get(url) { const r = await fetch(config.proxy ? config.proxy + encodeURIComponent(url) : url, { cache: 'no-store' }); if (!r.ok) throw Error('HTTP ' + r.status); return new DOMParser().parseFromString(await r.text(), 'text/html'); }
function links(doc, url, key) { const found = new Map(); for (const a of doc.querySelectorAll('a[href]')) { let u; try { u = new URL(a.getAttribute('href'), url) } catch { continue } const id = u.searchParams.get(key); if (!id || u.origin !== new URL(BASE).origin) continue; const name = a.textContent.trim(); if (!name) continue; const old = found.get(id); if (!old || name.length > old.name.length) found.set(id, { id, name, url: u.href }); } return [...found.values()]; }
// Route accordion and stop departures.
const cache = new Map();
const expanded = new Set();
function button(text, cls, action) {
    const el = document.createElement('button');
    el.className = cls;
    el.textContent = text;
    el.onclick = action;
    return el;
}
async function fetchStops(item) {
    if (!cache.has(item.id)) {
        const doc = await get(item.url);
        cache.set(item.id, links(doc, item.url, 'stopId'));
    }
    return cache.get(item.id);
}
async function selectRoute(item) {
    const token = ++generation;
    route = item;
    stop = null;
    expanded.add(item.id);
    routeStops = cache.get(item.id) || [];
    render();
    try {
        const list = await fetchStops(item);
        if (token !== generation) return;
        if (route?.id === item.id) {
            routeStops = list;
            updateMap();
        }
        render();
    } catch (e) {
        if (token !== generation) return;
        if (route?.id === item.id) updateMap();
        $('status').textContent = 'Unable to load stops: ' + e.message;
    }
}
function render() {
    $('list').replaceChildren();
    for (const item of routeCatalog) {
        const group = document.createElement('div');
        group.className = 'route-group';
        const open = expanded.has(item.id);
        const list = cache.get(item.id);
        const header = button(item.id + '  ' + item.name + '  ' + (list ? '(' + list.length + ') ' : '') + (open ? '▴' : '▾'), 'route-header' + (route?.id === item.id ? ' active' : ''), () => {
            if (open && route?.id === item.id) {
                expanded.delete(item.id);
                route = stop = null;
                routeStops = [];
                updateMap();
                render();
            } else selectRoute(item);
        });
        header.setAttribute('aria-expanded', String(open));
        group.append(header);
        if (open) {
            const body = document.createElement('div');
            body.className = 'stop-list';
            if (!list) body.textContent = 'Loading stops…';
            for (const entry of list || []) {
                const row = button(entry.id + '  ' + entry.name, 'item' + (stop?.id === entry.id ? ' active' : ''), () => {
                    route = item;
                    routeStops = list;
                    stop = entry;
                    load();
                });
                body.append(row);
            }
            group.append(body);
        }
        $('list').append(group);
    }
    $('heading').textContent = 'Bus routes';
    $('back').hidden = true;
    $('accordion-tools').hidden = false;
    $('source').href = route?.url || BASE;
}
$('back').onclick = () => { stop = null; updateMap(); render(); };
$('refresh').onclick = () => {
    expanded.clear();
    cache.clear();
    route = stop = null;
    routeStops = [];
    render();
    load(true);
};
$('collapse-all').onclick = () => {
    expanded.clear(); route = stop = null; routeStops = []; updateMap(); render();
};
$('expand-all').onclick = async () => {
    const token = generation;
    for (const item of routeCatalog) expanded.add(item.id);
    render();
    for (const item of routeCatalog) {
        if (!expanded.has(item.id)) continue;
        try { await fetchStops(item); if (token !== generation) return; render(); } catch (e) { $('status').textContent = 'Some stop lists could not be loaded.'; }
    }
};
async function load(resetExtent = false) {
    const token = ++generation;
    updateMap(resetExtent);
    $('status').textContent = 'Loading current information…';
    try {
        if (stop) {
            const selected = stop;
            $('heading').textContent = selected.name;
            $('back').hidden = false;
            $('accordion-tools').hidden = true;
            $('source').href = selected.url;
            $('list').replaceChildren();
            const doc = await get(selected.url);
            if (token !== generation || stop !== selected) return;
            doc.body.querySelectorAll('script,style,nav,footer').forEach(e => e.remove());
            renderDepartures(doc);
            $('status').textContent = 'Retrieved ' + new Date().toLocaleTimeString('en-US', {timeZone:'America/Chicago', timeZoneName:'short'});
        } else if (route) {
            await selectRoute(route);
            $('status').textContent = routeStops.length + ' stops';
        } else {
            const catalog = links(await get(BASE), BASE, 'routeId');
            if (token !== generation) return;
            routeCatalog = catalog;
            render();
            $('status').textContent = routeCatalog.length + ' routes';
        }
    } catch (e) {
        if (token !== generation) return;
        $('status').textContent = 'Unable to retrieve InfoPoint data: ' + e.message;
    }
}
// Present InfoPoint departures as compact route sections, without page chrome.
function renderDepartures(doc) {
    const lines = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('script,style,nav,footer,[hidden]')) continue;
        lines.push(...node.textContent.split(/\n/).map(x => x.trim()).filter(Boolean));
    }
    let group = null;
    let count = 0;
    let updated = '';
    const timePattern = /\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi;
    for (const line of lines) {
        if (/last updated/i.test(line)) { updated = line; continue; }
        if (/copyright|^done$|upcoming estimated departures/i.test(line)) continue;
        if (/^route\s*\d/i.test(line)) {
            group = document.createElement('div');
            group.className = 'departure';
            const title = document.createElement('strong');
            title.textContent = line;
            group.append(title);
            $('list').append(group);
            count++;
        } else if (group) {
            const times = line.match(timePattern);
            if (times) {
                const row = document.createElement('div');
                row.className = 'departure-times';
                row.textContent = times.join(' · ');
                group.append(row);
            }
        }
    }
    for (const section of $('list').querySelectorAll('.departure')) {
        if (!section.querySelector('.departure-times')) {
            const row = document.createElement('div');
            row.className = 'departure-times';
            row.textContent = 'No upcoming departures returned.';
            section.append(row);
        }
    }
    if (!count) $('list').textContent = 'No route departures could be read. Open the Wichita Transit page below to check.';
    if (updated) {
        const note = document.createElement('div');
        note.className = 'muted';
        note.textContent = updated;
        $('list').append(note);
    }
}
// City GIS geometry and selection synchronization.
function updateMap(resetExtent = false) {
    if (mapApi) mapApi.update(route, stop, routeStops, resetExtent);
}

const TRANSIT = 'https://gismaps.wichita.gov/ageweb/rest/services/MISC/Transit/MapServer';
const sql = value => "'" + String(value).replace(/'/g, "''") + "'";
const norm = value => String(value ?? '').trim().toLowerCase();

if (typeof require === 'function') {
    require(['esri/Map', 'esri/views/MapView', 'esri/layers/TileLayer', 'esri/layers/FeatureLayer'],
        (EsriMap, MapView, TileLayer, FeatureLayer) => {
            const routes = new FeatureLayer({ url: TRANSIT + '/20', outFields: ['*'], popupEnabled: false });
            const stops = new FeatureLayer({ url: TRANSIT + '/0', outFields: ['*'], popupEnabled: false, visible: false });
            const map = new EsriMap({ layers: [
                new TileLayer({ url: 'https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/Non_Aerial_Basemap/MapServer' }),
                routes, stops
            ] });
            const view = new MapView({ container: 'map', map, center: [-97.3375, 37.6872], zoom: 12, constraints: { snapToZoom: false }, popupEnabled: false, highlightOptions: { color: '#00e5ff', haloOpacity: 1, fillOpacity: 0.15 } });
            let revision = 0, stopHighlight, lastRoute, lastStop;
            Promise.all([view.when(), routes.load(), stops.load(), view.whenLayerView(routes), view.whenLayerView(stops)])
                .then(([, , , routeView, stopView]) => {
                    mapApi = {
                        async update(r, s, list, resetExtent = false) {
                            const token = ++revision;
                            stopHighlight?.remove();
                            const routeChanged = lastRoute !== r?.id;
                            const stopChanged = lastStop !== s?.id;
                            
                            routes.definitionExpression = '1=1';
                            routeView.featureEffect = null;
                            stops.visible = false;
                            stops.definitionExpression = '1=0';
                            $('mapnote').textContent = '';
                            if (!r) lastRoute = undefined;
                            if (!s) lastStop = undefined;
                            try {
                                if (resetExtent) {
                                    const result = await routes.queryExtent({ where: "1=1" });
                                    if (token !== revision) return;
                                    if (result.extent) await view.goTo(result.extent.expand(1.15), { animate: false });
                                    else await view.goTo({ center: [-97.3375, 37.6872], zoom: 12 });
                                    return;
                                }
                                if (r) {
                                    // Match attributes client-side to avoid SQL type mismatches and
                                    // accommodate InfoPoint names that already contain the route number.
                                    const result = await routes.queryFeatures({ where: '1=1', outFields: ['line_id', 'line_name', routes.objectIdField], returnGeometry: false });
                                    const number = value => norm(value).match(/^\s*(?:route\s*)?(\d+)(?:\b|$)/)?.[1];
                                    const ids = result.features.filter(f => {
                                        const a = f.attributes;
                                        return norm(a.line_id) === norm(r.id) || number(a.line_name) === number(r.name || r.id) && !!number(r.name || r.id) || norm(a.line_name) === norm(r.name);
                                    }).map(f => f.attributes[routes.objectIdField]);
                                    if (token !== revision) return;
                                    if (ids.length) {
                                        
                                        if (routeChanged && !s) {
                                            const result = await routes.queryExtent({ objectIds: ids });
                                            if (token !== revision) return;
                                            if (!result.extent) throw Error('Selected route has no extent.');
                                            await view.goTo(result.extent.expand(1.2), { animate: false });
                                            if (token !== revision) return;
                                            stops.minScale = view.scale * 1.02;
                                        }
                                    } else {
                                        $('mapnote').textContent = 'No GIS route matched InfoPoint route ' + r.id + '.';
                                    }
                                    lastRoute = r.id;
                                    if (list.length) {
                                        stops.visible = true;
                                        stops.definitionExpression = 'stop_id IN (' + list.map(i => sql(i.id)).join(',') + ')';
                                    }
                                }
                                if (s) {
                                    stops.visible = true;
                                    if (!r) stops.definitionExpression = 'stop_id = ' + sql(s.id);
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
                            selectRoute(match);
                            return;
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
