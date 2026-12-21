// nav.js — 페이지 라우팅, 화면 전환
// 페이지 타이틀·함수명은 pages.js의 PAGE_META를 단일 소스로 참조

// 텔레그램 묶음 화면 — 사이드바 '텔레그램'·하단 탭 '텔레그램'과 같은 목록
const TG_PAGES = ['overview', 'rooms', 'members', 'notice', 'company', 'pro', 'botconfig', 'logs'];
// 하단 탭 '텔레그램'이 맡는 화면 = 텔레그램 묶음 + 관리 묶음(종목 관리·팀원 관리·설정)
const TG_TAB_PAGES = [...TG_PAGES, 'stocks', 'team', 'settings'];

// 휴대폰 텔레그램·관리 화면 위 메뉴 줄(12-20 "휴대폰에서 텔레그램 관리 기능이 안 보여")
// 하단 탭은 채팅방 관리로만 가서 나머지 화면은 전체 메뉴 맨 아래에 숨어 있었다.
// 사이드바 '텔레그램'·'관리' 묶음을 그대로 옮겨 그린다(권한으로 숨김·잠금된 메뉴는 빼고) — 넓은 화면은 CSS가 숨김
// 두 줄에 들어가게(12-20 점수: 세 줄 136px이 화면마다 첫 화면을 먹음) 관리 묶음은 '관리' 칩 하나 → 누르면 셋째 줄로 펼침
// (종목 관리·팀원 관리·설정 화면에 있을 땐 늘 펼침). 관리 메뉴가 하나뿐이면 그 메뉴를 바로 칩으로.
let _tgAdminOpen = false;
function _tgSubnav(page) {
  let nav = document.getElementById('tg-subnav');
  if (!TG_TAB_PAGES.includes(page)) { if (nav) nav.hidden = true; return; }
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'tg-subnav';
    nav.className = 'tg-subnav';
    nav.setAttribute('aria-label', '텔레그램·관리 메뉴');
    document.getElementById('content')?.before(nav);
  }
  const items = grp => [...document.querySelectorAll(`.nav-grp[data-grp="${grp}"] .nav-item[data-page]`)]
    .filter(el => !el.classList.contains('hidden') && !el.classList.contains('disabled'));
  const isOn = el => el.dataset.page === page || (el.dataset.pageAlt || '').split(' ').includes(page);
  const chip = el => {
    const on = isOn(el);
    const label = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();   // 아이콘·숫자 배지·☆ 빼고 이름만
    return `<button type="button" class="tg-subnav-i${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} onclick="go('${escJsStr(el.dataset.page)}')">${escapeHtml(label)}</button>`;
  };
  const tg = items('telegram'), adm = items('admin');
  const inAdmin = adm.some(isOn);
  let html = tg.map(chip).join('');
  if (adm.length === 1) html += chip(adm[0]);
  else if (adm.length > 1) {
    const open = inAdmin || _tgAdminOpen;
    html += `<button type="button" class="tg-subnav-i tg-subnav-more${inAdmin ? ' on' : ''}${open ? ' open' : ''}" aria-expanded="${open}" aria-controls="tg-subnav-adm"`
      + ` onclick="_tgAdminOpen=!_tgAdminOpen;_tgSubnav(A.page)">관리${_ICO.chev}</button>`
      + `<div class="tg-subnav-adm" id="tg-subnav-adm"${open ? '' : ' hidden'}>${adm.map(chip).join('')}</div>`;
  }
  nav.innerHTML = html;
  nav.hidden = !html;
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
  navRevealActive();
  const meta = PAGE_META[page];
  document.getElementById('page-title').textContent = meta?.title || '';
  // 텔레그램 화면 공통 꾸밈(한글 단어 안 끊김·카드 격자 등, style.css .tg-pages)
  document.getElementById('content')?.classList.toggle('tg-pages', TG_PAGES.includes(page));
  document.getElementById('content')?.classList.toggle('tg-tab', TG_TAB_PAGES.includes(page));   // 하단 탭 '텔레그램' 화면 전체(관리 묶음 포함) — 휴대폰 손가락 36px(style.css)
  document.getElementById('content')?.classList.toggle('inv-page', page === 'investment');   // 시황 휴대폰 카드 가볍게(style.css)
  document.getElementById('content')?.classList.toggle('rp-page', page === 'report');        // 종목 리포트 휴대폰 손가락 36px 등(style.css)
  _tgSubnav(page);

  // ADMIN 페이지에서만 탑바 채널 운영 버튼 표시
  const adminActions = document.getElementById('topbar-admin-actions');
  if (adminActions) adminActions.style.display = TG_TAB_PAGES.includes(page) ? '' : 'none';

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
