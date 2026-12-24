// highlow.js — 52주 신고가/신저가 근접 대시보드
// 의존: config.js (sb, fetchAllPages, fmtCap, chgColor, chgStr, getIndustryMap, getLatestMarketDate)
//
// 신고가 근접: 현재가 ≥ 52주 고가 × 0.95 (5% 이내)
// 신저가 근접: 현재가 ≤ 52주 저가 × 1.05 (5% 이내)

let _hlTab  = 'high';   // 'high' | 'low'
let _hlGrp  = 'all';    // 'all' | 산업명
let _hlData = { high: [], low: [], nearHigh: [], nearLow: [], seen: 0 };   // near* = 5% 안에 없을 때 보여 줄 '가장 가까운' 종목, seen = 본 종목 수

function pHighLow() {
  return `
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.5rem;flex-wrap:wrap;gap:8px">
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      <button class="chip active" data-hl-tab="high" onclick="switchHlTab('high')">고가 근접<span id="hl-n-high"></span></button>
      <button class="chip"        data-hl-tab="low"  onclick="switchHlTab('low')">저가 근접<span id="hl-n-low"></span></button>
    </div>
    <span id="hl-date" class="t-meta"></span>
  </div>
  <div id="hl-grps" class="hl-grps"></div>
  <div id="hl-desc" style="font-size:calc(12px*var(--m-sub));color:var(--text2);margin-bottom:.75rem;word-break:keep-all"></div>
  <div id="hl-body">${loadingHTML('조회 중...')}</div>`;
}

function switchHlTab(tab) {
  _hlTab = tab;
  document.querySelectorAll('[data-hl-tab]').forEach(b =>
    b.classList.toggle('active', b.dataset.hlTab === tab));
  renderHighLow();
}

function switchHlGrp(grp) {
  _hlGrp = grp;
  renderHighLow();
}

async function loadHighLow() {
  const el = document.getElementById('hl-body');
  if (!el) return;
  chipOn('hl-tab', _hlTab);

  try {
    const [maxDate, indMap] = await Promise.all([
      getLatestMarketDate(),
      getIndustryMap(),
    ]);
    if (!maxDate) { el.innerHTML = emptyHTML('시장 데이터 없음'); return; }

    setAsOf('hl-date', maxDate);

    const monCodes = Object.keys(indMap);
    if (!monCodes.length) { el.innerHTML = emptyHTML('모니터링 종목 없음'); return; }

    // 모니터링 종목만 조회 (전체 상장사 포함 시 폭락 종목이 잘못 노출됨) — 500개씩 동시에
    const chunks = [];
    for (let i = 0; i < monCodes.length; i += 500) chunks.push(monCodes.slice(i, i + 500));
    const parts = await Promise.all(chunks.map(c => sb.from('market_data')
      .select('stock_code,corp_name,market,price,price_change_rate,market_cap,w52_high,w52_low,volume')
      .eq('base_date', maxDate)
      .not('w52_high', 'is', null)
      .not('w52_low',  'is', null)
      .not('price',    'is', null)
      .gt('volume', 0)            // 거래정지·무거래 종목 제외 (정지가 고정 시 52주 고가=저가가 되어 양쪽에 동시 노출되는 버그 방지)
      .in('stock_code', c)
      .order('market_cap', { ascending: false })));
    for (const p of parts) if (p.error) throw p.error;
    // 청크가 둘 이상이면 청크별 정렬이라 합친 뒤 시총순으로 다시
    const rows = parts.flatMap(p => p.data || []).sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));

    const high = [], low = [];
    for (const r of rows) {
      const { price, w52_high, w52_low } = r;
      const industry = indMap[r.stock_code] || '';
      const rec = { ...r, industry };

      const nearHigh = w52_high > 0 && price >= w52_high * 0.95;
      const nearLow  = w52_low  > 0 && price <= w52_low  * 1.05;
      // 52주 고가·저가가 거의 같아(정지가 고정 등) 양쪽을 동시 충족하면 비정상 → 양쪽 제외
      if (nearHigh && nearLow) continue;

      if (nearHigh) {
        rec._pctFromHigh = ((price - w52_high) / w52_high * 100);  // 0 or negative = 돌파
        rec._proximity   = price / w52_high;                         // 1.0 = 신고가
        high.push(rec);
      }
      if (nearLow) {
        rec._pctFromLow = ((price - w52_low) / w52_low * 100);      // 0 or positive = 반등
        rec._proximity  = price / w52_low;                           // 1.0 = 신저가
        low.push(rec);
      }
    }

    // 신고가: 현재가/52주고가 내림차순 (가장 가까운 순)
    high.sort((a, b) => b._proximity - a._proximity);
    // 신저가: 현재가/52주저가 오름차순 (가장 가까운 순)
    low.sort((a, b) => a._proximity - b._proximity);

    // 5% 안에 하나도 없는 날 빈 화면 대신 보여 줄 다섯 종목 (12-24)
    const rec = (r, k) => ({ ...r, industry: indMap[r.stock_code] || '',
      ...(k === 'h' ? { _pctFromHigh: (r.price / r.w52_high - 1) * 100 } : { _pctFromLow: (r.price / r.w52_low - 1) * 100 }) });
    const ok = rows.filter(r => r.w52_high > r.w52_low && r.w52_low > 0);
    const nearHigh = high.length ? [] : ok.sort((x, y) => y.price / y.w52_high - x.price / x.w52_high).slice(0, 5).map(r => rec(r, 'h'));
    const nearLow  = low.length  ? [] : ok.sort((x, y) => x.price / x.w52_low - y.price / y.w52_low).slice(0, 5).map(r => rec(r, 'l'));

    _hlData = { high, low, nearHigh, nearLow, seen: rows.length };
    renderHighLow();
  } catch(e) {
    console.error('[HighLow]', e);
    if (el) el.innerHTML = errorHTML('조회 실패: ' + escapeHtml(e.message));
  }
}

function renderHighLow() {
  const el   = document.getElementById('hl-body');
  const desc = document.getElementById('hl-desc');
  if (!el) return;

  const isHigh = _hlTab === 'high', all = isHigh ? _hlData.high : _hlData.low;
  const what   = isHigh ? '고가' : '저가', other = isHigh ? '저가' : '고가';
  const seen   = _hlData.seen.toLocaleString();
  for (const k of ['high', 'low']) {
    const n = document.getElementById('hl-n-' + k);
    if (n) n.textContent = ' ' + _hlData[k].length;
  }

  // 산업별로 묶기 — 종목이 있는 산업만 칩으로(눌러도 비는 칩이 없게), 하나뿐이면 칩을 안 그림
  const byInd = {};
  for (const r of all) (byInd[r.industry || '기타'] ||= []).push(r);
  const inds = Object.keys(byInd).sort((a, b) => byInd[b].length - byInd[a].length);
  if (_hlGrp !== 'all' && !byInd[_hlGrp]) _hlGrp = 'all';
  const grps = document.getElementById('hl-grps');
  if (grps) grps.innerHTML = inds.length < 2 ? '' : [['all', '전체', all.length], ...inds.map(i => [i, i, byInd[i].length])].map(([k, l, n]) =>
    `<button class="chip chip-sm${_hlGrp === k ? ' active' : ''}" onclick="switchHlGrp('${escJsStr(k)}')">${escapeHtml(l)} ${n}</button>`).join('');

  if (desc) desc.textContent = `52주 ${what}와 5% 안쪽인 종목입니다. 전 종목이 아니라 모니터링 종목 ${seen}개만 봅니다.`;

  const grid = rows => `<div class="hl-grid">${rows.map(r => _hlCard(r, isHigh)).join('')}</div>`;
  if (!all.length) {
    const near = isHigh ? _hlData.nearHigh : _hlData.nearLow, n = (isHigh ? _hlData.low : _hlData.high).length;
    el.innerHTML = `<div class="hl-none"><b>오늘은 52주 ${what}와 5% 안쪽인 종목이 없습니다</b>
        ${n ? `<button class="btn btn-sm" onclick="switchHlTab('${isHigh ? 'low' : 'high'}')">${other} 근접 ${n}개 보기</button>` : `<span>${other}와 5% 안쪽인 종목도 없습니다.</span>`}</div>
      ${near.length ? `<div class="hl-sec">${what}에 가장 가까운 ${near.length}개</div>${grid(near)}` : ''}`;
    return;
  }
  el.innerHTML = (_hlGrp === 'all' ? inds : [_hlGrp])
    .map(i => `<div class="hl-sec">${escapeHtml(i)}<small>${byInd[i].length}개</small></div>${grid(byInd[i])}`).join('');
}

// 두 줄: 종목명 시총 … 종가 등락 / 고가까지 남은 폭 … 52주 고가. 색은 새로 쓴 신고가(빨강)·신저가(파랑)와 등락에만
function _hlCard(r, isHigh) {
  const pct = isHigh ? r._pctFromHigh : r._pctFromLow, isNew = isHigh ? pct >= 0 : pct <= 0;
  const what = isHigh ? '고가' : '저가';
  return `
  <div class="hl-card" data-stock-open="${escAttr(r.stock_code)}" data-stock-name="${escAttr(r.corp_name)}">
    <div class="hl-l"><span class="hl-nm">${escapeHtml(r.corp_name)} <small>${fmtCapS(r.market_cap)}</small> ${wlBadge(r.stock_code)}</span>
      <span class="hl-px">${fmtPrice(r.price)} <span style="font-size:calc(13px*var(--m-body));color:${chgColor(r.price_change_rate)}">${chgStr(r.price_change_rate)}</span></span></div>
    <div class="hl-l"><span class="hl-d${isNew ? ' new' + (isHigh ? '' : ' low') : ''}">${isNew ? (isHigh ? '52주 신고가' : '52주 신저가') : `${what}보다 ${Math.abs(pct).toFixed(1)}% ${isHigh ? '아래' : '위'}`}</span>
      <small>52주 ${what} ${fmtPrice(isHigh ? r.w52_high : r.w52_low)}</small></div>
  </div>`;
}
