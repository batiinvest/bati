/**
 * sector-lead.js — 오늘의 시황 '주도 업종 · 돈이 몰리는 곳' 카드
 *
 * 태린이아빠 국내 전략 ① 주도 업종 — 2026-09-19 영상 「1년간 미장에서 52주 신고가 전략…업그레이드」
 * 1:30~7:00, 2026-09-25 영상 1:00~1:35.
 *   ① 모멘텀 = 6개월 수익률 ÷ 하방 표준편차 (FnGuide WICS 중분류 지수)
 *   ② 매수   = 기관(시총대비·금액)·외국인(금액) 매수 목록 50위 안에 든 종목 수, 최근 5거래일 합 순위
 *   주도 업종 = ① 상위 10 ∩ ② 상위 10 (WICS 중분류 28개)
 * 계산은 백엔드(collect_leading.py, 평일 18:50)가 하고 leading_sectors에 적는다. 이 카드는 읽기만 한다.
 * 기업분석 표의 '주도 업종' 보드·'빈집' 열과 같은 데이터다.
 *
 * '업종 수급' 열은 12-27에 뺐다 — 원본의 업종 수급은 업종지수 68개 · 세부 업종 34개로 재는데 이 표는 WICS 중분류라 원본에 없는 값이었다.
 *   업종 수급은 '업종 수급' 페이지(sector-osc.js)에 원본 묶음으로 있다. 그 그림 함수 slOscChart는 여기 남아 있다.
 *
 * 09-29 업종 보드 통일(WICS 중분류 28개) — 옛 '산업별 수급동향'(자체 산업 분류·4사분면) 카드를 없애고
 * 태린이아빠 자료로 대체한 줄·열을 이 카드에 모았다.
 *   머리: 업종 국면 — '국내 월 리밸런싱' 화면(kr-monthly.js)과 같은 값을 읽는다: 업종 ETF 26개의 120일선 위 비율로 매달 마지막 거래일에
 *         정한 이번 달 국면과, 최신 종가를 월말로 친 다음 달 예상. 날마다 국면을 매기던 줄은 원본에 없어 12-27에 바꿨다
 *         업종 쏠림지수(「특정업종 쏠림지수 국내」) ← sector_market_daily (collect_sector_market.py)
 *         쏠림지수는 아래 표(WICS 중분류 28개)와 달리 원본의 업종지수 26개로 잰다 — 숫자와 이름이 원본 엑셀과 같다(12-27)
 *         그림 두 장(12-28)도 원본 그대로 — 코스피 · 코스닥마다 지수(왼쪽 눈금) + 쏠림지수 · 상관관계(오른쪽 눈금), 101거래일.
 *         지수는 fear_greed_daily, 코스닥 상관관계는 market_snapshot kind='kosdaq_corr'. 원본 101일과 대조: 지수 차이 0,
 *         쏠림지수 0.0004 · 상관관계 0.0001 · 코스닥 상관관계 0.003 이내
 *         + 순위 사다리(11-08): 왼쪽 모멘텀 상위·오른쪽 매수 상위, 양쪽에 다 있는 업종(= 주도)을 금색 선으로 잇는다
 *   열: 오늘(WICS 지수 등락) · 거래대금·연·사·투(「외국인기관수급오실레이터 (업종)」 업종비중 — 오늘 − 5·20일 평균, 하루 전 산 금액 − 15칸 평균, 억원)
 *       ← leading_sectors 확장 컬럼 (collect_leading.py)
 *
 * 의존: sb, chgColor, escapeHtml, escAttr, escJsStr, loadingHTML, _ICO, fmtTV, chartTheme (config.js), Chart.js
 *       FIN (financials.js — 업종 클릭 시 기업분석 표를 그 중분류로 걸러 연다)
 */

// ── 상태 네임스페이스 (window._* 금지 규약) ─────────────────────────────────
const SL = {
  rows:    null,    // leading_sectors 행 (판정일 1일치)
  date:    null,    // 판정일
  showAll: false,   // 전체 업종 보기
  sortCol: 'lead',  // 정렬 기준
  sortDir: 1,
  idx:     null,    // WICS 지수 최신일 등락 {d: 날짜, chg: {mid_code: %}} — 값과 날짜를 같은 줄에서 읽는다
  mkt:     null,    // sector_market_daily 최근 행들(오름차순) — 쏠림지수 · 상관관계
  kq:      null,    // {날짜: 코스닥 업종끼리의 상관관계}
  px:      null,    // {날짜: {kospi, kosdaq}} — 쏠림지수 그림의 지수 선
  charts:  [],      // 쏠림지수 그림 두 장
  km:      null,    // 국내 월 리밸런싱의 확정·예상 신호 {asof, confirmed, preview} — 업종 국면 줄
  ext:     false,   // leading_sectors 확장 컬럼(오늘·관심도)이 채워져 있나
};

const _SL_CR_DAYS = 101;   // 쏠림지수 그림 기간 — 원본 그림과 같게
const _SL_TOP = 10;   // collect_leading LEAD_MOM_TOP·LEAD_BUY_TOP과 같게 — 바꾸면 둘 다
const _SL_TAG = {
  lead: { txt: '주도',   tip: `모멘텀 상위 ${_SL_TOP} ∩ 매수 상위 ${_SL_TOP} — 태린이아빠 주도 업종` },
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
    await Promise.all([_slLoadMkt(), _slLoadKq(), _slLoadPx(), _slLoadKm(), _slLoadIdx()]);
    _renderSectorLead();
  } catch (e) {
    console.warn('[주도업종]', e);
    el.innerHTML = _slMsg('주도 업종을 불러오지 못했습니다');
  }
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

// 업종 쏠림지수 — 최근 101거래일. 표가 없으면(sql/sector_board.sql 전) 그 자리만 뺀다
async function _slLoadMkt() {
  SL.mkt = null;
  try {
    const { data, error } = await sb.from('sector_market_daily')
      .select('base_date,osc,corr30,top5')
      .order('base_date', { ascending: false }).limit(_SL_CR_DAYS);
    if (error || !data?.length) return;
    SL.mkt = data.reverse();
  } catch (e) { console.warn('[업종쏠림]', e); }
}

// 코스닥 업종끼리의 상관관계 — 원본 '코스닥 30일' 시트(백엔드 kosdaq_corr.py). 없으면 그 선만 뺀다
async function _slLoadKq() {
  SL.kq = null;
  try {
    const { data, error } = await sb.from('market_snapshot').select('dates:payload->dates,corr:payload->corr')
      .eq('kind', 'kosdaq_corr').order('base_date', { ascending: false }).limit(1);
    if (error || !data?.[0]?.corr) return;
    SL.kq = Object.fromEntries(data[0].dates.map((d, i) => [d, data[0].corr[i]]));
  } catch (e) { console.warn('[코스닥 상관]', e); }
}

// 코스피 · 코스닥 종가(피어앤그리드 카드와 같은 표). 쏠림지수보다 먼저 올라와서 며칠 더 받아 날짜로 맞춘다
async function _slLoadPx() {
  SL.px = null;
  try {
    const { data, error } = await sb.from('fear_greed_daily').select('base_date,kospi,kosdaq')
      .order('base_date', { ascending: false }).limit(_SL_CR_DAYS + 9);
    if (error || !data?.length) return;
    SL.px = Object.fromEntries(data.map(r => [r.base_date, r]));
  } catch (e) { console.warn('[쏠림 지수선]', e); }
}

// 업종 국면 — '국내 월 리밸런싱' 화면이 읽는 것과 같은 줄(market_snapshot kr_monthly)에서 확정·예상 신호만
async function _slLoadKm() {
  SL.km = null;
  try {
    const { data, error } = await sb.from('market_snapshot')
      .select('base_date,confirmed:payload->confirmed,preview:payload->preview')
      .eq('kind', 'kr_monthly').order('base_date', { ascending: false }).limit(1);
    if (error || !data?.[0]?.confirmed) return;
    const { base_date: asof, confirmed, preview } = data[0];
    SL.km = { asof, confirmed, preview };
  } catch (e) { console.warn('[업종국면]', e); }
}

// 카드 머리 왼쪽 위 — 이번 달 업종 국면과 다음 달 예상. 비율 띠는 국내 월 화면 것을 그대로 쓴다
// 좁은 칸이라 띠 안에는 이름만 왼쪽에 — 가운데 두면 표시 선이 글자를 가른다
const _SL_ZONES = [[30, 'z0', '역추세'], [10, 'z1', '회복'], [20, 'z2', '비추세'], [40, 'z3', '추세']];
function _slRegimeHTML() {
  const c = SL.km?.confirmed, v = SL.km?.preview;
  const rc = _kmRegime(c?.breadth), rv = _kmRegime(v?.breadth);
  if (!rc) return '';
  const month = ym => ym.split(' ')[1];
  return `
    <div class="sl-ctx-blk">
      <div class="sl-ctx-h sl-ctx-go">업종 국면 <span>매달 마지막 거래일에 정함</span>
        <a class="sth-go" onclick="go('krmonth')">자세히 →</a></div>
      <div class="sl-ctx-main"><span>${month(_kmYM(c.ed || c.sd))}</span><b class="${rc[1]}">${rc[0]}</b>
        ${rv ? `<span class="sl-next">${month(_kmNextYM(v.sd))} 예상</span><b class="${rv[1]}">${rv[0]}</b>` : ''}</div>
      ${_kmBand(c.breadth, v?.breadth, _SL_ZONES)}
      <div class="sl-ctx-note">120일선 위에 있는 업종 ETF의 비율. 30 · 40 · 60%에서 나뉨${rv ? `<span data-asof="${escAttr(SL.km.asof)}"> · 예상은 ${_slMD(SL.km.asof)} 종가 기준</span>` : ''}</div>
    </div>`;
}

// 카드 머리 왼쪽 — 업종 국면(위) · 업종 쏠림지수(아래). 쏠림지수 그림 두 장은 그 아래 넓은 줄(_slCrowdChartsHTML)
function _slContextHTML() {
  return _slRegimeHTML() + _slCrowdHTML();
}

const _slCrowdRows = () => (SL.mkt || []).filter(r => r.osc != null);

function _slCrowdHTML() {
  const rows = _slCrowdRows();
  if (!rows.length) return '';
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  const up = prev && last.osc > prev.osc;
  const spTip = '원본 「특정업종 쏠림지수 국내」: 업종지수 26개의 등락률 1~5위 합 − 나머지 합을 날마다 더한 선의 MACD − 시그널. '
    + '선이 오르면 특정 업종으로 자금이 쏠리는 것, 내리면 여러 업종이 돌아가며 오르는 장(수익 내기 쉬운 장). '
    + '지나치게 내려가면 다시 특정 업종 쏠림 가능성을, 시장이 빠지는데 일부 업종만 버텨도 오른다.';
  const top = (last.top5 || []).join(' · ');   // 이름에 쉼표가 든 업종이 있다(화장품,의류,완구)
  return `
    <div class="sl-ctx-blk" title="${escAttr(spTip)}">
      <div class="sl-ctx-h">업종 쏠림지수 <span>오르면 특정 업종으로 쏠림</span></div>
      <div class="sl-ctx-main"><b>${_slSign2(last.osc)} ${up ? '↑' : '↓'}</b>
        <span>${up ? '특정 업종으로 쏠리는 중' : '여러 업종이 돌아가며 오르는 중'}</span></div>
      ${top ? `<div class="sl-ctx-note">${_slMD(last.base_date)} 등락 상위 5: ${escapeHtml(top)}</div>` : ''}
    </div>`;
}
const _slSign2 = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
const _slPx2 = v => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 쏠림지수 그림 두 장 — 원본 엑셀 첫 시트처럼 코스피 · 코스닥마다 지수 · 쏠림지수 · 상관관계를 겹친다. 쏠림지수는 두 그림이 같은 선이다.
// 상관관계만 다르다 — 코스피 그림은 업종지수 26개 전체('코스피 30일'), 코스닥 그림은 코스닥 업종끼리('코스닥 30일')
const _SL_CR = [
  ['kospi', '코스피', r => r.corr30, 2000],   // 끝 숫자 = 왼쪽 눈금의 시작(원본과 같게). 지수가 더 내려가면 눈금도 내려간다
  ['kosdaq', '코스닥', r => SL.kq?.[r.base_date], 600],
];
const _SL_CR_COLOR = '#d97706';   // 쏠림지수 선 — 어두운 · 밝은 화면 모두 대비 3배 이상
function _slCrowdChartsHTML() {
  const rows = _slCrowdRows();
  if (rows.length < 2) return '';
  const last = rows[rows.length - 1], ln = css => `<i style="border-top:${css}"></i>`;
  const boxes = _SL_CR.map(([k, name, corr]) => {
    const px = SL.px?.[last.base_date]?.[k], c = corr(last);
    return `<div class="sl-cr-box">
      <div class="sl-cr-h"><b>${name}</b>${px != null ? `<span>${_slPx2(px)}</span>` : ''}${c != null ? `<span class="sl-cr-c">상관관계 ${Number(c).toFixed(2)}</span>` : ''}</div>
      <div class="sl-cr-cv"><canvas data-sl-cr="${k}" role="img" aria-label="${name} 지수와 업종 쏠림지수 · 업종 상관관계, 최근 ${rows.length}거래일"></canvas></div>
    </div>`;
  }).join('');
  return `
    <div class="sl-cr">
      <div class="so-key"><span>${ln(`2px solid ${_SL_CR_COLOR}`)}쏠림지수(오른쪽)</span><span>${ln('2px solid var(--text1)')}지수(왼쪽)</span><span>${ln('1.5px dashed var(--text2)')}상관관계(오른쪽)</span></div>
      <div class="sl-cr-grid">${boxes}</div>
      <div class="sl-ctx-note">최근 ${rows.length}거래일. 상관관계가 1에 가까울수록 업종이 함께 움직입니다.</div>
    </div>`;
}

function _slDrawCrowd(el) {
  if (typeof Chart === 'undefined') return;
  const rows = _slCrowdRows(), t = chartTheme(), labels = rows.map(r => r.base_date);
  const line = (label, data, axis, color, width, order, dash) => ({ label, data, yAxisID: axis, borderColor: color, backgroundColor: color,
    borderWidth: width, borderDash: dash || [], pointRadius: 0, pointHoverRadius: 3, tension: 0.2, spanGaps: true, order });
  const num = v => v == null ? null : Number(v);
  el.querySelectorAll('canvas[data-sl-cr]').forEach(cv => {
    const [k, name, corr, min] = _SL_CR.find(x => x[0] === cv.dataset.slCr);
    SL.charts.push(new Chart(cv.getContext('2d'), {
      type: 'line',
      data: { labels, datasets: [
        line('쏠림지수', rows.map(r => num(r.osc)), 'y1', _SL_CR_COLOR, 2, 0),
        line(name, rows.map(r => num(SL.px?.[r.base_date]?.[k])), 'y', t.body, 1.6, 1),
        line('상관관계', rows.map(r => num(corr(r))), 'y1', t.tick, 1.3, 2, [4, 3]),
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,   // 표를 정렬할 때마다 다시 그린다
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => `${c.dataset.label} ${c.dataset.label === name ? _slPx2(c.parsed.y)
            : c.dataset.label === '쏠림지수' ? _slSign2(c.parsed.y) : c.parsed.y?.toFixed(2)}` } },
        },
        scales: {
          x:  { ticks: { color: t.tick, callback: dateTick(labels), maxTicksLimit: 5, maxRotation: 0, font: { size: 10 } }, grid: { color: t.grid } },
          y:  { position: 'left', suggestedMin: min, ticks: { color: t.body, maxTicksLimit: 4, font: { size: 10 }, callback: v => v.toLocaleString() }, grid: { drawOnChartArea: false } },
          y1: { position: 'right', ticks: { color: t.tick, maxTicksLimit: 5, font: { size: 10 }, callback: v => v.toFixed(1) }, grid: { color: gridMark(0, 'rgba(168,173,196,.55)') } },
        },
      },
    }));
  });
}

// 순위 사다리 — 왼쪽 모멘텀 상위, 오른쪽 매수 상위. 양쪽에 다 있는 업종(= 주도)은 금색 선으로 잇는다.
// 선은 그린 뒤 줄 높이를 재서 _slDrawLadder가 넣는다(글자 크기 설정에 따라 줄 높이가 바뀜)
function _slLadderHTML(topM, topB, nameBtn) {
  const idxB = new Map(topB.map((r, j) => [r.mid_code, j]));
  const links = topM.map((r, i) => idxB.has(r.mid_code) ? `${i}-${idxB.get(r.mid_code)}` : null).filter(Boolean);
  const nLead = links.length;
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
      ${nLead ? '' : '<div class="sl-ctx-note" style="text-align:center">교집합이 없는 날입니다. 두 목록을 따로 보세요.</div>'}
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
    const [i, j] = p.split('-').map(Number), y1 = (i + .5) * h, y2 = (j + .5) * h;
    return `<path d="M0 ${y1} C50 ${y1} 50 ${y2} 100 ${y2}"/>`;
  }).join('');
}

// 가로로 밀어도 '구분·업종' 두 열이 남게 — 두 번째 열의 고정 위치 = 첫 열 폭
function _slStickCols(el) {
  const tbl = el.querySelector('.sl-tbl'), th = tbl?.querySelector('th');
  if (th) tbl.style.setProperty('--sl-c1', `${th.offsetWidth}px`);
}

const _slMsg = msg =>
  `<div style="padding:1.5rem 1rem;text-align:center;color:var(--text2);font-size:calc(13px*var(--m-body))">${escapeHtml(msg)}</div>`;

// 표의 6개월 추이
function _slSparkSvg(vals, color, W = 72, H = 20) {
  if (!Array.isArray(vals) || vals.length < 2) return '<span style="color:var(--text3)">—</span>';
  const lo = Math.min(...vals), rg = (Math.max(...vals) - lo) || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * W).toFixed(1)},${(H - 1 - (v - lo) / rg * (H - 2)).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block" xmlns="http://www.w3.org/2000/svg">`
    + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.3"/></svg>`;
}

function _slTag(r) {
  const m = r.mom_rank != null && r.mom_rank <= _SL_TOP, b = r.buy_rank != null && r.buy_rank <= _SL_TOP;
  return r.leading ? 'lead' : m ? 'mom' : b ? 'buy' : null;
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
  rows.forEach(r => {
    r._d1   = SL.idx ? SL.idx.chg[r.mid_code] ?? null : r.ret_1d;
    r._tv5  = r.tv_now != null && r.tv_avg5 != null ? r.tv_now - r.tv_avg5 : null;        // 원본 '업종비중' 시트처럼 금액 차이
    r._tv20 = r.tv_now != null && r.tv_avg20 != null ? r.tv_now - r.tv_avg20 : null;
    r._buy5 = r.buy3_now != null && r.buy3_avg5 != null ? r.buy3_now - r.buy3_avg5 : null;  // buy3_avg5 = 세 곳 × 5일 15칸의 평균
  });
  const ctx = _slContextHTML();
  const summary = `<div class="sl-top${ctx ? '' : ' solo'}">${ctx ? `<div class="sl-ctx">${ctx}</div>` : ''}${_slCrowdChartsHTML()}${_slLadderHTML(topM, topB, nameBtn)}</div>`;

  const buyDay = rows.find(r => r.buy_date)?.buy_date;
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
      ${SL.ext ? td(_slTvCell(r), 'right', '', 'sl-c-tv', `data-l="거래대금 5일 평균보다" title="${escAttr(_slTvTip(r))}"`) : ''}
      ${SL.ext ? td(_slBuyCell(r), 'right', '', 'sl-c-b3', `data-l="연기금·사모·투신${buyDay ? `(${_slMD(buyDay)})` : ''}" title="${escAttr(_slBuyTip(r))}"`) : ''}
      ${td(`${ma(r.above_ma11)} ${ma(r.above_ma20)} ${ma(r.above_ma50)}`, 'center')}
      ${td(r.flow_pos_days != null ? `${r.flow_pos_days}<span style="color:var(--text3)">/${r.flow_days ?? 20}일</span>` : '—')}
      ${td(r.newhigh_5d ?? 0)}
      ${td(`${r.n_empty ?? '—'}<span style="color:var(--text3)"> · </span><span style="color:var(--text)">${r.n_start ?? '—'}</span>`, 'right', '', '', 'title="빈집 종목 · 이제 시작 종목"')}
      ${td(r.n_stocks ?? '—', 'right', 'color:var(--text3)')}
    </tr>`;
  }).join('');

  SL.charts.forEach(c => c.destroy());
  SL.charts = [];
  el.innerHTML = summary + (typeof invFoldBtn === 'function' ? invFoldBtn('sl', '업종 표 · 6개월 추이') : '') + `
    <div class="inv-more" style="overflow-x:auto;border-top:1px solid var(--border)">
      <table class="sl-tbl" style="width:100%;min-width:${760 + (SL.ext ? 200 : 0)}px;border-collapse:collapse;font-size:calc(12px*var(--m-sub))">
        <thead><tr>
          ${th('lead', '구분', `주도 = 모멘텀 상위 ${_SL_TOP} ∩ 매수 상위 ${_SL_TOP}`, 'center', 'sl-sk1')}
          ${th('name', '업종', 'WICS 중분류 — 누르면 기업분석 표에서 이 업종 종목', 'left', 'sl-sk2')}
          ${SL.ext ? th('_d1', SL.idx ? `${_slMD(SL.idx.d)} 등락` : '지수 등락', `WICS 중분류 지수${SL.idx ? ` ${SL.idx.d}` : ''} 전 거래일 대비 — FnGuide가 당일 지수를 저녁 늦게 올려 판정일보다 하루 앞선 날의 값일 때가 많다`) : ''}
          <th style="padding:6px 8px;font-weight:600;color:var(--text2);font-size:calc(11px*var(--m-label))">6개월 추이</th>
          ${th('ret_6m', '6개월', 'FnGuide WICS 중분류 지수 6개월 수익률')}
          ${th('mom_rank', '모멘텀', '최근 126거래일 하루 평균 수익률 ÷ 내린 날의 표준편차 순위')}
          ${th('buy_rank', '매수', '기관(사모·투신·연금)과 외국인이 그날 가장 많이 산 50종목에 이 업종 종목이 몇 개 드는지, 최근 5거래일 합의 순위')}
          ${SL.ext ? th('_tv5', '거래대금 (억)', '업종 거래대금 오늘 − 최근 5거래일 평균. 아래 작은 글씨는 오늘 − 20거래일 평균. 원본처럼 오늘은 장 마감 값, 지난 날은 시간외 거래까지 든 확정값이라 오늘이 5% 안팎 적게 잡힌다') : ''}
          ${SL.ext ? th('_buy5', `연기금·사모·투신 (억${buyDay ? `, ${_slMD(buyDay)}` : ''})`, '세 곳이 하루에 산 금액에서 평균을 뺀 값의 차례. 평균은 세 곳 × 5거래일 15칸의 평균이라 하루 합의 평균보다 작다(원본 식). 판정일 바로 앞 거래일 것') : ''}
          <th title="지수가 11일선 · 20일선 · 50일선(10주선) 위면 ●" style="padding:6px 8px;font-weight:600;color:var(--text2);font-size:calc(11px*var(--m-label))">11·20·50일선</th>
          ${th('flow_pos_days', '순매수일', '참고 — 최근 20거래일 중 업종 전체 기관+외국인이 순매수한 날')}
          ${th('newhigh_5d', '신고가', '최근 5거래일 52주 신고가 종목 수 (군집)')}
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
      ${SL.ext ? `거래대금은 오늘에서 5거래일 평균('20일'은 20거래일 평균)을 뺀 금액이다. 연기금·사모·투신은 세 곳이 판정일 바로 앞 거래일에 산 금액이고,
      '평균 빼면'은 거기서 최근 5거래일을 세 곳으로 나눠 센 15칸의 평균을 뺀 값이다. 이 평균은 하루 합의 평균보다 작아 대부분 0보다 크게 나오니 업종끼리 견줄 때 쓴다.` : ''}
      업종은 WICS 중분류, 지수는 FnGuide WICS 지수이며, 상위 ${_SL_TOP}은 원본에 수치가 없어 정한 값이다.
      당일 지수는 저녁 늦게 올라와서, 지수로 재는 칸(등락·6개월·모멘텀·이동평균선)은 보통 판정일 바로 앞 거래일까지의 값이다.
      ${SL.mkt ? `업종 쏠림지수는 「특정업종 쏠림지수 국내」와 같은 계산으로, 표의 업종 28개가 아니라 원본의 FnGuide 업종지수 26개로 잰다. 업종 상관관계의 코스닥 값은 지수 회사가 코스닥 업종지수를 주지 않아 구성종목으로 만들어 잰다(원본과 차이 약 0.001).` : ''}
      ${SL.km ? `업종 국면은 '국내 월 리밸런싱' 화면과 같은 값이다. 업종 ETF 26개로 매달 마지막 거래일에 한 번 정하고, 예상은 최신 종가를 월말로 친 값이라 월말까지 바뀔 수 있다.` : ''}`)}
    </div>`;
  _slDrawCrowd(el);
  _slDrawLadder(el);
  _slStickCols(el);
  syncAsOf();   // 업종 국면 예상의 종가 날짜(data-asof) — 페이지 기준일과 같으면 숨김
}

// 거래대금 · 연기금·사모·투신 칸 — 원본 '업종비중' 시트의 네 칸을 그대로, 억원. 늘고 준 것은 부호로만(한 줄에 색은 등락 하나)
const _slEok = (won, sign = true) => {
  if (won == null) return '—';
  const v = Math.round(Math.abs(won) / 1e8);
  return (v === 0 ? '' : won < 0 ? '−' : sign ? '+' : '') + v.toLocaleString();
};
const _slEokU = (won, sign) => _slEok(won, sign) + (won == null ? '' : '<i class="frt-u">억</i>');   // 단위는 머리글이 없는 휴대폰에서만

function _slTvCell(r) {
  return `<span style="color:var(--text1)">${_slEokU(r._tv5)}</span><div class="t-faint">20일 <span>${_slEokU(r._tv20)}</span></div>`;
}
function _slTvTip(r) {
  if (r.tv_now == null) return '';
  const d = (a, b) => b == null ? '—' : `${a - b >= 0 ? '+' : '−'}${fmtTV(Math.abs(a - b))}`;
  return `거래대금 ${fmtTV(r.tv_now)} · 5일 평균 ${r.tv_avg5 != null ? fmtTV(r.tv_avg5) : '—'} (${d(r.tv_now, r.tv_avg5)}) · 20일 평균 ${r.tv_avg20 != null ? fmtTV(r.tv_avg20) : '—'} (${d(r.tv_now, r.tv_avg20)})`;
}
function _slBuyCell(r) {
  if (r.buy3_now == null) return '—';
  return `<span style="color:var(--text1)">${_slEokU(r.buy3_now, false)}</span><div class="t-faint">평균 빼면 <span>${_slEokU(r._buy5)}</span></div>`;
}
function _slBuyTip(r) {
  if (r.buy3_now == null) return '';
  return `연기금·사모·투신이 ${r.buy_date} 하루에 산 금액 ${_slEok(r.buy3_now, false)}억 · 15칸 평균 ${_slEok(r.buy3_avg5, false)}억`;
}

// 업종 수급 오실레이터 그림 — 원본 「업종_시가총액_오실레이터」(2026-10-28): 업종 시가총액 선(좌) + 오실레이터 선(우, 빨강).
// '업종 수급' 페이지(sector-osc.js)가 쓴다.
// rows: {base_date, osc} 오름차순(osc 있는 것) · cap: {날짜: 시가총액(원)} 또는 null(시가총액 선 없음) · 0선은 늘 그림 · small: 작은 그림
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

function _slCmp(a, b) {
  const k = SL.sortCol, dir = SL.sortDir;
  const ord = { lead: 0, mom: 1, buy: 2 };
  if (k === 'lead') {
    const x = a._tag ? ord[a._tag] : 9, y = b._tag ? ord[b._tag] : 9;
    return (x - y) * dir || ((a.mom_rank ?? 999) + (a.buy_rank ?? 999)) - ((b.mom_rank ?? 999) + (b.buy_rank ?? 999));
  }
  if (k === 'name') return (a.name || '').localeCompare(b.name || '', 'ko') * dir;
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
