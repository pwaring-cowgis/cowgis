// DOM helper and Wichita time zone settings
const $ = id => document.getElementById(id);
const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
});

function parts(d) {
    return Object.fromEntries(fmt.formatToParts(d).map(p => [p.type, p.value]));
}

// Initialize departure date and time in Wichita
let n = parts(new Date());
$('date').value = `${n.year}-${n.month}-${n.day}`;
$('time').value = `${n.hour}:${n.minute}`;

// Convert Wichita departure time to Unix seconds, accounting for CST/CDT
function stamp() {
    let s = $('date').value + 'T' + $('time').value;
    let base = Date.parse(s + 'Z');

    for (let h of [5, 6]) {
        let t = base + h * 3600000;
        let p = parts(new Date(t));

        if (`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` === s) {
            return Math.floor(t / 1000);
        }
    }

    throw Error('Select a valid Wichita departure time.');
}

// Add Wichita location context to addresses and business names
function loc(s) {
    s = s.trim();
    return /wichita|,\s*[A-Z]{2}\b/i.test(s) ? s : s + ', Wichita, KS';
}

// GOOGLE MAPS URL GENERATION
// Departure timestamp uses Google's undocumented path-based data format.
function link() {
    const origin = encodeURIComponent(locationValue($('from').value));
    const destination = encodeURIComponent(locationValue($('to').value));
    const departure = stamp();

    return 'https://www.google.com/maps/dir/'
        + origin + '/'
        + destination
        + '/data=!4m6!4m5!2m3!6e0!7e2!8j'
        + departure
        + '!3e3?travelmode=transit';
}

// Embedded map uses only the free Maps Embed API.
const key = window.TRANSIT_CONFIG.embedKey.trim();
const configured = key && key !== 'YOUR_MAPS_EMBED_API_KEY';
const status = message => { $('status').textContent = message; };
function showMap(mode, parameters) {
    if (!configured) {
        $('mapMessage').textContent = 'Map setup required: add a Maps Embed API key in config.js. Scheduled trips can still open in Google Maps.';
        return false;
    }
    const query = new URLSearchParams({ key, ...parameters });
    $('map').src = `https://www.google.com/maps/embed/v1/${mode}?${query}`;
    $('map').hidden = false;
    $('mapMessage').hidden = true;
    return true;
}
// Coordinates from GPS must not have a city name appended.
function locationValue(value) {
    return /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(value.trim()) ? value.trim() : loc(value);
}
function validTrip() {
    if (!$('trip').reportValidity()) return false;
    if (!$('from').value.trim() || !$('to').value.trim()) {
        status('Enter both locations.');
        return false;
    }
    return true;
}
showMap('view', { center: '37.69285,-97.33901', zoom: '12' });
$('trip').addEventListener('submit', event => {
    event.preventDefault();
    if (!validTrip()) return;
    const shown = showMap('directions', { origin: locationValue($('from').value), destination: locationValue($('to').value), mode: 'transit' });
    status(shown ? 'Map requested. For scheduled departures, use Open scheduled trip in Google Maps.' : 'Configure the map key or use the scheduled trip button.');
});
$('external').onclick = () => {
    if (!validTrip()) return;
    try { window.open(link(), '_blank', 'noopener'); status(''); }
    catch (error) { status(error.message); }
};
$('swap').onclick = () => { [$('from').value, $('to').value] = [$('to').value, $('from').value]; };
$('clear').onclick = () => {
    $('from').value = $('to').value = '';
    status('');
    showMap('view', { center: '37.69285,-97.33901', zoom: '12' });
    $('from').focus();
};
$('gps').onclick = () => {
    if (!navigator.geolocation) { status('Location is unavailable. Enter an address.'); return; }
    status('Requesting your location...');
    navigator.geolocation.getCurrentPosition(position => {
        $('from').value = `${position.coords.latitude.toFixed(6)},${position.coords.longitude.toFixed(6)}`;
        status('Current location added.');
    }, () => status('Location unavailable or permission denied. Enter an address.'), { timeout: 12000 });
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
