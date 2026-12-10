(() => {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const key = 'wichita-parks-theme';
  let preference = 'system';
  try { const saved = localStorage.getItem(key); if (['system','light','dark'].includes(saved)) preference = saved; } catch (_) {}
  function apply() {
    document.documentElement.dataset.theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
  }
  apply();
  if (media.addEventListener) media.addEventListener('change', apply); else media.addListener(apply);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('theme-select');
    select.value = preference;
    select.addEventListener('change', () => {
      preference = select.value;
      try { localStorage.setItem(key, preference); } catch (_) {}
      apply();
    });
  });
})();
