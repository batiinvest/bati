// pwa.js — 앱 설치(PWA): 서비스 워커 등록 · '앱으로 설치' 버튼 · 연결 끊김 알림 (12-13)
//   · 크롬/엣지/안드로이드 : beforeinstallprompt를 잡아 두었다가 버튼에서 prompt()
//                           (preventDefault는 안 함 — 브라우저 자체 설치 안내도 그대로 뜸)
//   · 아이폰/아이패드      : 설치 API가 없어 '공유 → 홈 화면에 추가' 안내 창
//   · 이미 앱으로 열렸으면(standalone) 버튼을 숨김
//   버튼은 data-pwa-install 속성이 붙은 요소(로그인 화면·사이드바 아래) — 처음엔 .hidden
//   캐시 규칙은 /sw.js 머리말 참고

const PWA = { prompt: null };

function pwaIsStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

function pwaIsIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // 데스크톱 모드 아이패드
}

function pwaRefreshButtons() {
  const show = !pwaIsStandalone() && (!!PWA.prompt || pwaIsIOS());
  document.querySelectorAll('[data-pwa-install]').forEach(b => b.classList.toggle('hidden', !show));
}

async function pwaInstall() {
  const p = PWA.prompt;
  if (p) {
    PWA.prompt = null;                 // prompt()는 이벤트당 한 번만
    p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') toast('설치했습니다 — 홈 화면이나 시작 메뉴에서 여세요', 'success');
    pwaRefreshButtons();
    return;
  }
  if (pwaIsIOS()) { pwaIosGuide(); return; }
  toast("브라우저 주소창 오른쪽 설치 아이콘이나 메뉴의 '앱 설치'를 눌러 주세요", 'info');
}

function pwaIosGuide() {
  document.getElementById('m-pwa-ios')?.remove();
  const ov = document.createElement('div');
  ov.id = 'm-pwa-ios';
  ov.className = 'modal-overlay open';
  ov.onclick = ev => { if (ev.target === ov) ov.remove(); };
  ov.innerHTML = `
    <div class="modal" style="width:360px">
      <div class="modal-header"><span class="modal-title">홈 화면에 추가</span>
        <button class="modal-close" onclick="document.getElementById('m-pwa-ios').remove()">×</button></div>
      <ol class="pwa-steps">
        <li>Safari 아래(아이패드는 위)의 <b>공유</b> 버튼
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 1.8v8.4M5.2 4.4L8 1.6l2.8 2.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 6.5H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1h-1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
          을 누릅니다.</li>
        <li>목록을 내려 <b>홈 화면에 추가</b>를 누릅니다.</li>
        <li>오른쪽 위 <b>추가</b>를 누르면 홈 화면에 BatiInvest 아이콘이 생깁니다.</li>
      </ol>
      <div class="pwa-note">앱에서는 처음 한 번 다시 로그인해야 합니다(사파리와 로그인이 따로 저장됨).</div>
    </div>`;
  document.body.appendChild(ov);
}

window.addEventListener('beforeinstallprompt', e => { PWA.prompt = e; pwaRefreshButtons(); });
window.addEventListener('appinstalled', () => { PWA.prompt = null; pwaRefreshButtons(); });
window.addEventListener('offline', () => toast('인터넷 연결이 끊겼습니다 — 연결되면 다시 불러오세요', 'error'));
window.addEventListener('online',  () => toast('다시 연결됐습니다', 'success'));

if ('serviceWorker' in navigator) {
  if (location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .catch(e => console.warn('[pwa] 서비스 워커 등록 실패:', e.message));
    });
  } else {
    // 로컬 미리보기(http://localhost)에선 쓰지 않음 — js를 고쳐도 ?v=는 커밋 때 훅이 올리므로
    // 캐시가 옛 파일을 계속 줄 수 있다. 예전에 깔린 것도 지움.
    navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
    if (window.caches) caches.keys().then(ks => ks.filter(k => k.startsWith('bati-')).forEach(k => caches.delete(k))).catch(() => {});
  }
}

pwaRefreshButtons();
