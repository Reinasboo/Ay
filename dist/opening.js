// Reserve the first paint for the reel while deferred scripts load.
if (!location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    new URLSearchParams(location.search).get('reduce') !== '1') {
  document.documentElement.classList.add('reel-first');
  setTimeout(() => document.documentElement.classList.remove('reel-first'), 5000);
}
