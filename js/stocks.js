// stocks.js — 종목 관리 CRUD
// INDUSTRIES는 config.js에서 전역으로 제공됨
let _stocksTab = 'list'; // 'list' | 'subindustry'

// 종목 관리 = 종목 목록·세부분야(이 화면 stocks) + 모니터링 종목·US 종목(company.js 화면 company) — 한 메뉴 네 탭.
// 12-21 메뉴 나눠 옮기기: 따로 있던 '모니터링 종목' 메뉴도 같은 companies 표(monitoring_level·industry)를 고쳐서 합침
const STK_TABS = [['stocks', 'list', '종목 목록'], ['stocks', 'subindustry', '세부분야'], ['company', 'monitoring', '모니터링 종목'], ['company', 'etf', 'US 종목']];
function stkTabs(cur) {
  return `<div class="tabs stk-tabs">${STK_TABS.map(([page, key, label]) =>
    `<button type="button" class="tab${key === cur ? ' active' : ''}" data-stk="${key}"${key === cur ? ' aria-current="page"' : ''} onclick="stkTabGo('${page}','${key}')">${label}</button>`).join('')}</div>`;
}
function stkTabGo(page, key) {
  if (A.page !== page) go(page);   // 다른 화면 탭이면 그 화면을 그린 뒤 탭을 고름(세부분야·US 종목은 고를 때 불러옴)
  page === 'stocks' ? switchStocksTab(key) : switchCompanyTab(key);
}
function _stkTabsMark(key) {
  document.querySelectorAll('.stk-tabs .tab').forEach(t => {
    const on = t.dataset.stk === key;
    t.classList.toggle('active', on);
    on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
  });
}

function pStocks() {
  const industries = ['전체', ...INDUSTRIES];
  return `
  ${stkTabs(_stocksTab)}

  <!-- 종목 목록 탭 -->
  <div id="stocks-list-tab" style="${_stocksTab==='list'?'':'display:none'}">
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:1rem;flex-wrap:wrap">
      <input class="search-box" id="stock-q" placeholder="종목명·코드 검색..." oninput="filterStocks()" style="max-width:200px">
      <select class="form-select" id="stock-ind" onchange="filterStocks()" style="width:130px;padding:6px 10px">
        ${industries.map(i=>`<option value="${i}">${i}</option>`).join('')}
      </select>
      <select class="form-select" id="stock-level" onchange="loadStocks()" style="width:130px;padding:6px 10px">
        <option value="monitored">모니터링 종목</option>
        <option value="full">채팅방(full)</option>
        <option value="news">뉴스/공시(news)</option>
        <option value="data">데이터만(data)</option>
        <option value="all">전체</option>
      </select>
      <select class="form-select" id="stock-active" onchange="filterStocks()" style="width:110px;padding:6px 10px">
        <option value="all">전체</option>
        <option value="true">활성화</option>
        <option value="false">비활성화</option>
      </select>
      <span style="font-size:calc(12px*var(--m-sub));color:var(--text2)" id="stock-count"></span>
      <div style="margin-left:auto;display:flex;gap:8px">
        <button class="btn btn-sm" onclick="openModal('m-stock-add')">+ 종목 추가</button>
        <button class="btn btn-sm btn-primary" id="reload-btn" onclick="requestBotReload()" title="DB 변경사항을 봇에 반영합니다">
          <svg style="width:12px;height:12px;vertical-align:middle;margin-right:3px" viewBox="0 0 16 16" fill="none"><path d="M13.5 8A5.5 5.5 0 112.5 5M2.5 2v3h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          봇 재로드
        </button>
      </div>
    </div>
    <div class="card" id="stock-list">
      <div style="padding:1.5rem;text-align:center;color:var(--text2)"><span class="loading"></span></div>
    </div>
  </div>

  <!-- 세부분야 관리 탭 -->
  <div id="stocks-sub-tab" style="${_stocksTab==='subindustry'?'':'display:none'}">
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:1rem;flex-wrap:wrap">
      <select class="form-select" id="sub-industry-select" onchange="loadSubIndustryPanel()" style="width:140px;padding:6px 10px">
        ${INDUSTRIES.map(i=>`<option value="${i}">${i}</option>`).join('')}
      </select>
      <span style="font-size:calc(12px*var(--m-sub));color:var(--text2)" id="sub-panel-count"></span>
      <div style="margin-left:auto;display:flex;gap:8px">
        <button class="btn btn-sm btn-primary" onclick="openAddSubIndustry()">+ 세부분야 추가</button>
        <button class="btn btn-sm" id="reload-btn-sub" onclick="requestBotReload('reload-btn-sub')" title="DB 변경사항을 봇에 반영합니다">
          <svg style="width:12px;height:12px;vertical-align:middle;margin-right:3px" viewBox="0 0 16 16" fill="none"><path d="M13.5 8A5.5 5.5 0 112.5 5M2.5 2v3h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          봇 재로드
        </button>
      </div>
    </div>
    <div id="sub-industry-panel">
      <div style="padding:2rem;text-align:center;color:var(--text2)"><span class="loading"></span></div>
    </div>
  </div>`;
}

function switchStocksTab(tab) {
  _stocksTab = tab;
  const listTab = document.getElementById('stocks-list-tab');
  const subTab  = document.getElementById('stocks-sub-tab');
  _stkTabsMark(tab);
  if (listTab) listTab.style.display = tab==='list' ? '' : 'none';
  if (subTab)  subTab.style.display  = tab==='subindustry' ? '' : 'none';
  if (tab === 'subindustry') loadSubIndustryPanel();
}

// ══════════════════════════════════════════
//  세부분야(sub_industry) 관리
// ══════════════════════════════════════════
let _subStocks = []; // 현재 선택된 산업의 전체 종목

async function loadSubIndustryPanel() {
  const industry = document.getElementById('sub-industry-select')?.value;
  if (!industry) return;
  const panel = document.getElementById('sub-industry-panel');
  if (!panel) return;
  panel.innerHTML = loadingHTML();

  // 해당 산업의 모든 종목 로드
  _subStocks = await fetchAllPages((s, e) =>
    sb.from('companies')
      .select('id,name,code,sub_industry,monitoring_level,active')
      .eq('industry', industry)
      .order('sub_industry').order('name')
      .range(s, e)
  );

  // sub_industry별 그룹핑
  const groups = {};
  _subStocks.forEach(s => {
    const sub = s.sub_industry || '(미분류)';
    if (!groups[sub]) groups[sub] = [];
    groups[sub].push(s);
  });

  const cnt = document.getElementById('sub-panel-count');
  if (cnt) cnt.textContent = `${_subStocks.length}개 종목 · ${Object.keys(groups).length}개 세부분야`;

  panel.innerHTML = Object.entries(groups)
    .sort(([a],[b]) => a==='(미분류)'?1:b==='(미분류)'?-1:a.localeCompare(b,'ko'))
    .map(([sub, stocks]) => `
    <div class="card" style="margin-bottom:.75rem">
      <div class="card-header" style="gap:8px">
        <span class="card-title" style="flex:1">${escapeHtml(sub)}
          <span style="font-size:calc(11px*var(--m-label));font-weight:400;color:var(--text2);margin-left:6px">${stocks.length}개</span>
        </span>
        ${sub !== '(미분류)' && canEdit() ? `
        <button class="btn btn-sm" onclick="openRenameSubIndustry('${escJsStr(industry)}','${escJsStr(sub)}')">이름 변경</button>
        <button class="btn btn-sm btn-primary" onclick="openAssignCompanies('${escJsStr(industry)}','${escJsStr(sub)}')">기업 편집</button>
        ` : canEdit() ? `
        <button class="btn btn-sm btn-primary" onclick="openAssignCompanies('${escJsStr(industry)}','')">기업 배정</button>
        ` : ''}
      </div>
      <div style="padding:.5rem 1rem .75rem;display:flex;flex-wrap:wrap;gap:6px">
        ${stocks.map(s => `
        <span style="display:inline-flex;align-items:center;gap:5px;font-size:calc(12px*var(--m-sub));padding:3px 10px;border-radius:100px;background:var(--bg3);border:1px solid var(--border)">
          <span style="color:var(--text)">${escapeHtml(s.name)}</span>
          <span class="t-meta">${s.code||''}</span>
          ${canEdit() && sub !== '(미분류)' ? `<button onclick="removeFromSubIndustry(${s.id},'${escJsStr(s.name)}','${escJsStr(sub)}')" style="background:none;border:none;color:var(--text2);cursor:pointer;padding:0;font-size:calc(13px*var(--m-body));line-height:1;margin-left:2px" title="이 세부분야에서 제외">×</button>` : ''}
        </span>`).join('')}
        ${stocks.length === 0 ? '<span style="font-size:calc(12px*var(--m-sub));color:var(--text2)">종목 없음</span>' : ''}
      </div>
    </div>`).join('');
}

// 세부분야 추가
async function openAddSubIndustry() {
  const industry = document.getElementById('sub-industry-select')?.value;
  if (!industry) return;
  const name = await askInput({ title: '새 세부분야', text: `${industry} 산업 안에 만듭니다. 이어서 넣을 종목을 고릅니다.`, label: '이름', ok: '종목 고르기',
    check: s => s ? '' : '이름을 넣어 주세요' });
  if (name === null) return;
  openAssignCompanies(industry, name, true);
}

// 세부분야 이름 변경
async function openRenameSubIndustry(industry, oldName) {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }
  const newName = await askInput({ title: '세부분야 이름 변경', label: '새 이름', value: oldName, ok: '변경', check: s => s ? '' : '이름을 넣어 주세요' });
  if (newName === null || newName === oldName) return;

  // 해당 산업+세부분야의 모든 종목 업데이트
  const targets = _subStocks.filter(s => s.sub_industry === oldName);
  if (!targets.length) { toast('해당 세부분야에 종목이 없습니다.', 'error'); return; }

  const { error } = await sb.from('companies')
    .update({ sub_industry: newName })
    .eq('industry', industry)
    .eq('sub_industry', oldName);

  if (error) { toast('변경 실패: ' + error.message, 'error'); return; }
  _allCompanies = []; // 캐시 무효화
  toast(`"${oldName}" → "${newName}" 변경 완료 (${targets.length}개 종목)`, 'success');
  loadSubIndustryPanel();
}

// 기업 배정/편집 모달
let _assignIndustry = '', _assignSub = '', _assignIsNew = false;
let _allCompanies = []; // 전체 종목 캐시 (배정 모달용)

async function openAssignCompanies(industry, sub, isNew=false) {
  _assignIndustry = industry;
  _assignSub = sub;
  _assignIsNew = isNew;

  document.getElementById('assign-sub-title').textContent =
    isNew ? `[${industry}] 새 세부분야: ${sub}` : `[${industry} › ${sub || '미분류'}] 기업 편집`;

  // 전체 종목 로드 (캐시 없으면 DB 조회)
  const list = document.getElementById('assign-company-list');
  list.innerHTML = loadingHTML();
  openModal('m-assign-sub');

  if (!_allCompanies.length) {
    _allCompanies = await fetchAllPages(
      sb.from('companies').select('id,name,code,industry,sub_industry').order('industry').order('name')
    );
  }

  // 검색창 초기화
  const searchEl = document.querySelector('#m-assign-sub input[type=text], #m-assign-sub input:not([type=checkbox])');
  if (searchEl) searchEl.value = '';

  renderAssignList('');
}

function renderAssignList(q) {
  const list = document.getElementById('assign-company-list');
  if (!list) return;
  const keyword = q.toLowerCase();

  // 전체 종목에서 검색 (현재 산업 종목 + 미분류 종목 모두 포함)
  const stocks = _allCompanies.filter(s => {
    if (!keyword) return true;
    return s.name.toLowerCase().includes(keyword) || (s.code||'').toLowerCase().includes(keyword);
  });

  // 정렬: 현재 산업 먼저, 그 다음 미분류, 그 다음 다른 산업
  stocks.sort((a, b) => {
    const aScore = a.industry === _assignIndustry ? 0 : !a.industry ? 1 : 2;
    const bScore = b.industry === _assignIndustry ? 0 : !b.industry ? 1 : 2;
    if (aScore !== bScore) return aScore - bScore;
    return a.name.localeCompare(b.name, 'ko');
  });

  list.innerHTML = stocks.map(s => {
    const inSub = s.sub_industry === _assignSub && s.industry === _assignIndustry;
    const isOtherSub = s.sub_industry && !inSub;
    const isDiffIndustry = s.industry && s.industry !== _assignIndustry;
    const isUnassigned = !s.industry && !s.sub_industry;

    return `
    <label style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);cursor:pointer">
      <input type="checkbox" value="${s.id}" ${inSub?'checked':''}
        style="width:15px;height:15px;flex-shrink:0">
      <span style="flex:1;font-size:calc(13px*var(--m-body))">${escapeHtml(s.name)}</span>
      <span style="font-size:calc(11px*var(--m-label));font-variant-numeric:tabular-nums;color:var(--text2)">${s.code||''}</span>
      ${isUnassigned
        ? `<span style="font-size:calc(11px*var(--m-label));padding:1px 6px;border-radius:100px;background:color-mix(in srgb, var(--text) 6%, transparent);color:var(--text2)">미분류</span>`
        : isDiffIndustry
        ? `<span style="font-size:calc(11px*var(--m-label));padding:1px 6px;border-radius:100px;background:color-mix(in srgb, var(--text) 6%, transparent);color:var(--text2)">${escapeHtml(s.industry)}</span>`
        : isOtherSub
        ? `<span style="font-size:calc(11px*var(--m-label));padding:1px 6px;border-radius:100px;background:rgba(251,99,64,.15);color:var(--yellow)">${escapeHtml(s.sub_industry)}</span>`
        : inSub
        ? `<span style="font-size:calc(11px*var(--m-label));padding:1px 6px;border-radius:100px;background:rgba(237,187,0,.12);color:var(--tg)">현재</span>`
        : ''}
    </label>`;
  }).join('') || '<div style="padding:1rem;color:var(--text2);font-size:calc(13px*var(--m-body));text-align:center">종목 없음</div>';
}



async function saveAssign() {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }
  const checkboxes = document.querySelectorAll('#assign-company-list input[type=checkbox]');
  const toAdd    = [];  // sub_industry + 필요시 industry도 세팅
  const toRemove = [];  // sub_industry 해제

  checkboxes.forEach(cb => {
    const id = parseInt(cb.value);
    const s  = _allCompanies.find(x => x.id === id);
    if (!s) return;
    const wasIn = s.sub_industry === _assignSub && s.industry === _assignIndustry;
    if (cb.checked && !wasIn) toAdd.push(s);
    if (!cb.checked && wasIn) toRemove.push(id);
  });

  // 빼는 종목을 어떻게 할지 먼저 물음 — 취소하면 아무것도 저장하지 않음(예전엔 더하는 종목을 저장한 뒤에 물었음)
  const how = toRemove.length ? await _askUnassign(`종목 ${toRemove.length}개를 '${_assignSub || '미분류'}'에서 뺍니다`) : '';
  if (how === null) return;

  let ok = true;

  // 추가: industry 없는 종목은 industry도 함께 세팅
  // monitoring_level이 'data'인 종목은 'news'로 자동 업그레이드
  if (toAdd.length) {
    const needIndustry      = toAdd.filter(s => !s.industry || s.industry !== _assignIndustry);
    const alreadyInIndustry = toAdd.filter(s => s.industry === _assignIndustry);

    if (needIndustry.length) {
      const { error } = await sb.from('companies')
        .update({
          industry: _assignIndustry,
          sub_industry: _assignSub,
          // data 레벨만 news로 업그레이드 (full은 유지)
          // → 일괄 업데이트라 개별 체크 불가, 조건을 분리해서 처리
        })
        .in('id', needIndustry.map(s => s.id));
      if (error) { toast('배정 실패: ' + error.message, 'error'); ok = false; }

      // data 레벨 종목만 news로 업그레이드
      const dataIds = needIndustry.filter(s => !s.monitoring_level || s.monitoring_level === 'data').map(s => s.id);
      if (dataIds.length) {
        const { error: e2 } = await sb.from('companies').update({ monitoring_level: 'news', is_monitored: true }).in('id', dataIds);
        if (e2) { toast('모니터링 단계 변경 실패: ' + e2.message, 'error'); ok = false; }
      }
    }
    if (alreadyInIndustry.length) {
      const { error } = await sb.from('companies')
        .update({ sub_industry: _assignSub })
        .in('id', alreadyInIndustry.map(s => s.id));
      if (error) { toast('배정 실패: ' + error.message, 'error'); ok = false; }

      const dataIds = alreadyInIndustry.filter(s => !s.monitoring_level || s.monitoring_level === 'data').map(s => s.id);
      if (dataIds.length) {
        const { error: e2 } = await sb.from('companies').update({ monitoring_level: 'news', is_monitored: true }).in('id', dataIds);
        if (e2) { toast('모니터링 단계 변경 실패: ' + e2.message, 'error'); ok = false; }
      }
    }
  }

  if (toRemove.length) {
    const update = how === 'all'
      ? { sub_industry: '', industry: '', monitoring_level: 'data', is_monitored: false }
      : { sub_industry: '' };
    const { error } = await sb.from('companies').update(update).in('id', toRemove);
    if (error) { toast('제외 실패: ' + error.message, 'error'); ok = false; }
  }

  if (ok) {
    const upgradedCount = toAdd.filter(s => !s.monitoring_level || s.monitoring_level === 'data').length;
    const msg = upgradedCount > 0
      ? `저장 완료 — 추가 ${toAdd.length}개, 제외 ${toRemove.length}개 (${upgradedCount}개 뉴스/공시 자동 업그레이드)`
      : `저장 완료 — 추가 ${toAdd.length}개, 제외 ${toRemove.length}개`;
    toast(msg, 'success');
    _allCompanies = []; // 캐시 무효화 (다음 열 때 재조회)
    closeModal('m-assign-sub');
    loadSubIndustryPanel();
  }
}

// 세부분야에서 뺄 때 산업 분류를 어떻게 할지 — 'sub'(미분류로 남김) · 'all'(산업·모니터링까지) · 취소 null
const _askUnassign = title => askPick({ title,
  text: '세부분야에서만 빼면 같은 산업의 ‘미분류’로 남습니다.\n산업 분류까지 지우면 모니터링도 꺼지고 데이터만 모읍니다.',
  picks: [{ label: '세부분야에서만 빼기', value: 'sub', main: true }, { label: '산업 분류까지 지우기', value: 'all', danger: true }] });

// 개별 기업 세부분야 제외 (× 버튼)
async function removeFromSubIndustry(id, name, sub) {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }

  const how = await _askUnassign(`${name} 종목을 '${sub}'에서 뺍니다`);
  if (how === null) return;
  const removeIndustry = how === 'all';

  const update = removeIndustry
    ? { sub_industry: '', industry: '', monitoring_level: 'data', is_monitored: false }
    : { sub_industry: '' };

  const { error } = await sb.from('companies').update(update).eq('id', id);
  if (error) { toast('실패: ' + error.message, 'error'); return; }
  _allCompanies = [];
  toast(`${name} 제외 완료 (${removeIndustry ? '산업 분류도 지움, 모니터링 끔' : '미분류로 남김'})`, 'info');
  loadSubIndustryPanel();
}

// requestBotReload → config.js 공통 함수 사용

let _allStocks = [];
// 휴대폰 종목 카드(12-21) — 8칸 표(740px·312줄·수정/삭제 26px 626개) 대신 한 종목 두 줄, 누르면 수정 창, 50개씩 더 보기.
// 넓은 화면은 표 그대로(.stk-cards 숨김)
const STK_PAGE = 50;
let _stkShow = STK_PAGE, _stkKey = '', _stkList = [];

async function loadStocks() {
  const el = document.getElementById('stock-list');
  if (!el) return;
  el.innerHTML = loadingHTML();

  const level = document.getElementById('stock-level')?.value || 'monitored';
  try {
    _allStocks = await fetchAllPages((s, e) => {
      let q = sb.from('companies')
        .select('id,name,code,industry,sub_industry,sector,keywords,monitoring_level,active,market')
        .order('name').range(s, e);
      if (level === 'monitored') q = q.eq('is_monitored', true);
      else if (level !== 'all') q = q.eq('monitoring_level', level);
      return q;
    });
    filterStocks();
  } catch(e) {
    el.innerHTML = errorHTML(e.message);
  }
}

function filterStocks() {
  const q     = (document.getElementById('stock-q')?.value || '').toLowerCase();
  const ind   = document.getElementById('stock-ind')?.value || '전체';
  const act   = document.getElementById('stock-active')?.value || 'all';
  const filtered = _allStocks.filter(s => {
    const matchQ   = !q || s.name.toLowerCase().includes(q) || (s.code||'').toLowerCase().includes(q);
    const matchInd = ind === '전체' || s.industry === ind;
    const matchAct = act === 'all' || String(s.active) === act;
    return matchQ && matchInd && matchAct;
  });
  // 거르기가 바뀌면 카드는 처음 50개부터(저장·삭제 뒤 다시 그릴 땐 보던 만큼 유지)
  const key = [q, ind, act, document.getElementById('stock-level')?.value || ''].join('|');
  if (key !== _stkKey) { _stkKey = key; _stkShow = STK_PAGE; }
  renderStocks(filtered);
}

function renderStocks(list) {
  const el = document.getElementById('stock-list');
  if (!el) return;
  const cnt = document.getElementById('stock-count');
  if (cnt) cnt.textContent = `${list.length}개`;
  if (!list.length) { el.innerHTML = '<div style="padding:1.5rem;text-align:center;color:var(--text2);font-size:calc(13px*var(--m-body))">종목 없음</div>'; return; }

  _stkList = list;
  el.innerHTML = `<div class="stk-cards" id="stk-cards">${_stkCardsHTML()}</div>
    <div class="table-wrap stk-tbl"><table>
    <thead><tr>
      <th>종목명</th><th>코드</th><th>산업</th><th>세부분야</th><th>업종</th>
      <th class="stock-col-keyword" title="뉴스봇 검색·제목 매칭에 쓰는 약칭 (companies.keywords)">뉴스 별칭</th><th>모니터링</th><th>관리</th>
    </tr></thead>
    <tbody>${list.map(s => `<tr>
      <td style="font-weight:600;font-size:calc(13px*var(--m-body))">${escapeHtml(s.name)}</td>
      <td style="font-size:calc(12px*var(--m-sub));font-variant-numeric:tabular-nums;color:var(--text1)">${s.code||'—'}</td>
      <td><span class="badge badge-cat">${escapeHtml(s.industry||'—')}</span></td>
      <td style="font-size:calc(12px*var(--m-sub));color:var(--text1)">${escapeHtml(s.sub_industry||'—')}</td>
      <td style="font-size:calc(11px*var(--m-label));color:var(--text1);max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escAttr(s.sector||'')}">${escapeHtml(s.sector||'—')}</td>
      <td class="stock-col-keyword" style="font-size:calc(12px*var(--m-sub));color:var(--text1);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(s.keywords||'—')}</td>
      <td>
        ${_stkLevelBadge(s)}
      </td>
      <td><div style="display:flex;gap:4px">
        <button class="btn btn-sm" onclick="openStockEdit(${s.id})">수정</button>
        <button class="btn btn-sm btn-danger" onclick="deleteStock(${s.id},'${escJsStr(s.name)}')">삭제</button>
      </div></td>
    </tr>`).join('')}
    </tbody></table></div>`;
}

// 모니터링 단계 표시 — 표·카드 공용
function _stkLevelBadge(s) {
  return `<span style="font-size:calc(11px*var(--m-label));font-weight:600;padding:3px 8px;border-radius:100px;white-space:nowrap;background:${
          s.monitoring_level==='full'?'rgba(237,187,0,.15)':
          s.monitoring_level==='news'?'rgba(45,206,137,.12)':
          'color-mix(in srgb, var(--text) 4%, transparent)'};color:${
          s.monitoring_level==='full'?'var(--tg)':
          s.monitoring_level==='news'?'var(--green)':
          'var(--text3)'}">
          ${s.monitoring_level==='full'?'채팅방':s.monitoring_level==='news'?'뉴스/공시':'데이터만'}
        </span>`;
}
function _stkCardsHTML() {
  const list = _stkList, shown = list.slice(0, _stkShow), rest = list.length - shown.length;
  return shown.map(s => `<div class="stk-card" onclick="openStockEdit(${s.id})" aria-label="${escAttr(s.name)} 수정">
      <div class="stk-l1"><span class="stk-name">${escapeHtml(s.name)}<span class="stk-code">${escapeHtml(s.code || '—')}</span>${s.active === false ? '<span class="stk-off">비활성</span>' : ''}</span>${_stkLevelBadge(s)}</div>
      <div class="stk-l2"><span class="badge badge-cat">${escapeHtml(s.industry || '—')}</span><span>${escapeHtml(s.sub_industry || '세부분야 없음')}</span>${
        s.sector ? `<span class="stk-sec">· ${escapeHtml(s.sector)}</span>` : ''}${s.keywords ? `<span>· 별칭 ${escapeHtml(s.keywords)}</span>` : ''}</div>
    </div>`).join('')
    + (rest > 0 ? `<button type="button" class="stk-more" onclick="stkMore()">더 보기 (${rest}개 남음)</button>` : '');
}
function stkMore() {
  _stkShow += STK_PAGE;
  const el = document.getElementById('stk-cards');
  if (el) el.innerHTML = _stkCardsHTML();
}
// 휴대폰 수정 창 안 '삭제'(카드엔 삭제 단추가 없음) — 확인·권한은 deleteStock 그대로
function deleteStockFromEdit() {
  const id = parseInt(document.getElementById('se-id').value);
  const s = _allStocks.find(x => x.id === id);
  if (!s) return;
  closeModal('m-stock-edit');
  deleteStock(s.id, s.name);
}

async function openStockEdit(id) {
  const s = _allStocks.find(x => x.id === id);
  if (!s) return;
  document.getElementById('se-id').value            = s.id;
  document.getElementById('se-name').value          = s.name;
  document.getElementById('se-code').value          = s.code || '';
  document.getElementById('se-industry').value      = s.industry || '';
  document.getElementById('se-sub').value           = s.sub_industry || '';
  document.getElementById('se-kw').value            = s.keywords || '';
  document.getElementById('se-active').value        = s.active !== false ? 'true' : 'false';   // select(활성/비활성)
  document.getElementById('se-level').value         = s.monitoring_level || 'data';
  openModal('m-stock-edit');
}

async function saveStockEdit() {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }
  const id      = parseInt(document.getElementById('se-id').value);
  const newName = document.getElementById('se-name').value.trim();
  const payload = {
    name:             newName,
    code:             document.getElementById('se-code').value.trim(),
    industry:         document.getElementById('se-industry').value.trim(),
    sub_industry:     document.getElementById('se-sub').value.trim(),
    keywords:         document.getElementById('se-kw').value.trim(),
    active:           document.getElementById('se-active').value === 'true',
    monitoring_level: document.getElementById('se-level').value,
    is_monitored:     ['full','news'].includes(document.getElementById('se-level').value),
  };
  if (!payload.name) { toast('종목명은 필수입니다.', 'error'); return; }

  const { error } = await sb.from('companies').update(payload).eq('id', id);
  if (error) { toast('수정 실패: ' + error.message, 'error'); return; }

  const idx = _allStocks.findIndex(x => x.id === id);
  if (idx >= 0) _allStocks[idx] = { ..._allStocks[idx], ...payload };
  closeModal('m-stock-edit');
  filterStocks();
  toast('수정 완료', 'success');
}

async function addStock() {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }
  const payload = {
    name:         document.getElementById('sa-name').value.trim(),
    code:         document.getElementById('sa-code').value.trim(),
    industry:     document.getElementById('sa-industry').value || '',
    sub_industry: document.getElementById('sa-sub').value.trim(),
    keywords:     document.getElementById('sa-kw').value.trim(),
    active:       true,
    monitoring_level: document.getElementById('sa-level').value || 'data',
    is_monitored:     ['full', 'news'].includes(document.getElementById('sa-level').value),
  };
  if (!payload.name || !payload.code) { toast('종목명과 코드는 필수입니다.', 'error'); return; }
  const { data, error } = await sb.from('companies').insert([payload]).select().single();
  if (error) { toast('추가 실패: ' + error.message, 'error'); return; }
  _allStocks.push(data);
  _allStocks.sort((a,b) => a.name.localeCompare(b.name, 'ko'));
  closeModal('m-stock-add');
  filterStocks();
  toast(`${payload.name} 추가 완료`, 'success');
  _fillCorpCode(data);
}

// DART 고유번호(corp_code)는 브라우저에 DART 키가 없어 백엔드(bot_requests)가 OpenDART 마스터로 채운다.
// 예전엔 주간 상장사 동기화만 채웠고, 동기화가 건너뛰는 KONEX는 끝내 비어 재무·공시에서 빠졌다.
async function _fillCorpCode(stock) {
  try {
    const id = await enqueueBotRequest('fill_corp_code', { company_id: stock.id });
    const r = await waitBotRequest(id, { timeoutMs: 180000 });
    if (r.corp_code) Object.assign(stock, { corp_code: r.corp_code, market: r.market || stock.market });
    else toast(`${stock.name}: DART 고유번호를 찾지 못했습니다 — 종목코드를 확인하세요.`, 'error');
  } catch (e) {
    console.warn('[종목 추가] corp_code 채우기 실패:', e);
  }
}

async function deleteStock(id, name) {
  if (!canDel()) { toast('admin만 삭제 가능합니다.', 'error'); return; }
  if (!(await askConfirm({ title: `${name} 종목을 삭제할까요?`, text: '봇 알림도 함께 멈춥니다.', ok: '삭제', danger: true }))) return;
  const { error } = await sb.from('companies').delete().eq('id', id);
  if (error) { toast('삭제 실패: ' + error.message, 'error'); return; }
  _allStocks = _allStocks.filter(x => x.id !== id);
  filterStocks();
  toast(`${name} 삭제됨`, 'info');
}

