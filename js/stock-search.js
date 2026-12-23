// stock-search.js — 어느 화면에서나 종목 찾기(상단바 돋보기) + 최근 본 종목 (12-24 사용자 결정)
// 예전엔 종목을 찾으려면 리포트 같은 메뉴로 먼저 가야 했음.
//  · 줄을 누르면 잠깐 보기 창, 오른쪽 '리포트'는 종목 리포트로 바로(리포트 화면에서 열면 줄이 곧 리포트 — 옛 리포트 검색 줄을 대신함). 찾기 창은 닫히고 창이 잡은 뒤로 가기 칸은
//    다음 화면이 이어 씀(nav.js navBackDrop→navBackPush) → 뒤로 가기 한 번이면 찾기 전 화면
//  · 최근 본 종목 = 잠깐 보기 창(openStockDetail)이나 종목 리포트(rpLoadReport)로 연 것. 리포트 첫 화면(_rpLanding)도 같은 목록을 씀
//  · 단추는 리포트를 볼 수 있는 사람에게만(auth.js updateUserUI) — 보는 사람은 지금도 종목 찾기 화면이 없음
// 의존: config.js(searchCompanies·_normCode·_ICO·escape류), detail.js(openModalEl·closeModal), stock-detail.js, report.js

// ── 최근 본 종목 — 이 기기에만(localStorage), 로그인한 사람별로 ──
const RECENT_KEY = 'bati-recent-stocks';
const RECENT_MAX = 12;

function recentStocks() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || 'null');
    return v && v.u === (A.user?.id || '') && Array.isArray(v.list) ? v.list.filter(s => s?.code && s?.name) : [];
  } catch (e) { return []; }
}
function _recentSave(list) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify({ u: A.user?.id || '', list })); } catch (e) { /* 저장소 차단 — 목록만 안 남음 */ }
}
function recentStockAdd(code, name) {
  code = _normCode(code);
  if (!code || !name || name === code) return;
  _recentSave([{ code, name }, ...recentStocks().filter(s => s.code !== code)].slice(0, RECENT_MAX));
}

// ── 찾기 창 ──
const SSR = { id: 'm-stock-search', timer: 0, seq: 0 };

function openStockSearch() {
  if (document.getElementById(SSR.id) || !canAccess('report')) return;
  const ov = document.createElement('div');
  ov.id = SSR.id;
  ov.className = 'modal-overlay ssr-ov open';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', '종목 검색');
  ov.innerHTML = `
    <div class="modal ssr">
      <div class="ssr-head">
        <input id="ssr-q" class="form-input" type="text" placeholder="종목명·코드" aria-label="종목명이나 코드로 찾기"
          autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
        <button type="button" class="btn ssr-close" onclick="closeModal('${SSR.id}')">닫기</button>
      </div>
      <div id="ssr-list" class="ssr-list" aria-live="polite"></div>
    </div>`;
  openModalEl(ov);
  const inp = ov.querySelector('#ssr-q'), list = ov.querySelector('#ssr-list');
  _ssrRecent();
  inp.addEventListener('input', () => {
    clearTimeout(SSR.timer);
    SSR.timer = setTimeout(_ssrRun, 200);
  });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); _ssrEnter(); }
  });
  // PC: 위·아래 화살표로 줄을 옮겨 다님
  ov.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...list.querySelectorAll('.ssr-open')];
    if (!rows.length) return;
    e.preventDefault();
    const i = rows.findIndex(r => r.parentElement.contains(document.activeElement)) + (e.key === 'ArrowDown' ? 1 : -1);
    (i < 0 ? inp : rows[Math.min(i, rows.length - 1)]).focus();
  });
  // 목록을 밀면 키보드를 내림 — 키보드가 목록 아래쪽을 가리고 있음
  list.addEventListener('touchmove', () => { if (document.activeElement === inp) inp.blur(); }, { passive: true });
  inp.focus();   // 누른 그 순간에 — 늦으면 아이폰이 키보드를 안 띄움
}

// 리포트 화면에서 열었으면 줄을 누르는 것이 곧 리포트(오른쪽 '리포트' 단추는 같은 일이라 뺌)
const _ssrRows = list => list.map(s => `
  <div class="ssr-row">
    <button type="button" class="ssr-open" data-ssr="peek" data-code="${escAttr(s.code)}" data-name="${escAttr(s.name)}">
      <span class="ssr-n">${escapeHtml(s.name)}</span>
      <span class="ssr-c">${escapeHtml(s.code)}${s.industry ? ' · ' + escapeHtml(s.industry) : ''}</span>
    </button>
    ${A.page === 'report' ? '' : `<button type="button" class="btn btn-sm ssr-rp" data-ssr="report" data-code="${escAttr(s.code)}" data-name="${escAttr(s.name)}"
      aria-label="${escAttr(s.name)} 종목 리포트">리포트</button>`}
  </div>`).join('');

function _ssrRecent() {
  const box = document.getElementById('ssr-list');
  if (!box) return;
  const list = recentStocks();
  box.innerHTML = list.length
    ? `<div class="ssr-cap"><span>최근 본 종목</span><button type="button" class="ssr-clear" onclick="_ssrClear()">모두 지우기</button></div>${_ssrRows(list)}`
    : '<div class="ssr-msg">종목 이름이나 코드를 넣어 주세요.<br>여기서 연 종목은 다음부터 바로 보입니다.</div>';
}
function _ssrClear() {
  _recentSave([]);
  _ssrRecent();
  document.getElementById('ssr-q')?.focus();
}

// 이름·코드가 똑같은 것 → 그 글자로 시작하는 것 → 나머지. 같으면 짧은 이름부터, 그다음 가나다
async function _ssrFind(q) {
  const { data, error } = await searchCompanies(q, { scope: 'active', limit: 200 });
  if (error) throw error;
  const lq = q.toLowerCase();
  const rank = r => {
    const n = (r.name || '').toLowerCase(), c = _normCode(r.code).toLowerCase();
    return n === lq || c === lq ? 0 : n.startsWith(lq) || c.startsWith(lq) ? 1 : 2;
  };
  return (data || []).map(r => ({ ...r, code: _normCode(r.code), k: rank(r) }))
    .sort((a, b) => a.k - b.k || a.name.length - b.name.length || a.name.localeCompare(b.name, 'ko'))
    .slice(0, 30);
}
// 쉼표·괄호·따옴표·%는 검색 조건 문법과 부딪혀 뺌
const _ssrQ = () => (document.getElementById('ssr-q')?.value || '').replace(/[,()"'%*\\]/g, ' ').trim();

async function _ssrRun() {
  const q = _ssrQ(), seq = ++SSR.seq;
  if (!q) { _ssrRecent(); return; }
  let html;
  try {
    const rows = await _ssrFind(q);
    html = rows.length ? _ssrRows(rows) : `<div class="ssr-msg">'${escapeHtml(q)}' 종목이 없습니다.</div>`;
  } catch (e) {
    console.warn('[stock-search]', e);
    html = '<div class="ssr-msg">검색하지 못했습니다. 잠시 뒤 다시 해 주세요.</div>';
  }
  const box = document.getElementById('ssr-list');
  if (!box || seq !== SSR.seq) return;   // 그새 더 쳤거나 닫음
  box.innerHTML = html;
  box.scrollTop = 0;
}
// Enter — 맨 위 종목을 엶(친 글자로 다시 찾아서, 아직 앞 글자 목록이 떠 있어도 맞게)
async function _ssrEnter() {
  const q = _ssrQ();
  if (!q) return;
  clearTimeout(SSR.timer);
  await _ssrRun();
  if (_ssrQ() !== q) return;
  document.querySelector('#ssr-list .ssr-open')?.click();
}

document.addEventListener('click', e => {
  const b = e.target.closest('#ssr-list [data-ssr]');
  if (!b) return;
  const { code, name, ssr } = b.dataset;
  closeModal(SSR.id);
  if (A.page === 'report') rpSelectStock(code, name);
  else if (ssr === 'report') openReportFor(code, name);
  else openStockDetail(code, name);
});

// '/' — 화면에 검색 칸이 있으면 그 칸(config.js), 없으면 종목 검색
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !A.user) return;
  if (e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (document.querySelector('.modal-overlay.open, #m-stock-detail, #content .search-box')) return;
  e.preventDefault();
  openStockSearch();
});
