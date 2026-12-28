/* 🦌❤️🐶 离线缓存：网页文件存在手机里，没网也能打开
   - 页面：优先联网取最新，断网时用缓存
   - 脚本 / 样式 / 地图数据 / 图标：先用缓存秒开，后台悄悄更新
   - 同步用的 GitHub 接口不经过这里，照常联网 */
const VERSION = '20261228-photo';
const CACHE = 'puppy-love-' + VERSION;
const PAGES = [
  './', './index.html', './manifest.webmanifest',
  './travel/index.html', './travel/world/index.html', './travel/china/index.html',
  './calendar/index.html', './mailbox/index.html', './memo/index.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-96.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const assets = new Set();
    for (const p of PAGES) {
      try {
        const url = new URL(p, self.registration.scope).href;
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) continue;
        if (/\.html$|\/$/.test(url)) {
          const html = await res.clone().text();
          for (const m of html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|png|webmanifest|json)(?:\?[^"]*)?)"/g)) {
            assets.add(new URL(m[1], url).href);
          }
        }
        await cache.put(url, res);
      } catch (e) { /* 某个文件失败不影响整体安装 */ }
    }
    await Promise.all([...assets].map(async u => {
      try { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await cache.put(u, r); } catch (e) {}
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('puppy-love-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // GitHub 同步接口等外部请求不拦截

  // 页面：联网优先（4 秒超时），断网用缓存
  if (req.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), timeout(4000)]);
        if (res && res.ok) cache.put(req.url.split('#')[0].split('?')[0], res.clone());
        return res;
      } catch (e) {
        return (await cache.match(req, { ignoreSearch: true }))
            || (await cache.match(new URL('./index.html', self.registration.scope).href))
            || new Response('<meta charset="utf-8"><p style="font:16px sans-serif;padding:40px;text-align:center">暂时没有网络，联网后再打开这一页吧 🐾</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // 初始数据文件：联网优先
  if (url.pathname.endsWith('records.json')) {
    event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || new Response('{"records":[]}', { headers: { 'Content-Type': 'application/json' } })));
    return;
  }

  // 其它静态文件：先用缓存，后台更新
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const net = fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { event.waitUntil(net); return hit; }
    return (await net) || (await cache.match(req, { ignoreSearch: true })) || Response.error();
  })());
});
