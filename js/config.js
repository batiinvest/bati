// config.js — Supabase 연결, 전역 상수, 앱 상태
// ══════════════════════════════════════════
//  Supabase 연결 설정
//  SB_URL, SB_KEY 두 줄만 본인 값으로 교체하세요
//  SB_KEY: Supabase > Settings > API > anon public (eyJ...로 시작하는 값)
// ══════════════════════════════════════════
const SB_URL = 'https://ngyzcpogfxbkoqkcfipv.supabase.co';
const SB_KEY = 'sb_publishable_Z1NulIB63zzJABeC4eWLFw_UOyXCosq';               // ← 교체

// 로그인 유지: 만료되면 SDK가 refresh token으로 갱신. 저장 이름 'bati-auth-v2'는 index.html 머리 스크립트(로그인 확인 중 화면)도 읽음 — 바꾸면 같이 바꿀 것.
// 자동 로그인(12-20, 로그인 화면 체크 · 기본 켬): 켬 = localStorage(브라우저·설치 앱을 닫아도 남음), 끔 = sessionStorage(창·앱을 닫으면 로그아웃).
//   고른 값은 localStorage 'bati-remember'('0' = 끔) — 로그인 버튼을 누를 때 auth.js authSetRemember가 정함. 흐름은 auth.js 머리말.
const AUTH_STORAGE_KEY = 'bati-auth-v2';
const AUTH_REMEMBER_KEY = 'bati-remember';
function authRemember() { try { return localStorage.getItem(AUTH_REMEMBER_KEY) !== '0'; } catch (e) { return true; } }
const AUTH_STORE = {   // SDK가 세션을 읽고 쓸 때마다 지금 고른 쪽 저장소로
  getItem(k)    { try { return (authRemember() ? localStorage : sessionStorage).getItem(k); } catch (e) { return null; } },
  setItem(k, v) { try { (authRemember() ? localStorage : sessionStorage).setItem(k, v); } catch (e) { /* 저장소 차단 */ } },
  removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* 저장소 차단 */ } },
};
const sb = supabase.createClient(SB_URL, SB_KEY, {
  auth: {
    storageKey: AUTH_STORAGE_KEY,
    storage: AUTH_STORE,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  }
});
const DB = sb.from.bind(sb);

// ══════════════════════════════════════════
//  지난번 화면 값 (12-24) — 열자마자 지난번에 받은 값으로 자리를 채우고, 새 값이 오면 숫자만 바꾼다.
//  카드가 도착하는 대로 아래 카드를 밀어내던 것(시황이 0.5초 사이 다섯 번 밀림)을 막는다. 지금은 시황만 씀(investment.js).
//  저장소는 로그인과 같은 쪽(AUTH_STORE) — '자동 로그인'을 끄면 창을 닫을 때 함께 사라진다. 로그아웃하면 지움(auth.js).
//  쓰는 화면은 그 값의 기준 시각을 함께 보여 줄 것. 사람마다 다른 값이 있어 저장한 사람(u)이 다르면 안 쓴다
// ══════════════════════════════════════════
const LAST_PREFIX = 'bati-last:';
function lastGet(key, maxDays = 7) {
  try {
    const o = JSON.parse(AUTH_STORE.getItem(LAST_PREFIX + key));
    if (!o || o.u !== (A.user?.id || '')) return null;
    return Date.now() - o.t > maxDays * 86400e3 ? null : o;   // { v 값, d 저장한 날(KST), t 시각 }
  } catch (e) { return null; }
}
function lastSet(key, v) {
  if (!A.user) return;   // 로그아웃한 뒤 늦게 끝난 카드가 다시 적지 않게
  AUTH_STORE.setItem(LAST_PREFIX + key, JSON.stringify({ u: A.user.id, t: Date.now(), d: kstToday(), v }));
}
function lastClear() {
  try {
    [localStorage, sessionStorage].forEach(s =>
      Object.keys(s).filter(k => k.startsWith(LAST_PREFIX)).forEach(k => s.removeItem(k)));
  } catch (e) { /* 저장소 차단 */ }
}

// ══════════════════════════════════════════
//  재무제표 연결/별도 선택 — 분기마다 CFS(연결)가 있으면 연결, 없으면 OFS(별도). 원본·백엔드 earnings_stage.prefer_fs와 같음.
//  financials는 종목마다 CFS만/OFS만/둘다가 섞임(연결대상 없는 단일법인은 OFS만). 12-29 전에는 종목마다 하나로 고정해서
//  자회사를 정리하고 별도만 내는 회사(120곳)가 옛 연결 분기에서 멈춰 보였다. 행에 bsns_year·quarter가 있어야 한다.
//  finNormalizeQuarters 다음에 건다: 연결을 사업보고서에서 처음 낸 해의 4분기는 연결 연간값이 빠지고 별도 4분기가 남는다.
// ══════════════════════════════════════════
function finPreferFs(rows) {
  if (!rows || !rows.length) return rows || [];
  const key = r => `${r.stock_code ?? ''}|${r.bsns_year}|${r.quarter}`;   // stock_code가 없으면 한 종목의 행
  const cfs = new Set(rows.filter(r => r.fs_div === 'CFS').map(key));
  return rows.filter(r => r.fs_div === 'CFS' || (r.fs_div === 'OFS' && !cfs.has(key(r))));
}

// finPreferFs를 거친 한 종목의 행 → 화면에 적을 기준: '연결' · '별도' · '별도, 2023 Q3까지 연결'(가장 최근 분기의 기준이 앞).
function finBasisLabel(rows) {
  const nm = r => r.fs_div === 'CFS' ? '연결' : '별도';
  const s = (rows || []).filter(r => r.fs_div)
    .sort((a, b) => `${a.bsns_year}${a.quarter}`.localeCompare(`${b.bsns_year}${b.quarter}`));
  if (!s.length) return '';
  const last = s[s.length - 1], old = s.filter(r => r.fs_div !== last.fs_div).pop();
  return nm(last) + (old ? `, ${old.bsns_year} ${old.quarter}까지 ${nm(old)}` : '');
}

// ── financials 누적 행 정규화 — 백엔드 fin_rules.is_annual_q4와 같은 규칙 (2026-10-03 DART 대조) ──
// is_cumulative=true는 직전 분기가 없어 수집기가 순분기로 못 바꾼 행이다. 뜻이 분기마다 다르다:
//  · 1~3분기: 손익은 분기 단독 그대로 맞다. 누적(연초~)인 건 현금흐름뿐 → 현금흐름 칸만 비운다.
//  · 4분기: 손익·현금흐름이 사업보고서 '연간값'. 같은 해 1~3분기가 다 있으면 빼서 4분기 단독으로,
//    없으면(대부분 상장 첫해·리츠) 분기 값을 알 수 없어 뺀다 — 연간값이 '4분기'로 보이면
//    분기 차트가 튀고 다음 분기가 급감처럼 보이며 TTM(4분기 합)이 부풀려진다.
//  keepAnnualQ4: 최신값 표처럼 종목이 사라지면 안 되는 곳 — 행을 남기고 _annual=true 표시.
//  is_cumulative를 select하지 않은 호출은 그대로 통과(기존 동작).
const _FIN_FLOW = ['revenue', 'cogs', 'gross_profit', 'sga', 'rd_expense', 'other_operating_income',
  'other_operating_expense', 'operating_profit', 'pretax_income', 'net_income', 'finance_income', 'finance_cost'];
const _FIN_CF = ['operating_cashflow', 'investing_cashflow', 'financing_cashflow', 'cash_increase', 'capex',
  'capex_intangible', 'depreciation', 'amortization', 'capex_total', 'da', 'ebitda', 'fcf', 'fcf_direct', 'fcf_indirect'];
const _FIN_UNKNOWN_AFTER_SPLIT = ['revenue_yoy', 'revenue_qoq', 'op_profit_yoy', 'op_profit_qoq',
  'net_income_yoy', 'net_income_qoq', 'roe', 'roa'];
const _FIN_MARGIN = { operating_margin: 'operating_profit', net_margin: 'net_income',
  gross_margin: 'gross_profit', cogs_ratio: 'cogs', sga_ratio: 'sga' };

function finNormalizeQuarters(rows, { keepAnnualQ4 = false } = {}) {
  if (!rows || !rows.length) return rows || [];
  if (!rows.some(r => r.is_cumulative)) return rows;          // 대부분 종목은 해당 없음
  const qn  = r => String(r.quarter || '').replace(/\D/g, '');
  const key = r => `${r.stock_code ?? ''}|${r.bsns_year}|${r.fs_div ?? ''}`;
  const grp = {};
  for (const r of rows) (grp[key(r)] = grp[key(r)] || {})[qn(r)] = r;
  const out = [];
  for (const r of rows) {
    if (!r.is_cumulative) { out.push(r); continue; }
    const c = { ...r };
    if (qn(r) !== '4') {                                       // 1~3분기: 현금흐름만 누적
      for (const k of _FIN_CF) if (k in c) c[k] = null;
      out.push(c); continue;
    }
    const q13 = ['1', '2', '3'].map(x => grp[key(r)][x]);
    if (q13.every(Boolean)) {                                  // 1~3분기가 다 있으면 차감해 4분기 단독
      const sub = (k, ok) => (ok && c[k] != null && q13.every(x => x[k] != null))
        ? c[k] - q13.reduce((s, x) => s + x[k], 0) : null;
      for (const k of _FIN_FLOW) if (k in c) c[k] = sub(k, true);
      const cfOk = q13.every(x => !x.is_cumulative);           // 1~3분기 현금흐름이 누적이면 차감 불가
      for (const k of _FIN_CF) if (k in c) c[k] = sub(k, cfOk);
      for (const [m, src] of Object.entries(_FIN_MARGIN))
        if (m in c) c[m] = (c.revenue > 0 && c[src] != null) ? c[src] / c.revenue * 100 : null;
      for (const k of _FIN_UNKNOWN_AFTER_SPLIT) if (k in c) c[k] = null;
      c.is_cumulative = false;
      out.push(c); continue;
    }
    if (keepAnnualQ4) { c._annual = true; out.push(c); }       // 분기 단독 불명 — 최신값 표시용으로만
  }
  return out;
}

// 단일 종목 재무 로드 (CFS 우선·OFS 폴백 + 누적 행 정규화). cols에 fs_div·is_cumulative 자동 포함,
// limit*2 fetch 후 분기마다 하나만.
async function loadFinPreferred(code, cols, { limit = 24, asc = false } = {}) {
  let sel = /(^|,)\s*fs_div\s*(,|$)/.test(cols) ? cols : cols + ',fs_div';
  if (!/(^|,)\s*is_cumulative\s*(,|$)/.test(sel)) sel += ',is_cumulative';
  const { data } = await sb.from('financials').select(sel)
    .eq('stock_code', code)
    .order('bsns_year', { ascending: asc }).order('quarter', { ascending: asc })
    .limit(limit * 2);
  return { data: finPreferFs(finNormalizeQuarters(data)).slice(0, limit) };
}

// ══════════════════════════════════════════
//  전역 데이터 캐시 네임스페이스 — 구 window._* 수렴
//  industryMap(산업맵)·subIndustryMap(세부분야)·wlCodesLoaded(투자노트 코드셋)
//  ※ 페이지 상태는 각 페이지 파일의 const 네임스페이스(WL·FIN·CMP·SCR·IND·USKR·SURGE) 사용
// ══════════════════════════════════════════
const CACHE = {};

// INV(오늘의 시황 + 공유 시장캐시) 네임스페이스만은 여기서 선언한다 — investment.js는 로드 순서상
// 맨 마지막이지만, 그보다 먼저 로드되는 market-overview 등이 최상위에서 INV에 접근하기
// 때문. 여기서 빈 객체로 먼저 만들고
// investment.js가 기본값(selected·period)을 주입한다. (구 investment.js `const INV` → 이 선언으로 이동)
const INV = {};

// ══════════════════════════════════════════
//  산업 목록 — 단일 정의, 전체 파일 참조
// ══════════════════════════════════════════
const INDUSTRIES = ['바이오','뷰티','로봇','2차전지','신재생','소비재','테크','반도체','엔터','조선','우주'];
// CATS: 채팅방 UI 배지 색상 (IND_COLORS와 의도적으로 다름 — 차트 라인 색상과 분리)
const CATS = { '바이오':'#2AABEE','뷰티':'#f5365c','로봇':'#2dce89','2차전지':'#fb6340','신재생':'#5e72e4','소비재':'#f3a4b5','테크':'#a259ff','반도체':'#8898aa','엔터':'#ffd600','조선':'#11cdef','우주':'#4a6fa5' };

// 공시 카테고리(daily_disclosures.category, 백엔드 분류) — 순서 = 시황 전체 공시 목록의 순서.
// 12-24: 카테고리마다 다르던 색 23가지를 없앰(이름이 이미 뜻을 말함, 색은 등락에만) — 배지는 .tag-q 하나
const DISC_CATS = ['사업보고서', '반기보고서', '분기보고서', '기업설명회(IR)', '잠정실적', '주요사항',
  '증자/감자', '합병/분할', '사채/전환', '자사주', '배당', '최대주주변동',
  '대량보유', '거래계획(예고)', '거래계획(철회)', '지분공시', '임원/주식', '감사보고서',
  '공정공시', '주식매수선택권', '주요경영사항', '증권신고', '기타'];

// ══════════════════════════════════════════
//  산업 누적 복리수익률 헬퍼 — chart-industry / chart-uskr 공용
//  dayChgMap: { 'YYYY-MM-DD': [종목등락률, ...] }  (한 산업의 일별 등락률 묶음)
//  dates    : 적용할 날짜 배열(오름차순)
// ══════════════════════════════════════════
//  누적 '지수' 시계열(시작 100) — 라인차트용. 데이터 시작 전은 null, 데이터 있는 날만 반영.
function indCumIndexSeries(dayChgMap, dates) {
  let cum = 100, started = false;
  return dates.map(date => {
    const chgs = dayChgMap?.[date];
    if (chgs && chgs.length) { started = true; cum *= (1 + chgs.reduce((s, v) => s + v, 0) / chgs.length / 100); }
    return started ? parseFloat(cum.toFixed(2)) : null;
  });
}
//  최종 누적수익률(%) = 마지막 누적값 − 100. 데이터/변동 없으면 0.
function indCumReturn(dayChgMap, dates) {
  let cum = 100;
  for (const date of dates) {
    const chgs = dayChgMap?.[date];
    if (chgs && chgs.length) cum *= (1 + chgs.reduce((s, v) => s + v, 0) / chgs.length / 100);
  }
  return parseFloat((cum - 100).toFixed(2));
}

// ══════════════════════════════════════════
//  카드 SVG 아이콘 맵 — 전 페이지 공용 (이모지 대신 사용: OS별 렌더링 편차 제거)
//  (구 investment.js 정의를 이동 — 상세 모달·리포트 등에서도 참조)
// ══════════════════════════════════════════
const _ICO = (() => {
  const s = (d, w=14, mr=5) =>
    `<svg style="width:${w}px;height:${w}px;vertical-align:-2px;margin-right:${mr}px;flex-shrink:0" viewBox="0 0 16 16" fill="none">${d}</svg>`;
  return {
    bar:      s('<rect x="2" y="8" width="3" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="6.5" y="5" width="3" height="9" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="3" width="3" height="11" rx="1" stroke="currentColor" stroke-width="1.5"/>'),
    chart:    s('<path d="M2 12l3-4 3 2 3-5 3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    bulb:     s('<path d="M8 2a4 4 0 0 1 2.5 7.1V11a.5.5 0 0 1-.5.5h-4A.5.5 0 0 1 5.5 11V9.1A4 4 0 0 1 8 2z" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 13h3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
    flag:     s('<path d="M4 2v12M4 2l8 3-8 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    flow:     s('<path d="M2 4h12M4 8h8M6 12h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
    arrowUp:  s('<path d="M8 13V3M4 7l4-4 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 12, 4),
    arrowDn:  s('<path d="M8 3v10M4 9l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 12, 4),
    shuffle:  s('<path d="M2 5h3l8 6h1M14 5h-1l-2 1.5M2 11h3l2-1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 3l2 2-2 2M13 9l2 2-2 2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    globe:    s('<circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.4"/><path d="M8 2.5C6.5 4 5.5 5.8 5.5 8s1 4 2.5 5.5M8 2.5C9.5 4 10.5 5.8 10.5 8s-1 4-2.5 5.5M2.5 8h11" stroke="currentColor" stroke-width="1.3"/>'),
    building: s('<rect x="3" y="2" width="10" height="12" rx="1" stroke="currentColor" stroke-width="1.4"/><path d="M6 6h1M9 6h1M6 9h1M9 9h1M7 14v-3h2v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
    grid:     s('<rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.4"/><rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.4"/>'),
    doc:      s('<rect x="3" y="1.5" width="10" height="13" rx="1.5" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
    rocket:   s('<path d="M8 2c2.5 0 5 2.2 5 5.5C13 10.5 10.5 12.5 8 14 5.5 12.5 3 10.5 3 7.5 3 4.2 5.5 2 8 2z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="7.5" r="1.5" stroke="currentColor" stroke-width="1.3"/>'),
    refresh:  s('<path d="M13.5 8A5.5 5.5 0 112.5 5M2.5 2v3h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>', 12, 3),
    temp:     s('<path d="M10 9.2V3a2 2 0 0 0-4 0v6.2A4 4 0 1 0 10 9.2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    coin:     s('<ellipse cx="8" cy="5" rx="5.5" ry="2.2" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 5v6c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2V5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M2.5 8c0 1.2 2.5 2.2 5.5 2.2S13.5 9.2 13.5 8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
    history:  s('<circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.4"/><path d="M8 5v3.5l2.5 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    bank:     s('<path d="M2 6l6-3.5L14 6M3 7v5M6.5 7v5M9.5 7v5M13 7v5M2 13.5h12" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>'),
    target:   s('<circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2.5" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r=".5" fill="currentColor"/>'),
    search:   s('<circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'),
    pen:      s('<path d="M11.5 2.5l2 2L5 13l-2.5.5L3 11l8.5-8.5z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M10 4l2 2" stroke="currentColor" stroke-width="1.3"/>'),
    star:     s('<path d="M8 2l1.5 3.5L13 6l-2.5 2.5.5 3.5L8 10.5 5 12l.5-3.5L3 6l3.5-.5L8 2z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
    // 12-20 텔레그램 화면 이모지 → 선 아이콘
    lock:     s('<rect x="3.5" y="7" width="9" height="6.5" rx="1.5" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" stroke-width="1.4"/>', 12, 4),
    check:    s('<path d="M3 8.5l3 3 7-7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 13, 0),
    chev:     s('<path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>', 12, 0),
    gear:     s('<circle cx="8" cy="8" r="2.2" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
    plus:     s('<path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>', 12, 4),
    users:    s('<circle cx="6" cy="5.5" r="2.3" stroke="currentColor" stroke-width="1.4"/><path d="M1.8 13c.4-2.2 2.1-3.6 4.2-3.6s3.8 1.4 4.2 3.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M10.5 3.4a2.2 2.2 0 0 1 0 4.2M12 9.7c1.1.5 1.9 1.6 2.2 3.3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
    send:     s('<path d="M14.5 1.5 7 9M14.5 1.5l-4.5 13-2.5-5.5L2 6.5l12.5-5Z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    x:        s('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>', 12, 0),
    alert:    s('<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8v3.8M8 11.1v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    clock:    s('<circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.4"/><path d="M8 5v3.2l2 1.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
  };
})();

// ══════════════════════════════════════════
//  Chart.js 테마 헬퍼 — canvas는 CSS 변수를 해석하지 못하므로
//  'var(--text3)' 같은 값을 옵션에 직접 넘기면 축/그리드 색이 무시된다.
//  계산된 실제 색상값을 읽어 넘길 것. (chart-macro 등 모든 Chart 옵션 공용)
// ══════════════════════════════════════════
function chartTheme() {
  const s = getComputedStyle(document.documentElement);
  const v = (name, fallback) => (s.getPropertyValue(name) || '').trim() || fallback;
  return {
    tick:      v('--text2', '#b3b8cd'),   // 눈금·범례 글자
    grid:      v('--chart-grid', 'rgba(255,255,255,.06)'),   // 밝은 화면이면 남색 옅게 (12-18)
    tooltipBg: v('--bg2', '#181733'),
    title:     v('--text', '#f0f2f8'),    // 툴팁 제목
    body:      v('--text1', '#cfd4e4'),   // 툴팁 본문
    dim:       v('--text3', '#9aa0b7'),   // 흐린 눈금(수출·실적 국면)
    up:        v('--up', '#f5365c'),
    down:      v('--down', '#4a9eff'),
  };
}

// 차트(캔버스) 옵션용 '글자색 반투명' — var()가 안 먹는 자리에. 어두운 화면이면 흰빛, 밝은 화면이면 남색빛(12-18).
// HTML·SVG에선 color-mix(in srgb, var(--text) N%, transparent)를 쓴다(화면을 바꾸면 바로 따라 바뀜)
function textA(a, hex = getComputedStyle(document.documentElement).getPropertyValue('--text')) {
  let h = (hex || '').trim().replace('#', '');
  if (h.length === 3) h = h.replace(/./g, '$&$&');
  const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0xf0f2f8;
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

// 눈금선 가운데 기준선(at) 하나만 진하게 — y: { grid: { color: gridMark(0, 'rgba(…)') } }. 나머지 선은 같은 차트 가로축 눈금선 색을 그때그때 빌린다.
// 그릴 때의 t.grid를 함수 안에 붙잡으면 화면을 바꾸거나(_recolorCharts) 흰 배경으로 저장할 때(card-capture.js) 옛 색으로 남는다(12-24)
const gridMark = (at, mark) => c => c.tick?.value === at ? mark : c.chart.options.scales.x.grid.color;

// 차트 가로축 날짜 줄이기(12-18) — 'YYYY-MM-DD' 라벨을 'MM/DD'로, 약 7달보다 길면 'YY.MM'으로.
// 휴대폰에서 2026-06-22 같은 긴 날짜가 서로 붙던 것. 쓰기: ticks: { …, callback: dateTick(labels) } (툴팁은 원래 날짜 그대로)
function dateTick(labels) {
  const f = dateTickFmt(labels);
  return function (v) { return f(String(this.getLabelForValue(v) ?? '')); };
}
// 같은 규칙의 글자만 — SVG로 직접 그린 차트(리포트 시세·지분)의 날짜 눈금용
function dateTickFmt(labels) {
  const a = labels?.[0], b = labels?.[labels.length - 1];
  const long = !!(a && b) && (new Date(b) - new Date(a)) > 200 * 864e5;
  return s => !/^\d{4}-\d{2}-\d{2}/.test(s ?? '') ? (s ?? '') : long ? s.slice(2, 7).replace('-', '.') : s.slice(5, 10).replace('-', '/');
}

// 색에 투명도 입히기 — '#hex'든 'var(--x)'든 된다(12-17).
// `${c}22`처럼 hex 뒤에 두 자리를 붙이면 c가 var(--x)일 때 배경이 통째로 사라졌음
const tint = (c, pct) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

// 데이터 계열 색(#ffd600 같은 밝은 hex)을 '글자'로 쓸 때 — 밝은 화면에선 남색을 섞어(--ink 55%) 흰 카드 위에서도 읽히게,
// 어두운 화면에선 원래 색 그대로(--ink 0%). 화면을 바꾸면 다시 그리지 않아도 따라 바뀐다(12-18). 캔버스(차트)엔 쓰지 말 것 — var()가 안 먹음
const ink = c => `color-mix(in oklab, ${c}, var(--text) var(--ink))`;

// 유료 채팅방 입장 후원 링크 (Litt.ly)
// 유료방은 직접 입장 링크 대신 이 후원 페이지로 안내 → 후원(결제) 후 봇에서 방 선택·입장
const LITTLY_DONATE_URL = 'https://litt.ly/batiinvest';

// ══════════════════════════════════════════
//  공통 HTML 유틸
// ══════════════════════════════════════════
// HTML 이스케이프 — 템플릿 문자열에 DB/사용자 텍스트 삽입 시 (각 파일 인라인 정의 통합)
const escapeHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 업종 이름 + 줄바꿈 자리. '소프트웨어와서비스'처럼 붙여 쓴 이름은 낱말 단위 줄바꿈(keep-all)에서 꺾일 곳이 없어 좁은 칸에서 '…'로 잘리거나
// 글자 중간에서 끊긴다 → '와 · 과 · 및' 뒤에서만 꺾이게(12-22). 휴대폰에서만(wbr.sw, style.css — wbr는 nowrap도 무시하고 꺾여 PC 표가 두 줄이 됨)
const secNameHTML = s => escapeHtml(s).replace(/([가-힣]{2,}(?:와|과(?!학)|및))(?=[가-힣]{2})/g, '$1<wbr class="sw">');

// HTML 속성값 이스케이프 — title="..." value="..." 등 따옴표 속성 삽입용
const escAttr = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  .replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 인라인 onclick 안 JS 문자열 리터럴 삽입용 — JS escape 후 HTML attr escape
// 사용: onclick="openStockDetail('${code}','${escJsStr(name)}')"
const escJsStr = s => escAttr(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

// href/window.open용 URL 검증 — http(s)만 허용, 그 외(javascript: 등)는 빈 문자열
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

// 불러오는 중 = 내용 자리 뼈대(.skel, 12-17) — 도는 원 대신 줄 세 개가 흐르듯 깜빡임 · 문구 앞 로고 모래시계가 뒤집힘(12-20)
const loadingHTML = (msg = '') =>
  `<div class="skel" role="status"><span class="skel-msg"><span class="hg-load" aria-hidden="true"></span>${msg || '불러오는 중'}</span><i></i><i></i><i></i></div>`;

const emptyHTML = (msg = '데이터 없음', hint = '') =>
  `<div style="padding:2.5rem;text-align:center">
    <div class="empty-ic" aria-hidden="true">${_ICO.chart}</div>
    <div style="font-size:calc(13px*var(--m-body));color:var(--text2)">${msg}</div>
    ${hint ? `<div style="font-size:calc(11px*var(--m-label));color:var(--text3);margin-top:6px">${hint}</div>` : ''}
  </div>`;

const errorHTML = (msg = '') =>
  `<div style="padding:1.5rem;text-align:center">
    <div class="empty-ic" aria-hidden="true">${_ICO.x}</div>
    <div style="font-size:calc(13px*var(--m-body));color:var(--red)">${msg}</div>
  </div>`;

// ══════════════════════════════════════════
//  화면 글자 크기(배율) 설정 — 기기별 저장(localStorage), 로그인 전부터 적용
//  CSS가 px 기반이라 root font-size로는 하위 요소가 안 커짐 → 전체 UI를 zoom 배율로 확대/축소
//  (박스까지 함께 스케일돼 레이아웃이 깨지지 않음). 설정 UI는 pSettings(bots.js).
// ══════════════════════════════════════════
const FONT_SCALE_KEY = 'bati-font-scale';
const FONT_SCALE_PRESETS = [90, 100, 110, 125, 140];   // %
const FONT_SCALE_MIN = 80, FONT_SCALE_MAX = 150, FONT_SCALE_DEFAULT = 100;

const _clampScale = pct => {
  const v = Math.round(Number(pct));
  return Number.isFinite(v) ? Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, v)) : FONT_SCALE_DEFAULT;
};

// 저장된 배율(%) — 없거나 이상값이면 기본 100. 부팅 중(아래 261줄) 불리므로 저장소가 막힌 환경
// (사생활 모드·쿠키 차단)에서 localStorage 예외가 나도 config.js가 멈추지 않게 감싼다.
function getFontScale() {
  let saved = null;
  try { saved = localStorage.getItem(FONT_SCALE_KEY); } catch (e) { /* 저장소 차단 */ }
  return _clampScale(saved ?? FONT_SCALE_DEFAULT);
}

// 배율 즉시 적용 (저장은 하지 않음). 100%는 zoom 해제(''), 그 외는 소수 비율.
function applyFontScale(pct) {
  const v = _clampScale(pct);
  document.documentElement.style.zoom = v === 100 ? '' : String(v / 100);
  return v;
}

// 배율 저장 + 적용 — 반환: 실제 적용된 값(clamp 후)
function setFontScale(pct) {
  const v = _clampScale(pct);
  try { localStorage.setItem(FONT_SCALE_KEY, String(v)); } catch (e) { /* 저장소 차단 — 이번 화면에만 적용 */ }
  return applyFontScale(v);
}

// 로드 즉시 적용 — config.js는 bootAuth()보다 먼저 실행되므로 깜빡임 최소화
applyFontScale(getFontScale());

// Chart.js는 처음 그릴 때 칸 크기를 getBoundingClientRect(눈에 보이는 px)로 잰다. 위 zoom이 걸려 있으면 이미 커진 값이라 캔버스가
// 배율만큼 한 번 더 커져 아래 글·표를 덮었다(12-22). 크기를 안 넘겨받아 직접 잴 때만 배율을 뺀 칸 크기를 넘긴다 —
// 칸이 바뀔 때 오는 ResizeObserver 값(배율 전)과 같은 기준. zoom이 없으면 원래대로.
(() => {
  const P = window.Chart?.platforms?.DomPlatform?.prototype, org = P?.getMaximumSize;
  if (!org) return;
  P.getMaximumSize = function (canvas, w, h, ratio) {
    const box = canvas?.parentNode;
    if (w === undefined && h === undefined && box?.offsetWidth && Math.abs(box.getBoundingClientRect().width / box.offsetWidth - 1) > .02) {
      const s = getComputedStyle(box), n = k => parseFloat(s[k]) || 0;
      w = box.offsetWidth - n('paddingLeft') - n('paddingRight') - n('borderLeftWidth') - n('borderRightWidth');
      // 비율 유지 차트는 높이를 안 씀 — 0이면 Chart.js가 칸 높이로 폭을 줄이지 않는다
      h = ratio ? 0 : box.offsetHeight - n('paddingTop') - n('paddingBottom') - n('borderTopWidth') - n('borderBottomWidth');
    }
    return org.call(this, canvas, w, h, ratio);
  };
})();
// 가로축 날짜 사이 최소 간격(기본 3px이면 글자를 키웠을 때 '19.0920.08'처럼 붙어 보임) — 모자라면 날짜를 덜 찍는다
if (window.Chart?.defaults?.scales?.category) Chart.defaults.scales.category.ticks.autoSkipPadding = 8;
// 차트 글꼴도 화면과 같게(12-24) — Chart.js 기본값이 Helvetica·Arial이라 차트 숫자만 다른 글꼴이었음.
// 캔버스는 글꼴이 늦게 도착해도 저절로 다시 그리지 않으니, 다 받은 뒤 떠 있는 차트를 한 번 다시 그린다
if (window.Chart?.defaults) {
  Chart.defaults.font.family = "'Pretendard','Apple SD Gothic Neo',-apple-system,sans-serif";
  document.fonts?.addEventListener?.('loadingdone', () => Object.values(Chart.instances || {}).forEach(ch => { try { ch.update('none'); } catch (e) {} }));
}

// ══════════════════════════════════════════
//  역할별 글자 크기 배율 — 기기별 저장(localStorage), 로그인 전부터 적용
//  전 파일의 font-size:NNpx 를 calc(NNpx*var(--m-역할))로 감싸(빌드 시 일괄 변환) 배율을 반영.
//  역할=크기 계층: title(제목·수치 ≥15px) / body(본문 13~14px) / sub(보조·표 12px) / label(라벨 ≤11px)
//  값은 배율(1=100%). --m-* CSS 변수를 documentElement에 세팅해 전역 적용. 설정 UI는 pSettings(bots.js).
// ══════════════════════════════════════════
const FONT_ROLE_KEY = 'bati-font-roles';
const FONT_ROLE_KEYS = ['title', 'body', 'sub', 'label'];
const FONT_ROLE_LABELS = { title: '제목·수치', body: '본문', sub: '보조·표', label: '라벨' };
const FONT_ROLE_MIN = 0.8, FONT_ROLE_MAX = 1.6, FONT_ROLE_DEFAULT = 1;

const _clampRole = v => {
  const n = Math.round(Number(v) * 100) / 100;   // 0.05 단위 정밀도
  return Number.isFinite(n) ? Math.min(FONT_ROLE_MAX, Math.max(FONT_ROLE_MIN, n)) : FONT_ROLE_DEFAULT;
};

// 저장된 역할 배율 { title, body, sub, label } — 없거나 이상값이면 각 1
function getFontRoles() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(FONT_ROLE_KEY)) || {}; } catch { saved = {}; }
  const out = {};
  for (const k of FONT_ROLE_KEYS) out[k] = k in saved ? _clampRole(saved[k]) : FONT_ROLE_DEFAULT;
  return out;
}

// 역할 배율 즉시 적용 (저장 안 함) — 사용자 몫 --u-* 세팅(1이면 제거). 실제 배율 --m-*은
// style.css가 기기 기본 --d-*(넓은 화면/휴대폰)와 곱해서 만든다(12-20).
function applyFontRoles(roles) {
  const r = { ...getFontRoles(), ...(roles || {}) };
  for (const k of FONT_ROLE_KEYS) {
    const v = _clampRole(r[k]);
    if (v === 1) document.documentElement.style.removeProperty(`--u-${k}`);
    else document.documentElement.style.setProperty(`--u-${k}`, String(v));
  }
  // 글자가 커지면 탑바 지수 줄이 넘칠 수 있다 — 뒤쪽 항목 숨김 다시 계산 (chart-macro.js)
  if (typeof _fitTopbarStrip === 'function') _fitTopbarStrip();
  return r;
}

// 지금 실제로 쓰이는 역할 배율(사용자 설정 × 기기 기본) — --m-*는 calc라 getComputedStyle로 숫자를 못 읽는다
function fontRoleScale(k) {
  const d = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--d-${k}`)) || 1;
  return (getFontRoles()[k] || 1) * d;
}

// 단일 역할 배율 저장 + 적용 — 반환: 적용된 전체 역할맵
function setFontRole(role, v) {
  if (!FONT_ROLE_KEYS.includes(role)) return getFontRoles();
  const next = { ...getFontRoles(), [role]: _clampRole(v) };
  localStorage.setItem(FONT_ROLE_KEY, JSON.stringify(next));
  applyFontRoles(next);
  return next;
}

// 전체 역할 배율 초기화(모두 1) + 적용
function resetFontRoles() {
  localStorage.removeItem(FONT_ROLE_KEY);
  return applyFontRoles(Object.fromEntries(FONT_ROLE_KEYS.map(k => [k, 1])));
}

// 로드 즉시 적용
applyFontRoles(getFontRoles());

// ══════════════════════════════════════════
//  글자색(텍스트 밝기 4단계) 설정 — 기기별 저장(localStorage), 로그인 전부터 적용
//  --text/--text1/--text2/--text3(밝기 계층, 전 파일 1,200여 곳에서 var()로 사용)만 덮어씀.
//  등락(--red/--blue/--up/--down)·강조(--tg/--accent) 등 의미색은 건드리지 않음(의미 보존).
//  값을 documentElement inline으로 세팅해 :root 규칙을 오버라이드. 설정 UI는 pSettings(bots.js).
// ══════════════════════════════════════════
const TEXT_COLOR_KEY = 'bati-text-colors';
const TEXT_COLOR_KEYS = ['text', 'text1', 'text2', 'text3'];
const TEXT_COLOR_LABELS = { text: '기본', text1: '본문', text2: '보조', text3: '라벨' };
// :root 기본값과 정확히 일치해야 함(기본값이면 오버라이드 제거 → :root 상속)
const TEXT_COLOR_DEFAULTS = { text: '#f0f2f8', text1: '#cfd4e4', text2: '#b3b8cd', text3: '#9aa0b7' };

// #rrggbb 만 허용(소문자 정규화). 그 외는 null.
const _normHex = h => {
  const s = String(h || '').trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(s) ? s : null;
};

// 저장된 글자색 { text, text1, text2, text3 } — 없거나 이상값이면 각 기본값
function getTextColors() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(TEXT_COLOR_KEY)) || {}; } catch { saved = {}; }
  const out = {};
  for (const k of TEXT_COLOR_KEYS) out[k] = _normHex(saved[k]) || TEXT_COLOR_DEFAULTS[k];
  return out;
}

// 즉시 적용(저장 안 함) — 기본값이면 inline 제거(:root 상속), 아니면 documentElement에 세팅.
// 밝은 화면(12-18)에선 걷어 낸다 — 어두운 바탕에 맞춘 밝은 글자색이 흰 카드 위에 남으면 안 보임
function applyTextColors(colors) {
  const c = { ...getTextColors(), ...(colors || {}) };
  const light = document.documentElement.dataset.theme === 'light';
  for (const k of TEXT_COLOR_KEYS) {
    const v = _normHex(c[k]);
    if (light || !v || v === TEXT_COLOR_DEFAULTS[k]) document.documentElement.style.removeProperty(`--${k}`);
    else document.documentElement.style.setProperty(`--${k}`, v);
  }
  return c;
}

// 단일 단계 색 저장 + 적용 — 반환: 적용된 전체 색맵
function setTextColor(key, hex) {
  if (!TEXT_COLOR_KEYS.includes(key)) return getTextColors();
  const next = { ...getTextColors(), [key]: _normHex(hex) || TEXT_COLOR_DEFAULTS[key] };
  localStorage.setItem(TEXT_COLOR_KEY, JSON.stringify(next));
  applyTextColors(next);
  return next;
}

// 전체 초기화(기본값) + 적용
function resetTextColors() {
  localStorage.removeItem(TEXT_COLOR_KEY);
  return applyTextColors({ ...TEXT_COLOR_DEFAULTS });
}

// 로드 즉시 적용
applyTextColors(getTextColors());

// ══════════════════════════════════════════
//  화면 밝기 — 어두운(기본)·밝은 (12-18 사용자 결정: 사이드바 아래 단추로 직접 고름 · 처음은 어둡게 · 기기마다 기억)
//  <html data-theme="light">이면 style.css의 밝은 화면 색이 내용 칸에 걸린다(사이드바·탑바·하단 탭은 남색 그대로).
//  번쩍임을 막으려고 index.html <head>의 한 줄 스크립트가 같은 키로 CSS보다 먼저 속성을 단다.
//  여기서는 단추 글자·사용자 글자색·떠 있는 차트 색을 맞춘다
// ══════════════════════════════════════════
const THEME_KEY = 'bati-theme';

function getTheme() {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; }
}

function applyTheme(theme) {
  const light = theme === 'light';
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  applyTextColors(getTextColors());
  document.querySelectorAll('[data-theme-toggle]').forEach(b => {
    b.setAttribute('aria-pressed', String(light));
    const l = b.querySelector('[data-theme-label]');
    if (l) l.textContent = light ? '어두운 화면' : '밝은 화면';
  });
  return light ? 'light' : 'dark';
}

function toggleTheme() {
  const before = chartTheme();
  const next = getTheme() === 'light' ? 'dark' : 'light';
  try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* 저장소 차단 — 이번 화면에만 */ }
  applyTheme(next);
  _recolorCharts(before, chartTheme());
}

// 떠 있는 차트의 눈금·눈금선·범례·툴팁 색만 새 화면 색으로 — 페이지를 다시 그리지 않아 스크롤·선택이 그대로.
// 예전 화면의 글자·눈금선 색(chartTheme)이나 textA로 만든 색만 바꾼다(계열 색에 맞춰 일부러 칠한 눈금 등은 그대로). 선 색(계열 hex)은 두 화면 공용.
// ⚠️ ch.options가 아니라 원본 설정 ch.config.options를 읽을 것 — ch.options는 읽는 순간 함수로 쓴 색(gridMark 등)을 눈금 없이 실행해
//    오류로 멈추고 뒤 차트가 옛 색으로 남았고(12-24), 그 값을 되쓰면 함수가 고정 색으로 덮여 기준선 강조가 사라진다
function _recolorCharts(t0, t1) {
  if (typeof Chart === 'undefined') return;
  const to = new Map(['dim', 'body', 'title', 'tick', 'grid'].map(k => [t0[k], t1[k]]));   // 글자색을 같게 고른 기기면 눈금(tick) 우선
  const [a0, a1] = [t0, t1].map(t => textA('', t.title).slice(0, -1));                      // textA 색의 앞부분 'rgba(r,g,b,'
  const sw = (obj, ...keys) => keys.forEach(k => {
    const v = obj?.[k];
    if (typeof v !== 'string') return;
    if (to.has(v)) obj[k] = to.get(v);
    else if (v.startsWith(a0)) obj[k] = a1 + v.slice(a0.length);
  });
  Object.values(Chart.instances || {}).forEach(ch => {
    const o = ch.config.options || {}, tt = o.plugins?.tooltip;
    Object.values(o.scales || {}).forEach(s => [s.ticks, s.grid, s.title, s.pointLabels, s.angleLines].forEach(x => sw(x, 'color')));   // 끝의 둘은 방사형(기업 비교)
    [o.plugins?.legend?.labels, o.plugins?.title].forEach(x => sw(x, 'color'));
    if (tt?.backgroundColor === t0.tooltipBg) tt.backgroundColor = t1.tooltipBg;
    sw(tt, 'titleColor', 'bodyColor', 'borderColor');
    // 글자색을 빌려 쓴 선(업종 수급의 시가총액 선·0선, 비교용 회색 선)은 같이 — 밝은 화면으로 바꾸면 흰 바탕에 흰 선으로 남았음(12-23)
    (ch.data?.datasets || []).forEach(d => {
      sw(d, 'borderColor', 'backgroundColor');
      if (d.sign) Object.assign(d.sign, { up: t1.up, down: t1.down });   // 0 위·아래로 색이 갈리는 선(slOscChart)
    });
    try { ch.update('none'); } catch (e) { /* 지워지는 중인 차트 */ }
  });
}

applyTheme(getTheme());

// ══════════════════════════════════════════
//  긴 표 접기 — 휴대폰(900px 이하)은 표 안쪽 스크롤 대신 앞 15줄 + '전부 보기'(12-24, 표마다 손가락이 붙잡히던 것).
//  넓은 화면은 표 안쪽 스크롤 그대로. 줄 숨김·머리글 고정은 style.css .tbl-fold(15줄 = nth-child(n+16)과 같게).
//  쓰기: tblFold(표마다 다른 키, 줄 수, `<div class="ae-scroll"><table>…</table></div>`) → 화면에 넣은 뒤 tblFoldFit()
// ══════════════════════════════════════════
const TBL_FOLD_N = 15;
const TBL_OPEN = new Set();   // 펼친 표 — 다시 그리거나 뒤로 가기로 돌아와도 그대로

function tblFold(key, n, scrollHTML) {
  const more = n - TBL_FOLD_N;
  if (more <= 3) return `<div class="tbl-fold all">${scrollHTML}</div>`;   // 몇 줄 안 남으면 그냥 다 보임
  const all = TBL_OPEN.has(key);
  return `<div class="tbl-fold${all ? ' all' : ''}" data-fold="${escAttr(key)}">${scrollHTML}
    <div class="tbl-fold-b"><button class="chip chip-sm" aria-expanded="${all}" onclick="toggleTblFold(this)" data-more="${more}">${_tblFoldLabel(all, more)}</button></div></div>`;
}
const _tblFoldLabel = (all, more) => all ? '접기' : `전부 보기 (+${more})`;

function toggleTblFold(btn) {
  const box = btn.closest('.tbl-fold'), all = !box.classList.contains('all');
  const y = window.scrollY, y0 = btn.getBoundingClientRect().top;
  box.classList.toggle('all', all);
  TBL_OPEN[all ? 'add' : 'delete'](box.dataset.fold);
  btn.textContent = _tblFoldLabel(all, btn.dataset.more);
  btn.setAttribute('aria-expanded', all);
  // 펼치면 보던 줄이, 접으면 단추가 제자리
  if (all) window.scrollTo({ top: y, behavior: 'instant' });
  else window.scrollBy({ top: btn.getBoundingClientRect().top - y0, behavior: 'instant' });
}

// 칸이 다 들어가는 표만 머리글을 화면에 붙인다 — 넘치는 표(좁은 폰·큰 글씨)는 옆으로 밀 수 있어야 해서 못 붙임
function tblFoldFit() {
  document.querySelectorAll('.tbl-fold').forEach(box => {
    box.classList.remove('fits');
    const s = box.firstElementChild;
    box.classList.toggle('fits', s.scrollWidth <= s.clientWidth + 1);
  });
}
window.addEventListener('resize', tblFoldFit);

// 금액 칸 — 넓은 화면 '831조 9,412억' / 휴대폰 목록 '831.9조'
const _phCap = v => v == null ? '—' : `<span class="fin-l">${fmtCap(v)}</span><span class="fin-s">${fmtCapS(v)}</span>`;

// 휴대폰은 넓은 표를 종목마다 두세 줄로 쌓으면서(.tg-stack.ph-rows, style.css) 머리글이 없어진다 → 정렬은 표 위 이 한 줄에서.
// 넓은 화면은 CSS가 숨김. opts = [[키, 이름]…], fn = 머리글이 쓰는 정렬 함수 이름(같은 키를 다시 부르면 방향이 바뀌는 규칙 그대로)
function phSort(opts, key, asc, fn) {
  const dir = key === 'name' ? (asc ? '가나다순' : '가나다 거꾸로') : asc ? '작은 순' : '큰 순';
  return `<div class="ph-sort"><select aria-label="정렬 기준" onchange="${fn}(this.value)">${opts.map(([k, l]) =>
      `<option value="${escAttr(k)}"${k === (key || '') ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>
    ${key ? `<button type="button" class="btn btn-sm" title="누르면 순서가 바뀝니다" onclick="${fn}('${escAttr(key)}')">${dir}</button>` : ''}</div>`;
}

// ══════════════════════════════════════════
//  쓰기 결과 확인 — supabase-js는 RLS·제약 위반이어도 throw하지 않고 { error }만 돌려준다.
//  결과를 안 보면 실패해도 '저장 완료'가 뜬다(10-28 점검 20여 곳). try 안에서:
//    await sbMust(sb.from('app_config').upsert({...}, { onConflict: 'key' }));
// ══════════════════════════════════════════
async function sbMust(query) {
  const res = await query;
  if (res?.error) throw res.error;
  return res;
}

// ══════════════════════════════════════════
//  공통 페이징 유틸 (PostgREST 한 번 최대 1,000행)
//  사용법:
//    const data = await fetchAllPages(
//      sb.from('companies').select('id,name').eq('active', true).order('id')
//    );
//  첫 페이지가 꽉 차면 다음 PAGE_WINDOW 페이지를 동시에 받는다(10-28: 전엔 한 장씩 기다려 2,560행 = 3왕복,
//  시황 전 종목 시세가 450ms). 짧은 페이지가 나오면 그 뒤는 버린다(빈 요청 최대 몇 개 더 감).
//  ⚠️ 페이지 경계가 안 어긋나려면 결정적 .order(...) 필수(순차일 때도 같은 조건).
//  쿼리 객체를 넘겨도 된다: range()를 바꿔 건 직후 then()을 부르면 그때 주소로 요청이 나가
//  페이지마다 따로 잡힌다(10-28 실측 — 순차 결과와 동일).
// ══════════════════════════════════════════
const PAGE_WINDOW = 4;
async function fetchAllPages(queryOrFn, pageSize = 1000) {
  // 콜백 방식: (s, e) => query.range(s, e)  /  query 객체 방식: sb.from('table').select(...).eq(...)
  const run = p => {
    const s = p * pageSize, e = s + pageSize - 1;
    return typeof queryOrFn === 'function' ? queryOrFn(s, e) : queryOrFn.range(s, e).then(r => r);
  };
  const first = await run(0);
  if (first.error) throw first.error;
  const all = [...(first.data || [])];
  if (all.length < pageSize) return all;
  for (let p = 1; ; p += PAGE_WINDOW) {
    const batch = [];
    for (let i = 0; i < PAGE_WINDOW; i++) batch.push(run(p + i));   // 동시에 띄움
    for (const r of await Promise.all(batch)) {
      if (r.error) throw r.error;
      const d = r.data || [];
      all.push(...d);
      if (d.length < pageSize) return all;   // 마지막 페이지 — 뒤 페이지(빈 결과)는 버림
    }
  }
}

// ══════════════════════════════════════════
//  fetchAllPages의 병렬판 — 페이지를 순차가 아니라 동시에 받는다.
//  먼저 countQuery(head)로 총 행수를 구해 페이지 수를 정한 뒤 Promise.all로 일괄 요청.
//  수만 행/수십 페이지(예: 3달 산업비교)에서 순차 대기를 없애 로딩을 크게 줄인다.
//  ⚠️ 병렬 range는 정렬이 고정돼야 페이지 경계가 어긋나지 않음(누락/중복 방지)
//     → makeQuery가 반드시 결정적 .order(...)를 포함해야 한다.
//    makeQuery(s, e): range(s,e)까지 적용된 완성 쿼리를 매번 새로 만들어 반환
//    countQuery     : 동일 필터에 { count:'exact', head:true }를 건 쿼리(개수만)
// ══════════════════════════════════════════
async function fetchPagesParallel(makeQuery, countQuery, pageSize = 1000) {
  // 개수 조회와 첫 페이지를 동시에 띄운다 — count를 기다렸다 시작하면 그 왕복이
  // 그대로 지연으로 쌓인다(실측 190ms). 첫 페이지는 개수와 무관하게 늘 필요하다.
  const [cntRes, first] = await Promise.all([countQuery, makeQuery(0, pageSize - 1)]);
  if (cntRes.error) throw cntRes.error;
  if (first.error)  throw first.error;
  const all = [...(first.data || [])];
  const pages = Math.ceil((cntRes.count || 0) / pageSize);
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) =>
        makeQuery((i + 1) * pageSize, (i + 2) * pageSize - 1))
    );
    for (const r of rest) { if (r.error) throw r.error; if (r.data) all.push(...r.data); }
  }
  return all;
}

// ══════════════════════════════════════════
//  특정 종목(refCode) 기준 최근 거래일 N개 — 차트 날짜축 확정 공용
//  (chart-industry / chart-uskr). 달력이 아닌 실제 거래일 기준. 데이터 없으면 [].
// ══════════════════════════════════════════
async function fetchTradingDays(refCode, period) {
  const { data } = await sb.from('market_data')
    .select('base_date')
    .eq('stock_code', refCode)
    .order('base_date', { ascending: false })
    .limit(period + 10);
  if (!data?.length) return [];
  return [...new Set(data.map(r => r.base_date))].sort().slice(-period);
}

// ══════════════════════════════════════════
//  종목 검색 공통 fetcher — 회사명/코드 ilike 드롭다운용
//  comparison·report·company의 .or(name.ilike,code.ilike) 중복을 통합.
//  각 페이지는 scope/limit/orderBy/cols만 지정하고 렌더링은 자체 유지한다.
//    scope:   'all'(전체 상장사) | 'monitored'(is_monitored) | 'active'
//    orderBy: 컬럼명 | 'is_monitored'(내림차순) | null(정렬 생략)
//  반환: Supabase 응답 형태 { data, error } — 기존 호출부 그대로 호환.
//  주의: code는 접미사(.KS/.KQ) 제거 없이 원본 반환 — 접미사 처리는 호출부 책임.
// ══════════════════════════════════════════
async function searchCompanies(q, opts = {}) {
  const { scope = 'all', limit = 12, orderBy = 'name', cols = 'code,name,industry' } = opts;
  q = (q || '').trim();
  if (!q) return { data: [], error: null };
  let query = sb.from('companies')
    .select(cols)
    .or(`name.ilike.%${q}%,code.ilike.%${q}%`);
  if (scope === 'monitored')   query = query.eq('is_monitored', true);
  else if (scope === 'active') query = query.eq('active', true);
  if (orderBy === 'is_monitored') query = query.order('is_monitored', { ascending: false });
  else if (orderBy)               query = query.order(orderBy);
  return await query.limit(limit);
}

// ── App state ──
const A = {
  user: null,     // Supabase auth user
  profile: null,  // app_users row  { role, name, email }
  rooms: [],
  config: {},     // app_config rows: { key: value }
  page: 'overview',
  cat: 'all', status: 'all', q: '', sortBy: 'members', sortDir: 'desc',
  room: null,
};

const isAdmin  = () => A.profile?.role === 'admin';
const isEditor = () => ['admin','editor'].includes(A.profile?.role);
const isViewer = () => !isEditor();  // viewer 또는 미설정
const canEdit  = () => isEditor();
const canDel   = () => isAdmin();
// viewer가 접근 가능한 페이지 — 내 설정(글자 크기·색·밝기)은 기기별 개인 설정이라 누구나(12-21)
const VIEWER_PAGES = ['investment', 'settings'];
const canAccess = (page) => isEditor() || VIEWER_PAGES.includes(page);

// ══════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════

// ── 재무 조회 상태 ──
const F = { mode: 'market', scope: 'monitored', industry: '전체', q: '', sortBy: 'market_cap', sortDir: 'desc' };

// ══════════════════════════════════════════
//  보유/관심 종목 교차표시 (시황 ↔ 투자노트)
//  시황 대시보드 목록에서 종목이 투자노트에 있으면 배지로 표시
// ══════════════════════════════════════════
let _wlHeldCodes  = new Set();   // group_name = '보유중'
let _wlWatchCodes = new Set();   // 관심·후보 등 나머지

// 코드 정규화: .KS/.KQ 접미사 제거 후 비교
function _normCode(code) { return String(code || '').replace(/\.(KS|KQ)$/i, ''); }

// 투자노트 종목코드 로드 → 보유/관심 Set 구성 (force=true면 캐시 무시 재조회)
async function loadWatchlistCodes(force = false) {
  if (CACHE.wlCodesLoaded && !force) return;
  try {
    const { data } = await sb.from('watchlist').select('stock_code,group_name');
    const held = new Set(), watch = new Set();
    (data || []).forEach(r => {
      const c = _normCode(r.stock_code);
      if (r.group_name === '보유중') held.add(c); else watch.add(c);
    });
    _wlHeldCodes = held; _wlWatchCodes = watch;
    CACHE.wlCodesLoaded = true;
  } catch (e) { /* 비로그인·권한 등 — 배지 미표시로 graceful degrade */ }
}

// 종목 코드에 대한 보유/관심 배지 HTML (해당 없으면 빈 문자열)
function wlBadge(code) {
  const c = _normCode(code);
  if (_wlHeldCodes.has(c))
    return `<span title="보유 중" style="font-size:calc(11px*var(--m-label));font-weight:700;padding:1px 5px;border-radius:100px;background:rgba(237,187,0,.18);color:var(--tg);white-space:nowrap;flex-shrink:0">보유</span>`;
  if (_wlWatchCodes.has(c))
    return `<span title="투자노트 관심" style="font-size:calc(11px*var(--m-label));font-weight:700;padding:1px 5px;border-radius:100px;background:rgba(74,158,255,.16);color:#4a9eff;white-space:nowrap;flex-shrink:0">관심</span>`;
  return '';
}

// ══════════════════════════════════════════
//  공통 포맷 헬퍼 — 전 파일에서 참조
// ══════════════════════════════════════════

// 원 단위 → 조/억 표시 (예: 1500000000000 → "1조 5,000억")
function fmtCap(won) {
  if (won == null) return '—';
  const abs  = Math.abs(won);
  const sign = won < 0 ? '-' : '';
  const EOK  = 1e8;
  const JO   = 1e12;

  if (abs >= JO) {
    const jo     = Math.floor(abs / JO);
    const eokRem = Math.floor((abs % JO) / EOK);
    return sign + jo.toLocaleString() + '조' + (eokRem > 0 ? ' ' + eokRem.toLocaleString() + '억' : '');
  }
  if (abs >= EOK) {
    return sign + Math.round(abs / EOK).toLocaleString() + '억';
  }
  // 1억 미만: 소수점 첫째 자리 (최소 0.1억)
  const eokVal = Math.round(abs / EOK * 10) / 10;
  if (eokVal === 0) return '—';
  return sign + eokVal.toFixed(1) + '억';
}

// 짧은 금액 — 단위 하나만(목록·지표 칸): '1,057조' · '831.9조' · '3,241억'. 자세한 값이 필요하면 fmtCap
const fmtJo = (won, d = 1) => (won / 1e12).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '조';
function fmtCapS(won) {
  if (won == null) return '—';
  const abs = Math.abs(won);
  return abs >= 1e15 ? fmtJo(won, 0) : abs >= 1e12 ? fmtJo(won) : fmtCap(won);
}

// 큰 숫자 뒤 단위(원·조·억·배·%)를 작고 흐리게 — numU('180,800원'). 이스케이프가 끝난 글에만 쓸 것
const numU = s => String(s).replace(/(조|억|만|원|배|%)/g, '<small class="u">$1</small>');

// 억 단위 입력값 표시 (예: 15000 → "1조 5,000억") — fmtCap의 억 단위 버전
function fmtEok(eok) {
  if (eok == null || isNaN(eok)) return '—';
  const rounded = Math.round(eok); // 먼저 반올림 후 분기
  if (rounded >= 10000) {
    const jo  = Math.floor(rounded / 10000);
    const rem = rounded % 10000;
    if (rem > 0 && rem < 100) return `${jo.toLocaleString()}조`; // 100억 미만 잔여 생략
    return `${jo.toLocaleString()}조` + (rem > 0 ? ` ${rem.toLocaleString()}억` : '');
  }
  return `${rounded.toLocaleString()}억`;
}

// 등락률 색상 — 한국 주식 관행 (상승=빨강, 하락=파랑)
const chgColor = v => v > 0 ? 'var(--red)' : v < 0 ? 'var(--blue)' : 'var(--text3)';
// 글자로 된 증감('+138.2%'·'−5.8%'·'-1,234')의 색 — 숫자로 못 읽으면 회색
const chgColorText = s => chgColor(parseFloat(String(s ?? '').replace(/[−–]/g, '-').replace(/[^\d.+-]/g, '')) || 0);

// 등락률 문자열 (예: +2.34% / -1.50% / —) — Number 강제 + NaN 가드 (fmtPct와 동일 방어)
const chgStr = v => { const n = Number(v); return (v != null && !isNaN(n)) ? `${n > 0 ? '+' : ''}${n.toFixed(2)}%` : '—'; };

// 등락률 1자리 % (예: +2.3% / -1.5% / —) — 0 이상이면 '+' (chgStr은 0에 '+' 없음 — 의도적 차이)
// null·NaN·비숫자는 '—' (Number 강제변환 + NaN 가드로 "+NaN%" 방지).
const fmtPct = v => { const n = Number(v); return (v != null && !isNaN(n)) ? `${n >= 0 ? '+' : ''}${n.toFixed(1)}%` : '—'; };

// 가격(원) 표시 (예: 71,200원 / —) — null/undefined만 '—' (0은 "0원"; 주가엔 미발생)
const fmtPrice = v => v != null ? v.toLocaleString() + '원' : '—';

// 거래대금(원) → '1.2조' / '3.4천억' / '567억' (없으면 '')
// investment/market-overview 인라인 삼항 3곳 통합 — 표기 규칙 단일화
function fmtTV(won) {
  if (won == null || !won) return '';
  if (won >= 1e12) return fmtJo(won);
  if (won >= 1e11) return (won / 1e11).toFixed(1) + '천억';
  return Math.round(won / 1e8).toLocaleString() + '억';
}

// 접기/펼치기 토글 공용 — display 토글 + 라벨 교체 + 열릴 때 콜백
// toggle* 6곳(ZoneC/LsBacktest/TrendChart/InsightHistory/CatDetail/FlowMore) 통합
// labels: [열림 라벨, 닫힘 라벨] (라벨 요소·배열 없으면 생략 가능)
// 반환: 토글 후 열림 여부 (body 요소 없으면 null — 호출부 후처리 가드용)
function toggleSection(bodyId, labelId, labels, onOpen) {
  const body = document.getElementById(bodyId);
  if (!body) return null;
  const open = body.style.display === 'none';
  body.style.display = open ? 'block' : 'none';
  const lbl = labelId ? document.getElementById(labelId) : null;
  if (lbl && labels) lbl.textContent = open ? labels[0] : labels[1];
  if (open && typeof onOpen === 'function') onOpen();
  return open;
}

// 켜진 단추를 지금 고른 값에 맞춤 — 뼈대는 늘 첫 단추를 켠 채 그려지는데 고른 값은 남아 있어, 나갔다 돌아오면
// '코스피'가 켜진 채 코스닥이 보였음(12-23). 화면을 불러올 때 부름: chipOn('fg-market', FG.market) → [data-fg-market]
function chipOn(attr, val) {
  document.querySelectorAll(`[data-${attr}]`).forEach(b => b.classList.toggle('active', b.getAttribute('data-' + attr) === String(val)));
}

// 기준일 배지 통일 — 'YYYY-MM-DD 기준' 단일 포맷 (날짜 없으면 빈 값)
// 카드마다 제각각이던 기준일 표기(ls-date/flow-date-label/hgpr-date 등) 수렴
function setAsOf(elId, date) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = date ? `${date} 기준` : '';
  markAsOf(el, date);
}

// 페이지 기준일과 같은 카드 날짜는 숨긴다 — 페이지가 기준일(data-asof-ref, 시황 = 최신 거래일)을 밝혀 두면,
// data-asof가 그와 같은 요소에 .asof-same(숨김)을 붙인다. 다른 날짜(신용잔고처럼 하루 늦은 것)만 남아 눈에 띈다.
// 같은 날짜가 시황 카드마다 12번 찍혀 정작 늦은 카드가 묻히던 것(11-10). 기준일이 없는 페이지에선 늘 보인다.
// setAsOf를 안 쓰는 날짜(판정일 등)는 markAsOf(el, date)로, 템플릿에 data-asof를 직접 쓴 것은 그린 뒤 syncAsOf()로.
function markAsOf(el, date) {
  if (!el) return;
  if (date) el.dataset.asof = date; else delete el.dataset.asof;
  syncAsOf(el);
}
function setAsOfRef(el, date) {
  if (!el) return;
  if (date) el.dataset.asofRef = date; else delete el.dataset.asofRef;
  syncAsOf();
}
function syncAsOf(only) {
  const ref = document.querySelector('#content [data-asof-ref]')?.dataset.asofRef || '';
  (only ? [only] : document.querySelectorAll('#content [data-asof]')).forEach(el =>
    el.classList.toggle('asof-same', !!ref && el.dataset.asof === ref));
}

// 순매수 금액 포맷 (단위: 백만원 → 조/억 표시)
// 예: 1_500_000 → "+1.5조" / 123_400 → "+1,234억" / -50_000 → "-500억"
function fmtNet(val) {
  if (val == null) return '—';
  const abs  = Math.abs(val);
  const sign = val >= 0 ? '+' : '-';
  if (abs >= 1_000_000) return sign + fmtJo(abs * 1e6);
  if (abs >= 100)       return sign + Math.round(abs / 100).toLocaleString() + '억';
  if (abs >= 1)         return sign + (abs / 100).toFixed(1) + '억';
  return sign + abs + '백만';
}

// 원(KRW) 단위 금액 → 한국식 조/억/만원 표시 (개인 포트폴리오 전용)
// fmtNet/fmtEok은 억·조 스케일이라 수백만~수천만원을 "0억"으로 뭉갬 → 만원 단위까지 표시.
// signed=true면 양수에 '+' 부호 (손익 표기용).
// 예: 100_000_000 → "1.0억" / 50_000_000 → "5,000만" / -3_200_000 → "-320만"
function fmtWon(won, signed = false) {
  if (won == null || isNaN(won)) return '—';
  const abs  = Math.abs(won);
  const sign = won < 0 ? '-' : (signed && won > 0 ? '+' : '');
  if (abs >= 1e12) return sign + fmtJo(abs, 2);
  if (abs >= 1e8)  { const e = abs / 1e8; return sign + (e >= 100 ? Math.round(e).toLocaleString() : e.toFixed(1)) + '억'; }
  if (abs >= 1e4)  return sign + Math.round(abs / 1e4).toLocaleString() + '만';
  return sign + Math.round(abs).toLocaleString() + '원';
}

// ── 날짜 포맷 헬퍼 — 전 파일에서 참조 ──────────────────────────────────────

/** KST 기준 오늘 날짜 → 'YYYY-MM-DD' (앱 전체 단일 기준 — UTC/로컬 혼용 금지) */
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 'MM-DD HH:MM' 한국 시각 — 텔레그램 화면 시각 표기를 하나로(12-20: '오늘 17:59'·'12. 20. 오후 07:37'·'2026. 12. 20. 오후 5:59:38'이 섞여 있었음)
function fmtMdHm(v) {
  const d = v instanceof Date ? v : new Date(v);
  if (!v || isNaN(d)) return '—';
  const k = new Date(d.getTime() + 9 * 3600e3).toISOString();
  return `${k.slice(5, 10)} ${k.slice(11, 16)}`;
}

// '2026-12-23' → '12월 23일' — 기준일을 글로 적을 때
const fmtMdKo = d => /^\d{4}-\d{2}-\d{2}/.test(d || '') ? `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일` : '—';

/** @deprecated kstToday 별칭 — 기존 호출부 호환용 (과거 UTC 기준이던 것을 KST로 통일) */
const todayStr = kstToday;

/**
 * CSV 다운로드 공용 — 셀 인용·수식 인젝션 무력화·BOM(한글 엑셀)·Blob 저장
 * exportScreener/exportFinancials 등 표 내보내기 공통. 값은 서식 없는 원본을 넘길 것
 * (엑셀에서 재계산 가능하도록 — '1.2조' 같은 표시용 문자열 금지).
 * @param {string[]}        headers  헤더 행
 * @param {Array<Array>}    rows     값 배열의 배열 (headers와 길이 일치)
 * @param {string}          filename 확장자 제외 파일명
 */
function downloadCsv(headers, rows, filename) {
  const cell = v => {
    let s = String(v ?? '');
    // 문자열 값이 수식 문자(=,+,@)로 시작하면 인젝션 무력화 (숫자 음수는 그대로)
    if (typeof v === 'string' && /^[=+@]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = [headers.join(','), ...rows.map(r => r.map(cell).join(','))].join('\n');
  // data: URI는 대용량(수천 행 × 수십 컬럼)에서 인코딩 팽창으로 막히므로 Blob 사용
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = filename + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * KST 오늘 기준 N일 후 날짜 → 'YYYY-MM-DD'
 * 예: offsetDate(7) → 7일 후
 */
const offsetDate = (days) => new Date(Date.now() + 9 * 3600e3 + days * 86400000).toISOString().slice(0, 10);

// ══════════════════════════════════════════
//  전역 캐시 — companies 산업 매핑
//  {stock_code(suffix 제거): industry} 형태
//  사용법: const map = await getIndustryMap();
// ══════════════════════════════════════════
let _globalIndustryMap = null;
let _globalSubMap      = null;  // ✅ subMap도 모듈 스코프에 캐싱 (캐시 HIT 시 복원용)

async function getIndustryMap() {
  if (_globalIndustryMap) {
    CACHE.subIndustryMap = _globalSubMap;
    return _globalIndustryMap;
  }

  const map    = {};
  const subMap = {};

  // ① app_config 캐시 우선 (auth 시 A.config에 로드됨 — DB 추가 조회 없음)
  const cachedInd = A.config?.industry_map;
  const cachedSub = A.config?.sub_industry_map;
  if (cachedInd) {
    try {
      Object.assign(map,    JSON.parse(cachedInd));
      Object.assign(subMap, cachedSub ? JSON.parse(cachedSub) : {});
      _globalIndustryMap       = map;
      _globalSubMap            = subMap;
      CACHE.industryMap = map;
      CACHE.subIndustryMap   = subMap;
      return map;
    } catch(e) {
      console.warn('[getIndustryMap] app_config 캐시 파싱 실패 — DB 직접 조회', e);
    }
  }

  // ② 폴백: companies 테이블 직접 조회 (캐시 미존재 시)
  try {
    let from = 0;
    while (true) {
      const { data } = await sb.from('companies')
        .select('code,industry,sub_industry')
        .eq('is_monitored', true)
        .range(from, from + 999);
      if (!data?.length) break;
      data.forEach(c => {
        const code = c.code.replace(/\.(KS|KQ)$/, '');
        if (c.industry)     map[code]    = c.industry;
        if (c.sub_industry) subMap[code] = c.sub_industry;
      });
      if (data.length < 1000) break;
      from += 1000;
    }
  } catch(e) { console.warn('getIndustryMap 직접조회 실패:', e); }

  _globalIndustryMap       = map;
  _globalSubMap            = subMap;
  CACHE.industryMap = map;
  CACHE.subIndustryMap   = subMap;
  return map;
}

// ══════════════════════════════════════════
//  전역 캐시 — market_data 최신 날짜 두 가지
//  ⚠️ 장중(09:30·12:00 수집)엔 오늘 날짜에 모니터링 종목(~310)만 있고 전 종목(~2,560)은 15:45 마감 수집 뒤에 들어온다.
//    getLatestMarketDate()     — 가장 최근 날짜(장중이면 오늘 = 모니터링 종목만). 시황·고가저가처럼 모니터링 종목의
//                                장중 시세를 보는 곳
//    getLatestFullMarketDate() — 전 종목이 들어온 가장 최근 날짜. 스크리너·시총 합계·동종 비교처럼 전 종목이 필요한 곳
//                                (10-28 장중 실측: 10-28 311종목 / 10-27 2,559 — 전엔 장중 스크리너가 311종목만 봤음)
//  매 페이지 전환마다 재조회하지 않도록 세션 캐싱. 새로고침 필요 시 resetMarketDateCache() 후 재호출
// ══════════════════════════════════════════
let _latestMarketDate = null;
let _latestFullMarketDate = null;
const MARKET_FULL_MIN = 1000;   // 이 수 이상이면 '전 종목' 날로 본다(모니터링 ~310 / 전 종목 ~2,560 사이)

function resetMarketDateCache() {
  _latestMarketDate = null;
  _latestFullMarketDate = null;
}

async function getLatestMarketDate() {
  if (_latestMarketDate) return _latestMarketDate;
  try {
    const { data } = await sb.from('market_data')
      .select('base_date')
      .order('base_date', { ascending: false })
      .limit(1);
    _latestMarketDate = data?.[0]?.base_date || null;
  } catch(e) { console.warn('getLatestMarketDate 실패:', e); }
  return _latestMarketDate;
}

async function getLatestFullMarketDate() {
  if (_latestFullMarketDate) return _latestFullMarketDate;
  let d = await getLatestMarketDate();
  try {
    // 최근 날부터 거슬러 행 수가 기준 이상인 첫 날 — 마감 수집이 한 번 빠져도 버티게 최대 5일
    for (let i = 0; d && i < 5; i++) {
      const { count, error } = await sb.from('market_data')
        .select('stock_code', { count: 'exact', head: true }).eq('base_date', d);
      if (error) throw error;
      if ((count || 0) >= MARKET_FULL_MIN) { _latestFullMarketDate = d; break; }
      const { data, error: e2 } = await sb.from('market_data')
        .select('base_date').lt('base_date', d).order('base_date', { ascending: false }).limit(1);
      if (e2) throw e2;
      d = data?.[0]?.base_date || null;
    }
  } catch(e) { console.warn('getLatestFullMarketDate 실패:', e); }
  return _latestFullMarketDate || getLatestMarketDate();   // 못 찾으면 예전처럼 가장 최근 날
}

// ══════════════════════════════════════════
//  수급빈집 판정 — 기업분석 표·수급 지도 공용
//  판정은 백엔드(collect_flow_empty, 평일 18:50)가 market_data 판정일 행에 적는다.
//  장중엔 오늘 행이 먼저 생기고 판정은 저녁에야 채워지므로 '최신일'이 아니라
//  '판정이 있는 가장 최근 날'을 읽는다 — 최신일로 읽으면 장중 내내 칩이 빈다.
//  반환: { date, byCode: {code: {flow_quad, flow_pctl, flow_supplied, flow_supply_rank}},
//          concepts: [flow_concepts 행 — 업종 공급 순위] } 또는 null(판정 없음·조회 실패)
// ══════════════════════════════════════════
function getFlowVerdicts() {
  if (!CACHE.flowVerdicts) {
    CACHE.flowVerdicts = _loadFlowVerdicts().catch(e => {
      console.warn('[수급빈집] 판정 조회 실패:', e);
      CACHE.flowVerdicts = null;   // 다음 호출에서 다시 시도
      return null;
    });
  }
  return CACHE.flowVerdicts;
}

function resetFlowVerdicts() { CACHE.flowVerdicts = null; }

// ══════════════════════════════════════════
//  수급 칸(게이지) — 태린이아빠 수급오실레이터 엑셀의 '여러 칸' (2026-09-25 영상)
//  종목 차트 옆에 '상위10%·상위25%·평균·하위25%·하위10%·현재'를 두고, 현재값이 넘어선 칸을
//  채운다(원본은 분홍색). 단계 이름은 원저자의 말을 옮긴 것: "과열권에서 떨어질 때는 한 턴
//  기다린다" · "수급오실레이터가 꺾이면 비중을 줄인다" · "바닥에서 변곡이 나오면 수급이 본격적으로 채워진다".
//  10-29부터 단계·빈집은 칸 수가 아니라 수급 위치(아래 FLOW_POS, 10-28 원본 가로바)의 색 구간으로 부른다
//  (사용자 결정 — 빈집 = 파란 칸 P25 미만). 위치가 없는 옛 판정 행만 칸 수(5칸·4칸 이상·2칸 이하)로.
//  방향(up)은 오늘 오실레이터가 어제보다 올랐나.
//  g = { lv: [상위10, 상위25, 평균, 하위25, 하위10], cur, prev, p, n, d5 }  (오실레이터 %, 위치 0~100)
// ══════════════════════════════════════════
const FLOW_EMPTY_P = 25, FLOW_TURN_P = 75, FLOW_TOP_P = 90;   // 백엔드 collect_flow_empty POS_EMPTY·TURN·TOP과 같게
const FLOW_STAGE = {
  start: { label: '이제 시작', color: '#2dce89', prio: 4, tip: `빈집(수급 위치 P${FLOW_EMPTY_P} 미만)에서 오르기 시작 — 바닥에서 채워지기 시작` },
  fill:  { label: '채우는 중', color: '#7fb8a0', prio: 3, tip: `P${FLOW_EMPTY_P} 이상에서 오르는 중` },
  drain: { label: '비우는 중', color: '#8898aa', prio: 2, tip: `P${FLOW_TURN_P} 아래에서 내려가는 중` },
  top:   { label: '다 찼다',   color: '#fba323', prio: 1, tip: `P${FLOW_TOP_P} 이상 — 과열권` },
  turn:  { label: '꺾임',      color: '#fb6340', prio: 0, tip: `P${FLOW_TURN_P} 이상(주황·빨간 칸)에서 내려오기 시작 — 비중 축소·한 턴 기다림` },
};
// 빨강은 '오름·0 위'에만 — '다 찼다'(과열)는 호박색(12-24, 수급 화면에서 빨강이 다섯 뜻이던 것)
const FLOW_LEVEL_NAMES = ['상위 10%', '상위 25%', '평균', '하위 25%', '하위 10%'];

// ══════════════════════════════════════════
//  태린이아빠 국내 전략 후보 — 2026-09-19 영상 「1년간 미장에서 52주 신고가 전략 … 업그레이드」
//   ① 주도 업종(6개월 수익률÷하방 표준편차 상위 ∩ 기관·외국인 매수 상위, WICS 중분류) — 원본의 두 조건뿐, 업종 상대강도를 더하지 말 것(12-27)
//   ② 그 안에서 수급 오실레이터 빈집(수급 위치 P25 미만 — flowIsEmpty)
//   ③ 오른 종목 중 거래대금 상위 100 · 컨센 상향 · 52주(250일) 신고가 · 신고가 군집 업종 중 하나 → 후보 A
//      (09-19 회원 영상: 거래대금은 "상위이면서 주가가 플러스", 군집은 "군집 현상 있는 섹터 중 빈집")
//   매일 보는 목록: RS 70 이상 · 그날 기관·외국인 매수 상위 150 · 수급 빈  → 후보 B
//  식과 근거는 백엔드 docs/original_logic.md가 기준 — 새 원본은 더 받지 않는다(12-27)
//  f = market_data.lead_flags {lead, mid, rs, rsm, bl, tv, tvu, nb, cons, nh, cl} (collect_leading.py)
//      rs = 상대강도 0~100(코스피와 견준 힘의 60·120·250거래일 평균), rsm = 그 평균들보다 몇 % 위인지.
//      bl = 든 매수 목록(c 기관 시총대비 · a 기관 금액 · f 외국인 금액, 각 150위). bl이 없는 옛 행은
//      tv·nb(거래대금·순매수 150위)로 대신하고 rs도 옛 식(52거래일, rsm까지 없으면 수익률 순위)이다
//      tvu·cl이 없는 옛 판정일 행은 tv로 대신한다(09-29 이전)
// ══════════════════════════════════════════
const TAERIN_TAGS = { tv: '거래대금', tvu: '거래대금↑', nb: '순매수', bl: '매수 상위', cons: '컨센↑', nh: '신고가', cl: '군집' };
const TAERIN_A_KEYS = ['tvu', 'cons', 'nh', 'cl'];   // 후보 A ③ 확률 높이기(OR)

// 빈집 = 수급 위치 P25 미만 — 현재 오실레이터가 최근 60거래일 하위 25% 안(원본 가로바의 파란 두 칸).
// 원본에 빈집 숫자는 없고 가로바 색으로 읽는다 — 10-29 사용자 결정으로 파란 칸을 빈집으로 정했다
// (09-29~10-28은 '칸 2개 이하' = 평균 아래였다. 10-28 기준 빈집 1,558 → 901, 태린 후보 127 → 77).
// 위치가 없는 옛 판정 행은 칸 2개 이하, 칸도 없으면 자기 이력 하위 50%로 대신한다.
// 앱의 모든 빈집 판정(기업분석 표·태린 후보·교체 후보)이 이 함수를 쓴다 — 백엔드 collect_leading도 같게.
const FLOW_EMPTY_MAX_FILL = 2;
function flowIsEmpty(gauge, pctl) {
  const pos = flowPos(gauge);
  if (pos) return pos.p < FLOW_EMPTY_P;
  const gg = gauge ? flowGauge(gauge) : null;
  if (gg) return gg.fill <= FLOW_EMPTY_MAX_FILL;
  return pctl == null ? null : pctl < 50;
}

// 상대강도 표시 — 소수 한 자리에서 버림(69.96이 '70'으로 보이면 후보가 아닌 이유를 알 수 없다)
const rsNum = v => v == null ? null : Math.floor(v * 10) / 10;
const RS_MEAN = 'RS = 코스피와 견준 힘이 60·120·250거래일 평균보다 얼마나 센지(0~100, 50이 평균 수준 · 70은 평균보다 약 10% 위)';
function rsTip(f) {
  if (f?.rs == null) return 'RS 없음 — 코스피와 함께 거래된 날이 60일이 안 됩니다';
  if (f.rsm == null) return `RS ${rsNum(f.rs)} — 최근 1년 수익률의 전 종목 순위(1~99)`;
  return `코스피와 견준 힘이 ${'bl' in f ? '60·120·250거래일' : '최근 52거래일'} 평균보다 ${f.rsm > 0 ? '+' : ''}${f.rsm.toFixed(1)}%`;
}

/** 든 매수 목록 → '기관·외국인' */
const buyListWho = bl => [/[ca]/.test(bl) && '기관', /f/.test(bl) && '외국인'].filter(Boolean).join('·');

function taerinEval(gauge, f, pctl) {
  const empty = flowIsEmpty(gauge, pctl);
  if (!f || empty == null) return null;
  const lead  = !!f.lead;
  const small = f.u14 === false;   // 시가총액 상위 1,400 밖 — 원본이 보는 범위가 아니라 후보에서 뺀다(12-26, 옛 판정 행엔 칸이 없어 거르지 않음)
  const extra = TAERIN_A_KEYS.filter(k => k === 'tvu' && !('tvu' in f) ? f.tv : f[k]);   // ③ 확률 높이기
  const a = !small && lead && empty && extra.length > 0;
  const b = !small && (f.rs || 0) >= 70 && !!('bl' in f ? f.bl : f.tv || f.nb) && empty;
  return { empty, lead, small, a, b, extra, rs: f.rs ?? null,
           label: a && b ? 'A·B' : a ? 'A' : b ? 'B' : '' };
}

/** 단계 판정 — { fill:0~5, up, key, label, color, prio, tip } 또는 null. 백엔드 _stage와 같은 규칙 */
function flowGauge(g) {
  if (!g || !Array.isArray(g.lv) || g.cur == null) return null;
  const fill = g.lv.filter(v => v != null && g.cur >= v).length;
  const up   = g.prev != null && g.cur > g.prev;
  const p    = g.p != null ? +g.p : null;   // 수급 위치가 있으면 가로바 구간, 없으면 칸 수
  const hi   = p != null ? p >= FLOW_TURN_P : fill >= 4;
  const top  = p != null ? p >= FLOW_TOP_P  : fill === 5;
  const low  = p != null ? p < FLOW_EMPTY_P : fill <= 2;
  const key  = (hi && !up) ? 'turn'
             : top         ? 'top'
             : (low && up) ? 'start'
             : up          ? 'fill' : 'drain';
  return Object.assign({ fill, up, key }, FLOW_STAGE[key]);
}

/** 오실레이터 이력 → 칸 기준선 [상위10, 상위25, 평균, 하위25, 하위10]
 *  Excel PERCENTILE.INC와 같은 선형보간 — 백엔드 statistics.quantiles(inclusive)와 같은 값 */
function flowLevels(vals) {
  const a = vals.filter(v => v != null && isFinite(v)).slice().sort((x, y) => x - y);
  if (a.length < 2) return null;
  const q = p => { const pos = (a.length - 1) * p, lo = Math.floor(pos), f = pos - lo;
                   return lo + 1 < a.length ? a[lo] + (a[lo + 1] - a[lo]) * f : a[lo]; };
  return [q(0.9), q(0.75), a.reduce((s, v) => s + v, 0) / a.length, q(0.25), q(0.1)];
}

/** 칸 그림 — 왼쪽이 바닥(하위10%), 찬 칸은 단계 색. 글자 크기를 따라 커지게 em 단위 */
function flowGaugeBar(gg) {
  if (!gg) return '';
  let h = '';
  for (let i = 0; i < 5; i++) {
    const on = i < gg.fill;
    h += `<span style="display:inline-block;width:.42em;height:.85em;margin-right:1px;border-radius:var(--radius-xs);`
      + `vertical-align:-1px;background:${on ? gg.color : 'transparent'};border:1px solid ${on ? gg.color : 'var(--border)'}"></span>`;
  }
  return h + `<span style="margin-left:2px;color:${gg.color}">${gg.up ? '↑' : '↓'}</span>`;
}

/** 칸 표 툴팁 — 원본 엑셀 표를 한 줄로. 수급 위치가 있으면 앞에 붙인다 */
function flowGaugeTip(g, gg) {
  if (!g || !gg) return '';
  const f = v => (v >= 0 ? '+' : '') + v.toFixed(3) + '%';
  const pos = flowPos(g);
  return (pos ? flowPosTip(pos) + ' | ' : '')
    + FLOW_LEVEL_NAMES.map((n, i) => `${n} ${f(g.lv[i])}${g.cur >= g.lv[i] ? '■' : '□'}`).join(' · ')
    + ` | 현재 ${f(g.cur)} (전일 ${f(g.prev)}) · ${gg.fill}/5칸 ${gg.up ? '↑' : '↓'} ${gg.label}`;
}

// ══════════════════════════════════════════
//  수급 위치(퍼센타일) — 태린이아빠 「1400종목 수급오실레이터 퍼센타일」(2026-10-28)
//  원본은 칸 표 대신 차트 아래 가로바 하나로 본다: 현재 오실레이터가 최근 60개 관측치(60거래일) 안에서
//  놓인 위치 P0~P100(Excel PERCENTRANK.INC, 관측치 20개부터)과 5거래일 변화(%p).
//  가로바 색 구간도 원본 그대로 — P0~10 · P10~25 · P25~75 · P75~90 · P90~100.
//  값은 백엔드(collect_flow_empty·collect_sector_flow _position)가 flow_gauge/gauge에 {p, n, d5}로 적고,
//  수급 지도·업종 차트처럼 이력을 가진 화면은 flowPosOf로 직접 계산한다(같은 계산 — 바꾸면 둘 다).
// ══════════════════════════════════════════
const FLOW_POS = { win: 60, min: 20, d: 5 };
// 원본 색(#3779AB·#87B8D7·#D4DAE0·#E4B17A·#CF705B)은 12-24에 뺌 — 구간은 위치 자의 눈금으로(posRuler)
const FLOW_ZONES = [
  { to: 10,  label: 'P0~10' },
  { to: 25,  label: 'P10~25' },
  { to: 75,  label: 'P25~75' },
  { to: 90,  label: 'P75~90' },
  { to: 100, label: 'P90~100' },
];

/** flow_gauge(또는 flowPosOf 결과) → { p, n, d5, zone } 또는 null(위치 없는 옛 판정 행) */
function flowPos(g) {
  if (!g || g.p == null) return null;
  const p = +g.p, zi = FLOW_ZONES.findIndex(z => p < z.to);
  return { p, n: g.n ?? null, d5: g.d5 ?? null, zone: FLOW_ZONES[zi < 0 ? FLOW_ZONES.length - 1 : zi] };
}

/** 오실레이터 이력(오래된→최근) → 마지막 값의 수급 위치 {p, n, d5} — 백엔드 _position과 같은 계산 */
function flowPosOf(vals) {
  const at = end => {
    const w = vals.slice(Math.max(0, end - FLOW_POS.win), end);
    if (w.length < FLOW_POS.min) return null;
    const c = w[w.length - 1];
    let lt = 0, eq = 0;
    for (const v of w) { if (v < c) lt++; else if (v === c) eq++; }
    return (lt + 0.5 * (eq - 1)) / (w.length - 1) * 100;   // 같은 값은 가운데 순위
  };
  const p = at(vals.length);
  if (p == null) return null;
  const p5 = at(vals.length - FLOW_POS.d);
  const r1 = v => Math.round(v * 10) / 10;
  return { p: r1(p), n: Math.min(vals.length, FLOW_POS.win), d5: p5 == null ? null : r1(p - p5) };
}

const _flowPosP  = pos => `P${pos.p.toFixed(1)}`;
const _flowPosD5 = pos => pos.d5 == null ? '' : `${pos.d5 > 0 ? '+' : ''}${pos.d5.toFixed(1)}%p`;

// ══════════════════════════════════════════
//  위치 자 (12-24 사용자 결정) — '지금 어디쯤인가'는 앱 어디서나 이 모양 하나.
//  블라우(낮음)→그라나(높음) 줄 + 노란 바늘(지금) + 동그라미(지난 자리) + 세로 눈금(구간 경계). 모양은 style.css .pr
//  예전엔 피어앤그리드 띠·52주 막대·수급 위치 5색 막대가 저마다 달랐다. 구간은 색 대신 눈금과 옆 글자로 읽는다
//  p 0~100 · ticks [경계…] · past [[값, 이름]…] · aria 읽어 줄 글 · cls 'pr-s'(표 안)·'pr-l'(시황) · style 폭
// ══════════════════════════════════════════
function posRuler(p, { ticks = [], past = [], aria = '', cls = '', style = '' } = {}) {
  const at = v => `left:${Math.max(0, Math.min(100, v)).toFixed(2)}%`;
  return `<span class="pr${cls ? ' ' + cls : ''}"${aria ? ` role="img" aria-label="${escAttr(aria)}"` : ' aria-hidden="true"'}${style ? ` style="${style}"` : ''}>`
    + ticks.map(t => `<span class="pr-t" style="${at(t)}"></span>`).join('')
    + past.map(([v, t]) => `<span class="pr-o" style="${at(v)}"${t ? ` title="${escAttr(t)}"` : ''}></span>`).join('')
    + `<span class="pr-n" style="${at(p)}"></span></span>`;
}

/** 수급 위치(작게) — 표·목록 줄 안. 글자 크기를 따라 커지게 em 단위 */
function flowPosBar(pos, w = 4.6) {
  return pos ? posRuler(pos.p, { cls: 'pr-s fp-bar', style: `width:${w}em` }) : '';
}

/** 위치 한 줄 설명 — 툴팁용 */
function flowPosTip(pos) {
  if (!pos) return '';
  return `수급 위치 ${_flowPosP(pos)} (최근 ${pos.n ?? '—'}개 관측치, ${pos.zone.label})`
    + (pos.d5 != null ? ` · 5거래일 변화 ${_flowPosD5(pos)}` : '');
}

/** 수급 위치(크게) — 제목 줄 + 위치 자. 눈금 = 원본 가로바의 구간 경계 P10·P25·P75·P90, 동그라미 = 5거래일 전 자리 */
function flowPosBlock(pos) {
  if (!pos) return '';
  const ends = FLOW_ZONES.slice(0, -1).map(z => z.to);
  const p5 = pos.d5 != null ? pos.p - pos.d5 : null;
  return `<div class="fp-blk">
    <div class="fp-cap">현재 수급 위치 <b>${_flowPosP(pos)}</b>
      <span class="fp-n">(최근 ${pos.n ?? '—'}개 유효 관측치)</span>
      ${pos.d5 != null ? `<span class="fp-d5">5거래일 변화 <b>${_flowPosD5(pos)}</b></span>` : ''}</div>
    ${posRuler(pos.p, { ticks: ends, past: p5 != null ? [[p5, `5거래일 전 P${p5.toFixed(1)}`]] : [], aria: flowPosTip(pos) })}
    <div class="fp-ticks">${ends.map((t, i) => `<span${i === 0 || i === ends.length - 1 ? ' class="q"' : ''} style="left:${t}%">P${t}</span>`).join('')}</div>
  </div>`;
}

/** 수급 단계 글자색 (12-24 한 줄에 색 하나) — 색은 등락에만 쓰고, 단계는 눈여겨볼 때(이제 시작·다 찼다·꺾임)만 밝고 굵게.
 *  단계 고유색 FLOW_STAGE.color는 색이 곧 자료인 곳(수급 지도의 점·범례, 칸 그림)에서만 */
const flowStageCss = gg => ['start', 'top', 'turn'].includes(gg.key) ? 'color:var(--text);font-weight:600' : 'color:var(--text2);font-weight:400';

/** 수급 표시 한 줄(표·목록 공용) — 위치 막대 + P + 단계 이름. 위치가 없는 옛 판정 행은 칸 그림으로 */
function flowBadge(g, gg = flowGauge(g)) {
  if (!gg) return '';
  const pos = flowPos(g);
  const vis = pos ? `${flowPosBar(pos)} <span style="color:var(--text2)">P${Math.round(pos.p)}</span>` : flowGaugeBar(gg);
  return `${vis} <span style="${flowStageCss(gg)}">${gg.label}</span>`;
}


async function _loadFlowVerdicts() {
  const { data: d, error } = await sb.from('market_data').select('base_date')
    .not('flow_quad', 'is', null).order('base_date', { ascending: false }).limit(1);
  if (error) throw error;
  const date = d?.[0]?.base_date;
  if (!date) return null;

  const page = cols => fetchPagesParallel(
    (s, e) => sb.from('market_data').select(cols).eq('base_date', date)
      .not('flow_quad', 'is', null).order('stock_code').range(s, e),
    sb.from('market_data').select('stock_code', { count: 'exact', head: true })
      .eq('base_date', date).not('flow_quad', 'is', null));
  // 컬럼은 SQL을 실행해야 생긴다(42703) — flow_gauge는 sql/flow_gauge.sql, 공급 판정 두 컬럼은
  // sql/flow_concept.sql. 없으면 한 단계씩 빼고 받는다. 판정 행과 업종 순위표는 동시에 받는다
  const COLSETS = [
    'stock_code,flow_quad,flow_pctl,flow_supplied,flow_supply_rank,flow_gauge,lead_flags',
    'stock_code,flow_quad,flow_pctl,flow_supplied,flow_supply_rank,flow_gauge',
    'stock_code,flow_quad,flow_pctl,flow_supplied,flow_supply_rank',
    'stock_code,flow_quad,flow_pctl',
  ];
  const pageAny = async (i = 0) => {
    try { return await page(COLSETS[i]); }
    catch (e) { if (e?.code !== '42703' || i >= COLSETS.length - 1) throw e; return pageAny(i + 1); }
  };
  const [rows, cres, sres] = await Promise.all([
    pageAny(),
    sb.from('flow_concepts').select('grp,rank,n_groups,supplied,n_stocks,score,data_from,data_to')
      .eq('base_date', date).order('rank'),
    // 주도 업종 보드(태린이아빠 ① 단계) — sql/leading_sectors.sql 실행 전이면 없음. spark(추이)는 시황 카드만 쓴다
    sb.from('leading_sectors').select('mid_code,name,ret_6m,down_dev,score,mom_rank,n_sectors,above_ma11,above_ma20,'
      + 'above_ma50,buy_rank,buy_score,flow_pos_days,flow_days,newhigh_5d,n_stocks,leading,n_empty,n_start')
      .eq('base_date', date).order('mom_rank'),
  ]);
  const byCode = {};
  rows.forEach(r => { byCode[r.stock_code] = r; });
  const concepts = cres.error ? [] : (cres.data || []);   // 테이블이 없으면 목록만 빠진다
  const sectors  = sres.error ? [] : (sres.data || []);
  return { date, byCode, concepts, sectors };
}

// ══════════════════════════════════════════
//  봇 재로드 요청 — stocks.js / bots.js 공용
// ══════════════════════════════════════════
// 봇 재로드 플래그 upsert — saveEdit, monApply 등 버튼 없는 호출에서도 사용
async function triggerBotReload() {
  const { error } = await sb.from('app_config')
    .upsert({ key: 'reload_flag', value: String(Date.now()) }, { onConflict: 'key' });
  if (error) throw error;
}

async function requestBotReload(btnId = 'reload-btn') {
  if (!canEdit()) { toast('권한이 없습니다.', 'error'); return; }
  await withBtn(btnId, '전송 중...', triggerBotReload)
    .then(() => toast('재로드 요청 전송 완료 — 봇이 1분 내 반영합니다', 'success'))
    .catch(e => toast('전송 실패: ' + e.message, 'error'));
}

// ══════════════════════════════════════════
//  공통 UI 헬퍼
// ══════════════════════════════════════════

/**
 * 버튼 로딩 상태 관리 — 작업 중 비활성화, 완료/실패 시 원복
 * 사용: await withBtn('btn-id', '처리 중...', async () => { ... })
 */
async function withBtn(btnId, loadingText, fn) {
  const btn = document.getElementById(btnId);
  const orig = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.textContent = loadingText; }
  try { return await fn(); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = orig; } }
}

/**
 * Chart.js 라인차트 공통 호버/클릭-고정 인터랙션 바인딩.
 * 마우스 이동 → 최근접 라인 하이라이트, 클릭 → 고정/해제, 이탈 → 복원.
 * 차트별 시각 표현(색상·굵기)은 applyHighlight(label)에 위임 → 표현 불변.
 *   getChart():      현재 살아있는 Chart 인스턴스 반환
 *   applyHighlight:  하이라이트 적용 함수 (label|null)
 *   state:           { pinned, hovered } getter/setter 객체 (차트별 전역 상태 래핑)
 * 차트 재생성마다 호출해도 안전 — 이전 핸들러를 제거 후 재바인딩.
 */
function bindLineChartHover(canvas, { getChart, applyHighlight, state }) {
  if (!canvas) return;
  [['mousemove','_lphMove'], ['mouseleave','_lphLeave'], ['click','_lphClick']]
    .forEach(([ev, k]) => { if (canvas[k]) canvas.removeEventListener(ev, canvas[k]); });

  const labelAt = (e) => {
    const chart = getChart();
    if (!chart) return null;
    const pts = chart.getElementsAtEventForMode(e, 'nearest', { intersect: false }, true);
    return pts.length ? chart.data.datasets[pts[0].datasetIndex]?.label : null;
  };

  canvas._lphMove = (e) => {
    if (state.pinned) return;            // 고정 중엔 호버 무시
    const label = labelAt(e);
    if (label === state.hovered) return;
    state.hovered = label;
    applyHighlight(label);
  };
  canvas._lphLeave = () => {
    if (state.pinned) return;
    state.hovered = null;
    applyHighlight(null);
  };
  canvas._lphClick = (e) => {
    const clicked = labelAt(e);
    state.pinned  = (clicked && clicked !== state.pinned) ? clicked : null;
    state.hovered = state.pinned;
    applyHighlight(state.pinned);
  };

  canvas.addEventListener('mousemove',  canvas._lphMove);
  canvas.addEventListener('mouseleave', canvas._lphLeave);
  canvas.addEventListener('click',      canvas._lphClick);
}

/** Supabase auth 에러 메시지 한국어 변환 */
function parseAuthError(e) {
  const msg = e.message || JSON.stringify(e);
  if (msg.includes('Invalid login'))      return '이메일 또는 비밀번호가 올바르지 않습니다.';
  if (msg.includes('Email not confirmed')) return '이메일 인증이 필요합니다. Supabase에서 Confirm email을 OFF로 설정해주세요.';
  if (msg.includes('already registered')) return '이미 가입된 이메일입니다. 로그인을 시도해보세요.';
  if (msg.includes('fetch'))              return 'Supabase 연결 실패 — SB_URL, SB_KEY를 확인해주세요.';
  if (msg.includes('Database error'))     return 'DB 오류 — Supabase SQL Editor에서 fix_trigger.sql을 실행해주세요.';
  return msg;
}

// ── 차트 계열 색 (여러 계열을 한 차트에 그릴 때 공용, 6자리 hex — `${c}22`처럼 투명도를 이어 붙임) ──
// 앞쪽일수록 서로 멀게 고른 순서: 하늘·주황·초록·빨강·보라까지는 어느 두 색이든 뚜렷이 다름
// (OKLab 색차 18 이상, 적록 색약 시뮬레이션 8 이상). 10개 전체도 가장 가까운 쌍이 12 이상(예전 2~5).
// 예전 팔레트들은 #2AABEE↔#4a9eff·#60a5fa, #fb923c↔#f59e0b, #4ade80↔#34d399처럼
// 거의 같은 색이 섞여 있어 매출·영업이익 막대가 둘 다 파랑으로 보였음(10-18).
const SERIES_PAL = ['#2AABEE','#fba323','#2dce89','#f5365c','#9b6dff','#a3e635','#e879f9','#b45309','#3b6ff0','#fde047'];

// ── KR 산업별 색상 (단일 정의) ──
// 주의: IND_COLORS(산업 흐름 차트용)와 KR_IND_COLORS(US vs KR 비교용)를 통합
// 11개 업종이 한 차트에 같이 그려짐 — 엔터↔로봇·바이오↔조선·반도체↔우주가 거의 같은 색이던 것 정리(10-18)
const IND_COLORS = {
  '반도체': '#2AABEE', '바이오': '#2dce89', '2차전지': '#fde047',
  '엔터':   '#fba323', '소비재': '#f5365c', '뷰티':    '#e879f9',
  '조선':   '#3b6ff0', '로봇':   '#94a3b8', '우주':    '#9b6dff',
  '신재생': '#a3e635', '테크':   '#22d3ee',
};


// 키보드 단축키 (Task 8-2)
document.addEventListener('keydown', e => {
  // 입력 요소·모달/드로어 열림 상태에선 무시 — 모달 위에서 1~5로 배경 페이지가 바뀌는 문제 방지
  if (e.target.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (document.querySelector('.modal-overlay.open, #m-stock-detail')) return;
  const map = { '1':'investment','2':'screener','3':'watchlist','4':'report','5':'comparison' };
  if (map[e.key]) go(map[e.key]);
  if (e.key === '/') { e.preventDefault(); document.querySelector('.search-box')?.focus(); }
});

// ══════════════════════════════════════════
//  종목 행 클릭 위임 — data-stock-open 패턴
//  사용: <div class="stock-row" data-stock-open="005930"
//            data-stock-name="삼성전자" data-stock-tab="market">
//  인라인 onclick + escJsStr 수작업을 대체 (이스케이프 실수·핸들러 수백 개 제거).
//  행 내부의 a/button/[data-no-detail]은 자체 동작 우선.
// ══════════════════════════════════════════
document.addEventListener('click', e => {
  const el = e.target.closest('[data-stock-open]');
  if (!el) return;
  const own = e.target.closest('a,button,[data-no-detail]');
  if (own && own !== el) return;   // 칸 자체가 단추면(종목 칩) 그 단추가 곧 종목 — 12-27까지 눌러도 안 열렸음
  if (typeof openStockDetail !== 'function') return;
  openStockDetail(el.dataset.stockOpen, el.dataset.stockName || '', el.dataset.stockTab || 'overview');
});

// ══════════════════════════════════════════
//  마우스로만 눌리던 칸을 키보드로도 (12-18 시황 점수 — 접근성)
//  onclick·data-stock-open을 단 span·div·tr에 Tab으로 갈 수 있게 tabindex(·role=button)을 달고
//  Enter·Space를 클릭으로 바꿔 줌. 본문·사이드바에 새로 그린 칸도 잡도록 지켜봄.
//  겹침막(오버레이)·'바깥 눌렀을 때만'·전파만 막는 onclick, 이미 tabindex 있는 칸은 건드리지 않음.
// ══════════════════════════════════════════
const _KB_SEL = '[onclick]:not(a,button,input,select,textarea,label,option,summary,[tabindex],.modal-overlay), [data-stock-open]:not(a,button,[tabindex])';
const _KB_SKIP = /^\s*(if\s*\(\s*event\.target\s*===\s*this\s*\)|event\.stopPropagation\(\)\s*;?\s*$)/;
function kbClickables(root) {
  root.querySelectorAll(_KB_SEL).forEach(el => {
    const oc = el.getAttribute('onclick');
    if (oc && _KB_SKIP.test(oc)) return;
    el.tabIndex = 0;
    el.setAttribute('data-kb', '');
    if (!el.hasAttribute('role') && el.tagName !== 'TR') el.setAttribute('role', 'button');
  });
}
document.addEventListener('keydown', e => {
  if ((e.key !== 'Enter' && e.key !== ' ') || e.defaultPrevented) return;
  const el = e.target;
  if (!(el instanceof HTMLElement) || !el.hasAttribute('data-kb')) return;
  e.preventDefault();
  el.click();
});
(() => {
  const roots = ['content', 'sidebar'].map(id => document.getElementById(id)).filter(Boolean);
  let t = 0;
  const run = () => { t = 0; roots.forEach(kbClickables); };
  const mo = new MutationObserver(() => { if (!t) t = setTimeout(run, 120); });
  roots.forEach(r => mo.observe(r, { childList: true, subtree: true }));
  run();
})();

// ── 접는 설명 (12-19 디자인 점수) — 카드 아래 계산 방법·출처 문단은 접어 두고 한 줄 단추로 ──
// 쓰기: ${noteFold('sio', 'SIO 계산 방법', `본문…`)} — 키별 펼침 상태는 다시 그려도 유지(NOTE_OPEN)
const NOTE_OPEN = new Set();
function noteFold(key, label, html, cls = '') {
  return `<details class="note-fold${cls ? ' ' + cls : ''}" data-note="${key}"${NOTE_OPEN.has(key) ? ' open' : ''} ontoggle="noteFoldToggle(this)">`
    + `<summary>${label}</summary><div class="note-fold-body">${html}</div></details>`;
}
function noteFoldToggle(el) { if (el.open) NOTE_OPEN.add(el.dataset.note); else NOTE_OPEN.delete(el.dataset.note); }

// ── 산업 select 옵션 채우기 — index.html 모달 3곳 하드코딩 제거 (INDUSTRIES 단일 소스) ──
// config.js는 body 끝에서 로드되므로 DOM 파싱 완료 상태 — 즉시 실행 안전
document.querySelectorAll('[data-industry-options]').forEach(sel => {
  const withEmpty = sel.dataset.industryOptions === 'empty';
  sel.innerHTML = (withEmpty ? '<option value="">선택</option>' : '') +
    INDUSTRIES.map(i => `<option>${i}</option>`).join('');
});
