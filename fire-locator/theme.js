/* Follow the operating system, ignoring any old saved override. */
(() => {
 const system = window.matchMedia('(prefers-color-scheme: dark)');
 function apply() {
  const resolved = system.matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#16212b' : '#133f3c');
 }
 system.addEventListener('change', apply);
 apply();
})();
