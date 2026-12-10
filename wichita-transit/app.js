'use strict';
const theme = document.getElementById('theme');
const media = matchMedia('(prefers-color-scheme: dark)');
const pages = ['home', 'trips', 'routes', 'tracking', 'tickets'];
try { theme.value = localStorage.getItem('transit-theme') || 'system'; } catch {}
if (!theme.value) theme.value = 'system';
function applyTheme() {
    document.documentElement.dataset.theme = theme.value === 'system' ? (media.matches ? 'dark' : 'light') : theme.value;
    try { localStorage.setItem('transit-theme', theme.value); } catch {}
    for (const frame of document.querySelectorAll('iframe')) {
        frame.contentWindow?.postMessage({ transitTheme: theme.value }, location.origin);
    }
}
theme.addEventListener('change', applyTheme);
media.addEventListener('change', applyTheme);
for (const frame of document.querySelectorAll('iframe')) frame.addEventListener('load', applyTheme);
function show(page) {
    if (!pages.includes(page)) page = 'home';
    document.getElementById('home').hidden = page !== 'home';
    document.getElementById('workspace').hidden = page === 'home';
    for (const id of pages.slice(1)) {
        const element = document.getElementById(id);
        element.hidden = id !== page;
        if (id === page && element.tagName === 'IFRAME' && !element.hasAttribute('src')) element.src = `${id}/index.html`;
    }
    for (const button of document.querySelectorAll('nav button')) {
        if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    }
}
for (const button of document.querySelectorAll('[data-page]')) button.addEventListener('click', () => { location.hash = button.dataset.page; });
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
applyTheme();
show(location.hash.slice(1));
let installPrompt;
const install = document.getElementById('install');
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; install.hidden = false; });
install.addEventListener('click', async () => { if (installPrompt) { await installPrompt.prompt(); installPrompt = null; install.hidden = true; } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
