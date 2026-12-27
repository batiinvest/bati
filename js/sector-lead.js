/**
 * sector-lead.js — 오늘의 시황 '주도 업종 · 돈이 몰리는 곳' 카드
 *
 * 태린이아빠 국내 전략 ① 주도 업종 — 2026-09-19 영상 「1년간 미장에서 52주 신고가 전략…업그레이드」
 * 1:30~7:00, 2026-09-25 영상 1:00~1:35.
 *   ① 모멘텀 = 6개월 수익률 ÷ 하방 표준편차 (FnGuide WICS 중분류 지수)
 *   ② 매수   = 사모·투신·연금·외국인 매수 순위, 최근 20거래일 (2024-10 영상 "이때 매수만 본다")
 *   ③ 상대강도 = 업종 지수 ÷ 코스피가 그 126거래일 평균보다 얼마나 센지(맨스필드, 0~100) — 12-28 판정부터.
 *      원본 규칙 시트는 "rs 상위"뿐이고, 70·126은 같은 채널의 업종 ETF 코드 값을 빌렸다
 *   주도 업종 = ① 상위 10 ∩ ② 상위 10 ∩ ③ 70 이상 (WICS 중분류 28개)
 * 계산은 백엔드(collect_leading.py, 평일 18:50)가 하고 leading_sectors에 적는다. 이 카드는 읽기만 한다.
 * 기업분석 표의 '주도 업종' 보드·'빈집' 열과 같은 데이터다.
 *
 * '업종 수급' 열 = 업종 수급 오실레이터(collect_sector_flow.py → sector_flow_osc) — 원본 「외국인기관수급
 *   오실레이터 (업종)」: 업종 5일 (외국인+기관) 순매수 ÷ 시가총액의 MACD − 시그널. 최근 60거래일 안 위치 P
 *   (10-28 원본 1400종목 퍼센타일 가로바와 같은 계산) + 그 구간으로 부르는 단계 이름.
 *   누르면 10-28 원본 「업종_시가총액_오실레이터」 차트처럼 업종 시가총액 선 + 오실레이터 선 + 위치 가로바.
 *
 * 09-29 업종 보드 통일(WICS 중분류 28개) — 옛 '산업별 수급동향'(자체 산업 분류·4사분면) 카드를 없애고
 * 태린이아빠 자료로 대체한 줄·열을 이 카드에 모았다.
 *   머리: 업종 국면(120일선 위 업종 비율 — 「업종지수 활용한 추세 및 비추세 전략」, 28칸 띠) ·
 *         업종 쏠림지수(「특정업종 쏠림지수 국내」)  ← sector_market_daily (collect_sector_market.py)
 *         + 순위 사다리(11-08): 왼쪽 모멘텀 상위·오른쪽 매수 상위, 양쪽에 다 있는 업종을 잇는다(금색 = 주도, 점선 = 상대강도 70 미만)
 *   열: 오늘(WICS 지수 등락) · 거래대금·연·사·투(「외국인기관수급오실레이터 (업종)」 업종비중 = 관심도)
 *       ← leading_sectors 확장 컬럼 (collect_leading.py)
 *
 * 의존: sb, chgColor, escapeHtml, escAttr, escJsStr, loadingHTML, _ICO, fmtTV, flowGauge·flowGaugeBar·
 *       flowGaugeTip·flowPos·flowPosOf·flowPosBlock·flowBadge·FLOW_LEVEL_NAMES·SERIES_PAL·chartTheme (config.js), Chart.js
 *       FIN (financials.js — 업종 클릭 시 기업분석 표를 그 중분류로 걸러 연다)
 */

// ── 상태 네임스페이스 (window._* 금지 규약) ─────────────────────────────────
const SL = {
  rows:    null,    // leading_sectors 행 (판정일 1일치)
  date:    null,    // 판정일
  showAll: false,   // 전체 업종 보기
  sortCol: 'lead',  // 정렬 기준
  sortDir: 1,
  osc:     null,    // 업종 수급 오실레이터 {mid_code: {ALL|KOSPI|KOSDAQ: sector_flow_osc 행}} (최신일)
  oscDate: null,
  open:    null,    // 차트를 펼친 중분류 코드
  oscMkt:  'ALL',   // 펼친 차트의 시장
  chart:   null,
  idx:     null,    // WICS 지수 최신일 등락 {d: 날짜, chg: {mid_code: %}} — 값과 날짜를 같은 줄에서 읽는다
  mkt:     null,    // sector_market_daily 최근 행들(오름차순) — 쏠림지수·국면
  ext:     false,   // leading_sectors 확장 컬럼(오늘·관심도)이 채워져 있나
  rsOn:    false,   // 업종 상대강도(rs) 칸이 채워져 있나 — sql/leading_sectors_rs.sql 전이면 열을 빼고, 판정(leading)만 따른다
  ncol:    12,      // 표 열 수 — 펼친 차트 행의 colspan
};

// 업종 국면 — 120일선 위 업종 비율 (원본 전략 v2.1의 Breadth 구간)
const _SL_REGIME = {
  trend:   { label: '추세',   color: '#f5365c', tip: '120일선 위 업종 60% 이상 — 원본 전략: 6개월 상대강도 상위 업종을 따라가는 국면' },
  range:   { label: '비추세', color: '#fb6340', tip: '40~60% — 원본 전략: 상대강도 상위 업종의 강도에 따라 비중을 나누는 국면' },
  recover: { label: '회복',   color: '#2AABEE', tip: '30~40% — 원본 전략: 과거 주도 업종 중 120일선 위로 올라와 눌린 업종을 보는 국면' },
  contra:  { label: '역추세', color: '#4a9eff', tip: '30% 미만 — 원본 전략: 과매도 반등을 보는 국면' },
};

const _SL_TOP = 10;   // collect_leading LEAD_MOM_TOP·LEAD_BUY_TOP과 같게 — 바꾸면 둘 다
const _SL_RS  = 70;   // collect_leading SEC_RS_MIN과 같게
const _SL_TAG = {
  lead: { txt: '주도',   tip: `모멘텀 상위 ${_SL_TOP} ∩ 매수 상위 ${_SL_TOP} ∩ 상대강도 ${_SL_RS} 이상 — 태린이아빠 주도 업종` },
  weak: { txt: '강도 낮음', tip: `모멘텀·매수는 둘 다 상위 ${_SL_TOP}이지만 상대강도가 ${_SL_RS} 미만이라 주도 업종이 아닙니다` },
  mom:  { txt: '모멘텀', tip: `6개월 수익률 ÷ 하방 표준편차 상위 ${_SL_TOP}` },
  buy:  { txt: '매수',   tip: `기관·외국인 매수 상위 종목이 많은 업종 ${_SL_TOP} (최근 5거래일)` },
};

function pSectorLead() {
  return `
  <div class="card inv-fold" id="sl-card" data-fold-card="sl" style="margin-bottom:12px">
    <div class="card-header card-header--wrap">
      <span class="card-title">${_ICO.chart}주도 업종</span>
      <span class="card-sub">돈이 몰리는 곳</span>
      <span id="sl-date" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:auto"></span>
      <button id="sl-all-btn" class="chip chip-sm inv-more" onclick="toggleSlAll()">전체 업종</button>
    </div>
    <div id="sl-body">${loadingHTML('주도 업종 불러오는 중...')}</div>
  </div>`;
}

async function loadSectorLead() {
  const el = document.getElementById('sl-body');
  if (!el) return;
  try {
    const { data: d, error: e1 } = await sb.from('leading_sectors').select('base_date')
      .order('base_date', { ascending: false }).limit(1);
    // 테이블은 sql/leading_sectors.sql 실행 후 생긴다 — 그 전엔 준비 중 안내
    if (e1?.code === 'PGRST205' || e1?.code === '42P01') { el.innerHTML = _slMsg('주도 업종 계산을 준비하고 있습니다'); return; }
    if (e1) throw e1;
    const date = d?.[0]?.base_date;
    if (!date) { el.innerHTML = _slMsg('주도 업종 계산을 준비하고 있습니다 (평일 18:50 갱신)'); return; }

    const { data: rows, error } = await sb.from('leading_sectors').select('*').eq('base_date', date);
    if (error) throw error;
    SL.rows = rows || [];
    SL.date = date;
    SL.ext = SL.rows.some(r => r.tv_now != null);
    SL.rsOn = SL.rows.some(r => r.rs != null);
    await Promise.all([_slLoadOsc(), _slLoadMkt(), _slLoadIdx()]);
    _renderSectorLead();
  } catch (e) {
    console.warn('[주도업종]', e);
    el.innerHTML = _slMsg('주도 업종을 불러오지 못했습니다');
  }
}

// 업종 수급 오실레이터 — 최신일 전 업종·시장. 표가 없으면(sql/sector_flow.sql 전) 열만 비운다
async function _slLoadOsc() {
  SL.osc = null;
  try {
    const { data: d, error } = await sb.from('sector_flow_osc').select('base_date')
      .order('base_date', { ascending: false }).limit(1);
    if (error || !d?.[0]) return;
    const { data: rows, error: e2 } = await sb.from('sector_flow_osc')
      .select('mid_code,market,osc,pct,gauge,stage,cover').eq('base_date', d[0].base_date);
    if (e2) return;
    SL.osc = {};
    (rows || []).forEach(r => { (SL.osc[r.mid_code] ||= {})[r.market] = r; });
    SL.oscDate = d[0].base_date;
  } catch (e) { console.warn('[업종수급]', e); }
}

// WICS 지수의 최신일 등락. FnGuide가 당일 지수를 저녁 7시 넘어 올려서 18:50 판정(leading_sectors.ret_1d)에는
// 늘 전 거래일 값이 들어간다 — 예전엔 그 값을 '오늘'이라고 적었다(12-24). 지수 표에서 값과 날짜를 함께 읽어 날짜로 적는다
async function _slLoadIdx() {
  SL.idx = null;
  try {
    const n = SL.rows.length || 28;
    const { data, error } = await sb.from('wics_index_daily').select('base_date,mid_code,close_idx')
      .order('base_date', { ascending: false }).order('mid_code').limit(n * 2);
    if (error || !data?.length) return;
    const by = {};
    data.forEach(r => { (by[r.base_date] ||= {})[r.mid_code] = Number(r.close_idx); });
    const [d1, d0] = Object.keys(by).sort().reverse();
    if (!d0) return;
    const chg = {};
    Object.entries(by[d1]).forEach(([c, v]) => { if (by[d0][c]) chg[c] = (v / by[d0][c] - 1) * 100; });
    SL.idx = { d: d1, chg };
  } catch (e) { console.warn('[업종지수]', e); }
}
const _slMD = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

// 업종 쏠림지수·국면 — 최근 60거래일(스파크라인·방향). 표가 없으면(sql/sector_board.sql 전) 줄만 뺀다
async function _slLoadMkt() {
  SL.mkt = null;
  try {
    const { data, error } = await sb.from('sector_market_daily')
      .select('base_date,osc,corr30,breadth,n_above,n_sectors,regime,top5')
      .order('base_date', { ascending: false }).limit(60);
    if (error || !data?.length) return;
    SL.mkt = data.reverse();
  } catch (e) { console.warn('[업종쏠림]', e); }
}

// 국면 구간 — 120일선 위 업종 비율 30·40·60% (원본 전략 v2.1)
const _SL_REGIME_BANDS = [['contra', 0, 30], ['recover', 30, 40], ['range', 40, 60], ['trend', 60, 100]];
const _slRegimeOf = f => f >= .6 ? 'trend' : f >= .4 ? 'range' : f >= .3 ? 'recover' : 'contra';

// 카드 머리 왼쪽 — 업종 국면(28칸 띠: 업종 하나 = 한 칸, 120일선 위 업종만 채움) · 업종 쏠림지수
function _slContextHTML(nameOf) {
  const rows = (SL.mkt || []).filter(r => r.osc != null);
  if (!rows.length) return '';
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  const up = prev && last.osc > prev.osc;
  const spColor = up ? '#f59e0b' : '#2AABEE';
  const sign = v => (v >= 0 ? '+' : '') + Number(v).toFixed(2);
  const spTip = '원본 「특정업종 쏠림지수 국내」: 매일 업종 등락률 1~5위 합 − 나머지 합을 누적한 선의 MACD − 시그널. '
    + '선이 오르면 특정 업종으로 자금이 쏠리는 것, 내리면 여러 업종이 돌아가며 오르는 장(수익 내기 쉬운 장). '
    + '지나치게 내려가면 다시 특정 업종 쏠림 가능성을, 시장이 빠지는데 일부 업종만 버텨도 오른다.'
    + (last.corr30 != null ? ` 업종·시장(코스피200 동일가중) 30일 상관 평균 ${Number(last.corr30).toFixed(2)}.` : '');
  const top = (last.top5 || []).map(c => nameOf[c] || c).join(', ');
  const rg = _SL_REGIME[last.regime];
  const n = last.n_sectors || 0, k = last.n_above || 0;
  const regime = rg && n ? `
    <div class="sl-ctx-blk" title="${escAttr(rg.tip + ' (원본 「업종지수 활용한 추세 및 비추세 전략」, 구간 30·40·60%)')}">
      <div class="sl-ctx-h">업종 국면 <span data-asof="${escAttr(last.base_date)}">${last.base_date} 기준</span></div>
      <div class="sl-ctx-main"><b style="color:${rg.color}">${rg.label}</b>
        <span>120일선 위 업종 <b>${k}</b>/${n} (${Math.round(k / n * 100)}%)</span></div>
      <div class="sl-cells">${Array.from({ length: n }, (_, i) =>
        `<i class="${i < k ? 'on' : ''}" style="background:${_SL_REGIME[_slRegimeOf((i + .5) / n)].color}"></i>`).join('')}</div>
      <div class="sl-bands">${_SL_REGIME_BANDS.map(([key, lo, hi]) =>
        `<span class="${key === last.regime ? 'on' : ''}" style="flex:${hi - lo}${key === last.regime ? `;color:${_SL_REGIME[key].color}` : ''}"><small>${lo}%</small>${_SL_REGIME[key].label}</span>`).join('')}</div>
    </div>` : '';
  return `${regime}
    <div class="sl-ctx-blk" title="${escAttr(spTip)}">
      <div class="sl-ctx-h">업종 쏠림지수 <span>최근 ${rows.length}거래일</span></div>
      <div class="sl-ctx-main"><b style="color:${spColor}">${sign(last.osc)} ${up ? '↑' : '↓'}</b>
        <span>${up ? '특정 업종으로 쏠리는 중' : '여러 업종이 돌아가며 오르는 중'}</span></div>
      <div class="sl-ctx-spark">${_slSparkSvg(rows.map(r => Number(r.osc)), spColor, 240, 34, true)}</div>
      ${top ? `<div class="sl-ctx-note">${_slMD(last.base_date)} 등락 상위 5: ${escapeHtml(top)}</div>` : ''}
    </div>`;
}

// 순위 사다리 — 왼쪽 모멘텀 상위, 오른쪽 매수 상위. 양쪽에 다 있는 업종은 선으로 잇는다:
// 금색 = 주도, 점선 = 상대강도가 70 미만이라 빠진 업종(아래 줄에 이름과 값).
// 선은 그린 뒤 줄 높이를 재서 _slDrawLadder가 넣는다(글자 크기 설정에 따라 줄 높이가 바뀜)
function _slLadderHTML(topM, topB, nameBtn) {
  const idxB = new Map(topB.map((r, j) => [r.mid_code, j]));
  const both = topM.filter(r => idxB.has(r.mid_code)), weak = both.filter(r => !r.leading);
  const links = both.map(r => `${topM.indexOf(r)}-${idxB.get(r.mid_code)}${r.leading ? '' : '-w'}`);
  const nLead = both.length - weak.length;
  const row = (r, rank, side) => {
    const name = `<span class="sl-lad-name">${nameBtn(r)}</span>`, rk = `<span class="sl-lad-rk">${rank}</span>`;
    return `<div class="sl-lad-row${r.leading ? ' lead' : ''}">${side === 'L' ? name + rk : rk + name}</div>`;
  };
  return `
    <div class="sl-lad">
      <div class="sl-lad-head">
        <div title="${escAttr(_SL_TAG.mom.tip)}"><b style="color:${_SL_TAG.mom.color}">모멘텀 상위 ${topM.length}</b><small>6개월 수익률 ÷ 하방 표준편차</small></div>
        <div class="mid" title="${escAttr(_SL_TAG.lead.tip)}" style="color:${nLead ? _SL_TAG.lead.color : 'var(--text3)'}">${nLead ? `주도 ${nLead}` : '주도 없음'}</div>
        <div title="${escAttr(_SL_TAG.buy.tip)}"><b style="color:${_SL_TAG.buy.color}">매수 상위 ${topB.length}</b><small>기관·외국인, 5거래일</small></div>
      </div>
      <div class="sl-lad-body">
        <div class="sl-lad-col L">${topM.map(r => row(r, r.mom_rank, 'L')).join('')}</div>
        <svg class="sl-lad-links" data-n="${Math.max(topM.length, topB.length)}" data-links="${links.join(',')}" preserveAspectRatio="none" aria-hidden="true"></svg>
        <div class="sl-lad-col R">${topB.map(r => row(r, r.buy_rank, 'R')).join('')}</div>
      </div>
      ${weak.length ? `<div class="sl-ctx-note" style="text-align:center">점선은 상대강도가 ${_SL_RS} 미만이라 빠진 업종입니다: ${
        weak.map(r => escapeHtml(r.name) + (r.rs != null ? ` ${rsNum(r.rs)}` : '')).join(', ')}</div>` : ''}
      ${nLead ? '' : '<div class="sl-ctx-note" style="text-align:center">주도 업종이 없는 날입니다. 두 목록을 따로 보세요.</div>'}
    </div>`;
}

function _slDrawLadder(el) {
  const svg = el.querySelector('.sl-lad-links'), row = el.querySelector('.sl-lad-row');
  const h = row ? row.offsetHeight : 0;
  if (!svg || !h) return;
  const H = (+svg.dataset.n || 0) * h;
  svg.setAttribute('viewBox', `0 0 100 ${H}`);
  svg.style.height = `${H}px`;
  svg.innerHTML = (svg.dataset.links || '').split(',').filter(Boolean).map(p => {
    const [i, j, w] = p.split('-'), y1 = (+i + .5) * h, y2 = (+j + .5) * h;
    return `<path${w ? ' class="weak"' : ''} d="M0 ${y1} C50 ${y1} 50 ${y2} 100 ${y2}"/>`;
  }).join('');
}

// 가로로 밀어도 '구분·업종' 두 열이 남게 — 두 번째 열의 고정 위치 = 첫 열 폭
function _slStickCols(el) {
  const tbl = el.querySelector('.sl-tbl'), th = tbl?.querySelector('th');
  if (th) tbl.style.setProperty('--sl-c1', `${th.offsetWidth}px`);
}

const _SL_MKT = { ALL: '합산', KOSPI: '코스피', KOSDAQ: '코스닥' };

function _slGauge(mid, mkt = 'ALL') {
  const o = SL.osc?.[mid]?.[mkt];
  return o?.gauge ? { o, gg: flowGauge(o.gauge) } : null;
}

const _slMsg = msg =>
  `<div style="padding:1.5rem 1rem;text-align:center;color:var(--text2);font-size:calc(13px*var(--m-body))">${escapeHtml(msg)}</div>`;

// zero = 0선(점선)도 긋는다 — 쏠림지수처럼 0 위아래가 뜻이 있는 값. 넓은 것은 칸 폭에 맞춰 늘어난다
function _slSparkSvg(vals, color, W = 72, H = 20, zero = false) {
  if (!Array.isArray(vals) || vals.length < 2) return '<span style="color:var(--text3)">—</span>';
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const rg = (hi - lo) || 1, y = v => (H - 1 - (v - lo) / rg * (H - 2)).toFixed(1);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * W).toFixed(1)},${y(v)}`).join(' ');
  const size = zero ? `width="100%" height="${H}" preserveAspectRatio="none"` : `width="${W}" height="${H}"`;
  return `<svg viewBox="0 0 ${W} ${H}" ${size} style="display:block" xmlns="http://www.w3.org/2000/svg">`
    + (zero ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(168,173,196,.45)" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>` : '')
    + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="${zero ? 1.6 : 1.3}"${zero ? ' vector-effect="non-scaling-stroke"' : ''}/></svg>`;
}

function _slTag(r) {
  const m = r.mom_rank != null && r.mom_rank <= _SL_TOP, b = r.buy_rank != null && r.buy_rank <= _SL_TOP;
  return r.leading ? 'lead' : m && b ? 'weak' : m ? 'mom' : b ? 'buy' : null;
}

function _renderSectorLead() {
  const el = document.getElementById('sl-body');
  if (!el || !SL.rows) return;
  const rows = SL.rows;
  rows.forEach(r => { r._tag = _slTag(r); });
  const nM = rows[0]?.n_sectors || rows.length;
  const nB = rows.filter(r => r.buy_rank != null).length;

  const dEl = document.getElementById('sl-date');
  if (dEl) { dEl.textContent = `판정 ${SL.date}`; markAsOf(dEl, SL.date); }
  const btn = document.getElementById('sl-all-btn');
  if (btn) { btn.classList.toggle('active', SL.showAll); btn.textContent = SL.showAll ? '상위만' : `전체 업종 ${rows.length}`; }

  // 오늘 한 줄 (investment.js) — 모멘텀 1위 주도 업종 이름 + 나머지 개수(WICS 이름이 길어 하나만), 없으면 '없음'
  if (typeof invSum === 'function') {
    const leads = rows.filter(r => r.leading).sort((a, b) => (a.mom_rank ?? 99) - (b.mom_rank ?? 99));
    invSum('lead', { label: '주도 업종', to: 'sl-card',
      html: leads.length ? secNameHTML(leads[0].name)
        + (leads.length > 1 ? ` <small>외 ${leads.length - 1}</small>` : '') : '<span class="inv-sum-none">없음</span>' });
  }

  const topM  = rows.filter(r => r.mom_rank != null && r.mom_rank <= _SL_TOP).sort((a, b) => a.mom_rank - b.mom_rank);
  const topB  = rows.filter(r => r.buy_rank != null && r.buy_rank <= _SL_TOP).sort((a, b) => a.buy_rank - b.buy_rank);
  const nameBtn = r => `<span style="cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px" `
    + `onclick="goSectorStocks('${escJsStr(r.name)}')" title="기업분석 표에서 이 업종 종목 보기">${secNameHTML(r.name)}</span>`;
  const nameOf = Object.fromEntries(rows.map(r => [r.mid_code, r.name]));
  rows.forEach(r => {
    r._d1   = SL.idx ? SL.idx.chg[r.mid_code] ?? null : r.ret_1d;
    r._tv5  = r.tv_now != null && r.tv_avg5 ? r.tv_now / r.tv_avg5 - 1 : null;
    r._buy5 = r.buy3_now != null && r.buy3_avg5 ? r.buy3_now / r.buy3_avg5 - 1 : null;
  });
  const ctx = _slContextHTML(nameOf);
  const summary = `<div class="sl-top${ctx ? '' : ' solo'}">${ctx ? `<div class="sl-ctx">${ctx}</div>` : ''}${_slLadderHTML(topM, topB, nameBtn)}</div>`;

  const rsCell = v => v == null ? '—' : `<span style="color:var(${v >= _SL_RS ? '--text1' : '--text3'});font-weight:${v >= _SL_RS ? 700 : 400}">${rsNum(v).toFixed(1)}</span>`;

  // 표 — 기본은 주도·모멘텀·매수 상위만, '전체 업종'이면 전부
  const list = (SL.showAll ? rows.slice() : rows.filter(r => r._tag)).sort(_slCmp);
  const th = (key, label, tip, align = 'right', cls = '') =>
    `<th${cls ? ` class="${cls}"` : ''} onclick="sortSl('${key}')" title="${escAttr(tip || '')}" style="cursor:pointer;text-align:${align};padding:6px 8px;white-space:nowrap;font-weight:600;color:var(--text2);font-size:calc(11px*var(--m-label))">${label}${SL.sortCol === key ? (SL.sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  // attrs = title·data-l 같은 속성(예전엔 extra 자리에 넣어 style 안에 들어가 툴팁이 안 떴다).
  // cls의 sl-c-* = 휴대폰 두 줄 카드에 보일 칸(style.css), data-l = 카드에서 값 앞에 붙는 이름
  const td = (html, align = 'right', extra = '', cls = '', attrs = '') =>
    `<td${cls ? ` class="${cls}"` : ''}${attrs ? ' ' + attrs : ''} style="padding:5px 8px;text-align:${align};white-space:nowrap;${extra}">${html}</td>`;
  const pct = (v, d = 1) => v == null ? '—' : `${v >= 0 ? '+' : ''}${Number(v).toFixed(d)}%`;
  const ma = v => v ? '<span style="color:var(--text1)">●</span>' : '<span style="color:var(--text3)">○</span>';
  const body = list.map(r => {
    const t = r._tag ? _SL_TAG[r._tag] : null;
    return `<tr class="${r.leading ? 'sl-lead' : ''}" style="border-top:1px solid var(--border)">
      ${td(t ? `<span class="tag-q${r.leading ? ' on' : ''}" title="${escAttr(t.tip)}">${t.txt}</span>` : '', 'center', '', 'sl-sk1 sl-c-tag')}
      ${td(nameBtn(r), 'left', 'font-weight:600;color:var(--text1)', 'sl-sk2 sl-c-name')}
      ${SL.ext ? td(`<span style="color:${chgColor(r._d1)}">${pct(r._d1, 2)}</span>`, 'right', '', 'sl-c-d1', SL.idx ? `data-l="${_slMD(SL.idx.d)}"` : '') : ''}
      ${td(_slSparkSvg(r.spark, chgColor(r.ret_6m)), 'center', '', 'sl-c-spark')}
      ${td(`<span style="color:${chgColor(r.ret_6m)}">${pct(r.ret_6m)}</span>`, 'right', '', 'sl-c-6m', 'data-l="6개월"')}
      ${td(r.mom_rank != null ? `${r.mom_rank}<span style="color:var(--text3)">/${nM}</span>` : '—', 'right', '', 'sl-c-mom',
           `data-l="모멘텀" title="${escAttr(`수익률 ÷ 하방 표준편차 = ${r.score ?? '—'} (하방 표준편차 ${r.down_dev ?? '—'}%)`)}"`)}
      ${td(r.buy_rank != null ? `${r.buy_rank}<span style="color:var(--text3)">/${nB}</span>` : '—', 'right', '', 'sl-c-buy', 'data-l="매수"')}
      ${SL.rsOn ? td(rsCell(r.rs)) : ''}
      ${SL.ext ? td(_slTvCell(r), 'right', '', '', `title="${escAttr(_slTvTip(r))}"`) : ''}
      ${SL.ext ? td(_slBuyCell(r), 'right', '', '', `title="${escAttr(_slBuyTip(r))}"`) : ''}
      ${td(`${ma(r.above_ma11)} ${ma(r.above_ma20)} ${ma(r.above_ma50)}`, 'center')}
      ${td(r.flow_pos_days != null ? `${r.flow_pos_days}<span style="color:var(--text3)">/${r.flow_days ?? 20}일</span>` : '—')}
      ${td(r.newhigh_5d ?? 0)}
      ${SL.osc ? td(_slFlowCell(r), 'left', '', 'sl-c-flow') : ''}
      ${td(`${r.n_empty ?? '—'}<span style="color:var(--text3)"> · </span><span style="color:var(--text)">${r.n_start ?? '—'}</span>`, 'right', '', '', 'title="빈집 종목 · 이제 시작 종목"')}
      ${td(r.n_stocks ?? '—', 'right', 'color:var(--text3)')}
    </tr>${SL.open === r.mid_code ? _slOscRow(r) : ''}`;
  }).join('');

  SL.ncol = 11 + (SL.osc ? 1 : 0) + (SL.ext ? 3 : 0) + (SL.rsOn ? 1 : 0);
  el.innerHTML = summary + (typeof invFoldBtn === 'function' ? invFoldBtn('sl', '업종 표 · 6개월 추이') : '') + `
    <div class="inv-more" style="overflow-x:auto;border-top:1px solid var(--border)">
      <table class="sl-tbl" style="width:100%;min-width:${760 + (SL.osc ? 120 : 0) + (SL.ext ? 200 : 0) + (SL.rsOn ? 70 : 0)}px;border-collapse:collapse;font-size:calc(12px*var(--m-sub))">
        <thead><tr>
          ${th('lead', '구분', `주도 = 모멘텀 상위 ${_SL_TOP} ∩ 매수 상위 ${_SL_TOP} ∩ 상대강도 ${_SL_RS} 이상`, 'center', 'sl-sk1')}
          ${th('name', '업종', 'WICS 중분류 — 누르면 기업분석 표에서 이 업종 종목', 'left', 'sl-sk2')}
          ${SL.ext ? th('_d1', SL.idx ? `${_slMD(SL.idx.d)} 등락` : '지수 등락', `WICS 중분류 지수${SL.idx ? ` ${SL.idx.d}` : ''} 전 거래일 대비 — FnGuide가 당일 지수를 저녁 늦게 올려 판정일보다 하루 앞선 날의 값일 때가 많다`) : ''}
          <th style="padding:6px 8px;font-weight:600;color:var(--text2);font-size:calc(11px*var(--m-label))">6개월 추이</th>
          ${th('ret_6m', '6개월', 'FnGuide WICS 중분류 지수 6개월 수익률')}
          ${th('mom_rank', '모멘텀', '최근 126거래일 하루 평균 수익률 ÷ 내린 날의 표준편차 순위')}
          ${th('buy_rank', '매수', '기관(사모·투신·연금)과 외국인이 그날 가장 많이 산 50종목에 이 업종 종목이 몇 개 드는지, 최근 5거래일 합의 순위')}
          ${SL.rsOn ? th('rs', '상대강도', `업종 지수가 코스피와 견주어 최근 126거래일 평균보다 얼마나 센지(0~100, 50이 평균 수준). ${_SL_RS} 이상이어야 주도 업종`) : ''}
          ${SL.ext ? th('_tv5', '거래대금', '관심도 — 판정일 업종 거래대금이 최근 5거래일 평균보다 얼마나 많은가 (아래 작은 글씨: 20일 평균 대비). 원본 「외국인기관수급오실레이터 (업종)」 업종비중 시트') : ''}
          ${SL.ext ? th('_buy5', '연·사·투', '관심도 — 연기금·사모·투신 매수대금 합(원본 \'1일 유동성 투여\')과 최근 5거래일 평균 대비. KIS가 전일까지만 줘 하루 늦다(원본도 전일 값)') : ''}
          <th title="지수가 11일선 · 20일선 · 50일선(10주선) 위면 ●" style="padding:6px 8px;font-weight:600;color:var(--text2);font-size:calc(11px*var(--m-label))">11·20·50일선</th>
          ${th('flow_pos_days', '순매수일', '참고 — 최근 20거래일 중 업종 전체 기관+외국인이 순매수한 날')}
          ${th('newhigh_5d', '신고가', '최근 5거래일 52주 신고가 종목 수 (군집)')}
          ${SL.osc ? th('fstage', '업종 수급', '업종 수급 오실레이터(외국인+기관 5일 순매수 ÷ 시가총액의 MACD − 시그널)의 최근 60거래일 안 위치 P(원본 1400종목 퍼센타일 가로바, 정렬도 P) + 단계 이름(가로바 구간 기준) — 원본 「외국인기관수급오실레이터 (업종)」. 누르면 차트', 'left') : ''}
          ${th('n_empty', '빈집·시작', '이 업종에서 수급 빈집(수급 위치 P25 미만 — 현재 오실레이터가 최근 60거래일 하위 25%)인 종목 수 · 수급 단계 \'이제 시작\' 종목 수')}
          ${th('n_stocks', '종목', '업종 종목 수')}
        </tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    <div class="inv-more" style="padding:7px 12px;border-top:1px solid var(--border)">${noteFold('sl-src', '고르는 방법·출처', `
      출처: 유튜브 <b>태린이아빠</b> 2026-09-19·09-25 영상. 국내 주도 업종은 6개월 수익률을 하방 표준편차로 나눈 값이 센 업종과,
      장 마감 후 기관·외국인 수급을 쪼개 보아 꾸준히 매수가 들어오는 업종의 교집합으로 고른다.
      '매수'는 그날 매수대금으로 만든 목록 셋(기관 시가총액 대비, 기관 금액, 외국인 금액)의 상위 50종목이 어느 업종에 많은지를 최근 5거래일 더한 순위다.
      목록과 50위는 원본, 5거래일을 더해 순위를 매기는 것은 눈으로 견주던 일을 숫자로 옮긴 것이다. 기관 매수대금은 하루 늦게 나와 보통 판정일 바로 앞 거래일까지 센다.
      여기에 업종 지수가 코스피와 견주어 센지(상대강도 ${_SL_RS} 이상)도 본다. 원본의 주도 업종 조건에는 없는 것을 더한 것이고,
      ${_SL_RS}과 재는 기간 126거래일은 원본의 업종 ETF 코드에서 빌린 값이다.
      업종은 WICS 중분류, 지수는 FnGuide WICS 지수이며, 상위 ${_SL_TOP}은 원본에 수치가 없어 정한 값이다.
      당일 지수는 저녁 늦게 올라와서, 지수로 재는 칸(등락·6개월·모멘텀·상대강도·이동평균선)은 보통 판정일 바로 앞 거래일까지의 값이다.
      ${SL.osc ? `'업종 수급'은 같은 채널의 「외국인기관수급오실레이터 (업종)」을 WICS 중분류로 옮긴 것이다 (${SL.oscDate} 기준, 표는 코스피+코스닥 합산).` : ''}
      ${SL.mkt ? `업종 쏠림지수는 「특정업종 쏠림지수 국내」, 업종 국면은 「업종지수 활용한 추세 및 비추세 전략」을 WI26 대신 WICS 중분류 28개로 계산한 것이다.` : ''}`)}
    </div>`;
  _slDrawLadder(el);
  _slStickCols(el);
  syncAsOf();   // 업종 국면 날짜(data-asof) — 페이지 기준일과 같으면 숨김
  if (SL.open) _slRenderOscChart();
}

// 관심도 칸 — 평균 대비 %(굵게 = 30% 이상 증가). 원본은 '최근일 − 평균'(억원)을 본다 → 툴팁에 금액 차
const _slRatio = (v, strong = 0.3) => v == null ? '—'
  : `<span style="color:${v >= 0 ? 'var(--text1)' : 'var(--text3)'};font-weight:${v >= strong ? 700 : 400}">${v >= 0 ? '+' : ''}${(v * 100).toFixed(0)}%</span>`;

function _slTvCell(r) {
  const r20 = r.tv_now != null && r.tv_avg20 ? r.tv_now / r.tv_avg20 - 1 : null;
  return `${_slRatio(r._tv5)}<div class="t-faint">20일 ${r20 == null ? '—' : (r20 >= 0 ? '+' : '') + (r20 * 100).toFixed(0) + '%'}</div>`;
}
function _slTvTip(r) {
  if (r.tv_now == null) return '';
  const d = (a, b) => b == null ? '—' : `${a - b >= 0 ? '+' : '−'}${fmtTV(Math.abs(a - b))}`;
  return `거래대금 ${fmtTV(r.tv_now)} · 5일 평균 ${r.tv_avg5 != null ? fmtTV(r.tv_avg5) : '—'} (${d(r.tv_now, r.tv_avg5)}) · 20일 평균 ${r.tv_avg20 != null ? fmtTV(r.tv_avg20) : '—'} (${d(r.tv_now, r.tv_avg20)})`;
}
function _slBuyCell(r) {
  if (r.buy3_now == null) return '—';
  return `${fmtTV(r.buy3_now)}<div style="font-size:calc(11px*var(--m-label))">${_slRatio(r._buy5)}</div>`;
}
function _slBuyTip(r) {
  if (r.buy3_now == null) return '';
  return `연기금·사모·투신 매수대금 ${fmtTV(r.buy3_now)} (${r.buy_date} 하루) · 최근 5거래일 평균 ${r.buy3_avg5 != null ? fmtTV(r.buy3_avg5) : '—'}`;
}

// 표의 '업종 수급' 칸 — 수급 위치 막대·P + 단계, 누르면 차트
function _slFlowCell(r) {
  const g = _slGauge(r.mid_code);
  if (!g?.gg) return '<span style="color:var(--text3)">—</span>';
  return `<span onclick="toggleSlOsc('${escJsStr(r.mid_code)}')" style="cursor:pointer;white-space:nowrap" `
    + `title="${escAttr(flowGaugeTip(g.o.gauge, g.gg) + ' — 누르면 차트')}">${flowBadge(g.o.gauge, g.gg)}</span>`;
}

// 펼친 행 — 시장 전환 + 차트 캔버스 + 원본 '그래프뽑기' 칸 표
function _slOscRow(r) {
  const chips = Object.entries(_SL_MKT).map(([k, lbl]) => {
    const g = _slGauge(r.mid_code, k);
    const pos = g ? flowPos(g.o.gauge) : null;
    const st = g?.gg ? `${pos ? ` P${Math.round(pos.p)}` : ''} <span style="${flowStageCss(g.gg)}">${g.gg.label}</span>` : '';
    return `<button class="chip chip-sm ${SL.oscMkt === k ? 'active' : ''}" onclick="setSlOscMkt('${k}')">${lbl}${st}</button>`;
  }).join('');
  return `<tr class="sl-osc-tr"><td colspan="${SL.ncol}" style="padding:8px 12px 12px;background:var(--bg2);border-top:1px solid var(--border)">
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px">
      <b style="color:var(--text1);font-size:calc(12px*var(--m-sub))">${escapeHtml(r.name)} · 업종 수급 오실레이터</b>
      <span style="display:flex;gap:4px;flex-wrap:wrap">${chips}</span>
      <span id="sl-osc-info" style="margin-left:auto;color:var(--text2);font-size:calc(11px*var(--m-label))"></span>
    </div>
    <div style="position:relative;height:230px"><canvas id="sl-osc-chart" role="img" aria-label="업종 쏠림지수 최근 60거래일 추이 차트"></canvas></div>
    <div id="sl-osc-pos" style="margin-top:8px"></div>
    <div id="sl-osc-levels" style="margin-top:6px;font-size:calc(11px*var(--m-label));color:var(--text2);line-height:1.6"></div>
  </td></tr>`;
}

function toggleSlOsc(mid) {
  SL.open = SL.open === mid ? null : mid;
  _renderSectorLead();
}

function setSlOscMkt(m) {
  SL.oscMkt = m;
  _renderSectorLead();
}

// 업종 수급 오실레이터 그림 — 원본 「업종_시가총액_오실레이터」(2026-10-28): 업종 시가총액 선(좌) + 오실레이터 선(우, 빨강).
// 주도 업종 카드 펼침과 DISCOVER '업종 수급'(sector-osc.js) 페이지가 함께 쓴다.
// rows: sector_flow_osc 행(base_date 오름차순, osc 있는 것) · cap: {날짜: 시가총액(원)} 또는 null(시가총액 선 없음) · 0선은 늘 그림 · small: 작은 그림
function slOscChart(canvas, rows, cap, small = false) {
  const t = chartTheme();
  // 오실레이터 = 0 위 빨강 · 아래 파랑(12-24, 잠깐 보기 창 막대와 같은 뜻. 원본은 늘 빨간 선). 화면 색을 바꾸면 _recolorCharts가 sign을 고침
  const sign = { up: t.up, down: t.down }, signC = v => v >= 0 ? sign.up : sign.down;
  const labels = rows.map(r => r.base_date);
  const datasets = [];
  if (cap) datasets.push({ type: 'line', label: '시가총액', data: labels.map(d => cap[d] ? cap[d] / 1e12 : null), yAxisID: 'y',
    borderColor: t.body, borderWidth: 1.5, pointRadius: 0, tension: 0.2, spanGaps: true, order: 1 });
  datasets.push({ type: 'line', label: '0', data: labels.map(() => 0), yAxisID: 'y1',   // 0선 — 시가총액 선이 있을 때도(12-23, 0 위인지가 핵심)
    borderColor: t.tick, borderWidth: 1, borderDash: [3, 3], pointRadius: 0, order: 2 });
  datasets.push({ type: 'line', label: '오실레이터', data: rows.map(r => r.osc), yAxisID: 'y1',
    sign, borderColor: sign.up, segment: { borderColor: c => signC((c.p0.parsed.y + c.p1.parsed.y) / 2) },
    pointBorderColor: c => signC(c.parsed?.y), pointBackgroundColor: c => signC(c.parsed?.y),   // 말풍선 네모 색
    borderWidth: small ? 1.3 : 1.6, pointRadius: 0, tension: 0.2, order: 0 });
  return new Chart(canvas.getContext('2d'), {
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: small ? false : undefined,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: it => it.dataset.label !== '0',
          callbacks: { label: ctx => ctx.dataset.yAxisID === 'y'
            ? `시가총액 ${ctx.parsed.y?.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}조`
            : `오실레이터 ${ctx.parsed.y >= 0 ? '+' : ''}${ctx.parsed.y?.toFixed(4)}%` },
        },
      },
      scales: {
        x:  { ticks: { color: t.tick, callback: dateTick(labels), maxTicksLimit: small ? 3 : 6, maxRotation: 0, font: { size: small ? 9 : 10 } }, grid: { color: t.grid, display: !small } },
        y:  { display: !!cap, position: 'left', ticks: { color: t.body, maxTicksLimit: 5, font: { size: 10 }, callback: v => v.toLocaleString() + '조' },
              grid: { drawOnChartArea: false } },
        y1: { position: 'right', ticks: { color: t.tick, maxTicksLimit: small ? 3 : 5, font: { size: small ? 9 : 10 }, callback: v => v.toFixed(small ? 2 : 3) + '%' },
              grid: { color: t.grid } },
      },
    },
  });
}

// 주도 업종 카드 — 펼친 업종의 그림 + '최근 OSC', 아래에 수급 위치 가로바(종목 퍼센타일 파일과 같은 계산). 칸은 아래 글줄로만
async function _slRenderOscChart() {
  const mid = SL.open, mkt = SL.oscMkt;
  if (!mid || !document.getElementById('sl-osc-chart')) return;
  if (SL.chart) { SL.chart.destroy(); SL.chart = null; }
  const info = document.getElementById('sl-osc-info');
  try {
    const qo = sb.from('sector_flow_osc').select('base_date,osc,gauge,pct')
      .eq('mid_code', mid).eq('market', mkt).order('base_date').limit(1000);
    let qd = sb.from('sector_flow_daily').select('base_date,cap')
      .like('wics_code', `${mid}%`).order('base_date').limit(5000);
    if (mkt !== 'ALL') qd = qd.eq('market', mkt);
    const [{ data: orows, error: e1 }, { data: drows, error: e2 }] = await Promise.all([qo, qd]);
    if (e1 || e2) throw (e1 || e2);
    const canvas = document.getElementById('sl-osc-chart');
    if (SL.open !== mid || SL.oscMkt !== mkt || !canvas) return;   // 그새 바뀜
    const cap = {};
    (drows || []).forEach(r => { cap[r.base_date] = (cap[r.base_date] || 0) + (r.cap || 0); });
    const rows = (orows || []).filter(r => r.osc != null);
    if (!rows.length) { if (info) info.textContent = '이력이 아직 없습니다'; return; }
    const last = rows[rows.length - 1];
    const lv = last.gauge?.lv || [];
    SL.chart = slOscChart(canvas, rows, cap);
    const f = v => (v >= 0 ? '+' : '') + v.toFixed(4) + '%';
    if (info) info.innerHTML = `<span style="color:var(--text1)">— 시가총액</span> · <span style="color:var(--up)">—</span><span style="color:var(--down)">—</span> 오실레이터(0 위·아래)`
      + ` · ${last.base_date} 최근 OSC <b style="color:${chgColor(last.osc)}">${f(last.osc)}</b>`;
    // 수급 위치 — 백엔드 값(gauge.p), 없으면 받은 이력으로 같은 계산
    const pos = flowPos(last.gauge) || flowPos(flowPosOf(rows.map(r => r.osc)));
    const posEl = document.getElementById('sl-osc-pos');
    if (posEl) posEl.innerHTML = flowPosBlock(pos);
    const g = last.gauge ? flowGauge(last.gauge) : null;
    const lvEl = document.getElementById('sl-osc-levels');
    if (lvEl && g) lvEl.innerHTML = `<span style="color:var(--text1)">수급 칸(최근 63거래일)</span> `
      + FLOW_LEVEL_NAMES.map((n, i) => `${n} ${f(lv[i])}${last.gauge.cur >= lv[i] ? '■' : '□'}`).join(' · ')
      + ` · <b style="color:var(--text1)">현재 ${f(last.gauge.cur)}</b>`
      + ` ${flowGaugeBar(g)} <span style="${flowStageCss(g)}">${g.label}</span>`
      + `<br><span style="color:var(--text2)">흰 선 = 업종 시가총액(원본처럼 지수 대신) · 빨강·파랑 선 = 수급 오실레이터(0 위·아래) · 가로바 = 최근 60거래일 안 현재 위치(원본 1400종목 퍼센타일과 같은 계산) · 단계 이름은 가로바 구간 기준(칸은 참고)</span>`;
  } catch (e) {
    console.warn('[업종수급] 차트', e);
    if (info) info.textContent = '차트를 불러오지 못했습니다';
  }
}

function _slCmp(a, b) {
  const k = SL.sortCol, dir = SL.sortDir;
  const ord = { lead: 0, weak: 1, mom: 2, buy: 3 };
  if (k === 'lead') {
    const x = a._tag ? ord[a._tag] : 9, y = b._tag ? ord[b._tag] : 9;
    return (x - y) * dir || ((a.mom_rank ?? 999) + (a.buy_rank ?? 999)) - ((b.mom_rank ?? 999) + (b.buy_rank ?? 999));
  }
  if (k === 'name') return (a.name || '').localeCompare(b.name || '', 'ko') * dir;
  if (k === 'fstage') {   // 수급 위치 P 낮은(빈) 쪽부터. 위치가 없으면 이제 시작 → … → 꺾임, 같은 단계면 칸 수 적은 쪽
    const oa = _slGauge(a.mid_code), ob = _slGauge(b.mid_code);
    if (!oa?.gg || !ob?.gg) return oa?.gg ? -1 : ob?.gg ? 1 : 0;
    const pa = flowPos(oa.o.gauge), pb = flowPos(ob.o.gauge);
    if (pa && pb) return (pa.p - pb.p) * dir;
    return ((ob.gg.prio - oa.gg.prio) || (oa.gg.fill - ob.gg.fill)) * dir;
  }
  const va = a[k], vb = b[k];
  if (va == null && vb == null) return 0;
  if (va == null) return 1;
  if (vb == null) return -1;
  // 순위 컬럼은 작을수록 위, 값 컬럼은 클수록 위가 기본
  const rankCol = ['mom_rank', 'buy_rank'].includes(k);
  return (rankCol ? va - vb : vb - va) * dir;
}

function sortSl(col) {
  if (SL.sortCol === col) SL.sortDir = -SL.sortDir;
  else { SL.sortCol = col; SL.sortDir = 1; }
  _renderSectorLead();
}

function toggleSlAll() {
  SL.showAll = !SL.showAll;
  _renderSectorLead();
}

// 업종 클릭 → 기업분석 표를 그 중분류로 걸러 연다(빈집·수급단계·태린 후보를 바로 본다)
function goSectorStocks(name) {
  if (!name) return;
  FIN.pendingCat = { _wmid: [name] };
  go('financials');
}
