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
    const origin = encodeURIComponent(loc($('from').value));
    const destination = encodeURIComponent(loc($('to').value));
    const departure = stamp();

    return 'https://www.google.com/maps/dir/'
        + origin + '/'
        + destination
        + '/data=!4m6!4m5!2m3!6e0!7e2!8j'
        + departure
        + '!3e3?travelmode=transit';
}

// Plan My Trip
$('trip').onsubmit = e => {
    e.preventDefault();

    try {
        window.open(link(), '_blank', 'noopener');
        $('status').textContent = '';
    } catch (e) {
        $('status').textContent = e.message;
    }
};

// Copy Trip Link
$('copy').onclick = async () => {
    if (!$('trip').reportValidity()) return;

    try {
        await navigator.clipboard.writeText(link());
        $('status').textContent = 'Trip link copied.';
    } catch (e) {
        $('status').textContent = e.message;
    }
};

// Swap origin and destination
$('swap').onclick = () => {
    [$('from').value, $('to').value] = [$('to').value, $('from').value];
};

// Clear locations
$('clear').onclick = () => {
    $('from').value = $('to').value = $('status').textContent = '';
    $('from').focus();
};
