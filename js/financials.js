// financials.js — 기업 분석 (시장 현황/재무제표)
// fmtCap, chgColor, chgStr, loadingHTML, emptyHTML, errorHTML, fetchAllPages → config.js 참조

// 페이지 상태 네임스페이스 — 구 window._fin*/_sd* 수렴 (view·chart·drawChart·render·getRows·rows·indMap·sdCode 등)
const FIN = {};

// 검색 debounce — 키스트로크마다 API 호출 방지
let _finSearchTimer = null;
function _finSearchDebounce() {
  F.q = document.getElementById('fin-q')?.value ?? '';
  clearTimeout(_finSearchTimer);
  // 검색은 캐시된 행만 다시 거르면 된다 — 재조회 불필요
  _finSearchTimer = setTimeout(() => _renderFinView(), 200);
}

/** 새로고침 버튼 — 캐시를 버리고 서버에서 다시 받는다 */
function reloadFinancials() {
  FIN.raw = null;
  FIN.rawKey = null;
  resetMarketDateCache();   // market_data 최신일 캐시도 함께 무효화
  loadFinancials();
}

/** 종목별 최신 분기 데이터 1건 추출 — { stock_code: row } 맵 반환
 *  같은 분기에 연결·별도가 둘 다 있으면 연결(CFS) 우선(예전엔 받은 순서대로라 임의).
 *  finPreferFs를 먼저 걸지 않는 이유: 연결 → 별도로 바뀐 종목(10-28 실측 43곳)이 옛 연결 분기로 보이게 됨 */
function _pickLatestFin(rows) {
  const map = {};
  (rows || []).forEach(r => {
    const cur = map[r.stock_code];
    if (!cur || r.bsns_year > cur.bsns_year ||
       (r.bsns_year === cur.bsns_year && r.quarter > cur.quarter) ||
       (r.bsns_year === cur.bsns_year && r.quarter === cur.quarter && r.fs_div === 'CFS' && cur.fs_div !== 'CFS'))
      map[r.stock_code] = r;
  });
  return map;
}

function pFinancials() {
  const industries = ['전체', ...INDUSTRIES];
  return `
  <!-- 화면 바꾸기는 밑줄 탭 하나로 — 넓은 화면도(12-24 PC 도구 정리, 휴대폰은 12-22부터) -->
  <div class="tabs fin-tabs">
    <button class="tab fin-tab ${F.mode==='market'?'active':''}" data-mode="market" onclick="F.mode='market';loadFinancials()">시장 현황</button>
    <button class="tab fin-tab ${F.mode==='financial'?'active':''}" data-mode="financial" onclick="F.mode='financial';loadFinancials()">재무제표</button>
    <button class="tab" onclick="go('screener')">필터 스크리닝</button>
  </div>

  <!-- 표 위 도구 한 줄(12-24): 늘 쓰는 것만 — 검색 · 필터 · 빠른 고르기 셋. 업종·테마 고르기는 '필터', 열·글자 크기·새로고침·CSV는 '표 설정' 안에.
       창 둘은 넓은 화면에선 단추 아래 상자, 휴대폰에선 아래에서 올라오는 창(.fin-panel) -->
  <div class="fin-bar">
    <input class="search-box" id="fin-q" placeholder="종목명 검색..." aria-label="종목명 검색" oninput="_finSearchDebounce()">
    <div class="fin-sheet-bg" onclick="finPanelsClose()"></div>
    <div class="fin-pop">
    <button type="button" class="btn btn-sm fin-filter-btn" id="fin-filter-btn" onclick="finFilterSheet(!_finPanelOpen('fin-filters'))" aria-expanded="false" aria-controls="fin-filters">${_ICO.flow}필터</button>
    <div class="fin-panel fin-filters" id="fin-filters" role="dialog" aria-label="필터">
    <div class="fin-sheet-head"><b>필터</b><button type="button" class="mon-ico-btn" onclick="finFilterSheet(false)" aria-label="필터 닫기">${_ICO.x}</button></div>
    <select class="form-select" id="fin-scope" aria-label="종목 범위" onchange="F.scope=this.value;loadFinancials()">
      <option value="monitored" ${F.scope==='monitored'?'selected':''}>모니터링 종목</option>
      <option value="all" ${F.scope==='all'?'selected':''}>전체 종목</option>
    </select>
    <!-- 필터 2축. 옵션·건수는 로드된 데이터에서 _syncFinSectorOptions()가 채운다.
         업종(WICS) = 무슨 사업을 하나 · 전 종목 / 테마 = 어떤 이야기로 묶이나 · 일부 종목.
         고른 것은 창을 닫아도 보이게 표 위 조건 칩으로도 나온다(_syncFinFilterChips) -->
    <select class="form-select" id="fin-wsec" aria-label="섹터" title="섹터 — 업종의 상위 묶음 (GICS 표준 10종)"
      onchange="F.wicsSector=this.value;_finCatSel('_wics').clear();_renderFinView()">
      <option value="전체">섹터 전체</option>
    </select>
    <select class="form-select" id="fin-wics" aria-label="업종" title="업종 — 표의 '업종' 열과 같은 값 (WICS 78종)"
      onchange="_finSelPick('_wics',this.value);_renderFinView()">
      <option value="전체">업종 전체</option>
    </select>
    <select class="form-select" id="fin-ind" aria-label="테마" title="투자 테마 (큐레이션)"
      onchange="_finSelPick('_ind',this.value);F.subIndustry='전체';_renderFinView()">
      ${industries.map(i=>`<option value="${i}" ${_finCatSel('_ind').has(i)?'selected':''}>${i}</option>`).join('')}
    </select>
    <select class="form-select" id="fin-sub" aria-label="세부테마" title="세부 테마"
      onchange="F.subIndustry=this.value;_renderFinView()">
      <option value="전체">세부테마 전체</option>
    </select>
    <!-- 카드 보기엔 열 머리가 없어 정렬을 여기서(휴대폰 창에만 보임) -->
    <div class="fin-sheet-cap">정렬</div>
    <div class="fin-sheet-sort">
      <select class="form-select" id="fin-sort-col" aria-label="정렬 기준" onchange="F.sortBy=this.value;_renderFinView()"></select>
      <select class="form-select" id="fin-sort-dir" aria-label="정렬 방향" onchange="F.sortDir=this.value;_renderFinView()">
        <option value="desc">큰 순</option><option value="asc">작은 순</option>
      </select>
    </div>
    <!-- 휴대폰: 새로고침·CSV는 검색 줄 대신 이 창 안에(12-22 점수 — 검색 줄을 한 줄로). 넓은 화면은 '표 설정' 안에 -->
    <div class="fin-sheet-tools">
      <button type="button" class="btn btn-sm" onclick="finFilterSheet(false);reloadFinancials()">새로고침</button>
      <button type="button" class="btn btn-sm" onclick="exportFinancials()">CSV 다운로드</button>
    </div>
    <button type="button" class="btn btn-primary fin-sheet-done" onclick="finFilterSheet(false)"><span id="fin-sheet-n"></span> 보기</button>
    </div>
    </div>
    <!-- 빠른 고르기 — 누르면 그 종목만 남고 관련 열이 열림(_syncFinColChips) -->
    <div class="fin-quick" id="fin-quick" role="group" aria-label="빠른 고르기"></div>
    <div class="fin-bar-end">
    <span class="fin-count" id="fin-count"></span>
    <div class="fin-pop fin-pop-r">
    <button type="button" class="btn btn-sm fin-set-btn" id="fin-set-btn" onclick="finSetSheet(!_finPanelOpen('fin-set'))" aria-expanded="false" aria-controls="fin-set">${_ICO.gear}표 설정</button>
    <div class="fin-panel" id="fin-set" role="dialog" aria-label="표 설정">
      <div class="fin-sheet-head"><b>표 설정</b><button type="button" class="mon-ico-btn" onclick="finSetSheet(false)" aria-label="표 설정 닫기">${_ICO.x}</button></div>
      <!-- 열 묶음 켜고 끄기 · 표 글자 크기 — 고른 것은 브라우저에 저장(_syncFinColChips가 채움) -->
      <div id="fin-cols"></div>
      <div class="fin-set-data">
        <button type="button" class="btn btn-sm" onclick="finSetSheet(false);reloadFinancials()">새로고침</button>
        <button type="button" class="btn btn-sm" onclick="exportFinancials()">CSV 다운로드</button>
      </div>
    </div>
    </div>
    </div>
  </div>

  <!-- 주도 업종 보드 — 태린이아빠 ① 단계. 판정이 없으면 자리를 차지하지 않는다 -->
  <div id="fin-lead-board" style="display:none;margin-bottom:.75rem"></div>

  <!-- 걸린 조건 — 입력은 각 열 헤더 ▾ 에서 한다(양식이 컬럼마다 다르다).
       범주·문자·숫자를 한 줄에 모은다. 조건이 없으면 자리를 차지하지 않는다. -->
  <div id="fin-filter-chips" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap"></div>
  <!-- 휴대폰 목록 바로 위 한 줄 — 왼쪽 지금 정렬(누르면 필터 창의 정렬), 오른쪽 카드·표 바꾸기(12-24, 옛 [카드|표] 단추 대신) -->
  <div class="fin-sortline">
    <button type="button" id="fin-sort-now" onclick="finFilterSheet(true)"></button>
    <button type="button" id="fin-set-link" onclick="finSetSheet(true)">열 고르기</button>
    <button type="button" id="fin-view-link" onclick="setFinView(_finCardMode() ? 'table' : 'card')"></button>
  </div>

  <div id="fin-table" style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius);overflow:auto;scrollbar-width:thin;scrollbar-color:color-mix(in srgb, var(--text) 20%, transparent) var(--bg3)">
    <div id="fin-table-inner">${loadingHTML()}</div>
  </div>

  <!-- 검색한 종목의 수급(12-21) — 검색어가 종목 하나로 좁혀지면 표 아래에 _finFlowSearch가 채운다 -->
  <div id="fin-flow" class="fin-flow" hidden></div>`;
}

let _finData = [];

// ══════════════════════════════════════════
//  공통 헬퍼
// ══════════════════════════════════════════

/**
 * 공통 필터 적용 — 검색어 + 테마 2단 + 업종 2단 (두 축은 독립이며 AND로 겹친다)
 * @param {Array} rows
 * @returns {Array} 필터된 rows
 */
function _applyFinFilter(rows) {
  if (F.q) rows = rows.filter(r => r.corp_name.includes(F.q));
  // 열 필터 — 같은 열 안에서 여러 값은 OR, 열끼리는 AND.
  // 값은 행에 이미 붙어 있다(_ind·_wics는 로더가 메타에서 채워 넣는다).
  Object.entries(F.catSel || {}).forEach(([col, set]) => {
    if (!set || !set.size) return;
    rows = rows.filter(r => {
      const v = _finCellVal(r, col);
      return Array.isArray(v) ? v.some(x => set.has(x)) : set.has(v);
    });
  });
  Object.entries(F.textF || {}).forEach(([col, q]) => {
    const t = String(q).toLowerCase();
    rows = rows.filter(r => String(r[col] ?? '').toLowerCase().includes(t));
  });
  if (F.subIndustry && F.subIndustry !== '전체') {
    rows = rows.filter(r => FIN.metaMap?.[r.stock_code]?.sub === F.subIndustry);
  }
  // 업종(WICS) — 테마와 독립된 축. 대분류는 wics_code 앞 3자리로 판정
  if (F.wicsSector && F.wicsSector !== '전체') {
    rows = rows.filter(r => (FIN.metaMap?.[r.stock_code]?.wcode || '').slice(0, 3) === F.wicsSector);
  }
  // 지표 범위 — 여러 조건은 AND. 값이 없는 종목은 비교 불가라 제외한다
  (F.numFilters || []).forEach(f => {
    rows = rows.filter(r => {
      const v = r[f.col];
      if (v == null || v === '') return false;
      if (f.min != null && v < f.min * f.scale) return false;
      if (f.max != null && v > f.max * f.scale) return false;
      return true;
    });
  });
  return rows;
}

/**
 * 업종·테마 드롭다운 4종을 실제 로드된 데이터로 다시 채운다.
 * - 업종(WICS): 섹터(GICS 10종) → 업종(78종, 네이버 수집 기준). 업종은 선택된 섹터 안에서만
 * - 테마: INDUSTRIES(11종) 순서를 먼저 두고, 상수 밖 값(금융·기타·건설 등)을 건수순으로 뒤에
 *         → 이 상수 밖 값들은 업종을 테마 칸에 넣어둔 잔재라 WICS 안착 후 정리 대상
 * - 세부테마: 테마가 선택돼 있으면 그 테마 것만
 * - 건수는 현재 범위(모니터링/전체)·검색어 적용 전 기준이라 고르기 전에 규모를 가늠할 수 있다
 * @param {Array} rows 필터 적용 전 행 (stock_code 보유)
 */
function _syncFinSectorOptions(rows) {
  const meta = FIN.metaMap || {};
  const indCnt = {}, subCnt = {}, secCnt = {}, wicsCnt = {};
  const secName = {};   // 코드(G45) → 이름('IT'). DB 값을 그대로 쓴다
  rows.forEach(r => {
    const m = meta[r.stock_code];
    if (!m) return;
    if (m.ind) {
      indCnt[m.ind] = (indCnt[m.ind] || 0) + 1;
      if (m.sub && (!_finCatSel('_ind').size || _finCatSel('_ind').has(m.ind))) {
        subCnt[m.sub] = (subCnt[m.sub] || 0) + 1;
      }
    }
    if (m.wics) {
      const sec = (m.wcode || '').slice(0, 3);
      if (sec) {
        secCnt[sec] = (secCnt[sec] || 0) + 1;
        if (m.wsec) secName[sec] = m.wsec;
      }
      // 소분류는 선택된 대분류 안에서만 센다
      if (!F.wicsSector || F.wicsSector === '전체' || sec === F.wicsSector) {
        wicsCnt[m.wics] = (wicsCnt[m.wics] || 0) + 1;
      }
    }
  });

  // 열 헤더 ▾ 팝오버가 같은 목록·건수를 쓰도록 남긴다 (두 벌로 계산하면 어긋난다)
  FIN.optCnt = { ind: indCnt, wics: wicsCnt };
  FIN.secName = secName;   // 조건 칩에 섹터 이름을 쓰려고(값은 코드 G45)
  const byCntDesc = (a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'ko');
  const known = INDUSTRIES.filter(i => indCnt[i]);
  const extra = Object.entries(indCnt).filter(([i]) => !INDUSTRIES.includes(i))
    .sort(byCntDesc).map(([i]) => i);
  const opt = (val, label, cur) =>
    `<option value="${escAttr(val)}"${val === cur ? ' selected' : ''}>${escapeHtml(label)}</option>`;

  const indEl = document.getElementById('fin-ind');
  if (indEl) {
    // 선택값이 목록에 없으면(범위 전환 등) 옵션을 남겨 선택이 조용히 풀리지 않게 한다
    const sel  = _finCatSel('_ind');
    const cur  = _finSelCur(sel);
    const list = [...known, ...extra];
    sel.forEach(v => { if (!list.includes(v)) list.push(v); });
    indEl.innerHTML = _finMultiOpt(sel, '테마')
      + opt('전체', '테마 전체', cur)
      + list.map(i => opt(i, `${i} (${indCnt[i] || 0})`, cur)).join('');
  }

  const subEl = document.getElementById('fin-sub');
  if (subEl) {
    const cur  = F.subIndustry || '전체';
    const list = Object.entries(subCnt).sort(byCntDesc).map(([s]) => s);
    if (cur !== '전체' && !list.includes(cur)) list.push(cur);
    subEl.innerHTML = opt('전체', '세부테마 전체', cur)
      + list.map(s => opt(s, `${s} (${subCnt[s] || 0})`, cur)).join('');
    subEl.disabled = !list.length;
  }

  // 섹터(업종 대분류) — 값은 코드(G45)로 두고 이름은 DB에서 온 것을 쓴다.
  // 코드 오름차순이 곧 공식 분류 순서라 위치가 흔들리지 않는다.
  // 표의 '업종' 열은 소분류라, 대분류를 '업종'이라 부르면 같은 말이 두 층위를 가리켜 혼동된다.
  const secEl = document.getElementById('fin-wsec');
  if (secEl) {
    const cur  = F.wicsSector || '전체';
    const list = Object.keys(secCnt).sort();
    if (cur !== '전체' && !list.includes(cur)) list.push(cur);
    secEl.innerHTML = opt('전체', '섹터 전체', cur)
      + list.map(k => opt(k, `${secName[k] || k} (${secCnt[k] || 0})`, cur)).join('');
  }

  // 업종(소분류) — 표의 '업종' 열과 같은 값. 섹터가 선택돼 있으면 그 안에서만
  const wEl = document.getElementById('fin-wics');
  if (wEl) {
    const sel  = _finCatSel('_wics');
    const cur  = _finSelCur(sel);
    const list = Object.entries(wicsCnt).sort(byCntDesc).map(([s]) => s);
    sel.forEach(v => { if (!list.includes(v)) list.push(v); });
    wEl.innerHTML = _finMultiOpt(sel, '업종')
      + opt('전체', '업종 전체', cur)
      + list.map(s => opt(s, `${s} (${wicsCnt[s] || 0})`, cur)).join('');
    wEl.disabled = !list.length;
  }
}

// ── 열 필터 ────────────────────────────────────────────────────────────────
// 컬럼마다 값의 성격이 달라 양식도 달라야 한다:
//   cat  범주 — 값 목록에서 체크, 여러 개면 OR   (업종·테마·시장·경고·신고가구분)
//   num  숫자 — 최소~최대 범위                    (PER·시가총액·수익률 …)
//   text 문자 — 부분 일치                         (종목명·코드·날짜)
// 표의 대부분이 숫자라, 명시하지 않은 컬럼은 num으로 본다.
const FIN_FILTER_KIND = {
  corp_name: 'text', stock_code: 'text', w52_high_date: 'text', w52_low_date: 'text',
  market: 'cat', _wics: 'cat', _wsec: 'cat', _wmid: 'cat', _ind: 'cat', hgpr_cls: 'cat',
  fiscal_month: 'cat', base_date: 'cat', _riskRank: 'cat', _flowQ: 'cat', _lead: 'cat', _flowStage: 'cat', _taerin: 'cat',
  bsns_year: 'cat', quarter: 'cat', fs_div: 'cat',   // 재무제표 탭
};
// 값이 행에 그대로 없는 컬럼의 추출기. 배열을 주면 '그중 하나라도'로 매칭한다.
// _flowQ는 행에 숫자(정렬용 prio)로 들어 있어 그대로 고르면 '3'이 뜬다 → 라벨로 바꿔 준다
const FIN_FILTER_GET = {
  _riskRank: r => _riskTags(r),
  _flowQ:    r => _finFlowQ(r)?.label,   // 표에 열은 없고 수급빈집 칩 필터·내보내기만 쓴다
  _lead:     r => _finLead(r)?.label,
  _flowStage: r => r._gauge?.label,   // 정렬값은 칸 수(숫자), 필터는 단계 이름
  _taerin:    r => r._te?.label || null,   // 'A·B' / 'A' / 'B' — 후보가 아니면 목록에서 뺀다
};

// 빈집 판정 — 원본 규칙 '주도 업종 ∧ 수급 오실레이터 빈집'(09-19 회원 영상). 빈집 = 수급 위치 P25 미만
// (원본 가로바 파란 칸, 10-29 — config.js flowIsEmpty). 표에는 따로 열을 두지 않는다 — 원본처럼 '주도업종' 열과 '수급단계' 칸으로
// 읽는다(09-29 사용자 결정). 수급빈집 칩 필터·내보내기가 이 판정을 쓴다.
const FIN_FLOW_Q = {
  fill:  { label: '빈집',        prio: 2 },   // 주도 업종 ∧ P25 미만
  filln: { label: '빈집·비주도', prio: 1 },   // P25 미만이지만 주도 업종 밖
  hold:  { label: '차있음',      prio: 0 },   // P25 이상
};
const _finFlowKey = r => {
  const empty = flowIsEmpty(r.flow_gauge, r.flow_pctl);
  if (empty == null) return null;
  if (!empty) return 'hold';
  return !r.lead_flags || r.lead_flags.lead ? 'fill' : 'filln';   // 주도 판정 없는 옛 행은 빈집으로
};
const _finFlowQ   = r => FIN_FLOW_Q[_finFlowKey(r)] || null;

// 주도업종 열 — 종목의 WICS 중분류가 주도 업종 보드에서 어디인지(시황 주도 업종 카드와 같은 태그)
const _FIN_LEAD_TOP = 10;   // collect_leading LEAD_MOM_TOP·LEAD_BUY_TOP과 같게 — 바꾸면 셋 다(sector-lead.js)
const _FIN_LEAD_RS = 70;    // collect_leading SEC_RS_MIN과 같게
const FIN_LEAD_TAG = {
  lead: { label: '주도',   prio: 4 },
  weak: { label: '강도 낮음', prio: 3 },   // 모멘텀·매수 둘 다 상위 10이지만 상대강도 70 미만
  mom:  { label: '모멘텀', prio: 2 },
  buy:  { label: '매수',   prio: 1 },
  none: { label: '—',      prio: 0 },
};
function _finSector(r) {
  const mid = r.lead_flags?.mid;
  if (!mid || !FIN.flowInfo?.sectors) return null;
  if (FIN._secMapSrc !== FIN.flowInfo) {   // 판정이 바뀔 때만 다시 만든다
    FIN._secMap = Object.fromEntries(FIN.flowInfo.sectors.map(x => [x.mid_code, x]));
    FIN._secMapSrc = FIN.flowInfo;
  }
  return FIN._secMap[mid] || null;
}
function _finLead(r) {
  const s = _finSector(r);
  if (!s) return null;
  const m = s.mom_rank != null && s.mom_rank <= _FIN_LEAD_TOP, b = s.buy_rank != null && s.buy_rank <= _FIN_LEAD_TOP;
  const k = s.leading ? 'lead' : m && b ? 'weak' : m ? 'mom' : b ? 'buy' : 'none';
  return { key: k, ...FIN_LEAD_TAG[k], sec: s };
}

const _FIN_MULTI = '__multi__';

function _finFilterKind(col) { return FIN_FILTER_KIND[col] || 'num'; }
function _finCellVal(r, col) {
  const get = FIN_FILTER_GET[col];
  return get ? get(r) : r[col];
}

/** 범주 선택 Set — 컬럼마다 하나. 진실은 이 Set이고 상단 드롭다운은 그 단축 조작이다 */
function _finCatSel(col) {
  F.catSel = F.catSel || {};
  if (!(F.catSel[col] instanceof Set)) F.catSel[col] = new Set();
  return F.catSel[col];
}

/** 드롭다운에서 하나 고르기 — '전체'면 비우고, 그 외엔 그 값 하나로 바꾼다 */
function _finSelPick(col, val) {
  if (val === _FIN_MULTI) return;      // '여러 개' 표시용 옵션은 골라도 무시
  const sel = _finCatSel(col);
  sel.clear();
  if (val && val !== '전체') sel.add(val);
}

/** 드롭다운이 표시할 값 — 0개면 전체, 1개면 그 값, 여러 개면 전용 옵션 */
function _finSelCur(sel) {
  return !sel.size ? '전체' : sel.size === 1 ? [...sel][0] : _FIN_MULTI;
}

/** 여러 개 선택됐을 때만 맨 앞에 붙는 옵션 (드롭다운은 하나만 표시할 수 있다) */
function _finMultiOpt(sel, label) {
  return sel.size > 1
    ? `<option value="${_FIN_MULTI}" selected>${escapeHtml(label)} ${sel.size}개 선택</option>` : '';
}

/** 표에서 값을 눌러 켜고 끈다 — 같은 값을 다시 누르면 해제. 여러 개가 쌓이면 OR */
function toggleFinCellFilter(col, val) {
  const sel = _finCatSel(col);
  if (sel.has(val)) sel.delete(val); else sel.add(val);
  _renderFinView();
}

/** 현재 로드된 행에서 그 열의 값별 건수 — 팝오버 목록용 */
function _finCatCounts(col) {
  const cnt = {};
  (FIN.raw || []).forEach(r => {
    const v = _finCellVal(r, col);
    (Array.isArray(v) ? v : [v]).forEach(x => {
      if (x == null || x === '') return;
      cnt[x] = (cnt[x] || 0) + 1;
    });
  });
  return cnt;
}

/** 이 열에 필터가 걸려 있나 (버튼 강조용) */
function _finColActive(col) {
  const kind = _finFilterKind(col);
  if (kind === 'cat')  return _finCatSel(col).size;
  if (kind === 'text') return (F.textF?.[col] || '').trim() ? 1 : 0;
  return (F.numFilters || []).some(f => f.col === col) ? 1 : 0;
}

// ── 열 헤더 ▾ 필터 ─────────────────────────────────────────────────────────
function _colFilterBtn(col, label) {
  // 칩 줄이 '업종'·'PER' 같은 한글 이름을 쓸 수 있게 헤더가 알려준 라벨을 모아둔다.
  // 헤더는 매 렌더마다 다시 그려지므로 탭을 바꿔도 최신 라벨이 유지된다.
  FIN.colLabel = FIN.colLabel || {};
  if (label) FIN.colLabel[col] = label;
  const kind = _finFilterKind(col);
  const n    = _finColActive(col);
  const cnt  = kind === 'cat' && n > 1 ? n : '';
  return `<span class="col-filter-btn${n ? ' on' : ''}" data-no-detail`
    + ` onclick="event.stopPropagation();toggleFinColFilter('${col}',event,'${escJsStr(label)}')"`
    + ` title="${n ? '필터 걸림 — 눌러서 변경' : '이 열로 거르기'}">▾${cnt}</span>`;
}

function toggleFinColFilter(col, ev, label) {
  const old  = document.getElementById('fin-col-filter');
  const same = old && old.dataset.col === col;
  old?.remove();
  if (same) return;                     // 같은 버튼을 다시 누르면 닫기

  const kind = _finFilterKind(col);
  const box  = document.createElement('div');
  box.id = 'fin-col-filter';
  box.dataset.col = col;
  box.className = 'col-filter';
  box.innerHTML = `<div class="col-filter-head">${escapeHtml(label || col)}</div>`
    + (kind === 'cat' ? _finCatBody(col) : kind === 'text' ? _finTextBody(col) : _finNumBody(col));
  document.body.appendChild(box);

  // 표가 가로로 스크롤되는 영역 안이라 헤더 셀에 넣으면 잘린다 → body에 fixed로 띄운다.
  // 위아래 모두 뷰포트 안으로 가둔다 — 아래쪽만 막으면 버튼이 화면 위로 스크롤됐을 때
  // top이 음수가 돼 팝오버가 통째로 사라진다(실측).
  const r = ev.target.getBoundingClientRect();
  box.style.left = Math.max(8, Math.min(r.left, window.innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top  = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - box.offsetHeight - 8)) + 'px';
  box.querySelector('input')?.focus();
}

/** 범주 — 값 목록 체크 */
function _finCatBody(col) {
  const cnt  = _finCatCounts(col);
  const sel  = _finCatSel(col);
  const list = Object.entries(cnt).sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'ko'));
  sel.forEach(v => { if (!(v in cnt)) list.push([v, 0]); });   // 범위 밖 선택값도 남긴다
  return `<input class="form-input col-filter-q" placeholder="값 검색..."
            oninput="_finColFilterSearch(this.value)">`
    + `<div class="col-filter-list">`
    + (list.length ? list.map(([v, c]) =>
        `<label class="col-filter-item"><input type="checkbox" value="${escAttr(v)}"`
        + `${sel.has(v) ? ' checked' : ''} onchange="_finColFilterToggle('${col}',this)">`
        + `<span>${escapeHtml(v)}</span><span class="col-filter-cnt">${c}</span></label>`).join('')
       : `<div class="col-filter-hint" style="padding:6px">값이 없습니다</div>`)
    + `</div>`
    + `<div class="col-filter-foot">`
    + `<button class="chip chip-sm" onclick="_finColFilterClear('${col}')">모두 해제</button>`
    + `<span class="col-filter-hint">여러 개 = 그중 아무거나</span>`
    + `</div>`;
}

/** 숫자 — 최소~최대. 단위는 지표 목록에 정의된 배율을 따른다(억 단위 등) */
function _finNumBody(col) {
  const cur  = (F.numFilters || []).find(f => f.col === col) || {};
  const def  = _finNumCols().find(c => c[0] === col);
  const unit = def ? (def[1].match(/\(([^)]+)\)/)?.[1] || '') : '';
  return `<div class="col-filter-num">`
    + `<input class="form-input" id="cf-min" type="number" inputmode="decimal" placeholder="최소"`
    + ` value="${cur.min ?? ''}" onkeydown="if(event.key==='Enter')_finNumApply('${col}')">`
    + `<span>~</span>`
    + `<input class="form-input" id="cf-max" type="number" inputmode="decimal" placeholder="최대"`
    + ` value="${cur.max ?? ''}" onkeydown="if(event.key==='Enter')_finNumApply('${col}')">`
    + `</div>`
    + `<div class="col-filter-foot">`
    + `<button class="chip chip-sm" onclick="_finNumApply('${col}')">적용</button>`
    + `<button class="chip chip-sm" onclick="_finNumClear('${col}')">해제</button>`
    + `<span class="col-filter-hint">${unit ? escapeHtml(unit) + ' 단위' : '한쪽만 넣어도 됩니다'}</span>`
    + `</div>`;
}

/** 문자 — 부분 일치 */
function _finTextBody(col) {
  const cur = F.textF?.[col] || '';
  return `<input class="form-input col-filter-q" placeholder="포함할 글자"
            value="${escAttr(cur)}" oninput="_finTextApply('${col}',this.value)">`
    + `<div class="col-filter-foot">`
    + `<button class="chip chip-sm" onclick="_finTextApply('${col}','')">해제</button>`
    + `<span class="col-filter-hint">부분 일치</span>`
    + `</div>`;
}

function _finColFilterToggle(col, cb) {
  const sel = _finCatSel(col);
  if (cb.checked) sel.add(cb.value); else sel.delete(cb.value);
  _renderFinView();
}

function _finColFilterClear(col) {
  _finCatSel(col).clear();
  // 칩에서도 부르므로 팝오버가 다른 열로 열려 있을 수 있다 — 같은 열일 때만 체크를 푼다
  const box = document.getElementById('fin-col-filter');
  if (box && box.dataset.col === col) {
    box.querySelectorAll('input[type=checkbox]').forEach(c => { c.checked = false; });
  }
  _renderFinView();
}

function _finNumApply(col) {
  const box = document.getElementById('fin-col-filter');
  if (!box) return;
  if (_finNumSet(col, box.querySelector('#cf-min').value, box.querySelector('#cf-max').value)) {
    _renderFinView();
  }
}

function _finNumClear(col) {
  F.numFilters = (F.numFilters || []).filter(f => f.col !== col);
  const box = document.getElementById('fin-col-filter');
  if (box) box.querySelectorAll('input[type=number]').forEach(i => { i.value = ''; });
  _renderFinView();
}

// 문자 필터는 타이핑마다 2,500행을 다시 거르므로 잠깐 모아서 한 번만 돈다
let _finTextTimer = null;
function _finTextApply(col, v) {
  F.textF = F.textF || {};
  const t = (v || '').trim();
  if (t) F.textF[col] = t; else delete F.textF[col];
  clearTimeout(_finTextTimer);
  _finTextTimer = setTimeout(_renderFinView, 250);
}

function _finColFilterSearch(q) {
  const t = (q || '').trim().toLowerCase();
  document.querySelectorAll('#fin-col-filter .col-filter-item').forEach(el => {
    el.style.display = !t || el.innerText.toLowerCase().includes(t) ? '' : 'none';
  });
}

// 바깥을 누르면 닫는다 (헤더 버튼은 stopPropagation 하므로 여기 걸리지 않는다)
document.addEventListener('click', e => {
  const box = document.getElementById('fin-col-filter');
  if (box && !box.contains(e.target)) box.remove();
});

/**
 * 헤더 한 칸 — 정렬 + 이 열로 거르기.
 * 필터 양식(체크·범위·부분일치)은 컬럼 성격에서 자동으로 정해진다(FIN_FILTER_KIND).
 * @param {object} [o] {src: 출처 배지, extra: 뒤에 붙일 것(상세 펼침 버튼 등)}
 */
const _th = (col, label, o = {}) =>
  _sortBtn(col, label, o.src) + _colFilterBtn(col, label) + (o.extra || '');

/**
 * 공통 정렬 버튼 생성
 * @param {string} col   정렬 키
 * @param {string} label 표시 레이블
 * @returns {string} HTML 문자열
 */
// src 배지: 'D'=DART, 'C'=계산(DB), 'K'=KIS API
const _SRC = {
  D: '<sup style="font-size:calc(8px*var(--m-label));color:var(--green);font-weight:700;margin-left:1px">D</sup>',
  C: '<sup style="font-size:calc(8px*var(--m-label));color:var(--yellow);font-weight:700;margin-left:1px">C</sup>',
  K: '<sup style="font-size:calc(8px*var(--m-label));color:var(--tg);font-weight:700;margin-left:1px">K</sup>',
};
function _sortBtn(col, label, src) {
  const active = F.sortBy === col;
  const icon   = active ? (F.sortDir === 'desc' ? ' ↓' : ' ↑') : '';
  const clr    = active ? 'color:var(--tg);' : '';
  const badge  = src ? (_SRC[src] || '') : '';
  return `<span style="cursor:pointer;white-space:nowrap;${clr}user-select:none"
    onclick="_sortFin('${col}')"
  >${label}${badge}${icon}</span>`;
}

/**
 * 정렬 토글 — 다른 컬럼을 누르면 내림차순부터, 같은 컬럼을 다시 누르면 방향 전환.
 * (구 인라인 코드는 F.sortBy를 먼저 대입한 뒤 비교해 조건이 항상 참 → 새 컬럼을 눌러도
 *  직전 방향을 물려받았다. 비교를 대입보다 앞에 둬 바로잡음.)
 * 재조회 없이 캐시된 행만 다시 정렬·렌더한다.
 */
function _sortFin(col) {
  F.sortDir = (F.sortBy === col && F.sortDir === 'desc') ? 'asc' : 'desc';
  F.sortBy  = col;
  _renderFinView();
}

/**
 * 공통 정렬 적용
 * @param {Array}  rows
 * @param {string} defaultCol 기본 정렬 컬럼
 * @returns {Array} 정렬된 rows
 */
function _sortRows(rows, defaultCol = 'market_cap') {
  const col = F.sortBy || defaultCol;
  const dir = F.sortDir === 'asc' ? 1 : -1;
  // 빈 값은 방향과 무관하게 항상 뒤로 — 구현이 `?? -Infinity`라 오름차순에서
  // 데이터 없는 종목이 맨 앞을 차지하던 문제를 함께 해소
  const isEmpty = v => v == null || v === '';
  return rows.sort((a, b) => {
    const av = a[col], bv = b[col];
    if (isEmpty(av) || isEmpty(bv)) {
      if (isEmpty(av) && isEmpty(bv)) return 0;
      return isEmpty(av) ? 1 : -1;
    }
    // 문자열(종목명·산업·날짜·코드)은 한국어 정렬, 그 외 숫자·불리언은 수치 비교
    if (typeof av === 'string' || typeof bv === 'string') {
      return String(av).localeCompare(String(bv), 'ko') * dir;
    }
    return ((+av) - (+bv)) * dir;
  });
}

/**
 * 공통 모니터링 종목 코드 조회
 * @returns {Set|null} 모니터링 종목 코드 Set (전체 범위면 null)
 */
async function _getMonitoredCodes() {
  if (F.scope !== 'monitored') return null;
  const data = await fetchAllPages(
    sb.from('companies').select('code').eq('is_monitored', true).order('code')
  );
  // companies.code는 일부만 .KS/.KQ 접미사 — market_data/financials의 bare 코드와
  // 모두 매칭되도록 원본·접미사 제거본을 함께 담는다 (접미사 행이 필터에서 새던 문제)
  const set = new Set();
  data.forEach(c => { set.add(c.code); set.add(c.code.replace(/\.(KS|KQ)$/, '')); });
  return set;
}

/**
 * 전 종목 산업 메타 맵 (code → {ind, sub, sector}) — 1회 조회 후 FIN 캐시
 * getIndustryMap()은 모니터링 종목(약 313개)만 담아 '전체' 범위에선 산업이 대부분 비어버린다.
 * 실측(2026-09): industry 실값 1,361/2,661 · sub_industry 535 · sector(DART) 2,651.
 * @returns {Promise<Object>} 조회 실패 시 빈 객체(산업 컬럼만 '—'로 비고 표는 정상 렌더)
 */
async function _getCompanyMetaMap() {
  if (FIN.metaMap) return FIN.metaMap;
  const map = {};
  try {
    const COLS = 'code,industry,sub_industry,wics_industry,wics_code,wics_sector,wics_mid';
    const rows = await fetchPagesParallel(
      (s2, e2) => sb.from('companies').select(COLS).eq('active', true).order('code').range(s2, e2),
      sb.from('companies').select('code', { count: 'exact', head: true }).eq('active', true)
    );
    // companies.code는 일부만 .KS/.KQ 접미사 — market_data의 bare 코드와 맞춘다
    rows.forEach(c => {
      map[c.code.replace(/\.(KS|KQ)$/, '')] = {
        raw:   c.code,                  // 저장 시 where 절용 원본 코드(.KS/.KQ 포함 가능)
        ind:   c.industry      || '',   // 테마 (큐레이션, 일부 종목)
        sub:   c.sub_industry  || '',   // 세부 테마
        wics:  c.wics_industry || '',   // 업종 = WICS 소분류 (전 종목)
        wsec:  c.wics_sector   || '',   // 섹터 = WICS 대분류
        wmid:  c.wics_mid      || '',   // WICS 중분류
        wcode: c.wics_code     || '',   // 'G453010' — 앞 3자리가 섹터, 5자리가 중분류
      };
    });
  } catch (e) {
    console.warn('[기업분석] 업종·테마 메타 로드 실패 — 해당 컬럼 비움', e);
  }
  FIN.metaMap = map;
  return map;
}

// WICS 대분류 (wics_code 앞 3자리) — GICS 표준 섹터명
// WICS 분류 이름(섹터·중분류·업종)은 DB가 들고 있다 — collect_wics.py가 FnGuide 공식표
// (wiseindex.com/About/WICS)대로 채운다. 화면에서 코드를 잘라 이름을 짐작하지 않는다:
// 그렇게 했다가 G4535를 '전기·전자제품'으로 잘못 적어 2차전지주 80종목이 반도체로 보였다.

/**
 * 업종 셀 — WICS 소분류(전 종목 동일 기준). 대분류는 title로 보조 표기.
 * 테마와 한 칸에 섞지 않는다 — 기준이 다른 값이 한 컬럼에 섞이면 정렬·집계가 무의미해진다.
 * @param {Object} [m] _getCompanyMetaMap()의 종목 메타
 * @returns {string} td HTML
 */
function _wicsCell(m) {
  if (!m || !m.wics) return '<td style="color:var(--text3)">—</td>';
  // title에 3단계를 다 적는다 — 섹터 > 중분류 > 업종
  const tip = [m.wsec, m.wmid, m.wics].filter(Boolean).join(' > ');
  // 값을 누르면 그 업종만 본다. 여러 행에서 눌러 여러 업종을 쌓을 수 있다(같은 축 안은 OR).
  // data-no-detail: 행 클릭 위임(data-stock-open)이 종목 상세를 열지 않도록 막는다.
  const on = _finCatSel('_wics').has(m.wics);
  return `<td style="white-space:nowrap" title="${escAttr(tip)}">`
    + `<span class="badge badge-cat fin-cell-pick${on ? ' fin-cell-on' : ''}" data-no-detail`
    + ` onclick="toggleFinCellFilter('_wics','${escJsStr(m.wics)}')"`
    + ` title="${escAttr(tip)} — 눌러서 이 업종만 보기">${escapeHtml(m.wics)}</span></td>`;
}

/**
 * WICS 상위 단계 셀(섹터·중분류) — 업종 셀과 같이 눌러서 거를 수 있다.
 * 대표는 업종(소분류)이고 이 둘은 '업종 +'로 펼쳤을 때만 보인다.
 * @param {string} val 표시값
 * @param {string} col 필터 컬럼 키(_wsec·_wmid)
 */
function _wicsLevelCell(val, col) {
  if (!val) return '<td style="color:var(--text3)">—</td>';
  const on = _finCatSel(col).has(val);
  return `<td style="white-space:nowrap">`
    + `<span class="fin-cell-pick${on ? ' fin-cell-on' : ''}" data-no-detail`
    + ` onclick="toggleFinCellFilter('${col}','${escJsStr(val)}')"`
    + ` title="눌러서 이것만 보기">${escapeHtml(val)}</span></td>`;
}

/**
 * 테마 셀 — 큐레이션한 투자 테마 + 세부 테마. 없는 게 정상(전 종목에 붙일 성격이 아니다).
 * @param {Object} [m] _getCompanyMetaMap()의 종목 메타
 * @returns {string} td HTML
 */
function _themeCell(m, code) {
  // 테마는 큐레이션 값이라 표에서 바로 고칠 수 있게 한다(editor 이상).
  // 업종(WICS)은 외부 수집값이라 편집 대상이 아니다 — 고쳐도 다음 수집에 덮인다.
  const editable = typeof canEdit !== 'function' || canEdit();
  // 값을 누르면 그 테마로 거른다 — 값 클릭이 필터와 편집 둘 다일 수는 없어서
  // 편집은 ✎ 로 옮겼다(셀 전체 클릭 → 편집이던 기존 동작을 대체).
  const pen = editable && code
    ? ` <span data-no-detail onclick="startThemeEdit(this.closest('td'),'${escJsStr(code)}')"`
      + ` title="테마 수정" style="cursor:pointer;color:var(--text3)">✎</span>`
    : '';
  if (!m || !m.ind) {
    return `<td style="white-space:nowrap;color:var(--text3)">—${pen}</td>`;
  }
  const on  = _finCatSel('_ind').has(m.ind);
  const sub = m.sub
    ? `<div style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-top:2px">${escapeHtml(m.sub)}</div>`
    : '';
  return `<td style="white-space:nowrap;font-size:calc(12px*var(--m-sub))">`
    + `<span class="fin-cell-pick fin-cell-theme${on ? ' fin-cell-on' : ''}" data-no-detail`
    + ` onclick="toggleFinCellFilter('_ind','${escJsStr(m.ind)}')"`
    + ` title="눌러서 이 테마만 보기">${escapeHtml(m.ind)}</span>${pen}${sub}</td>`;
}

/** 현재 metaMap에서 쓰이고 있는 테마 목록 (상수 밖 값도 포함) */
function _themeOptions() {
  const extra = [...new Set(Object.values(FIN.metaMap || {}).map(m => m.ind).filter(Boolean))]
    .filter(v => !INDUSTRIES.includes(v)).sort((a, b) => a.localeCompare(b, 'ko'));
  return ['', ...INDUSTRIES, ...extra];
}

/** 특정 테마에 이미 쓰이는 세부테마 목록 — 자유 입력이라 datalist 제안으로만 쓴다 */
function _subOptions(theme) {
  return [...new Set(Object.values(FIN.metaMap || {})
    .filter(m => m.sub && (!theme || m.ind === theme)).map(m => m.sub))]
    .sort((a, b) => a.localeCompare(b, 'ko'));
}

/**
 * 테마 셀을 편집 폼으로 교체 — 테마(select) + 세부테마(자유 입력 + 제안).
 * 세부테마는 113종이라 고정 목록이 아니다. datalist로 기존 값을 제안하되 새 값도 받는다.
 * 두 값을 한 번에 저장(✓)해 테마만 바뀌고 세부가 남는 중간 상태를 만들지 않는다.
 */
function startThemeEdit(td, code) {
  if (td.querySelector('select')) return;          // 이미 편집 중
  const m = FIN.metaMap?.[code] || {};
  const cur = m.ind || '', curSub = m.sub || '';
  const opts = _themeOptions()
    .map(v => `<option value="${escAttr(v)}"${v === cur ? ' selected' : ''}>${v ? escapeHtml(v) : '(없음)'}</option>`)
    .join('');
  const listId = 'fin-sub-list';
  td.dataset.prev = td.innerHTML;
  td.dataset.code = code;
  td.innerHTML =
    `<div style="display:flex;gap:3px;align-items:center" onclick="event.stopPropagation()">
      <select class="form-select fin-edit-ind" style="width:88px;padding:2px 4px;font-size:calc(11px*var(--m-label))"
        onchange="_refreshSubList(this)">${opts}</select>
      <input class="form-input fin-edit-sub" list="${listId}" value="${escAttr(curSub)}" placeholder="세부"
        style="width:88px;padding:2px 4px;font-size:calc(11px*var(--m-label))"
        onkeydown="if(event.key==='Enter'){event.preventDefault();commitThemeEdit(this)}
                   else if(event.key==='Escape'){cancelThemeEdit(this)}">
      <datalist id="${listId}"></datalist>
      <span onclick="commitThemeEdit(this)" title="저장"
        style="cursor:pointer;padding:0 4px;color:var(--green);font-weight:700">✓</span>
      <span onclick="cancelThemeEdit(this)" title="취소"
        style="cursor:pointer;padding:0 3px;color:var(--text3)">✕</span>
    </div>`;
  _refreshSubList(td.querySelector('.fin-edit-ind'));
  td.querySelector('.fin-edit-ind').focus();
}

/** 선택된 테마에 맞춰 세부테마 제안 목록을 갈아끼운다 */
function _refreshSubList(el) {
  const td = el.closest('td');
  const dl = td?.querySelector('datalist');
  if (!dl) return;
  const theme = td.querySelector('.fin-edit-ind')?.value || '';
  dl.innerHTML = _subOptions(theme).map(v => `<option value="${escAttr(v)}">`).join('');
}

function cancelThemeEdit(el) {
  const td = el.closest('td');
  if (td && td.dataset.prev != null) { td.innerHTML = td.dataset.prev; delete td.dataset.prev; }
}

/** ✓ 또는 Enter — 테마·세부테마를 함께 저장 */
function commitThemeEdit(el) {
  const td = el.closest('td');
  if (!td) return;
  saveTheme(td.dataset.code, td.querySelector('.fin-edit-ind')?.value || '',
                             td.querySelector('.fin-edit-sub')?.value || '');
}

/**
 * 테마·세부테마 저장 — DB 반영 후 캐시(metaMap·indMap·행 정렬키)까지 맞춘 뒤 다시 그린다.
 * 두 값을 한 번의 UPDATE로 보내 '테마만 바뀌고 세부는 옛 값'인 중간 상태를 만들지 않는다.
 */
async function saveTheme(code, value, sub) {
  const m = FIN.metaMap?.[code];
  if (!m) return;
  const v = (value || '').trim();
  // 테마가 없으면 세부도 있을 수 없다 — 소속 없는 세부는 모순
  const sv = v ? (sub || '').trim() : '';
  if (v === m.ind && sv === m.sub) { _renderFinView(); return; }

  try {
    // .select()로 실제 갱신된 행을 되받는다 — RLS가 막으면 오류 없이 0건만 반환하므로,
    // 이를 확인하지 않으면 화면만 바뀌고 DB는 그대로인 상태를 성공으로 오인한다
    // (비로그인 anon으로 실측: HTTP 200 + 빈 배열).
    const { data, error } = await sb.from('companies')
      .update({ industry: v, sub_industry: sv })
      .eq('code', m.raw || code).select('code');
    if (error) throw error;
    if (!data || !data.length) throw new Error('권한이 없거나 대상 종목을 찾지 못했습니다');
  } catch (e) {
    toast('테마 저장 실패: ' + (e.message || e), 'error');
    _renderFinView();   // 캐시를 건드리기 전이라 원래 값으로 되돌아간다
    return;
  }

  m.ind = v; m.sub = sv;
  if (v) FIN.indMap[code] = v; else delete FIN.indMap[code];
  (FIN.raw || []).forEach(r => { if (r.stock_code === code) r._ind = v; });  // 정렬키 동기화
  _renderFinView();
  toast(v ? `${v}${sv ? ' · ' + sv : ''}` : '테마 비움', 'success');
}

/**
 * 공통 테이블 HTML 렌더링
 * @param {string[]} headers   th 배열 (HTML 문자열)
 * @param {string[]} bodyRows  tr 배열 (HTML 문자열)
 * @returns {string}
 */
function _renderTable(headers, bodyRows) {
  if (!bodyRows.length) return emptyHTML();
  return `
    <table style="border-collapse:collapse;width:max-content;min-width:100%;font-size:calc(13px*var(--m-body))">
      <thead>
        <tr>
          ${headers.map((h, i) => `<th style="
            position:sticky;top:0;z-index:${i === 0 ? 3 : 2};
            background-color:var(--bg2);   /* 단축 background는 background-image를 리셋해 상세열 음영이 죽는다 */
            border-bottom:2px solid var(--border2);
            text-align:left;padding:9px 12px;
            font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);
            text-transform:uppercase;letter-spacing:.06em;
            white-space:nowrap;
          ">${h}</th>`).join('')}
        </tr>
      </thead>
      <tbody>${bodyRows.join('')}</tbody>
    </table>`;
}

/**
 * 3탭 공통 로직 추출 — 데이터 조회 후 카운트 업데이트 + 테이블 렌더
 * @param {HTMLElement} el      대상 컨테이너
 * @param {Object}      config
 *   .fetchRows()       → Promise<Array>   탭별 데이터 조회 함수
 *   .defaultSort       → string           기본 정렬 컬럼
 *   .headers           → (rows)=>Array    헤더 배열 반환 함수
 *   .rowTemplate       → (row)=>string    행 HTML 반환 함수
 */
/** 한 번에 그리는 행 수 — 2,600행을 통째로 그리면 셀 11만 개라 첫 렌더가 수 초 걸린다 */
const FIN_CHUNK = 150;

// ══════════════════════════════════════════
//  컬럼 그룹 — 40여 개를 한 번에 보여주지 않고 용도별로 켜고 끈다.
//  숨김은 행 템플릿을 고치지 않고 nth-child CSS로 처리 → 두 탭에 그대로 적용되고
//  스크롤로 이어붙인 행에도 자동 반영된다.
//  ⚠ cols는 헤더 라벨과 정확히 일치해야 한다(정렬 화살표·출처 배지는 떼고 비교).
// ══════════════════════════════════════════
const FIN_COL_GROUPS = {
  market: [
    { key:'id',    name:'식별', always:true,
      // 주도업종·수급단계는 종목명 바로 옆 — 원본 규칙 '주도 업종 ∧ 수급 빈집'을 두 열로 바로 읽는다
      // (칩과 상관없이 항상 표시). 수급단계 = 수급 위치 막대·P(10-28 원본 1400종목 퍼센타일, 정렬도 P) +
      // 단계 이름, 빈집 = P25 미만(가로바 파란 칸) — 단계·빈집 모두 가로바 구간 기준 (10-29)
      cols:['종목명','주도업종','수급단계','코드','시장','섹터','중분류','업종','테마'] },
    // 거래량·거래대금은 '현재가 +' 상세로 들어가 거래 칩이 비어버리므로 시세로 흡수
    { key:'price', name:'시세',
      cols:['시가총액','현재가','전일대비','고가','저가','52주고가','52주저가','거래량','거래량증감률','신고가구분','등락률','1주','1달','3달','거래대금'] },
    { key:'val',   name:'밸류',
      cols:['PER','PBR','EPS','BPS'] },
    // 수급 칩은 빈집 필터를 겸한다(FIN_CHIP_FILTER) — 누르면 수급 컬럼을 열고 빈집 종목만 남긴다.
    // 빈집은 수급 이력 63거래일을 봐야 나오는 판정이라 백엔드가 미리 계산해 둔다
    { key:'flow',  name:'수급빈집',
      cols:['외국인보유율','외국인보유수','외국인순매수','프로그램순매수','융자잔고율','공매도수량'] },
    // 태린이아빠 국내 전략 후보(A: 주도 업종 빈집 + 거래대금·컨센·신고가 / B: RS70 일일 스크린).
    // 켜면 후보만 남긴다(FIN_CHIP_FILTER)
    { key:'taerin', name:'태린 후보',
      cols:['태린후보','RS'] },
    { key:'w52',   name:'52주 신고가',
      // 52주 고가·저가는 현재가와 나란히 봐야 의미가 있어 '현재가 +'로 옮겼다.
      // 여기 남은 건 언제 찍었나(날짜)와 그 대비 몇 %인가뿐이다
      cols:['52주고가일','52주저가일','52주고가대비%','52주저가대비%'] },
    { key:'stat',  name:'상태',
      cols:['경고'] },
    { key:'etc',   name:'참고',
      cols:['상장주수','거래량회전율','결산월','기준일'] },
  ],
  financial: [
    { key:'id',    name:'식별', always:true,
      cols:['종목명','코드','연도','분기','구분'] },
    { key:'pl',    name:'손익',
      cols:['매출액','매출총이익','매출원가','판관비','R&D','영업이익','기타영업수익','기타영업비용','세전이익','당기순이익'] },
    { key:'bs',    name:'재무상태',
      cols:['자산총계','부채총계','자본총계','유동자산','유동부채','비유동자산','자본금','이익잉여금'] },
    { key:'cf',    name:'현금흐름',
      cols:['영업현금흐름','투자현금흐름','재무현금흐름','CapEx(유형)','CapEx(무형)','CapEx합계','감가상각비','무형상각비','D&A','EBITDA','FCF'] },
    { key:'ratio', name:'비율',
      cols:['GPM','OPM','NPM','매출원가율','판관비율','부채비율','유동비율','ROE','ROA'] },
  ],
};

const FIN_COLS_LS = 'bati-fin-cols';

// 컬럼을 여는 동시에 행도 거르는 칩. 52주 고저나 빈집 판정을 볼 때 알고 싶은 건
// 대개 '지금 그런 종목이 뭐냐'라서, 켜면 해당 종목만 남긴다(끄면 필터도 함께 풀린다).
const FIN_CHIP_FILTER = {
  w52:   { col: 'hgpr_cls', val: '신고가', tip: '52주 컬럼을 열고 신고가 종목만 남깁니다' },
  flow:  { col: '_flowQ',   val: '빈집',   tip: '수급 컬럼을 열고 주도 업종의 빈집(수급 위치 P25 미만) 종목만 남깁니다' },
  taerin:{ col: '_taerin',  val: ['A·B', 'A', 'B'],
           tip: '태린이아빠 후보만 남깁니다 — A: 주도 업종 빈집 + 거래대금·컨센·신고가 중 하나 · B: RS70 + 기관·외국인 매수 상위 + 수급 빈' },
};

// ── 헤더 '+' 로 펼치는 상세 컬럼 ────────────────────────────────────────────
// 컬럼 칩과 층위가 다르다:
//   칩  = 용도별 묶음을 통째로 켜고 끄기 (수급을 볼지 말지)
//   '+' = 켜진 묶음 안에서 상세를 펼지 말지 (현재가는 보되 고가·저가까지 볼지)
// 대표 컬럼 하나만 남기고 부속은 기본 접힘 — 36열 중 8열이 접혀 28열로 시작한다.
const FIN_EXPAND_GROUPS = {
  market: [
    { key: 'wics',  lead: '업종',
      // WICS 3단계 중 업종(소분류)이 대표. 상위 두 단계는 묶어 볼 때만 필요하다
      cols: ['섹터', '중분류'] },
    { key: 'price', lead: '현재가',
      // 가격 상세 + 거래 상세. 거래대금은 유동성 확인용으로 늘 보는 값이라 제외.
      // 신고가구분·52주 고저도 여기 — 지금 값이 1년 범위 어디쯤인지는 현재가를 볼 때
      // 같이 보는 정보다. 52주고가 칸에는 현재가 위치 막대가 함께 그려진다.
      // 접으면 시가총액·현재가·등락률·거래대금만 남는다
      cols: ['전일대비', '고가', '저가', '52주고가', '52주저가', '거래량', '거래량증감률', '신고가구분'] },
    { key: 'ret',   lead: '등락률',
      // 당일 등락률이 대표값, 기간 수익률은 추세 확인용.
      // 3달은 64거래일 이력이 필요해 모니터링 종목 위주로만 채워진다(전체의 12%)
      cols: ['1주', '1달', '3달'] },
    { key: 'frgn',  lead: '외국인보유율',
      // 보유율(%)이 대표값, 보유수(주)는 절대 규모라 필요할 때만
      cols: ['외국인보유수'] },

  ],
  financial: [],
};
const FIN_EXPAND_LS = 'bati-fin-expand';

// ── 지표 범위 필터 ──────────────────────────────────────────────────────────
// [컬럼, 라벨, 입력배율]. 배율은 '입력값 × 배율 = DB값' — 시가총액·거래대금을 원 단위로
// 입력하게 하면 자릿수가 비현실적이라 억 단위로 받는다.
const FIN_NUM_COLS = {
  // [컬럼, 라벨, 배율, 그룹]. 그룹은 select의 <optgroup> — 19개를 평면으로 늘어놓으면
  // PER 말고 무엇이 있는지 드러나지 않아 첫 항목만 쓰게 된다.
  market: [
    ['per',               'PER',              1,   '밸류'],
    ['pbr',               'PBR',              1,   '밸류'],
    ['eps',               'EPS(원)',          1,   '밸류'],
    ['bps',               'BPS(원)',          1,   '밸류'],
    ['market_cap',        '시가총액(억)',      1e8, '시세'],
    ['price',             '현재가(원)',        1,   '시세'],
    ['price_change_rate', '등락률(%)',        1,   '시세'],
    ['week_return',       '1주수익률(%)',      1,   '시세'],
    ['month_return',      '1달수익률(%)',      1,   '시세'],
    ['quarter_return',    '3달수익률(%)',      1,   '시세'],
    ['volume',            '거래량(주)',        1,   '거래'],
    ['volume_change_rate','거래량증감률(%)',   1,   '거래'],
    ['trading_value',     '거래대금(억)',      1e8, '거래'],
    ['vol_turnover',      '거래량회전율(%)',   1,   '거래'],
    ['foreign_hold_rate', '외국인보유율(%)',   1,   '수급'],
    ['foreign_net_buy',   '외국인순매수',      1,   '수급'],
    ['loan_balance_rate', '융자잔고율(%)',     1,   '수급'],
    ['_w52HighPct',       '52주고가대비(%)',   1,   '52주'],
    ['_w52LowPct',        '52주저가대비(%)',   1,   '52주'],
  ],
  financial: [
    ['revenue',          '매출액(억)',    1e8, '손익'],
    ['operating_profit', '영업이익(억)',  1e8, '손익'],
    ['net_income',       '당기순이익(억)', 1e8, '손익'],
    ['ebitda',           'EBITDA(억)',   1e8, '현금흐름'],
    ['fcf',              'FCF(억)',      1e8, '현금흐름'],
    ['operating_margin', 'OPM(%)',       1,   '비율'],
    ['net_margin',       'NPM(%)',       1,   '비율'],
    ['roe',              'ROE(%)',       1,   '비율'],
    ['roa',              'ROA(%)',       1,   '비율'],
    ['debt_ratio',       '부채비율(%)',   1,   '비율'],
    ['current_ratio',    '유동비율(%)',   1,   '비율'],
  ],
};

function _finNumCols() {
  return FIN_NUM_COLS[F.mode === 'financial' ? 'financial' : 'market'] || [];
}

/** 지표 필터 추가 — 최소·최대 중 하나만 넣어도 된다 */
/**
 * 숫자 범위 조건 설정 — 상단 지표 필터와 열 헤더 ▾ 가 함께 쓴다.
 * 라벨·배율은 지표 목록(FIN_NUM_COLS)에서 찾고, 목록에 없는 열이면 넘겨받은 라벨을 쓴다
 * (표에는 지표 목록에 없는 숫자 열도 있다 — 고가·저가·상장주수 등).
 * @returns {boolean} 조건이 실제로 설정됐는지
 */
function _finNumSet(col, rawMin, rawMax, label) {
  const min = rawMin === '' ? null : Number(rawMin);
  const max = rawMax === '' ? null : Number(rawMax);
  if (min == null && max == null) { toast('최소 또는 최대를 입력하세요', 'error'); return false; }
  if (min != null && max != null && min > max) { toast('최소가 최대보다 큽니다', 'error'); return false; }
  const def = _finNumCols().find(c => c[0] === col);
  F.numFilters = (F.numFilters || []).filter(f => f.col !== col);   // 같은 컬럼은 교체
  F.numFilters.push({
    col, label: def ? def[1] : (label || col), scale: def ? def[2] : 1, min, max,
  });
  return true;
}

function removeFinNumFilter(col) {
  F.numFilters = (F.numFilters || []).filter(f => f.col !== col);
  _renderFinView();
}

/** 열 이름 — 헤더가 알려준 라벨, 없으면 컬럼 키 그대로 */
const _FIN_HIDDEN_LABEL = { _flowQ: '수급빈집' };   // 열은 없고 칩 필터만 거는 키
function _finColLabel(col) { return (FIN.colLabel || {})[col] || _FIN_HIDDEN_LABEL[col] || col; }

/**
 * 걸린 조건을 한 줄에 모아 보여준다.
 * 필터가 36개 열에 흩어져 있어 버튼 강조만으로는 무엇을 걸어뒀는지 알 수 없다.
 * 범주·문자·숫자를 가리지 않고 같은 칩으로 두고, ✕로 그 조건만 푼다.
 */
function _syncFinFilterChips() {
  const box = document.getElementById('fin-filter-chips');
  if (!box) return;
  const chip = (label, text, off) =>
    `<span class="chip chip-sm active" style="cursor:default">${escapeHtml(label)} ${escapeHtml(text)}`
    + `<span onclick="${off}" title="이 조건만 풀기"
       style="cursor:pointer;margin-left:5px;font-weight:700">✕</span></span>`;

  const chips = [];
  // '필터' 창에서 고른 것 — 창을 닫으면 안 보이므로 여기서 보여 주고 푼다(12-24)
  const on = v => v && v !== '전체';
  if (F.scope === 'monitored') chips.push(chip('종목 범위', '모니터링', "F.scope='all';_finSyncScope();loadFinancials()"));
  if (on(F.wicsSector)) chips.push(chip('섹터', FIN.secName?.[F.wicsSector] || F.wicsSector, "F.wicsSector='전체';_renderFinView()"));
  if (on(F.subIndustry)) chips.push(chip('세부테마', F.subIndustry, "F.subIndustry='전체';_renderFinView()"));
  // 범주 — 두 개까지는 값을 그대로 보여주고, 많아지면 개수로 줄인다
  Object.entries(F.catSel || {}).forEach(([col, set]) => {
    if (!set || !set.size) return;
    const text = set.size <= 2 ? [...set].join(' · ') : `${set.size}개`;
    chips.push(chip(_finColLabel(col), text, `_finColFilterClear('${escJsStr(col)}')`));
  });
  // 문자
  Object.entries(F.textF || {}).forEach(([col, q]) => {
    chips.push(chip(_finColLabel(col), `"${q}"`, `_finTextApply('${escJsStr(col)}','')`));
  });
  // 숫자
  (F.numFilters || []).forEach(f => {
    const range = f.min != null && f.max != null ? `${f.min}~${f.max}`
                : f.min != null ? `${f.min}↑` : `${f.max}↓`;
    chips.push(chip(f.label, range, `removeFinNumFilter('${escJsStr(f.col)}')`));
  });

  box.innerHTML = chips.join('') + (chips.length > 1
    ? `<button class="chip chip-sm" onclick="clearFinFilters()">조건 비우기</button>` : '');
  box.style.marginBottom = chips.length ? '.75rem' : '0';
}

/** 종목 범위 칸을 지금 값에 맞춘다 (칩·'조건 비우기'로 풀었을 때) */
function _finSyncScope() {
  const el = document.getElementById('fin-scope');
  if (el) el.value = F.scope;
}

/** 걸어둔 조건을 전부 푼다 (범위·섹터·업종·테마 고르기도 같이 풀린다) */
function clearFinFilters() {
  const wasScoped = F.scope === 'monitored';
  F.wicsSector = '전체';
  F.subIndustry = '전체';
  F.catSel = {};
  F.textF = {};
  F.numFilters = [];
  _finResetFilterChips();
  _saveFinCols();
  if (wasScoped) { F.scope = 'all'; _finSyncScope(); loadFinancials(); return; }   // 범위가 바뀌면 자료부터 다시
  _renderFinView();
}

function _finExpandGroups() {
  return FIN_EXPAND_GROUPS[F.mode === 'financial' ? 'financial' : 'market'] || [];
}

/** 펼쳐둔 그룹 키 Set (기본: 전부 접힘) */
// 한 번도 만진 적 없을 때의 기본 펼침 = 없음. 섹터·중분류도 접어 두어야 1440px 화면에서
// 시가총액·현재가·등락률이 첫 화면에 들어온다(12-24 사용자 결정, 09-26~12-23은 펼친 채였다).
// '업종 +'로 펼치면 그 선택은 저장돼 다음에도 유지된다.
const FIN_EXPAND_DEFAULT = { market: [] };
// 저장 판 번호 — 옛 저장값(판 번호 없음)의 'wics'는 고른 것인지 그때의 기본값인지 알 수 없어 한 번 접는다.
// 그 뒤 직접 펼치면 판 번호와 함께 저장돼 그대로 지킨다
const FIN_EXPAND_VER = 2;

function _finExpanded() {
  const m = F.mode === 'financial' ? 'financial' : 'market';
  FIN.expanded = FIN.expanded || {};
  if (!FIN.expanded[m]) {
    // null(저장된 적 없음)과 []( 사용자가 전부 접음)를 구분한다
    let saved = null;
    try {
      const all = JSON.parse(localStorage.getItem(FIN_EXPAND_LS)) || {};
      saved = all[m];
      if (saved && all.v !== FIN_EXPAND_VER) saved = saved.filter(k => k !== 'wics');
    } catch (e) {}
    FIN.expanded[m] = new Set(saved ?? FIN_EXPAND_DEFAULT[m] ?? []);
  }
  return FIN.expanded[m];
}

function toggleFinExpand(key) {
  const s = _finExpanded();
  s.has(key) ? s.delete(key) : s.add(key);
  try {
    const all = { v: FIN_EXPAND_VER };
    Object.entries(FIN.expanded || {}).forEach(([m, v]) => { all[m] = [...v]; });
    localStorage.setItem(FIN_EXPAND_LS, JSON.stringify(all));
  } catch (e) { /* 사생활 모드 */ }
  _renderFinView();   // 헤더 기호·숨김이 함께 바뀌므로 통째로 다시 그린다
}

/**
 * 대표 컬럼 헤더 뒤에 붙는 펼침 버튼.
 * _sortBtn이 만든 정렬 span **밖에** 두어 클릭이 정렬로 새지 않게 한다.
 */
function _expandBtn(key, n) {
  const on = _finExpanded().has(key);
  return `<span onclick="toggleFinExpand('${key}')" title="${on ? '상세 접기' : `상세 ${n}열 펼치기`}"
    style="cursor:pointer;user-select:none;margin-left:4px;padding:0 3px;border-radius:var(--radius-tag);
    border:1px solid var(--border);color:var(--text2);font-weight:700">${on ? '−' : '+'}</span>`;
}

// ── 표 글자 크기 ────────────────────────────────────────────────────────────
// 전역 조절(설정 페이지)은 document 전체 zoom이라 사이드바까지 같이 커진다.
// 표는 36열짜리라 "더 많이 보려고 줄이거나" "읽으려고 키우는" 요구가 따로 있어,
// #fin-table에만 --m-* 배율을 덮어쓴다. 표 안의 font-size는 전부
// calc(NNpx*var(--m-역할)) 규약이라 변수만 바꾸면 일괄로 따라온다.
const FIN_FONT_LS = 'bati-fin-font';
const FIN_FONT_MIN = 70, FIN_FONT_MAX = 130, FIN_FONT_STEP = 10;

function _finFontPct() {
  const v = Math.round(Number(localStorage.getItem(FIN_FONT_LS)));
  return Number.isFinite(v) && v ? Math.min(FIN_FONT_MAX, Math.max(FIN_FONT_MIN, v)) : 100;
}

// --fs-* 의 기준 px과 대응 역할 (style.css :root 정의와 같이 유지할 것)
const FIN_FS_BASE = { '--fs-data': [12, 'sub'], '--fs-label': [11, 'label'],
                      '--fs-value': [15, 'title'], '--fs-big': [22, 'title'] };

/**
 * 배율을 표 컨테이너에 적용 — 내부 재렌더와 무관하게 유지되도록 #fin-table에 건다.
 *
 * --m-* 만 덮어써선 안 된다. style.css의 `td { font-size: var(--fs-data) }` 계열은
 * --fs-data 가 :root에서 이미 calc(12px*1)로 **확정된 뒤 상속**되므로, 하위에서
 * --m-sub 를 바꿔도 반영되지 않는다(실측: table은 커지는데 td는 12px 고정).
 * 그래서 --fs-* 도 함께 덮어쓴다.
 *
 * 또한 전역 역할별 배율(설정 페이지, config.js)이 따로 있으므로 **곱해서** 합성한다.
 */
function _applyFinFont() {
  const el = document.getElementById('fin-table');
  if (!el) return;
  const r = _finFontPct() / 100;
  const g = k => fontRoleScale(k);   // 전역 역할 배율(사용자 × 기기, config.js)

  ['title', 'body', 'sub', 'label'].forEach(k =>
    el.style.setProperty(`--m-${k}`, r === 1 ? '' : String(g(k) * r)));
  Object.entries(FIN_FS_BASE).forEach(([v, [px, role]]) =>
    el.style.setProperty(v, r === 1 ? '' : `calc(${px}px*${g(role) * r})`));

  const out = document.getElementById('fin-font-val');
  if (out) out.textContent = _finFontPct() + '%';
  _setFinTableHeight();   // 행 높이가 바뀌므로 표 높이 재계산
}

function setFinFont(pct) {
  const v = Math.min(FIN_FONT_MAX, Math.max(FIN_FONT_MIN, Math.round(pct)));
  try { localStorage.setItem(FIN_FONT_LS, String(v)); } catch (e) { /* 사생활 모드 */ }
  _applyFinFont();
}

function stepFinFont(delta) { setFinFont(_finFontPct() + delta * FIN_FONT_STEP); }

/** 현재 탭의 그룹 정의 */
function _finGroups() {
  return FIN_COL_GROUPS[F.mode === 'financial' ? 'financial' : 'market'] || [];
}

/** 현재 탭에서 꺼둔 그룹 키 Set */
// 한 번도 만진 적 없을 때 꺼둘 묶음. 52주 신고가·수급빈집은 행 필터를 겸하므로(FIN_CHIP_FILTER)
// 켜진 채로 시작하면 표가 수백 종목만 보인다 — 꺼둔 상태에서 출발한다.
const FIN_COLS_DEFAULT_OFF = { market: ['w52', 'flow', 'taerin'] };

/** 필터를 겸하는 칩을 끈다 — 필터 조건은 저장되지 않아서(페이지 진입·'조건 비우기' 때 비워짐)
 *  칩만 켜진 채 남으면 '켜져 있는데 안 거르는' 상태가 된다. 칩과 필터를 같이 끈다 */
function _finResetFilterChips() {
  const off = FIN.colsOff?.market;
  if (off) Object.keys(FIN_CHIP_FILTER).forEach(k => off.add(k));
}

function _finColsOff() {
  const m = F.mode === 'financial' ? 'financial' : 'market';
  FIN.colsOff = FIN.colsOff || {};
  if (!FIN.colsOff[m]) {
    // null(저장된 적 없음)과 [](사용자가 전부 켬)를 구분한다
    let saved = null;
    try { saved = (JSON.parse(localStorage.getItem(FIN_COLS_LS)) || {})[m]; } catch (e) {}
    FIN.colsOff[m] = new Set(saved ?? FIN_COLS_DEFAULT_OFF[m] ?? []);
    // 저장된 상태가 '켜짐'이어도 필터 칩은 꺼진 채 시작한다(필터 조건은 저장되지 않는다)
    if (m === 'market') Object.keys(FIN_CHIP_FILTER).forEach(k => FIN.colsOff[m].add(k));
  }
  return FIN.colsOff[m];
}

function _saveFinCols() {
  try {
    const all = {};
    Object.entries(FIN.colsOff || {}).forEach(([m, s]) => { all[m] = [...s]; });
    localStorage.setItem(FIN_COLS_LS, JSON.stringify(all));
  } catch (e) { /* 사생활 모드 등 — 저장 실패해도 화면은 정상 */ }
}

/** th 텍스트 → 순수 컬럼 라벨 (정렬 화살표·출처 배지·펼침 기호 제거) */
function _finThLabel(th) {
  // 헤더 텍스트에서 장식을 걷어내 순수 라벨만 남긴다 — 컬럼 숨김·펼침이 이 라벨로 열을 찾는다.
  // ▾(열 필터 버튼, 범주면 ▾2처럼 개수가 붙는다)를 빠뜨리면 라벨이 안 맞아
  // 펼침·숨김이 통째로 무력해진다.
  return th.textContent.trim()
           .replace(/[↓↑]/g, '')
           .replace(/▾\d*/g, '')
           .replace(/[+−]\s*$/, '')
           .replace(/[DCK]$/, '')
           .trim();
}

/** 꺼둔 그룹의 컬럼을 nth-child 규칙으로 숨긴다 */
function _applyFinColVisibility() {
  const off = _finColsOff();
  const hidden = new Set();
  _finGroups().forEach(g => { if (!g.always && off.has(g.key)) g.cols.forEach(c => hidden.add(c)); });
  // 접어둔 상세 컬럼도 같은 방식으로 숨긴다 (칩과 독립 — 둘 중 하나라도 끄면 숨김)
  const exp = _finExpanded();
  _finExpandGroups().forEach(g => { if (!exp.has(g.key)) g.cols.forEach(c => hidden.add(c)); });

  // textContent 사용: 이미 display:none인 th는 innerText가 빈 문자열이라 라벨을 잃는다
  const ths = Array.from(document.querySelectorAll('#fin-table thead th'));
  const nth = [];
  ths.forEach((th, i) => {
    const label = _finThLabel(th);
    if (hidden.has(label)) nth.push(i + 1);   // nth-child는 1부터
  });

  // 펼쳐진 상세 컬럼은 배경 톤 + 좌우 경계선으로 묶어 표시한다.
  // 안 그러면 어디서 어디까지가 '현재가에 딸려 나온 열'인지 구분이 안 된다.
  const label2idx = new Map();
  ths.forEach((th, i) => label2idx.set(_finThLabel(th), i + 1));
  const detail = [];
  _finExpandGroups().forEach(g => {
    if (!exp.has(g.key)) return;
    const idx = g.cols.map(c => label2idx.get(c)).filter(Boolean).sort((a, b) => a - b);
    if (idx.length) detail.push(idx);
  });

  let el = document.getElementById('fin-col-style');
  if (!el) { el = document.createElement('style'); el.id = 'fin-col-style'; document.head.appendChild(el); }
  const rules = nth.map(n =>
    `#fin-table th:nth-child(${n}),#fin-table td:nth-child(${n}){display:none}`);
  detail.forEach(idx => {
    const sel = n => `#fin-table th:nth-child(${n}),#fin-table td:nth-child(${n})`;
    // background-image로 칠한다 — background로 쓰면 sticky 헤더·첫 열의 불투명 배경을 덮어
    // 스크롤 시 뒤 셀이 비친다. box-shadow도 헤더의 기존 하단 그림자를 덮으므로 테두리를 쓴다.
    idx.forEach(n => rules.push(
      `${sel(n)}{background-image:linear-gradient(rgba(237,187,0,.06),rgba(237,187,0,.06))}`));
    rules.push(`${sel(idx[0])}{border-left:1px solid var(--border2)}`);
    rules.push(`${sel(idx[idx.length - 1])}{border-right:1px solid var(--border2)}`);
  });
  // 휴대폰 카드 보기에서 보일 칸(열 숨김보다 우선) — 정렬 중인 칸도 같이 보여 줌
  const spec = FIN_CARD_COLS[F.mode] || FIN_CARD_COLS.market;
  const C = n => `#fin-table.fin-cards tbody td:nth-child(${n})`;
  const sortTh = ths.find(th => th.querySelector(`[onclick="_sortFin('${F.sortBy}')"]`));
  const sortLabel = sortTh ? _finThLabel(sortTh) : null;
  const metas = [...spec.meta];
  if (sortLabel && sortLabel !== spec.r1 && sortLabel !== spec.r2 && !metas.includes(sortLabel) && ths.indexOf(sortTh) > 0) metas.push(sortLabel);
  const r1 = label2idx.get(spec.r1), r2 = label2idx.get(spec.r2);
  if (r1) rules.push(`${C(r1)}{display:block;order:2;margin-left:auto;text-align:right;font-weight:600;color:var(--text);font-size:calc(15px*var(--m-title)) !important}`);
  if (r2) rules.push(`${C(r2)}{display:block;order:6;margin-left:auto;text-align:right;font-weight:600;font-size:calc(13px*var(--m-body)) !important}`);
  metas.forEach(lb => {
    const i = label2idx.get(lb);
    if (!i) return;
    const q = JSON.stringify(lb + ' ');
    rules.push(`${C(i)}{display:inline-block;order:4;font-size:calc(12px*var(--m-sub)) !important}`);
    if (spec.bare && spec.meta.includes(lb)) return;
    rules.push(`${C(i)}::before{content:${q};color:var(--text3);font-weight:400}`);
    // 정렬 중인 칸 = 굵게(12-22 점수: 노랑이면 모든 카드에 노란 '시가총액'이 줄지어 섬 — 노랑은 누르는 것·지금 위치만)
    if (lb === sortLabel) rules.push(`${C(i)}::before{color:var(--text2);font-weight:600}`);
  });
  el.textContent = rules.join('');

  const info = document.getElementById('fin-col-info');
  if (info) info.textContent = `${ths.length}열 중 ${ths.length - nth.length}열`;
}

/** 빠른 고르기(표 위)와 '표 설정' 창 안의 열 묶음·글자 크기 — 탭마다 묶음이 달라 렌더 시점에 다시 그린다 */
function _syncFinColChips() {
  const off = _finColsOff();
  // 조건 칩 ✕나 열 머리 ▾로 조건을 풀었으면 빠른 고르기 단추도 끈다('켜져 있는데 안 거르는' 상태 방지)
  if (F.mode !== 'financial') Object.entries(FIN_CHIP_FILTER).forEach(([k, c]) => { if (!_finCatSel(c.col).size) off.add(k); });
  const chip = g => `<button type="button" class="chip chip-sm ${off.has(g.key) ? '' : 'active'}" data-fk="${g.key}"
      aria-pressed="${!off.has(g.key)}" onclick="toggleFinColGroup('${g.key}')"
      title="${escAttr(FIN_CHIP_FILTER[g.key]?.tip || g.cols.join(' · '))}">${g.name}</button>`;
  const groups = _finGroups().filter(g => !g.always);
  // 다시 그리면 누르던 단추가 사라져 키보드 자리가 풀린다 — 같은 단추로 되돌린다
  const fk = document.activeElement?.dataset?.fk;

  const quick = document.getElementById('fin-quick');
  if (quick) quick.innerHTML = groups.filter(g => FIN_CHIP_FILTER[g.key]).map(chip).join('');

  const el = document.getElementById('fin-cols');
  if (el) el.innerHTML = `
    <div class="fin-set-h"><b>보이는 열</b><span id="fin-col-info"></span></div>
    <div class="fin-set-row">${groups.filter(g => !FIN_CHIP_FILTER[g.key]).map(chip).join('')}
      <button type="button" class="chip chip-sm" data-fk="_all" onclick="setFinColsAll()" title="묶음을 모두 켭니다 (빠른 고르기 셋은 그대로)">모두 켜기</button></div>
    ${F.mode === 'financial' ? `<p class="fin-set-note">열 이름 옆 작은 글자: ${_SRC.D} 금융감독원 공시(DART), ${_SRC.C} 공시 값으로 계산</p>` : ''}
    <div class="fin-set-h"><b>글자 크기</b></div>
    <div class="fin-set-row">
      <button type="button" class="chip chip-sm" data-fk="_f-" onclick="stepFinFont(-1)" aria-label="표 글자 작게">−</button>
      <span id="fin-font-val"></span>
      <button type="button" class="chip chip-sm" data-fk="_f+" onclick="stepFinFont(1)" aria-label="표 글자 크게">+</button>
      <button type="button" class="chip chip-sm" data-fk="_f0" onclick="setFinFont(100)">기본으로</button></div>`;
  if (fk) document.querySelector(`.fin-bar [data-fk="${fk}"]`)?.focus({ preventScroll: true });
}

function toggleFinColGroup(key) {
  const off = _finColsOff();
  off.has(key) ? off.delete(key) : off.add(key);
  _saveFinCols();
  // 컬럼과 함께 행도 거르는 칩(52주 신고가·수급빈집)
  const cf = FIN_CHIP_FILTER[key];
  if (cf) {
    const sel = _finCatSel(cf.col);
    const vals = [].concat(cf.val);   // 여러 값을 한 번에 거는 칩도 있다(태린 후보 A·B)
    if (off.has(key)) vals.forEach(v => sel.delete(v));
    else { sel.clear(); vals.forEach(v => sel.add(v)); }
    _renderFinView();   // 행이 바뀌므로 통째로 다시 그린다(칩·컬럼 갱신 포함)
    return;
  }
  _syncFinColChips();
  _applyFinColVisibility();
}

function setFinColsAll() {
  // 필터를 겸하는 칩(52주 신고가·수급빈집)은 그대로 둔다 — 켜면 행이 걸러지므로 '모든 컬럼'과 다르다
  const off = _finColsOff();
  [...off].forEach(k => { if (!FIN_CHIP_FILTER[k]) off.delete(k); });
  _saveFinCols();
  _syncFinColChips();
  _applyFinColVisibility();
}

/** 조회 조건 키 — 같으면 네트워크 재조회 없이 캐시(FIN.raw)를 쓴다 */
function _finCacheKey() {
  return `${F.mode}|${F.scope}`;
}

async function _loadTabData(el, config) {
  FIN.cfg = config;
  FIN.el  = el;

  const key = _finCacheKey();
  if (FIN.rawKey !== key || !FIN.raw) {
    FIN.raw    = await config.fetchRows();
    FIN.rawKey = key;
  }
  _renderFinView();
}

/**
 * 캐시된 행으로 필터·정렬·렌더만 다시 수행 — 네트워크 호출 0회.
 * 정렬/검색/산업 필터는 모두 이 경로를 탄다(구: loadFinancials()로 매번 전량 재조회,
 * 정렬 한 번에 REST 3회·2MB·4.7초였음).
 */
function _renderFinView() {
  const cfg = FIN.cfg;
  const el  = FIN.el || document.getElementById('fin-table-inner') || document.getElementById('fin-table');
  if (!cfg || !FIN.raw || !el) return;

  _syncFinSectorOptions(FIN.raw);   // 선택된 산업에 맞춰 세부산업 목록·건수 갱신

  // slice(): _sortRows가 제자리 정렬이라 캐시 원본이 뒤섞이지 않게 사본에서 정렬
  const rows = _sortRows(_applyFinFilter(FIN.raw).slice(), cfg.defaultSort || 'market_cap');
  _finData = rows;   // CSV 내보내기는 렌더된 일부가 아니라 이 전체 집합을 쓴다

  const cnt = document.getElementById('fin-count');
  if (cnt) cnt.textContent = `${rows.length.toLocaleString()}개`;

  FIN.rendered = Math.min(Math.max(FIN_CHUNK, FIN.keepRows || 0), rows.length);   // 뒤로 가기로 돌아오면 내려 본 줄까지(finKeep)
  if (rows.length) FIN.keepRows = 0;
  el.innerHTML = _renderTable(
    typeof cfg.headers === 'function' ? cfg.headers(rows) : cfg.headers,
    rows.slice(0, FIN.rendered).map(cfg.rowTemplate)
  );
  _setFinTableHeight();
  _bindFinLazyRows();
  _syncFinFilterChips();         // 걸린 조건 칩 (범주·문자·숫자 모두)
  _finRenderLeadBoard();         // 주도 업종 보드(시장 현황 탭) — 업종 선택 표시가 바뀌므로 매번
  _syncFinColChips();            // 탭마다 그룹이 달라 매 렌더 갱신
  _applyFinColVisibility();      // 헤더 인덱스가 바뀔 수 있어 렌더 후 다시 적용
  _applyFinFont();               // 칩 줄이 새로 그려지므로 표시값도 함께 갱신
  _finSyncPhoneBar(rows.length); // 휴대폰 필터 버튼 개수·정렬 목록·카드 보기
  _finFlowSearch(rows);          // 검색한 종목의 수급(표 아래)
}

// ══════════════════════════════════════════
//  검색한 종목의 수급 (12-21 사용자 요청 '기업 분석에서 종목을 검색하면 수급 정보도 같이')
//  표 아래에 종목 리포트 '수급흐름' 탭과 같은 카드(report.js rpFlowCardsFill — 수급 단계 + 외국인·기관·프로그램 30일).
//  대상 = 이름이 검색어와 똑같은 종목, 없으면 결과가 하나일 때 그 종목. 결과가 여럿(FIN_FLOW_PICK_MAX개까지)이면 고르는 칩만.
//  정렬·열 바꾸기로 다시 그려도 같은 종목이면 다시 받지 않는다
// ══════════════════════════════════════════
const FIN_FLOW_PICK_MAX = 8;

function _finFlowSearch(rows) {
  const box = document.getElementById('fin-flow');
  if (!box) return;
  const q = (F.q || '').trim();
  const hit = q ? (rows.find(r => r.corp_name === q) || (rows.length === 1 ? rows[0] : null)) : null;
  const pick = q && rows.length > 1 && rows.length <= FIN_FLOW_PICK_MAX ? rows.filter(r => r !== hit) : [];
  if (!hit && !pick.length) { box.hidden = true; box.innerHTML = ''; FIN.flowCode = null; return; }
  if (hit && FIN.flowCode === hit.stock_code && box.querySelector('.fin-flow-body')) return;   // 같은 종목 — 그대로

  box.hidden = false;
  FIN.flowCode = hit ? hit.stock_code : null;
  const chips = pick.length ? `<div class="fin-flow-pick">
      <span class="t-meta">${hit ? '다른 종목' : '수급을 볼 종목'}</span>
      ${pick.map(r => `<button type="button" class="chip chip-sm" onclick="finFlowPick('${escJsStr(r.corp_name || '')}')">${escapeHtml(r.corp_name || '')}</button>`).join('')}
    </div>` : '';
  box.innerHTML = `<div class="section-header fin-flow-head">
      <span class="section-title">${hit ? `${escapeHtml(hit.corp_name || '')} 수급` : '검색한 종목의 수급'}</span>
      ${hit ? `<button type="button" class="btn btn-sm" onclick="openReportFor('${escJsStr(hit.stock_code)}','${escJsStr(hit.corp_name || '')}')">종목 리포트 →</button>` : ''}
    </div>
    ${chips}
    ${hit ? `<div class="fin-flow-body">${loadingHTML()}</div>` : ''}`;
  const body = box.querySelector('.fin-flow-body');
  // 검색어가 바뀌어 box가 다시 그려지면 이 body는 떨어져 나가므로 늦게 온 응답이 새 종목 칸을 덮지 않는다
  if (body && typeof rpFlowCardsFill === 'function') {
    rpFlowCardsFill(body, hit.stock_code, hit.corp_name || '').catch(e => { body.innerHTML = errorHTML(e.message); });
  }
}

/** 여러 종목이 걸렸을 때 칩으로 하나 고르기 — 검색어를 그 이름으로 바꾼다(표도 같이 좁혀짐) */
function finFlowPick(name) {
  F.q = name;
  const inp = document.getElementById('fin-q');
  if (inp) inp.value = name;
  _renderFinView();
}

// ══════════════════════════════════════════
//  휴대폰 기업 분석 (12-20 디자인 개선) — 필터는 아래에서 올라오는 창, 표는 두 줄 카드
//  카드: 1줄 = 종목명 … 현재가 / 2줄 = 업종·시가총액·거래대금·정렬 중인 값 … 등락률 (재무제표 탭은 매출·영업이익 등)
//  같은 표 행을 CSS로 카드처럼 보이게 한다(행을 따로 만들지 않음 → 이어 붙이는 행·열 숨김이 그대로 적용).
//  보이는 칸은 _applyFinColVisibility()가 열 번호로 만든다. '표'를 고르면 예전 표(기기에 기억)
// ══════════════════════════════════════════
const FIN_VIEW_LS = 'bati-fin-view';
const FIN_CARD_COLS = {
  market:    { r1: '현재가', r2: '등락률', meta: ['업종', '시가총액'], bare: true },   // 정렬 중인 칸은 따로 붙음. bare = 보면 아는 값이라 이름을 안 붙임
  financial: { r1: '매출액', r2: '영업이익', meta: ['OPM', 'ROE'] },
};
const _FIN_PHONE = matchMedia('(max-width: 900px)');

function _finCardMode() {
  let v = null;
  try { v = localStorage.getItem(FIN_VIEW_LS); } catch (e) { /* 저장소 차단 */ }
  return _FIN_PHONE.matches && v !== 'table';
}

function setFinView(v) {
  try { localStorage.setItem(FIN_VIEW_LS, v); } catch (e) { /* 이번 화면에만 */ }
  _finApplyView();
}

function _finApplyView() {
  const on = _finCardMode();
  document.getElementById('fin-table')?.classList.toggle('fin-cards', on);
  document.getElementById('content')?.classList.toggle('fin-card-mode', on);
  const link = document.getElementById('fin-view-link');
  if (link) link.textContent = on ? '표로 보기' : '카드로 보기';
  _setFinTableHeight();
}
_FIN_PHONE.addEventListener?.('change', () => { if (document.getElementById('fin-table')) _finApplyView(); });

// 표 위 창 둘('필터'·'표 설정') — 넓은 화면은 단추 아래 상자, 휴대폰은 아래에서 올라오는 창. 한 번에 하나만
const _FIN_PANELS = { 'fin-filters': 'fin-filter-btn', 'fin-set': 'fin-set-btn' };
const _finPanelOpen = id => !!document.getElementById(id)?.classList.contains('open');
function _finPanel(id, open) {
  const el = document.getElementById(id);
  if (!el || _finPanelOpen(id) === open) return;
  if (open) finPanelsClose();
  const inside = el.contains(document.activeElement);
  el.classList.toggle('open', open);
  document.querySelector('.fin-sheet-bg')?.classList.toggle('open', open);
  const btn = document.getElementById(_FIN_PANELS[id]);
  btn?.setAttribute('aria-expanded', String(open));
  if (open) {
    winOpened(id, () => _finPanel(id, false));
    (_FIN_PHONE.matches && id === 'fin-filters' ? document.getElementById('fin-sort-col') : el.querySelector('select, .chip'))?.focus({ preventScroll: true });
  } else {
    winClosed(id);
    if (inside) btn?.focus({ preventScroll: true });
  }
}
function finPanelsClose() { Object.keys(_FIN_PANELS).forEach(id => _finPanel(id, false)); }
function finFilterSheet(open) { _finPanel('fin-filters', open); }
function finSetSheet(open) { _finPanel('fin-set', open); }
// 넓은 화면엔 뒤 가림막이 없다 → 바깥을 누르면 닫는다. 누르면 다시 그려지는 단추가 있어 closest 대신 지나온 길로 본다
document.addEventListener('click', e => {
  if (!Object.keys(_FIN_PANELS).some(_finPanelOpen)) return;
  if (!e.composedPath().some(n => n.classList?.contains('fin-pop') || n.classList?.contains('fin-sortline'))) finPanelsClose();
});

function _finSyncPhoneBar(n) {
  const on = v => v && v !== '전체';
  const cnt = (F.scope === 'monitored' ? 1 : 0) + (on(F.wicsSector) ? 1 : 0) + (_finCatSel('_wics').size ? 1 : 0)
    + (_finCatSel('_ind').size ? 1 : 0) + (on(F.subIndustry) ? 1 : 0);
  const btn = document.getElementById('fin-filter-btn');
  if (btn) btn.innerHTML = `${_ICO.flow}필터${cnt ? ` <b>${cnt}</b>` : ''}`;
  const sn = document.getElementById('fin-sheet-n');
  if (sn) sn.textContent = `${(n || 0).toLocaleString()}개`;
  // 정렬 목록 — 지금 탭의 열 머리(정렬 버튼이 있는 칸)에서
  const sel = document.getElementById('fin-sort-col');
  if (sel) {
    const opts = [...document.querySelectorAll('#fin-table thead th [onclick^="_sortFin("]')].map(s => {
      const col = (s.getAttribute('onclick').match(/_sortFin\('([^']+)'\)/) || [])[1];
      return col ? `<option value="${escAttr(col)}"${col === F.sortBy ? ' selected' : ''}>${escapeHtml(_finThLabel(s.closest('th')))}</option>` : '';
    });
    sel.innerHTML = opts.join('');
  }
  const dir = document.getElementById('fin-sort-dir');
  if (dir) dir.value = F.sortDir === 'asc' ? 'asc' : 'desc';
  const now = document.getElementById('fin-sort-now');
  if (now) {
    const lb = sel?.selectedOptions?.[0]?.value === F.sortBy ? sel.selectedOptions[0].textContent : '';
    now.innerHTML = lb ? `${escapeHtml(lb)}${F.sortDir === 'asc' ? ' 작은 순' : '순'}${_ICO.chev}` : '정렬';
  }
  _finApplyView();
}

/** 아래로 스크롤하면 다음 묶음을 이어 붙인다 (행 높이가 제각각이라 가상 스크롤 대신 점진 렌더) */
function _bindFinLazyRows() {
  const wrap = document.getElementById('fin-table');
  if (!wrap) return;
  wrap.onscroll = () => {
    if (wrap.scrollTop + wrap.clientHeight < wrap.scrollHeight - 400) return;
    _finMoreRows();
  };
}
function _finMoreRows() {
  const wrap = document.getElementById('fin-table');
  if (!wrap || !FIN.cfg || FIN.rendered >= (_finData?.length || 0)) return;
  const tbody = wrap.querySelector('tbody');
  if (!tbody) return;
  const next = _finData.slice(FIN.rendered, FIN.rendered + FIN_CHUNK);
  tbody.insertAdjacentHTML('beforeend', next.map(FIN.cfg.rowTemplate).join(''));
  FIN.rendered += next.length;
}
// 카드 보기(휴대폰)는 표 상자가 아니라 화면이 스크롤 → 바닥 가까이 오면 다음 묶음
window.addEventListener('scroll', () => {
  const wrap = document.getElementById('fin-table');
  if (wrap?.classList.contains('fin-cards') && wrap.getBoundingClientRect().bottom < innerHeight + 600) _finMoreRows();
}, { passive: true });

function _setFinTableHeight() {
  const el = document.getElementById('fin-table');
  if (!el) return;
  const top = el.getBoundingClientRect().top;
  el.style.maxHeight = el.classList.contains('fin-cards') ? '' : Math.max(200, window.innerHeight - top - 8) + 'px';
  // fin-table-inner 너비를 fin-table 내부 너비(스크롤바 제외)로 명시 고정
  // → overflow:visible인 inner가 테이블 너비를 body로 흘리는 경로를 차단
  const inner = document.getElementById('fin-table-inner');
  if (inner) inner.style.width = el.clientWidth + 'px';
}

/** 뒤로 가기로 돌아올 때 되살릴 것(nav.js navFrame) — 떠날 때의 검색어·필터·정렬·탭, 켜 둔 필터 칩, 이어 그린 줄 수 */
function finKeep() {
  const f = structuredClone(F), off = FIN.colsOff?.market, rows = FIN.rendered;
  const chips = Object.keys(FIN_CHIP_FILTER).filter(k => off && !off.has(k));
  return { before() {
    Object.assign(F, f);
    _finResetFilterChips();
    chips.forEach(k => FIN.colsOff?.market?.delete(k));
    FIN.keepF = true;
    FIN.keepRows = rows;
  } };
}

function initFinancials() {
  // 페이지 진입 시 검색어·필터 초기화 — 단, 뒤로 가기·종목 리포트 '← 기업 분석'으로 돌아올 땐
  // 보던 검색어·필터·정렬 그대로(FIN.keepF, 위 finKeep이 켬)
  if (FIN.keepF) {
    FIN.keepF = false;
  } else {
    F.q        = '';
    F.mode     = 'market';
    F.scope    = 'all';        // 진입 시 전체 상장사 (모니터링 313종목은 드롭다운으로 전환)
    F.catSel   = {};
    F.textF    = {};
    _finResetFilterChips();   // 조건을 비웠으니 필터 칩도 끈다(칩만 켜진 채 남지 않게)
    // 다른 화면(시황 '주도 업종')에서 업종을 눌러 들어오면 그 업종으로 걸러 연다
    if (FIN.pendingCat) {
      Object.entries(FIN.pendingCat).forEach(([c, vs]) => vs.forEach(v => _finCatSel(c).add(v)));
      FIN.pendingCat = null;
    }
    F.subIndustry = '전체';
    F.wicsSector  = '전체';
    F.numFilters  = [];
    F.sortBy   = 'market_cap';
    F.sortDir  = 'desc';
  }

  // 템플릿(pFinancials)은 이 함수보다 **먼저** 실행돼 직전 F 값으로 select를 그린다.
  // 여기서 기본값으로 되돌린 뒤 DOM을 맞춰주지 않으면 표는 전체인데 드롭다운은
  // '모니터링 종목'으로 보이는 불일치가 생긴다(업종·테마 select는 _syncFinSectorOptions가 담당).
  const _scopeEl = document.getElementById('fin-scope');
  if (_scopeEl) _scopeEl.value = F.scope;
  const _qEl = document.getElementById('fin-q');
  if (_qEl) _qEl.value = F.q;

  // #content overflow-x:hidden → body 가로스크롤 차단
  // (탭 레전드 등 #fin-table 외부 요소도 원인일 수 있어 최상위에서 차단)
  // 페이지 이탈 시 MutationObserver가 자동으로 리셋
  const _contentEl = document.getElementById('content');
  if (_contentEl) {
    _contentEl.style.overflowX = 'hidden';
    const _obs = new MutationObserver(() => {
      _contentEl.style.overflowX = '';
      _obs.disconnect();
    });
    _obs.observe(_contentEl, { childList: true });
  }

  // 필터 스크리닝 화면의 '재무제표' 탭으로 들어오면 재무제표 탭으로(12-22, screener.js 휴대폰 탭 줄 — 위 초기화가 시장 현황으로 되돌리므로)
  if (FIN.pendingMode) { F.mode = FIN.pendingMode; FIN.pendingMode = null; }
  loadFinancials();

  // #fin-table 높이를 viewport 잔여 공간에 맞게 설정
  requestAnimationFrame(_setFinTableHeight);
  window.removeEventListener('resize', FIN.resizeHandler);
  FIN.resizeHandler = _setFinTableHeight;
  window.addEventListener('resize', _setFinTableHeight);
}

async function loadFinancials() {
  const el = document.getElementById('fin-table-inner') || document.getElementById('fin-table');
  if (!el) return;

  // 산업 필터용 매핑 — 표의 산업 컬럼과 같은 전 종목 맵을 쓴다.
  // (구: getIndustryMap()=모니터링 전용 → '전체' 범위에서 컬럼엔 보이는데 필터엔 안 걸리는 불일치)
  if (!FIN.indMap) {
    const meta = await _getCompanyMetaMap();
    FIN.indMap = {};
    Object.entries(meta).forEach(([code, m]) => { if (m.ind) FIN.indMap[code] = m.ind; });
  }

  // 탭 active 상태 업데이트
  document.querySelectorAll('.fin-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.mode === F.mode);
  });

  el.innerHTML = loadingHTML();

  try {
    if (F.mode === 'financial') {
      await loadFinancialData(el);
    } else {
      await loadMarketData(el);
    }
  } catch(e) {
    el.innerHTML = `${errorHTML(e.message)}`;
  }
}

async function loadMarketData(el) {
  const _pct  = v => v != null ? v.toFixed(1) + '%' : '—';
  const _num  = v => v != null ? v.toLocaleString() : '—';
  const _yn   = v => v == null ? '—' : v ? '예' : '—';
  const _warn = c => {
    if (!c || c === '00') return '—';
    const m = {'01':'주의','02':'경고','03':'위험예고'};
    return `<span style="color:var(--yellow)">${m[c]||c}</span>`;
  };
  const _sign = s => s === '2' ? '▲' : s === '5' ? '▼' : s === '3' ? '─' : '';

  await _loadTabData(el, {
    defaultSort: 'market_cap',
    fetchRows: async () => {
      // 시세 조회에 필요한 건 기준일뿐이다. 메타(업종·테마)까지 기다렸다 시작하면
      // 그 시간이 그대로 뒤로 밀린다(실측: companies 227ms가 앞에 직렬로 붙었다).
      // 기준일만 받고 곧바로 시세를 띄운 뒤, 메타는 그 옆에서 같이 받는다.
      const metaP = _getCompanyMetaMap();
      const monP  = _getMonitoredCodes();
      // 수급빈집 판정은 따로 받는다 — 판정은 저녁 18:50에야 적혀서 장중엔 최신일 행에 없다.
      // '판정이 있는 가장 최근 날'을 읽어 붙인다. 기준일과 무관해 가장 먼저 띄운다
      const fvP   = getFlowVerdicts();
      // 전체 범위는 전 종목이 들어온 날(장중 오늘 날짜엔 모니터링 종목뿐), 모니터링 범위는 장중 시세가 있는 가장 최근 날
      const maxDate = F.scope === 'monitored' ? await getLatestMarketDate() : await getLatestFullMarketDate();
      // 표가 실제 사용하는 컬럼만 명시 (구 select('*') — 당일 전 종목 × 전 컬럼 다운로드)
      const COLS = 'stock_code,corp_name,market,market_cap,price,price_change,price_change_rate,'
        + 'volume_change_rate,high_price,low_price,volume,trading_value,listing_shares,vol_turnover,'
        + 'week_return,month_return,quarter_return,'
        + 'per,pbr,eps,bps,fiscal_month,foreign_hold_rate,foreign_hold_qty,foreign_net_buy,program_net_buy,'
        + 'loan_balance_rate,short_sell_qty,w52_high,w52_low,w52_high_date,w52_low_date,'
        + 'market_warn_code,manage_issue_code,is_short_over,is_liquidation,'
        + 'hgpr_cls,base_date';
      // 2,500여 행이라 1,000행씩 3페이지 — 순차로 받으면 왕복이 그대로 쌓인다.
      // 개수를 먼저 세고 페이지를 동시에 받는다(정렬이 고정돼 있어 경계가 안 어긋난다).
      const allP = maxDate ? fetchPagesParallel(
        (s2, e2) => sb.from('market_data').select(COLS).eq('base_date', maxDate)
          .order('stock_code').range(s2, e2),
        sb.from('market_data').select('stock_code', { count: 'exact', head: true })
          .eq('base_date', maxDate)
      ) : Promise.resolve([]);
      const [all, meta, monitoredCodes, fv] = await Promise.all([allP, metaP, monP, fvP]);
      FIN.flowInfo = fv ? { date: fv.date, concepts: fv.concepts, sectors: fv.sectors || [] } : null;
      // companies(active)에 없는 종목은 제외 — 스팩·상장폐지분이 market_data에는
      // 과거 수집분으로 남아 있어 비활성화만으로는 표에서 사라지지 않는다.
      // meta가 비면(로드 실패) 거르지 않는다 — 표가 통째로 비는 것보다 낫다.
      const listed = Object.keys(meta).length ? new Set(Object.keys(meta)) : null;
      let data = monitoredCodes ? all.filter(r => monitoredCodes.has(r.stock_code)) : all;
      if (listed) data = data.filter(r => listed.has(r.stock_code));
      const latest = {};
      data.forEach(r => { if (!latest[r.stock_code]) latest[r.stock_code] = r; });
      const out = Object.values(latest);
      // 표시용 메타 + 정렬 키. 52주 대비율은 행에서 즉석 계산하던 값이라 정렬할 수 없었다
      // → 미리 필드로 만들어 표시·정렬이 같은 값을 쓰게 한다.
      out.forEach(r => {
        const m = meta[r.stock_code];
        r._meta = m;
        r._ind  = m?.ind  || '';   // 테마 정렬용
        r._wics = m?.wics || '';   // 업종(소분류) 정렬용
        // WICS 3단계 — 섹터 > 중분류 > 업종. 이름은 DB에서 그대로 온다
        r._wsec = m?.wsec || '';
        r._wmid = m?.wmid || '';
        r._riskRank = _riskRank(r);   // 경고 컬럼 정렬용
        r._w52HighPct = (r.price != null && r.w52_high) ? (r.price - r.w52_high) / r.w52_high * 100 : null;
        r._w52LowPct  = (r.price != null && r.w52_low)  ? (r.price - r.w52_low)  / r.w52_low  * 100 : null;
        const v = fv?.byCode?.[r.stock_code];
        r.flow_quad        = v?.flow_quad ?? null;
        r.flow_pctl        = v?.flow_pctl ?? null;
        r.flow_supplied    = v?.flow_supplied ?? null;
        r.flow_supply_rank = v?.flow_supply_rank ?? null;
        r.flow_gauge       = v?.flow_gauge ?? null;
        r._gauge     = flowGauge(r.flow_gauge);   // 수급 칸 — 0~5칸·방향·단계(원본 엑셀의 여러 칸)
        r._fpos      = flowPos(r.flow_gauge);     // 수급 위치 P0~100 (원본 1400종목 퍼센타일)
        // 정렬값 = 수급 위치(낮을수록 빈 쪽). 위치가 없는 옛 판정 행은 칸 수를 같은 눈금(0~100)으로
        r._flowStage = r._fpos ? r._fpos.p : r._gauge ? r._gauge.fill * 20 : null;
        r.lead_flags = v?.lead_flags ?? null;
        r._te     = taerinEval(r.flow_gauge, r.lead_flags, r.flow_pctl);   // 태린이아빠 후보 판정
        r._taerin = r._te ? (r._te.a ? 2 : 0) + (r._te.b ? 1 : 0) : null;   // 정렬값
        r._rs     = r.lead_flags?.rs ?? null;
        r._lead  = _finLead(r)?.prio ?? null;    // 주도업종 열 정렬용 (필터는 라벨로 — FIN_FILTER_GET)
      });
      return out;
    },
    headers: () => [
      _th('corp_name','종목명'), _th('_lead','주도업종'), _th('_flowStage','수급단계'), _th('stock_code','코드'),
      _th('market','시장'),
      _th('_wsec','섹터'), _th('_wmid','중분류'),
      _th('_wics','업종',{extra:_expandBtn('wics', 2)}),
      _th('_ind','테마'),
      _th('market_cap','시가총액'),
      // 상세 컬럼은 대표(현재가) 바로 뒤에 붙인다 — 펼쳤을 때 멀리 떨어져 나오면
      // 어느 대표에 딸린 값인지 알 수 없다
      _th('price','현재가',{extra:_expandBtn('price', 8)}),
      _th('price_change','전일대비'),
      _th('high_price','고가'), _th('low_price','저가'),
      _th('w52_high','52주고가'), _th('w52_low','52주저가'),
      _th('volume','거래량'), _th('volume_change_rate','거래량증감률'),
      _th('hgpr_cls','신고가구분'),
      _th('price_change_rate','등락률',{extra:_expandBtn('ret', 3)}),
      _th('week_return','1주'), _th('month_return','1달'),
      _th('quarter_return','3달'),
      _th('trading_value','거래대금'),
      _th('per','PER'), _th('pbr','PBR'),
      _th('eps','EPS'), _th('bps','BPS'),
      _th('_taerin','태린후보'), _th('_rs','RS'),
      _th('foreign_hold_rate','외국인보유율',{extra:_expandBtn('frgn', 1)}),
      _th('foreign_hold_qty','외국인보유수'),
      _th('foreign_net_buy','외국인순매수'), _th('program_net_buy','프로그램순매수'),
      _th('loan_balance_rate','융자잔고율'), _th('short_sell_qty','공매도수량'),
      _th('w52_high_date','52주고가일'), _th('w52_low_date','52주저가일'),
      _th('_w52HighPct','52주고가대비%'), _th('_w52LowPct','52주저가대비%'),

      _th('_riskRank','경고'),
      // 참고 — 훑을 때 보는 값이 아니라 맨 뒤. 기준일은 전 행이 같은 날짜라 정보량 0,
      // 결산월도 대부분 12월, 거래량회전율은 거래량/상장주수 파생이다.
      _th('listing_shares','상장주수'), _th('vol_turnover','거래량회전율'),
      _th('fiscal_month','결산월'), _th('base_date','기준일'),
    ],
    rowTemplate: r => {
      const chg  = r.price_change_rate;
      const chgV = r.price_change;
      const chgC = chgColor(chg);
      const p    = v => v != null ? v.toFixed(1) + '%' : '—';
      const n    = v => v != null ? v.toLocaleString() : '—';
      const yn   = v => v ? '예' : '—';
      const warn = c => {
        if (!c || c === '00') return '—';
        return `<span style="color:var(--warn)">${{'01':'주의','02':'경고','03':'위험예고'}[c]||c}</span>`;
      };
      const buyClr = v => v > 0 ? 'var(--up)' : v < 0 ? 'var(--down)' : 'var(--text3)';   // 앱 규칙: + 빨강 / − 파랑(12-20, 예전 + 초록 / − 빨강)
      const buyFmt = v => v != null ? (v>0?'+':'')+v.toLocaleString() : '—';
      // 52주 프로그레스바
      const w52pct = (r.w52_high && r.w52_low && r.price && r.w52_high > r.w52_low)
        ? Math.round((r.price - r.w52_low) / (r.w52_high - r.w52_low) * 100) : null;
      const w52bar = w52pct != null
        ? `<div style="display:flex;align-items:center;gap:5px;font-size:calc(11px*var(--m-label))">
            ${posRuler(w52pct, { cls: 'pr-s', style: 'width:44px' })}<span style="color:var(--text2)">${w52pct}%</span></div>` : '';
      return `<tr>
        <td class="stock-row" style="font-weight:600;color:var(--text);white-space:nowrap"
          data-stock-open="${r.stock_code}" data-stock-name="${escAttr(r.corp_name||'')}" data-stock-tab="market">${escapeHtml(r.corp_name||'')}</td>
        ${_finLeadCell(r)}
        ${_finStageCell(r)}
        <td style="font-size:calc(11px*var(--m-label));color:var(--text2);font-variant-numeric:tabular-nums">${r.stock_code}</td>
        <td class="t-meta">${r.market||'—'}</td>
        ${_wicsLevelCell(r._wsec, '_wsec')}
        ${_wicsLevelCell(r._wmid, '_wmid')}
        ${_wicsCell(r._meta)}
        ${_themeCell(r._meta, r.stock_code)}
        <td><span class="fin-l">${fmtCap(r.market_cap)}</span><span class="fin-s">${fmtCapS(r.market_cap)}</span></td>
        <td style="font-weight:400">${r.price != null ? r.price.toLocaleString() + '<span class="fin-l">원</span>' : '—'}</td>
        <td style="color:${chgC}">${chgV != null ? (chgV>0?'+':'')+chgV.toLocaleString()+'원' : '—'}</td>
        <td style="color:var(--red)">${fmtPrice(r.high_price)}</td>
        <td style="color:var(--blue)">${fmtPrice(r.low_price)}</td>
        <td>
          <div style="color:var(--red);font-size:calc(12px*var(--m-sub))">${n(r.w52_high)}</div>
          ${w52bar}
        </td>
        <td style="color:var(--blue);font-size:calc(12px*var(--m-sub))">${n(r.w52_low)}</td>
        <td>${n(r.volume)}</td>
        <td class="t-meta">${p(r.volume_change_rate)}</td>
        <td style="font-size:calc(11px*var(--m-label));color:var(--text1)">${r.hgpr_cls||'—'}</td>
        <td style="color:${chgC};font-weight:400">${chgStr(chg)}</td>
        <td style="color:${chgColor(r.week_return)};font-size:calc(11px*var(--m-label))">${chgStr(r.week_return)}</td>
        <td style="color:${chgColor(r.month_return)};font-size:calc(11px*var(--m-label))">${chgStr(r.month_return)}</td>
        <td style="color:${chgColor(r.quarter_return)};font-size:calc(11px*var(--m-label))">${chgStr(r.quarter_return)}</td>
        <td>${r.trading_value ? fmtCap(r.trading_value) : '—'}</td>
        <td>${r.per != null && r.per !== 0 ? r.per.toFixed(1) : '—'}</td>
        <td>${r.pbr != null && r.pbr !== 0 ? r.pbr.toFixed(2) : '—'}</td>
        <td>${n(r.eps)}</td><td>${n(r.bps)}</td>
        ${_finTaerinCell(r)}
        <td title="${escAttr(rsTip(r.lead_flags))}" style="font-size:calc(11px*var(--m-label));${(r._rs || 0) >= 70 ? 'font-weight:700;color:var(--text1)' : 'color:var(--text3)'}">${rsNum(r._rs) ?? '—'}</td>
        <td>${r.foreign_hold_rate != null ? r.foreign_hold_rate.toFixed(1)+'%' : '—'}</td>
        <td style="font-size:calc(11px*var(--m-label))">${n(r.foreign_hold_qty)}</td>
        <td style="color:${buyClr(r.foreign_net_buy||0)}">${buyFmt(r.foreign_net_buy)}</td>
        <td style="color:${buyClr(r.program_net_buy||0)}">${buyFmt(r.program_net_buy)}</td>
        <td>${r.loan_balance_rate != null ? r.loan_balance_rate.toFixed(2)+'%' : '—'}</td>
        <td style="font-size:calc(11px*var(--m-label))">${n(r.short_sell_qty)}</td>
        <td class="t-meta">${r.w52_high_date||'—'}</td>
        <td class="t-meta">${r.w52_low_date||'—'}</td>
        <td style="font-size:calc(11px*var(--m-label))">${p(r._w52HighPct)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${p(r._w52LowPct)}</td>
        ${_riskCell(r)}
        <td style="font-size:calc(11px*var(--m-label))">${n(r.listing_shares)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${r.vol_turnover != null ? r.vol_turnover.toFixed(2)+'%' : '—'}</td>
        <td class="t-meta">${r.fiscal_month||'—'}월</td>
        <td class="t-meta">${r.base_date||'—'}</td>
      </tr>`;
    },
  });
}

// ══════════════════════════════════════════
//  CSV 내보내기 — 화면에 보이는 그대로(필터·정렬이 적용된 _finData)
//  값은 서식 없는 원본을 내보낸다 — 엑셀에서 바로 계산되도록('1.2조' 같은 표시 문자열 금지).
//  ⚠ 컬럼 구성은 각 탭의 headers 배열과 같이 유지할 것.
// ══════════════════════════════════════════

/** 시장 경고 코드 → 라벨 (표와 동일 기준) */
const _FIN_WARN_LABEL = { '01': '주의', '02': '경고', '03': '위험예고' };

/**
 * 위험 플래그를 한 칸에 모은다 — 구 4개 컬럼(시장경고·관리종목·단기과열·정리매매).
 * 2,589행 중 실제로 켜지는 건 214건뿐인데 여러 칸을 차지하며 대부분 'N'·'—'만 찍고 있었다.
 * 한 칸에 모으면 자리도 줄고, 네 칸을 훑는 대신 한 칸만 보면 된다.
 * 희귀하다고 지우면 안 된다 — 단기과열은 지정되면 켜지는 실제 신호다.
 * (투자유의 is_caution은 2026-09 제거 — KIS invt_caful_yn이 투자주의로 지정된 종목에도
 *  'N'만 돌려주고, 같은 정보를 market_warn_code='01'이 담는다.)
 * @returns {string} td HTML
 */
const _RISK_COLOR = { '정리매매': 'var(--danger, #f5365c)', '관리': 'var(--red)', '과열': 'var(--yellow)' };

/** 한 종목에 켜진 경고 이름들 — 셀 표시와 열 필터가 같은 값을 보게 분리했다 */
function _riskTags(r) {
  const t = [];
  if (r.is_liquidation) t.push('정리매매');
  if (r.manage_issue_code === 'Y') t.push('관리');
  const w = r.market_warn_code;
  if (w && w !== '00') t.push(_FIN_WARN_LABEL[w] || w);
  if (r.is_short_over) t.push('과열');
  return t;
}

/** 경고 배지 묶음(없으면 '') — 표 '경고' 칸·종목 리포트 머리·잠깐 보기 창 공용(12-22) */
function finRiskBadges(r) {
  return _riskTags(r || {}).map(t => {
    const c = _RISK_COLOR[t] || 'var(--warn)';
    const tip = _RISK_COLOR[t] ? t : '시장경고 ' + t;   // 주의·경고·위험예고는 시장경고 단계
    return `<span title="${escAttr(tip)}" style="font-size:calc(11px*var(--m-label));padding:1px 4px;border-radius:var(--radius-tag);`
      + `background:${tint(c, 13)};color:${c};font-weight:600;white-space:nowrap">${escapeHtml(t)}</span>`;
  }).join(' ');
}

function _riskCell(r) {
  const tags = finRiskBadges(r);
  return tags
    ? `<td style="white-space:nowrap">${tags}</td>`
    : '<td style="color:var(--text3)">—</td>';
}

/** 경고 정렬용 점수 — 심각한 것이 위로 (내림차순 기준) */
/** 주도업종 셀 — 종목의 WICS 중분류 태그(주도·모멘텀·매수). 툴팁에 순위와 이 종목의 빈집 여부 */
function _finLeadCell(r) {
  const t = _finLead(r);
  if (!t) return `<td style="color:var(--text3)">—</td>`;
  const s = t.sec, q = _finFlowQ(r);
  const tip = `중분류 ${s.name} — ${s.leading ? '주도 업종' : '주도 업종 아님'} `
    + `(모멘텀 ${s.mom_rank ?? '—'}위 · 매수 ${s.buy_rank ?? '—'}위 / ${s.n_sectors}${s.rs != null ? ` · 상대강도 ${rsNum(s.rs)}` : ''})`
    + (t.key === 'weak' ? ` · 상대강도가 ${_FIN_LEAD_RS} 미만이라 빠짐` : '')
    + (q ? ` · 이 종목 ${q.label}(수급 위치 P${r._fpos ? Math.round(r._fpos.p) : '—'})` : '')
    + (FIN.flowInfo?.date ? ` · 판정일 ${FIN.flowInfo.date}` : '');
  if (t.key === 'none') return `<td style="color:var(--text3)" title="${escAttr(tip)}">—</td>`;
  return `<td style="white-space:nowrap;font-size:calc(11px*var(--m-label));color:var(--text2)" title="${escAttr(tip)}">`
    + (t.key === 'lead' ? `<span class="tag-q on">${t.label}</span>` : t.label) + `</td>`;
}

/** 수급단계 셀 — 수급 위치 막대·P(원본 1400종목 퍼센타일)·단계 이름. 툴팁은 위치 + 칸 표 */
function _finStageCell(r) {
  const gg = r._gauge;
  if (!gg) return `<td style="color:var(--text3)">—</td>`;
  return `<td style="font-size:calc(11px*var(--m-label));white-space:nowrap" title="${escAttr(flowGaugeTip(r.flow_gauge, gg))}">`
    + flowBadge(r.flow_gauge, gg) + `</td>`;
}

/** 태린이아빠 후보 셀 — A·B 배지와 충족 조건. 후보가 아니면 이유를 툴팁으로 */
function _finTaerinCell(r) {
  const t = r._te, f = r.lead_flags;
  if (!t) return `<td style="color:var(--text3)">—</td>`;
  const flags = ('bl' in f ? ['tvu', 'bl', 'cons', 'nh', 'cl'] : ['tvu', 'tv', 'nb', 'cons', 'nh', 'cl'])
    .filter(k => f[k] && !(k === 'tv' && f.tvu)).map(k => TAERIN_TAGS[k]);   // 거래대금↑이면 거래대금은 생략
  const why = [
    t.small ? '시가총액 상위 1,400종목 밖이라 후보에서 뺌' : '',
    t.lead ? '주도 업종' : '주도 업종 아님',
    `${t.empty ? '수급 빈' : '수급 차있음'}(수급 위치 P${r._fpos ? Math.round(r._fpos.p) : '—'} — P25 미만이 빈집)`,
    `RS ${rsNum(t.rs) ?? '—'}`,
    flags.length ? flags.join('·') : '거래대금·매수 상위·컨센·신고가·군집 해당 없음',
  ].filter(Boolean).join(' · ');
  const tip = (t.a ? 'A = 주도 업종 ∧ 수급 빈 ∧ (오른 종목 중 거래대금 상위 100 ∨ 컨센 상향 ∨ 52주 신고가 ∨ 신고가 군집 소분류). ' : '')
            + (t.b ? 'B = RS 70↑ ∧ 기관·외국인 매수 상위 150 ∧ 수급 빈. ' : '')
            + why;
  const badge = txt => `<span class="tag-q on" style="margin-right:4px">${txt}</span>`;
  return `<td style="font-size:calc(11px*var(--m-label));white-space:nowrap" title="${escAttr(tip)}">`
    + (t.label ? badge(t.label) + `<span style="color:var(--text2)">${escapeHtml(flags.join('·'))}</span>`
               : `<span style="color:var(--text3)">—</span>`)
    + `</td>`;
}

/** 주도 업종 보드 — 태린이아빠 ① 단계(WICS 중분류 28개). 칩·행을 누르면 그 업종으로 거른다 */
function _finRenderLeadBoard() {
  const box = document.getElementById('fin-lead-board');
  if (!box) return;
  const secs = F.mode === 'market' ? (FIN.flowInfo?.sectors || []) : [];
  if (!secs.length) { box.innerHTML = ''; box.style.display = 'none'; return; }
  box.style.display = '';
  const sel = _finCatSel('_wmid');
  const leads = secs.filter(x => x.leading);
  const chip = x => `<button class="chip chip-sm${sel.has(x.name) ? ' active' : ''}" `
    + `onclick="toggleFinLeadSector('${escJsStr(x.name)}')" `
    + `title="${escAttr(`모멘텀 ${x.mom_rank}위(6개월 ${x.ret_6m}% ÷ 하방σ ${x.down_dev}%) · 매수 ${x.buy_rank}위${x.rs != null ? ` · 상대강도 ${rsNum(x.rs)}` : ''} · 누르면 이 업종만`)}">`
    + `${escapeHtml(x.name)}</button>`;
  const ma = v => v ? '<span style="color:var(--text1)">●</span>' : '<span style="color:var(--text3)">○</span>';
  const td = 'padding:3px 8px;border-bottom:1px solid var(--border);white-space:nowrap';
  const rsOn = secs.some(x => x.rs != null);   // sql/leading_sectors_rs.sql 전이면 열을 뺀다
  const head = ['모멘텀', '매수', ...(rsOn ? ['상대강도'] : []), '업종(중분류)', '6개월', '하방σ', '점수', '11·20·50일선', '순매수일', '신고가 5일', '종목', '주도']
    .map(h => `<th style="${td};color:var(--text2);font-weight:600;text-align:left">${h}</th>`).join('');
  const rows = secs.map(x => `<tr onclick="toggleFinLeadSector('${escJsStr(x.name)}')" style="cursor:pointer;${x.leading ? 'background:rgba(245,158,11,.08)' : ''}">
      <td style="${td}">${x.mom_rank ?? '—'}</td>
      <td style="${td}">${x.buy_rank ?? '—'}</td>${rsOn ? `
      <td style="${td};font-weight:${x.rs >= _FIN_LEAD_RS ? 700 : 400}">${x.rs != null ? rsNum(x.rs).toFixed(1) : '—'}</td>` : ''}
      <td style="${td};color:var(--text1);font-weight:${x.leading ? 700 : 400}">${escapeHtml(x.name)}</td>
      <td style="${td};color:${chgColor(x.ret_6m)}">${x.ret_6m != null ? (x.ret_6m > 0 ? '+' : '') + Number(x.ret_6m).toFixed(1) + '%' : '—'}</td>
      <td style="${td}">${x.down_dev != null ? Number(x.down_dev).toFixed(2) + '%' : '—'}</td>
      <td style="${td}">${x.score != null ? Number(x.score).toFixed(1) : '—'}</td>
      <td style="${td}">${ma(x.above_ma11)} ${ma(x.above_ma20)} ${ma(x.above_ma50)}</td>
      <td style="${td}">${x.flow_pos_days ?? '—'}/${x.flow_days ?? '—'}</td>
      <td style="${td}">${x.newhigh_5d ?? 0}</td>
      <td style="${td};color:var(--text2)">${x.n_stocks ?? '—'}</td>
      <td style="${td};color:var(--lead);font-weight:700">${x.leading ? '★' : ''}</td></tr>`).join('');
  box.innerHTML = `<div class="fin-lead-row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      <span class="fin-lead-t" style="font-size:calc(12px*var(--m-sub));font-weight:700;color:var(--text1)">주도 업종</span>
      <span class="fin-lead-meta" style="font-size:calc(11px*var(--m-label));color:var(--text3)" title="6개월 수익률 ÷ 하방 표준편차 상위 10 ∩ 사모·투신·연금·외국인 매수 상위 10 ∩ 상대강도 ${_FIN_LEAD_RS} 이상 (WICS 중분류 ${secs[0].n_sectors}개, FnGuide 지수)">태린이아빠 ① · ${escapeHtml(FIN.flowInfo.date)}</span>
      ${leads.length ? leads.map(chip).join('') : '<span class="t-faint">해당 없음</span>'}
      <button class="chip chip-sm fin-lead-all" onclick="toggleFinLeadBoard()" aria-expanded="${!!FIN.leadOpen}"><span class="fin-l">${FIN.leadOpen ? '보드 접기 ▴' : `${secs.length}개 업종 보드 ▾`}</span><span class="fin-s">${FIN.leadOpen ? '접기' : `${secs.length}개`}</span></button>
    </div>`
    + (FIN.leadOpen ? `<div style="overflow:auto;margin-top:6px;border:1px solid var(--border);border-radius:var(--radius)">
        <table style="border-collapse:collapse;width:100%;font-size:calc(12px*var(--m-sub))"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
        <div style="padding:6px 8px;font-size:calc(11px*var(--m-label));color:var(--text3)">
          주도 = 모멘텀(6개월 수익률 ÷ 하방 표준편차) 상위 10 ∩ 사모·투신·연금·외국인 매수 상위 10 ∩ 상대강도(코스피와 견준 업종 지수, 126거래일) ${_FIN_LEAD_RS} 이상. 11·20·50일선(10주선) 위 여부·기관+외국인 순매수(+) 일수·신고가 군집은 참고.
        </div></div>` : '');
}

function toggleFinLeadSector(name) {
  const sel = _finCatSel('_wmid');
  sel.has(name) ? sel.delete(name) : sel.add(name);
  _renderFinView();
}

function toggleFinLeadBoard() {
  FIN.leadOpen = !FIN.leadOpen;
  _finRenderLeadBoard();
}

function _riskRank(r) {
  return (r.is_liquidation ? 8 : 0)
       + (r.manage_issue_code === 'Y' ? 4 : 0)
       + ((r.market_warn_code && r.market_warn_code !== '00') ? 2 : 0)
       + (r.is_short_over ? 1 : 0);
}

/** 시장 현황 탭 CSV 스펙 — [헤더, 값함수] */
function _finMarketCsvSpec() {
  const pctOf = (a, b) => (a != null && b) ? +((a - b) / b * 100).toFixed(2) : '';
  return [
    ['종목명',       r => r.corp_name],
    ['코드',         r => r.stock_code],
    ['시장',         r => r.market],
    // 표에선 한 칸에 묶어 보여주지만 CSV는 열을 나눈다 (피벗·필터 편의)
    ['섹터',         r => r._wsec],
    ['중분류',       r => r._wmid],
    ['업종',         r => r._meta?.wics],
    ['WICS코드',     r => r._meta?.wcode],
    ['테마',         r => r._meta?.ind],
    ['세부테마',      r => r._meta?.sub],
    ['시가총액',      r => r.market_cap],
    ['현재가',       r => r.price],
    ['전일대비',      r => r.price_change],
    ['고가',         r => r.high_price],
    ['저가',         r => r.low_price],
    ['거래량',       r => r.volume],
    ['거래량증감률(%)', r => r.volume_change_rate],
    ['등락률(%)',    r => r.price_change_rate],
    ['1주수익률(%)',  r => r.week_return],
    ['1달수익률(%)',  r => r.month_return],
    ['3달수익률(%)',  r => r.quarter_return],
    ['거래대금',      r => r.trading_value],
    ['PER',          r => r.per],
    ['PBR',          r => r.pbr],
    ['EPS',          r => r.eps],
    ['BPS',          r => r.bps],
    ['외국인보유율(%)', r => r.foreign_hold_rate],
    ['외국인보유수',   r => r.foreign_hold_qty],
    ['외국인순매수',   r => r.foreign_net_buy],
    ['프로그램순매수', r => r.program_net_buy],
    ['융자잔고율(%)',  r => r.loan_balance_rate],
    ['공매도수량',    r => r.short_sell_qty],
    ['주도업종',      r => _finLead(r)?.label || ''],
    ['빈집',         r => _finFlowQ(r)?.label || ''],
    ['빈집백분위',    r => r.flow_pctl],
    ['업종공급순위',  r => r.flow_supply_rank],
    ['수급단계',      r => r._gauge?.label || ''],
    ['수급위치(P)',   r => r._fpos?.p ?? ''],
    ['수급위치5일변화(%p)', r => r._fpos?.d5 ?? ''],
    ['수급칸',        r => r._gauge?.fill ?? ''],
    ['태린후보',      r => r._te?.label || ''],
    ['RS',           r => r._rs ?? ''],
    ['주도업종',      r => r.lead_flags ? (r.lead_flags.lead ? 'Y' : 'N') : ''],
    ['52주고가',     r => r.w52_high],
    ['52주저가',     r => r.w52_low],
    ['52주고가일',    r => r.w52_high_date],
    ['52주저가일',    r => r.w52_low_date],
    ['52주고가대비(%)', r => pctOf(r.price, r.w52_high)],
    ['52주저가대비(%)', r => pctOf(r.price, r.w52_low)],
    // CSV는 배지를 쓸 수 없어 플래그를 개별 열로 유지한다(표는 '경고' 한 칸으로 합침).
    // 단, 'N'/'00' 같은 정상값은 빈칸으로 — 엑셀에서 필터 걸 때 걸리적거린다
    ['시장경고',      r => (!r.market_warn_code || r.market_warn_code === '00')
                            ? '' : (_FIN_WARN_LABEL[r.market_warn_code] || r.market_warn_code)],
    ['관리종목',      r => r.manage_issue_code === 'Y' ? 'Y' : ''],
    ['단기과열',      r => r.is_short_over ? 'Y' : ''],
    ['정리매매',      r => r.is_liquidation ? 'Y' : ''],
    ['신고가구분',    r => r.hgpr_cls],
    // 참고 — 표와 같은 순서로 맨 뒤
    ['상장주수',      r => r.listing_shares],
    ['거래량회전율(%)', r => r.vol_turnover],
    ['결산월',       r => r.fiscal_month],
    ['기준일',       r => r.base_date],
  ];
}

/** 재무제표 탭 CSV 스펙 */
function _finFinancialCsvSpec() {
  const cols = [
    ['매출액','revenue'], ['매출총이익','gross_profit'], ['매출원가','cogs'],
    ['판관비','sga'], ['R&D','rd_expense'], ['영업이익','operating_profit'],
    ['기타영업수익','other_operating_income'], ['기타영업비용','other_operating_expense'],
    ['세전이익','pretax_income'], ['당기순이익','net_income'],
    ['자산총계','total_assets'], ['부채총계','total_liabilities'], ['자본총계','total_equity'],
    ['유동자산','current_assets'], ['유동부채','current_liabilities'], ['비유동자산','non_current_assets'],
    ['자본금','capital_stock'], ['이익잉여금','retained_earnings'],
    ['영업현금흐름','operating_cashflow'], ['투자현금흐름','investing_cashflow'],
    ['재무현금흐름','financing_cashflow'], ['CapEx(유형)','capex'], ['CapEx(무형)','capex_intangible'],
    ['CapEx합계','capex_total'], ['감가상각비','depreciation'], ['무형상각비','amortization'],
    ['D&A','da'], ['EBITDA','ebitda'],
    ['GPM(%)','gross_margin'], ['OPM(%)','operating_margin'], ['NPM(%)','net_margin'],
    ['매출원가율(%)','cogs_ratio'], ['판관비율(%)','sga_ratio'],
    ['부채비율(%)','debt_ratio'], ['유동비율(%)','current_ratio'],
    ['ROE(%)','roe'], ['ROA(%)','roa'], ['FCF','fcf'],
  ];
  return [
    ['종목명', r => r.corp_name],
    ['코드',   r => r.stock_code],
    ['업종',   r => FIN.metaMap?.[r.stock_code]?.wics],
    ['테마',   r => FIN.metaMap?.[r.stock_code]?.ind],
    ['연도',   r => r.bsns_year],
    ['분기',   r => r.quarter],
    ['구분',   r => r.fs_div === 'CFS' ? '연결' : '별도'],
    ...cols.map(([h, k]) => [h, r => r[k]]),
  ];
}

function exportFinancials() {
  if (!_finData?.length) { toast('내보낼 데이터가 없습니다.', 'error'); return; }
  const isMarket = F.mode !== 'financial';
  const spec  = isMarket ? _finMarketCsvSpec() : _finFinancialCsvSpec();
  const scope = F.scope === 'monitored' ? '모니터링' : '전체';
  const name  = ['기업분석', isMarket ? '시장현황' : '재무제표', scope,
                 _finCatSel('_ind').size ? [..._finCatSel('_ind')].join('+') : null,
                 todayStr()].filter(Boolean).join('_');
  downloadCsv(
    spec.map(c => c[0]),
    _finData.map(r => spec.map(c => c[1](r) ?? '')),
    name
  );
  toast(`CSV ${_finData.length}개 종목 내보냄`, 'success');
}

// 재무제표 탭이 받는 칸 — 표(headers·rowTemplate)·CSV(_finFinancialCsvSpec)에 쓰는 것 + 정규화용 is_cumulative
const FIN_TAB_COLS = 'stock_code,corp_name,bsns_year,quarter,fs_div,is_cumulative,'
  + 'revenue,gross_profit,cogs,sga,rd_expense,operating_profit,other_operating_income,other_operating_expense,'
  + 'pretax_income,net_income,total_assets,total_liabilities,total_equity,current_assets,current_liabilities,'
  + 'non_current_assets,capital_stock,retained_earnings,operating_cashflow,investing_cashflow,financing_cashflow,'
  + 'capex,capex_intangible,capex_total,depreciation,amortization,da,ebitda,'
  + 'gross_margin,operating_margin,net_margin,cogs_ratio,sga_ratio,debt_ratio,current_ratio,roe,roa,fcf';

async function loadFinancialData(el) {
  const pct  = v => v != null ? v.toFixed(1) + '%' : '—';
  const cap  = v => v != null ? fmtCap(v) : '—';
  const num  = v => v != null ? v.toLocaleString() : '—';
  const src  = (s) => `<span style="font-size:calc(11px*var(--m-label));padding:1px 4px;border-radius:var(--radius-tag);
    background:${s==='DART'?'rgba(45,206,137,.15)':s==='계산'?'rgba(251,99,64,.15)':'rgba(237,187,0,.15)'};
    color:${s==='DART'?'var(--green)':s==='계산'?'var(--yellow)':'var(--tg)'};font-weight:600">${s}</span>`;

  await _loadTabData(el, {
    defaultSort: 'revenue',
    fetchRows: async () => {
      const [monitoredCodes, meta] = await Promise.all([_getMonitoredCodes(), _getCompanyMetaMap()]);
      // 시장 현황 탭과 동일 기준 — companies(active)에 없는 종목은 제외
      const listed = Object.keys(meta).length ? new Set(Object.keys(meta)) : null;
      // 탭은 종목별 최신 분기 1건만 쓴다. 예전엔 select('*') 최근 4개년 34,388행을 35번 순차로 받아 13.9초(10-28 실측)
      // → 표·CSV에 쓰는 칸만, 최근 2개년을 병렬로 받고, 거기에 행이 없는 종목만 2년 더 거슬러 받는다.
      const yr = new Date().getFullYear();
      const page = (from, list) => {
        const scope = q => { q = q.gte('bsns_year', String(from)); return list ? q.in('stock_code', list) : q; };
        return fetchPagesParallel(
          (s, e) => scope(sb.from('financials').select(FIN_TAB_COLS))
            .order('stock_code').order('bsns_year', { ascending: false })
            .order('quarter', { ascending: false }).order('fs_div').range(s, e),   // 병렬 페이지 경계 결정성
          scope(sb.from('financials').select('stock_code', { count: 'exact', head: true })));
      };
      let all = await page(yr - 1, monitoredCodes ? [...monitoredCodes] : null);
      const have = new Set(all.map(r => r.stock_code));
      const want = monitoredCodes ? [...monitoredCodes] : listed ? [...listed] : [];
      const missing = want.filter(c => !have.has(c));
      const chunks = [];
      for (let i = 0; i < missing.length; i += 300) chunks.push(missing.slice(i, i + 300));
      for (const rows of await Promise.all(chunks.map(c => page(yr - 3, c)))) all = all.concat(rows);
      if (listed) all = all.filter(r => listed.has(r.stock_code));
      // 최신값 표 — 4분기 연간값 행이 최신인 종목(리츠 등)이 사라지지 않게 남기되 '연간'으로 표시
      return Object.values(_pickLatestFin(finNormalizeQuarters(all, { keepAnnualQ4: true })))
        .map(r => r._annual ? { ...r, quarter: 'Q4(연간)' } : r);
    },
    headers: () => [
      // 식별
      _th('corp_name','종목명'), _th('stock_code','코드'),
      _th('bsns_year','연도'), _th('quarter','분기'), _th('fs_div','구분'),
      // 손익계산서 (DART)
      _th('revenue','매출액',{src:'D'}),
      _th('gross_profit','매출총이익',{src:'D'}),
      _th('cogs','매출원가',{src:'D'}),
      _th('sga','판관비',{src:'D'}),
      _th('rd_expense','R&D',{src:'D'}),
      _th('operating_profit','영업이익',{src:'D'}),
      _th('other_operating_income','기타영업수익',{src:'D'}),
      _th('other_operating_expense','기타영업비용',{src:'D'}),
      _th('pretax_income','세전이익',{src:'D'}),
      _th('net_income','당기순이익',{src:'D'}),
      // 재무상태표 (DART)
      _th('total_assets','자산총계',{src:'D'}),
      _th('total_liabilities','부채총계',{src:'D'}),
      _th('total_equity','자본총계',{src:'D'}),
      _th('current_assets','유동자산',{src:'D'}),
      _th('current_liabilities','유동부채',{src:'D'}),
      _th('non_current_assets','비유동자산',{src:'D'}),
      _th('capital_stock','자본금',{src:'D'}),
      _th('retained_earnings','이익잉여금',{src:'D'}),
      // 현금흐름 (DART)
      _th('operating_cashflow','영업현금흐름',{src:'D'}),
      _th('investing_cashflow','투자현금흐름',{src:'D'}),
      _th('financing_cashflow','재무현금흐름',{src:'D'}),
      _th('capex','CapEx(유형)',{src:'D'}),
      _th('capex_intangible','CapEx(무형)',{src:'D'}),
      _th('capex_total','CapEx합계',{src:'C'}),
      _th('depreciation','감가상각비',{src:'D'}),
      _th('amortization','무형상각비',{src:'D'}),
      _th('da','D&A',{src:'C'}),
      _th('ebitda','EBITDA',{src:'C'}),
      // 파생비율 (계산)
      _th('gross_margin','GPM',{src:'C'}),
      _th('operating_margin','OPM',{src:'C'}),
      _th('net_margin','NPM',{src:'C'}),
      _th('cogs_ratio','매출원가율',{src:'C'}),
      _th('sga_ratio','판관비율',{src:'C'}),
      _th('debt_ratio','부채비율',{src:'C'}),
      _th('current_ratio','유동비율',{src:'C'}),
      _th('roe','ROE',{src:'C'}),
      _th('roa','ROA',{src:'C'}),
      _th('fcf','FCF',{src:'C'}),
    ],
    rowTemplate: r => {
      // 재무 손익 색상: 이익=초록, 손실=빨강 (주가 등락 색상과 구분)
      const _finC = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : '';
      const opC    = _finC(r.operating_profit||0);
      const niC    = _finC(r.net_income||0);
      const fcfC   = _finC(r.fcf||0);
      const ocfC   = _finC(r.operating_cashflow||0);
      const ebitdaC= _finC(r.ebitda||0);
      return `<tr>
        <td class="stock-row" style="font-weight:600;color:var(--text);white-space:nowrap"
          data-stock-open="${r.stock_code}" data-stock-name="${escAttr(r.corp_name||'')}" data-stock-tab="financial">${escapeHtml(r.corp_name||'')}</td>
        <td style="font-size:calc(11px*var(--m-label));color:var(--text2);font-variant-numeric:tabular-nums">${r.stock_code}</td>
        <td class="t-meta">${r.bsns_year||'—'}</td>
        <td class="t-meta">${r.quarter||'—'}</td>
        <td style="font-size:calc(11px*var(--m-label))">${r.fs_div==='CFS'?'연결':'별도'}</td>
        <td>${cap(r.revenue)}</td>
        <td>${cap(r.gross_profit)}</td>
        <td>${cap(r.cogs)}</td>
        <td>${cap(r.sga)}</td>
        <td>${cap(r.rd_expense)}</td>
        <td style="color:${opC};font-weight:400">${cap(r.operating_profit)}</td>
        <td>${cap(r.other_operating_income)}</td>
        <td>${cap(r.other_operating_expense)}</td>
        <td>${cap(r.pretax_income)}</td>
        <td style="color:${niC};font-weight:400">${cap(r.net_income)}</td>
        <td>${cap(r.total_assets)}</td>
        <td>${cap(r.total_liabilities)}</td>
        <td>${cap(r.total_equity)}</td>
        <td>${cap(r.current_assets)}</td>
        <td>${cap(r.current_liabilities)}</td>
        <td>${cap(r.non_current_assets)}</td>
        <td>${cap(r.capital_stock)}</td>
        <td>${cap(r.retained_earnings)}</td>
        <td style="color:${ocfC}">${cap(r.operating_cashflow)}</td>
        <td>${cap(r.investing_cashflow)}</td>
        <td>${cap(r.financing_cashflow)}</td>
        <td>${cap(r.capex)}</td>
        <td>${cap(r.capex_intangible)}</td>
        <td>${cap(r.capex_total)}</td>
        <td>${cap(r.depreciation)}</td>
        <td>${cap(r.amortization)}</td>
        <td>${cap(r.da)}</td>
        <td style="color:${ebitdaC};font-weight:400">${cap(r.ebitda)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.gross_margin)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.operating_margin)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.net_margin)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.cogs_ratio)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.sga_ratio)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.debt_ratio)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.current_ratio)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.roe)}</td>
        <td style="font-size:calc(11px*var(--m-label))">${pct(r.roa)}</td>
        <td style="color:${fcfC};font-weight:400">${cap(r.fcf)}</td>
      </tr>`;
    },
  });
}

// (2026-07-17) 종목 상세 통합 모달(openStockDetail·_sd*)은 stock-detail.js로 분리 —
//   전 페이지 공용 컴포넌트라 기업 분석 페이지 파일과 경계를 맞춤. FIN 네임스페이스는 공유.
