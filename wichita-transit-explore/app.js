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
    if (/^-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?$/.test(s)) return s;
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

// Shared interface and system appearance.
const media = matchMedia('(prefers-color-scheme: dark)');
try { $('theme').value = localStorage.getItem('transit-theme') || 'system'; } catch {}
function applyTheme() {
    document.documentElement.dataset.theme = $('theme').value === 'system'
        ? (media.matches ? 'dark' : 'light') : $('theme').value;
}
applyTheme();
media.addEventListener('change', applyTheme);
$('theme').onchange = () => {
    applyTheme();
    try { localStorage.setItem('transit-theme', $('theme').value); } catch {}
};
function showPage(page) {
    for (const id of ['explore', 'planner', 'settings']) $(id).hidden = id !== page;
    document.querySelectorAll('[data-page]').forEach(button => {
        if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    });
    setCollapsed(false);
    $('content').scrollTop = 0;
}
// Three panel positions. Only the handle captures swipes; content scrolls normally.
const panelStates = ['collapsed', 'half', 'expanded'];
let panelState = 'half';
function setPanelState(state) {
    panelState = state;
    $('panel').dataset.position = state;
    const collapsed = state === 'collapsed';
    $('content').hidden = collapsed;
    $('map-status').hidden = collapsed;
    $('collapse').setAttribute('aria-expanded', String(!collapsed));
    $('collapse').setAttribute('aria-label', collapsed ? 'Expand information panel' : 'Collapse information panel');
    $('panel-chevron').textContent = collapsed ? '⌃' : '⌄';
    $('panel-label').textContent = collapsed ? 'Show transit information' : 'Hide transit information';
}
function setCollapsed(value) { setPanelState(value ? 'collapsed' : 'half'); }
const handle = $('collapse');
let startY = null;
let suppressClick = false;
handle.addEventListener('pointerdown', event => {
    startY = event.clientY;
    suppressClick = false;
    handle.setPointerCapture?.(event.pointerId);
});
handle.addEventListener('pointerup', event => {
    if (startY === null) return;
    const delta = event.clientY - startY;
    startY = null;
    if (Math.abs(delta) < 25) return;
    suppressClick = true;
    const index = panelStates.indexOf(panelState);
    setPanelState(panelStates[Math.max(0, Math.min(2, index + (delta < 0 ? 1 : -1)))]);
});
handle.addEventListener('pointercancel', () => { startY = null; suppressClick = false; });
handle.onclick = event => {
    if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
    suppressClick = false;
    setCollapsed(panelState !== 'collapsed');
};
setPanelState('half');
document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => showPage(b.dataset.page));
$('plan-map').onclick = () => showPage('planner');
setTimeout(() => { $('splash').hidden = true; }, 5000);

// InfoPoint departures: reuse the established stop endpoint and text parser.
const INFO = 'https://bus.wichitatransit.org/InfoPoint/Minimal/';
let departureRevision = 0;
async function showDepartures(stop) {
    const revision = ++departureRevision;
    $('departures').hidden = false;
    $('stop-title').textContent = stop.name;
    $('departure-list').replaceChildren();
    $('departure-status').textContent = 'Loading estimated departures…';
    const url = INFO + 'Departures/ForStop?stopId=' + encodeURIComponent(stop.id);
    $('source').href = url;
    try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw Error('HTTP ' + response.status);
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        doc.querySelectorAll('script,style,nav,footer,[hidden]').forEach(e => e.remove());
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        const groups = [];
        let group, updated = '';
        while (walker.nextNode()) {
            for (const line of walker.currentNode.textContent.split(/\n/).map(s => s.trim()).filter(Boolean)) {
                if (/last updated/i.test(line)) { updated = line; continue; }
                if (/^route\s*\d/i.test(line)) {
                    group = { name: line, times: [] }; groups.push(group);
                } else if (group && !/copyright|^done$/i.test(line)) {
                    group.times.push(...(line.match(/\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi) || []));
                }
            }
        }
        if (revision !== departureRevision) return;
        for (const entry of groups) {
            const section = document.createElement('div'); section.className = 'departure';
            const title = document.createElement('strong'); title.textContent = entry.name;
            const times = document.createElement('p'); times.textContent = entry.times.join(' · ') || 'No upcoming times returned.';
            section.append(title, times); $('departure-list').append(section);
        }
        $('departure-status').textContent = groups.length ? (updated || 'Estimated departures retrieved.') : 'No departures could be read. Check the Transit page below.';
    } catch (error) {
        if (revision === departureRevision) $('departure-status').textContent = 'Departure information unavailable. Use the Transit link below.';
    }
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
