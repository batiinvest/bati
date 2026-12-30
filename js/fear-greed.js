// fear-greed.js — 오늘의 시황: 한국 피어앤그리드(Fear & Greed) 카드 (코스피·코스닥)
// [원본] 태린이아빠 대시보드 v11.82~83 '한국 피어앤그리드 오실레이터'(Option 2 + MA60) 계산을 그대로 옮김
//   6요소: ① 125일 모멘텀 20% ② ATM 풋/콜(5일 평균 매수 거래량, 역방향) 20% ③ VKOSPI(역방향) 20%
//          ④ 국고채 10년 − 5년 금리(금투협 최종호가수익률) 10% ⑤ 10년 − 5년 국채선물지수 10% ⑥ RSI 10일 20%
//   각 요소를 계산 구간 안에서 MinMax(0~1)로 맞춘 뒤 가중합 → 0~100.
//   EMA20 = 지수의 20일 지수이동평균, 오실레이터 = 지수(0~1)의 MACD(12,26) − 시그널(9).
//   국면 = 지수 종가 대 60일선 — 첫 60일선 날의 위/아래로 시작, 반대가 3거래일 연속이면 그날부터 바꿈.
//   P10 · P90 = 계산 구간 전체 오실레이터의 10% · 90% 분위(원본도 '사후 참고선'이라고 적음).
//   계산 구간 = 최근 1년 원자료(원본이 1년치 엑셀로 돌리는 것과 같게). 125일 이동평균이
//   앞 반년을 쓰므로 지수는 뒤 반년쯤만 나온다(원본과 같음).
//   국고채 금리(market_snapshot kind='kr_ktb_yields')가 아직 없으면 옛 식(09-18판: 5요소 × 20%, ④ 없음)으로 그린다.
// 데이터: fear_greed_daily (백엔드 collect_fear_greed.py가 평일 18:22 수집) + 국고채 금리(같은 잡, ECOS)
// 의존: config.js (sb, chartTheme, setAsOf), Chart.js

const FG = {
  market: 'kospi',   // kospi | kosdaq
  rows: null,        // 원자료 (오름차순)
  ktb: null,         // 국고채 금리 { 'YYYY-MM-DD': [5년, 10년] } (없으면 옛 식)
  result: null,      // { kospi: [...], kosdaq: [...] } 계산 결과 캐시 (배열에 p10 · p90 · v2 속성)
  chart: null,
  oscChart: null,
  missing: false,    // 테이블 미생성 (sql/fear_greed.sql 실행 전)
};

const FG_WINDOW_DAYS = 365;      // 계산 구간(원자료)
// 원본 v11.82~83 'Option 2' — 모멘텀 · 풋/콜 · VKOSPI · RSI 20%씩, 국고채 금리차 · 국채선물 차이 10%씩
const FG_KR_W = { mom: .2, pc: .2, vol: .2, ktb: .1, fut: .1, rsi: .2 };
const FG_REGIME_MA = 60, FG_REGIME_CONFIRM = 3;
const FG_COLORS = { fg: '#1565C0', ema: '#F57C00', price: '#8590ad', ma: SERIES_PAL[2] };
// 두 차트의 x축을 맞추려고 좌·우 축 폭을 고정한다
const FG_AXIS_L = 40, FG_AXIS_R = 46;
const _fgFixW = w => ({ afterFit: sc => { sc.width = w; } });

// 원본 그래프 기준선(20·50·80)으로 나눈 구간
const FG_ZONES = [[0, 20, '극단적 공포'], [20, 50, '공포'], [50, 80, '탐욕'], [80, 100, '극단적 탐욕']];
function fgZone(v) {
  if (v == null) return { label: '—', color: 'var(--text2)', i: -1 };
  if (v < 20) return { label: '극단적 공포', color: 'var(--down)', i: 0 };
  if (v < 50) return { label: '공포',       color: 'var(--down)', i: 1 };
  if (v < 80) return { label: '탐욕',       color: 'var(--up)',   i: 2 };
  return             { label: '극단적 탐욕', color: 'var(--up)',   i: 3 };
}

// ── 순수 계산 (원본 pandas 코드와 같은 식) ──────────────────────────────

function _fgRolling(arr, w, fn) {
  return arr.map((_, i) => {
    if (i < w - 1) return null;
    const win = arr.slice(i - w + 1, i + 1);
    return win.some(v => v == null) ? null : fn(win);
  });
}
const _fgMean = a => a.reduce((s, v) => s + v, 0) / a.length;

// pandas ewm(span, adjust=False): 첫 유효값에서 시작, 빈 값은 직전 값을 잇는다
function _fgEwm(arr, span) {
  const a = 2 / (span + 1);
  let prev = null;
  return arr.map(v => {
    if (v == null) return prev;
    prev = prev == null ? v : a * v + (1 - a) * prev;
    return prev;
  });
}

// pandas rolling mean RSI (원본 calculate_rsi)
function _fgRsi(close, w = 10) {
  const d = close.map((v, i) => (i && v != null && close[i - 1] != null) ? v - close[i - 1] : null);
  const gain = _fgRolling(d.map(x => x == null ? null : Math.max(x, 0)), w, _fgMean);
  const loss = _fgRolling(d.map(x => x == null ? null : Math.max(-x, 0)), w, _fgMean);
  return gain.map((g, i) => {
    const l = loss[i];
    if (g == null || l == null) return null;
    if (l === 0) return g > 0 ? 100 : null;
    return 100 - 100 / (1 + g / l);
  });
}

// ATM 풋/콜 = 5일 평균 매수 거래량 비율. 빠진 날이 있어도 5일 중 3일 이상이면 평균
function _fgMa5Loose(arr) {
  return arr.map((_, i) => {
    const win = arr.slice(Math.max(0, i - 4), i + 1).filter(v => v != null && v > 0);
    return (i >= 4 && win.length >= 3) ? _fgMean(win) : null;
  });
}

// 60일선 국면 — 원본 build_fg_from_excel: 첫 60일선 날의 위/아래로 시작하고,
//   반대 쪽이 confirm 거래일 연속이면 그날부터 바꾼다(값이 없는 날은 연속 수를 0으로).
function _fgRegime(price, ma = FG_REGIME_MA, confirm = FG_REGIME_CONFIRM) {
  const avg = _fgRolling(price, ma, _fgMean);
  let state = null, streak = 0;
  const regime = price.map((p, i) => {
    const m = avg[i];
    if (p == null || m == null) { streak = 0; return null; }
    const raw = p > m ? 'bull' : 'bear';
    if (state == null) state = raw;
    else if (raw === state) streak = 0;
    else if (++streak >= confirm) { state = raw; streak = 0; }
    return state;
  });
  return { avg, regime };
}

// pandas Series.quantile(q) 기본값(linear 보간)
function _fgQuantile(vs, q) {
  const s = [...vs].sort((a, b) => a - b);
  if (!s.length) return null;
  const h = (s.length - 1) * q, lo = Math.floor(h);
  return lo + 1 < s.length ? s[lo] + (h - lo) * (s[lo + 1] - s[lo]) : s[lo];
}

// rows: 오름차순 원자료, col: 'kospi' | 'kosdaq', ktb: { 'YYYY-MM-DD': [5년, 10년] } | null
// 반환: [{date, price, fg, ema20, osc, ma60, regime, comp:{mom,pc,vol,ktb?,fut,rsi}}] (fg 있는 날만)
//   배열 속성: v2(새 식 여부) · p10 · p90(오실레이터 분위)
function computeFearGreed(rows, col, ktb = null) {
  const rs = rows.filter(r => r[col] != null);
  const price = rs.map(r => +r[col]);
  const ma125 = _fgRolling(price, 125, _fgMean);
  const feat = {
    mom:  price.map((p, i) => ma125[i] == null ? null : (p - ma125[i]) / ma125[i] * 100),
    pc:   (() => {
      const put = _fgMa5Loose(rs.map(r => r.put_vol == null ? null : +r.put_vol));
      const call = _fgMa5Loose(rs.map(r => r.call_vol == null ? null : +r.call_vol));
      return put.map((p, i) => (p == null || !call[i]) ? null : p / call[i]);
    })(),
    vol:  rs.map(r => r.vkospi == null ? null : +r.vkospi),
    fut:  rs.map(r => (r.bond10 == null || r.bond5 == null) ? null : r.bond10 - r.bond5),
    rsi:  _fgRsi(price, 10),
  };
  // 새 식: 국고채 10년 − 5년 금리차를 더하고 채권 두 요소는 10%씩. 금리가 없는 날은 계산에서 빠진다(원본은 오류).
  //   다만 ECOS가 그날 금리를 늦게 올리면 마지막 금리 날짜 뒤(꼬리)만 그 값을 이어 쓴다 — 다음 수집 때 바로잡힌다.
  const v2 = !!ktb;
  const ktbLast = v2 ? Object.keys(ktb).sort().pop() : null;
  if (v2) feat.ktb = rs.map(r => {
    const y = ktb[r.base_date] || (r.base_date > ktbLast ? ktb[ktbLast] : null);
    return y ? y[1] - y[0] : null;
  });
  // 탐욕 쪽이 1이 되게 — 풋/콜·변동성은 뒤집는다
  const res = fgComputeCore(rs.map(r => r.base_date), price, feat, ['pc', 'vol'], v2 ? FG_KR_W : null);
  const { avg, regime } = _fgRegime(price);
  const at = new Map(rs.map((r, i) => [r.base_date, i]));
  res.forEach(r => { const i = at.get(r.date); r.ma60 = avg[i]; r.regime = regime[i]; });
  res.v2 = v2;
  res.ktbCarried = v2 && res.length > 0 && res[res.length - 1].date > ktbLast ? ktbLast : null;   // 이어 쓴 마지막 금리 날짜
  res.p10 = _fgQuantile(res.map(r => r.osc), 0.10);
  res.p90 = _fgQuantile(res.map(r => r.osc), 0.90);
  return res;
}

// 공통 계산 — 한국(위)과 미국(us-market.js)이 같이 쓴다.
//   dates · price: 같은 길이 배열, feat: {요소 키: 값 배열}, invert: 뒤집을 키(낮을수록 탐욕)
//   weights: {요소 키: 비중} — 없으면 모든 요소 같은 비중(미국 · 옛 한국 식)
//   반환: [{date, price, fg, ema20, osc, comp:{키: 0~100}}] (모든 요소가 있는 날만)
function fgComputeCore(dates, price, feat, invert = [], weights = null) {
  const keys = Object.keys(feat);
  const valid = dates.map((_, i) => keys.every(k => feat[k][i] != null && isFinite(feat[k][i])));

  // MinMax: 유효 행 전체 기준 (원본 MinMaxScaler.fit_transform)
  const scaled = {};
  keys.forEach(k => {
    const vs = feat[k].filter((_, i) => valid[i]);
    const lo = Math.min(...vs), hi = Math.max(...vs);
    scaled[k] = feat[k].map((v, i) => !valid[i] ? null : (hi > lo ? (v - lo) / (hi - lo) : 0));
  });

  const comp = i => Object.fromEntries(keys.map(k => [k, invert.includes(k) ? 1 - scaled[k][i] : scaled[k][i]]));
  const w = k => weights ? weights[k] : 1 / keys.length;
  const idx = dates.map((_, i) => {
    if (!valid[i]) return null;
    const c = comp(i);
    return keys.reduce((s, k) => s + c[k] * w(k), 0);
  });

  const e12 = _fgEwm(idx, 12), e26 = _fgEwm(idx, 26);
  const macd = idx.map((_, i) => (e12[i] == null || e26[i] == null) ? null : e12[i] - e26[i]);
  const sig = _fgEwm(macd, 9);
  const ema20 = _fgEwm(idx, 20);

  const out = [];
  dates.forEach((d, i) => {
    if (idx[i] == null) return;
    const c = comp(i);
    out.push({
      date:  d,
      price: price[i],
      fg:    idx[i] * 100,
      ema20: ema20[i] * 100,
      osc:   macd[i] - sig[i],
      comp:  Object.fromEntries(keys.map(k => [k, c[k] * 100])),
    });
  });
  return out;
}

// ── 원저자 시장 규칙 — 태린이아빠 「외국인기관수급오실레이터(700)」 '일관성' 시트 원문 + 사실 (10-03) ──
//  원본은 글로 적은 규칙이라 '피크'·'과매도 영역'의 수치 기준이 없다 → 판정하지 않고(사용자 결정 '원본 문장 + 사실만')
//  원문 옆에 오실레이터 흐름과 코스닥 3일선 위치만 보인다. 오실레이터 모양은 아래 막대 차트로 본다.
const FG_RULE_SELL = '피어앤그리드오실레이터가 피크치면 기계적 비중 축소 · 인버스는 시장이 크게 망가질 가능성 있을때만 하고 · 평소에는 현금 30% 확보로 마무리';
const FG_RULE_BUY  = '피어앤그리드 오실레이터가 과매도 영역 + 코스닥 지수 3일선 오후장에 회복 여부';

function _fgRulesHTML(res, rows) {
  if (res.length < 3) return '';
  const fs = 'font-size:calc(11px*var(--m-label))';
  const last = res[res.length - 1], prev = res[res.length - 2];
  // 오실레이터가 같은 방향으로 며칠째인지
  const up = last.osc > prev.osc;
  let run = 1;
  for (let i = res.length - 2; i > 0 && (res[i].osc > res[i - 1].osc) === up; i--) run++;
  // 코스닥 종가와 3일선(종가 3개 평균) — 오늘과 전날
  const kq = (rows || []).filter(r => r.kosdaq != null).map(r => +r.kosdaq);
  const ma3 = k => k >= 2 ? (kq[k] + kq[k - 1] + kq[k - 2]) / 3 : null;
  const n = kq.length - 1, m0 = ma3(n), m1 = ma3(n - 1);
  const pos = (c, m) => m == null ? '—' : c > m ? '위' : c < m ? '아래' : '같음';
  const num = v => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const mkt = FG.market === 'kospi' ? '코스피' : '코스닥';
  const quote = (h, t) => `<div style="${fs};color:var(--text1);margin-top:4px"><b>${h}</b> <span style="color:var(--text2)">「${escapeHtml(t)}」</span></div>`;
  const fact = t => `<div style="${fs};color:var(--text1);padding-left:10px">· ${t}</div>`;
  return `<div style="padding:.45rem 1rem .55rem;border-bottom:1px solid var(--border)">
    <div style="${fs};color:var(--text2)"><b style="color:var(--text1)">원저자 시장 규칙</b> — 태린이아빠 '일관성' 시트 원문 + 오늘의 사실</div>
    ${quote('1. 시장 매도조건', FG_RULE_SELL)}
    ${fact(`${mkt} 오실레이터 ${_fgSigned(last.osc)} (전날 ${_fgSigned(prev.osc)}) — ${run}일째 ${up ? '오름' : '내림'} · 0선 ${last.osc > 0 ? '위' : last.osc < 0 ? '아래' : ''}`)}
    ${quote('3. 시장 매수 조건', FG_RULE_BUY)}
    ${n >= 3 ? fact(`코스닥 종가 ${num(kq[n])} · 3일선 ${num(m0)} → ${pos(kq[n], m0)} (전날 ${pos(kq[n - 1], m1)}) — 장중 값이 없어 종가로 봄`) : ''}
    <div style="${fs};color:var(--text3);margin-top:4px">원본에 '피크'·'과매도 영역'의 수치 기준이 없어 판정하지 않습니다. 오실레이터 흐름은 아래 막대로 봅니다.</div>
  </div>`;
}

// ── 오늘 위치 — 큰 숫자 하나 + 한 문장 + 위치 자(config.js posRuler) (12-24) ──
//  동그라미 = 지난 자리(거래일 기준 21일 = 한 달, 5일 = 일주일), 자료가 모자라면 그 점은 뺀다. 눈금 = 구간 경계 20·50·80.
//  EMA20(20일 지수이동평균)은 문장으로만 — 선은 아래 차트에. 미국 카드(us-market.js)도 같이 쓴다
function _fgScaleHTML(res) {
  const last = res[res.length - 1], prev = res[res.length - 2];
  const zone = fgZone(last.fg);
  const past = [[21, '한 달 전'], [5, '일주일 전'], [1, '전일']]
    .filter(([n]) => res.length - 1 - n >= 0)
    .map(([n, label]) => ({ label, v: res[res.length - 1 - n].fg }));
  const f1 = v => v.toFixed(1);
  const d = +f1(last.fg) - +f1(prev.fg), e = +f1(last.fg) - +f1(last.ema20);
  const say = (Math.abs(d) < 0.05 ? '전일과 같고' : `전일보다 ${f1(Math.abs(d))} ${d > 0 ? '올랐고' : '내렸고'}`)
    + `, <span title="20일 지수이동평균(EMA20) — 아래 차트의 주황 선">20일 평균</span> ${f1(last.ema20)}`
    + (Math.abs(e) < 0.05 ? '와 같습니다.' : `보다 ${e > 0 ? '높습니다' : '낮습니다'}.`);
  const aria = `0에서 100 사이 ${f1(last.fg)}, ${zone.label} 구간. ` + past.map(p => `${p.label} ${f1(p.v)}`).join(', ');
  return `
    <div class="fg-now">
      <div class="fg-read"><b>${f1(last.fg)}</b><span style="color:${zone.color}">${zone.label}</span></div>
      <div class="fg-say">${say}</div>
    </div>
    <div class="fg-rule" data-x="${last.fg.toFixed(2)}" data-from="${prev.fg.toFixed(2)}">
      ${posRuler(last.fg, { cls: 'pr-l', aria, ticks: FG_ZONES.slice(1).map(z => z[0]), past: past.map(p => [p.v, `${p.label} ${f1(p.v)}`]) })}
      <div class="fg-zones">${FG_ZONES.map(([lo, hi, name], i) =>
        `<span class="${i === zone.i ? 'on' : ''}" style="flex:${hi - lo}" title="${lo}~${hi}">${name}</span>`).join('')}</div>
      ${past.length ? `<div class="fg-past">동그라미는 ${past.map(p => `<span>${p.label} ${f1(p.v)}</span>`).join(', ')}</div>` : ''}
    </div>`;
}

// 바늘을 전일 자리에서 오늘 자리로 한 번 옮긴다(움직임은 이것 하나 — style.css .fg-rule .pr-n)
function _fgPlaceScale(el) {
  const rule = el.querySelector('.fg-rule'), pin = rule?.querySelector('.pr-n');
  if (!pin) return;
  const at = x => { pin.style.left = `${Math.max(0, Math.min(100, x))}%`; };
  rule.classList.add('fg-still');
  at(+rule.dataset.from);
  void rule.offsetWidth;   // 시작 자리를 먼저 확정해야 옮겨 가는 모습이 보인다
  rule.classList.remove('fg-still');
  void rule.offsetWidth;   // (rAF는 숨은 탭에서 멈춰 바늘이 전일 자리에 남을 수 있어 쓰지 않는다)
  at(+rule.dataset.x);
}

// 차트 범례 — 차트 바로 아래 (선 색은 FG_COLORS와 같게)
//   먼저 보이는 것은 선 셋뿐(12-24 범례 줄이기). 60일선 · 국면 띠 · 오실레이터 P10/P90은 '보조선 보기'를 눌렀을 때만 그리고 설명한다.
//   지금 국면 한 줄은 늘 보인다. res는 한국 카드만(미국 카드는 넘기지 않음 — 보조선이 없다)
const _FG_AUX_KEY = 'bati-fg-aux';
FG.aux = (() => { try { return localStorage.getItem(_FG_AUX_KEY) === '1'; } catch (e) { return false; } })();
function toggleFgAux() {
  FG.aux = !FG.aux;
  try { localStorage.setItem(_FG_AUX_KEY, FG.aux ? '1' : '0'); } catch (e) { /* 이번 화면에만 */ }
  _fgDrawKr();
  document.querySelector('#fg-legend button')?.focus({ preventScroll: true });
}
function _fgLegendHTML(mktName, res = null) {
  const key = (sw, text) => `<span><i style="${sw}"></i>${text}</span>`;
  let html = key(`background:${FG_COLORS.fg}`, '피어앤그리드')
    + key(`background:${FG_COLORS.ema}`, '20일 평균')
    + key(`background:${FG_COLORS.price}`, `${mktName} 지수 (오른쪽 눈금)`);
  const last = res?.[res.length - 1];
  if (last?.regime) {
    if (FG.aux) {
      html += key(`height:0;border-top:1px dashed ${FG_COLORS.ma}`, `${mktName} ${FG_REGIME_MA}일선`)
        + key('height:8px;width:10px;background:color-mix(in srgb,var(--up) 22%,transparent)', '상승 국면')
        + key('height:8px;width:10px;background:color-mix(in srgb,var(--down) 22%,transparent)', '하락 국면');
      if (res.p10 != null) html += key('height:0;border-top:1px dashed var(--text2)', '오실레이터 P10 · P90 (계산 구간 전체 분위, 사후 참고선)');
    }
    html += `<button type="button" aria-pressed="${FG.aux}" onclick="toggleFgAux()">${FG.aux ? '보조선 숨기기' : '보조선 보기'}</button>`;
    const up = last.regime === 'bull';
    html += `<div class="fg-legend-note">지금 <b style="color:${up ? 'var(--up)' : 'var(--down)'}">${up ? '상승' : '하락'} 국면</b>
      — 종가 ${last.price.toLocaleString(undefined, { maximumFractionDigits: 2 })} · ${FG_REGIME_MA}일선 ${last.ma60.toLocaleString(undefined, { maximumFractionDigits: 2 })}
      (반대 쪽이 ${FG_REGIME_CONFIRM}거래일 이어져야 바뀜)</div>`;
  }
  if (res?.ktbCarried) html += `<div class="fg-legend-note">국고채 금리가 ${res.ktbCarried}까지만 올라와 있어 그 뒤 날은 마지막 금리로 계산했습니다 — 다음 수집 때 바로잡힙니다.</div>`;
  if (res && !res.v2) html += '<div class="fg-legend-note">국고채 금리 자료가 아직 없어 옛 식(5요소 20%씩)으로 계산했습니다. 금리가 들어오면 원본 새 식(금리차 · 국채선물 각 10%)으로 바뀝니다.</div>';
  return html;
}
// 한국 카드의 범례와 차트만 다시(위치 자·규칙은 그대로)
function _fgDrawKr() {
  const canvas = document.getElementById('fg-chart'), res = FG.result?.[FG.market] || [];
  if (!canvas || res.length < 2) return;
  const mktName = FG.market === 'kospi' ? '코스피' : '코스닥';
  const legendEl = document.getElementById('fg-legend');
  if (legendEl) legendEl.innerHTML = _fgLegendHTML(mktName, res);
  fgDrawCharts(FG, canvas, document.getElementById('fg-osc-chart'), res, mktName);
}

// ── 로드·렌더 ──────────────────────────────────────────────────────────

function _fgSet(rows, ktb) {
  FG.rows = rows; FG.ktb = ktb;
  FG.result = { kospi: computeFearGreed(rows, 'kospi', ktb), kosdaq: computeFearGreed(rows, 'kosdaq', ktb) };
}

async function loadFearGreed() {
  if (!document.getElementById('fg-chart')) return;
  // 지난번 자료로 먼저 그려 자리를 잡고(12-24), 받은 자료가 같으면 다시 그리지 않는다
  if (!FG.rows?.length) {
    const last = lastGet('fg')?.v;
    if (last?.rows?.length) _fgSet(last.rows, last.ktb);
  }
  if (FG.rows?.length) renderFearGreed();
  try {
    const [{ data, error }, ktbRes] = await Promise.all([
      sb.from('fear_greed_daily')
        .select('base_date,kospi,kosdaq,vkospi,bond10,bond5,call_vol,put_vol')
        .order('base_date', { ascending: false })
        .limit(600),
      sb.from('market_snapshot').select('payload').eq('kind', 'kr_ktb_yields')
        .order('base_date', { ascending: false }).limit(1),
    ]);
    if (error) throw error;
    const all = (data || []).reverse();
    const last = all.length ? all[all.length - 1].base_date : null;
    const from = last ? new Date(new Date(last).getTime() - FG_WINDOW_DAYS * 86400e3).toISOString().slice(0, 10) : null;
    const rows = last ? all.filter(r => r.base_date > from) : [];
    // 국고채 금리 — 없거나 읽기 실패면 옛 식(FG.ktb = null)
    const kp = ktbRes?.data?.[0]?.payload;
    const ktb = kp?.dates?.length ? Object.fromEntries(kp.dates.map((d, i) => [d, [kp.y5[i], kp.y10[i]]])) : null;
    FG.missing = false;
    if (rows.length && FG.rows?.length && JSON.stringify([rows, ktb]) === JSON.stringify([FG.rows, FG.ktb])) return;
    _fgSet(rows, ktb);
    if (rows.length) lastSet('fg', { rows, ktb });
  } catch (e) {
    // 42P01/PGRST205 = 테이블 없음 (sql/fear_greed.sql 실행 전)
    FG.missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!FG.missing) console.warn('[피어앤그리드] 로드 실패', e);
    if (!FG.missing && FG.rows?.length) return;   // 연결 문제면 그려 둔 지난 값을 그대로(기준일이 카드에 있음)
    FG.rows = [];
    FG.result = { kospi: [], kosdaq: [] };
  }
  renderFearGreed();
}

function setFgMarket(m) {
  FG.market = m;
  document.querySelectorAll('[data-fg-market]').forEach(b =>
    b.classList.toggle('active', b.dataset.fgMarket === m));
  renderFearGreed();
}

function _fgSigned(v, d = 4) {
  return v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(d);
}

function renderFearGreed() {
  const canvas  = document.getElementById('fg-chart');
  const empty   = document.getElementById('fg-empty');
  const scaleEl = document.getElementById('fg-scale');
  const compEl  = document.getElementById('fg-comp');
  const rulesEl = document.getElementById('fg-rules');
  if (!canvas) return;

  const res = (FG.result || {})[FG.market] || [];
  if (res.length < 2) {
    document.getElementById('fg-charts').style.display = 'none';
    if (empty) {
      empty.style.display = 'block';
      empty.textContent = FG.missing ? '준비 중 — 데이터 표를 만드는 중입니다.'
        : '데이터 수집 중... (평일 18:22 업데이트)';
    }
    if (scaleEl) scaleEl.innerHTML = '';
    if (compEl) compEl.innerHTML = '';
    if (rulesEl) rulesEl.innerHTML = '';
    setAsOf('fg-date', null);
    return;
  }
  document.getElementById('fg-charts').style.display = '';
  if (empty) empty.style.display = 'none';

  const last = res[res.length - 1];
  setAsOf('fg-date', last.date);

  // ── 오늘 위치 (오실레이터 값·방향은 아래 원저자 규칙의 사실 줄이 보여 준다) ──
  if (scaleEl) {
    scaleEl.innerHTML = _fgScaleHTML(res);
    _fgPlaceScale(scaleEl);
  }

  // ── 원저자 시장 규칙 — 원문 + 사실(판정 없음) ──
  if (rulesEl) rulesEl.innerHTML = _fgRulesHTML(res, FG.rows);

  // ── 구성 요소: 탐욕 쪽 점수(0~100) — 무엇이 지수를 끌어올리고 내리나 ──
  if (compEl) {
    const wt = k => res.v2 ? ` · ${Math.round(FG_KR_W[k] * 100)}%` : '';
    const items = [
      { k: 'mom', name: `125일 모멘텀${wt('mom')}` },
      { k: 'pc',  name: `풋/콜 (낮을수록 탐욕)${wt('pc')}` },
      { k: 'vol', name: `VKOSPI (낮을수록 탐욕)${wt('vol')}` },
      ...(res.v2 ? [{ k: 'ktb', name: `국고채 10년−5년 금리${wt('ktb')}` }] : []),
      { k: 'fut', name: `10년−5년 국채선물${wt('fut')}` },
      { k: 'rsi', name: `RSI 10일${wt('rsi')}` },
    ];
    compEl.innerHTML = fgCompHTML(items, last.comp);
    const compH = document.getElementById('fg-comp-h');
    if (compH) compH.textContent = `구성 요소별 탐욕 점수 (${res.v2 ? '이름 옆 %는 비중' : '각 20%'})`;
  }

  _fgDrawKr();
  fxRender('kr');
}

// 구성 요소 막대 — items: [{k, name}], comp: {키: 0~100}
function fgCompHTML(items, comp) {
  return items.map(({ k, name }) => {
    const v = comp[k];
    const color = v >= 50 ? 'var(--up)' : 'var(--down)';
    return `
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 90px 34px;align-items:center;gap:8px;padding:3px 0">
        <span style="font-size:calc(11px*var(--m-label));color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name}</span>
        <span style="height:6px;background:var(--bg2);border-radius:var(--radius-tag);overflow:hidden">
          <span style="display:block;height:100%;width:${Math.max(0, Math.min(100, v)).toFixed(0)}%;background:${color}"></span>
        </span>
        <span style="font-size:calc(11px*var(--m-label));text-align:right;font-variant-numeric:tabular-nums;color:var(--text1)">${v.toFixed(0)}</span>
      </div>`;
  }).join('');
}

// 차트 두 장(지수·EMA20·시장 지수 / 오실레이터) — store.chart · store.oscChart에 보관(다시 그릴 때 지움)
function fgDrawCharts(store, canvas, oscCv, res, mktName) {
  // ── 차트 ① 지수·EMA20(좌 0~100) + 시장 지수(우) ──
  const t = chartTheme();
  const labels = res.map(r => r.date);
  const guide = lv => ({
    label: `_${lv}`, data: labels.map(() => lv), yAxisID: 'y',
    borderColor: 'rgba(168,173,196,.35)', borderDash: [4, 4], borderWidth: 1,
    pointRadius: 0, pointHoverRadius: 0, fill: false,
  });
  const line = (label, data, color, axis, width = 2) => ({
    label, data, yAxisID: axis, borderColor: color, backgroundColor: color + '15',
    borderWidth: width, pointRadius: 0, pointHoverRadius: 4, tension: 0.2, fill: false, spanGaps: true,
  });
  // 한국 카드만: 60일선(오른쪽 눈금) · 국면 배경 띠(전환일부터, 원본 axvspan과 같게)
  const css = getComputedStyle(document.documentElement);
  const upC = css.getPropertyValue('--up').trim() || '#f5365c';
  const dnC = css.getPropertyValue('--down').trim() || '#4a9eff';
  const aux = !!store.aux;   // 보조선(60일선·국면 띠·P10/P90)은 켰을 때만 — 한국 카드 '보조선 보기'
  const hasMa = aux && res.some(r => r.ma60 != null);
  const regimeBg = {
    id: 'fgRegime',
    beforeDatasetsDraw(chart) {
      const reg = res.map(r => r.regime || null);
      if (!aux || !reg.some(Boolean)) return;
      const { ctx, chartArea: a, scales: { x } } = chart;
      const px = i => i >= reg.length ? a.right : Math.max(a.left, x.getPixelForValue(i));
      ctx.save();
      ctx.globalAlpha = 0.13;
      for (let s = 0, i = 1; i <= reg.length; i++) {
        if (i < reg.length && reg[i] === reg[s]) continue;
        if (reg[s]) {
          ctx.fillStyle = reg[s] === 'bull' ? upC : dnC;
          const x0 = s === 0 ? a.left : px(s);
          ctx.fillRect(x0, a.top, px(i) - x0, a.bottom - a.top);
        }
        s = i;
      }
      ctx.restore();
    },
  };
  if (store.chart) { store.chart.destroy(); store.chart = null; }
  store.chart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    plugins: [regimeBg],
    data: {
      labels,
      datasets: [
        line('피어앤그리드', res.map(r => r.fg), FG_COLORS.fg, 'y', 2.2),
        line('20일 평균', res.map(r => r.ema20), FG_COLORS.ema, 'y', 1.8),
        line(mktName, res.map(r => r.price), FG_COLORS.price, 'y1', 1.4),
        ...(hasMa ? [{ ...line(`${FG_REGIME_MA}일선`, res.map(r => r.ma60), FG_COLORS.ma, 'y1', 1.2), borderDash: [5, 4] }] : []),
        guide(20), guide(50), guide(80),
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: it => !it.dataset.label.startsWith('_'),
          callbacks: {
            label: ctx => `${ctx.dataset.label}: ${ctx.dataset.yAxisID === 'y1'
              ? ctx.parsed.y.toLocaleString(undefined, { maximumFractionDigits: 2 })
              : ctx.parsed.y.toFixed(1)}`,
          },
        },
      },
      scales: {
        // 날짜 눈금은 '월/일'만 — 'YYYY-MM-DD'는 좁은 폭에서 서로 붙어 읽히지 않았다
        x:  { ticks: { color: t.tick, maxTicksLimit: 6, maxRotation: 0, font: { size: 10 },
                       callback: (v, i) => (labels[i] || '').slice(5).replace('-', '/') }, grid: { color: t.grid } },
        y:  { position: 'left', min: 0, max: 100, ticks: { color: FG_COLORS.fg, stepSize: 20, font: { size: 10 } }, grid: { color: t.grid }, ..._fgFixW(FG_AXIS_L) },
        y1: { position: 'right', ticks: { color: t.tick, maxTicksLimit: 5, font: { size: 10 } }, grid: { drawOnChartArea: false }, ..._fgFixW(FG_AXIS_R) },
      },
    },
  });

  // ── 차트 ② 오실레이터 (0선 위=빨강 / 아래=파랑, 한국식 색) · 한국 카드는 P10 · P90 점선 ──
  if (store.oscChart) { store.oscChart.destroy(); store.oscChart = null; }
  if (oscCv) {
    const pLine = (label, v, color) => ({
      type: 'line', label, data: labels.map(() => v), borderColor: color, borderDash: [4, 3], borderWidth: 1,
      pointRadius: 0, pointHoverRadius: 0, fill: false,
    });
    store.oscChart = new Chart(oscCv.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: '오실레이터',
          data: res.map(r => r.osc),
          backgroundColor: res.map(r => r.osc >= 0 ? upC : dnC),
          borderWidth: 0,
          barPercentage: 1,
          categoryPercentage: 0.9,
        },
        ...(aux && res.p10 != null ? [pLine('P90', res.p90, upC), pLine('P10', res.p10, dnC)] : [])],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { right: FG_AXIS_R } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${_fgSigned(ctx.parsed.y)}` } },
        },
        scales: {
          x: { display: false, offset: false },   // 선 차트와 같은 위치에 막대
          y: { position: 'left', ticks: { color: t.tick, maxTicksLimit: 3, font: { size: 10 },
                 callback: v => v.toFixed(3) }, grid: { color: t.grid }, ..._fgFixW(FG_AXIS_L) },
        },
      },
    });
  }
}
