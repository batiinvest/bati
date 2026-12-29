// flow-rank.js — DISCOVER '일별 수급' 페이지 (11-11)
// [원본] 태린이아빠 Market Dashboard '한국 일별 수급 동향 점검' (공개 소스 app.py run_korea_daily_flow)
//   그날 사모·투신·연기금·외국인이 '산 금액'(거래대금_매수 — 순매수가 아니다)을 종목 시가총액과 견준다.
//   대상 = 코스피·코스닥 보통주(스팩, 이름이 '리츠'로 끝나는 종목, 인프라·부동산 펀드 4개, 우선주 제외).
//   투자자마다 두 가지 순위를 전 종목에 매긴다 — 시총 대비(매수대금 ÷ 시가총액) · 절대 매수금액.
//     같은 값은 같은 순위(앞선 자리), 원본 make_rank_map 그대로.
//   기관 평균순위 = 사모·투신·연기금 세 순위의 산술평균(다시 순위 매기지 않음) → 평균이 작은 순, 같으면 시총 큰 순으로 50개.
//   나머지 표는 그 순위가 50위 안인 종목(같은 순위가 걸치면 50개를 넘을 수 있다 — 원본과 같다).
//   표 10개: ① 외국인 금액 ② 기관 시총 대비 평균 ③ 기관 금액 평균 / 사모·투신·연기금·외국인 시총 대비 4 + 사모·투신·연기금 금액 3.
//   칸 · 칸 차례 · 머리글 · 소수 자릿수도 원본 표 그대로다(12-29). 휴대폰은 종목코드 · 업종 · 시가총액을 종목명 아래 작은 줄로 옮긴다.
//   업종 = KRX 업종 이름(market_snapshot 'krx_industry'), 외국인 = 투자등록 외국인(기타외국인 뺌), 시가총액 = 종가 × 상장주식수.
// [원본과 다른 점] 원본은 장 마감 직후(16:20) 잠정치를 올리고, 우리는 다음 날 아침 6시에 받아 시간외·대량매매까지 든 값이다.
//   매수 금액이 백만원 단위로 온다(원본 KRX는 원 단위) — 산 금액이 아주 작은 종목은 같은 순위가 더 많다.
//   업종 이름이 오지 않는 종목이 스물 남짓 있다('업종 미매칭'으로 센다, 다른 분류로 채우지 말 것).
// [보기 '거래대금 변화' 12-28] 원본 「외국인기관수급오실레이터 (700)」의 '거래비중' 시트 — 시가총액 상위 700종목, 네 칸, 첫 칸이 큰 차례.
//   거래대금 오늘 − 5거래일 평균 · 오늘 − 20거래일 평균 / 연기금 · 사모 · 투신이 산 금액(하루 전 거래일) · 그 금액 − 15칸(셋 × 5일) 평균.
//   ⚠ 마지막 칸은 하루 합의 평균이 아니라 15칸 평균을 뺀다 — 원본 식 그대로이니 고치지 말 것. 백엔드 trading_change.py가
//   저녁 · 다음 날 아침 적는다(market_snapshot kind 'stock_tv', 금액은 억원).
// [추가 — 원본에 없음] 날짜 고르기. (등락률 칸과 '이 표에 많은 업종' 줄은 원본에 없어 12-29에 뺐다)
// 데이터: market_data(pef/trust/pension/foreign_buy_amt 백만원, price, listing_shares, market_cap 원) ·
//   companies(name, market, wics_industry). 백엔드 collect_flow_empty.finish_day · sync_buy(KIS, 다음 날 아침).
// 의존: config.js (sb, fetchAllPages, escapeHtml, escAttr, loadingHTML, emptyHTML, errorHTML, fmtCap, chgColor,
//   wlBadge, loadWatchlistCodes, setAsOf)

const FR = {
  dates: [],      // 매수대금이 있는 거래일, 최신 → 과거
  date: null,
  comp: null,     // code → {name, market, ind}
  byDate: {},     // 날짜 → 계산 결과(Promise)
  by: 'pef-cap',  // 개별 수급 동향 표 — FR_BY의 하나
  view: 'buy',    // buy 많이 산 종목 · tv 거래대금 변화
  tv: null,       // 거래대금 변화 {date, buy_date, rows: [[코드, 5일, 20일, 산 금액, 평균 뺀 값, 등락률] …]}
  tvSort: ['d5', -1],
  tvShow: 0,      // 보이는 줄 수(0 = 처음)
};
const FR_WHO = {
  pef:     { label: '사모',   col: 'pef_buy_amt' },
  trust:   { label: '투신',   col: 'trust_buy_amt' },
  pension: { label: '연기금', col: 'pension_buy_amt' },
  foreign: { label: '외국인', col: 'foreign_buy_amt' },
};
const FR_INST = ['pef', 'trust', 'pension'];
// 원본 '개별 수급 동향 체크' 일곱 표, 그 차례대로 (외국인 금액은 첫 표에 있다)
const FR_BY = ['pef-cap', 'trust-cap', 'pension-cap', 'foreign-cap', 'pef-amt', 'trust-amt', 'pension-amt'];
const FR_TOP = 50;
const FR_PROBE = '005930';   // 날짜 목록용 — 매수대금이 늘 있는 종목
const FR_EXCLUDED = new Set(['KB발해인프라', '맥쿼리인프라', '맵스리얼티', '이리츠코크렙']);   // 원본 excluded_funds
const FR_PREF = /\d*우(?:B|C)?(?:\(전환\))?$/;                                              // 원본 preferred_ending

// 휴대폰은 다른 수급 화면처럼 접어 둠(.m-fold, 12-24) — 넓은 화면은 문단 그대로
const FR_LEDE = `그날 사모·투신·연기금·외국인이 <b>산 금액</b>을 시가총액과 견줘, 돈이 세게 들어온 종목을 봅니다. 판 금액은 빼지 않으므로 순매수가 아닙니다.
      기관 표의 평균은 사모·투신·연기금 세 순위를 평균한 값이라, 작을수록 세 곳이 고르게 많이 샀다는 뜻입니다.`;

const FR_TV_LEDE = `거래대금이 평소보다 얼마나 늘었는지를 종목마다 봅니다. 시가총액 상위 700종목을 <b>오늘 거래대금에서 5거래일 평균을 뺀 값</b>이 큰 차례로 놓았습니다.
      오른 날과 내린 날 모두 거래대금은 늘 수 있으니 등락률과 함께 보세요.`;

const pFlowRank = () => `
  <div class="fr-views" role="group" aria-label="보기">
    <button class="chip" data-fr-view="buy" onclick="setFrView('buy')">많이 산 종목</button>
    <button class="chip" data-fr-view="tv" onclick="setFrView('tv')">거래대금 변화</button>
  </div>
  <div id="fr-main">${_frMain()}</div>`;

function _frMain() {
  if (FR.view === 'tv') return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${FR_TV_LEDE}</div>
    <div class="m-fold">${noteFold('fr-tv-lede', '이 화면 보는 법', FR_TV_LEDE)}</div>
  </div>
  <div id="fr-body">${loadingHTML('불러오는 중...')}</div>`;
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${FR_LEDE}</div>
    <div class="m-fold">${noteFold('fr-lede', '이 화면 보는 법', FR_LEDE)}</div>
    <span class="fr-dates"><label for="fr-date">기준일</label>
      <button class="btn btn-sm" id="fr-prev" onclick="stepFrDate(1)" title="하루 전" aria-label="하루 전">◀</button>
      <select id="fr-date" onchange="setFrDate(this.value)"></select>
      <button class="btn btn-sm" id="fr-next" onclick="stepFrDate(-1)" title="하루 뒤" aria-label="하루 뒤">▶</button>
    </span>
  </div>
  <div id="fr-body">${loadingHTML('불러오는 중...')}</div>`;
}

function setFrView(v) {
  if (v === FR.view) return;
  FR.view = v;
  const main = document.getElementById('fr-main');
  if (main) main.innerHTML = _frMain();
  loadFlowRank();
}

async function loadFlowRank() {
  const body = document.getElementById('fr-body'), view = FR.view;
  if (!body) return;
  chipOn('fr-view', view);
  try {
    if (!FR.comp) {
      const [ds, comp, krx] = await Promise.all([
        sb.from('market_data').select('base_date').eq('stock_code', FR_PROBE)
          .not('foreign_buy_amt', 'is', null).order('base_date', { ascending: false }).limit(120),
        fetchAllPages((a, b) => sb.from('companies').select('code,name,market,wics_industry')
          .eq('active', true).order('code').range(a, b)),
        sb.from('market_snapshot').select('payload').eq('kind', 'krx_industry').order('base_date', { ascending: false }).limit(1),
        loadWatchlistCodes(),
      ]);
      if (ds.error) throw ds.error;
      FR.dates = (ds.data || []).map(r => r.base_date);
      FR.comp = Object.fromEntries(comp.map(c => [c.code, { name: c.name, market: c.market, ind: c.wics_industry || '', krx: '' }]));
      if (krx.error) console.warn('[일별 수급] KRX 업종', krx.error);                    // 업종 이름만 비고 표는 그대로 나온다
      Object.entries(krx.data?.[0]?.payload?.of || {}).forEach(([n, codes]) => codes.forEach(c => { if (FR.comp[c]) FR.comp[c].krx = n; }));
    }
    if (view !== FR.view) return;                      // 그사이 다른 보기를 눌렀음
    if (view === 'tv') { await _frLoadTv(); return; }
    if (!FR.dates.length) { body.innerHTML = emptyHTML('매수대금 데이터가 아직 없습니다'); return; }
    if (!FR.dates.includes(FR.date)) FR.date = FR.dates[0];
    _frDateUi();
    const date = FR.date;
    body.innerHTML = loadingHTML('불러오는 중...');
    const res = await _frLoadDate(date);
    if (date !== FR.date || view !== FR.view || !document.getElementById('fr-body')) return;   // 그사이 다른 날짜를 골랐거나 페이지를 떠남
    _frRender(res);
  } catch (e) {
    console.warn('[일별 수급]', e);
    if (view === FR.view) body.innerHTML = errorHTML(e.message || '조회 실패');
  }
}

function setFrDate(d) { FR.date = d; loadFlowRank(); }
function stepFrDate(step) {
  const i = FR.dates.indexOf(FR.date) + step;   // dates는 최신 → 과거
  if (i >= 0 && i < FR.dates.length) setFrDate(FR.dates[i]);
}
function setFrBy(k) { FR.by = k; _frRenderBy(); }

function _frDateUi() {
  const sel = document.getElementById('fr-date');
  if (!sel) return;
  const wd = d => '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
  sel.innerHTML = FR.dates.map(d => `<option value="${d}"${d === FR.date ? ' selected' : ''}>${d} (${wd(d)})</option>`).join('');
  const i = FR.dates.indexOf(FR.date);
  const prev = document.getElementById('fr-prev'), next = document.getElementById('fr-next');
  if (prev) prev.disabled = i >= FR.dates.length - 1;
  if (next) next.disabled = i <= 0;
}

function _frLoadDate(date) {
  if (!FR.byDate[date]) {
    FR.byDate[date] = fetchAllPages((a, b) => sb.from('market_data')
      .select('stock_code,price,listing_shares,market_cap,pef_buy_amt,trust_buy_amt,pension_buy_amt,foreign_buy_amt')
      .eq('base_date', date).order('stock_code').range(a, b))
      .then(rows => frCompute(rows, FR.comp))
      .catch(e => { delete FR.byDate[date]; throw e; });
  }
  return FR.byDate[date];
}

// 원본 keep_stock — 코스피·코스닥 보통주만
function _frKeep(code, name, market) {
  if (market !== 'KOSPI' && market !== 'KOSDAQ') return false;
  if (name.includes('스팩') || name.endsWith('리츠') || FR_EXCLUDED.has(name)) return false;
  if (FR_PREF.test(name) && '579KL'.includes(code.slice(-1))) return false;
  return true;
}

// 원본 make_rank_map — 큰 값이 1위, 같은 값은 같은 순위(앞선 자리)
function _frRankMap(vals) {
  const m = new Map();
  [...vals].sort((a, b) => b - a).forEach((v, i) => { if (!m.has(v)) m.set(v, i + 1); });
  return m;
}

// rows: market_data 한 날짜 전 종목, comp: code → {name, market, krx}
// 반환: { n, miss, stocks: [{code, name, ind, cap, buy:{who: 원}, pct:{who: %}, rc:{who}, ra:{who}, avgCap, avgAmt}] }
function frCompute(rows, comp) {
  const st = [];
  for (const r of rows) {
    const c = comp[r.stock_code], cap = +r.price * +r.listing_shares || +r.market_cap;   // market_cap은 억원에서 반올림된 값이라 작은 종목의 순위가 달라질 수 있다
    if (!c || !(cap > 0) || !_frKeep(r.stock_code, c.name || '', c.market)) continue;
    const buy = {}, pct = {};
    for (const w in FR_WHO) {
      buy[w] = (+r[FR_WHO[w].col] || 0) * 1e6;   // 백만원 → 원
      pct[w] = buy[w] / cap * 100;
    }
    st.push({ code: r.stock_code, name: c.name, ind: c.krx, cap, buy, pct, rc: {}, ra: {} });
  }
  for (const w in FR_WHO) {
    const rc = _frRankMap(st.map(s => s.pct[w])), ra = _frRankMap(st.map(s => s.buy[w]));
    st.forEach(s => { s.rc[w] = rc.get(s.pct[w]); s.ra[w] = ra.get(s.buy[w]); });
  }
  st.forEach(s => {
    s.avgCap = FR_INST.reduce((a, w) => a + s.rc[w], 0) / FR_INST.length;
    s.avgAmt = FR_INST.reduce((a, w) => a + s.ra[w], 0) / FR_INST.length;
  });
  return { n: st.length, miss: st.filter(s => !s.ind).length, stocks: st };
}

// 표에 올릴 종목 — 원본 top_avg_cap · top_avg_amt · top_ratio · top_amount
function frTopAvg(stocks, key) {
  return [...stocks].sort((a, b) => (a[key] - b[key]) || (b.cap - a.cap)).slice(0, FR_TOP);
}
function frTopBy(stocks, who, basis) {
  const rk = basis === 'cap' ? 'rc' : 'ra', vk = basis === 'cap' ? 'pct' : 'buy';
  return stocks.filter(s => s[rk][who] <= FR_TOP).sort((a, b) => (a[rk][who] - b[rk][who]) || (b[vk][who] - a[vk][who]));
}

// ── 그리기 ──────────────────────────────────────────────────────────────────
const FR_TH = '<th class="fr-code">종목코드</th><th>종목명</th><th class="fr-ind">업종</th><th class="ae-num fr-cap">시가총액(억원)</th>';
const _fr2 = v => v.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');      // 원본(파이썬 ',.2f')과 같은 반올림 — toLocaleString은 끝자리 5를 늘 올린다
const _frEok = won => _fr2(won / 1e8);
const _frChg = v => v == null ? '<td class="ae-num">—</td>'
  : `<td class="ae-num" style="color:${chgColor(v)}">${v > 0 ? '+' : ''}${v.toFixed(2)}%</td>`;
// 순위 칸 — 1위가 가장 진하고 100위에서 사라진다. 원본은 붉은 농도지만 옆 등락률의 빨강(오름)과 섞여 글자색 농도로,
// 앞 순위끼리도 차이가 보이게 휘어진 단계로(12-24)
function _frRankTd(rank, digits = 0) {
  const a = rank <= 100 ? Math.round(3 + 27 * (1 - (rank - 1) / 99) ** 1.7) : 0;
  const bg = a ? `background:color-mix(in srgb, var(--text) ${a}%, transparent)` : '';
  return `<td class="fr-rank" style="${bg}">${digits ? rank.toFixed(digits) : rank.toLocaleString('ko-KR')}</td>`;
}
function _frNameTds(s) {
  return `<td class="fr-code">${escapeHtml(s.code)}</td>
    <td class="ae-name" title="${escAttr(s.name)}"><span class="fr-nm">${escapeHtml(s.name)}</span>${wlBadge(s.code)}<small class="fr-sub">${escapeHtml(s.code)}${s.ind ? ` <span>${escapeHtml(s.ind)}</span>` : ''} <span>시총 ${_frEok(s.cap)}억</span></small></td>
    <td class="fr-ind">${escapeHtml(s.ind || '—')}</td>
    <td class="ae-num fr-cap">${_frEok(s.cap)}</td>`;
}
const _frTr = (s, cells) =>
  `<tr class="stock-row" data-stock-open="${escAttr(s.code)}" data-stock-name="${escAttr(s.name)}" data-stock-tab="market">${cells}</tr>`;

function _frCard(key, title, list, head, row) {
  return `<div class="card fr-card">
    <div class="card-header"><span class="card-title">${title}</span></div>
    ${tblFold(key, list.length, `<div class="fr-scroll"><table class="ae-tbl fr-tbl"><thead><tr>${head}</tr></thead>
      <tbody>${list.map(row).join('')}</tbody></table></div>`)}
  </div>`;
}

function _frRender(res) {
  const body = document.getElementById('fr-body');
  if (!body) return;
  FR.res = res;
  if (!res.n) { body.innerHTML = emptyHTML('이 날짜의 수급 데이터가 없습니다'); return; }
  const st = res.stocks;
  const fAmt = frTopBy(st, 'foreign', 'amt');
  const avgHead = word => FR_TH + FR_INST.map(w => `<th class="fr-rank">${FR_WHO[w].label} ${word} 순위</th>`).join('');
  const avgRow = (rk, key) => s => _frTr(s, _frNameTds(s) + FR_INST.map(w => _frRankTd(s[rk][w])).join('') + _frRankTd(s[key], 2));
  body.innerHTML = `
    <div class="fr-count">분석대상 보통주 ${res.n.toLocaleString()}개 · 업종 미매칭 ${res.miss.toLocaleString()}개</div>
    <div class="fr-grid">
      ${_frCard('fr-frgn', '외국인 금액대비 매수 50등', fAmt, FR_TH + '<th class="ae-num">외국인 매수(억원)</th><th class="fr-rank">외국인 절대매수 순위</th>',
        s => _frTr(s, _frNameTds(s) + `<td class="ae-num">${_frEok(s.buy.foreign)}</td>` + _frRankTd(s.ra.foreign)))}
      ${_frCard('fr-cap', '사모·투신·연기금 시총대비 평균 매수대비 상위 50개', frTopAvg(st, 'avgCap'), avgHead('시총대비') + '<th class="fr-rank">기관 시총대비 평균순위</th>', avgRow('rc', 'avgCap'))}
      ${_frCard('fr-amt', '사모·투신·연기금 절대매수금액 평균 등수 대비 상위 50개', frTopAvg(st, 'avgAmt'), avgHead('절대매수') + '<th class="fr-rank">기관 절대매수금액 평균순위</th>', avgRow('ra', 'avgAmt'))}
      <div id="fr-by" class="fr-cell"></div>
    </div>
    <div class="fr-foot">
      매수대금 = 그날 그 투자자가 산 금액(판 금액은 빼지 않음). 시총 대비 = 매수대금 ÷ 시가총액. 순위는 코스피·코스닥 보통주
      ${res.n.toLocaleString()}종목(스팩·리츠·우선주 제외) 전체에서 매기고, 같은 값은 같은 순위입니다.
      기관 평균 순위는 사모·투신·연기금 세 순위를 그대로 평균한 값이라 소수가 나옵니다. 순위 칸은 1위에 가까울수록 진합니다.
      외국인은 투자등록을 한 외국인입니다(기타외국인은 뺍니다). 업종은 한국거래소 업종 이름이고, 이름이 오지 않는 종목은 '—'로 둡니다.
      출처 한국투자증권. 그날 값은 다음 날 아침 6시쯤 들어오고, 이후 거래소가 고친 값은 날마다 다시 맞춥니다.
      계산과 표는 태린이아빠 대시보드 '한국 일별 수급 동향 점검'과 같습니다.
    </div>`;
  _frRenderBy();
}

// 개별 수급 동향 — 원본의 일곱 표를 단추로 고른다
function _frRenderBy() {
  const el = document.getElementById('fr-by');
  if (!el || !FR.res) return;
  const [who, basis] = FR.by.split('-'), cap = basis === 'cap', w = FR_WHO[who].label;
  const list = frTopBy(FR.res.stocks, who, basis);
  const chips = b => FR_BY.filter(k => k.endsWith(b)).map(k => `<button class="chip chip-sm${k === FR.by ? ' active' : ''}" aria-pressed="${k === FR.by}" onclick="setFrBy('${k}')">${FR_WHO[k.split('-')[0]].label}</button>`).join('');
  el.innerHTML = `<div class="card fr-card">
    <div class="card-header"><span class="card-title">${w} ${cap ? '시가총액대비' : '절대매수금액 대비'} 매수 50등</span></div>
    <div class="fr-by"><span class="fr-chips"><em>시총대비</em>${chips('-cap')}</span><span class="fr-chips"><em>매수금액</em>${chips('-amt')}</span></div>
    ${tblFold('fr-by', list.length, `<div class="fr-scroll"><table class="ae-tbl fr-tbl"><thead><tr>${FR_TH}
      <th class="ae-num">${w} 매수(억원)</th>${cap ? `<th class="ae-num">${w} 시총대비(%)</th>` : ''}<th class="fr-rank">${w} ${cap ? '시총대비' : '절대매수'} 순위</th></tr></thead>
      <tbody>${list.map(s => _frTr(s, _frNameTds(s) + `<td class="ae-num">${_frEok(s.buy[who])}</td>`
        + (cap ? `<td class="ae-num">${s.pct[who].toFixed(5)}</td>` : '') + _frRankTd(s[cap ? 'rc' : 'ra'][who]))).join('')}</tbody>
    </table></div>`)}
  </div>`;
  tblFoldFit();
}

// ── 거래대금 변화 ────────────────────────────────────────────────────────────
const FR_TV_COL = { d5: 1, d20: 2, b: 3, b5: 4, chg: 5 };   // 줄 안의 자리
const _frTvStep = () => window.innerWidth <= 900 ? 20 : 50;
// 억원, 부호 붙임 — 10억 아래는 소수 한 자리
const _frTvNum = (v, sign = true) => {
  if (v == null) return '—';
  const a = Math.abs(v), t = a.toLocaleString('ko-KR', { maximumFractionDigits: a >= 10 ? 0 : 1 });
  return t === '0' ? '0' : (v < 0 ? '−' : sign ? '+' : '') + t;
};

// 표 한 벌 — 종목 화면도 같은 것을 읽으므로 10분은 다시 묻지 않는다. 못 받으면 기억하지 않음
let _frTvKept = null;
function _frTvQ() {
  if (_frTvKept && Date.now() - _frTvKept.at < 6e5) return _frTvKept.q;
  const kept = { at: Date.now() };
  kept.q = (async () => {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'stock_tv')
      .order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    return data?.[0]?.payload || null;
  })();
  kept.q.catch(() => { if (_frTvKept === kept) _frTvKept = null; });
  return (_frTvKept = kept).q;
}

async function _frLoadTv() {
  const t = await _frTvQ();
  if (FR.view !== 'tv') return;
  FR.tv = t;
  _frTvRender();
}

/** 종목 하나의 네 칸 — 종목 잠깐 보기(stock-detail.js) · 종목 리포트 수급 단계 카드(report.js)가 함께 쓴다.
 *  원본 「외국인기관수급오실레이터 (700)」 '수급오실레이터' 시트가 고른 종목의 네 칸을 오실레이터 그림 위에 놓는 것과 같다(12-28).
 *  표에 없는 종목(시가총액 상위 700 밖)은 null. dayP = 그 화면의 판정일(Promise도 됨 — 표와 함께 받는다). 표의 날짜와 다를 때만 날짜를 적는다 */
async function frTvLines(code, dayP) {
  const [t, day] = await Promise.all([_frTvQ(), dayP]), r = t?.rows?.find(x => x[0] === code);
  if (!r) return null;
  const [, d5, d20, b, b5] = r, eok = (v, sign) => `<b>${_frTvNum(v, sign)}억</b>`;
  const line = parts => parts.filter(Boolean).map((p, i, l) => `<span class="frt-ph">${p}${i < l.length - 1 ? ' ·' : ''}</span>`).join(' ');   // 좁으면 구절 사이에서만 줄이 바뀐다
  return {
    tv: line([`${day && day !== t.date ? `${frtMd(t.date)} ` : ''}5일 평균보다 ${eok(d5)}`, d20 != null && `20일 평균보다 ${eok(d20)}`]),
    buy: b == null ? '' : line([`${frtMd(t.buy_date)} 하루 ${eok(b, false)} 매수`, b5 != null && `평균 빼면 ${eok(b5)}`]),
    tvTip: '그날 거래대금 − 최근 5거래일 · 20거래일 평균(그날 포함). 일별 수급의 거래대금 변화 표와 같은 값',
    buyTip: '연기금 · 사모 · 투신이 하루에 산 금액의 합(판 금액은 빼지 않음). 평균은 세 곳 × 5거래일 15칸의 평균이라 대부분 0보다 큼',
  };
}

function setFrTvSort(k) {
  const [now, dir] = FR.tvSort;
  FR.tvSort = [k, now === k ? -dir : -1];
  FR.tvShow = 0;
  frtResort(k, _frTvRender);
}

// ── 업종 수급의 '거래대금 변화'(sector-tv.js)와 함께 쓰는 표 조각 ──
function frtResort(k, render) {
  const top = document.querySelector('.frt thead')?.getBoundingClientRect().top;
  render();
  const th = document.querySelector(`[data-frt-sort="${k}"]`);
  if (th?.offsetParent) {                                       // 머리글이 보이는 넓은 화면 — 누른 자리 그대로
    th.focus({ preventScroll: true });
    if (top != null) window.scrollBy({ top: document.querySelector('.frt thead').getBoundingClientRect().top - top, behavior: 'instant' });
  }
}

const frtMd = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const frtTh = (k, l, tip, [key, dir], fn) => `<th class="ae-num frt-s${k === key ? ' on' : ''}" data-frt-sort="${k}" data-kb tabindex="0" role="button" onclick="${fn}('${k}')" title="${tip}">${l}${k === key ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
// 두 줄 머리글 — lead는 네 칸 앞에 서는 칸들(rowspan=2)
const frtHead = (lead, sort, fn) => `<thead>
      <tr>${lead}<th colspan="2" class="frt-g">거래대금 (억)</th><th colspan="2" class="frt-g">연기금·사모·투신이 산 금액 (억)</th></tr>
      <tr>${frtTh('d5', '5일 평균보다', '오늘 − 최근 5거래일 평균', sort, fn)}${frtTh('d20', '20일 평균보다', '오늘 − 최근 20거래일 평균', sort, fn)}${frtTh('b', '하루', '세 곳이 산 금액의 합', sort, fn)}${frtTh('b5', '평균 뺀 값', '산 금액 − 세 곳 × 5거래일 15칸의 평균', sort, fn)}</tr>
    </thead>`;
const frtCells = (d5, d20, b, b5) => {
  const td = (cls, label, v, sign) => `<td class="ae-num ${cls}" data-label="${label}">${_frTvNum(v, sign)}${v == null ? '' : '<i class="frt-u">억</i>'}</td>`;
  return td('fr-key ph-2', '5일 평균보다', d5) + td('ph-2r', '20일 평균보다', d20) + td('ph-3', '연기금·사모·투신', b, false) + td('ph-3r', '평균 빼면', b5);
};
// 값이 없는 줄은 어느 방향이든 맨 뒤. 같은 값이면 5일 차이(tie 칸) 큰 차례
const frtSort = (rows, i, dir, tie) => [...rows].sort((a, b) => a[i] == null || b[i] == null ? (a[i] == null) - (b[i] == null) : (a[i] - b[i]) * dir || b[tie] - a[tie]);

function moreFrTv() {
  FR.tvShow = (FR.tvShow || _frTvStep()) + _frTvStep();
  const y = window.scrollY;
  _frTvRender();
  window.scrollTo({ top: y, behavior: 'instant' });
}

function _frTvRender() {
  const body = document.getElementById('fr-body'), t = FR.tv;
  if (!body) return;
  if (!t?.rows?.length) { body.innerHTML = emptyHTML('거래대금 변화 표가 아직 없습니다 (평일 저녁 7시쯤 갱신)'); return; }
  const [key, dir] = FR.tvSort, i = FR_TV_COL[key];
  const list = frtSort(t.rows, i, dir, 1);
  const shown = list.slice(0, FR.tvShow || _frTvStep()), left = list.length - shown.length;
  body.innerHTML = `<div class="card frt-card">
    <div class="card-header card-header--wrap"><span class="card-title">거래대금 변화</span><span class="card-sub frt-at"><span class="nw">시가총액 상위 700종목,</span> <span class="nw">${frtMd(t.date)} 기준${t.buy_date ? `(산 금액은 ${frtMd(t.buy_date)})` : ''}</span></span></div>
    ${phSort([['d5', '5일 평균보다'], ['d20', '20일 평균보다'], ['b', '연기금·사모·투신'], ['b5', '연기금·사모·투신, 평균 빼면'], ['chg', '등락률']], key, dir > 0, 'setFrTvSort')}
    <table class="ae-tbl frt tg-stack ph-rows">${frtHead(`<th rowspan="2">종목명</th><th rowspan="2">업종</th>${frtTh('chg', '등락률', '그날 등락률', FR.tvSort, 'setFrTvSort').replace('<th ', '<th rowspan="2" ')}`, FR.tvSort, 'setFrTvSort')}<tbody>${shown.map(([c, d5, d20, b, b5, chg]) => {
      const s = FR.comp[c] || { name: c, ind: '' };
      return _frTr({ code: c, name: s.name }, `<td class="ae-name ph-1 ph-grow">${escapeHtml(s.name)}${wlBadge(c)}</td>
        <td class="frt-ind ph-x">${escapeHtml(s.ind || '—')}</td>
        ${_frChg(chg).replace('ae-num', 'ae-num ph-1r')}
        ${frtCells(d5, d20, b, b5)}`);
    }).join('')}</tbody></table>
    ${left > 0 ? `<div class="uf-more"><button class="chip" onclick="moreFrTv()">${Math.min(_frTvStep(), left)}종목 더 보기 (남은 ${left})</button></div>` : ''}
  </div>
  <div class="fr-foot">${noteFold('fr-tv', '계산 방법', `
    <b>거래대금</b> — 오늘 거래대금에서 최근 5거래일, 20거래일 평균(오늘 포함)을 뺀 값입니다. 오늘은 장 마감 때 값이라 시간외 거래가 빠져 있고 지난 날은 확정값입니다. 거래가 멈춘 날은 0으로 셉니다.<br>
    <b>연기금·사모·투신</b> — 세 곳이 하루에 산 금액의 합입니다. 판 금액은 빼지 않습니다. 그날 값은 다음 날 나와서 하루 전 거래일 것을 씁니다.
    '평균 뺀 값'에서 빼는 평균은 최근 5거래일을 세 곳으로 나눠 센 15칸의 평균입니다. 하루 합의 평균보다 작아서 대부분 0보다 크게 나오니, 종목끼리 견줄 때만 쓰세요.<br>
    <b>대상</b> — 시가총액 상위 700종목입니다(스팩·리츠·우선주 제외, 날마다 새로 고름). 상장한 지 5거래일이 안 된 종목은 빠지고, 20거래일이 안 되면 20일 칸이 비어 있습니다.<br>
    계산은 원본의 '거래비중' 표와 같습니다. 매수 추천이 아닙니다.`)}</div>`;
}
