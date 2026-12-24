// nav.js — 페이지 라우팅, 화면 전환
// 페이지 타이틀·함수명은 pages.js의 PAGE_META를 단일 소스로 참조

// 텔레그램 화면 꾸밈 범위(style.css .tg-pages — 한글 단어 안 끊김·카드 격자 등). 메뉴 묶음과는 별개(12-21 메뉴를 나눠 옮긴 뒤에도 그대로)
const TG_PAGES = ['overview', 'rooms', 'members', 'notice', 'company', 'pro', 'botconfig', 'logs'];
// 휴대폰 손가락 36px 범위(style.css #content.tg-tab) = 위 + 종목 관리·팀원 관리·내 설정
const TG_TAB_PAGES = [...TG_PAGES, 'stocks', 'team', 'settings'];
// 사이드바 '텔레그램' 묶음 세 메뉴(채팅방 관리·공지 발송·멤버 관리)가 맡는 화면 — 휴대폰 맨 위 세 칸·탑바 채널 단추가 켜지는 곳
// (12-21 사용자 결정 '메뉴 나눠 옮기기': 채널 대시보드 → 채팅방 관리 '산업별 현황' 탭, 프로 채널 → 멤버 관리 '프로 멤버' 탭)
const TG_SEC_PAGES = ['rooms', 'overview', 'logs', 'notice', 'members', 'pro'];
// 하단 탭 하나가 사이드바 묶음 하나를 맡는 곳 — 그 화면들 맨 위에 묶음 메뉴를 한 줄 칸으로(12-21 '수급' 하단 탭 추가, 사용자 요청)
const SEC_NAV_GRPS = {
  telegram: { pages: TG_SEC_PAGES, label: '텔레그램 메뉴' },
  flow:     { pages: ['sectorosc', 'flowrank', 'activeetf', 'etfshares'], label: '수급 메뉴' },
};

// 휴대폰 맨 위 한 줄 칸 — 텔레그램(채팅방·공지·멤버)·수급(업종·일별·액티브 ETF·ETF 좌수).
// 텔레그램: 12-20 칩 두세 줄, 12-21 오전 '제목을 누르면 메뉴 창'("직관적이지 않아")을 거쳐 메뉴를 텔레그램 3 + 관리자 3 + 내 설정으로
// 나눈 뒤 남은 세 개만 한 줄에 다 보이게. 이름은 사이드바 data-short, 권한으로 숨긴 메뉴(멤버 관리 = admin만)는 빠짐.
// 넓은 화면은 CSS가 숨김(사이드바가 같은 일). 이름(_tgSecNav·.tg-secnav)은 텔레그램 때 지은 그대로
function _tgSecNav(page) {
  let nav = document.getElementById('tg-secnav');
  const grp = Object.keys(SEC_NAV_GRPS).find(g => SEC_NAV_GRPS[g].pages.includes(page));
  if (!grp) { if (nav) nav.hidden = true; return; }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'tg-secnav';
    nav.className = 'tg-secnav';
    document.getElementById('content')?.before(nav);
  }
  nav.setAttribute('aria-label', SEC_NAV_GRPS[grp].label);
  const items = [...document.querySelectorAll(`.nav-grp[data-grp="${grp}"] .nav-item[data-page]`)]
    .filter(el => !el.classList.contains('hidden') && !el.classList.contains('disabled'));
  nav.innerHTML = items.map(el => {
    const on = el.dataset.page === page || (el.dataset.pageAlt || '').split(' ').includes(page);
    return `<button type="button" class="tg-secnav-i${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''}`
      + ` onclick="go('${escJsStr(el.dataset.page)}')">${escapeHtml(el.dataset.short || '')}</button>`;
  }).join('');
  nav.hidden = items.length < 2;   // 한 칸뿐이면(권한) 줄 자체가 쓸모없음
}

// 넓은 화면 왼쪽 메뉴: 지금 화면 메뉴가 메뉴 칸 밖이면 그 자리로 내림(12-20 점수 — 텔레그램 묶음이 2.4화면 아래라 어디인지 안 보였음)
// 즐겨찾기 복제본이든 원래 메뉴든 하나라도 보이면 그대로 둔다(사용자가 내려 둔 자리 존중). 접힌 묶음도 활성 메뉴는 보임(style.css .nav-grp.folded)
function navRevealActive() {
  const nav = document.querySelector('#sidebar .nav');
  if (!nav || !nav.clientHeight) return;
  const nr = nav.getBoundingClientRect();
  const act = [...nav.querySelectorAll('.nav-item.active')].filter(el => el.getBoundingClientRect().height > 0);
  if (!act.length || act.some(el => { const r = el.getBoundingClientRect(); return r.top >= nr.top && r.bottom <= nr.bottom; })) return;
  const el = act.find(e => !e.closest('.nav-fav')) || act[0];
  const r = el.getBoundingClientRect();
  nav.scrollTop += (r.top - nr.top) - (nr.height - r.height) / 2;   // 메뉴 칸 가운데쯤
}

// ── 뒤로 가기(12-22, 12-23 화면 이동까지) ─────────────────────────────────────────
// 뒤로 가기 한 번 = 맨 위 창 닫기 → 잠깐 보기 창 닫기 → 방금 보던 화면으로. 창을 열거나 화면을 옮길 때 history에 한 칸씩 잡아 둠.
//  · 창 = 아래 '열린 창 목록'(winOpened) · 잠깐 보기 창(stock-detail.js) · 화면 = '지나온 화면'(NAVHIST)
// n = 지금 잡아 둔 칸 수(= 지나온 화면 + 열린 창). 칸마다 몇 번째인지(d)를 적어 두어 뒤로·앞으로·여러 칸 건너뛰기를 구별하고,
//     다시 불러와도(당겨서 새로고침) 이어 셈
// skip = 우리가 옮긴 것(history.go)이라 무시할 popstate 수(history.go 한 번에 popstate 한 번)
// drop = 지우기로 하고 아직 안 지운 칸 — 창을 닫고 바로 다른 창을 열면('관리 → 상세 보기') 그 칸을 이어 씀.
// 지우기(history.go)는 늦게 일어나서, 바로 이어 쌓으면(pushState) 순서가 엇갈려 다음 뒤로 가기가 헛돌 수 있음
const _navDepth = st => (st?.bati && st.d) || 0;
const NAVBACK = { n: _navDepth(history.state), skip: 0, drop: 0 };
// 보던 자리는 우리가 되돌림(navRestoreScroll) — 브라우저가 칸마다 기억한 자리로 끌고 가지 않게
try { history.scrollRestoration = 'manual'; } catch (e) {}
function navBackPush() {
  NAVHIST.fwd = [];   // 새로 옮겼으니 '앞으로'는 없어짐
  if (NAVBACK.drop > 0) { NAVBACK.drop--; NAVBACK.n++; return; }
  try { history.pushState({ bati: 1, d: NAVBACK.n + 1 }, ''); NAVBACK.n++; } catch (e) {}
}
// 단추·바깥 누름으로 닫았을 때 잡아 둔 칸을 지움(k칸)
function navBackDrop(k = 1) {
  k = Math.min(k, NAVBACK.n);
  if (k <= 0) return;
  NAVBACK.n -= k;
  NAVBACK.drop += k;
  queueMicrotask(() => {   // 이번 누름이 끝난 뒤 한꺼번에
    const d = NAVBACK.drop;
    if (!d) return;
    NAVBACK.drop = 0;
    NAVBACK.skip++;
    history.go(-d);
  });
}
window.addEventListener('popstate', e => {
  const at = _navDepth(e.state);
  if (NAVBACK.skip) { NAVBACK.skip--; if (at >= NAVBACK.n) return; }   // 그새 사용자가 뒤로를 또 눌렀으면 이어서 처리
  let k = NAVBACK.n - at;   // 몇 칸 뒤로(음수 = 앞으로)
  if (k < 0) {
    if (A.user && NAVHIST.fwd.length >= -k) { NAVBACK.n = at; _navForward(-k); }
    else { NAVBACK.skip++; history.go(k); }   // 닫은 창 자리 등 갈 화면이 없는 '앞으로' — 제자리로
    return;
  }
  NAVBACK.n = at;
  while (k > 0 && (closeTopWindow() || _navClosePeek())) k--;
  if (k > 0) navGoBack(k);
});
function _navClosePeek() {
  if (!document.getElementById('m-stock-detail') || typeof sdClose !== 'function') return false;
  sdClose(true);
  return true;
}

// ── 지나온 화면(12-23 사용자 요청 '뒤로 가기 누르면 이전 화면으로') ─────────────────────────────
// 화면을 옮길 때(go·openReportFor) 떠나는 화면을 쌓음: 화면·보던 자리(y, 안쪽이 따로 스크롤되는 표는 box)·(리포트면) 종목과 탭·rp(종목을 눌러 리포트로 넘어온
// 칸 — 리포트 검색 줄에 '← 이름' 단추를 띄움)·keep(다시 들어가면 고른 것이 풀리는 화면이 되살릴 것, PAGE_META.keep).
// 한 칸 = history 한 칸. max칸을 넘으면 가장 오래된 것부터 버림(history 칸은 그대로 이어 씀).
// sessionStorage에도 적어 다시 불러온 뒤에도 이어짐(keep은 함수라 빠짐 → 그 화면은 처음 상태로)
const NAVHIST = { back: [], fwd: [], max: 20, scrollId: 0 };
const _NAV_HIST_KEY = 'bati-hist';

function navFrame() {
  const f = { page: A.page, y: window.scrollY };
  f.box = [...document.querySelectorAll('#content [id]')].filter(el => el.scrollTop > 0).map(el => [el.id, el.scrollTop]);
  if (f.page === 'report') { f.stock = _rpStock ? { ..._rpStock } : null; f.tab = _rpTabIdx; }
  const keep = PAGE_META[f.page]?.keep;
  if (keep && typeof window[keep] === 'function') {
    try { f.keep = window[keep](); } catch (e) { console.warn('[navFrame]', e); }
  }
  return f;
}
// reuse: 잠깐 보기 창이 잡아 둔 칸을 이어 씀
function navHistPush(f, reuse) {
  NAVHIST.fwd = [];
  NAVHIST.back.push(f);
  if (NAVHIST.back.length > NAVHIST.max) { NAVHIST.back.shift(); if (reuse) navBackDrop(); }
  else if (!reuse) navBackPush();
  _navHistSave();
}
// 이전 화면으로 — k칸(popstate, 칸은 이미 빠짐) · 인자 없으면 '← ' 단추(칸도 지움)
function navGoBack(k) {
  const H = NAVHIST;
  if (!A.user || !H.back.length) return;
  if (!k) navBackDrop();
  const seq = [...H.back.splice(-(k || 1)), navFrame()];   // [갈 화면, (건너뛴 화면…), 지금 화면]
  for (let i = seq.length - 1; i > 0; i--) H.fwd.push({ ...seq[i], via: seq[i - 1].rp });
  _navHistSave();
  _navOpenFrame(seq[0]);
}
// 브라우저 '앞으로' — 뒤로 가기로 떠난 화면으로 다시
function _navForward(k) {
  const H = NAVHIST;
  let cur = navFrame();
  for (; k > 0; k--) {
    const f = H.fwd.pop();
    H.back.push({ ...cur, rp: f.via });
    cur = f;
  }
  _navHistSave();
  _navOpenFrame(cur);
}
function _navOpenFrame(f) {
  if (f.page === 'report' && f.stock) {
    openReportFor(f.stock.code, f.stock.name, RP_TABS[f.tab], { noStack: true });
  } else {
    if (f.page === 'report') _rpStock = null;   // 종목을 고르기 전의 리포트 화면
    f.keep?.before?.();
    go(f.page, { noStack: true });
    f.keep?.after?.();
  }
  window.scrollTo(0, 0);
  navRestoreScroll(f);
}
// 돌아간 화면을 보던 자리로 — 표·카드는 받아서 그리니 높이가 찰 때까지 잠깐 기다림(최대 4초, 그새 손대거나 또 옮기면 그만)
function navRestoreScroll(f) {
  let left = [...(f.box || [])];
  if (f.y > 0) left.push([null, f.y]);
  if (!left.length) return;
  const id = ++NAVHIST.scrollId;
  let tries = 0;
  const off = () => { if (NAVHIST.scrollId === id) NAVHIST.scrollId++; };
  window.addEventListener('wheel', off, { once: true, passive: true });
  window.addEventListener('touchstart', off, { once: true, passive: true });
  const tick = () => {
    if (NAVHIST.scrollId !== id) return;
    left = left.filter(([boxId, y]) => {
      const el = boxId ? document.getElementById(boxId) : document.documentElement;
      if (!el || el.scrollHeight - el.clientHeight < y - 4) return true;   // 아직 — 다음에 다시
      el.scrollTop = y;
      return false;
    });
    if (left.length && ++tries < 40) setTimeout(tick, 100);
  };
  setTimeout(tick, 60);
}
function _navHistSave() {
  try { sessionStorage.setItem(_NAV_HIST_KEY, JSON.stringify(NAVHIST.back, (k, v) => k === 'keep' ? undefined : v)); } catch (e) {}
}
// 다시 불러온 뒤(resumePage) — 적어 둔 기록을 되살리고, 임자 없는 칸(열려 있던 창 등)은 지움
function _navHistLoad() {
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(_NAV_HIST_KEY) || 'null'); } catch (e) {}
  NAVHIST.back = (Array.isArray(saved) ? saved : []).filter(f => PAGE_META[f?.page]).slice(0, NAVBACK.n);
  NAVHIST.fwd = [];
  navBackDrop(NAVBACK.n - NAVHIST.back.length);
}
// 로그아웃 — 창을 닫고 기록과 칸을 모두 비움(로그인 화면에서 뒤로 가기가 헛돌지 않게)
function navHistClear() {
  closeAllWindows();
  _navClosePeek();
  NAVHIST.back = []; NAVHIST.fwd = [];
  _navHistSave();
  navBackDrop(NAVBACK.n);
}

// ── 열린 창 목록(12-23) — 마지막이 맨 위. 뒤로 가기·Esc는 맨 위 하나만, 다른 화면으로 가면(go) 모두 닫음 ──
// 창을 여는 곳은 winOpened(이름, 닫는 함수), 닫는 함수 안에서 winClosed(이름)을 부름(목록에 없으면 아무 일도 안 함).
// 쓰는 곳: 공용 창 openModal·openModalEl·closeModal, 동작 창, 전체 메뉴(detail.js) · 기업 분석 필터 창 · 수출 잠정치 붙여넣기.
// 잠깐 보기 창(stock-detail.js)은 리포트가 칸을 이어 써서 따로
const _wins = [];
function winOpened(id, close) {
  if (_wins.some(w => w.id === id)) return;
  _wins.push({ id, close });
  navBackPush();
}
function winClosed(id) {
  const i = _wins.findIndex(w => w.id === id);
  if (i < 0) return;
  _wins.splice(i, 1);
  navBackDrop();
}
// 뒤로 가기로 — 칸은 이미 빠졌으니 목록에서 먼저 뺀 뒤 닫음. 닫은 게 있으면 true
function closeTopWindow() {
  const w = _wins.pop();
  if (!w) return false;
  w.close();
  return true;
}
function closeAllWindows() {
  while (_wins.length) {
    const w = _wins[_wins.length - 1];
    w.close();
    winClosed(w.id);
  }
}

// opts.noStack: 떠나는 화면을 쌓지 않음(첫 화면·뒤로 가기로 돌아오는 길·이미 쌓은 openReportFor)
function go(page, opts = {}) {
  // viewer 접근 제한
  if (typeof canAccess === 'function' && !canAccess(page)) {
    toast('접근 권한이 없습니다. 관리자에게 문의하세요.', 'error');
    return;
  }
  const pageChanged = A.page !== page;
  const from = pageChanged && !opts.noStack ? navFrame() : null;   // 뒤로 가기로 돌아올 자리 — 화면을 정리하기 전에
  NAVHIST.scrollId++;   // 돌아온 화면이 보던 자리를 기다리는 중이었으면 그만
  // 이전 페이지 정리 훅 — PAGE_META.onUnload (타이머·폴링 등, 유령 재로드 방지)
  const prevMeta = PAGE_META[A.page];
  if (prevMeta?.onUnload && typeof window[prevMeta.onUnload] === 'function') {
    try { window[prevMeta.onUnload](); } catch (e) { console.warn('[onUnload]', e); }
  }
  A.page = page;
  try { sessionStorage.setItem('bati-page', page); } catch (e) {}   // 다시 불러와도 같은 화면(resumePage)
  if (pageChanged) closeAllWindows();
  closeSidebar();
  if (from) navHistPush(from);   // 창을 닫은 뒤 — 창이 잡아 둔 칸을 이어 씀
  // 한 메뉴가 탭으로 묶인 여러 페이지를 대표할 수 있다(data-page-alt, 공백 구분).
  // 예: '기업 분석' 메뉴는 financials·screener 두 페이지에서 모두 활성 유지.
  document.querySelectorAll('.nav-item, .bnav-item[data-page], .user-info[data-page]').forEach(el =>
    el.classList.toggle('active',
      el.dataset.page === page ||
      (el.dataset.pageAlt || '').split(' ').includes(page)));
  navRevealActive();
  const meta = PAGE_META[page];
  document.getElementById('page-title').textContent = meta?.title || '';
  // 텔레그램 화면 공통 꾸밈(한글 단어 안 끊김·카드 격자 등, style.css .tg-pages)
  document.getElementById('content')?.classList.toggle('tg-pages', TG_PAGES.includes(page));
  document.getElementById('content')?.classList.toggle('tg-tab', TG_TAB_PAGES.includes(page));   // 하단 탭 '텔레그램' 화면 전체(관리 묶음 포함) — 휴대폰 손가락 36px(style.css)
  document.getElementById('content')?.classList.toggle('inv-page', page === 'investment');   // 시황 휴대폰 카드 가볍게(style.css)
  document.getElementById('content')?.classList.toggle('rp-page', page === 'report');        // 종목 리포트 휴대폰 손가락 36px 등(style.css)
  document.getElementById('content')?.classList.toggle('flow-page', SEC_NAV_GRPS.flow.pages.includes(page));   // 수급 네 화면 휴대폰 칩 36px·묶음 칩 한 줄(style.css)
  _tgSecNav(page);

  // 텔레그램 세 메뉴 화면에서만 탑바 채널 운영 버튼(공지·+ 추가·멤버 수 동기화) — 관리자·내 설정 화면엔 안 맞아서 뺌(12-21)
  const adminActions = document.getElementById('topbar-admin-actions');
  if (adminActions) adminActions.style.display = TG_SEC_PAGES.includes(page) ? '' : 'none';
  // 채팅방 추가·멤버 수 동기화는 채팅방 화면에서만(12-23) — 멤버 화면의 노란 '+'가 멤버 추가로 보였음
  const onRooms = ['rooms', 'overview', 'logs'].includes(page);
  for (const id of ['btn-add', 'sync-btn']) {
    const b = document.getElementById(id);
    if (b) b.style.display = onRooms ? '' : 'none';
  }

  // 다른 화면으로 가면 맨 위부터(12-22 휴대폰 점수: 수급에서 700px 내려간 채 텔레그램을 누르면 텔레그램도 700px 아래에서 열렸다).
  // 같은 화면을 다시 그리는 go(같은 page)는 보던 자리 그대로
  if (pageChanged) window.scrollTo(0, 0);
  draw();
}

// 하단 탭 누름(12-24) — 켜진 탭을 다시 누르면 맨 위로, 이미 맨 위면 다시 불러오기(수급·텔레그램처럼 여러 화면을 묶은 탭은 그 묶음 첫 화면으로).
// 전체 메뉴가 열려 있으면 메뉴만 닫음
function bnavTap(el) {
  if (el.classList.contains('active')) {
    if (document.getElementById('sidebar').classList.contains('open')) { closeSidebar(); return; }
    if (navToTop()) return;
  }
  go(el.dataset.page);
}
// 맨 위로 — 내려와 있던 게 있으면 true. 화면만 한 안쪽 스크롤(휴대폰 기업 분석 표 등)도 같이
function navToTop() {
  const els = [...document.querySelectorAll('#content, #content *')]
    .filter(el => el.scrollTop > 4 && el.clientHeight > innerHeight * .4 && !el.matches('textarea'));
  if (scrollY <= 4 && !els.length) return false;
  const id = ++NAVHIST.scrollId;   // 돌아온 화면이 보던 자리를 기다리는 중이었으면 그만
  const all = [document.documentElement, ...els], far = innerHeight * 1.5;
  const jump = y => all.forEach(el => { if (el.scrollTop > y) el.scrollTo({ top: y, behavior: 'instant' }); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { jump(0); return true; }
  // 긴 표(수천 px)는 가까이 건너뛴 뒤 부드럽게. 느린 기기에서 멈추면 0.5초 뒤 바로 맨 위로(그새 손대거나 옮기면 그만)
  jump(far);
  all.forEach(el => el.scrollTo({ top: 0, behavior: 'smooth' }));
  const off = () => { if (NAVHIST.scrollId === id) NAVHIST.scrollId++; };
  window.addEventListener('wheel', off, { once: true, passive: true });
  window.addEventListener('touchstart', off, { once: true, passive: true });
  setTimeout(() => { if (NAVHIST.scrollId === id) jump(0); }, 500);
  return true;
}

// 로그인 직후 첫 화면 — 같은 탭에서 다시 불러온 거면(당겨서 새로고침·F5) 보던 화면으로, 새로 연 앱이면 오늘의 시황.
// 종목 리포트는 보던 종목까지(mobile.js mobSaveResume가 적어 둠)
function resumePage() {
  let page = null, stock = null;
  _navHistLoad();
  try {
    page = sessionStorage.getItem('bati-page');
    stock = JSON.parse(sessionStorage.getItem('bati-rp-stock') || 'null');
    sessionStorage.removeItem('bati-rp-stock');
  } catch (e) {}
  if (!page || !PAGE_META[page] || (typeof canAccess === 'function' && !canAccess(page))) page = 'investment';
  if (page === 'report' && stock?.code && typeof openReportFor === 'function') { openReportFor(stock.code, stock.name, null, { noStack: true }); return; }
  go(page, { noStack: true });
}

function draw() {
  const el   = document.getElementById('content');
  const meta = PAGE_META[A.page] || PAGE_META['overview'];
  const fn   = window[meta.fn];

  // 함수가 없음 = 그 화면의 js를 못 받음(연결 끊김 등) — 말없이 빈 화면으로 두지 않음
  el.innerHTML = typeof fn === 'function' ? fn()
    : emptyHTML('화면 파일을 받지 못했습니다', '<button type="button" class="btn" onclick="location.reload()">다시 시도</button>');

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

// 12-21 메뉴를 합치며 사라진 메뉴에 걸어 둔 ☆는 합쳐진 메뉴로(채널 대시보드·동기화 기록→채팅방 관리, 모니터링 종목→종목 관리, 프로 채널→멤버 관리).
// 옛 '설정'은 사이드바 아래 내 이름 칸으로 가서 메뉴가 없음 → 저절로 빠짐
const NAV_FAV_MOVED = { overview: 'rooms', logs: 'rooms', company: 'stocks', pro: 'members' };
function _navFavList() {
  return [...new Set(_navLoad(NAV_FAV_KEY).map(p => NAV_FAV_MOVED[p] || p))];
}

function navFavToggle(e, page) {
  e.stopPropagation();   // 메뉴로 이동하지 않고 별만
  const fav = _navFavList();
  const i = fav.indexOf(page);
  i >= 0 ? fav.splice(i, 1) : fav.push(page);
  _navSave(NAV_FAV_KEY, fav);
  navRenderFav();
}

// 즐겨찾기 묶음 다시 그리기 — 원래 메뉴를 복제(활성 표시·data-page-alt·보는 사람 숨김이 그대로 적용됨)
function navRenderFav() {
  const box = document.getElementById('nav-fav'), head = document.getElementById('nav-sec-fav');
  if (!box || !head) return;
  const fav = _navFavList();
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
