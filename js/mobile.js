// mobile.js — 휴대폰 전용 동작 (12-17)
//  · 당겨서 새로고침: 설치한 앱(standalone)에는 브라우저 새로고침이 없어 화면 맨 위에서 아래로 당기면 다시 불러온다.
//    브라우저 탭은 자체 당겨서 새로고침이 있으므로 설치한 앱에서만 켠다.
//    다시 불러온 뒤 같은 화면으로 돌아온다(auth.js resumePage — 종목 리포트는 보던 종목까지).
//  · 하단 탭 바(.bnav)는 index.html + style.css, 활성 표시는 nav.js go()가 같이 맞춘다.

const MOB = { y0: null, x0: 0, pull: 0, armed: false, busy: false, el: null };
const _MOB_READY = 64;   // 이만큼(화면 px) 당기면 놓을 때 새로고침
const _MOB_MAX = 96;

function mobIsStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

// 다시 불러온 뒤 돌아올 자리 — 페이지는 nav.js go()가 매번 적고, 종목 리포트는 보던 종목을 여기서 더 적는다
function mobSaveResume() {
  try {
    if (A.page === 'report' && typeof _rpStock !== 'undefined' && _rpStock?.code) {
      sessionStorage.setItem('bati-rp-stock', JSON.stringify({ code: _rpStock.code, name: _rpStock.name || '' }));
    }
  } catch (e) {}
}

// F5·주소창 새로고침·앱 다시 열기 직전에도 보던 종목을 적어 둠(같은 탭 sessionStorage라 새 탭엔 안 넘어감)
window.addEventListener('pagehide', mobSaveResume);

function _mobIndicator() {
  if (MOB.el) return MOB.el;
  const el = document.createElement('div');
  el.className = 'ptr';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="hg-load"></span>';   // 로고 모래시계 — 손을 떼면 뒤집힘(.ptr.spin)
  document.body.appendChild(el);
  return (MOB.el = el);
}

function _mobBlocked(target) {
  // 창·시트·사이드바가 열려 있거나, 가로로 미는 표·입력칸 위에서 시작한 손가락은 무시
  if (document.querySelector('.modal-overlay.open, #m-stock-detail, .sidebar.open')) return true;
  if (document.getElementById('dashboard')?.classList.contains('hidden')) return true;
  return !!target.closest?.('input, textarea, select, [contenteditable="true"], canvas');
}

function _mobReset() {
  MOB.y0 = null; MOB.pull = 0; MOB.armed = false;
  if (MOB.el) { MOB.el.classList.remove('on', 'ready'); MOB.el.style.transform = ''; }
}

(function mobInitPullToRefresh() {
  if (!mobIsStandalone() || !matchMedia('(pointer: coarse)').matches) return;
  document.documentElement.classList.add('standalone');   // overscroll 튕김 끄기(style.css)

  window.addEventListener('touchstart', e => {
    if (MOB.busy || e.touches.length !== 1 || window.scrollY > 0 || _mobBlocked(e.target)) return;
    MOB.y0 = e.touches[0].clientY; MOB.x0 = e.touches[0].clientX;
  }, { passive: true });

  window.addEventListener('touchmove', e => {
    if (MOB.y0 == null) return;
    const dy = e.touches[0].clientY - MOB.y0, dx = Math.abs(e.touches[0].clientX - MOB.x0);
    if (window.scrollY > 0 || dy <= 0 || dx > dy) { _mobReset(); return; }   // 위로 밀거나 옆으로 밀면 취소
    MOB.pull = Math.min(_MOB_MAX, dy * 0.5);                                // 손가락 절반만 따라오게(저항감)
    MOB.armed = MOB.pull >= _MOB_READY;
    const el = _mobIndicator();
    el.classList.add('on');
    el.classList.toggle('ready', MOB.armed);
    el.style.transform = `translate(-50%, ${MOB.pull}px) rotate(${Math.round(MOB.pull / _MOB_READY * 300)}deg)`;
  }, { passive: true });

  const end = () => {
    if (MOB.y0 == null) return;
    if (!MOB.armed) { _mobReset(); return; }
    MOB.busy = true; MOB.y0 = null;
    const el = _mobIndicator();
    el.classList.add('spin');
    el.style.transform = `translate(-50%, ${_MOB_READY}px)`;
    mobSaveResume();
    setTimeout(() => location.reload(), 120);   // 돌기 시작한 걸 한 번 보여주고
  };
  window.addEventListener('touchend', end, { passive: true });
  window.addEventListener('touchcancel', _mobReset, { passive: true });
})();

// ── 표 첫 열 고정 (900px 이하) ──
// 옆으로 미는 표에서 어느 종목·날짜 줄인지 놓치지 않게. 페이지 CSS가 이미 고정 칸을 둔 표(기업 분석·투자노트·
// 실적 국면·수주잔고 등)는 그대로 두고, 나머지 표만 첫 칸을 고정한다. 첫 칸이 순위 숫자(좁은 칸)면 이름 칸까지 두 칸.
// 표는 데이터가 늦게 그려지고 정렬 때마다 다시 그려지므로 #content 변화를 보고(0.2초 모아서) 새 줄에만 입힌다.
const _MOB_NARROW = matchMedia('(max-width: 900px)');

// 계산된 바탕색 → [r,g,b,a] (rgb()/rgba()/color(srgb …) 모두 — color-mix 결과는 color(srgb …)로 나옴)
function _mobRGBA(c) {
  let m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
  m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/.exec(c);
  if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] == null ? 1 : +m[4]];
  return [0, 0, 0, 0];
}
// el부터 위로 올라가며 반투명 바탕을 겹쳐 실제로 보이는 불투명색을 구함 — 고정 칸이 반투명이면 밑으로 밀려 들어간 글자가 비침
function _mobOpaqueBg(el, stop) {
  const layers = [];
  for (let n = el; n && n !== stop; n = n.parentElement) {
    const c = _mobRGBA(getComputedStyle(n).backgroundColor);
    if (c[3] > 0) layers.push(c);
    if (c[3] >= 1) break;
  }
  let [r, g, b] = layers.length && layers[layers.length - 1][3] >= 1 ? layers.pop() : _mobRGBA(getComputedStyle(document.body).backgroundColor);
  for (const [r2, g2, b2, a] of layers.reverse()) { r = r2 * a + r * (1 - a); g = g2 * a + g * (1 - a); b = b2 * a + b * (1 - a); }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

function mobFreezeTables() {
  if (!_MOB_NARROW.matches) return;
  for (const t of document.querySelectorAll('#content table:not([data-fz-own])')) {
    const first = t.tBodies[0]?.rows[0];
    if (!first || first.cells.length < 3) continue;
    let box = t.parentElement;
    while (box && box.id !== 'content' && !/(auto|scroll)/.test(getComputedStyle(box).overflowX)) box = box.parentElement;
    if (!box || box.id === 'content' || box.scrollWidth <= box.clientWidth + 4) continue;
    if (!t.dataset.fz) {
      // 페이지가 자체로 고정한 칸이 있으면 손대지 않음
      if ([...first.cells].some(c => !c.classList.contains('mob-fz') && getComputedStyle(c).position === 'sticky')) { t.dataset.fzOwn = '1'; continue; }
      const c0 = first.cells[0];
      const rank = /^\d{1,3}$/.test(c0.textContent.trim()) && c0.offsetWidth < 48;
      t.dataset.fz = rank ? `2:${c0.offsetWidth}` : '1:0';
    }
    const [n, w0] = t.dataset.fz.split(':').map(Number);
    for (const r of t.rows) {
      if (r.dataset.fz) continue;
      r.dataset.fz = '1';
      for (let i = 0; i < n && i < r.cells.length; i++) {
        const c = r.cells[i];
        if (c.colSpan > 1) break;          // 묶음 머리 줄(가로로 긴 칸)은 고정하지 않음
        c.style.backgroundColor = _mobOpaqueBg(c, null);   // 칸·줄·표·카드 바탕을 겹친 불투명색(겉보기 같음)
        c.classList.add('mob-fz');
        c.style.left = (i === 0 ? 0 : w0) + 'px';
        if (i === n - 1) c.classList.add('mob-fz-edge');
      }
    }
  }
}

// ── 키보드가 떴을 때만 하단 탭 바 숨김 (12-20) ──
// 글 쓰는 칸에 커서가 있고, 보이는 화면 높이가 키보드 없을 때보다 150px 넘게 줄었을 때만 html.kb-open.
// 체크박스·고르기 상자·자동 커서는 키보드가 없으니 탭 바가 그대로 남는다. 키보드를 내리면(뒤로 가기) 커서가 남아도 다시 보임.
(function mobKeyboardWatch() {
  const vv = window.visualViewport;
  if (!vv) return;
  const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color])'
    + ':not([type=button]):not([type=submit]):not([type=file]), textarea, [contenteditable="true"]';
  let full = vv.height * vv.scale;
  const update = () => {
    const h = vv.height * vv.scale;   // 손가락으로 확대한 만큼은 빼고 본 높이
    const typing = !!document.activeElement?.matches?.(TYPING);
    if (!typing) full = h;            // 키보드 없을 때 높이를 기준으로(화면 돌리기도 여기서 따라감)
    document.documentElement.classList.toggle('kb-open', typing && full - h > 150);
  };
  vv.addEventListener('resize', update);
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', () => setTimeout(update, 0));
})();

(function mobInitFreeze() {
  const content = document.getElementById('content');
  if (!content) return;
  let t = 0;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(mobFreezeTables, 200); })
    .observe(content, { childList: true, subtree: true });
})();
