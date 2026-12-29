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
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f5f6fd' : '#101123');
  },
};
window.ppTheme.apply();
// an earlier version could save a GitHub key in the browser; this one never needs it
try { localStorage.removeItem('pp-key'); } catch { /* storage is off, so there is nothing to remove */ }
