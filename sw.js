/* 출동일지 서비스 워커
   · 앱 셸(HTML·manifest·아이콘)만 캐시해서 오프라인에서도 열린다.
   · 화면(index.html)은 네트워크 우선 — 새 버전을 올리면 바로 반영된다.
   · 구글 시트(Apps Script) 호출은 캐시하지 않고 네트워크로만 통과시킨다. */
var CACHE = 'chuldo-shell-v10';
var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];
/* 캐시하면 안 되는 곳 (시트 백업 API) */
var NO_CACHE_HOSTS = ['script.google.com', 'script.googleusercontent.com'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  /* 다른 주소(구글 시트 API·JSONP 포함)는 손대지 않고 네트워크로 넘긴다 */
  if (url.origin !== self.location.origin) return;
  if (NO_CACHE_HOSTS.indexOf(url.hostname) >= 0) return;

  /* 화면 이동: 네트워크 우선, 실패하면 캐시된 앱 셸 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (hit) {
          return hit || caches.match('./');
        });
      })
    );
    return;
  }

  /* 나머지 파일: 캐시 먼저 주고, 뒤에서 새 버전으로 조용히 갱신 */
  event.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
