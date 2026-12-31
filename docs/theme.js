// The site has one address, so that a login on one isn't missing on the other. Cloudflare can't do this for a whole address from a file.
if (location.hostname === 'www.pokeprice.org') location.replace('https://pokeprice.org' + location.pathname + location.search + location.hash);
// The old address, on GitHub Pages. Links people saved still open the same page.
if (location.hostname === 'v0ssss.github.io') location.replace('https://pokeprice.org/' + location.search + location.hash);
// Runs before the page draws, so the wrong theme never flashes.
// Auto = light from 7 am to 7 pm on this device, dark otherwise.
window.ppTheme = {
  get() { try { return localStorage.getItem('pp-theme') || 'auto'; } catch { return 'auto'; } },
  set(mode) { try { localStorage.setItem('pp-theme', mode); } catch { /* private window: lasts until the page closes */ } this.apply(mode); },
  apply(mode = this.get()) {
    const h = new Date().getHours(), light = mode === 'auto' ? h >= 7 && h < 19 : mode === 'light';
    document.documentElement.classList.toggle('light', light);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f5f6ff' : '#101122');
  },
};
window.ppTheme.apply();
// While an update to the site is going out, its scripts can be a mix of old and new for a few seconds, and none of them run. Then this tries
// the page again, three times at most, and after that shows every shop, because the slider and the button for the rest need a script. app.js sets ppStarted once it's running.
addEventListener('error', e => {
  if (window.ppStarted || !(e.target.tagName === 'SCRIPT' ? e.target.src : e.filename || '').startsWith(location.origin)) return;
  try {
    const tries = Number(sessionStorage.getItem('pp-tries')) || 0;
    if (tries < 3) { sessionStorage.setItem('pp-tries', tries + 1); setTimeout(() => location.reload(), 2000 * (tries + 1)); }
    else document.querySelector('.item.still')?.classList.remove('still');
  } catch { /* nowhere to count the tries, so don't start */ }
}, true);
addEventListener('load', () => { try { if (window.ppStarted) sessionStorage.removeItem('pp-tries'); } catch { /* storage is off */ } });
// an earlier version could save a GitHub key in the browser; this one never needs it
try { localStorage.removeItem('pp-key'); } catch { /* storage is off, so there is nothing to remove */ }
