// Shows phone notifications. The browser runs this by itself when one arrives, even when the site isn't open, and only for people who turned them on:
// see phone.js. It does nothing else. It keeps no copies of pages, and never comes between the site and the internet.
const inside = to => { try { const u = new URL(to, location.origin); return u.origin === location.origin ? u.href : null; } catch { return null; } };

addEventListener('install', () => skipWaiting());

addEventListener('push', e => {
  let m = {};
  try { m = e.data.json() || {}; } catch { /* it still has to show something, or phones stop delivering them */ }
  const words = s => typeof s === 'string' ? s : '';
  e.waitUntil(registration.showNotification(words(m.title) || 'Something you watch has changed', {
    body: words(m.body), tag: words(m.tag) || 'pokeprice', lang: 'en-AU', icon: /^https:\/\//.test(m.icon) ? m.icon : '/icon-192.png', badge: '/icon-mark.png',
    ...(m.at > 0 ? {timestamp: m.at * 1000} : {}), data: {to: words(m.to)},
  }));
});

addEventListener('notificationclick', e => {
  e.notification.close();
  const to = inside(e.notification.data?.to || '/watchlist') || location.origin + '/watchlist';
  e.waitUntil((async () => {
    // an iPhone's home screen app is one window, so show the page in it. Anywhere else, a new tab leaves the one they were using alone
    const [app] = /iPhone|iPad/.test(navigator.userAgent) ? await clients.matchAll({type: 'window', includeUncontrolled: true}) : [];
    if (!app) return clients.openWindow(to);
    await app.focus();
    app.postMessage({to: to.slice(location.origin.length)});
  })());
});
