// sw.js — BatiInvest PWA 서비스 워커 (12-13)
//
// 무엇을 어떻게 담아 두나
//   · 화면(index.html) : 네트워크 먼저. 배포하면 다음 실행에 바로 새 화면이 뜬다.
//                        담아 둔 화면이 있으면 4초까지만 기다리고(느린 와이파이), 끊기면 담아 둔 것.
//   · js/css (?v=N)    : 주소가 곧 버전(pre-commit 훅이 +1) → 담아 둔 것을 바로 쓰고 뒤에서도 새로 받아 둔다.
//                        (훅이 ?v=를 못 올린 커밋도 다음 실행엔 반영되게 — 10-18 OneDrive 잠금 사례)
//                        같은 파일의 옛 번호는 지운다.
//   · 아이콘(icons/)·로고(brand/)·매니페스트, jsdelivr(Supabase SDK·Chart.js·Pretendard) : 담아 둔 것을 바로 쓰고 뒤에서 갱신.
//   · 그 밖(Supabase 데이터·로그인, 네이버 로고 등)은 손대지 않는다 — 데이터는 언제나 서버에서 새로.
//
// sw.js가 한 글자라도 바뀌면 브라우저가 새 워커를 깐다. 담는 방식이 바뀌어 옛 캐시를 버려야 하면
// VER를 올릴 것 — activate에서 이름이 다른 옛 캐시를 지운다.
// 로컬 미리보기(http://localhost)에선 js/pwa.js가 등록하지 않는다(커밋 전 수정분이 가려지지 않게).

const VER = 'v6';   // v6(12-20): 로고 D3(남색 바탕 + 국기 3단 BATI + 노란 INVEST, A 가로획 흰 칸 안)로 교체 · v5(12-19): 로고 D2(위 블라우·아래 그라나 + 국기 3단 BATI + 남색 테두리)로 교체 · v4(12-19): 로고 D1(바르사 대각선 + 국기 모래시계)로 교체 · v3(12-17): 로고 교체(모래시계 심볼 + BATI 글자) — 옛 아이콘 캐시 버림 · v2(12-17): 옛 B 아이콘 버림
const C_SHELL = `bati-shell-${VER}`;   // index.html
const C_ASSET = `bati-asset-${VER}`;   // 우리 js/css/아이콘/매니페스트
const C_CDN   = `bati-cdn-${VER}`;     // cdn.jsdelivr.net
const KEEP = [C_SHELL, C_ASSET, C_CDN];
const SHELL_KEY = '/index.html';
const PAGE_WAIT_MS = 4000;

// ── 설치: 화면과 화면이 부르는 js/css를 미리 담아 둠(실패해도 설치는 진행 — 다음 방문에 채워짐)
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try {
      const res = await fetch('/', { cache: 'no-cache' });
      if (!res.ok) return;
      const html = await res.clone().text();
      await (await caches.open(C_SHELL)).put(SHELL_KEY, res);
      const urls = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+\?v=\d+)"/g)].map(m => '/' + m[1]);
      const ca = await caches.open(C_ASSET);
      await Promise.allSettled(
        [...urls, '/manifest.webmanifest', '/icons/bati-d3-192.png', '/icons/bati-d3-512.png', '/brand/bati-d3-wordmark-inline.svg', '/brand/bati-d3-wordmark-inline-light.svg'].map(u => ca.add(u)));
    } catch (_) { /* 오프라인에서 설치됨 — 다음 방문에 채움 */ }
  })());
});

// ── 켜짐: 옛 캐시 정리 · 화면 요청 미리 받기(navigation preload) · 열린 탭도 바로 이 워커로
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('bati-') && !KEEP.includes(k)) await caches.delete(k);
    }
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (_) {}
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') return e.respondWith(pageFirst(e));
    if (/^\/(js|css)\//.test(url.pathname)) {
      return e.respondWith(url.searchParams.has('v') ? assetSWR(e, url) : fetch(req));
    }
    if (/^\/(icons|brand)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
      return e.respondWith(staleWhileRevalidate(e, C_ASSET, false));
    }
    return;   // sw.js 등 — 브라우저에 맡김
  }
  if (url.hostname === 'cdn.jsdelivr.net') return e.respondWith(staleWhileRevalidate(e, C_CDN, true));
  // 그 밖의 출처(Supabase 등)는 손대지 않음
});

// 화면: 네트워크 먼저 → 담아 둔 것 → 오프라인 안내
function pageFirst(e) {
  let saved = Promise.resolve();
  const net = (async () => {
    const pre = await Promise.resolve(e.preloadResponse).catch(() => null);
    const res = pre || await fetch(e.request);
    if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
      const copy = res.clone();
      saved = caches.open(C_SHELL).then(c => c.put(SHELL_KEY, copy));
    }
    return res;
  })();
  e.waitUntil(net.then(() => saved).catch(() => {}));

  return (async () => {
    const cached = await caches.match(SHELL_KEY, { cacheName: C_SHELL });
    if (!cached) return net.catch(() => offlinePage());
    const late = new Promise(r => setTimeout(() => r(null), PAGE_WAIT_MS));
    try { return (await Promise.race([net, late])) || cached; }
    catch (_) { return cached; }
  })();
}

// js/css(?v=N): 담아 둔 것을 바로 주고 뒤에서 새로 받아 둠(내용이 같으면 ETag로 보고 건너뜀).
// 새 번호를 처음 담을 때 같은 파일의 옛 번호는 지운다.
async function assetSWR(e, url) {
  const c = await caches.open(C_ASSET);
  const hit = await c.match(e.request);
  let saved = Promise.resolve();
  const net = fetch(e.request).then(res => {
    const same = hit && res.headers.get('etag') && res.headers.get('etag') === hit.headers.get('etag');
    if (res.ok && !same) {
      const copy = res.clone();
      saved = (async () => {
        await c.put(e.request, copy);
        if (hit) return;
        for (const k of await c.keys()) {
          const u = new URL(k.url);
          if (u.pathname === url.pathname && u.search !== url.search) await c.delete(k);
        }
      })();
    }
    return res;
  });
  e.waitUntil(net.then(() => saved).catch(() => {}));
  return hit || net;
}

// 담아 둔 것을 바로 주고 뒤에서 새로 받아 둠.
// cors=true: <script>·<link>의 no-cors 요청도 CORS로 받아(jsdelivr는 허용) 불투명 응답을 담지 않게 함.
async function staleWhileRevalidate(e, name, cors) {
  const req = e.request;
  const c = await caches.open(name);
  const hit = await c.match(req, { ignoreVary: true });
  const get = (cors && req.mode === 'no-cors')
    ? fetch(req.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(req))
    : fetch(req);
  let saved = Promise.resolve();
  const net = get.then(res => {
    if (res.ok) { const copy = res.clone(); saved = c.put(req, copy); }
    return res;
  });
  e.waitUntil(net.then(() => saved).catch(() => {}));
  if (hit) return hit;
  return net;
}

function offlinePage() {
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0"><title>BatiInvest — 오프라인</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e0d22;color:#f0f2f8;
font-family:'Apple SD Gothic Neo',-apple-system,'Malgun Gothic',sans-serif;text-align:center}
img{width:64px;height:64px;border-radius:14px}
p{color:#b3b8cd;font-size:14px;line-height:1.6}button{margin-top:8px;padding:8px 18px;border-radius:8px;border:1px solid #EDBB00;background:#EDBB00;color:#181733;font-weight:600;font-size:14px;cursor:pointer}</style>
</head><body><div><img src="/icons/bati-d3-192.png" alt="BatiInvest"><h2 style="font-size:18px;margin:16px 0 6px">인터넷에 연결되어 있지 않습니다</h2>
<p>연결되면 다시 열어 주세요.</p><button onclick="location.reload()">다시 시도</button></div></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
