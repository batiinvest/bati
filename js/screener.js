// screener.js — 종목 스크리너 페이지
// 의존: config.js (INDUSTRIES, fetchAllPages, fmtCap, loadingHTML, emptyHTML)
//
// [v3] 시세 조건(PER·PBR·시총·시장)은 DB에서, 재무 조건은 종목별 최신 분기 1행에 JS로 건다
//   - market_data + financials JOIN은 PostgREST 미지원이라 market_data 기준으로 조회 후
//     조건에 맞은 종목의 최근 재무만 받아 최신 행을 고름(재무 조건을 DB에 걸면 옛 분기로 통과함)

// 페이지 상태 네임스페이스 — 구 window._screenerData 수렴
const SCR = {};

function pScreener() {
  return `
  <div class="fin-pagesw" style="display:flex;gap:6px;align-items:center;margin-bottom:1rem;flex-wrap:wrap">
    <button class="chip" onclick="go('financials')">${_ICO.bar}기업 분석</button>
    <button class="chip active" onclick="go('screener')">${_ICO.search}필터 스크리닝</button>
  </div>
  <!-- 휴대폰: 위 칩 줄 대신 기업 분석과 같은 밑줄 탭(12-22 점수 — 화면 바꾸기는 탭 하나로) -->
  <div class="tabs fin-phone-tabs" style="margin-bottom:.75rem">
    <button class="tab" onclick="F.mode='market';go('financials')">시장 현황</button>
    <button class="tab" onclick="F.mode='financial';FIN.pendingMode='financial';go('financials')">재무제표</button>
    <button class="tab active" aria-current="page">필터 스크리닝</button>
  </div>
  <div class="screener-layout" style="display:grid;grid-template-columns:280px 1fr;gap:1rem;align-items:start">
    <!-- 고정(sticky) 안 함 — 필터가 화면보다 길어(데스크톱 약 1,300px) 붙여 두면 아래쪽 조건에 손이 안 닿는다 -->
    <div class="card screener-filter collapsed">
      <!-- 모바일: 헤더 탭으로 접기/펼치기 (기본 접힘 → 결과 우선). 데스크톱: 항상 펼침 -->
      <div class="card-header sc-filter-toggle" onclick="scToggleFilter()">
        <span class="card-title">${_ICO.search}필터 조건</span>
        <span class="sc-filter-chev">▾</span>
      </div>
      <div id="sc-filter-body" style="padding:.75rem 1rem;display:flex;flex-direction:column;gap:1rem">
        <div>
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text2);margin-bottom:.75rem">프리셋 — 한 번에 조건 채우기</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <button class="btn btn-sm" onclick="applyPreset('value')">가치주</button>
            <button class="btn btn-sm" onclick="applyPreset('growth')">성장주</button>
            <button class="btn btn-sm" onclick="applyPreset('quality')">우량주</button>
            <button class="btn btn-sm" onclick="applyPreset('peg')">성장주(PEG)</button>
            <button class="btn btn-sm" onclick="applyPreset('deepvalue')">딥밸류</button>
            <button class="btn btn-sm" onclick="applyPreset('reset')">초기화</button>
          </div>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:.75rem">
          <div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:6px">산업</div>
          <select class="form-select" id="sc-industry" style="width:100%">
            <option value="">전체</option>
            ${INDUSTRIES.map(i => `<option>${i}</option>`).join('')}
          </select>
        </div>
        <div>
          <div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:6px">시장</div>
          <select class="form-select" id="sc-market" style="width:100%">
            <option value="">전체</option>
            <option value="KOSPI">코스피</option>
            <option value="KOSDAQ">코스닥</option>
          </select>
        </div>
        <div style="border-top:1px solid var(--border);padding-top:.75rem">
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text2);margin-bottom:.75rem">밸류에이션</div>
          ${[
            ['sc-per-min','sc-per-max','PER','저평가 기준: 0~15'],
            ['sc-pbr-min','sc-pbr-max','PBR','순자산 대비: 0~1 저평가'],
            ['sc-peg-min','sc-peg-max','PEG','성장 대비 밸류: 1 이하 매력'],
            ['sc-eveb-min','sc-eveb-max','EV/EBITDA','적정: 8~12배'],
          ].map(([a,b,l,hint])=>`
            <div style="margin-bottom:.75rem">
              <div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">${l}</div>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="number" class="form-input" id="${a}" placeholder="최소" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
                <span style="color:var(--text2);font-size:calc(12px*var(--m-sub))">~</span>
                <input type="number" class="form-input" id="${b}" placeholder="최대" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
              </div>
              <div class="form-hint">${hint}</div>
            </div>`).join('')}
        </div>
        <div style="border-top:1px solid var(--border);padding-top:.75rem">
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text2);margin-bottom:.75rem">수익성</div>
          ${[
            ['sc-margin-min','sc-margin-max','영업이익률(%)','우량: 10% 이상'],
            ['sc-roe-min','sc-roe-max','ROE(%)','우량: 15% 이상'],
            ['sc-roa-min','sc-roa-max','ROA(%)','우량: 5% 이상'],
          ].map(([a,b,l,hint])=>`
            <div style="margin-bottom:.75rem">
              <div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">${l}</div>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="number" class="form-input" id="${a}" placeholder="최소" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
                <span style="color:var(--text2);font-size:calc(12px*var(--m-sub))">~</span>
                <input type="number" class="form-input" id="${b}" placeholder="최대" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
              </div>
              <div class="form-hint">${hint}</div>
            </div>`).join('')}
        </div>
        <div style="border-top:1px solid var(--border);padding-top:.75rem">
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text2);margin-bottom:.75rem">재무건전성</div>
          ${[
            ['sc-debt-min','sc-debt-max','부채비율(%)','안정: 100% 이하'],
            ['sc-cr-min','sc-cr-max','유동비율(%)','안정: 150% 이상'],
          ].map(([a,b,l,hint])=>`
            <div style="margin-bottom:.75rem">
              <div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">${l}</div>
              <div style="display:flex;gap:6px;align-items:center">
                <input type="number" class="form-input" id="${a}" placeholder="최소" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
                <span style="color:var(--text2);font-size:calc(12px*var(--m-sub))">~</span>
                <input type="number" class="form-input" id="${b}" placeholder="최대" style="width:70px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
              </div>
              <div class="form-hint">${hint}</div>
            </div>`).join('')}
        </div>
        <div style="border-top:1px solid var(--border);padding-top:.75rem">
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text2);margin-bottom:.75rem">시가총액</div>
          <div style="display:flex;gap:6px;align-items:center">
            <input type="number" class="form-input" id="sc-cap-min" placeholder="최소(억)" style="width:90px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
            <span style="color:var(--text2);font-size:calc(12px*var(--m-sub))">~</span>
            <input type="number" class="form-input" id="sc-cap-max" placeholder="최대(억)" style="width:90px;padding:4px 8px;font-size:calc(12px*var(--m-sub))">
          </div>
        </div>
        <button class="btn btn-primary" onclick="runScreener()" style="width:100%">검색</button>
      </div>
    </div>
    <div>
      <div id="sc-result" style="color:var(--text2);font-size:calc(13px*var(--m-body));padding:2rem;text-align:center">
        조건을 설정하고 검색 버튼을 눌러주세요.
      </div>
    </div>
  </div>`;
}

// 뒤로 가기로 돌아올 때 되살릴 것(nav.js navFrame) — 적어 둔 조건과 찾은 결과(그린 표를 그대로 옮겨 붙임)
function scrKeep() {
  const vals = [...document.querySelectorAll('#sc-filter-body input, #sc-filter-body select')].map(el => [el.id, el.value]);
  const res = document.getElementById('sc-result');
  return { after() {
    vals.forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.value = v; });
    if (res) document.getElementById('sc-result')?.replaceWith(res);
  } };
}

function applyPreset(type) {
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  ['sc-per-min','sc-per-max','sc-pbr-min','sc-pbr-max','sc-margin-min','sc-margin-max',
   'sc-roe-min','sc-roe-max','sc-roa-min','sc-roa-max','sc-debt-min','sc-debt-max',
   'sc-cr-min','sc-cr-max','sc-cap-min','sc-cap-max','sc-peg-min','sc-peg-max',
   'sc-eveb-min','sc-eveb-max'].forEach(id => set(id, ''));
  if (type === 'value')        { set('sc-per-max','15'); set('sc-pbr-max','1.5'); set('sc-margin-min','5'); set('sc-debt-max','100'); }
  else if (type === 'growth')  { set('sc-margin-min','15'); set('sc-roe-min','15'); set('sc-per-max','50'); }
  else if (type === 'quality') { set('sc-margin-min','10'); set('sc-roe-min','10'); set('sc-debt-max','100'); set('sc-cr-min','150'); }
  else if (type === 'peg')     { set('sc-peg-max','1.5'); set('sc-roe-min','10'); }
  else if (type === 'deepvalue') { set('sc-pbr-max','0.5'); set('sc-per-max','8'); }
}

// ── 활성 필터 요약 칩 ──
// 검색에 실제 적용된 조건을 결과 상단에 제거 가능한 칩으로 노출 → 현재 조건이 한눈에.
function _scRangeLabel(name, min, max, unit) {
  if (min != null && max != null) return `${name} ${min}~${max}${unit}`;
  if (min != null) return `${name} ≥ ${min}${unit}`;
  return `${name} ≤ ${max}${unit}`;
}
function _scActiveChips(f, industry, market) {
  const chip = (label, ids) =>
    `<button class="chip chip-sm" onclick="scClearFilter('${ids}')" title="이 조건 제거">` +
    `${escapeHtml(label)} <span style="opacity:.55;font-weight:700">×</span></button>`;
  const chips = [];
  if (industry) chips.push(chip(`산업: ${industry}`, 'sc-industry'));
  if (market)   chips.push(chip(`시장: ${market === 'KOSPI' ? '코스피' : '코스닥'}`, 'sc-market'));
  [
    ['PER','sc-per-min','sc-per-max',f.perMin,f.perMax,''],
    ['PBR','sc-pbr-min','sc-pbr-max',f.pbrMin,f.pbrMax,''],
    ['PEG','sc-peg-min','sc-peg-max',f.pegMin,f.pegMax,''],
    ['EV/EBITDA','sc-eveb-min','sc-eveb-max',f.ebebMin,f.ebebMax,'배'],
    ['영업이익률','sc-margin-min','sc-margin-max',f.marginMin,f.marginMax,'%'],
    ['ROE','sc-roe-min','sc-roe-max',f.roeMin,f.roeMax,'%'],
    ['ROA','sc-roa-min','sc-roa-max',f.roaMin,f.roaMax,'%'],
    ['부채비율','sc-debt-min','sc-debt-max',f.debtMin,f.debtMax,'%'],
    ['유동비율','sc-cr-min','sc-cr-max',f.crMin,f.crMax,'%'],
    ['시총','sc-cap-min','sc-cap-max',f.capMin,f.capMax,'억'],
  ].forEach(([name, minId, maxId, min, max, unit]) => {
    if (min != null || max != null) chips.push(chip(_scRangeLabel(name, min, max, unit), `${minId},${maxId}`));
  });
  if (!chips.length) return '';
  return `<div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:.75rem">` +
    `<span style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-right:2px">적용 조건</span>` +
    chips.join('') +
    `<button class="chip chip-sm" onclick="applyPreset('reset');runScreener()" ` +
    `style="color:var(--text3)" title="모든 조건 초기화">전체 해제</button></div>`;
}
// 칩 클릭 → 해당 입력 비우고 재검색
function scClearFilter(ids) {
  String(ids).split(',').forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  runScreener();
}

// 모바일 전용 필터 접기/펼치기 (데스크톱은 CSS가 항상 펼침 유지)
function scToggleFilter() {
  if (window.matchMedia('(min-width:901px)').matches) return;
  document.querySelector('.screener-filter')?.classList.toggle('collapsed');
}

// 최근 분기부터 off번째에서 연속 4분기 합 — 분기가 비거나(건너뜀) 값이 없으면 null
// rows: 한 종목의 분기 행(최신순, finNormalizeQuarters 거친 단독 분기)
function _scTtm(rows, key, off) {
  const qi = r => +r.bsns_year * 4 + (+String(r.quarter).replace(/\D/g, '') || 0);
  const four = rows.slice(off, off + 4);
  if (four.length < 4) return null;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    if (qi(four[i]) !== qi(four[0]) - i || four[i][key] == null) return null;
    sum += four[i][key];
  }
  return sum;
}

async function runScreener() {
  const el = document.getElementById('sc-result');
  // Supabase 오류(RLS·네트워크 등) 시 "검색 중..." 스피너가 영원히 남지 않도록 전체 가드
  try {
    await _runScreenerInner(el);
  } catch (e) {
    el.innerHTML = errorHTML('검색 실패: ' + e.message);
  }
}

async function _runScreenerInner(el) {
  el.innerHTML = loadingHTML('검색 중...');

  // 모바일: 검색 즉시 필터를 접고 결과 영역으로 스크롤 — 결과 우선
  if (window.matchMedia('(max-width:900px)').matches) {
    document.querySelector('.screener-filter')?.classList.add('collapsed');
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const g = id => { const v = document.getElementById(id)?.value; return v !== '' && v != null ? parseFloat(v) : null; };
  const industry = document.getElementById('sc-industry')?.value || '';
  const market   = document.getElementById('sc-market')?.value   || '';
  const f = {
    perMin:    g('sc-per-min'),    perMax:    g('sc-per-max'),
    pbrMin:    g('sc-pbr-min'),    pbrMax:    g('sc-pbr-max'),
    marginMin: g('sc-margin-min'), marginMax: g('sc-margin-max'),
    roeMin:    g('sc-roe-min'),    roeMax:    g('sc-roe-max'),
    roaMin:    g('sc-roa-min'),    roaMax:    g('sc-roa-max'),
    debtMin:   g('sc-debt-min'),   debtMax:   g('sc-debt-max'),
    crMin:     g('sc-cr-min'),     crMax:     g('sc-cr-max'),
    capMin:    g('sc-cap-min'),    capMax:    g('sc-cap-max'),
    pegMin:    g('sc-peg-min'),    pegMax:    g('sc-peg-max'),
    ebebMin:   g('sc-eveb-min'),   ebebMax:   g('sc-eveb-max'),
  };

  // ── 기준일 — 전 종목이 들어온 가장 최근 날(장중 오늘 날짜엔 모니터링 종목만 있음, config.js) ──
  const maxDate = await getLatestFullMarketDate();
  if (!maxDate) { el.innerHTML = emptyHTML('시장 데이터 없음'); return; }

  // ── Step 1: market_data에서 밸류에이션/시총 필터 적용 (DB 레벨) ──
  let mktQuery = sb.from('market_data')
    .select('stock_code,corp_name,market_cap,price,price_change_rate,per,pbr,market,foreign_hold_rate')
    .eq('base_date', maxDate)
    .order('market_cap', { ascending: false })
    .order('stock_code');   // 시총 동률 시 페이지 경계 결정성

  if (market)       mktQuery = mktQuery.eq('market', market);
  if (f.perMin  != null) mktQuery = mktQuery.gte('per', f.perMin);
  if (f.perMax  != null) mktQuery = mktQuery.lte('per', f.perMax);
  if (f.pbrMin  != null) mktQuery = mktQuery.gte('pbr', f.pbrMin);
  if (f.pbrMax  != null) mktQuery = mktQuery.lte('pbr', f.pbrMax);
  if (f.capMin  != null) mktQuery = mktQuery.gte('market_cap', f.capMin * 1e8);
  if (f.capMax  != null) mktQuery = mktQuery.lte('market_cap', f.capMax * 1e8);

  const mktRows = await fetchAllPages(mktQuery);
  if (!mktRows.length) { el.innerHTML = emptyHTML('조건에 맞는 종목이 없습니다.'); return; }

  // ── Step 2: financials 필터가 있을 때만 추가 조회 (DB 레벨) ──
  const hasPegFilter  = f.pegMin != null || f.pegMax != null;
  const hasEvebFilter = f.ebebMin != null || f.ebebMax != null;
  const hasFinFilter = [f.marginMin, f.marginMax, f.roeMin, f.roeMax,
                        f.roaMin,    f.roaMax,    f.debtMin, f.debtMax,
                        f.crMin,     f.crMax].some(v => v != null)
                    || hasPegFilter || hasEvebFilter;
  const hasIndFilter = !!industry;

  let finMap = {}, indMap = {};

  if (hasFinFilter) {
    const codes = mktRows.map(r => r.stock_code);

    // ⚠️ 재무 조건은 종목별 '최신 분기' 값에만 건다. 예전엔 ROE·마진 등 조건을 DB에서 최근 3년 모든 행에 걸고
    //    종목별 첫 행을 써서, 최신 분기가 미달이어도 조건을 만족한 옛 분기로 통과했다
    //    (10-28 실측: '우량주' 155종목 중 121종목이 2023 Q1~2026 Q1 값). → 조건 없이 받아 최신 1행을 고른 뒤 거른다.
    // PEG·EV/EBITDA는 최근 8분기(4분기 합 두 개)가 필요해 한 해 더 받는다.
    const needTtm = hasPegFilter || hasEvebFilter;
    const finSelect = 'stock_code,fs_div,is_cumulative,bsns_year,quarter,operating_margin,roe,roa,debt_ratio,current_ratio'
      + (needTtm ? ',net_income,operating_profit,ebitda,total_liabilities' : '');
    const minYear = String(new Date().getFullYear() - (needTtm ? 2 : 1));
    const finQuery = (chunk) => (s, e) => sb.from('financials')
      .select(finSelect)
      .in('stock_code', chunk)
      .gte('bsns_year', minYear)
      .order('stock_code')
      .order('bsns_year', { ascending: false })
      .order('quarter',   { ascending: false })
      .order('fs_div')    // 페이지 경계 결정성
      .range(s, e);

    // 코드 300개씩 나눠 동시에 받는다(청크 안은 페이지 순차 — 잘림 없음)
    const CHUNK = 300, chunks = [];
    for (let i = 0; i < codes.length; i += CHUNK) chunks.push(codes.slice(i, i + CHUNK));
    const finRows = (await Promise.all(chunks.map(c => fetchAllPages(finQuery(c))))).flat();

    // 4분기 누적 행 정규화(1~3분기 없으면 '연간'으로 남김) → 종목별 최신 분기, 같은 분기면 연결(CFS) 우선.
    // finPreferFs를 먼저 걸면 연결 → 별도로 바뀐 종목이 옛 연결 분기로 걸러짐(financials.js _pickLatestFin과 같은 이유)
    const byCode = {};
    for (const r of finNormalizeQuarters(finRows, { keepAnnualQ4: true }))
      (byCode[r.stock_code] = byCode[r.stock_code] || []).push(r);

    const inRange = (v, lo, hi) => (lo == null || (v != null && v >= lo)) && (hi == null || (v != null && v <= hi));
    for (const [code, all] of Object.entries(byCode)) {
      all.sort((a, b) => (+b.bsns_year - +a.bsns_year) || String(b.quarter).localeCompare(String(a.quarter))
        || ((b.fs_div === 'CFS') - (a.fs_div === 'CFS')));
      const r = all[0];
      const rows = all.filter(x => x.fs_div === r.fs_div);   // 4분기 합은 최신 행과 같은 기준(연결/별도)으로만
      if (!inRange(r.operating_margin, f.marginMin, f.marginMax)
        || !inRange(r.roe, f.roeMin, f.roeMax) || !inRange(r.roa, f.roaMin, f.roaMax)
        || !inRange(r.debt_ratio, f.debtMin, f.debtMax) || !inRange(r.current_ratio, f.crMin, f.crMax)) continue;
      const fin = { ...r };
      if (needTtm) {
        const q = rows.filter(x => !x._annual);
        // 순이익 성장률 = 최근 4분기 합 vs 그 전 4분기 합 (EPS 성장률 근사 — 주식 수 변화 무시)
        const ni0 = _scTtm(q, 'net_income', 0), ni1 = _scTtm(q, 'net_income', 4);
        if (ni0 != null && ni1) fin._epsGrowth = (ni0 - ni1) / Math.abs(ni1) * 100;
        // EBITDA 최근 4분기 합 — 4분기 모두 ebitda가 있으면 그것, 아니면 영업이익(2026 Q2 기준 ebitda는 약 20%만 채워짐)
        fin._ebitdaTtm = _scTtm(q, 'ebitda', 0) ?? _scTtm(q, 'operating_profit', 0);
        fin._liab = q[0]?.total_liabilities ?? null;
      }
      finMap[code] = fin;
    }
  }

  // getIndustryMap은 캐시된 경우 즉시 반환 — 1회 호출로 통합
  const globalMap = await getIndustryMap();
  if (hasIndFilter) {
    Object.entries(globalMap).forEach(([code, ind]) => {
      if (ind === industry) indMap[code] = ind;
    });
  } else {
    indMap = globalMap;
  }

  // ── Step 3: JS에서 남은 조인 처리 (재무 필터 종목 교집합) ──
  let combined = mktRows
    .filter(m => {
      if (hasIndFilter) return indMap[m.stock_code] != null;
      return true;
    })
    .filter(m => {
      if (hasFinFilter) return finMap[m.stock_code] != null;
      return true;
    })
    .map(m => {
      const fin = finMap[m.stock_code] || {};
      // PEG = PER / EPS성장률(%) — 성장률이 양수일 때만 유효
      let peg = null;
      const per = m.per;
      const epsGrowth = fin._epsGrowth;
      if (per != null && epsGrowth != null && epsGrowth > 0) {
        peg = per / epsGrowth;
      }
      // EV/EBITDA ≈ (시총 + 부채총계) ÷ 최근 4분기 EBITDA — 현금·차입금 칸이 없어 부채총계로 근사
      let evEbitda = null;
      if (m.market_cap != null && fin._liab != null && fin._ebitdaTtm > 0) {
        evEbitda = (m.market_cap + fin._liab) / fin._ebitdaTtm;
      }
      return {
        ...m,
        industry: indMap[m.stock_code] || '',
        capEok:   m.market_cap ? Math.round(m.market_cap / 1e8) : null,
        ...fin,
        peg,
        evEbitda,
      };
    })
    .filter(r => {
      if (hasPegFilter) {
        if (r.peg == null) return false;
        if (f.pegMin != null && r.peg < f.pegMin) return false;
        if (f.pegMax != null && r.peg > f.pegMax) return false;
      }
      if (hasEvebFilter) {
        if (r.evEbitda == null) return false;
        if (f.ebebMin != null && r.evEbitda < f.ebebMin) return false;
        if (f.ebebMax != null && r.evEbitda > f.ebebMax) return false;
      }
      return true;
    });

  if (!combined.length) { el.innerHTML = emptyHTML('조건에 맞는 종목이 없습니다.'); return; }

  const pct = v => v != null ? v.toFixed(1) + '%' : '—';
  const num = v => v != null ? v.toFixed(1) : '—';

  // 재무 기준 분기 표시 — 실제 최다 등장 분기 (기존엔 임의 첫 항목이라 라벨이 부정확했음)
  let finPeriodLabel = '';
  {
    const counts = {};
    Object.values(finMap).forEach(fr => {
      const k = `${fr.bsns_year} ${fr.quarter || '연간'}`;
      counts[k] = (counts[k] || 0) + 1;
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (top) finPeriodLabel = `재무 기준: ${top[0]} (최다 ${top[1]}종목)`;
  }

  // 신호 배지 계산
  const _sig = r => {
    if (r.per != null && r.per < 10 && r.roe != null && r.roe > 15)
      return '<span class="sig sig-buy">매수검토</span>';
    if (r.per != null && r.per > 40 && r.roe != null && r.roe < 5)
      return '<span class="sig sig-sell">고평가</span>';
    if (r.peg != null && r.peg <= 1 && r.roe != null && r.roe > 10)
      return '<span class="sig sig-watch">성장유망</span>';
    return '<span class="sig sig-neutral">중립</span>';
  };

  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem;flex-wrap:wrap;gap:8px">
      <div>
        <span style="font-size:calc(13px*var(--m-body));font-weight:600">총 ${combined.length}개 종목 검색됨</span>
        ${finPeriodLabel ? `<span style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:8px">${finPeriodLabel}</span>` : ''}
      </div>
      <button class="btn btn-sm" onclick="exportScreener()">CSV 다운로드</button>
    </div>
    ${_scActiveChips(f, industry, market)}
    <div class="table-wrap"><table class="screener-result-table">
      <thead><tr>
        <th style="width:28px">#</th>
        <th>종목명</th>
        <th>산업</th>
        <th class="num">현재가</th>
        <th class="num">등락률</th>
        <th class="num">시총</th>
        <th class="num">PER</th>
        <th class="num">PBR</th>
        <th class="num">ROE</th>
        <th class="num">영업이익률</th>
        <th class="num">외국인%</th>
        <th>신호</th>
        <th></th>
      </tr></thead>
      <tbody>${combined.map((r, i) => `<tr>
        <td style="color:var(--text3);font-size:calc(11px*var(--m-label));text-align:right;padding:6px 8px">${i+1}</td>
        <td style="cursor:pointer" onclick="openReportFor('${escJsStr(r.stock_code)}','${escJsStr(r.corp_name)}')">
          <div class="stock-name" style="color:var(--tg)">${escapeHtml(r.corp_name)}</div>
          <div class="stock-code">${r.stock_code} · ${r.market||''}</div>
        </td>
        <td><span class="badge badge-cat">${escapeHtml(r.industry || '—')}</span></td>
        <td class="num">${fmtPrice(r.price)}</td>
        <td class="num" style="color:${chgColor(r.price_change_rate)}">${chgStr(r.price_change_rate)}</td>
        <td class="num">${fmtCap(r.market_cap)}</td>
        <td class="num ${r.per!=null&&r.per<15?'num-up':''}">${num(r.per)}</td>
        <td class="num">${num(r.pbr)}</td>
        <td class="num ${r.roe!=null&&r.roe>15?'num-up':r.roe!=null&&r.roe<0?'num-down':''}">${pct(r.roe)}</td>
        <td class="num ${r.operating_margin!=null&&r.operating_margin>10?'num-up':r.operating_margin!=null&&r.operating_margin<0?'num-down':''}">${pct(r.operating_margin)}</td>
        <td class="num">${r.foreign_hold_rate!=null ? r.foreign_hold_rate.toFixed(1)+'%' : '—'}</td>
        <td>${_sig(r)}</td>
        <td style="padding:4px 6px">
          <button onclick="scAddToWatchlist('${r.stock_code}','${escJsStr(r.corp_name)}');event.stopPropagation()"
            style="font-size:calc(11px*var(--m-label));padding:2px 6px;border-radius:var(--radius-tag);background:rgba(45,206,137,.15);color:#2dce89;border:1px solid rgba(45,206,137,.3);cursor:pointer;white-space:nowrap">+WL</button>
        </td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  SCR.data = combined;
}

function scAddToWatchlist(code, name) {
  WL.prefill = { stock_code: code, corp_name: name };
  if (typeof openWatchlistModal === 'function') {
    openWatchlistModal(null);
  } else {
    alert('워치리스트 모듈이 로드되지 않았습니다.');
  }
}

function exportScreener() {
  if (!SCR.data?.length) return;
  const keys    = ['corp_name','industry','market','capEok','price','price_change_rate','per','pbr','peg','evEbitda','operating_margin','roe','roa','debt_ratio'];
  const headers = ['종목명','산업','시장','시총(억)','현재가','등락률','PER','PBR','PEG','EV/EBITDA','영업이익률','ROE','ROA','부채비율'];
  // 셀 인용·수식 인젝션 방어·BOM·대용량 저장은 config.js downloadCsv 공용
  downloadCsv(headers, SCR.data.map(r => keys.map(k => r[k])), 'screener_' + todayStr());
}
