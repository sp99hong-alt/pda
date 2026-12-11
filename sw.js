// 오프라인 동작용 서비스 워커. 앱 파일을 바꾸면 VERSION을 올리세요.
// 2026-12-11: 와이파이가 되면 항상 서버의 최신 파일(네트워크 먼저), 안 되면 PDA에 저장된 파일(캐시).
//             설치 때 브라우저 HTTP 캐시를 거치지 않음(GitHub Pages 10분 캐시 때문에 예전 파일이 들어가던 문제)
const VERSION = 'pda-v2.2.1';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'db.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/mh_logo.png', 'icons/cello_logo.png'];
const NET_WAIT_MS = 4000;   // 이 시간 안에 서버 응답이 없으면 저장된 파일로

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 같은 출처의 GET: 네트워크 먼저(받으면 저장), 실패하거나 늦으면 저장된 파일. 서버(API) 요청은 건드리지 않음
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then(cache => new Promise(resolve => {
    let done = false;
    const fromCache = async () => {
      if (done) return;
      const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      if (hit && !done) { done = true; resolve(hit); }
      return hit;
    };
    const timer = setTimeout(fromCache, NET_WAIT_MS);
    // 이동(navigate) 요청은 Request 로 다시 만들 수 없으므로 주소로 받음 (Chrome 79)
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      clearTimeout(timer);
      if (res && res.ok) cache.put(req, res.clone());
      if (!done) { done = true; resolve(res); }
    }).catch(async () => {
      clearTimeout(timer);
      const hit = await fromCache();
      if (!hit && !done) { done = true; resolve(Response.error()); }
    });
  })));
});
