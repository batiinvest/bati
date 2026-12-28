// active-etf.js — DISCOVER '액티브 ETF' 페이지 (10-04)
// [원본] 태린이아빠 「액티브ETF를 관찰하자」 — 요약 시트 10개 = 탭, 탭마다 ETF 3개를 나란히:
//   시장 | 종목명 | 현재 비중 | 과거 비중 | 비중차이(현재 − 과거) | 증가율(현재 ÷ 과거 − 1, 과거에 없으면 '신규편입')
//   비중차이·증가율 열은 ETF마다 3색 단계(최소 초록 · 중앙값 노랑 · 최대 빨강 — 원본 조건부 서식 색 그대로)
//   종목 순서 = 현재 구성 순서(금액 큰 순). 과거에만 있던 종목은 원본처럼 나오지 않는다.
//   비중 = 금액 ÷ Σ(금액이 플러스이고 원화예금이 아닌 행) × 100, 소수 2자리 — 원본(DataGuide) 값과 같게 다시 계산(_aeWeights).
//     KRX 구성비중(COMPST_RTO)은 음수 현금·원화예금까지 분모에 넣어 4개 ETF가 원본과 달랐다(10-04 대조:
//     PLUS AI반도체소부장·WON 반도체밸류체인·RISE 비메모리·PLUS K제조업). 이 규칙으로 30개 999행 중 999행 일치.
// 날짜: 현재 = 저장된 최신 거래일, 과거 = 그보다 3거래일 전(원본 예시 09-28 vs 09-23) — 둘 다 고를 수 있다(10-04 사용자 결정)
// [원본 2] 「ETF 편입변화 결과분석」(12-24) — '구성 변화 모아보기'. 비중이 아니라 CU당 보유 수량으로 본다(12-27, 예전엔 우리가 정한 비중 기준).
//   ETF×종목 판정: 비교 날짜 수량 0 → 신규 · 기준일 수량 0 → 편출 · 늘면 증가 · 줄면 감소 · 같으면 유지.
//   종목별 = 원본 시트 '최종 공통변화': 보유 ETF 수 · 신규 · 편출 · 증가(신규 포함) · 감소(편출 포함) · 증가−감소 ·
//     평균 비중(안 담은 ETF는 0%로 세어 단순 평균).
//     차례 = 증가−감소 큰 순 → 증가 많은 순 → 종목코드. 비중은 표와 달리 현금까지 넣은 값(저장된 weight 그대로).
//     원본 파일의 32개 ETF를 이 계산에 넣으면 '최종 공통변화' 413종목이 차례까지 그대로 나온다.
//     원본 파일은 숫자 여섯 자리가 아닌 코드를 모두 '현금·기타'로 보고 뺀다 — 영문이 든 새 상장 종목(에스엔시스 등)도 빠진다.
//     우리도 그대로 따른다(12-28 사용자 결정, 전에는 종목으로 셌다). 아래 표(원본 1)에는 그 종목들이 나온다.
//   대상 = 원본 2의 32개. 우리 표 30개 가운데 MIDAS 중소형 · PLUS 코리아HBM반도체는 원본 2의 합계에 없어 뺀다(AE_SUM_SKIP).
//   두 날짜 가운데 하루라도 자료가 없는 ETF는 뺀다.
// [2026-12-28부터 — 출처가 KRX에서 KIS로] 비중이 큰 30종목까지만 온다. 종목이 더 많은 ETF는 나머지가 한 줄(item_code REST, '그 밖 N종목')이다.
//   · 표에는 그 줄을 비중만 적고, 비교 날짜가 그런 날이면 거기 없던 종목을 '신규편입'이라 하지 않는다(30위 밖에 있었을 수 있다) — '30위 밖'.
//   · 모아보기도 같다 — 한쪽 날에만 보이는 종목은 신규·편출인지 알 수 없어 세지 않는다.
// 데이터: active_etfs, active_etf_holdings (백엔드 collect_active_etf.py, 평일 19:35 · 21:20 · 다음 날 07:05)
//   두 날짜의 ETF 전체를 한 번 받아(AE.byDate) 탭 표와 모아보기가 같이 쓴다.
// 의존: config.js (sb, fetchAllPages, escapeHtml, escAttr, escJsStr, loadingHTML, emptyHTML, errorHTML)

const AE = {
  etfs: null,     // [{code, name, grp, grp_ord, ord}]
  groups: [],     // [{name, codes:[...]}]
  dates: [],      // 저장된 거래일, 최신 → 과거
  cur: null,      // 현재 날짜
  past: null,     // 비교(과거) 날짜
  tab: 0,
  missing: false, // 테이블 없음(sql/active_etf.sql 실행 전)
  byDate: {},     // 날짜 → { etf_code: [원본 비중 붙인 행] } (Promise)
  newMore: false, // 모아보기 전부 보기
  view: 'sum',    // 모아보기: sum 종목별 · new 신규편입 · out 편출 · up 수량 증가 · down 수량 감소
  dir: 1,         // 종목별 차례: 1 늘린 ETF가 많은 순 · -1 줄인 ETF가 많은 순
  jump: null,     // 다른 화면에서 이 ETF 표로 바로 오는 중(openAeEtf)
};
const AE_NEW_SHOW = 12;   // 모아보기 기본 줄 수
const AE_PAST_GAP = 3;          // 기본 비교 = 3거래일 전 (원본 예시)
const AE_DATE_PROBE = '438740'; // 가장 오래 상장된 ETF — 저장된 날짜 목록용
const AE_SCALE = ['#63BE7B', '#FFEB84', '#F8696B'];   // 원본 3색 단계: 최소 · 중앙값(50%) · 최대
const AE_SUM_SKIP = ['438740', '0239Y0'];   // 원본 2의 합계에 없는 ETF — 모아보기에서 뺀다
const AE_REST = 'REST';          // 30종목 밖을 묶은 줄 — 백엔드 collect_active_etf.REST와 같은 이름
const AE_MKT = { STK: 'KS', KSQ: 'KQ', KNX: 'KN' };   // 원본 시장 표기

// 휴대폰은 다섯 줄 설명이 첫 카드를 420px까지 밀어서 접어 둠(.m-fold, 12-22 재평가) — 넓은 화면은 문단 그대로
function _aeDesc() {
  return `태린이아빠 「액티브ETF를 관찰하자」 — 액티브 ETF의 CU당 구성비중(금액 기준)을 두 날짜로 비교합니다.
    모아보기는 비중이 아니라 <b>보유 수량</b>이 바뀐 것만 셉니다.
    비중차이 = 현재 − 비교(%p) · 증가율 = 현재 ÷ 비교 − 1 (비교 날짜에 없으면 신규편입) ·
    색 = ETF마다 그 열 안에서 낮음 <span class="ae-sw" style="background:${AE_SCALE[0]}"></span>
    중간 <span class="ae-sw" style="background:${AE_SCALE[1]}"></span>
    높음 <span class="ae-sw" style="background:${AE_SCALE[2]}"></span>.
    종목이 30개를 넘는 ETF는 12월 28일 자료부터 비중이 큰 30종목과 나머지 합계만 나옵니다. 출처: 한국투자증권(12월 24일까지는 KRX).`;
}

// 순서: 날짜(둘 다에 적용) → 모아보기(ETF 전체, 탭과 무관) → 묶음 탭 → 탭이 바꾸는 표.
// 탭이 맨 위에 있을 땐 휴대폰에서 표가 첫 화면 아래(995px)라 눌러도 안 바뀌는 것처럼 보였다(12-23) — 탭은 늘 표 바로 위에
function pActiveEtf() {
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${_aeDesc()}</div>
    <div class="m-fold">${noteFold('ae-desc', '이 화면 보는 법', _aeDesc())}</div>
    <div class="ae-dates">
      <label>기준일 <select id="ae-cur" onchange="setAeDate('cur', this.value)"></select></label>
      <label>비교일 <select id="ae-past" onchange="setAeDate('past', this.value)"></select></label>
    </div>
  </div>
  <div id="ae-new"></div>
  <div id="ae-tabs" class="ae-tabs"></div>
  <div id="ae-body">${loadingHTML('불러오는 중...')}</div>`;
}

async function loadActiveEtf() {
  const body = document.getElementById('ae-body');
  if (!body) return;
  try {
    if (!AE.etfs) {
      const [{ data: etfs, error: e1 }, { data: ds, error: e2 }] = await Promise.all([
        sb.from('active_etfs').select('code,name,grp,grp_ord,ord').order('grp_ord').order('ord'),
        sb.from('active_etf_holdings').select('base_date').eq('etf_code', AE_DATE_PROBE).eq('seq', 1)
          .order('base_date', { ascending: false }).limit(400),
      ]);
      if (e1 || e2) throw (e1 || e2);
      AE.etfs = etfs || [];
      AE.dates = (ds || []).map(r => r.base_date);
      const by = {};
      AE.etfs.forEach(e => { (by[e.grp_ord] = by[e.grp_ord] || { name: e.grp, codes: [] }).codes.push(e.code); });
      AE.groups = Object.keys(by).sort((a, b) => a - b).map(k => by[k]);
      AE.cur = AE.dates[0] || null;
      AE.past = AE.dates[Math.min(AE_PAST_GAP, AE.dates.length - 1)] || null;
    }
    AE.missing = false;
  } catch (e) {
    AE.missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!AE.missing) { console.warn('[액티브ETF]', e); body.innerHTML = errorHTML(e.message || '조회 실패'); return; }
  }
  if (AE.missing || !AE.etfs?.length || AE.dates.length < 2) {
    body.innerHTML = emptyHTML(AE.missing ? '준비 중 — 데이터 표를 만드는 중입니다.' : '데이터 수집 중 (평일 19:35 업데이트)',
      AE.dates.length === 1 ? '비교하려면 거래일이 이틀 이상 쌓여야 합니다' : '');
    return;
  }
  _aeRenderControls();
  await _aeRender();
  const code = AE.jump, i = code ? AE.groups.findIndex(g => g.codes.includes(code)) : -1;
  AE.jump = null;
  if (i < 0) return;
  await setAeTab(i);
  document.getElementById(`ae-etf-${code}`)?.scrollIntoView({ behavior: 'instant', block: 'start' });   // 화면을 옮겨 온 것이라 바로 그 자리에서 시작
}

// 다른 화면(ETF 좌수증가)에서 그 ETF의 구성종목 표로
function openAeEtf(code) {
  AE.jump = code;
  go('activeetf');
}

function _aeRenderControls() {
  const tabs = document.getElementById('ae-tabs');
  if (tabs) tabs.innerHTML = AE.groups.map((g, i) =>
    `<button class="chip chip-sm ${i === AE.tab ? 'active' : ''}" onclick="setAeTab(${i})">${escapeHtml(g.name)}</button>`).join('');
  const opt = (d, sel) => `<option value="${d}" ${d === sel ? 'selected' : ''}>${d}</option>`;
  const cur = document.getElementById('ae-cur'), past = document.getElementById('ae-past');
  if (cur) cur.innerHTML = AE.dates.map(d => opt(d, AE.cur)).join('');
  if (past) past.innerHTML = AE.dates.filter(d => d < AE.cur).map(d => opt(d, AE.past)).join('');
}

// code = 모아보기에서 누른 ETF — 휴대폰은 표 3개가 세로로 쌓여서 묶음 맨 위가 아니라 그 ETF 표로 간다
async function setAeTab(i, code) {
  AE.tab = i;
  _aeRenderControls();
  await _aeRenderTab();
  if (code) document.getElementById(`ae-etf-${code}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setAeDate(which, d) {
  AE[which] = d;
  if (which === 'cur' && !(AE.past < AE.cur)) {      // 비교 날짜는 현재보다 앞이어야 한다 — 3거래일 전으로
    const i = AE.dates.indexOf(d);
    AE.past = AE.dates[Math.min(i + AE_PAST_GAP, AE.dates.length - 1)];
  }
  AE.newMore = false;
  _aeRenderControls();
  _aeRender();
}

// 접을 때 누른 단추가 제자리에 있게(12-24 — 줄이 줄어든 만큼 아래 화면이 밀려 올라왔음)
async function toggleAeNewMore() {
  const top = () => document.getElementById('ae-new-more')?.getBoundingClientRect().top ?? 0;
  const y0 = top();
  AE.newMore = !AE.newMore;
  await _aeRenderNew();
  if (!AE.newMore) window.scrollBy({ top: top() - y0, behavior: 'instant' });
}

function setAeView(v) {
  AE.view = v;
  AE.newMore = false;
  _aeRenderNew();
}

function setAeDir(v) {
  AE.dir = v;
  AE.newMore = false;
  _aeRenderNew();
}

// 그날 ETF 전체 → { etf_code: [원본 비중 붙인 행] } (한 번 받아 둔다)
function _aeLoad(d) {
  if (!AE.byDate[d]) {
    AE.byDate[d] = fetchAllPages((a, b) => sb.from('active_etf_holdings')
      .select('etf_code,item_code,item_name,mkt,shares,amount,weight,seq').eq('base_date', d)
      .order('etf_code').order('seq').range(a, b))
      .then(rows => {
        const by = {};
        rows.forEach(r => { (by[r.etf_code] = by[r.etf_code] || []).push(r); });
        Object.keys(by).forEach(c => { by[c] = _aeWeights(by[c]); });
        return by;
      })
      .catch(e => { delete AE.byDate[d]; throw e; });
  }
  return AE.byDate[d];
}

// 두 날짜를 받아 모아보기와 탭 표를 그린다 — 날짜가 바뀔 때만 부른다
async function _aeRender() {
  const body = document.getElementById('ae-body'), nw = document.getElementById('ae-new');
  if (!body) return;
  if (!AE.past || AE.past >= AE.cur) {
    body.innerHTML = emptyHTML('현재보다 앞선 비교 날짜가 없습니다');
    if (nw) nw.innerHTML = '';
    return;
  }
  body.innerHTML = loadingHTML('불러오는 중...');
  if (nw) nw.innerHTML = '';
  const want = `${AE.cur}|${AE.past}`;
  AE.want = want;
  try {
    await Promise.all([_aeLoad(AE.cur), _aeLoad(AE.past)]);
    if (AE.want !== want) return;   // 그사이 날짜가 바뀜
    await Promise.all([_aeRenderNew(), _aeRenderTab()]);
  } catch (e) {
    console.warn('[액티브ETF]', e);
    body.innerHTML = errorHTML(e.message || '조회 실패');
  }
}

async function _aeRenderTab() {
  const body = document.getElementById('ae-body');
  const g = AE.groups[AE.tab];
  if (!body || !g) return;
  const [cur, past] = await Promise.all([_aeLoad(AE.cur), _aeLoad(AE.past)]);
  const nameOf = Object.fromEntries(AE.etfs.map(e => [e.code, e.name]));
  body.innerHTML = `<div class="ae-grid">${g.codes.map(c =>
    _aeTable(c, nameOf[c] || c, cur[c] || [], past[c] || [])).join('')}</div>`;
  tblFoldFit();
}

// 두 날짜의 ETF×종목 수량 변화(원본 2) → { moves: [{code, name, mkt, etf, etfName, qp, qc, wp, wc, kind}], used, skipped, hidden, other }
function _aeMoves(cur, past, etfs) {
  const moves = [], used = [], skipped = [];
  let hidden = 0;   // 30위 밖일 수 있어 신규·편출인지 모르는 것
  const other = new Set();   // 코드에 영문이 들어 원본처럼 세지 않은 종목 이름
  etfs.forEach(e => {
    const c = cur[e.code], p = past[e.code];
    if (!c?.length || !p?.length) { skipped.push(e.name); return; }
    used.push(e.code);
    const by = rows => Object.fromEntries(rows.filter(r => /^\d{6}$/.test(r.item_code)).map(r => [r.item_code, r]));
    [...c, ...p].forEach(r => { if (/^(?=.*[A-Z])[0-9A-Z]{6}$/.test(r.item_code)) other.add(r.item_name); });
    const C = by(c), Q = by(p), cutC = c.some(r => r.item_code === AE_REST), cutP = p.some(r => r.item_code === AE_REST);
    new Set([...Object.keys(C), ...Object.keys(Q)]).forEach(k => {
      const a = Q[k], b = C[k];
      if ((!a && cutP) || (!b && cutC)) { hidden++; return; }
      const qp = a?.shares || 0, qc = b?.shares || 0;
      if (!qp && !qc) return;
      moves.push({ code: k, name: (b || a).item_name, mkt: (b || a).mkt, etf: e.code, etfName: e.name, qp, qc, wp: a?.kw || 0, wc: b?.kw || 0,
                   kind: !qp ? 'new' : !qc ? 'out' : qc > qp ? 'up' : qc < qp ? 'down' : 'same' });
    });
  });
  return { moves, used, skipped, hidden, other: [...other] };
}

// 종목별 합계 — 원본 2 '최종 공통변화' 한 줄. n = 견준 ETF 수(평균 비중을 나누는 수)
function _aeByItem(moves, n) {
  const m = {};
  moves.forEach(x => {
    const it = m[x.code] = m[x.code] || { code: x.code, name: x.name, mkt: x.mkt, held0: 0, held1: 0, new: 0, out: 0, up: 0, down: 0, w0: 0, w1: 0, etfs: [] };
    if (x.kind !== 'same') { it[x.kind]++; it.etfs.push(x); }
    if (x.kind === 'new') it.up++;      // 원본처럼 새로 담은 것은 증가에, 모두 뺀 것은 감소에 함께 센다
    if (x.kind === 'out') it.down++;
    it.held0 += x.qp > 0; it.held1 += x.qc > 0;
    it.w0 += x.wp / n; it.w1 += x.wc / n;
  });
  return Object.values(m).map(it => ({ ...it, net: it.up - it.down }))
    .sort((a, b) => b.net - a.net || b.up - a.up || (a.code < b.code ? -1 : 1));
}

const _AE_KIND = { new: '신규편입', out: '편출', up: '수량 증가', down: '수량 감소' };

// 구성 변화 모아보기 (원본 2 — 머리말 참고)
async function _aeRenderNew() {
  const el = document.getElementById('ae-new');
  if (!el) return;
  const [cur, past] = await Promise.all([_aeLoad(AE.cur), _aeLoad(AE.past)]);
  const md = d => d.slice(5).replace('-', '/');
  const tabOf = {};
  AE.groups.forEach((g, i) => g.codes.forEach(c => { tabOf[c] = i; }));
  const { moves, used, skipped, hidden, other } = _aeMoves(cur, past, AE.etfs.filter(e => !AE_SUM_SKIP.includes(e.code)));
  const v = AE.view, sum = v === 'sum';
  const rate = x => x.qc / x.qp - 1;

  let list, count;
  if (sum) {
    list = _aeByItem(moves, used.length).filter(it => it.etfs.length);
    if (AE.dir < 0) list.sort((a, b) => a.net - b.net || b.down - a.down || (a.code < b.code ? -1 : 1));
    count = `수량이 바뀐 종목 ${list.length}개`;
  } else {
    list = moves.filter(x => x.kind === v);
    if (v === 'up') list.sort((a, b) => rate(b) - rate(a));
    else if (v === 'down') list.sort((a, b) => rate(a) - rate(b));
    else list.sort((a, b) => (b.wc + b.wp) - (a.wc + a.wp));
    count = `${_AE_KIND[v]} ${list.length}건 (ETF×종목)`;
  }
  const shown = AE.newMore ? list : list.slice(0, AE_NEW_SHOW);
  const fs = 'font-size:calc(11px*var(--m-label))';
  const chip = (k, label, fn, on) => `<button class="chip chip-sm ${on === k ? 'active' : ''}" onclick="${fn}(${typeof k === 'number' ? k : `'${k}'`})">${label}</button>`;
  const etfBtn = (x, tail = '') => `<button class="chip chip-sm" data-no-detail title="${escAttr(x.etfName + ' 표로 이동')}"
      onclick="setAeTab(${tabOf[x.etf]}, '${escJsStr(x.etf)}')">${escapeHtml(x.etfName)}${tail}</button>`;
  const rowAttr = it => /^[0-9A-Z]{6}$/.test(it.code)
    ? `class="stock-row" data-stock-open="${escAttr(it.code)}" data-stock-name="${escAttr(it.name || '')}" data-stock-tab="market"` : '';
  const sgn = (n, f) => `<span style="color:${n > 0 ? 'var(--up)' : n < 0 ? 'var(--down)' : 'var(--text2)'}">${f(n)}</span>`;
  const qty = n => n ? n.toLocaleString() : '0';
  const pp = n => (n > 0 ? '+' : '') + n.toFixed(2), pct = n => (n > 0 ? '+' : '') + (Math.abs(n) < .1 ? (n * 100).toFixed(1) : Math.round(n * 100)) + '%';
  const name = it => `<td class="ae-mkt">${AE_MKT[it.mkt] || ''}</td><td class="ae-name" title="${escAttr(it.name || '')}">${escapeHtml(it.name || it.code)}</td>`;

  // 종목별 줄 아래 — 어느 ETF가 어떻게 바꿨는지(접어 둠)
  const who = it => ['new', 'up', 'down', 'out'].map(k => [k, it.etfs.filter(x => x.kind === k)]).filter(([, xs]) => xs.length).map(([k, xs]) =>
    `<div class="ae-who"><span>${_AE_KIND[k]}</span>${xs.sort((a, b) => (b.wc + b.wp) - (a.wc + a.wp))
      .map(x => etfBtn(x, k === 'up' || k === 'down' ? ` ${pct(rate(x))}` : '')).join('')}</div>`).join('');
  const parts = it => ['new', 'out'].filter(k => it[k]).map(k => `${k === 'new' ? '신규' : '편출'} ${it[k]}`).join(' · ');
  const head = sum
    ? `<th></th><th>종목명</th><th class="ae-num">담은 ETF</th><th class="ae-num">증가</th><th class="ae-num">감소</th><th class="ae-num">차이</th><th class="ae-num">평균비중</th><th class="ae-etfs">ETF</th>`
    : `<th></th><th>종목명</th><th class="ae-num">수량</th><th class="ae-num">변화율</th><th class="ae-num">비중차이</th><th class="ae-etfs">ETF</th>`;
  const row = sum
    ? it => `<tr ${rowAttr(it)}>${name(it)}
        <td class="ae-num" title="${md(AE.past)} ${it.held0}개 → ${md(AE.cur)} ${it.held1}개">${it.held0 === it.held1 ? it.held1 : `${it.held0}→${it.held1}`}</td>
        <td class="ae-num">${it.up}</td><td class="ae-num">${it.down}</td>
        <td class="ae-num"><b>${sgn(it.net, n => (n > 0 ? '+' : '') + n)}</b></td>
        <td class="ae-num" title="${md(AE.past)} ${it.w0.toFixed(3)}% → ${md(AE.cur)} ${it.w1.toFixed(3)}%">${it.w1.toFixed(2)}<small>${pp(it.w1 - it.w0)}</small></td>
        <td class="ae-etfs"><details data-no-detail><summary>${['ETF 보기', parts(it)].filter(Boolean).join(' · ')}</summary>${who(it)}</details></td></tr>`
    : x => `<tr ${rowAttr(x)}>${name(x)}
        <td class="ae-num">${qty(x.qp)}→<wbr>${qty(x.qc)}</td>
        <td class="ae-num">${v === 'new' ? '신규' : v === 'out' ? '편출' : sgn(rate(x), pct)}</td>
        <td class="ae-num" title="${x.wp.toFixed(2)}% → ${x.wc.toFixed(2)}%">${sgn(x.wc - x.wp, pp)}</td>
        <td class="ae-etfs">${etfBtn(x)}</td></tr>`;
  const note = sum
    ? `증가 · 감소는 그 종목의 <b>보유 수량</b>을 늘리거나 줄인 ETF 수이고, 차이는 증가 − 감소입니다. 새로 담은 ETF(신규)는 증가에, 모두 뺀 ETF(편출)는 감소에 들어갑니다.
       평균비중은 견준 ${used.length}개 ETF의 단순 평균(안 담은 ETF는 0%)이고 작은 글씨는 그 변화(%p)입니다.`
    : v === 'new' ? `${md(AE.past)}에는 없던 종목입니다. 비중이 큰 순.` : v === 'out' ? `${md(AE.past)}에는 있었는데 ${md(AE.cur)}에 없는 종목입니다. 비중이 컸던 순.`
    : `보유 수량이 바뀐 비율이 큰 순입니다. 주가가 올라 비중만 바뀐 것은 나오지 않습니다. ${v === 'up' ? '신규편입' : '편출'}은 따로 보세요.`;
  el.innerHTML = `
  <div class="card ae-new-card">
    <div class="card-header card-header--wrap">
      <span class="card-title">구성 변화 모아보기</span>
      <span class="card-sub" style="margin-right:auto">${md(AE.past)} → ${md(AE.cur)} · ETF ${used.length}개 · ${count}</span>
      <div style="display:flex;gap:4px;flex-wrap:wrap">
        ${chip('sum', '종목별', 'setAeView', v)}${Object.entries(_AE_KIND).map(([k, l]) => chip(k, l, 'setAeView', v)).join('')}
        ${sum ? `<span style="width:1px;background:var(--border);margin:0 2px"></span>${chip(1, '많이 늘린 순', 'setAeDir', AE.dir)}${chip(-1, '많이 줄인 순', 'setAeDir', AE.dir)}` : ''}
      </div>
    </div>
    ${!list.length ? `<div style="padding:12px;${fs};color:var(--text2)">이 기간에 해당하는 종목이 없습니다</div>` : `
    <div class="table-wrap"><table class="ae-tbl ae-new-tbl ${sum ? 'ae-sum-tbl' : 'ae-chg-tbl'}">
      <thead><tr>${head}</tr></thead>
      <tbody>${shown.map(row).join('')}</tbody>
    </table></div>
    ${list.length > AE_NEW_SHOW ? `<div style="padding:6px 12px;text-align:center"><button class="chip chip-sm" id="ae-new-more" onclick="toggleAeNewMore()">${AE.newMore ? '접기' : `전부 보기 (+${list.length - AE_NEW_SHOW})`}</button></div>` : ''}`}
    <div style="padding:6px 12px 8px;${fs};color:var(--text3);line-height:1.5;border-top:1px solid var(--border)">
      ${note} 공시된 CU당 수량이라 실제 순매수와 다를 수 있습니다. ETF 이름을 누르면 그 ETF 표로 갑니다.
      ${hidden ? `<br>비중 30위 밖에 있을 수 있어 신규 · 편출인지 알 수 없는 ${hidden}건은 뺐습니다.` : ''}
      ${other.length ? `<br>종목 코드에 영문이 든 새 상장 종목은 세지 않습니다: ${escapeHtml(other.sort().join(', '))}` : ''}
      ${skipped.length ? `<br>두 날짜의 자료가 다 있지 않아 뺀 ETF: ${escapeHtml(skipped.join(', '))}` : ''}
    </div>
  </div>`;
}

// 원본 비중 — 금액이 플러스인 행(원화예금 제외)으로 나눈다. 빠진 행(음수 현금·원화예금)은 원본처럼 0.
// kw = 저장된 비중(현금까지 넣은 값) — 모아보기가 쓴다
function _aeWeights(rows) {
  const counted = r => (r.amount || 0) > 0 && r.item_name !== '원화예금';
  const tot = rows.reduce((s, r) => s + (counted(r) ? r.amount : 0), 0);
  return rows.map(r => ({ ...r, kw: r.weight, weight: counted(r) && tot ? Math.round(r.amount / tot * 10000) / 100 : 0 }));
}

// 원본 3색 단계 — 최소·중앙값·최대 사이를 선형 보간
function _aeScale(vals) {
  const v = vals.filter(x => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return () => null;
  const lo = v[0], hi = v[v.length - 1];
  const pos = (v.length - 1) * 0.5, mid = v[Math.floor(pos)] + (v[Math.ceil(pos)] - v[Math.floor(pos)]) * (pos - Math.floor(pos));
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [c0, c1, c2] = AE_SCALE.map(rgb);
  const mix = (a, b, t) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
  return x => {
    if (x == null || !isFinite(x)) return null;
    if (hi === lo) return AE_SCALE[1];
    if (x <= mid) return mix(c0, c1, mid > lo ? (x - lo) / (mid - lo) : 1);
    return mix(c1, c2, hi > mid ? (x - mid) / (hi - mid) : 0);
  };
}

function _aeTable(code, name, cur, past) {
  const pw = Object.fromEntries(past.map(r => [r.item_code, r.weight])), part = AE_REST in pw;
  const rows = cur.map(r => {
    const p = pw[r.item_code];
    // 나머지 합계는 날마다 드는 종목이 달라 견주지 않는다 · 비교 날짜에 30위 밖이면 비중을 모른다
    if (r.item_code === AE_REST || (part && p == null)) return { ...r, past: null, diff: null, rate: null, out: r.item_code !== AE_REST };
    const has = p != null && p !== 0;   // 원본: 과거 비중 = IFERROR(VLOOKUP, 0), 증가율 = IFERROR(현재/과거−1, "신규편입")
    return { ...r, past: p ?? 0, diff: r.weight != null ? r.weight - (p ?? 0) : null,
             rate: has && r.weight != null ? r.weight / p - 1 : null, isNew: !has };
  });
  const cDiff = _aeScale(rows.map(r => r.diff)), cRate = _aeScale(rows.map(r => r.rate));
  const f2 = v => v == null ? '' : v.toFixed(2);
  const sg = v => v == null ? '' : (v > 0 ? '+' : '') + v.toFixed(2);
  const pc = v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%';
  const cell = (bg, txt) => `<td class="ae-num" ${bg ? `style="background:${bg};color:#1a1a1a"` : ''}>${txt}</td>`;
  const md = d => d.slice(5).replace('-', '/');
  const rest = cur.find(r => r.item_code === AE_REST), nTop = cur.filter(r => r.item_code !== AE_REST && !r.item_code.startsWith('KRD')).length;
  const count = rest ? `${nTop + (parseInt(rest.item_name.replace(/\D/g, ''), 10) || 0)}종목 중 상위 ${nTop}` : `${cur.length}종목`;
  return `
  <div class="card ae-card" id="ae-etf-${escAttr(code)}">
    <div class="card-header"><span class="card-title">${escapeHtml(name)}</span>
      <span class="card-sub">${escapeHtml(code)} · ${count}</span></div>
    ${!cur.length ? emptyHTML('이 날짜 구성종목 없음', '상장 전이거나 아직 수집되지 않았습니다') : `
    ${tblFold('ae-' + code, rows.length, `<div class="ae-scroll"><table class="ae-tbl">
      <thead><tr><th></th><th>종목명</th><th class="ae-num">${md(AE.cur)}</th><th class="ae-num">${md(AE.past)}</th>
        <th class="ae-num">비중차이</th><th class="ae-num">증가율</th></tr></thead>
      <tbody>${rows.map(r => {
        const stock = /^[0-9A-Z]{6}$/.test(r.item_code);
        return `<tr ${stock ? `class="stock-row" data-stock-open="${escAttr(r.item_code)}" data-stock-name="${escAttr(r.item_name || '')}" data-stock-tab="market"` : ''}>
          <td class="ae-mkt">${AE_MKT[r.mkt] || ''}</td>
          <td class="ae-name" title="${escAttr(r.item_name || '')}">${escapeHtml(r.item_name || r.item_code)}</td>
          <td class="ae-num">${f2(r.weight)}</td><td class="ae-num">${f2(r.past)}</td>
          ${cell(cDiff(r.diff), sg(r.diff))}
          ${r.isNew ? '<td class="ae-num ae-new">신규편입</td>' : r.out ? '<td class="ae-num ae-out">30위 밖</td>' : cell(cRate(r.rate), r.rate == null ? '' : pc(r.rate))}
        </tr>`;
      }).join('')}</tbody>
    </table></div>`)}`}
  </div>`;
}
