/* 타로 카드 보드 — Service Worker
   - 버전별 캐시(tarot-board-v1): 첫 방문 후 오프라인에서도 즉시 실행
   - HTML/내비게이션: network-first(온라인이면 최신, 오프라인이면 캐시)
   - 아이콘·매니페스트·폰트 등 정적 자산: cache-first + 백그라운드 갱신
*/
const CACHE = 'tarot-board-v1';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHTMLRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  if (accept.includes('text/html')) return true;
  return url.pathname.endsWith('/') || url.pathname.endsWith('.html');
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 외부 폰트(Google Fonts / jsDelivr) — cache-first, 실패해도 앱 동작에는 영향 없음
  if (url.origin !== self.location.origin) {
    if (request.destination === 'font' || request.destination === 'style' || url.hostname.includes('font')) {
      // CSS는 응답 본문을 캐시, 폰트 파일은 불투명(opaque) 응답이라도 캐시 가능
      event.respondWith(
        caches.match(request).then((cached) => {
          const net = fetch(request).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
            }
            return res;
          }).catch(() => cached || Response.error());
          return cached || net;
        })
      );
    }
    return;
  }

  if (isHTMLRequest(request, url)) {
    // network-first: 온라인에서는 최신 HTML, 오프라인에서는 캐시된 index.html
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => {
              c.put('./index.html', copy.clone());
              return c.put('./', copy);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 정적 자산: cache-first + 백그라운드 갱신
  event.respondWith(
    caches.match(request).then((cached) => {
      const net = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
