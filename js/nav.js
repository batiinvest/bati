// nav.js — 페이지 라우팅, 화면 전환
// 페이지 타이틀·함수명은 pages.js의 PAGE_META를 단일 소스로 참조

// 텔레그램 묶음 화면 — 사이드바 '텔레그램'·하단 탭 '텔레그램'과 같은 목록
const TG_PAGES = ['overview', 'rooms', 'members', 'notice', 'company', 'pro', 'botconfig', 'logs'];

function go(page) {
  // viewer 접근 제한
  if (typeof canAccess === 'function' && !canAccess(page)) {
    toast('접근 권한이 없습니다. 관리자에게 문의하세요.', 'error');
    return;
  }
  // 이전 페이지 정리 훅 — PAGE_META.onUnload (타이머·폴링 등, 유령 재로드 방지)
  const prevMeta = PAGE_META[A.page];
  if (prevMeta?.onUnload && typeof window[prevMeta.onUnload] === 'function') {
    try { window[prevMeta.onUnload](); } catch (e) { console.warn('[onUnload]', e); }
  }
  A.page = page;
  try { sessionStorage.setItem('bati-page', page); } catch (e) {}   // 다시 불러와도 같은 화면(resumePage)
  closeSidebar();
  // 한 메뉴가 탭으로 묶인 여러 페이지를 대표할 수 있다(data-page-alt, 공백 구분).
  // 예: '기업 분석' 메뉴는 financials·screener 두 페이지에서 모두 활성 유지.
  document.querySelectorAll('.nav-item, .bnav-item[data-page]').forEach(el =>
    el.classList.toggle('active',
      el.dataset.page === page ||
      (el.dataset.pageAlt || '').split(' ').includes(page)));
  const meta = PAGE_META[page];
  document.getElementById('page-title').textContent = meta?.title || '';
  // 텔레그램 화면 공통 꾸밈(한글 단어 안 끊김·카드 격자 등, style.css .tg-pages)
  document.getElementById('content')?.classList.toggle('tg-pages', TG_PAGES.includes(page));
  document.getElementById('content')?.classList.toggle('inv-page', page === 'investment');   // 시황 휴대폰 카드 가볍게(style.css)

  // ADMIN 페이지에서만 탑바 채널 운영 버튼 표시
  const adminPages = [...TG_PAGES, 'stocks', 'team', 'settings'];
  const adminActions = document.getElementById('topbar-admin-actions');
  if (adminActions) adminActions.style.display = adminPages.includes(page) ? '' : 'none';

  draw();
}

// 로그인 직후 첫 화면 — 같은 탭에서 다시 불러온 거면(당겨서 새로고침·F5) 보던 화면으로, 새로 연 앱이면 오늘의 시황.
// 종목 리포트는 보던 종목까지(mobile.js mobSaveResume가 적어 둠)
function resumePage() {
  let page = null, stock = null;
  try {
    page = sessionStorage.getItem('bati-page');
    stock = JSON.parse(sessionStorage.getItem('bati-rp-stock') || 'null');
    sessionStorage.removeItem('bati-rp-stock');
  } catch (e) {}
  if (!page || !PAGE_META[page] || (typeof canAccess === 'function' && !canAccess(page))) page = 'investment';
  if (page === 'report' && stock?.code && typeof openReportFor === 'function') { openReportFor(stock.code, stock.name); return; }
  go(page);
}

function draw() {
  const el   = document.getElementById('content');
  const meta = PAGE_META[A.page] || PAGE_META['overview'];
  const fn   = window[meta.fn];

  el.innerHTML = typeof fn === 'function' ? fn() : '';

  // onLoad 콜백 실행
  if (meta.onLoad && typeof window[meta.onLoad] === 'function') {
    window[meta.onLoad]();
  }

  // 채팅방 검색 input — draw() 재렌더링 없이 목록만 부분 업데이트 (IME 근본 해결)
  const inp = document.getElementById('room-search-input');
  if (inp) {
    let composing = false;
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend',   () => {
      composing = false;
      A.q = inp.value;
      if (typeof _filterAndRenderRooms === 'function') _filterAndRenderRooms();
    });
    inp.addEventListener('input', () => {
      if (composing) return;
      A.q = inp.value;
      if (typeof _filterAndRenderRooms === 'function') _filterAndRenderRooms();
    });
    // 마우스 화면에서만 자동 커서 — 휴대폰은 커서가 들어가면 키보드가 뜨고 하단 탭 바가 숨어
    // '텔레그램 탭을 누르면 탭 바가 사라짐'(12-20)
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }
}

// ── Pages ──

// ══════════════════════════════════════════
//  사이드바 묶음 접기 · 즐겨찾기 (12-17 사용자 결정: 질문별 6묶음 + 즐겨찾기 + 묶음 접기)
//  - 묶음 이름을 누르면 접힘. 접어도 지금 보는 화면의 메뉴는 남김(style.css .nav-grp.folded)
//  - 메뉴 옆 ☆를 누르면 맨 위 '즐겨찾기'에 고정. 고른 순서대로, 기기마다 localStorage에 기억
//  - 12-20 텔레그램·관리도 같은 묶음으로(예전엔 맨 아래 접힌 '관리', toggleAdminNav — 지움)
// ══════════════════════════════════════════
const NAV_FOLD_KEY = 'bati-nav-fold';
const NAV_FAV_KEY = 'bati-nav-fav';
const _NAV_STAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.2L8 11.5l-3.8 2 .7-4.2-3.1-3 4.3-.6z"/></svg>';

function _navLoad(key) {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function _navSave(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {}
}

function navToggleSec(sec) {
  const head = document.querySelector(`.nav-sec-fold[data-sec="${sec}"]`);
  const grp = document.querySelector(`.nav-grp[data-grp="${sec}"]`);
  if (!head || !grp) return;
  const folded = grp.classList.toggle('folded');
  head.classList.toggle('folded', folded);
  head.setAttribute('aria-expanded', String(!folded));
  const set = new Set(_navLoad(NAV_FOLD_KEY));
  folded ? set.add(sec) : set.delete(sec);
  _navSave(NAV_FOLD_KEY, [...set]);
}

function navFavToggle(e, page) {
  e.stopPropagation();   // 메뉴로 이동하지 않고 별만
  const fav = _navLoad(NAV_FAV_KEY);
  const i = fav.indexOf(page);
  i >= 0 ? fav.splice(i, 1) : fav.push(page);
  _navSave(NAV_FAV_KEY, fav);
  navRenderFav();
}

// 즐겨찾기 묶음 다시 그리기 — 원래 메뉴를 복제(활성 표시·data-page-alt·보는 사람 숨김이 그대로 적용됨)
function navRenderFav() {
  const box = document.getElementById('nav-fav'), head = document.getElementById('nav-sec-fav');
  if (!box || !head) return;
  const fav = _navLoad(NAV_FAV_KEY);
  box.innerHTML = '';
  for (const page of fav) {
    const src = document.querySelector(`.nav-grp[data-grp] .nav-item[data-page="${page}"]`);
    if (!src || src.classList.contains('hidden')) continue;
    const c = src.cloneNode(true);
    c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));   // 같은 id가 둘 생기지 않게
    box.appendChild(c);
  }
  head.classList.toggle('hidden', !box.children.length);
  document.querySelectorAll('.nav .nav-star').forEach(b => {
    const on = fav.includes(b.dataset.star);
    b.classList.toggle('on', on);
    b.setAttribute('aria-label', on ? '즐겨찾기에서 빼기' : '즐겨찾기에 고정');
    b.setAttribute('aria-pressed', String(on));
  });
}

(function navInitMenu() {
  // 묶음 안 메뉴마다 별 버튼
  document.querySelectorAll('.nav-grp[data-grp] .nav-item[data-page]').forEach(el => {
    if (el.querySelector('.nav-star')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-star';
    b.dataset.star = el.dataset.page;
    b.innerHTML = _NAV_STAR;
    b.setAttribute('onclick', `navFavToggle(event,'${el.dataset.page}')`);
    el.appendChild(b);
  });
  // 접어 둔 묶음 되살리기
  for (const sec of _navLoad(NAV_FOLD_KEY)) {
    const head = document.querySelector(`.nav-sec-fold[data-sec="${sec}"]`);
    const grp = document.querySelector(`.nav-grp[data-grp="${sec}"]`);
    if (!head || !grp) continue;
    head.classList.add('folded'); head.setAttribute('aria-expanded', 'false');
    grp.classList.add('folded');
  }
  // 묶음 이름에서 Enter·Space로도 접기
  document.querySelectorAll('.nav-sec-fold').forEach(h => h.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navToggleSec(h.dataset.sec); }
  }));
  navRenderFav();
})();
