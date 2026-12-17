// nav.js — 페이지 라우팅, 화면 전환
// 페이지 타이틀·함수명은 pages.js의 PAGE_META를 단일 소스로 참조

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

  // ADMIN 페이지에서만 탑바 채널 운영 버튼 표시
  const adminPages = ['overview','rooms','notice','logs','company','stocks','pro','botconfig','team','settings'];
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
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }
}

// ── Pages ──
