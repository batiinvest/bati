/**
 * flow-map.js — 수급 지도. 테마(기본 반도체) 하나의 종목을 지도와 표로 본다.
 *
 * ── 모드 2종 ────────────────────────────────────────────────────────────────
 *  ① empty(빈집) — 원본 「1400종목 수급오실레이터 퍼센타일」 가로바의 두 값을 그대로 두 축으로 놓는다.
 *       세로 = 수급 위치 P(오늘 오실레이터가 최근 60거래일 가운데 놓인 자리, 0~100)
 *       가로 = 5거래일 전 위치와의 차(%p) — 오른쪽이면 채워지는 중, 왼쪽이면 비워지는 중
 *     빈집 = P25 미만(config.js flowIsEmpty). 주도 업종 안이면 '빈집', 밖이면 '빈집·비주도'(financials.js _finFlowKey와 같다).
 *     수급 오실레이터 = 외국인+기관 순매수 금액 5일 합 ÷ 그날 시가총액(%)의 MACD − 시그널, 늘 최근 77거래일 자료로.
 *     남은 차이는 금액 산출 하나 — 원본은 거래소 순매수 '금액', 우리는 KIS가 주는 순매수 수량 × 종가.
 *     ⚠ 12-27까지는 '업종 안 공급강도 순위 × 자기 이력 중앙값' 사분면에 하위 30%를 빈집권으로 불렀다. 원본에 없는
 *       기준이라 빈집이 다른 화면과 달랐다(12-24 지도 630 · P25 미만 554, 겹침 274). 다시 넣지 말 것.
 *  ② gap(전환) — 이전 구간 누적 순매수 vs 최근 구간. 원본에 없는 참고 화면(다른 사이트를 본떴다).
 *       값 = Σ(일별 순매수 주식수 × 일별 종가) ÷ 현재 시총. 두 축의 기간은 겹치지 않는다 — 겹치면 y ⊂ x 가 되어
 *       실측 corr +0.55로 대각선 쏠림이 생긴다(비중첩이면 −0.02).
 *       이 모드에서는 '빈집'이라는 말을 쓰지 않는다 — 앱에서 빈집은 P25 미만 하나뿐이다.
 *
 * 시세 보관이 120일(거래일 약 83개)이라 전환 모드의 6M(th=80)·12M(th=170) 칩은 사실상 열리지 않는다.
 *
 * 의존: sb, INDUSTRIES, IND_COLORS, getIndustryMap, getLatestMarketDate, fetchAllPages, getFlowVerdicts,
 *       fmtCap, fmtWon, fmtPct, wlBadge, escapeHtml, escAttr, loadingHTML (config.js)
 *       ※ 기준일 배지는 setAsOf가 아니라 직접 innerHTML로 그린다(구간 표기가 필요해서).
 */

// ── 상태 네임스페이스 (window._* 금지 규약) ─────────────────────────────────
const FM = {
  ind:     '반도체',   // 선택 산업
  mode:    'empty',    // 지도 모드 (empty=빈집 · gap=전환)
  win:     '3M',       // 기간 창 (1M | 3M | 6M | 12M)
  inv:     'both',     // 투자자 (both | foreign | inst)
  sortCol: 'quad',     // 표 정렬 컬럼 (기본 모드가 empty라 빈집이 위로 — switchFmMode가 모드별로 재설정)
  sel:     null,       // 빈집 모드 추이 차트에 띄울 종목코드 (null이면 위치가 가장 낮은 빈집)
  sortDir: -1,         // -1 내림차순, 1 오름차순
  raw:     {},         // 산업별 원자료 캐시 { ind: { dates, byCode } }
  fv:      null,       // 백엔드 판정(getFlowVerdicts) — 종목별 주도 업종 여부·업종 순위
  latest:  null,       // 최신 거래일
};

// 기간 창 정의 — med=창 전체 거래일수, sh=최근(세로) 거래일수, th=칩 노출 최소 거래일수
//   가로축은 med - sh 거래일. 창 전체에서 세로 구간을 떼어내 두 축이 겹치지 않게 한다.
const _FM_WINS = [
  { k: '1M',  med: 20,  sh: 5,  th: 10  },
  { k: '3M',  med: 63,  sh: 20, th: 35  },
  { k: '6M',  med: 126, sh: 20, th: 80  },
  { k: '12M', med: 252, sh: 20, th: 170 },
];

// 사분면 정의 (색 언어: 가격 빨/파와 분리 — 수급 전용 팔레트)
const _FM_Q = {
  ff: { key: 'ff', label: '계속 사는 중',   short: '계속 사는 중',   color: '#2dce89', bg: 'rgba(45,206,137,.14)', prio: 3, tip: '이전 구간에도 순매수, 최근에도 순매수' },
  fe: { key: 'fe', label: '사다가 파는 중', short: '사다가 파는 중', color: '#fb6340', bg: 'rgba(251,99,64,.13)',  prio: 2, tip: '이전 구간은 순매수였는데 최근 순매도로 바뀜' },
  ef: { key: 'ef', label: '팔다가 사는 중', short: '팔다가 사는 중', color: '#f59e0b', bg: 'rgba(245,158,11,.13)', prio: 1, tip: '이전 구간은 순매도였는데 최근 순매수로 바뀜' },
  ee: { key: 'ee', label: '계속 파는 중',   short: '계속 파는 중',   color: '#8898aa', bg: 'rgba(136,152,170,.12)', prio: 0, tip: '이전 구간에도 순매도, 최근에도 순매도' },
};
const _fmQuad = (x, y) => x >= 0 ? (y >= 0 ? _FM_Q.ff : _FM_Q.fe) : (y >= 0 ? _FM_Q.ef : _FM_Q.ee);

// ── 빈집 모드 ───────────────────────────────────────────────────────────────
// 수급오실레이터 롤링 창 — 태린이아빠 원 정의 5거래일 고정("5일 롤로 하루씩 이연되면서 합산").
const _FM_OSC_N = 5;
// 수급 오실레이터 = 5일 수급 비율의 MACD − 시그널 (백엔드 collect_flow_empty와 같은 값 — 바꾸면 둘 다).
// 원본 값이 5일 합계보다 약 10배 작고 평균 0 대칭이었다(삼성전자 원본 칸 ±0.03% = MACD−시그널).
// 워크북 '오실'·'MACD' 시트, "비중을 만들고 변환을 했을 때". 시그널 = 9일(국내 원본 두 워크북 모두 =2/10,
// 09-29 확인 — 이전엔 미국판의 10).
const _FM_MACD = { fast: 12, slow: 26, sig: 9, warmup: 10 };
// 오실레이터를 계산하는 자료 길이 — 원본은 늘 최근 77거래일만 담아 그 창의 첫 5일 합에서 EMA를 시작한다
// (09-18 700종목·10-28 1400종목·업종 파일 모두). 시작점이 다르면 값이 달라진다(백엔드 OSC_DAYS와 같게).
const _FM_OSC_DAYS = 77;

/** EMA 한 걸음 — gap = 앞 값에서 지난 날수. 빈칸을 건넜으면 앞 값의 무게가 그만큼 준다(백엔드 _ema와 같게) */
const _fmEma = (prev, x, k, gap = 1) => {
  if (prev == null) return x;
  if (gap === 1) return prev + k * (x - prev);
  const old = Math.pow(1 - k, gap);
  return (old * prev + k * x) / (old + k);
};

/** [{d, v, cap}] 5일 수급 비율 → [{d, v: MACD − 시그널, cap}]. EMA는 첫 값에서 시작(엑셀과 같게).
 *  v가 null인 날(빈칸)은 MACD가 앞 값을 이어 가고 시그널만 따라붙는다 — 그날도 값이 있다 */
function _fmMacdHist(ser) {
  const kf = 2 / (_FM_MACD.fast + 1), ks = 2 / (_FM_MACD.slow + 1), kg = 2 / (_FM_MACD.sig + 1);
  let ef = null, es = null, sg = null, gap = 1;
  const out = [];
  for (const o of ser) {
    if (o.v != null) {
      ef = _fmEma(ef, o.v, kf, gap); es = _fmEma(es, o.v, ks, gap); gap = 1;
    } else if (ef == null) continue;   // 첫 값이 나오기 전
    else gap++;
    const macd = ef - es;
    sg = _fmEma(sg, macd, kg);
    out.push({ d: o.d, v: macd - sg, cap: o.cap });
  }
  return out;
}

/** 오실레이터에 넣는 순매수 주식수. null = 빈칸(원본과 같게 — 백엔드 collect_flow_empty _net, 12-28):
 *  거래가 멈춘 날(외국인·기관 모두 0) · 판정일에 사지도 팔지도 않은 투자자(d.b = 판정 행 flow_gauge.b, 'f'·'i'·'fi').
 *  둘을 합칠 때는 한쪽만 없어도 빈칸이다 */
const _fmOscNet = (inv = 'both') => d => {
  if (!d || (!d.f && !d.i)) return null;
  const b = d.b || '';
  if (inv === 'foreign') return b.includes('f') ? null : d.f ?? null;
  if (inv === 'inst')    return b.includes('i') ? null : d.i ?? null;
  return b ? null : (d.f || 0) + (d.i || 0);
};

/** 창 내내 한쪽 투자자의 순매수가 0인 종목(SBS 외국인) — 그쪽이 늘 빈칸이라 합도 없다. 원본도 위치가 비어 있다 */
function _fmOneSided(s, dates) {
  const act = dates.slice(-_FM_OSC_DAYS).map(d => s.days[d]).filter(d => d && (d.f || d.i));
  return act.length > 0 && !(act.some(d => d.f) && act.some(d => d.i));
}

// 빈집 모드 구분 — 수급 위치 P의 구간(원본 가로바). 앞 둘의 이름은 기업분석 표(financials.js _FIN_FLOWQ)와 같다
const _FM_ZE = {
  fill:  { key: 'fill',  short: '빈집',        color: '#f59e0b', bg: 'rgba(245,158,11,.16)',  prio: 4, tip: `수급 위치 P${FLOW_EMPTY_P} 미만이고 주도 업종에 든 종목` },
  filln: { key: 'filln', short: '빈집·비주도', color: '#a88f63', bg: 'rgba(168,143,99,.13)',  prio: 3, tip: `수급 위치 P${FLOW_EMPTY_P} 미만이지만 주도 업종 밖인 종목` },
  mid:   { key: 'mid',   short: `P${FLOW_EMPTY_P}~${FLOW_TURN_P}`, color: '#8898aa', bg: 'rgba(136,152,170,.12)', prio: 2, tip: '비지도 차지도 않은 가운데 구간' },
  high:  { key: 'high',  short: `P${FLOW_TURN_P}~${FLOW_TOP_P}`,   color: '#7fb8a0', bg: 'rgba(127,184,160,.12)', prio: 1, tip: '많이 채워진 구간' },
  top:   { key: 'top',   short: `P${FLOW_TOP_P} 이상`,             color: '#2dce89', bg: 'rgba(45,206,137,.13)',  prio: 0, tip: '거의 다 채워진 구간' },
};
/** lead = 주도 업종 소속(true·false), 판정이 없으면 null — 거르지 않고 '빈집'으로 둔다 */
const _fmZone = (gauge, lead) => flowIsEmpty(gauge) ? (lead === false ? _FM_ZE.filln : _FM_ZE.fill)
  : gauge.p < FLOW_TURN_P ? _FM_ZE.mid : gauge.p < FLOW_TOP_P ? _FM_ZE.high : _FM_ZE.top;

/**
 * 종목의 수급오실레이터 시계열 — osc(d) = Σ(d-4..d) 순매수대금 ÷ 당일 시가총액 × 100(%)
 * 분모를 '당일' 시총으로 잡아 기간 중 주가가 크게 변한 종목의 왜곡을 없앤다(전환 모드의 한계 ②).
 * 다섯 날 가운데 하루라도 빈칸(_fmOscNet)이면 그날의 비율은 없다 — 오실레이터는 앞 값을 이어 간다(_fmOscOf).
 */
function _fmOscSeries(s, dates, netOf) {
  const out = [];
  for (let i = _FM_OSC_N - 1; i < dates.length; i++) {
    const cap = s.days[dates[i]]?.cap;
    if (!cap || cap <= 0) continue;
    let sum = 0, hit = 0;
    for (let k = i - _FM_OSC_N + 1; k <= i; k++) {
      const d = s.days[dates[k]];
      const n = netOf(d);
      if (n == null || d.p == null) continue;
      sum += n * d.p; hit++;
    }
    if (hit < _FM_OSC_N) continue;
    out.push({ d: dates[i], v: sum / cap * 100, cap });   // cap = 추이 차트의 시가총액 선
  }
  return out;
}

// 수급 유입/유출 색 (녹=담기, 적=비우기)
const _fmFlowColor = v => v > 0 ? '#2dce89' : v < 0 ? '#f5365c' : 'var(--text3)';

// 현재 노출 대상 창(데이터가 받쳐주는 것만)
const _fmVisibleWins = availDays =>
  _FM_WINS.filter(w => availDays >= w.th || w.k === '1M');

// ── 페이지 셸 ────────────────────────────────────────────────────────────────
function pFlowMap() {
  return `
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.9rem;flex-wrap:wrap;gap:8px">
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
      ${INDUSTRIES.map(i => `<button class="chip${i === FM.ind ? ' active' : ''}" data-fm-ind="${i}" onclick="switchFmInd(this,'${i}')">${i}</button>`).join('')}
    </div>
    <span id="fm-date" class="t-meta"></span>
  </div>
  <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:.75rem">
    <div style="display:flex;gap:4px;align-items:center">
      <span style="font-size:calc(11px*var(--m-label));color:var(--text3);margin-right:2px">지도</span>
      ${[['empty','빈집','수급 위치(최근 60거래일 가운데 지금 자리)와 5거래일 변화'],
         ['gap','전환','이전 구간 누적과 최근 구간 순매수 비교 — 사다가 팔기 시작한 종목, 팔다가 사기 시작한 종목']].map(([k,l,t]) =>
        `<button class="chip${FM.mode === k ? ' active' : ''}" data-fm-mode="${k}" title="${t}" onclick="switchFmMode('${k}')">${l}</button>`).join('')}
    </div>
    <div id="fm-win" style="display:${FM.mode === 'empty' ? 'none' : 'flex'};gap:4px;align-items:center">
      <span style="font-size:calc(11px*var(--m-label));color:var(--text3);margin-right:2px">기간</span>
      <span id="fm-win-chips" style="display:flex;gap:4px"></span>
    </div>
    <div style="display:flex;gap:4px;align-items:center">
      <span style="font-size:calc(11px*var(--m-label));color:var(--text3);margin-right:2px">투자자</span>
      ${[['both','외국인+기관'],['foreign','외국인'],['inst','기관']].map(([k,l]) =>
        `<button class="chip${FM.inv === k ? ' active' : ''}" data-fm-inv="${k}" onclick="switchFmInv('${k}')">${l}</button>`).join('')}
    </div>
  </div>
  <div id="fm-body">${loadingHTML('수급 집계 중...')}</div>`;
}

// ── 컨트롤 핸들러 ────────────────────────────────────────────────────────────
function switchFmInd(el, ind) {
  if (FM.ind === ind) return;
  FM.ind = ind;
  FM.sel = null;                      // 추이 차트 선택 초기화 — 다른 업종 코드를 들고 있을 이유가 없다
  document.querySelectorAll('[data-fm-ind]').forEach(b =>
    b.classList.toggle('active', b.dataset.fmInd === ind));
  loadFlowMap();
}
function switchFmMode(k) {
  if (FM.mode === k) return;
  FM.mode = k;
  FM.sortCol = (k === 'empty') ? 'quad' : 'med';   // 빈집 모드는 빈집이 위로
  FM.sortDir = -1;
  document.querySelectorAll('[data-fm-mode]').forEach(b =>
    b.classList.toggle('active', b.dataset.fmMode === k));
  _fmRender();   // 재조회 없이 재집계 — 원자료는 동일
}
function switchFmInv(k) {
  if (FM.inv === k) return;
  FM.inv = k;
  document.querySelectorAll('[data-fm-inv]').forEach(b =>
    b.classList.toggle('active', b.dataset.fmInv === k));
  _fmRender();   // 재조회 없이 재집계
}
function switchFmWin(k) {
  if (FM.win === k) return;
  FM.win = k;
  document.querySelectorAll('[data-fm-win]').forEach(b =>
    b.classList.toggle('active', b.dataset.fmWin === k));
  _fmRender();
}
function _fmSort(col) {
  if (FM.sortCol === col) FM.sortDir *= -1;
  else { FM.sortCol = col; FM.sortDir = -1; }
  _fmRender();
}

// ── 로드 — 선택 산업의 모니터링 종목 수급 원자료 ─────────────────────────────
async function loadFlowMap() {
  const el = document.getElementById('fm-body');
  if (!el) return;

  // 캐시 히트 → 재조회 없이 재집계
  if (FM.raw[FM.ind]) { _fmRender(); return; }

  el.innerHTML = loadingHTML('수급 집계 중...');
  try {
    FM.latest = FM.latest || await getLatestMarketDate();

    const indMap = await getIndustryMap();                 // {code: industry} (모니터링 종목)
    const codes  = Object.keys(indMap).filter(c => indMap[c] === FM.ind);
    if (!codes.length) { el.innerHTML = _fmEmpty(`${FM.ind} 모니터링 종목이 없습니다`); return; }

    // 순매수 존재 구간만 (2026-05-26~). 400일 컷오프로 페이로드 상한.
    const cutoff = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
    const CH = 300, chunks = [];
    for (let i = 0; i < codes.length; i += CH) chunks.push(codes.slice(i, i + CH));
    // 청크마다 차례로 기다리지 않고 동시에(합친 순서는 청크 순 — 아래는 종목·날짜 맵으로만 씀)
    const rows = (await Promise.all(chunks.map(chunk => fetchAllPages((s, e) => sb.from('market_data')
        .select('stock_code,corp_name,base_date,price,market_cap,foreign_net_buy,institution_net_buy')
        .in('stock_code', chunk)
        .gte('base_date', cutoff)
        .not('foreign_net_buy', 'is', null)
        // 정렬은 (base_date, stock_code) 총순서 — PK 기준이라 페이지네이션이 결정적.
        // base_date 단독 정렬 시 동일일자 타이가 range 페이지 경계에서 뒤섞여 행 누락/중복 발생
        // (반도체 등 >1000행 산업에서 실측 29행 유실). PK 타이브레이커로 방지.
        .order('base_date', { ascending: true })
        .order('stock_code', { ascending: true })
        .range(s, e))))).flat();
    if (!rows.length) { el.innerHTML = _fmEmpty(`${FM.ind} 수급 데이터가 아직 없습니다`); return; }

    // 종목별 날짜맵 + 거래일 집합
    const byCode = {};
    const dateSet = new Set();
    for (const r of rows) {
      dateSet.add(r.base_date);
      let s = byCode[r.stock_code];
      if (!s) s = byCode[r.stock_code] = { code: r.stock_code, name: r.corp_name || r.stock_code, days: {}, cap: null };
      s.days[r.base_date] = {
        f: r.foreign_net_buy, i: r.institution_net_buy, p: r.price, cap: r.market_cap,
      };
      if (r.market_cap != null) s.cap = r.market_cap;   // 마지막(최신) 유효 시총
    }
    const dates = [...dateSet].sort();                  // asc

    FM.raw[FM.ind] = { dates, byCode };
    FM.fv = FM.fv || await getFlowVerdicts();   // 주도 업종 여부 — 없으면 나누지 않는다
    _fmRender();
  } catch (e) {
    console.error('[FlowMap]', e);
    if (el) el.innerHTML = _fmEmpty('집계 실패: ' + (e.message || e));
  }
}

// 캐시 무효화 — 시황 새로고침(refreshInvestment→loadInvestment)·페이지 이탈에서 호출.
// loadInvestment는 Zone C 내용을 다시 그리지 않으므로(수급 지도는 펼칠 때만 지연 로드),
// 펼쳐진 상태면 여기서 직접 재조회해야 새로고침 후에도 어제 집계가 남는 일이 없다.
// 산업/기간/투자자 선택은 사용자 의도라 유지하고, 원자료와 기준일만 버린다.
function resetFlowMap(reload = false) {
  FM.raw    = {};
  FM.latest = null;
  FM.sel    = null;
  FM.fv     = null;
  resetFlowVerdicts();
  if (!reload) return;
  const zone = document.getElementById('inv-zonec');
  if (zone && zone.style.display !== 'none' && document.getElementById('fm-body')) loadFlowMap();
}

const _fmEmpty = msg =>
  `<div style="padding:2rem 1rem;text-align:center;color:var(--text2);font-size:calc(13px*var(--m-body))">${escAttr(msg)}</div>`;

// ── 집계 → 렌더 ──────────────────────────────────────────────────────────────
function _fmRender() {
  const el = document.getElementById('fm-body');
  if (!el) return;
  const raw = FM.raw[FM.ind];
  if (!raw) { loadFlowMap(); return; }

  const availDays = raw.dates.length;

  // 기간 칩은 전환 모드에만 — 빈집의 수급 위치는 늘 최근 60거래일로 잰다
  const winBox = document.getElementById('fm-win');
  if (winBox) winBox.style.display = FM.mode === 'empty' ? 'none' : 'flex';

  if (availDays < 2) { el.innerHTML = _fmEmpty(`${FM.ind} — 수급 이력이 2거래일 미만입니다`); return; }

  // 투자자별 순매수 주식수 선택
  const netOf = d => {
    if (!d) return null;
    const f = d.f, i = d.i;
    if (FM.inv === 'foreign') return f == null ? null : f;
    if (FM.inv === 'inst')    return i == null ? null : i;
    if (f == null && i == null) return null;
    return (f || 0) + (i || 0);
  };

  if (FM.mode === 'empty') { _fmRenderEmpty(el, raw, availDays); return; }

  // 창 칩 (데이터가 받쳐주는 것만)
  const wins = _fmVisibleWins(availDays);
  if (!wins.some(w => w.k === FM.win)) FM.win = wins.length ? wins[wins.length - 1].k : '1M';
  const winChips = document.getElementById('fm-win-chips');
  if (winChips) winChips.innerHTML = wins.map(w =>
    `<button class="chip${w.k === FM.win ? ' active' : ''}" data-fm-win="${w.k}" onclick="switchFmWin('${w.k}')">${w.k}</button>`).join('');

  // 창 전체(spanN)에서 최근 구간(shN)을 떼어내 가로축 구간(preN)을 만든다 — 두 축 비중첩.
  // shN은 창을 넘을 수 없고, 가로가 0일이 되지 않도록 최소 1거래일은 남긴다.
  const winDef = _FM_WINS.find(w => w.k === FM.win) || _FM_WINS[1];
  const spanN = Math.min(winDef.med, availDays);
  const shN   = Math.min(winDef.sh, Math.max(1, spanN - 1));
  const preN  = spanN - shN;
  const preDates = raw.dates.slice(-spanN, -shN);   // 가로축 — 이전 구간
  const shDates  = raw.dates.slice(-shN);           // 세로축 — 최근 구간
  const startDate = preDates[0];

  const pts = [];
  for (const s of Object.values(raw.byCode)) {
    const cap = s.cap;
    if (!cap || cap <= 0) continue;

    let preWon = 0, shWon = 0, preHit = 0;
    for (const dt of preDates) {
      const d = s.days[dt];
      const n = netOf(d);
      if (n == null || d.p == null) continue;
      preWon += n * d.p; preHit++;
    }
    for (const dt of shDates) {
      const d = s.days[dt];
      const n = netOf(d);
      if (n == null || d.p == null) continue;
      shWon += n * d.p;
    }
    if (preHit === 0) continue;   // 이 구간에 데이터 없음

    const x = preWon / cap * 100;   // 이전 구간 ÷ 시총 (%)
    const y = shWon  / cap * 100;   // 최근 구간 ÷ 시총 (%)
    const q = _fmQuad(x, y);
    pts.push({
      code: s.code, name: s.name, cap,
      preWon, shWon, x, y, q,
      short: preHit < preN * 0.9,   // 구간보다 데이터가 뚜렷이 짧음(늦게 편입/상장) — 하루치 결측은 무시
      hit: preHit,
    });
  }

  // 기준일 배지 — 수급이 실제로 있는 마지막 날을 쓴다.
  // FM.latest(getLatestMarketDate)는 market_data 전체의 max라, collect_market이 장중에 쓴
  // 오늘 행 때문에 오늘을 가리킨다. 그런데 수급 컬럼은 16:45 job_collect_investor_trend가
  // 채우므로 그 전까지는 계산이 어제까지다 → FM.latest를 쓰면 매 거래일 하루 앞당겨 표기된다.
  const lastFlow = raw.dates[raw.dates.length - 1];
  const dEl = document.getElementById('fm-date');
  if (dEl) dEl.innerHTML =
    `<span style="color:var(--text3)">${startDate} ~ ${lastFlow}</span> · 이전 ${preN}일 + 최근 ${shN}일 · <span style="color:var(--text2)">보유 ${availDays}거래일</span>`;

  if (!pts.length) { el.innerHTML = _fmEmpty(`${FM.ind} — 선택 조건에 표시할 종목이 없습니다`); return; }

  const topIn  = pts.slice().sort((a, b) => b.x - a.x)[0];
  const topOut = pts.slice().sort((a, b) => a.x - b.x)[0];
  const hi = [];
  if (topIn && topIn.x > 0)
    hi.push(`<span style="color:var(--text2)">가장 많이 산 종목</span> <b style="color:var(--text1)">${escapeHtml(topIn.name)}</b> <span style="color:#2dce89;font-weight:700">${fmtPct(topIn.x)}</span>`);
  if (topOut && topOut.x < 0)
    hi.push(`<span style="color:var(--text2)">가장 많이 판 종목</span> <b style="color:var(--text1)">${escapeHtml(topOut.name)}</b> <span style="color:#f5365c;font-weight:700">${fmtPct(topOut.x)}</span>`);

  const L = {
    quads: [_FM_Q.ff, _FM_Q.fe, _FM_Q.ef, _FM_Q.ee],
    hi,
    sub:   `가로=이전 ${preN}일 누적÷시총(최근 ${shN}일 제외) · 세로=최근 ${shN}일 · 버블=시총 · 클릭→종목 상세`,
    xAxis: `← 순매도   ·   이전 ${preN}일 누적 ÷ 시총   ·   순매수 →`,
    yAxis: `← 순매도   최근 ${shN}일   순매수 →`,
    corners: [
      { txt: '계속 사는 중', color: _FM_Q.ff.color },   // 우상
      { txt: '사다가 파는 중', color: _FM_Q.fe.color },   // 우하
      { txt: '팔다가 사는 중', color: _FM_Q.ef.color },   // 좌상
      { txt: '계속 파는 중', color: _FM_Q.ee.color },   // 좌하
    ],
    tipOf: p => `${p.name} · 이전 ${preN}일 ${fmtPct(p.x)} (${fmtWon(p.preWon, true)}) · 최근 ${shN}일 ${fmtPct(p.y)} · ${p.q.short}`,
    cols: [
      { key: 'name', label: '종목 · 시총', align: 'left', w: 'minmax(0,1.3fr)', val: p => p.cap, cell: p => _fmNameCell(p) },
      { key: 'med', label: `이전 ${preN}일 ÷시총`, align: 'right', w: 'minmax(0,1fr)', val: p => p.x,
        cell: p => `<div style="text-align:right">
            <div style="font-size:calc(13px*var(--m-body));font-weight:700;color:${_fmFlowColor(p.x)}">${fmtPct(p.x)}</div>
            <div style="font-size:calc(11px*var(--m-label));color:var(--text3)">${fmtWon(p.preWon, true)}</div>
          </div>` },
      { key: 'sh', label: `최근 ${shN}일 ÷시총`, align: 'right', w: 'minmax(0,1fr)', val: p => p.y,
        cell: p => `<div style="text-align:right">
            <div style="font-size:calc(13px*var(--m-body));font-weight:700;color:${_fmFlowColor(p.y)}">${fmtPct(p.y)}</div>
            <div style="font-size:calc(11px*var(--m-label));color:var(--text3)">${fmtWon(p.shWon, true)}</div>
          </div>` },
      // 같은 사분면 안에서는 누적이 큰 종목이 위로 (prio 간격 1000 > |x| 범위)
      { key: 'quad', label: '구분', align: 'center', w: 'minmax(84px,1.05fr)', val: p => p.q.prio * 1000 + p.x,
        cell: p => `<div style="text-align:center">
            <span title="${escAttr(p.q.tip)}" style="font-size:calc(11px*var(--m-label));font-weight:700;color:${p.q.color};background:${p.q.bg};border-radius:var(--radius-tag);padding:2px 6px;white-space:nowrap">${p.q.short}</span>
          </div>` },
    ],
    notes: [
      `순매매 <b>수량 × 종가</b> 환산이라 확정 대금과 소수 % 오차가 있습니다. 시총 대비 비율(순위)로만 씁니다.`,
      `분모는 <b>현재 시총</b>이라 기간 중 크게 오른 종목은 비율이 작게 나옵니다. (빈집 모드는 그날 시총을 씁니다)`,
      `가로=<b>이전 ${preN}거래일</b>(${spanN}일 창에서 최근 ${shN}일을 뺀 구간) 누적, 세로=<b>최근 ${shN}거래일</b>. 두 축은 기간이 겹치지 않아 "이전에는 샀는데 지금은 판다"를 따로 읽을 수 있습니다.`,
      `원점 근처 종목은 이름표가 겹쳐 생략됩니다 — 점에 올리면 뜨고, 표에는 전부 있습니다. 이름 옆 <b>nd</b> 는 데이터가 가로 구간보다 짧다는 표시.`,
      `전환은 참고용으로 더한 화면입니다. 원본의 빈집 판정과는 상관이 없습니다.`,
      `시세를 120일만 보관해 볼 수 있는 기간은 최대 ${availDays}거래일입니다.`,
    ],
  };

  el.innerHTML =
    _fmSummary(pts, L) +
    `<div style="display:flex;flex-wrap:wrap;gap:0;align-items:stretch">
       <div style="flex:2 1 380px;min-width:320px;padding:4px 8px 8px;box-sizing:border-box">
         ${_fmScatter(pts, L)}
       </div>
       <div style="flex:3 1 460px;min-width:330px;border-left:1px solid var(--border);box-sizing:border-box">
         ${_fmTable(pts, L)}
       </div>
     </div>` +
    _fmFootnotes(L.notes);
}

// ══════════════════════════════════════════════════════════════════════════════
//  렌더 공통부 — 모드는 라벨 묶음(L)만 갈아끼우고 요약·산점도·표는 공유한다.
//  L = { quads, hi, sub, xAxis, yAxis, corners, xMax, yMax, bands, guides, tipOf, cols, notes }
// ══════════════════════════════════════════════════════════════════════════════

// 휴대폰처럼 좁은 칸 — 그림을 좁게 그려 글자가 화면 크기 그대로 나오게
const _fmNarrow = () => (document.getElementById('fm-body')?.clientWidth || 999) < 480;

// 표 첫 칸 — 이름(+ 보유/관심 배지 + 자료 짧음 표시), 아랫줄에 시총. btn = 시총 앞에 놓을 단추
const _fmNameCell = (p, btn = '') => `
  <div style="min-width:0">
    <div style="font-size:calc(12px*var(--m-sub));font-weight:600;color:var(--text1);word-break:keep-all;overflow-wrap:anywhere">${escapeHtml(p.name)}
      ${typeof wlBadge === 'function' ? wlBadge(p.code) : ''}${p.short ? `<span title="자료가 ${p.hit}거래일뿐입니다" style="font-size:calc(11px*var(--m-label));color:#f5a623">${p.hit}d</span>` : ''}</div>
    <div style="display:flex;align-items:center;gap:5px;margin-top:2px;font-size:calc(11px*var(--m-label));color:var(--text3);white-space:nowrap">${btn}${fmtCap(p.cap)}</div>
  </div>`;

// ── ① 요약 타일 (사분면 분포 + 하이라이트) ───────────────────────────────────
function _fmSummary(pts, L) {
  const cnt = {};
  pts.forEach(p => { cnt[p.q.key] = (cnt[p.q.key] || 0) + 1; });

  const tile = q => `
    <div style="flex:1 1 ${L.quads.length > 4 ? 92 : 120}px;min-width:${L.quads.length > 4 ? 92 : 112}px;padding:8px 10px;border-radius:var(--radius-sm);background:${q.bg};border:1px solid ${q.color}33" title="${escAttr(q.tip)}">
      <div style="font-size:calc(11px*var(--m-label));color:${q.color};font-weight:700;margin-bottom:1px">${q.short}</div>
      <div style="font-size:var(--fs-big);font-weight:700;color:var(--text1);line-height:1.1">${cnt[q.key] || 0}<span style="font-size:calc(11px*var(--m-label));color:var(--text3);font-weight:400">종목</span></div>
    </div>`;

  return `
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:.5rem">
    ${L.quads.map(tile).join('')}
  </div>
  ${L.hi.length ? `<div style="font-size:calc(12px*var(--m-sub));color:var(--text2);margin-bottom:.5rem;display:flex;flex-wrap:wrap;gap:14px">${L.hi.join('<span style="color:var(--border)">·</span>')}</div>` : ''}`;
}

// ── ② 사분면 산점도 (SVG) — 차트라 폰트 bare px ─────────────────────────────
function _fmAxisMax(vals) {
  const a = vals.map(v => Math.abs(v)).filter(v => v > 1e-9).sort((x, y) => x - y);
  if (!a.length) return 1;
  const q90 = a[Math.min(a.length - 1, Math.floor(a.length * 0.9))];
  const mx  = a[a.length - 1];
  return Math.max(q90 * 1.15, mx * 0.5, 0.3);   // 이상치 1개가 구름을 뭉개지 않게 p90 기준
}

function _fmScatter(pts, L) {
  const narrow = _fmNarrow();
  const W = narrow ? 340 : 470, H = narrow ? 330 : 360, ML = 30, MR = 30, MT = 30, MB = 34;
  const pw = W - ML - MR, ph = H - MT - MB;
  const x0 = ML, x1 = W - MR, y0 = MT, y1 = H - MB;
  const cx = x0 + pw / 2, cy = y0 + ph / 2;

  const xMax = L.xMax || _fmAxisMax(pts.map(p => p.x));
  const yMax = L.yMax || _fmAxisMax(pts.map(p => p.y));
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  const mapX = v => cx + clamp(v, xMax) / xMax * (pw / 2);
  const mapY = v => cy - clamp(v, yMax) / yMax * (ph / 2);

  const capMax = Math.max(...pts.map(p => p.cap || 0), 1);
  const rOf = c => 3 + Math.sqrt((c || 0) / capMax) * 9;

  // 배경 — bands(세로 구간 [{lo, hi, color}])가 있으면 그것, 없으면 corners(우상·우하·좌상·좌하) 색을 옅게 깐다
  const [TR, BR, TL, BL] = L.corners;
  const q = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity=".055"/>`;
  const bg = L.bands ? L.bands.map(b => q(x0, mapY(b.hi), x1 - x0, mapY(b.lo) - mapY(b.hi), b.color)).join('') :
    q(cx, y0, x1 - cx, cy - y0, TR.color) +
    q(cx, cy, x1 - cx, y1 - cy, BR.color) +
    q(x0, y0, cx - x0, cy - y0, TL.color) +
    q(x0, cy, cx - x0, y1 - cy, BL.color);

  // 중심 십자선
  const cross =
    `<line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y1}" stroke="color-mix(in srgb, var(--text) 16%, transparent)" stroke-width="1" stroke-dasharray="3 3"/>` +
    `<line x1="${x0}" y1="${cy}" x2="${x1}" y2="${cy}" stroke="color-mix(in srgb, var(--text) 16%, transparent)" stroke-width="1" stroke-dasharray="3 3"/>`;

  // 코너 라벨
  const corner = (x, y, anchor, txt, c) =>
    `<text x="${x}" y="${y}" font-size="10" font-weight="700" fill="${c}" text-anchor="${anchor}" opacity=".85">${escAttr(txt)}</text>`;
  const corners =
    corner(x1 - 3, y0 + 11, 'end',   TR.txt, TR.color) +
    corner(x1 - 3, y1 - 4,  'end',   BR.txt, BR.color) +
    corner(x0 + 3, y0 + 11, 'start', TL.txt, TL.color) +
    corner(x0 + 3, y1 - 4,  'start', BL.txt, BL.color);

  // 보조선 (빈집권 임계 등) — 중심 십자선과 구분되게 색을 준다
  const guides = (L.guides || []).map(g =>
    `<line x1="${x0}" y1="${mapY(g.y).toFixed(1)}" x2="${x1}" y2="${mapY(g.y).toFixed(1)}" stroke="${g.color}" stroke-width="1" stroke-dasharray="5 4" opacity=".5"/>` +
    `<text x="${x1 - 3}" y="${(mapY(g.y) - 3).toFixed(1)}" font-size="8.5" fill="${g.color}" text-anchor="end" opacity=".85">${escAttr(g.txt)}</text>`).join('');

  // 축 라벨
  const axes =
    `<text x="${cx}" y="${y1 + 24}" font-size="9.5" fill="#8b91a7" text-anchor="middle">${escAttr(L.xAxis)}</text>` +
    `<text x="${x0 - 4}" y="${cy}" font-size="9.5" fill="#8b91a7" text-anchor="middle" transform="rotate(-90 ${x0 - 4} ${cy})">${escAttr(L.yAxis)}</text>`;

  // 라벨 슬롯팅 — 원점에서 먼 순으로 최대 18개, 세로 겹침 회피
  pts.forEach(p => {
    p._px = mapX(p.x); p._py = mapY(p.y);
    p._d2 = (p.x / xMax) * (p.x / xMax) + (p.y / yMax) * (p.y / yMax);   // 축 스케일 정규화 거리
  });
  const cand = pts.slice().sort((a, b) => b._d2 - a._d2);
  const occ = { L: [], R: [] };
  const SLOT = 12, maxLbl = Math.min(narrow ? 11 : 18, cand.length);
  let placed = 0;
  // 이름표는 버블 바깥쪽에 붙인다. 다만 가장자리 점은 그쪽에 자리가 없어 잘리므로
  // (순위 축은 점이 양끝까지 고르게 퍼져 특히 자주 발생) 폭을 재고 반대쪽으로 넘긴다.
  const lblW = p => p.name.length * 9.5 + (p.short ? 16 : 0) + 6;
  for (const p of cand) {
    if (placed >= maxLbl) break;
    let side = p._px < cx ? 'L' : 'R';
    const w = lblW(p), r0 = rOf(p.cap) + 3;
    if (side === 'L' && p._px - r0 - w < x0 - ML + 2) side = 'R';
    else if (side === 'R' && p._px + r0 + w > x1 + MR - 2) side = 'L';
    let ly = null;
    for (let step = 0; step <= 9 && ly === null; step++) {
      for (const dir of (step === 0 ? [0] : [-1, 1])) {
        const t = p._py + dir * step * SLOT;
        if (t < y0 + 7 || t > y1 - 3) continue;
        if (occ[side].every(u => Math.abs(u - t) >= SLOT - 1)) { ly = t; break; }
      }
    }
    if (ly === null) continue;
    occ[side].push(ly); p._ly = ly; p._side = side; placed++;
  }

  const bubbles = pts.map(p => {
    const r = rOf(p.cap);
    const outX = Math.abs(p.x) > xMax, outY = Math.abs(p.y) > yMax;   // 축 밖 이상치
    let lbl = '';
    if (p._ly != null) {
      const anchor = p._side === 'L' ? 'end' : 'start';
      const lx = p._side === 'L' ? p._px - r - 3 : p._px + r + 3;
      const leader = Math.abs(p._ly - p._py) > 6
        ? `<line x1="${lx}" y1="${(p._ly - 3).toFixed(1)}" x2="${p._px.toFixed(1)}" y2="${p._py.toFixed(1)}" stroke="${p.q.color}" stroke-width="0.6" opacity=".28"/>` : '';
      lbl = leader +
        `<text x="${lx.toFixed(1)}" y="${p._ly.toFixed(1)}" font-size="10" font-weight="600" text-anchor="${anchor}" fill="#eef0f6" style="paint-order:stroke;stroke:#12141c;stroke-width:3px">${escAttr(p.name)}${p.short ? '<tspan fill="#f5a623" font-size="8"> ' + p.hit + 'd</tspan>' : ''}</text>`;
    }
    const edge = (outX || outY)
      ? `<circle cx="${p._px.toFixed(1)}" cy="${p._py.toFixed(1)}" r="${(r + 2).toFixed(1)}" fill="none" stroke="${p.q.color}" stroke-width="1" stroke-dasharray="2 2" opacity=".7"/>` : '';
    return `<g data-stock-open="${p.code}" data-stock-name="${escAttr(p.name)}" data-stock-tab="market" style="cursor:pointer"><title>${escAttr(L.tipOf(p))}</title>
      ${edge}<circle cx="${p._px.toFixed(1)}" cy="${p._py.toFixed(1)}" r="${r.toFixed(1)}" fill="${p.q.color}" fill-opacity=".82" stroke="${p.q.color}" stroke-width="1.1"/>
      ${lbl}</g>`;
  }).join('');

  return `<div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);padding:2px 2px 4px">
      수급 지도 <span style="font-weight:400;color:var(--text2)">${L.sub}</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-width:560px;display:block;margin:0 auto" xmlns="http://www.w3.org/2000/svg">
      ${bg}${cross}${guides}${corners}${axes}${bubbles}
    </svg>`;
}

// ── ③ 정렬 가능 표 ───────────────────────────────────────────────────────────
function _fmTable(pts, L) {
  const cols = L.cols;
  const col  = cols.find(c => c.key === FM.sortCol) || cols[0];
  const sorted = pts.slice().sort((a, b) => {
    const ka = col.val(a), kb = col.val(b);
    if (typeof ka === 'string') return FM.sortDir === 1 ? ka.localeCompare(kb) : kb.localeCompare(ka);
    return FM.sortDir === -1 ? (kb - ka) : (ka - kb);
  });

  const arrow = k => FM.sortCol === k ? (FM.sortDir === -1 ? ' ▼' : ' ▲') : '';
  const COLS  = cols.map(c => c.w).join(' ');

  const header =
    `<div style="display:grid;grid-template-columns:${COLS};gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--border);background:var(--bg2)">
      ${cols.map(c => `<span onclick="_fmSort('${c.key}')" title="${escAttr(c.tip || '')}" style="cursor:pointer;user-select:none;font-size:calc(11px*var(--m-label));text-align:${c.align};color:${FM.sortCol === c.key ? 'var(--tg)' : 'var(--text2)'}">${escapeHtml(c.label)}${arrow(c.key)}</span>`).join('')}
    </div>`;

  const body = sorted.map((p, idx) =>
    `<div class="stock-row" data-stock-open="${p.code}" data-stock-name="${escAttr(p.name)}" data-stock-tab="market"
        style="display:grid;grid-template-columns:${COLS};gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--border);background:${idx % 2 ? 'color-mix(in srgb, var(--text) 2%, transparent)' : 'transparent'}">
        ${cols.map(c => c.cell(p)).join('')}
      </div>`).join('');

  return header + body;
}

// ── ④ 각주 (한계 명시) ───────────────────────────────────────────────────────
const _fmFootnotes = notes =>
  `<div style="padding:10px 12px;border-top:1px solid var(--border);font-size:calc(11px*var(--m-label));color:var(--text3);line-height:1.7">
    ${notes.map(n => `<div>※ ${n}</div>`).join('')}
  </div>`;

// ── ⑤ 선택 종목 추이 (2축 라인) — 원본 「1400종목 수급오실레이터 퍼센타일」(2026-10-28) 차트 형식 ──
// 좌축 = 시가총액(억원·조), 우축 = 수급오실레이터(%, 0 위 빨강 · 아래 파랑). 그 아래 원본 가로바 —
// '현재 수급 위치 P__ (최근 N개 유효 관측치)'와 P0~10·10~25·25~75·75~90·90~100 색 구간(config.js flowPosBlock).
// 예전 칸 기준선·칸 표는 원본이 가로바로 바꿔 뺐다 — 칸은 참고용 한 줄로만 남긴다(단계·빈집은 가로바 구간).
// 그림(flowOscSvg)은 종목 리포트 수급흐름 탭도 같이 씀(12-22)
function _fmOscChart(p) {
  const svg = flowOscSvg(p.ser, _fmNarrow() ? { name: p.name, w: 340, h: 190, fs: 11 } : { name: p.name });
  if (!svg) return '';
  const pos  = flowPos(p.gauge);
  const gaugeLine = p.gg
    ? `<div style="margin-top:6px;font-size:calc(11px*var(--m-label));color:var(--text2)" title="${escAttr(flowGaugeTip(p.gauge, p.gg))}">`
      + `단계 <b style="color:${p.gg.color}">${p.gg.label}</b> · 수급 칸 ${flowGaugeBar(p.gg)} ${p.gg.fill}/5`
      + ` <span>— 참고: 상위10·25%·평균·하위25·10% 중 넘어선 칸</span></div>`
    : '';
  return `<div style="font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);padding:8px 2px 2px;border-top:1px solid var(--border);margin-top:6px">
      ${escapeHtml(p.name)} 추이 <span style="font-weight:400;color:var(--text2)">시가총액(좌) · 수급오실레이터(우)</span>
    </div>
    ${svg}
    ${pos ? `<div style="margin-top:4px">${flowPosBlock(pos)}</div>` : ''}
    ${gaugeLine}`;
}

/** 종목 추이 그림 — 시가총액(좌축) + 수급오실레이터(우축, 0 위 빨강 · 아래 파랑 — 12-24, 원본은 늘 빨간 선) + 0선. ser = [{d, v, cap}]
 *  opt.w = 그림 폭(기본 470 = 수급 지도). 종목 리포트는 카드 폭을 넘겨 글자가 화면 크기 그대로 나오게
 *  (470폭을 휴대폰 340폭에 줄이면 8 글자가 6px 아래로 작아짐) · opt.fs = 글자 크기 · opt.maxW = 최대 표시 폭.
 *  좁으면(420 미만) 축 글자를 짧게('1조 2,323억' → '1.23조')·범례 값 빼서 그림 칸을 넓힘.
 *  글자·선 색은 토큰(밝은 화면에서 흰 선·흰 글자가 안 보이던 것 — 12-22) */
function flowOscSvg(ser, opt = {}) {
  if (!ser || ser.length < 2) return '';
  const fs = opt.fs || 8;
  const W = Math.round(opt.w || 470), H = opt.h || 172;
  const narrow = W < 420;
  const capLbl = narrow ? (v => Math.abs(v) >= 1e12 ? fmtJo(v, 2) : Math.round(v / 1e8).toLocaleString() + '억') : fmtCap;
  const ML = Math.round(fs * (narrow ? 4.2 : 5.5)), MR = Math.round(fs * (narrow ? 5.4 : 6.2)), MT = Math.round(fs * 3.2), MB = Math.round(fs * 3.2);
  const x0 = ML, x1 = W - MR, y0 = MT, y1 = H - MB;
  const n = ser.length;

  const caps = ser.map(o => o.cap ?? null);
  const capV = caps.filter(v => v != null);
  const oscs = ser.map(o => o.v);

  const pad = (lo, hi) => { const d = (hi - lo) || Math.abs(hi) || 1; return [lo - d * 0.12, hi + d * 0.12]; };
  const [cLo, cHi] = capV.length ? pad(Math.min(...capV), Math.max(...capV)) : [0, 1];
  const [oLo, oHi] = pad(Math.min(...oscs, 0), Math.max(...oscs, 0));

  const X  = i => x0 + (n === 1 ? 0 : i / (n - 1) * (x1 - x0));
  const YC = v => y1 - (v - cLo) / (cHi - cLo) * (y1 - y0);
  const YO = v => y1 - (v - oLo) / (oHi - oLo) * (y1 - y0);

  const path = (vals, Y) => {
    let d = '', pen = false;
    vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
    return d;
  };

  // 오실레이터는 0을 지나는 자리에서 갈라 위(up)·아래 두 선으로
  const signPath = up => {
    let d = '', pen = false;
    oscs.forEach((v, i) => {
      const p = i ? oscs[i - 1] : null;
      if (p != null && (p >= 0) !== (v >= 0)) {
        d += `${pen ? 'L' : 'M'}${X(i - 1 + p / (p - v)).toFixed(1)},${YO(0).toFixed(1)}`;
        pen = !pen;
      }
      if ((v >= 0) === up) { d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${YO(v).toFixed(1)}`; pen = true; }
    });
    return d;
  };

  const ty = fs * 0.375;   // 글자 세로 가운데 맞춤
  const zero = `<line x1="${x0}" y1="${YO(0).toFixed(1)}" x2="${x1}" y2="${YO(0).toFixed(1)}" stroke="var(--text3)" stroke-width="1" stroke-dasharray="4 3" opacity=".6"/>`;
  const tickC = [cLo + (cHi - cLo) * 0.15, cHi - (cHi - cLo) * 0.15]
    .map(v => `<text x="${x0 - 4}" y="${(YC(v) + ty).toFixed(1)}" font-size="${fs}" fill="var(--text2)" text-anchor="end">${capLbl(v)}</text>`).join('');
  const tickO = [oLo + (oHi - oLo) * 0.12, 0, oHi - (oHi - oLo) * 0.12]
    .map(v => `<text x="${x1 + 4}" y="${(YO(v) + ty).toFixed(1)}" font-size="${fs}" fill="var(--text2)">${flowOscFmt(v)}</text>`).join('');

  const md = Math.floor((n - 1) / 2);
  const dl = i => `<text x="${X(i).toFixed(1)}" y="${(y1 + fs * 1.875).toFixed(1)}" font-size="${fs}" fill="var(--text3)" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${ser[i].d.slice(5)}</text>`;

  const last = ser[n - 1];
  const aria = `${opt.name ? opt.name + ' ' : ''}시가총액과 수급오실레이터 추이 ${ser[0].d}~${last.d}, 최근 ${flowOscFmt(last.v)}`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escAttr(aria)}" style="width:100%;height:auto;max-width:${opt.maxW || 560}px;display:block" xmlns="http://www.w3.org/2000/svg">
      <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="color-mix(in srgb, var(--text) 2%, transparent)"/>
      ${zero}${tickC}${tickO}
      <path d="${path(caps, YC)}" fill="none" stroke="var(--text1)" stroke-width="1.6"/>
      <path d="${signPath(true)}" fill="none" stroke="var(--up)" stroke-width="1.6"/>
      <path d="${signPath(false)}" fill="none" stroke="var(--down)" stroke-width="1.6"/>
      <circle cx="${X(n - 1).toFixed(1)}" cy="${YO(last.v).toFixed(1)}" r="3" fill="${last.v >= 0 ? 'var(--up)' : 'var(--down)'}"/>
      ${dl(0)}${dl(md)}${dl(n - 1)}
      <text x="${x0}" y="${y0 - fs}" font-size="${fs + 0.5}" fill="var(--text1)">— 시가총액</text>
      <text x="${x0 + Math.round(fs * 7.25)}" y="${y0 - fs}" font-size="${fs + 0.5}" fill="var(--text1)"><tspan fill="var(--up)">—</tspan><tspan fill="var(--down)">—</tspan> 수급오실레이터${narrow ? '' : ` (최근 ${flowOscFmt(last.v)})`}</text>
    </svg>`;
}

// ══════════════════════════════════════════════════════════════════════════════
//  종목 하나 수급오실레이터 (12-22) — 잠깐 보기 창(stock-detail.js)·종목 리포트 수급흐름·기업 분석 검색 수급 공용.
//  빈집 모드와 같은 계산: 5일 수급 비율(_fmOscSeries, 외국인+기관) → 최근 _FM_OSC_DAYS거래일로 _fmMacdHist →
//  앞 워밍업(_FM_MACD.warmup) 버림. 백엔드 collect_flow_empty가 적는 flow_gauge의 cur·prev·p와 같다
//  (12-22 티엘비 +0.0523·−0.0439·P61 소수점까지 확인). 계산을 바꾸면 여기 하나만 — 세 화면이 같이 씀
// ══════════════════════════════════════════════════════════════════════════════
const FLOW_OSC_COLS = 'base_date,price,market_cap,foreign_net_buy,institution_net_buy';
const flowOscFmt = v => `${v >= 0 ? '+' : ''}${v.toFixed(3)}%`;   // 수급 지도와 같은 소수 셋째 자리

/** 종목 하나의 오실레이터 — dates의 최근 _FM_OSC_DAYS거래일 자료로 계산하고 그림에서는 앞 워밍업을 버린다.
 *  수급 위치(p·n·d5)는 원본처럼 버리지 않은 최근 60개로. 이력이 모자라면 null.
 *  blank = 판정 행의 빈칸 표시(flow_gauge.b) — dates의 마지막 날이 판정일일 때만 넘긴다. 오늘 거래가 멈춘 종목('fi')은 그날 행이 없어도 이어 간다 */
function _fmOscOf(s, dates, inv = 'both', blank = '') {
  const last = dates[dates.length - 1];
  if (!s.days[last] && blank !== 'fi') return null;     // 마지막 날 자료가 없다 — 어제 값을 오늘 것처럼 보이지 않게
  if (blank && s.days[last]) s.days[last].b = blank;
  if (inv === 'both' && _fmOneSided(s, dates)) return null;
  const oscIdx = Math.max(0, dates.length - _FM_OSC_DAYS) + _FM_OSC_N - 1;
  const oscFrom = dates[Math.min(oscIdx, dates.length - 1)];
  const at = new Map(_fmOscSeries(s, dates, _fmOscNet(inv)).map(o => [o.d, o]));
  let cap = null;
  const full = _fmMacdHist(dates.filter(d => d >= oscFrom).map(d => {
    cap = s.days[d]?.cap || cap;
    return at.get(d) || { d, v: null, cap };             // 빈칸 — 시가총액 선은 앞 값을 잇는다
  }));
  const ser = full.slice(_FM_MACD.warmup);
  if (ser.length < 2) return null;
  const cur = ser[ser.length - 1].v, prev = ser[ser.length - 2].v;
  const gauge = Object.assign({ lv: flowLevels(ser.map(o => o.v)), cur, prev }, flowPosOf(full.map(o => o.v)) || {});
  return { ser, cur, prev, d: ser[ser.length - 1].d, gauge };
}

/** market_data 행(FLOW_OSC_COLS, 순서 무관) → { ser: [{d, v, cap}], cur, prev, d, gauge } · 이력이 모자라면 null.
 *  upTo = 이 날짜까지만 — 판정(flow_gauge) 기준일에 맞춰 그림 끝과 가로바가 같은 날을 보게.
 *  gauge = 그 판정 행의 flow_gauge — 그날이 빈칸인 투자자(b)를 읽는다 */
function flowOscOf(rows, upTo, gauge) {
  const s = { days: {} }, dates = [];
  for (const r of rows || []) {
    // 외국인 순매수가 빈 날(장중 오늘·수집 전)은 뺀다 — 수급 지도 조회(.not foreign_net_buy is null)와 같게
    if (!r || r.foreign_net_buy == null || (upTo && r.base_date > upTo) || s.days[r.base_date]) continue;
    s.days[r.base_date] = { f: r.foreign_net_buy, i: r.institution_net_buy, p: r.price, cap: r.market_cap };
    dates.push(r.base_date);
  }
  const blank = upTo && gauge?.b || '';
  if (blank === 'fi' && !s.days[upTo]) dates.push(upTo);   // 오늘 거래가 멈춘 종목 — 그날 수급은 다음 날에야 0으로 채워진다
  if (dates.length < _FM_OSC_N + _FM_MACD.warmup + 2) return null;
  dates.sort();
  return _fmOscOf(s, dates, 'both', dates[dates.length - 1] === upTo ? blank : '');   // 투자자 = 외국인+기관(수급 지도 기본·백엔드 판정과 같음)
}

/** 종목 하나의 오실레이터 원자료 — 시세 보관(120일, 거래일 약 83개)이 다 들어오게 */
async function flowOscRowsQ(code) {
  const { data, error } = await sb.from('market_data').select(FLOW_OSC_COLS).eq('stock_code', code)
    .not('foreign_net_buy', 'is', null).order('base_date', { ascending: false }).limit(130);
  if (error) throw error;
  return data || [];
}

// 추이 차트에 띄울 종목 교체 — 원자료는 그대로라 재집계만
function switchFmSel(code) {
  FM.sel = (FM.sel === code) ? null : code;
  _fmRender();
}

// ══════════════════════════════════════════════════════════════════════════════
//  빈집 모드 — 원본 가로바의 두 값을 두 축으로(머리말 ①)
// ══════════════════════════════════════════════════════════════════════════════
function _fmRenderEmpty(el, raw, availDays) {
  const pts = [], thin = [], last = raw.dates[raw.dates.length - 1];
  for (const s of Object.values(raw.byCode)) {
    const blank = FM.fv?.date === last ? FM.fv.byCode[s.code]?.flow_gauge?.b : '';
    const o = _fmOscOf(s, raw.dates, FM.inv, blank);
    const pos = o?.d === last ? flowPos(o.gauge) : null;
    if (!pos) { thin.push(s.name); continue; }      // 관측치 20개가 안 되거나 한쪽 투자자가 늘 비었거나 기준일 자료가 없다(원본과 같게)
    const lf = FM.fv?.byCode?.[s.code]?.lead_flags;
    const lead = lf ? !!lf.lead : null;
    pts.push({
      code: s.code, name: s.name, cap: s.cap, ...o, pos, lead, gg: flowGauge(o.gauge),
      x: pos.d5 ?? 0, y: pos.p - 50, q: _fmZone(o.gauge, lead),
      short: pos.n < FLOW_POS.win, hit: pos.n,
    });
  }

  // 기준일 배지 — 수급이 실제로 있는 마지막 날 (FM.latest는 장중 오늘을 가리켜 하루 앞섬)
  const dEl = document.getElementById('fm-date');
  if (dEl) dEl.innerHTML = `${last} <span style="color:var(--text3)">기준 · 최근 ${FLOW_POS.win}거래일과 비교</span>`;

  if (!pts.length) { el.innerHTML = _fmEmpty(`${FM.ind} — 선택 조건에 표시할 종목이 없습니다`); return; }

  const hi = [];
  const secs = FM.fv?.sectors || [];
  if (secs.length && pts.some(p => p.lead != null)) {
    const leads = secs.filter(x => x.leading);
    hi.push(`<span style="color:var(--text2)">주도 업종</span> `
      + `<span style="color:var(--text1)" title="${escAttr(leads.map(x => `${x.name}: 모멘텀 ${x.mom_rank}위·매수 ${x.buy_rank}위`).join(' · '))}">`
      + `${leads.map(x => escapeHtml(x.name)).join(' · ') || '없음'}</span> `
      + `<span style="color:var(--text3)">(이 테마 ${pts.filter(p => p.lead).length}/${pts.length}종목 소속)</span>`);
  }
  const byP  = pts.slice().sort((a, b) => a.pos.p - b.pos.p);
  const best = byP.find(p => p.q.key === 'fill') || byP[0];
  hi.push(`<span style="color:var(--text2)">위치가 가장 낮은 ${best.q.key === 'fill' ? '빈집' : '종목'}</span> <b style="color:var(--text1)">${escapeHtml(best.name)}</b> <span style="color:${best.q.color};font-weight:700">${_flowPosP(best.pos)}</span>`);
  const stN = {};
  pts.forEach(p => { if (p.gg) stN[p.gg.key] = (stN[p.gg.key] || 0) + 1; });
  const stOrder = ['start', 'fill', 'drain', 'top', 'turn'].filter(k => stN[k]);
  if (stOrder.length)
    hi.push(`<span style="color:var(--text2)">수급 단계</span> `
      + stOrder.map(k => `<b style="color:${FLOW_STAGE[k].color}" title="${escAttr(FLOW_STAGE[k].tip)}">${FLOW_STAGE[k].label} ${stN[k]}</b>`).join(' · '));

  // 추이 차트 대상 — 사용자가 고른 종목, 없으면 위치가 가장 낮은 빈집(없으면 가장 낮은 종목)
  const selPt   = pts.find(p => p.code === FM.sel) || best;
  const selCode = selPt.code;
  const who = { foreign: '외국인', inst: '기관' }[FM.inv];

  const L = {
    quads: Object.values(_FM_ZE),
    hi,
    sub:   `세로=수급 위치 · 가로=5거래일 변화 · 버블=시총 · 클릭→종목 상세`,
    xAxis: `← 비워지는 중   ·   5거래일 전 위치와의 차(%p)   ·   채워지는 중 →`,
    yAxis: `← 낮음   수급 위치   높음 →`,
    yMax:  50,
    bands: [{ lo: -50, hi: FLOW_EMPTY_P - 50, color: _FM_ZE.fill.color }, { lo: FLOW_TURN_P - 50, hi: 50, color: _FM_ZE.top.color }],
    guides: [{ y: FLOW_EMPTY_P - 50, txt: `P${FLOW_EMPTY_P} — 아래가 빈집`, color: _FM_ZE.fill.color },
             { y: FLOW_TURN_P - 50, txt: `P${FLOW_TURN_P}`, color: _FM_ZE.high.color }],
    corners: [
      { txt: '많이 찼고 더 차는 중', color: _FM_ZE.top.color },    // 우상
      { txt: '비었다가 차는 중',     color: _FM_ZE.fill.color },   // 우하
      { txt: '많이 찼다가 비는 중',  color: _FM_ZE.top.color },    // 좌상
      { txt: '비었고 더 비는 중',    color: _FM_ZE.fill.color },   // 좌하
    ],
    tipOf: p => `${p.name} · ${flowPosTip(p.pos)}${p.gg ? ` · ${p.gg.label}` : ''}`
      + (p.lead == null ? '' : p.lead ? ' · 주도 업종' : ' · 주도 업종 밖'),
    cols: [
      // 행 클릭은 종목 상세(위임). 추이 버튼은 <button>이라 위임에서 제외된다. 정렬은 시총 차례
      { key: 'name', label: '종목 · 시총', align: 'left', w: 'minmax(0,1.35fr)', val: p => p.cap,
        cell: p => _fmNameCell(p, `<button onclick="switchFmSel('${p.code}')" title="추이 차트 보기"
              style="flex-shrink:0;border:none;cursor:pointer;border-radius:var(--radius-tag);padding:1px 4px;line-height:1.2;font-size:calc(11px*var(--m-label));
              background:${p.code === selCode ? _FM_ZE.fill.color : 'var(--bg2)'};color:${p.code === selCode ? '#141414' : 'var(--text2)'}">추이</button>`) },
      { key: 'sh', label: '수급 위치', align: 'right', w: 'minmax(64px,1fr)', val: p => p.pos.p,
        tip: `오늘 오실레이터가 최근 ${FLOW_POS.win}거래일 가운데 놓인 자리 — 0이 가장 낮고 100이 가장 높다`,
        cell: p => `<div style="text-align:right;white-space:nowrap" title="${escAttr(flowGaugeTip(p.gauge, p.gg))}">
            <div style="font-size:calc(13px*var(--m-body));font-weight:700;color:var(--text1)">${_flowPosP(p.pos)}</div>${flowPosBar(p.pos)}</div>` },
      { key: 'med', label: '5거래일 변화', align: 'right', w: 'minmax(56px,0.8fr)', val: p => p.pos.d5 ?? -999,
        tip: '5거래일 전 수급 위치와의 차',
        cell: p => `<div style="text-align:right;font-size:calc(12px*var(--m-sub));color:var(--text1)">${_flowPosD5(p.pos) || '—'}</div>` },
      // 같은 구간 안에서는 위치가 낮은 종목이 위로 (prio 간격 1000 > P 최대 100)
      { key: 'quad', label: '구분 · 단계', align: 'center', w: 'minmax(80px,1fr)', val: p => p.q.prio * 1000 - p.pos.p,
        tip: `P${FLOW_TOP_P} 이상이면 다 찼다, P${FLOW_TURN_P} 이상에서 내려오면 꺾임, 빈집에서 오르면 이제 시작`,
        cell: p => `<div style="text-align:center;font-size:calc(11px*var(--m-label));white-space:nowrap">
            <span title="${escAttr(p.q.tip)}" style="font-weight:700;color:${p.q.color};background:${p.q.bg};border-radius:var(--radius-tag);padding:2px 6px">${p.q.short}</span>
            <div style="margin-top:3px;color:var(--text2)">${p.gg ? p.gg.label : '—'}</div>
          </div>` },
    ],
    notes: [
      ...(who ? [`지금은 <b>${who}만</b> 따로 본 위치입니다. 앱의 다른 화면은 외국인과 기관을 합쳐 빈집을 정하므로 다를 수 있습니다.`] : []),
      `<b>수급 위치(P)</b>는 오늘 수급 오실레이터가 최근 ${FLOW_POS.win}거래일 가운데 어디쯤인지입니다. P0이 가장 낮고 P100이 가장 높습니다. 원본 차트 아래 가로바의 값이고, 구간도 P10 · P25 · P75 · P90으로 원본과 같습니다.`,
      `<b>빈집</b>은 P${FLOW_EMPTY_P} 미만입니다. 기업분석 표 · 지켜볼 종목 · 주도 업종 카드와 같은 기준입니다. 주도 업종(모멘텀 상위와 매수 상위에 모두 든 업종) 밖이면 <b>빈집·비주도</b>로 따로 적습니다.`,
      `<b>수급 오실레이터</b>는 외국인과 기관 순매수의 ${_FM_OSC_N}일 합 ÷ 그날 시가총액(%)을 EMA${_FM_MACD.fast} − EMA${_FM_MACD.slow}로 바꾸고 시그널(EMA${_FM_MACD.sig})을 뺀 값입니다. 원본처럼 늘 최근 ${_FM_OSC_DAYS}거래일 자료로 계산합니다.`,
      `오늘 외국인이나 기관이 사지도 팔지도 않은 종목과 거래가 멈춘 종목은 원본처럼 그날을 <b>빈칸</b>으로 두고 앞 값을 이어 갑니다.`,
      `원본은 거래소의 순매수 <b>금액</b>을 쓰고 우리는 <b>순매수 수량 × 종가</b>로 셉니다. 확정 대금과 소수점 아래에서 다를 수 있습니다.`,
      `빈집은 채워질 <b>가능성</b>이 있는 자리일 뿐 확정이 아닙니다. 매수 추천이 아닙니다.`,
      ...(thin.length ? [`이력이 짧거나 거래가 오래 멈춰 위치를 잴 수 없는 ${thin.length}종목은 뺐습니다: ${escapeHtml(thin.slice(0, 6).join(' · '))}${thin.length > 6 ? ' 외' : ''}`] : []),
    ],
  };

  el.innerHTML =
    _fmSummary(pts, L) +
    `<div style="display:flex;flex-wrap:wrap;gap:0;align-items:stretch">
       <div style="flex:2 1 380px;min-width:320px;padding:4px 8px 8px;box-sizing:border-box">
         ${_fmScatter(pts, L)}
         ${_fmOscChart(selPt)}
       </div>
       <div style="flex:3 1 460px;min-width:330px;border-left:1px solid var(--border);box-sizing:border-box">
         ${_fmTable(pts, L)}
       </div>
     </div>` +
    _fmFootnotes(L.notes);
}
