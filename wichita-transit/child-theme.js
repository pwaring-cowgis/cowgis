'use strict';
(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const select = document.getElementById('theme');
    function update(value) {
        if (!['system', 'light', 'dark'].includes(value)) value = 'system';
        if (select) select.value = value;
        document.documentElement.dataset.theme = value === 'system' ? (media.matches ? 'dark' : 'light') : value;
    }
    function saved() { try { return localStorage.getItem('transit-theme') || 'system'; } catch { return 'system'; } }
    update(saved());
    media.addEventListener('change', () => update(saved()));
    window.addEventListener('message', event => {
        if (event.origin === location.origin && event.source === parent && event.data?.transitTheme) update(event.data.transitTheme);
    });
    if (window.parent !== window) {
        const header = document.querySelector('header');
        if (header) header.hidden = true;
    }
})();
