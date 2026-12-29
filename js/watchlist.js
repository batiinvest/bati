// 투자노트 — 국내 표 · 청산 기록. 미국 · IRP 표는 note-book.js
//
// [원본] 태린이아빠 「포트폴리오 관리샘플(매일업데이트)」 국장 시트 — 보이는 칸 · 순서 · 식 · 표시 자릿수까지 그대로 (12-29).
//   🔴 12-29 사용자: "마음대로 하지말고 원본하고 항상 똑같이해" · "똑같이 바꾸기" — 편해 보인다는 이유로 다르게 바꾸지 말 것
//   칸    (코스닥이면 목표비중) · (거래소면 목표비중) · NO · NO · CODE · 시장 · 코드 · 산업구분 · 주요생산제품 · 종목명 · 시가총액 · 현재가 ·
//         PER 2026AS~2028AS · 시총 비중 · 현재포트 · 목표비중 · 보유 비중 · 매입가 · 수익률 · 편입가능 · 현보유 · 편입비 · 증감 · 평가액
//   숨긴 칸  PER 2023AS~2025AS · 목표PE · PBR 넷 · 목표PB · 추정 목표가 · 기대수익율 — 원본에서도 숨겨 둔 칸. '숨긴 칸 보기'로 원본 자리에 펼친다
//   줄    합계(9행) → 헤지 줄 합계(10행) → 헤지 ETF 셋(11~13행, 늘 있음) → 종목(묶음끼리 모아 적은 차례대로)
//   사람이 적는 것  원본좌수 · 순자산(적기 전에는 원본좌수) · 현재포트 · 목표비중 · 현보유 · 매입가(적기 전에는 현재가)
// [식]  기준가 = 순자산 ÷ 원본좌수 × 1000 · 비중 = 평가액 ÷ 순자산 · 수익률 = (현재가 − 매입가) ÷ 매입가 · 편입가능 = 순자산 × 목표비중 ÷ 현재가
//   편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유 · 평가액 = 현보유 × 현재가 · 시총 비중 = 시가총액 ÷ 코스피 · 코스닥 전체
//   아래 칸: 현금 = 100% − 목표비중 합 · 반도체레버 = 셋째 헤지 줄의 목표비중 · 주식비중 = 묶음 합 + 반도체레버
//   PER(추정 연도) = 현재가 ÷ 추정 EPS · 목표PE = 컨센 목표주가 ÷ (2026 · 2027 추정 EPS 평균)
//   PBR(최근 분기) = 현재가 ÷ 주당 총자본 · 목표PB = 컨센 목표주가 ÷ 주당 지배지분 — 나누는 자본이 서로 다르다(원본 그대로, 고치지 말 것)
//   추정 목표가 = (목표PE × 2027 EPS 와 목표PB × 주당 총자본 의 평균, 한쪽이 0이면 다른 쪽) · 기대수익율 = 추정 목표가 ÷ 현재가 − 1
// [원본에서 끊긴 칸 — 채우지 말 것]
//   평가액 합계(AL9)가 #REF!라 주식평가액 · 현금잔고 · 편입비도 #REF! → '—'
//   거래소 · 코스닥(AC2 · AC3)과 현보유 합계(AI9)는 종목 아래 빈 줄(35~43행)을 더해 늘 0 · 헤지 줄 합계의 현재포트 · 목표비중(AB10 · AC10)은 적어 둔 0
// [원본에 없는 것]  종목 찾기 창, 전량 매도 때 청산 기록 · 복기(10-04 사용자 결정), 줄 빼기 단추, 휴대폰 카드, '묶음 정하기' 창(원본은 합계 식의 줄 범위로 묶음)
// [자료]  산업구분 · 코드 = 업종지수 26개 소속(원본 417종목 중 411 같음, 12-29) · 주요생산제품 = companies.product
//   실적 연도 PER = KIS 추정실적표의 PER, 실적 연도 PBR = PER × ROE ÷ 100 · 추정 EPS = KIS(2개년, 약 200종목, 2028년 없음)
//   총자본 · 지배지분 = 우리 재무(DART)의 가장 최근 분기(연결 우선), 주식 수 = KIS 상장주식수 · 컨센 목표주가 = 증권사별 최근 90일 목표가의 평균
//   헤지 ETF 현재가 = portfolio_nav.detail(16:30 KIS 종가, collect_portfolio_nav.py), 없으면 ETF 목록의 앞날 종가 · 시가총액 = ETF 목록
// [저장]  watchlist(+target_weight · cur_port · bucket · hedge · opened_at), portfolio_flows 한 줄(units = 원본좌수), app_config portfolio_nav(적은 순자산),
//   trade_journal — sql/portfolio_book.sql. app_config portfolio_cash와 portfolio_nav의 nav · units · price 칸은 이제 쓰지 않는다
// 의존: config.js (sb, sbMust, fetchPagesParallel, escapeHtml, escAttr, escJsStr, chgColor, toast, loadingHTML, emptyHTML, errorHTML, kstToday,
//       offsetDate, getLatestFullMarketDate, CACHE, _ICO), note-book.js(표시 형식 _nb* · _nbList), detail.js(openFormSheet · askInput · askConfirm)

const WL = { tab: 'book', prefill: null, data: null };
const WL_TABS = { book: '국내 주식', us: '미국 주식', irp: 'IRP', closed: '청산 기록' };   // us · irp는 note-book.js
// 휴대폰 보기(12-21): 'card' = 종목 카드(기본), 'table' = 원본 표 — 넓은 화면은 늘 표(style.css .pb-cards)
const WL_VIEW_KEY = 'bati-wl-view';
let _wlView = (() => { try { return localStorage.getItem(WL_VIEW_KEY) === 'table' ? 'table' : 'card'; } catch (e) { return 'card'; } })();
const WL_HID_KEY = 'bati-wl-hidden';      // 원본에서 숨긴 칸을 펼쳐 둠('1')
let _wlHid = (() => { try { return localStorage.getItem(WL_HID_KEY) === '1'; } catch (e) { return false; } })();
const WL_RULES_KEY = 'bati-wl-rules';     // 휴대폰 운용 규칙 펼침 기억('1' = 펼침)
const WL_NAV_KEY = 'portfolio_nav';       // app_config — 적은 순자산
const WL_TP_DAYS = 90;                     // 컨센 목표주가 — 증권사별 최근 목표가(이 날 수 안)의 평균
const WL_MKT = { KOSPI: 'KS', KOSDAQ: 'KQ', KONEX: 'KN' };
const WL_YEARS_A = ['2023', '2024', '2025'], WL_YEARS_E = ['2026', '2027', '2028'];
// 원본 11~13행 — 늘 있는 헤지 줄
const WL_HEDGE = [['251340', 'KODEX 코스닥150선물인버스'], ['114800', 'KODEX 인버스'], ['494310', 'KODEX 반도체레버리지']];
const WL_LEVER = '494310';                 // 원본 I41 '반도체레버' = AC13
// 업종지수 → 원본의 산업구분 코드와 이름
const WL_SECT = {
  WI620: ['Aa', '반도체'], WI640: ['Ab', '디스플레이'], WI630: ['Ac', 'IT가전'], WI610: ['Ad', 'IT하드웨어'], WI600: ['Ae', '소프트웨어'], WI300: ['Ba', '자동차'],
  WI110: ['Ca', '화학'], WI100: ['Cb', '에너지'], WI200: ['Da', '비철,목재등'], WI210: ['Db', '철강'], WI220: ['Ea', '건설,건축관련'], WI230: ['Eb', '기계'], WI240: ['Ec', '조선'],
  WI250: ['Fa', '상사,자본재'], WI260: ['Fb', '운송'], WI340: ['Ga', '소매(유통)'], WI320: ['Gb', '호텔,레저서비스'], WI330: ['Gc', '미디어,교육'], WI310: ['Gd', '화장품,의류,완구'],
  WI400: ['Ha', '필수소비재'], WI410: ['Ia', '건강관리'], WI700: ['Ja', '통신서비스'], WI800: ['Jb', '유틸리티'], WI500: ['Ka', '은행'], WI510: ['Kb', '증권'], WI520: ['Kc', '보험'],
};

// 원본 '국장' 시트 아래 메모(H46~H86) 그대로
const WL_RULES = [
  ['1. 사전확률을 높이는 기준', [
    '1) 변동성 모멘텀 상위 섹터 또는 상대강도 상위 섹터 + 장마감후 꾸준히 수급 발생하는 섹터',
    '→ 하나라도 속하지 않으면 아예 보지 않습니다. 가급적 교집합 섹터를 선호합니다.',
    '2) 선정된 섹터 안에서만 수급 빈집 여부를 체크합니다.',
    '→ 섹터가 틀리면 종목은 아무리 좋아 보여도 안 갑니다.',
    '3) 거래대금이 주력으로 터지고 있는지 확인한다.',
    '→ 국장은 거래대금이 터져야 대장이다. 총거래대금과 기관 거래대금 둘다 터져야 최선호',
    '4) 세부 종목 고를때는',
    '→ 컨센서스 상향, 정책·산업 모멘텀 등 추가 재료를 확인합니다.']],
  ['2. 배팅 포지션 규칙', [
    '기본은 3% 단위 진입', '한 종목 최대 10% 초과 금지', '구조가 좋아 보이면 4~5%', '확신이 생기면 8~10%까지',
    '삼성전자·SK하이닉스는 시가총액 비중을 감안해 최대 2배까지 허용합니다.', '(대장주는 예외 규칙을 둡니다)']],
  ['리스크 관리 기준 특히 매도기준', [
    '1) Fear & Greed 오실레이터가 꺾이면 현금화를 우선합니다.',
    '코스피 지수나 코스닥 지수가 의미있는 10일선 또는 20일선 이탈시 현금 비중 더올림',
    '(예 과열권 10%, 이평선 이탈시 20%)',
    '2) 개별 종목',
    ' - 수급 오실레이터 과열권이면 매도',
    ' - 수급 오실레이터와 상관없이 10일선 이탈시 1차로 줄이고 20일선 이탈은 포기하자',
    ' - 일봉이나 주봉 신고가 갱신 후 음전',
    ' - 섹터가 소라티노 모멘텀 등수에 없으면 단체로 삭제',
    '다만 위험관리를 하면서 가질수 있는 최대 현금 비중은',
    '→ 과거 통계상 30% 정도가 합리적',
    '3) MDD -10%~15% 도달시 더 이상 현금 비중 늘리지 않고 단계적으로 주식비중 증가 고민',
    '시장이 상승추세 200일선 이상의 경우에 주로 주식비중을 MDD -10%부터 고민',
    '시장이 하락추세 200일선 이하의 경우는 MDD -15% 부터 고민필요']],
];

function pWatchlist() {
  return `
  <div class="pb-head">
    <!-- 화면 바꾸기 = 밑줄 탭(12-22 점수: 파란 칩은 '거르기'에만 — 탭 모양을 앱 전체 하나로) -->
    <div class="tabs pb-tabs" role="tablist" aria-label="투자노트 보기">
      ${Object.entries(WL_TABS).map(([k, l]) => `<button type="button" class="tab ${WL.tab === k ? 'active' : ''}" role="tab" aria-selected="${WL.tab === k}" data-wl-tab="${k}" onclick="setWlTab('${k}')">${l}</button>`).join('')}
    </div>
    <div style="display:flex;gap:6px">
      <button class="btn" id="wl-hid-btn"${WL.tab === 'book' ? '' : ' style="display:none"'} title="원본에서 숨겨 둔 칸 — PER 2023~2025 · 목표PE · PBR · 목표PB · 추정 목표가 · 기대수익율" onclick="wlToggleHidden()">${_wlHidLabel()}</button>
      <button class="btn btn-primary" onclick="NB_BOOKS[WL.tab] ? nbAdd(WL.tab) : openWatchlistModal(null)">+ 종목 추가</button>
    </div>
  </div>
  <div id="pb-summary"></div>
  <div id="wl-body">${loadingHTML('불러오는 중...')}</div>`;
}

function setWlTab(t) {
  WL.tab = t;
  document.querySelectorAll('[data-wl-tab]').forEach(b => { b.classList.toggle('active', b.dataset.wlTab === t); b.setAttribute('aria-selected', b.dataset.wlTab === t); });
  const hb = document.getElementById('wl-hid-btn');
  if (hb) hb.style.display = t === 'book' ? '' : 'none';
  _wlRender();
  if (NB_BOOKS[t]) nbLoad(t);
}

// ── 데이터 ───────────────────────────────────────────────────────────────

// 적은 순자산 — 적은 적이 없으면 null(원본 AG4 = AG3, 원본좌수로 셈)
async function _wlGetNav() {
  const { data, error } = await sb.from('app_config').select('value').eq('key', WL_NAV_KEY).limit(1);
  if (error) throw error;
  const v = parseFloat(data?.[0]?.value);
  return v > 0 ? v : null;
}

// 종목 → 업종지수(산업구분). 저녁마다 다시 받는 소속 목록의 가장 최근 것
async function _wlSectors() {
  if (!CACHE.wlSect) {
    const { data, error } = await sb.from('market_snapshot').select('base_date,wi:payload->wi').eq('kind', 'basis_lists').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    const m = {};
    Object.keys(WL_SECT).forEach(k => String(data?.[0]?.wi?.[k] || '').split(' ').forEach(c => { if (c) m[c] = k; }));
    CACHE.wlSect = m;
  }
  return CACHE.wlSect;
}

// 코스피·코스닥 전체 시가총액 (시총 비중 분모) — 날짜별 캐시
async function _wlTotalCap(date) {
  if (CACHE.wlTotalCap?.date === date) return CACHE.wlTotalCap.v;
  const rows = await fetchPagesParallel(
    // 병렬 range는 정렬이 고정돼야 페이지끼리 겹치거나 빠지지 않는다
    (a, b) => sb.from('market_data').select('market_cap').eq('base_date', date).order('stock_code').range(a, b),
    sb.from('market_data').select('stock_code', { count: 'exact', head: true }).eq('base_date', date));
  const v = rows.reduce((s, r) => s + (r.market_cap || 0), 0);
  CACHE.wlTotalCap = { date, v };
  return v;
}

async function loadWatchlist() {
  const body = document.getElementById('wl-body');
  if (!body) return;
  if (NB_BOOKS[WL.tab]) nbLoad(WL.tab);
  try {
    const soft = (p, what) => p.catch(e => { console.error('[투자노트]', what, e); return null; });   // 못 받으면 그 칸만 빈칸
    const [rowsRes, nav, flowsRes, navRes, jrRes, date, sect, etf] = await Promise.all([
      sb.from('watchlist').select('*').order('id'),
      _wlGetNav(),
      sb.from('portfolio_flows').select('*').order('id').limit(1),
      sb.from('portfolio_nav').select('base_date,detail').order('base_date', { ascending: false }).limit(1),
      sb.from('trade_journal').select('*').order('closed_date', { ascending: false }),
      getLatestFullMarketDate(),   // 시총 분모는 전 종목이 들어온 날(장중 오늘 날짜엔 모니터링 종목뿐)
      soft(_wlSectors(), '산업구분'), soft(_nbList('irp'), 'ETF 목록'),
    ]);
    if (rowsRes.error) throw rowsRes.error;
    const rows = rowsRes.data || [];
    const codes = [...new Set(rows.map(r => r.stock_code))];
    const none = Promise.resolve({ data: [] });
    const [mkt, comp, est, ops, totalCap, eq] = await Promise.all([
      // 현재가는 종목별 가장 최근 행 — 모니터링 종목은 장중 시세, 그 밖은 전 종목 날 종가(아래에서 종목별 첫 행)
      codes.length && date ? sb.from('market_data').select('stock_code,price,market_cap,listing_shares,base_date').gte('base_date', date)
        .in('stock_code', codes).order('base_date', { ascending: false }).limit(1000) : none,
      codes.length ? sb.from('companies').select('code,name,market,product').in('code', codes) : none,
      codes.length ? sb.from('consensus_estimates').select('stock_code,fiscal_period,is_estimate,eps,per,roe,collected_at')
        .in('stock_code', codes).order('collected_at', { ascending: false }).limit(5000) : none,
      codes.length ? sb.from('analyst_opinions').select('stock_code,firm_name,target_price,opinion_date')
        .in('stock_code', codes).gte('opinion_date', offsetDate(-WL_TP_DAYS)).order('opinion_date', { ascending: false }).limit(5000) : none,
      _wlTotalCap(date).catch(() => null),
      codes.length ? _wlEquity(codes).catch(e => { console.error('[투자노트] 재무', e); return {}; }) : {},   // 못 받으면 PBR·순자산 쪽만 빈칸
    ]);
    WL.data = {
      rows, nav, date, totalCap, sect: sect || {}, etf: etf?.by || new Map(),
      schemaOk: !flowsRes.error && !navRes.error && (!rows.length || 'target_weight' in rows[0]),
      fund: flowsRes.data?.[0] || null, px: navRes.data?.[0]?.detail || {}, pxDate: navRes.data?.[0]?.base_date,
      journals: jrRes.error ? null : (jrRes.data || []),
      mkt: (mkt.data || []).reduce((m, r) => { if (!m[r.stock_code]) m[r.stock_code] = r; return m; }, {}),
      // 장중 행에는 상장주식수가 비어 있을 수 있어 값이 있는 가장 최근 행에서
      shares: (mkt.data || []).reduce((m, r) => { if (!m[r.stock_code] && r.listing_shares > 0) m[r.stock_code] = r.listing_shares; return m; }, {}),
      eq,
      comp: Object.fromEntries((comp.data || []).map(r => [r.code, r])),
      est: _wlEstByCode(est.data || []),
      tp: _wlTargetPrice(ops.data || []),
    };
    WL.err = null;
  } catch (e) {
    console.error('[투자노트]', e);
    WL.err = '투자노트 로드 실패: ' + (e.message || e);
    if (!NB_BOOKS[WL.tab] && document.contains(body)) { body.innerHTML = errorHTML(WL.err); return; }
  }
  if (!NB_BOOKS[WL.tab]) _wlRender();       // 미국 · IRP 표는 nbLoad가 그린다 — 여기서 다시 그리면 입력하던 칸이 사라진다
}

// KIS 추정실적 → {code: {연도: {eps, per, roe, e}}} (연도마다 가장 최근 수집분)
function _wlEstByCode(rows) {
  const out = {};
  rows.forEach(r => {
    const y = String(r.fiscal_period || '').slice(0, 4);
    const m = out[r.stock_code] = out[r.stock_code] || {};
    if (y && !m[y]) m[y] = { eps: r.eps, per: r.per, roe: r.roe, e: !!r.is_estimate };
  });
  return out;
}

// 가장 최근 분기의 총자본·지배지분(원) → {code: {total, parent, q, ym}} — 같은 분기에 연결이 있으면 연결
async function _wlEquity(codes) {
  const get = cols => sb.from('financials').select('stock_code,bsns_year,quarter,fs_div,total_equity' + cols)
    .in('stock_code', codes).gte('bsns_year', String(+kstToday().slice(0, 4) - 1)).not('total_equity', 'is', null).limit(5000);
  let res = await get(',parent_equity');
  const noCol = res.error?.code === '42703';   // sql/parent_equity.sql을 실행하기 전 — 지배지분을 총자본으로 봄(예전 값과 같음)
  if (noCol) res = await get('');
  if (res.error) throw res.error;
  return _wlEquityByCode(res.data || [], noCol);
}

function _wlEquityByCode(rows, noCol) {
  const ord = r => r.bsns_year + r.quarter + (r.fs_div === 'CFS' ? 1 : 0);
  const top = {};
  rows.forEach(r => { if (!top[r.stock_code] || ord(r) > ord(top[r.stock_code])) top[r.stock_code] = r; });
  return Object.fromEntries(Object.entries(top).map(([c, r]) => [c, {
    total: r.total_equity, q: `${r.bsns_year}년 ${r.quarter.slice(1)}분기`, ym: r.bsns_year + String(r.quarter.slice(1) * 3).padStart(2, '0'),
    // 별도 재무제표엔 비지배지분이 없어 총자본이 곧 지배지분
    parent: r.parent_equity ?? (r.fs_div === 'OFS' || noCol ? r.total_equity : null),
  }]));
}

// 원본 식 그대로 — 목표PE·목표PB·최근 PBR·추정 목표가 (tp 컨센 목표주가, eps {연도: 추정 EPS}, 자본은 원)
function _wlValuation({ tp, price, eps26, eps27, total, parent, shares }) {
  const eps = [eps26, eps27].filter(v => v != null);
  const avg = eps.length ? eps.reduce((s, v) => s + v, 0) / eps.length : null;
  const t = tp || 0;                                                             // 목표주가가 없으면 원본 자료는 0 — 목표PE · 목표PB '-', 기대수익율 −100%
  const tpe = avg ? t / avg : null;
  const tpb = parent && shares ? t / (parent / shares) : null;
  const ai = tpe != null && eps27 ? tpe * eps27 : null;
  const aj = tpb != null && total ? tpb * (total / shares) : null;
  return { tpe, tpb, pbrNow: price && total && shares ? price / (total / shares) : null,
    estTp: ai == null || aj == null ? null : !aj ? ai : !ai ? aj : (ai + aj) / 2 };      // 원본 AH = IF(AJ=0, AI, IF(AI=0, AJ, 평균)) — 어느 쪽이든 오류면 오류
}

// 컨센 목표주가 — 증권사마다 가장 최근 목표가(90일 안) → 평균
function _wlTargetPrice(rows) {
  const by = {};
  rows.forEach(r => {
    if (!(r.target_price > 0)) return;
    const m = by[r.stock_code] = by[r.stock_code] || {};
    if (!m[r.firm_name]) m[r.firm_name] = r.target_price;   // 최신순 정렬이라 처음 값이 최근
  });
  return Object.fromEntries(Object.entries(by).map(([c, m]) => {
    const v = Object.values(m);
    return [c, { avg: v.reduce((s, x) => s + x, 0) / v.length, n: v.length }];
  }));
}

// 표에 놓는 줄 — 헤지 셋은 늘(아직 아무것도 안 적었으면 id가 'h코드'), 그 아래 종목은 묶음끼리 모아 적은 차례대로
function _wlRows() {
  const all = WL.data.rows, fixed = new Set(WL_HEDGE.map(h => h[0])), ord = {};
  const hedge = WL_HEDGE.map(([code, name]) => all.find(r => r.stock_code === code) || { id: 'h' + code, stock_code: code, corp_name: name, hedge: true });
  const live = all.filter(r => r.group_name !== '청산' && !fixed.has(r.stock_code));
  live.forEach(r => { if (r.bucket && !(r.bucket in ord)) ord[r.bucket] = Object.keys(ord).length; });
  const at = r => r.bucket ? ord[r.bucket] : Infinity;
  const stocks = live.filter(r => !r.hedge).map((r, i) => [r, i]).sort((a, b) => at(a[0]) === at(b[0]) ? a[1] - b[1] : at(a[0]) - at(b[0])).map(z => z[0]);
  return [...hedge, ...live.filter(r => r.hedge)].map(r => ({ r, hedge: true })).concat(stocks.map(r => ({ r, hedge: false })));
}
const _wlRow = id => _wlRows().find(x => String(x.r.id) === String(id))?.r;

// 원본 식 그대로 — 원본에서 오류가 나는 자리는 null
function _wlCompute() {
  const d = WL.data, units = d.fund ? +d.fund.units : null, nav = d.nav ?? units;
  const div = (a, z) => a != null && z ? a / z : null;
  let no = 0;
  const rows = _wlRows().map(({ r, hedge }) => {
    const code = r.stock_code, m = d.mkt[code] || {}, c = d.comp[code] || {}, etf = d.etf.get(code);
    const price = +(m.price || d.px[code]?.[1] || etf?.[2]) || null, qty = +r.quantity || 0, tw = (+r.target_weight || 0) / 100;
    const x = { r, c, m, hedge, price, qty, tw, no: hedge ? 0 : ++no, value: qty * (price || 0), buy: +r.avg_price || price };
    x.name = r.corp_name || c.name || etf?.[1] || code;
    x.mk = WL_MKT[c.market] || '';
    x.sect = hedge ? [] : WL_SECT[d.sect[code]] || [];
    x.product = hedge ? x.name : c.product || '';                                // 원본 I11 = J11
    x.cap = m.market_cap ? m.market_cap / 1e8 : etf?.[3] ?? null;
    x.capW = hedge ? null : div(m.market_cap || null, d.totalCap);
    x.weight = div(x.value, nav);
    x.ret = price ? div(price - x.buy, x.buy) : null;
    x.can = nav == null ? null : div(nav * tw, price);                           // 편입가능(수량)
    x.fill = div(qty, x.can);                                                    // 편입비
    x.delta = x.can != null ? x.can - qty : null;                                // 증감(수량)
    // 밸류에이션
    const e = d.est[code] || {}, q = d.eq[code] || {}, tp = d.tp[code], epsOf = y => e[y]?.e ? e[y].eps : null;
    x.per = {}; x.pbr = {};
    WL_YEARS_A.forEach(y => {
      const v = e[y];
      if (v && !v.e) { x.per[y] = v.per; x.pbr[y] = v.per != null && v.roe != null ? v.per * v.roe / 100 : null; }
    });
    WL_YEARS_E.forEach(y => { const v = e[y]; if (v && price && v.eps) x.per[y] = price / v.eps; });
    x.tp = tp?.avg ?? null; x.tpN = tp?.n || 0; x.eqQ = q.q || ''; x.ym = q.ym || '';
    Object.assign(x, _wlValuation({ tp: x.tp, price, eps26: epsOf('2026'), eps27: epsOf('2027'), total: q.total, parent: q.parent, shares: d.shares[code] }));
    x.upside = x.estTp != null && price ? x.estTp / price - 1 : null;
    return x;
  });
  const sum = (f, a = rows) => a.reduce((s, x) => s + (+f(x) || 0), 0), buckets = {};
  rows.forEach(x => { if (!x.hedge) { const b = x.r.bucket || '(묶음 없음)'; buckets[b] = (buckets[b] || 0) + x.tw; } });
  const tw = sum(x => x.tw), lever = rows.find(x => x.r.stock_code === WL_LEVER).tw;
  return { rows, units, nav, bp: div(nav, units) != null ? nav / units * 1000 : null, buckets, tw, lever, cp: sum(x => x.r.cur_port) / 100,
    w: sum(x => x.weight), hw: sum(x => x.weight, rows.filter(x => x.hedge)), cashTw: +(1 - tw).toFixed(12) || 0, stockTw: Object.values(buckets).reduce((s, v) => s + v, 0) + lever,
    ym: rows.reduce((a, x) => x.ym > a ? x.ym : a, '') };
}

// 원본의 칸 차례대로 — [머리글 윗줄, 머리글, 값, {ed 적는 칸, t 글자 칸, name, sg 등락색, tip 설명, g 윗줄이 이어지는 칸, hid 원본에서 숨긴 칸, sum · sum2 위 합계 두 줄}]
function _wlCols(k) {
  const year = (g, y, f, hid) => [g, y + 'AS', f, { g, hid }];
  const mk = (m, t) => ['', '', x => x.mk === m ? _nbP(x.tw, 0) : '', { aid: t }];
  const zero = () => _nbP(0);                                                    // 원본에 적어 둔 0(AB10 · AC10)
  return [
    mk('KQ', '코스닥이면 목표비중'), mk('KS', '거래소면 목표비중'), ['', 'NO', x => x.no], ['', 'NO', x => x.no], ['', 'CODE', x => 'A' + x.r.stock_code, { t: 1 }], ['', '시장', x => x.mk, { t: 1 }],
    ['', '코드', x => x.sect[0] || '', { t: 1 }], ['', '산업구분', x => x.sect[1] || '', { t: 1, tip: x => x.sect[1] || '' }],
    ['', '주요생산제품', x => x.product, { t: 1, tip: x => x.product }], ['', '종목명', x => x.name, { name: 1, t: 1 }], ['현재가', '시가총액', x => _nbD(x.cap)], ['주가', '현재가', x => _nbD(x.price)],
    ...WL_YEARS_A.map(y => year('PER', y, x => _nbD(x.per[y], 1), 1)), ...WL_YEARS_E.map(y => year('PER', y, x => _nbD(x.per[y], 1))),
    ['목표PE', '', x => _nbD(x.tpe, 1), { hid: 1 }], ...WL_YEARS_A.map(y => year('PBR', y, x => _nbD(x.pbr[y], 1), 1)),
    ['', k.ym || '최근', x => _nbD(x.pbrNow, 1), { hid: 1, tip: x => x.pbrNow != null ? x.eqQ + ' 총자본 기준' : '' }],
    ['목표PB', '', x => _nbD(x.tpb, 1), { hid: 1, tip: x => x.tpb != null ? x.eqQ + ' 지배지분 기준' : '' }],
    ['추정', '목표가평균', x => _nbD(x.estTp), { hid: 1, tip: x => x.tp ? `컨센 목표주가 ${_nbC(x.tp)}원 (증권사 ${x.tpN}곳, 최근 ${WL_TP_DAYS}일)` : x.estTp === 0 ? '컨센 목표주가가 없어 원본 식대로 0으로 셉니다' : '' }],
    ['잔여', '기대수익율', x => _nbP(x.upside, 0), { hid: 1, sg: x => x.upside, tip: x => x.estTp === 0 ? '컨센 목표주가가 없어 원본 식대로 0으로 셉니다' : '' }],
    ['시총', '비중(%)', x => _nbP(x.capW, 2)],
    ['', '현재포트', x => _wlW(x, 'cur_port'), { ed: 'cur_port', sum: () => _nbP(k.cp), sum2: zero }], ['', '목표비중', x => _wlW(x, 'target_weight'), { ed: 'target_weight', sum: () => _nbP(k.tw), sum2: zero }],
    ['보유', '비중(%)', x => _nbP(x.weight), { sum: () => _nbP(k.w), sum2: () => _nbP(k.hw) }],
    ['편입', '매입가', x => x.buy ? String(Math.round(x.buy)) : '', { ed: 'avg_price' }], ['편입', '수익률', x => _nbP(x.ret), { sg: x => x.ret }],
    ['', '편입가능', x => _nbI(x.can)], ['', '현보유', x => x.r.quantity == null && !x.hedge ? '' : _nbI(x.qty), { ed: 'quantity', sum: () => _nbD(0) }], ['', '편입비(%)', x => _nbP(x.fill, 0)],
    ['', '증감(수량)', x => _nbI(x.delta), { sg: x => Math.round(x.delta) }], ['평가액', '(억)', x => _nbC(x.value / 1e8), { sum: () => '—' }],
  ].filter(c => _wlHid || !c[3]?.hid);
}
const _wlW = (x, f) => x.r[f] == null ? x.hedge ? _nbP(0) : '' : _nbW(x.r[f]);     // 헤지 줄은 원본처럼 적기 전에 0

// ── 그리기 ───────────────────────────────────────────────────────────────

const _wlNum = (v, d = 0) => v == null || !isFinite(v) ? '' : Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const _wlFs = 'font-size:calc(11px*var(--m-label))';

function _wlRender() {
  const body = document.getElementById('wl-body'), sum = document.getElementById('pb-summary');
  if (!body) return;
  if (NB_BOOKS[WL.tab]) { nbRender(WL.tab); return; }
  if (!WL.data) { document.getElementById('pb-summary').innerHTML = ''; body.innerHTML = WL.err ? errorHTML(WL.err) : loadingHTML('불러오는 중...'); return; }
  if (!WL.data.schemaOk) {
    sum.innerHTML = '';
    body.innerHTML = emptyHTML('준비 중 — sql/portfolio_book.sql을 Supabase에서 실행해야 합니다',
      '목표비중 · 묶음 · 헤지 칸과 원본좌수를 적을 표를 만듭니다');
    return;
  }
  const k = _wlCompute();
  sum.innerHTML = _wlSummaryHTML(k);
  body.classList.toggle('pb-show-table', _wlView === 'table');
  body.innerHTML = WL.tab === 'closed' ? _wlClosedHTML() : _wlBookHTML(k);
}

// 휴대폰 운용 규칙 접기(12-21) — 1,000px 메모라 휴대폰은 접어 두고 단추로(모양은 시황 .inv-fold-btn, 넓은 화면은 단추 없이 늘 보임)
const _wlRulesOpen = () => { try { return localStorage.getItem(WL_RULES_KEY) === '1'; } catch (e) { return false; } };
const _wlRulesBtn = (n = WL_RULES.length) => {
  const open = _wlRulesOpen();
  return `<button type="button" class="inv-fold-btn" data-n="${n}" aria-expanded="${open}" onclick="wlRulesFold(this)"><span>${open ? '운용 규칙 접기' : `운용 규칙 펼치기 (${n}묶음)`}</span>${_ICO.chev}</button>`;
};
function wlRulesFold(btn) {
  const open = !_wlRulesOpen();
  try { localStorage.setItem(WL_RULES_KEY, open ? '1' : ''); } catch (e) {}
  btn.closest('.pb-rules-card')?.classList.toggle('open', open);
  btn.outerHTML = _wlRulesBtn(+btn.dataset.n);
}
const _wlRulesText = rules => rules.map(([h, lines]) => `<div class="pb-rule-h">${escapeHtml(h)}</div>` + lines.map(l => `<div>${escapeHtml(l)}</div>`).join('')).join('');

// 휴대폰 '원본 표로 보기' ↔ '카드로 보기' — 다시 그리지 않고 #wl-body 표시만 바꿈(고르던 값 기억)
function wlPhoneView() {
  _wlView = _wlView === 'table' ? 'card' : 'table';
  try { localStorage.setItem(WL_VIEW_KEY, _wlView); } catch (e) {}
  const body = document.getElementById('wl-body');
  body?.classList.toggle('pb-show-table', _wlView === 'table');
  const b = document.getElementById('pb-view-btn');
  if (b) b.innerHTML = _wlViewLabel();
}
const _wlViewLabel = () => (_wlView === 'table' ? '카드로 보기' : '원본 표로 보기') + _ICO.chev;

// 원본에서 숨겨 둔 칸 펼치기 ↔ 숨기기
const _wlHidLabel = () => _wlHid ? '숨긴 칸 숨기기' : '숨긴 칸 보기';
function wlToggleHidden() {
  _wlHid = !_wlHid;
  try { localStorage.setItem(WL_HID_KEY, _wlHid ? '1' : ''); } catch (e) {}
  const b = document.getElementById('wl-hid-btn');
  if (b) b.textContent = _wlHidLabel();
  _wlRender();
}

// 휴대폰 종목 카드 — 이름(코드 · 묶음) · 현재가 · 수익률 / 현보유 · 비중 · 목표비중 · 증감. 숨긴 칸을 펼치면 목표가도
function _wlCardsHTML(k) {
  const c = (v, s) => `<span style="color:${chgColor(v)}">${s}</span>`;
  const rows = k.rows.map(x => {
    const { r } = x;
    // 시황 '내 종목 현황'은 group_name '보유중'도 보유로 센다 — 수량 없이 그것만 있는 종목이 두 화면에서 엇갈리지 않게(12-22)
    const held = !x.qty && r.group_name === '보유중' ? '보유 · 수량 입력 전' : `현보유 ${_nbI(x.qty)}`;
    const meta = ['A' + r.stock_code, x.mk, x.hedge ? '' : r.bucket].filter(Boolean).map(escapeHtml).join(' · ');
    return `<div class="pb-crow pb-crow-ed" onclick="wlEditSheet('${escJsStr(String(r.id))}', this, event)" aria-label="${escAttr(x.name + ' 입력')}">
      <div class="pb-cl">
        <span class="pb-c-name">${_wlNameHTML(x)}<span class="pb-c-mkt">${x.hedge ? '<span class="pb-c-tag">헤지</span>' : ''}${meta}</span></span>
        <span class="pb-c-px">${_nbD(x.price) || '현재가 —'}${x.ret != null ? c(x.ret, _nbP(x.ret)) : ''}</span>
      </div>
      <div class="pb-cl"><span>${held} · 비중 ${_nbP(x.weight) || '—'} / 목표비중 ${_wlW(x, 'target_weight') || '—'}</span><span>${x.delta != null ? `증감 ${c(Math.round(x.delta), _nbI(x.delta))}` : ''}</span></div>
      ${_wlHid && x.estTp ? `<div class="pb-cl"><span>추정 목표가 ${_nbC(x.estTp)}${x.upside != null ? ` · 기대수익율 ${c(x.upside, _nbP(x.upside, 0))}` : ''}</span></div>` : ''}
    </div>`;
  }).join('');
  return `<div class="card pb-cards">${rows}
    <div class="pb-crow pb-c-total"><div class="pb-cl"><span>합계</span></div>
      <div class="pb-cl"><span>현재포트 ${_nbP(k.cp)} · 목표비중 ${_nbP(k.tw)}</span><span>비중 ${_nbP(k.w)}</span></div></div>
  </div>`;
}
// 종목 이름 — 상장 종목은 누르면 종목 화면
const _wlNameHTML = x => x.hedge || !/^[0-9A-Z]{6}$/.test(x.r.stock_code) ? escapeHtml(x.name)
  : `<span class="stock-row" data-stock-open="${escAttr(x.r.stock_code)}" data-stock-name="${escAttr(x.name)}">${escapeHtml(x.name)}</span>`;

function _wlSummaryHTML(k) {
  const d = WL.data, none = '—', C = v => _nbOk(v) ? _nbC(v) : none, zero = _nbP(0);
  const on = (fn, t) => `onclick="${fn}()" style="cursor:pointer" title="눌러서 ${t} 입력"`, fOn = on('wlEditFund', '원본좌수'), nOn = on('wlEditNav', '순자산');
  const cell = (l, v, s = '', x = '') => `<div class="pb-kpi" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-kpi-v">${v}</div>${s ? `<div class="pb-kpi-s">${s}</div>` : ''}</div>`;
  const mc = (l, v, x = '') => `<div class="pb-ms-c" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-ms-v">${v}</div></div>`;
  const ret = k.bp != null ? (k.bp - 1000) / 1000 : null, bp = k.bp != null ? k.bp.toFixed(2) : none;
  const retS = ret != null ? `<span style="color:${chgColor(ret)}">${_nbP(ret, 2)}</span>` : '';
  const how = `기준가 = 순자산 ÷ 원본좌수 × 1000 · 원본좌수와 순자산은 직접 적습니다(순자산은 적기 전까지 원본좌수) · 주식평가액 · 현금잔고 · 편입비는 원본 식이 끊겨 있어 값이 없습니다 ·
      거래소 · 코스닥은 원본 식이 종목 아래 빈 줄을 더해 늘 0입니다${d.pxDate ? ` · 헤지 ETF 현재가는 ${d.pxDate} 종가` : ''}.`;
  return `<div class="card pb-sum">
    <div class="pb-msum"><div class="pb-ms-top">
        <div ${nOn}><div class="pb-kpi-l">순자산 ✎</div><div class="pb-ms-big">${C(k.nav)}</div></div>
        <div><div class="pb-kpi-l">기준가</div><div class="pb-ms-big">${bp}</div>${retS ? `<div class="pb-kpi-s">${retS}</div>` : ''}</div></div>
      <div class="pb-ms-row nb-ms-row">${mc('원본좌수 ✎', C(k.units), fOn)}${mc('주식평가액', none)}${mc('현금잔고', none)}${mc('편입비', none)}${mc('거래소', zero)}${mc('코스닥', zero)}</div></div>
    <div class="pb-kpis">${cell('거래소', zero)}${cell('코스닥', zero)}
      ${cell('원본좌수', `<span class="pb-edit-cash">${C(k.units)} ✎</span>`, '', fOn)}${cell('순자산', `<span class="pb-edit-cash">${C(k.nav)} ✎</span>`, '', nOn)}${cell('기준가', bp, retS)}
      ${cell('주식평가액', none)}${cell('현금잔고', none)}${cell('편입비', none)}</div>
    ${k.units ? '' : '<div class="pb-note">원본좌수를 눌러 원금과 같은 수를 적으면 기준가 · 비중 · 편입가능을 셉니다. 원본은 100,000,000입니다.</div>'}
    <div class="pb-note pb-note-f" style="color:var(--text3)">${how}</div>
    <div class="pb-fold-m">${noteFold('wl-sum', '계산 방법', how)}</div></div>`;
}

const _WL_NOTE = () => `비중 = 평가액 ÷ 순자산 · 편입가능 = 순자산 × 목표비중 ÷ 현재가 · 편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유 · 매입가는 적기 전까지 현재가입니다 ·
      맨 앞 두 칸은 코스닥 · 거래소 종목의 목표비중 · PER = 현재가 ÷ 추정 EPS(추정이 있는 약 200종목, 2028년은 없음).${_wlHid ? ` 최근 PBR = 현재가 ÷ 주당 총자본 · 목표PB = 컨센 목표주가 ÷ 주당 지배지분 ·
      추정 목표가 = (목표PE × 2027 EPS + 목표PB × 주당 총자본) ÷ 2.` : ''}`;

function _wlBookHTML(k) {
  const cols = _wlCols(k), note = _WL_NOTE();
  const cls = (o, x) => [o?.name ? 'pb-name' : '', o?.t || o?.name ? '' : 'ae-num', o?.t && o.tip ? 'pb-txt' : '', o?.aid ? 'nb-aid' : '', x && o?.ed ? 'pb-ed' : ''].filter(Boolean).join(' ');
  const td = (x, [, h, f, o]) => {
    const tip = o?.ed ? `${h} — 눌러서 입력` : o?.name ? x.name : o?.aid || o?.tip?.(x) || '';
    return `<td class="${cls(o, x)}"${o?.ed ? ` data-wl-edit="${o.ed}" data-wl-id="${escAttr(String(x.r.id))}"` : ''}${tip ? ` title="${escAttr(tip)}"` : ''}${o?.sg ? ` style="color:${chgColor(o.sg(x))}"` : ''}>${o?.name ? _wlNameHTML(x) : escapeHtml(String(f(x)))}</td>`;
  };
  const total = key => `<tr class="pb-total">${cols.map(c => `<td class="${cls(c[3])}">${c[3]?.[key]?.() ?? ''}</td>`).join('')}<td></td></tr>`;
  // 윗줄 — 원본에서 합친 칸(PER · PBR)은 이어서 한 칸으로
  const top = cols.reduce((a, c) => { const g = c[3]?.g, z = a[a.length - 1]; if (g && z?.g === g) z.n++; else a.push({ g, l: c[0], n: 1 }); return a; }, []);
  const del = x => x.hedge && WL_HEDGE.some(h => h[0] === x.r.stock_code) ? '' : `<button class="pb-del" title="표에서 빼기" aria-label="${escAttr(x.name + ' 빼기')}" onclick="wlRemoveRow(${x.r.id})">×</button>`;
  const alloc = [['현금', k.cashTw], ['반도체레버', k.lever], ['<b>주식비중</b>', k.stockTw, 1], ...Object.entries(k.buckets).map(([b, v]) => [escapeHtml(b), v])];
  return `
  <div class="pb-view-bar"><span>종목 ${k.rows.filter(x => !x.hedge).length}개 · 눌러서 입력</span>
    <button type="button" id="pb-view-btn" class="pb-view-btn" onclick="wlPhoneView()">${_wlViewLabel()}</button></div>
  ${_wlCardsHTML(k)}
  <div class="card pb-tblcard" style="margin-bottom:1rem"><div class="table-wrap pb-wrap"><table class="pb-tbl nb-tbl">
    <thead><tr class="pb-grp">${top.map(z => `<th${z.n > 1 ? ` colspan="${z.n}"` : ''}>${z.l}</th>`).join('')}<th></th></tr>
      <tr>${cols.map(c => `<th class="${cls(c[3])}"${c[3]?.aid ? ` title="${c[3].aid}"` : ''}>${c[1]}</th>`).join('')}<th></th></tr></thead>
    <tbody>${total('sum')}${total('sum2')}${k.rows.map(x => `<tr class="${x.hedge ? 'pb-hedge' : ''}">${cols.map(c => td(x, c)).join('')}<td>${del(x)}</td></tr>`).join('')}</tbody></table></div>
    <div class="pb-note pb-note-f" style="padding:6px 12px 8px;color:var(--text3)">${note}</div>
    <div class="pb-fold-m">${noteFold('wl-tbl', '표 계산', note)}</div></div>
  <div class="pb-bottom">
    <div class="card"><div class="card-header"><span class="card-title">목표 배분</span><button type="button" class="chip chip-sm" onclick="wlEditBuckets(this)">묶음 정하기</button></div>
      <table class="pb-mini"><tbody>${alloc.map(([l, v, b]) => `<tr><td>${l}</td><td class="ae-num">${b ? `<b>${_nbP(v)}</b>` : _nbP(v)}</td></tr>`).join('')}</tbody></table></div>
    <div class="card pb-rules-card${_wlRulesOpen() ? ' open' : ''}"><div class="card-header"><span class="card-title">운용 규칙</span><span class="card-sub">원본 메모 그대로</span></div>
      <div class="pb-rules">${_wlRulesText(WL_RULES)}</div>
      ${_wlRulesBtn()}</div>
  </div>`;
}

// ── 표에서 직접 입력 ─────────────────────────────────────────────────────

document.addEventListener('click', e => {
  const td = e.target.closest('td[data-wl-edit]');
  if (!td || td.querySelector('input')) return;
  const id = td.dataset.wlId, f = td.dataset.wlEdit, r = WL.data && _wlRow(id);
  if (r) _wlCellInput(td, r[f], false, v => _wlSave(id, f, v), _wlRender);
});

// 표 칸을 입력 칸으로 — Enter·칸 밖 누르기 = 저장, Esc = 되돌리기 (국내 표와 note-book.js가 함께 씀)
function _wlCellInput(td, cur, text, save, cancel) {
  td.innerHTML = `<input class="pb-input" ${text ? 'type="text"' : 'type="number" step="any"'} value="${escAttr(String(cur ?? ''))}">`;
  const inp = td.querySelector('input');
  inp.focus(); inp.select();
  let done = false;
  const finish = ok => { if (done) return; done = true; ok ? save(inp.value) : cancel(); };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') finish(true); if (ev.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
}

// 입력 글자 → 저장 값: 묶음은 글자(빈칸 = 없음), 나머지는 숫자(쉼표·빈칸·% 무시, 빈칸 = 없음, 숫자가 아니거나 0보다 작으면 NaN), 현보유는 정수
function _wlParse(f, raw) {
  if (f === 'bucket') return String(raw ?? '').trim() || null;
  const t = String(raw ?? '').replace(/[,\s%]/g, '');
  if (t === '') return null;
  const v = Number(t);
  return !isFinite(v) || v < 0 ? NaN : f === 'quantity' ? Math.round(v) : v;
}

// 금액 글자 → 숫자(쉼표·빈칸·'원' 무시, 빈칸·글자는 NaN)
function _wlAmt(s) { const t = String(s ?? '').replace(/[,\s원]/g, ''); return t === '' ? NaN : Number(t); }

// 표 칸 하나 입력 → 같은 저장(한 칸짜리)
function _wlSave(id, f, raw) { return _wlSaveFields(id, { [f]: raw }); }

// 한 종목 여러 칸 한 번에 저장(휴대폰 편집 창·표 칸) — vals: { 칸: 입력 글자 }. 바뀐 칸만 씀.
// 현보유가 0 ↔ 양수로 바뀌면 보유 시작일·상태·청산 기록(매도가 확인)은 예전 표 입력과 같은 규칙
async function _wlSaveFields(id, vals) {
  const r = _wlRow(id);
  if (!r) return;
  const upd = {};
  for (const [f, raw] of Object.entries(vals)) {
    const v = _wlParse(f, raw);
    if (Number.isNaN(v)) { toast('숫자만 넣을 수 있어요', 'error'); _wlRender(); return; }
    if ((r[f] ?? null) !== v) upd[f] = v;
  }
  if (!Object.keys(upd).length) { _wlRender(); return; }
  upd.updated_at = new Date().toISOString();
  try {
    if ('quantity' in upd) {
      const prev = r.quantity || 0, now = upd.quantity || 0;
      if (prev <= 0 && now > 0) { upd.opened_at = r.opened_at || kstToday(); upd.group_name = '보유중'; }
      if (prev > 0 && now <= 0) {
        const px = _wlCompute().rows.find(x => x.r === r)?.price;
        const sell = await askInput({ title: `${r.corp_name} 현보유 ${_wlNum(prev)}주를 0으로 바꿉니다`, text: '전량 매도했으면 청산으로 기록해 두세요. 나중에 복기를 적을 수 있습니다.',
          label: '매도가(원)', value: px ? _wlNum(px) : '', num: true, ok: '청산으로 기록', alt: { label: '기록 없이 수량만 0으로', value: '' },
          check: s => _wlAmt(s) > 0 ? '' : '매도가를 숫자로 넣어 주세요',
          hint: s => r.avg_price && _wlAmt(s) > 0 ? `매입가 ${_wlNum(r.avg_price)}원 대비 ${fmtPct((_wlAmt(s) / r.avg_price - 1) * 100)}` : '' });
        if (sell === null) { _wlRender(); toast('저장하지 않았습니다', 'info'); return; }
        if (sell) { await _wlRecordClose(r, prev, _wlAmt(sell)); upd.group_name = '청산'; }
        else upd.group_name = '관심';
        upd.opened_at = null;
      }
      // 수량 없이 '보유중'만 있던 종목(카드 '보유 · 수량 입력 전')에 0을 넣으면 = 안 가짐 → 관심(시황 '보유'에서도 빠짐, 12-22).
      // 위 두 갈래는 수량이 0↔양수로 바뀔 때만이라 이 경우 '보유중'을 지울 길이 없었음
      if (prev <= 0 && now <= 0 && r.group_name === '보유중') { upd.group_name = '관심'; upd.opened_at = null; }
    }
    // 헤지 줄은 처음 적을 때 만든다(id가 'h코드')
    await sbMust(String(r.id)[0] === 'h' ? sb.from('watchlist').insert({ stock_code: r.stock_code, corp_name: r.corp_name, group_name: '관심', hedge: true, ...upd })
      : sb.from('watchlist').update(upd).eq('id', r.id));
  } catch (e) {
    toast('저장 실패: ' + (e.message || e), 'error');
  }
  loadWatchlist();
}

// 휴대폰 카드 누르면 편집 창(12-21) — 표에 흩어진 입력 칸을 한곳에. 종목 이름(누르면 종목 열기)은 빼고
function wlEditSheet(id, opener, ev) {
  if (ev?.target?.closest?.('[data-stock-open]')) return;
  const x = _wlCompute().rows.find(z => String(z.r.id) === String(id));
  if (!x) return;
  const { r } = x, fixed = WL_HEDGE.some(h => h[0] === r.stock_code);
  const fld = (f, label, val, hint, mode = 'decimal') => `<label class="pb-f">
      <span class="pb-f-l">${label}${hint ? `<small>${hint}</small>` : ''}</span>
      <input class="form-input pb-f-in" data-f="${f}" type="text" ${mode ? `inputmode="${mode}"` : ''} autocomplete="off" value="${escAttr(val == null ? '' : String(val))}"></label>`;
  const sh = openFormSheet(`${r.corp_name || r.stock_code} 입력`, `
    <div class="pb-f-grid">
      ${fld('quantity', '현보유(주)', r.quantity, x.can ? `편입가능 ${_nbI(x.can)}` : '', 'numeric')}
      ${fld('avg_price', '매입가', r.avg_price, x.price ? `현재가 ${_nbC(x.price)}` : '')}
      ${fld('target_weight', '목표비중(%)', r.target_weight, x.weight != null ? `지금 비중 ${_nbP(x.weight)}` : '')}
      ${fld('cur_port', '현재포트(%)', r.cur_port, '')}
      ${x.hedge ? '' : fld('bucket', '묶음', r.bucket, '같은 이름끼리 합침', '')}
    </div>
    <div class="pb-f-err" role="alert"></div>
    <div class="pb-f-acts">
      ${fixed ? '<button type="button" class="btn" onclick="closeActSheet()">취소</button>' : '<button type="button" class="btn pb-f-del">표에서 빼기</button>'}
      <button type="button" class="btn btn-primary pb-f-save">저장</button>
    </div>`, opener);
  const err = sh.querySelector('.pb-f-err');
  const save = () => {
    const vals = {};
    for (const el of sh.querySelectorAll('[data-f]')) {
      const f = el.dataset.f;
      vals[f] = el.value;
      if (Number.isNaN(_wlParse(f, vals[f]))) {
        err.textContent = `${el.closest('.pb-f').querySelector('.pb-f-l').firstChild.textContent.trim()}: 숫자만 넣을 수 있어요`;
        el.focus();
        return;
      }
    }
    closeActSheet();
    _wlSaveFields(id, vals);
  };
  sh.querySelector('.pb-f-save').onclick = save;
  if (!fixed) sh.querySelector('.pb-f-del').onclick = () => { closeActSheet(); wlRemoveRow(r.id); };
  sh.querySelectorAll('.pb-f-in').forEach(el => {
    el.addEventListener('input', () => { err.textContent = ''; });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  });
}

async function wlRemoveRow(id) {
  const r = WL.data.rows.find(x => x.id === id);
  if (!r) return;
  if (!(await askConfirm({ title: `${r.corp_name || r.stock_code} 종목을 표에서 뺄까요?`, ok: '빼기', danger: true,
    text: r.quantity > 0 ? `현보유 ${_wlNum(r.quantity)}주가 있습니다. 이대로 빼면 청산 기록은 남지 않습니다.` : '적어 둔 비중과 묶음도 함께 지워집니다.' }))) return;
  const { error } = await sb.from('watchlist').delete().eq('id', id);
  if (error) toast('빼지 못했습니다: ' + error.message, 'error');
  loadWatchlist();
}

// ── 원본좌수 · 순자산 · 묶음 ─────────────────────────────────────────────

async function wlEditFund() {
  if (!WL.data?.schemaOk) return;
  const f = WL.data.fund;
  const raw = await askInput({ title: '원본좌수', label: '좌수(원금과 같은 수)', value: f ? _nbC(+f.units) : '', num: true, ok: '저장', check: _nbPos });
  if (raw === null) return;
  const v = _wlAmt(raw), row = { amount: v, units: v, price: 1000 };
  try { await sbMust(f ? sb.from('portfolio_flows').update(row).eq('id', f.id) : sb.from('portfolio_flows').insert({ flow_date: kstToday(), memo: '원본좌수', ...row })); }
  catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
  loadWatchlist();
}

async function wlEditNav() {
  if (!WL.data?.schemaOk) return;
  const k = _wlCompute();
  if (!k.units) { toast('원본좌수를 먼저 적어 주세요', 'info'); return; }
  const raw = await askInput({ title: '순자산', label: '원', value: _nbC(k.nav), num: true, ok: '저장', check: _nbPos,
    hint: s => _wlAmt(s) > 0 ? `기준가 ${(_wlAmt(s) / k.units * 1000).toFixed(2)}` : '' });
  if (raw === null) return;
  try { await sbMust(sb.from('app_config').upsert({ key: WL_NAV_KEY, value: String(_wlAmt(raw)), updated_at: new Date().toISOString() }, { onConflict: 'key' })); }
  catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
  loadWatchlist();
}

// 묶음 — 원본은 아래 칸의 합계 식(I43 · I44)이 어느 줄부터 어느 줄까지 더할지로 묶는다. 여기서는 종목마다 이름을 적는다
function wlEditBuckets(opener) {
  const rows = _wlRows().filter(x => !x.hedge);
  if (!rows.length) { toast('종목을 먼저 넣어 주세요', 'info'); return; }
  const sh = openFormSheet('묶음 정하기', `
    <div class="pb-f-grid">${rows.map(({ r }) => `<label class="pb-f"><span class="pb-f-l">${escapeHtml(r.corp_name || r.stock_code)}</span>
      <input class="form-input pb-f-in" data-id="${r.id}" type="text" list="wl-buckets" autocomplete="off" value="${escAttr(r.bucket || '')}"></label>`).join('')}</div>
    <datalist id="wl-buckets">${[...new Set(rows.map(x => x.r.bucket).filter(Boolean))].map(b => `<option value="${escAttr(b)}">`).join('')}</datalist>
    <div class="pb-f-acts"><button type="button" class="btn" onclick="closeActSheet()">취소</button><button type="button" class="btn btn-primary pb-f-save">저장</button></div>`, opener);
  sh.querySelector('.pb-f-save').onclick = async () => {
    const ch = [...sh.querySelectorAll('[data-id]')].map(el => [rows.find(x => String(x.r.id) === el.dataset.id).r, el.value.trim() || null]).filter(([r, v]) => (r.bucket || null) !== v);
    closeActSheet();
    if (!ch.length) return;
    try { await Promise.all(ch.map(([r, v]) => sbMust(sb.from('watchlist').update({ bucket: v, updated_at: new Date().toISOString() }).eq('id', r.id)))); }
    catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
    loadWatchlist();
  };
}

// ── 청산 기록 · 매매 복기 (원본에 없는 기능 중 남긴 것) ─────────────────────

// 표마다 돈의 단위 — 미국은 달러, 나머지는 원
const _jrMoney = (j, v) => j.book === 'us' ? (v > 0 ? '+' : '') + _wlNum(v, 2) + '달러' : fmtWon(v, true);
const _jrPx = (j, v) => _wlNum(v, j.book === 'us' ? 2 : 0);

async function _wlRecordClose(r, qty, sell, book) {
  const buy = r.avg_price || null;
  const days = r.opened_at ? Math.round((new Date(kstToday()) - new Date(r.opened_at)) / 86400000) : null;
  const { error } = await sb.from('trade_journal').insert({
    stock_code: r.stock_code, corp_name: r.corp_name, watchlist_id: r.id, closed_date: kstToday(),
    avg_buy: buy, avg_sell: sell, realized: buy ? (book === 'us' ? Math.round((sell - buy) * qty * 100) / 100 : Math.round((sell - buy) * qty)) : null,
    return_pct: buy ? Math.round((sell / buy - 1) * 1000) / 10 : null, hold_days: days, ...(book ? { book } : {}),
    updated_at: new Date().toISOString() });
  if (error) throw error;
}

function _wlClosedHTML() {
  const js = WL.data.journals;
  if (js == null) return emptyHTML('청산 기록 표(trade_journal)가 없습니다', 'sql/trade_journal.sql을 실행하세요');
  if (!js.length) return emptyHTML('청산 기록이 없습니다', '표에서 현보유를 0으로 바꾸면 청산으로 기록할 수 있습니다');
  return `<div class="card"><div class="table-wrap"><table class="pb-mini" style="width:100%">
    <thead><tr><th>종목</th><th>청산일</th><th class="ae-num">매입가 → 매도가</th><th class="ae-num">수익률</th>
      <th class="ae-num">실현손익</th><th class="ae-num">보유</th><th>매도 사유</th><th>교훈</th><th></th></tr></thead>
    <tbody>${js.map(j => `<tr>
      <td>${escapeHtml(j.corp_name || j.stock_code)}${NB_BOOKS[j.book] ? ` <span class="tag-q">${NB_BOOKS[j.book].name}</span>` : ''}</td><td>${j.closed_date || ''}</td>
      <td class="ae-num">${_jrPx(j, j.avg_buy)} → ${_jrPx(j, j.avg_sell)}</td>
      <td class="ae-num" style="color:${chgColor(j.return_pct)}">${j.return_pct != null ? (j.return_pct > 0 ? '+' : '') + j.return_pct + '%' : ''}</td>
      <td class="ae-num" style="color:${chgColor(j.realized)}">${j.realized != null ? _jrMoney(j, j.realized) : ''}</td>
      <td class="ae-num">${j.hold_days != null ? j.hold_days + '일' : ''}</td>
      <td>${escapeHtml(j.sell_reason || '')}</td><td class="pb-txt" title="${escAttr(j.lesson || '')}">${escapeHtml(j.lesson || '')}</td>
      <td style="white-space:nowrap"><button class="chip chip-sm" onclick="openJournalModal(${j.id})">${j.sell_reason || j.lesson ? '복기 수정' : '복기'}</button>
        <button class="chip chip-sm" title="원본 표로 다시 담기(관심)" onclick="${NB_BOOKS[j.book] ? `setWlTab('${j.book}');nbAddItem('${j.book}','${escJsStr(j.stock_code)}','${escJsStr(j.corp_name || j.stock_code)}')` : `wlReopen('${escJsStr(j.stock_code)}')`}">다시 담기</button></td>
    </tr>`).join('')}</tbody></table></div></div>`;
}

async function wlReopen(code) {
  const r = WL.data.rows.find(x => x.stock_code === code);
  try {
    if (r) await sbMust(sb.from('watchlist').update({ group_name: '관심', updated_at: new Date().toISOString() }).eq('id', r.id));
    else {
      const j = WL.data.journals.find(x => x.stock_code === code);
      await sbMust(sb.from('watchlist').insert({ stock_code: code, corp_name: j?.corp_name || code, group_name: '관심' }));
    }
  } catch (e) { toast('다시 담기 실패: ' + e.message, 'error'); return; }
  WL.tab = 'book';
  document.querySelectorAll('[data-wl-tab]').forEach(b => { b.classList.toggle('active', b.dataset.wlTab === 'book'); b.setAttribute('aria-selected', b.dataset.wlTab === 'book'); });
  loadWatchlist();
}

function openJournalModal(id) {
  const j = WL.data?.journals?.find(x => x.id === id);
  if (!j) return;
  closeModal('m-journal');
  const reasons = ['목표 달성', '손절 룰', '펀더멘털 훼손', '더 좋은 기회', '패닉·감정', '자금 필요', '기타'];
  const auto = (label, val, color = 'var(--text1)') =>
    `<div style="flex:1;min-width:90px;background:var(--bg2);border-radius:var(--radius-sm);padding:8px 10px">
       <div style="${_wlFs};color:var(--text2)">${label}</div>
       <div style="font-size:calc(15px*var(--m-title));font-weight:700;color:${color}">${val}</div></div>`;
  const ov = document.createElement('div');
  ov.id = 'm-journal';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal" style="width:520px;max-width:95vw;max-height:90vh;overflow-y:auto">
      <div class="modal-header"><span class="modal-title">${escapeHtml(j.corp_name || j.stock_code)} · ${_ICO.pen}매매 복기</span>
        <button class="modal-close" onclick="closeModal('m-journal')">×</button></div>
      <div style="padding:1.25rem;display:flex;flex-direction:column;gap:14px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${auto('실현손익', j.realized != null ? _jrMoney(j, j.realized) : '—', chgColor(j.realized))}
          ${auto('수익률', j.return_pct != null ? `${j.return_pct > 0 ? '+' : ''}${j.return_pct}%` : '—', chgColor(j.return_pct))}
          ${auto('보유기간', j.hold_days != null ? `${j.hold_days}일` : '—')}
          ${auto('매입가 → 매도가', `${_jrPx(j, j.avg_buy) || '—'} → ${_jrPx(j, j.avg_sell) || '—'}`)}
        </div>
        <div><div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">매도 사유</div>
          <select class="form-select" id="j-reason" style="width:100%"><option value="">선택…</option>
            ${reasons.map(r => `<option value="${r}" ${j.sell_reason === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div><div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">잘한 점</div>
            <textarea class="form-input" id="j-well" style="width:100%;box-sizing:border-box;height:54px;resize:vertical">${escapeHtml(j.did_well || '')}</textarea></div>
          <div><div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">아쉬운 점</div>
            <textarea class="form-input" id="j-poorly" style="width:100%;box-sizing:border-box;height:54px;resize:vertical">${escapeHtml(j.did_poorly || '')}</textarea></div>
        </div>
        <div><div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">교훈 (다음 거래에 적용)</div>
          <input type="text" class="form-input" id="j-lesson" value="${escAttr(j.lesson || '')}" style="width:100%;box-sizing:border-box"></div>
        <div><div style="font-size:calc(12px*var(--m-sub));color:var(--text1);margin-bottom:4px">프로세스 점수 <span style="color:var(--text2);font-weight:400">(결과와 무관하게 판단·실행의 질)</span></div>
          <span id="j-stars">${[1, 2, 3, 4, 5].map(n => `<span onclick="_setJournalScore(${n})" data-star="${n}" style="cursor:pointer;font-size:var(--fs-big);color:${(j.process_score || 0) >= n ? 'var(--accent)' : 'var(--text3)'}">★</span>`).join('')}</span>
          <input type="hidden" id="j-process" value="${j.process_score || ''}"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button class="btn" onclick="closeModal('m-journal')">취소</button>
          <button class="btn btn-primary" onclick="saveJournalFromForm(${j.id})">복기 저장</button></div>
      </div></div>`;
  openModalEl(ov);
}

function _setJournalScore(n) {
  const inp = document.getElementById('j-process'); if (inp) inp.value = n;
  document.querySelectorAll('#j-stars [data-star]').forEach(s => {
    s.style.color = Number(s.dataset.star) <= n ? 'var(--accent)' : 'var(--text3)';
  });
}

async function saveJournalFromForm(id) {
  const g = k => document.getElementById(k)?.value?.trim() || null;
  const { error } = await sb.from('trade_journal').update({
    sell_reason: g('j-reason'), did_well: g('j-well'), did_poorly: g('j-poorly'), lesson: g('j-lesson'),
    process_score: parseInt(document.getElementById('j-process')?.value) || null, updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) { toast('복기 저장 실패: ' + error.message, 'error'); return; }
  closeModal('m-journal');
  loadWatchlist();
}

// ── 종목 추가 (스크리너 '+WL'도 이 창 — WL.prefill) ─────────────────────────

function openWatchlistModal() {
  closeModal('m-watchlist');
  const pre = WL.prefill;
  WL.prefill = null;
  const ov = document.createElement('div');
  ov.id = 'm-watchlist';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal" style="width:480px;max-width:95vw;max-height:90vh;overflow-y:auto">
      <div class="modal-header"><span class="modal-title">종목 추가</span>
        <button class="modal-close" onclick="closeModal('m-watchlist')">×</button></div>
      <div style="padding:1.1rem;display:flex;flex-direction:column;gap:10px">
        <input type="text" id="wl-q" class="form-input" placeholder="종목명 또는 코드" value="${escAttr(pre?.corp_name || '')}" oninput="wlSearch(this.value)">
        <div id="wl-results"></div>
        <div style="border-top:1px solid var(--border);padding-top:10px;${_wlFs};color:var(--text2)">시세에 없는 종목(ETF 등)은 코드를 직접 — 가격은 장 마감 뒤(16:30) 들어옵니다</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <input type="text" id="wl-mcode" class="form-input" placeholder="코드(예: 252670)" style="width:130px">
          <input type="text" id="wl-mname" class="form-input" placeholder="이름(예: KODEX 200선물인버스2X)" style="flex:1;min-width:140px">
          <label style="${_wlFs};color:var(--text2);white-space:nowrap"><input type="checkbox" id="wl-mhedge"> 헤지 칸</label>
          <button class="btn" onclick="wlAddManual()">추가</button>
        </div>
        <div class="pb-f-err" id="wl-merr" role="alert"></div>
      </div></div>`;
  openModalEl(ov);
  if (pre?.corp_name) wlSearch(pre.corp_name);
  document.getElementById('wl-q')?.focus();
}

let _wlSearchSeq = 0;
async function wlSearch(q) {
  const el = document.getElementById('wl-results');
  q = (q || '').trim();
  if (!el) return;
  if (!q) { el.innerHTML = ''; return; }
  const seq = ++_wlSearchSeq;
  const like = q.replace(/[%_,()]/g, '');
  const { data } = await sb.from('companies').select('code,name,market').eq('active', true)
    .or(`name.ilike.%${like}%,code.eq.${like}`).limit(12);
  if (seq !== _wlSearchSeq) return;
  const have = new Set((WL.data?.rows || []).filter(r => r.group_name !== '청산').map(r => r.stock_code));
  el.innerHTML = (data || []).map(c => `<div class="pb-sr">
      <span>${escapeHtml(c.name)} <span style="color:var(--text3)">${c.code} · ${WL_MKT[c.market] || ''}</span></span>
      ${have.has(c.code) ? '<span style="color:var(--text3)">표에 있음</span>'
        : `<button class="chip chip-sm" onclick="wlAdd('${escJsStr(c.code)}','${escJsStr(c.name)}',false)">추가</button>`}</div>`).join('')
    || `<div style="${_wlFs};color:var(--text3)">찾는 종목이 없습니다</div>`;
}

function wlAddManual() {
  const code = (document.getElementById('wl-mcode').value || '').trim().toUpperCase().replace(/^A/, '');
  const name = (document.getElementById('wl-mname').value || '').trim();
  const bad = !/^[0-9A-Z]{6}$/.test(code) ? '코드 6자리를 넣어 주세요' : !name ? '이름을 넣어 주세요' : '';
  document.getElementById('wl-merr').textContent = bad;
  if (bad) return;
  wlAdd(code, name, document.getElementById('wl-mhedge').checked);
}

async function wlAdd(code, name, hedge) {
  try {
    const { data: ex } = await sb.from('watchlist').select('id,group_name').eq('stock_code', code).limit(1);
    if (ex?.[0]) {
      if (ex[0].group_name === '청산') await sbMust(sb.from('watchlist').update({ group_name: '관심', hedge, updated_at: new Date().toISOString() }).eq('id', ex[0].id));
      else { toast?.('이미 표에 있습니다', 'info'); return; }
    } else {
      const { error } = await sb.from('watchlist').insert({ stock_code: code, corp_name: name, group_name: '관심', hedge });
      if (error) throw error;
    }
    closeModal('m-watchlist');
    toast?.(`${name} 추가`, 'success');
    if (document.getElementById('wl-body')) loadWatchlist();
  } catch (e) { toast('추가 실패: ' + (e.message || e), 'error'); }
}
