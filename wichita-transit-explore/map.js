'use strict';
// Wichita GIS map and nearby-stop discovery. No Google API calls.
const TRANSIT = 'https://gismaps.wichita.gov/ageweb/rest/services/MISC/Transit/MapServer';
const BASEMAP = 'https://gismaps.wichita.gov/ageweb2/rest/services/Basemaps/Non_Aerial_Basemap/MapServer';
let currentPosition = null;
let searchPosition = null;
let refreshNearby = null;
let gpsAction = null;
$('gps').onclick = () => gpsAction ? gpsAction() : $('map-status').textContent = 'Map is not ready.';
$('use-origin').onclick = () => {
    if (currentPosition) $('from').value = currentPosition.latitude.toFixed(6) + ',' + currentPosition.longitude.toFixed(6);
    else if (gpsAction) gpsAction(true);
    else $('status').textContent = 'Location is not ready.';
};
$('refresh').onclick = () => refreshNearby ? refreshNearby() : $('near-status').textContent = 'Map is not ready.';
$('search').onsubmit = e => { e.preventDefault(); $('near-status').textContent = 'Map is not ready.'; };
if (typeof require !== 'function') {
    $('map-status').textContent = 'Map library unavailable. Trip planning still works.';
} else require([
    'esri/Map', 'esri/views/MapView', 'esri/layers/TileLayer', 'esri/layers/FeatureLayer',
    'esri/Graphic', 'esri/geometry/Point'
], (Map, MapView, TileLayer, FeatureLayer, Graphic, Point) => {
    const routes = new FeatureLayer({ url: TRANSIT + '/20', popupEnabled: false, visible: false });
    const stops = new FeatureLayer({ url: TRANSIT + '/0', outFields: ['*'], popupEnabled: false, definitionExpression: '1=0' });
    const view = new MapView({ container: 'map', map: new Map({ layers: [new TileLayer({url: BASEMAP}), routes, stops] }), center: [-97.3375,37.6872], zoom: 12, popupEnabled: false, ui: { components: ['attribution'] } });
    let revision = 0, highlight, nearby = [], selected = null, stopView;
    const distance = (a,b) => {
        const rad = Math.PI / 180;
        const h = Math.sin((b.latitude-a.latitude)*rad/2)**2 + Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2;
        return 3958.76 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
    };
    // Expand one stop at a time; clicking it again closes its details.
    function closeStop() {
        ++departureRevision;
        highlight?.remove();
        highlight = null;
        selected = null;
        $('departures').hidden = true;
        $('near-list').after($('departures'));
        document.querySelectorAll('.stop').forEach(button => {
            button.setAttribute('aria-expanded', 'false');
            button.removeAttribute('aria-controls');
        });
    }
    function selectStop(item, zoom = true) {
        const wasSelected = selected === item.id;
        closeStop();
        if (wasSelected) return;
        const button = [...document.querySelectorAll('.stop')].find(b => b.dataset.id === item.id);
        if (!button) return;
        selected = item.id;
        button.setAttribute('aria-expanded', 'true');
        button.setAttribute('aria-controls', 'departures');
        button.after($('departures'));
        if (stopView) highlight = stopView.highlight(item.oid);
        if (zoom) view.goTo({target:item.point, zoom:16}, {animate:false}).catch(() => {});
        showDepartures(item);
    }
    async function nearbyAt(point, move = true) {
        const token = ++revision;
        searchPosition = point;
        closeStop();
        $('near-list').replaceChildren();
        $('near-status').textContent = 'Finding stops within one mile…';
        try {
            // Query the service directly so the display filter does not affect discovery.
            const queryLayer = new FeatureLayer({url: TRANSIT + '/0'});
            await queryLayer.load();
            const query = { where: '1=1', geometry: point, distance: 1, units: 'miles', spatialRelationship: 'intersects', outFields: ['*'], returnGeometry: true, outSpatialReference: {wkid:4326} };
            const result = await queryLayer.queryFeatures(query);
            if (token !== revision) return;
            nearby = result.features.filter(f => f.geometry && f.attributes.stop_id != null).map(f => ({
                id: String(f.attributes.stop_id), name: f.attributes.stop_name || f.attributes.map_name || 'Stop ' + f.attributes.stop_id,
                oid: f.attributes[queryLayer.objectIdField], point: f.geometry, miles: distance(point, f.geometry)
            })).sort((a,b) => a.miles-b.miles).slice(0, 8);
            stops.definitionExpression = nearby.length ? stops.objectIdField + ' IN (' + nearby.map(s => Number(s.oid)).join(',') + ')' : '1=0';
            view.graphics.removeAll();
            view.graphics.add(new Graphic({geometry: point, symbol: {type:'simple-marker', color:'#007eb5', size:13, outline:{color:'white',width:2}}}));
            // Display routes intersecting the local search area, not the entire network.
            const routeQueryLayer = new FeatureLayer({url: TRANSIT + '/20'});
            const routeResult = await routeQueryLayer.queryObjectIds({where:'1=1', geometry:point, distance:1, units:'miles', spatialRelationship:'intersects'});
            if (token !== revision) return;
            routes.definitionExpression = routeResult.length ? routes.objectIdField + ' IN (' + routeResult.join(',') + ')' : '1=0';
            routes.visible = true;
            if (move) view.goTo({target:point, zoom:15}, {animate:false}).catch(() => {});
            $('near-status').textContent = nearby.length ? 'Closest ' + nearby.length + ' stops · straight-line distance' : 'No stops found within one mile.';
            for (const item of nearby) {
                const button = document.createElement('button'); button.className = 'stop'; button.dataset.id = item.id; button.setAttribute('aria-expanded','false');
                const name = document.createElement('strong'); name.textContent = item.name;
                const miles = document.createElement('small'); miles.textContent = item.miles.toFixed(2) + ' mi';
                const card = document.createElement('div');
                card.className = 'stop-card';
                button.append(name, miles);
                button.onclick = () => selectStop(item);
                card.append(button);
                $('near-list').append(card);
            }

        } catch (error) {
            if (token === revision) $('near-status').textContent = 'Nearby transit query failed: ' + error.message;
        }
    }
    gpsAction = (fillOrigin = false) => {
        if (!navigator.geolocation) { $('near-status').textContent = 'Location is unavailable. Search by address instead.'; return; }
        $('near-status').textContent = 'Requesting current location…';
        navigator.geolocation.getCurrentPosition(position => {
            currentPosition = position.coords;
            if (fillOrigin || !$('from').value) $('from').value = position.coords.latitude.toFixed(6) + ',' + position.coords.longitude.toFixed(6);
            nearbyAt(new Point({longitude:position.coords.longitude,latitude:position.coords.latitude}));
        }, () => { $('near-status').textContent = 'Location unavailable or denied. Search by address or tap the map.'; }, {enableHighAccuracy:true,timeout:12000,maximumAge:30000});
    };
    refreshNearby = () => searchPosition ? nearbyAt(searchPosition,false) : gpsAction();
    // Public REST geocoder: no SDK identity or Portal sign-in workflow.
    const GEOCODER = 'https://gismaps.wichita.gov/ageweb/rest/services/Geocode/AGSComposite/GeocodeServer/findAddressCandidates';
    let addressRevision = 0;
    $('search').onsubmit = async event => {
        event.preventDefault();
        const token = ++addressRevision;
        showPage('explore');
        $('near-status').textContent = 'Searching address…';
        try {
            const params = new URLSearchParams({
                SingleLine: loc($('address').value),
                outSR: '4326', maxLocations: '1', f: 'json'
            });
            const response = await fetch(GEOCODER + '?' + params, {
                credentials: 'omit', cache: 'no-store', redirect: 'error'
            });
            if (!response.ok) throw Error('HTTP ' + response.status);
            const data = await response.json();
            if (data.error) throw Error(data.error.message || 'Locator unavailable');
            const match = data.candidates?.[0];
            if (!match || !Number.isFinite(match.location?.x) || !Number.isFinite(match.location?.y)) {
                throw Error('No address match.');
            }
            if (token !== addressRevision) return;
            if (!$('from').value) $('from').value = match.address;
            await nearbyAt(new Point({longitude: match.location.x, latitude: match.location.y}));
        } catch (error) {
            if (token === addressRevision) $('near-status').textContent = 'Address search: ' + error.message + ' Tap the map or use GPS instead.';
        }
    };
    Promise.all([view.when(), routes.load(), stops.load()]).then(async () => {
        stopView = await view.whenLayerView(stops);
        $('map-status').textContent = 'Tap the map or use your location to find nearby stops.';
        view.on('click', async event => {
            const hit = await view.hitTest(event,{include:stops});
            const graphic = hit.results.find(r => r.graphic?.layer === stops)?.graphic;
            showPage('explore');
            const item = graphic && nearby.find(s => s.id === String(graphic.attributes.stop_id));
            if (item) selectStop(item);
            else nearbyAt(new Point({longitude:event.mapPoint.longitude,latitude:event.mapPoint.latitude}));
        });
        gpsAction();
    }).catch(error => { $('map-status').textContent = 'Map unavailable: ' + error.message; });
}, () => { $('map-status').textContent = 'Map library unavailable. Trip planning still works.'; });
