/**
 * taerin-picks.js — 오늘의 시황 '지켜볼 종목' (12-26 이름·모양을 저녁 마감 글 그림과 같게. 옛 이름 '오늘의 아이디어')
 *
 * 첫 화면 = A와 B를 함께(12-27 사용자 결정). 원저자가 고른 종목이 10-28은 A, 12-23은 B에서 나와 A만 먼저 보이면 놓친다
 * 두 목록은 원본에서도 따로 쓰는 것이라 섞지 않고 칸을 나눈다 — 둘 다 드는 종목은 양쪽에 나오고 몇 개인지 B 머리에 적는다
 *   A 주도 업종   = 주도 업종 ∧ 수급 빈집 ∧ (오른 종목 중 거래대금 상위 100 ∨ 컨센 상향 ∨ 250일 신고가 ∨ 신고가 군집)
 *   B 힘이 센 종목 = RS 70 이상 ∧ 그날 기관·외국인 매수 상위 150 ∧ 수급 빈집
 *   C 많이 산 종목 = 외국인 금액 · 기관 시총 대비 · 기관 금액 각 상위 50, 오른 종목 중 거래대금 상위 100 (12-27)
 *     목록과 차례는 원본 그대로(lead_flags.br · tvr = 목록 안 순위)이고, 목록을 섞지 않고 하나씩 본다.
 *     수급이 낮은 것만 먼저 보이고 '전체 보기'로 목록을 다 본다 — 원본은 거르지 않고 종목마다 수급 차트를 연다
 *   D 주가 흐름 = 매수 상위 150 목록 셋마다 표 다섯 (12-27). 원본 「한국 개별종목 상대강도」의 표 그대로
 *     백엔드 stock_momentum.py · stock_tables.py가 저녁 · 다음 날 아침에 적는다(market_snapshot kind 'stock_mom')
 *       mom 꾸준히 오른 20 | pull 오르다 눌린 30(Pullback Rebound) | align 정배열 | vol 한 주 변동 폭 30 | pair 짝과 벌어진 30(Pair Divergence)
 *   A·B·C는 시가총액 상위 1,400종목(우선주·리츠 포함 순위) 안에서만 고른다 — 원본이 보는 범위(lead_flags.u14, 12-26)
 *   빈집 = 수급 위치 P25 미만(config.js flowIsEmpty), 판정은 config.js taerinEval — 기업분석 표 후보 열과 같다.
 * A는 종목 자체에 이유가 있는 것(거래대금·전망·신고가)을 위에, '업종에 신고가가 여럿'뿐인 것을 아래 칸에 둔다.
 * 원자료: getFlowVerdicts()(수급 칸·lead_flags — 백엔드 collect_flow_empty·collect_leading, 평일 18:50)
 *         + 기업 이름(_msCompanies, investment.js) + 시세(INV.allMarketRows — 등락률, 늦게 오면 다시 그림)
 *
 * 의존: sb, escapeHtml, escAttr, chgColor, chgStr, secNameHTML, flowGauge, flowGaugeTip, noteFold, rsNum, RS_MEAN, buyListWho,
 *       taerinEval, getFlowVerdicts, flowPos, flowPosBar (config.js), _msCompanies·_skelList·invSum (investment.js)
 */

// ── 상태 네임스페이스 (window._* 금지 규약) ─────────────────────────────────
const TP = {
  rows:   null,   // 후보 [{code, name, te, gg, gauge, sec, f}]
  date:   null,   // 판정일
  lists:  null,   // 많이 산 종목의 원자료 [{…, br, tvr}] — 목록에 든 종목만
  ready:  true,   // false = 판정 자료가 비어 있는 날(후보 0개와 다르다)
  mom:    null,   // 주가 흐름 {days, span, list_date, top: {f|c|a: [날마다 상위 20 코드]}, pull·align·vol·pair: {f|c|a: 표}}
  names:  null,   // 종목 이름 — D의 목록은 판정 자료에 없는 종목도 있을 수 있다
  filter: 'AB',   // AB 고른 종목(주도 업종 + 힘이 센 종목) | C 많이 산 종목 | D 주가 흐름
  view:   'mom',  // D의 표 — mom | pull | align | vol | pair
  src:    'f',    // C의 목록 — f 외국인 금액 | c 기관 시총 대비 | a 기관 금액 | t 거래대금
  msrc:   'f',    // D의 목록 — f | c | a
  whole:  false,  // C에서 목록 전체를 보나(false = 수급이 낮은 것만)
  more:   {},     // 전부 보기 — 목록마다 따로 {A, B, C}
};
const _TP_SHOW = 6;           // 칸마다 기본으로 보이는 종목 수(그림과 같음)
// C의 목록 — [단추, 설명, 순위 읽기]
const _TP_LISTS = {
  f: ['외국인', '외국인이 산 금액 상위 50', f => f.br?.f],
  c: ['기관 시총 대비', '기관이 시가총액에 비해 많이 산 상위 50', f => f.br?.c],
  a: ['기관 금액', '기관이 산 금액 상위 50', f => f.br?.a],
  t: ['거래대금', '오른 종목 중 거래대금 상위 100', f => f.tvr],
};
// D의 목록 — 매수 상위 150 셋
const _TP_MOM = { f: ['외국인', '외국인이 산 금액 상위 150'], c: ['기관 시총 대비', '기관이 시가총액에 비해 많이 산 상위 150'], a: ['기관 금액', '기관이 산 금액 상위 150'] };
// D의 표 — [단추, 단추 설명, 목록 줄 끝에 붙는 말]
const _TP_VIEWS = {
  mom:   ['꾸준함', '덜 흔들리면서 오른 차례', n => `꾸준히 오른 ${n}개`],
  pull:  ['눌림', '코스피보다 힘이 센데 최근 고점에서 내려온 종목', n => `오르다 눌린 ${n}개`],
  align: ['정배열', '짧은 이동평균이 긴 이동평균보다 차례로 위에 있는 종목', n => `정배열 ${n}개`],
  vol:   ['변동 폭', '이번 주 고가와 저가의 차이가 큰 종목', n => `이번 주 많이 움직인 ${n}개`],
  pair:  ['짝 차이', '늘 비슷하게 움직이던 두 종목의 가격 차이가 벌어진 것', n => `짝과 벌어진 ${n}개`],
};
const _TP_OWN = ['cons', 'nh', 'tvu'];   // 종목 자체의 이유
// 이유 이름 — [하나일 때, 둘 이상일 때]
const _TP_WHY = { cons: ['실적 전망 상향', '전망 상향'], nh: ['250일 신고가', '신고가'], tvu: ['거래대금 상위', '거래대금'],
                  cl: ['업종에 신고가 여럿', '업종 신고가'], tv: ['거래대금 상위', '거래대금'], nb: ['순매수 상위', '순매수'] };

async function loadTaerinPicks() {
  const el = document.getElementById('tp-body');
  if (!el) return;
  try {
    const [fv, comp, mom] = await Promise.all([getFlowVerdicts(), _msCompanies(), _tpMomentum()]);
    if (!fv) { el.innerHTML = _tpMsg('수급 판정이 아직 없습니다 (평일 18:50 갱신)'); return; }
    const secOf = Object.fromEntries((fv.sectors || []).map(s => [s.mid_code, s]));
    const rows = [], lists = [];
    let judged = 0;
    for (const v of Object.values(fv.byCode)) {
      const te = taerinEval(v.flow_gauge, v.lead_flags, v.flow_pctl);
      if (te) judged++;
      const f = v.lead_flags || {}, inList = f.u14 !== false && (f.br || f.tvr);
      if (!(te?.a || te?.b || inList)) continue;
      const r = _tpRow(v, te, comp, secOf);
      if (te?.a || te?.b) rows.push(r);
      if (inList) lists.push(r);
    }
    TP.rows = rows;
    TP.lists = lists;
    TP.mom = mom && {
      ...mom,
      rows: Object.fromEntries([...new Set([
        ...Object.values(mom.top).flatMap(t => t[t.length - 1]),
        ...['pull', 'align', 'vol'].flatMap(k => Object.values(mom[k] || {}).flatMap(t => t.map(r => r[0]))),
        ...Object.values(mom.pair || {}).flatMap(t => t.flatMap(r => [r[0], r[1]]))])]
        .map(c => [c, _tpRow(fv.byCode[c] || { stock_code: c }, null, comp, secOf)])),
    };
    TP.ready = judged > 0;
    TP.date = fv.date;
    renderTaerinPicks();
  } catch (e) {
    console.warn('[지켜볼 종목]', e);
    el.innerHTML = _tpMsg('지켜볼 종목을 불러오지 못했습니다');
  }
}

const _tpRow = (v, te, comp, secOf) => {
  const f = v.lead_flags || {}, mid = f.mid || comp?.[v.stock_code]?.wics_code?.slice(0, 5);   // 갓 상장해 수급 판정이 없는 종목은 회사 표의 업종
  return {
    code: v.stock_code, name: comp?.[v.stock_code]?.name || v.stock_code,
    te, f, gauge: v.flow_gauge, gg: v.flow_gauge ? flowGauge(v.flow_gauge) : null,
    sec: secOf[mid] || null,
    below10w: !!(f.sv?.w10 && f.sv.w_c && f.sv.w_c < f.sv.w10),   // 10주 평균 아래
  };
};

/** 주가 흐름의 표 다섯 — 없거나 못 받으면 null(다른 목록은 그대로 보인다) */
async function _tpMomentum() {
  try {
    const { data, error } = await sb.from('market_snapshot').select('payload')
      .eq('kind', 'stock_mom').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    return data?.[0]?.payload || null;
  } catch (e) { console.warn('[주가 흐름]', e); return null; }
}

const _tpMsg = msg =>
  `<div style="padding:1.5rem 1rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">${escapeHtml(msg)}</div>`;

function setTpFilter(f) {
  TP.filter = f;
  TP.more = {};
  renderTaerinPicks();
}

function setTpList(k) {
  TP.src = k;
  TP.more = {};
  renderTaerinPicks();
}

function setTpMom(k) {
  TP.msrc = k;
  TP.more = {};
  renderTaerinPicks();
}

function setTpView(k) {
  TP.view = k;
  TP.more = {};
  renderTaerinPicks();
}

function toggleTpWhole() {
  TP.whole = !TP.whole;
  TP.more = {};
  renderTaerinPicks();
}

function toggleTpMore(k) {
  TP.more[k] = !TP.more[k];
  renderTaerinPicks();
}

const _tpRs = (x, y) => (y.f.rs ?? 0) - (x.f.rs ?? 0);
/** 이유 글 — 하나면 풀어 쓰고, 둘 이상이면 짧은 말로 두 개까지 */
function _tpWhy(keys) {
  return keys.length === 1 ? _TP_WHY[keys[0]][0] : keys.slice(0, 2).map(k => _TP_WHY[k][1]).join('·');
}
const _tpKeys = r => [..._TP_OWN, 'cl'].filter(k => r.te.extra.includes(k));

/** 접는 설명 — 지금 보고 있는 표의 기준만 */
const _tpRule = k => {
  const b = t => `<b style="color:var(--text1)">${t}</b>`, base = '매수 상위 150종목 가운데 ';
  return {
    AB: `시가총액 상위 1,400종목 안에서만 고릅니다.<br>
      ${b('주도 업종')} = 6개월 흐름과 기관·외국인 매수가 모두 상위인 업종 안에서, 수급 위치가 최근 60거래일 하위 25%인 종목입니다.
      그중 오른 종목 가운데 거래대금 상위 100, 실적 전망 상향, 250일 신고가, 같은 업종에 신고가 3개 이상 가운데 하나라도 맞아야 합니다.
      이유가 많은 차례, 같으면 코스피보다 힘이 센 차례입니다.<br>
      ${b('힘이 센 종목')} = RS 70 이상이면서 기관이나 외국인 매수가 상위 150이고, 수급 위치가 하위 25%인 종목입니다. RS가 높은 차례입니다. 매수 목록은 하루 늦게 나와 보통 전 거래일 값입니다.<br>
      두 가지는 기업 분석 표의 후보 A·B와 같은 판정입니다.`,
    C: `시가총액 상위 1,400종목 안에서 매수나 거래대금이 많은 차례입니다. 기관은 사모펀드, 투자신탁, 연기금을 합친 순위이고, '기관 시총 대비'는 산 금액을 시가총액으로 나눠 봅니다.
      P는 최근 60거래일 안에서 수급의 위치입니다(0이 가장 낮고 100이 가장 높음). 처음에는 하위 25%만 보이고 '전체 보기'를 누르면 목록이 다 나옵니다. 종목을 누르면 수급 차트를 볼 수 있습니다.`,
    mom: `${base}덜 흔들리면서 오른 차례로 20개입니다. 하루 수익률의 평균을 표준편차로 나눈 값을 3개월, 6개월, 1년으로 재서 평균합니다.
      상장한 지 1년이 안 된 종목은 빠집니다. 업종 옆의 '새로 듦'과 '며칠째'는 이 20개에 이어서 든 거래일 수이고, 열흘 내내 든 종목에는 적지 않습니다. 이미 많이 오른 종목이 많아 수급 위치와 함께 보세요.`,
    pull: `${base}RS 65 이상인 것을 점수가 높은 차례로 30개까지 보입니다. 점수는 RS 45%, 최근 20일 고점에서 내려온 폭 20%(10%일 때 가장 높음),
      60일선과의 거리 15%(2% 위일 때 가장 높음), RSI 15%(55보다 낮을수록 높음), 한 주 변동 폭 5%(작을수록 높음)입니다. 한 주 변동 폭이 상위 5%인 종목은 뺍니다.
      업종 옆에 '보다 싸짐'이 붙은 것은 '짝 차이' 목록에도 있는 종목입니다. 다시 오른다는 뜻은 아닙니다.`,
    align: `정배열은 20일선, 65일선, 130일선, 260일선이 위에서부터 차례로 놓인 상태입니다(4주, 13주, 26주, 52주). 이어진 거래일이 긴 차례, 같으면 선 사이가 넓은 차례입니다.
      상장한 지 얼마 안 된 종목은 상장 전 종가를 0으로 보고 셉니다. 그래서 오르지 않았어도 상장 첫날부터 목록에 들 수 있습니다.`,
    vol: `${base}이번 주 고가와 저가의 차이를 종가로 나눈 값이 큰 30개입니다. 크게 오른 종목과 크게 내린 종목이 함께 나오고, 이번 주에 상장한 종목은 첫날 폭 때문에 위에 옵니다.`,
    pair: `짝은 같은 매수 상위 150종목 안에서 최근 1년 하루 등락이 가장 비슷한 종목입니다(상관 0.6 이상). 두 종목의 가격 차이가 최근 60일 평균에서 표준편차의 2배 넘게 벌어진 것을
      많이 벌어진 차례로 보입니다. '싸짐'과 '비싸짐'은 짝과 견준 평소 가격 차이에 비해서입니다. 차이가 다시 좁혀진다는 뜻은 아닙니다.`,
  }[k];
};

function renderTaerinPicks() {
  const el = document.getElementById('tp-body');
  if (!el || !TP.rows) return;
  document.querySelectorAll('[data-tp-filter]').forEach(b => b.classList.toggle('active', b.dataset.tpFilter === TP.filter));   // 다른 화면에 다녀와도 단추와 내용이 같게
  const mkt = {};
  (INV.allMarketRows || []).forEach(r => { mkt[r.stock_code] = r; });
  const A = TP.rows.filter(r => r.te.a), B = TP.rows.filter(r => r.te.b), isC = TP.filter === 'C', isD = TP.filter === 'D';
  if (typeof invSum === 'function') invSum('tp', { label: '지켜볼 종목', to: 'tp-card',   // 둘 다 드는 종목은 한 번만 센다
    html: TP.rows.length ? `<span class="nw"><b>${TP.rows.length}</b>개</span>` : `<span class="inv-sum-none">${TP.ready ? '없음' : '판정 전'}</span>` });

  const [, srcTxt, rankOf] = _TP_LISTS[TP.src];
  const full = isC ? TP.lists.filter(r => rankOf(r.f)).sort((x, y) => rankOf(x.f) - rankOf(y.f)) : null;
  const mTab = isD ? TP.mom?.top[TP.msrc] || [] : null;   // 날마다 상위 20 — 마지막 줄이 오늘
  const vTab = isD && TP.view !== 'mom' ? TP.mom?.[TP.view]?.[TP.msrc] || [] : null;   // 눌린 · 정배열 · 변동 · 짝 — 줄마다 [코드, …]
  const list = isD ? (vTab ? vTab.map(r => r[0]) : mTab[mTab.length - 1] || []).map(c => TP.mom.rows[c]) : !isC ? TP.rows : TP.whole ? full : full.filter(r => r.te?.empty);
  const sub = document.getElementById('tp-sub');
  if (sub) sub.hidden = isC || isD;   // C·D는 목록 단추 아래 줄이 대신한다
  const cnt = document.getElementById('tp-count');
  if (cnt) {
    // 판정일은 페이지 기준일과 같으면 숨김(syncAsOf) — 개수만 남는다
    const at = isD && TP.mom ? TP.mom.date : TP.date;
    cnt.innerHTML = (list.length ? `${list.length}개` : '') + (at
      ? `<span data-asof="${escAttr(at)}" class="tp-date"> ${escapeHtml(at)} 판정</span>` : '');
    syncAsOf(cnt.lastElementChild || undefined);
  }
  if (!list.length && !full?.length && !(isD && TP.mom)) { el.innerHTML = _tpMsg(isD ? '순위를 불러오지 못했습니다' : TP.ready ? '조건에 맞는 종목이 없습니다' : '오늘은 수급 판정 자료가 아직 없습니다'); return; }

  const open = r => `data-stock-open="${r.code}" data-stock-name="${escAttr(r.name)}" data-stock-tab="market" title="${escAttr(r.gg ? flowGaugeTip(r.gauge, r.gg) : '')}"`;
  const chg = r => { const c = mkt[r.code]?.price_change_rate;
    return `<span class="tp-chg" style="color:${c != null ? chgColor(c) : 'var(--text3)'}">${c != null ? chgStr(c) : '—'}</span>`; };
  const rowHTML = (r, why) => `<div class="stock-row tp-row" ${open(r)}><span class="tp-nm">${escapeHtml(r.name)}</span>`
    + `<span class="tp-why">${why}</span>${chg(r)}</div>`;
  const line = (r, ...why) => rowHTML(r, [r.sec ? secNameHTML(r.sec.name) : '',
    ...[...why, r.below10w ? '10주 평균 아래' : ''].map(w => w && `<span class="nw">${escapeHtml(w)}</span>`)].filter(Boolean).join(', '));
  const cut = (a, k, n = _TP_SHOW) => TP.more[k] ? a : a.slice(0, n);
  const moreBtn = (k, n) => n > 0 ? `<div class="tp-more"><button class="chip chip-sm" onclick="toggleTpMore('${k}')">${TP.more[k] ? '접기' : `전부 보기 (+${n})`}</button></div>` : '';

  // 매수 목록은 판정일보다 하루 앞선 날이 많아 날짜를 붙인다
  const whenOf = (d, at) => d && d !== at ? ` <span class="nw">(${+d.slice(5, 7)}/${+d.slice(8, 10)} 기준)</span>` : '';
  const chips = (o, now, fn) => `<div class="tp-srcs">${Object.entries(o).map(([k, [nm, tip]]) =>
    `<button class="chip chip-sm${k === now ? ' active' : ''}" onclick="${fn}('${k}')" title="${escAttr(tip)}">${nm}</button>`).join('')}</div>`;
  const pos = (r, more = '') => { const p = flowPos(r.gauge);
    return `<span class="tp-sec">${r.sec ? secNameHTML(r.sec.name) : ''}${more}</span><span class="tp-pos">수급 ${p ? `${flowPosBar(p)} P${Math.floor(p.p)}` : '—'}</span>`; };
  const head = (nm, n, note) => `<div class="tp-hd"><b class="nw">${nm} ${n}개</b>${note ? `<span>${note}</span>` : ''}</div>`;
  const none = '<div class="tp-none">오늘은 맞는 종목이 없습니다</div>';
  let html;
  if (isD) {
    const at = i => list[i], fact = (r, left, right) => rowHTML(r, `<span class="tp-sec">${left}</span><span class="tp-pos">${right}</span>`);
    const secOf = r => r.sec ? secNameHTML(r.sec.name) : '';
    const two = rows => rows.length ? `<div class="tp-two">${cut(rows, 'D', _TP_SHOW * 2).join('')}</div>` + moreBtn('D', rows.length - _TP_SHOW * 2)
      : _tpMsg('이 목록에는 맞는 종목이 없습니다');
    // 업종 옆 말 = 상위 20에 며칠째 이어서 드나(원본 표는 날마다 20칸을 나란히 둔다)
    const n = mTab.length;
    const run = c => { let i = n - 1; while (i >= 0 && mTab[i].includes(c)) i--; return n - 1 - i; };
    const daysIn = c => { const k = run(c); return k === n ? '' : `, <span class="nw">${k === 1 ? '새로 듦' : `${k}일째`}</span>`; };   // 내내 들어 있는 종목이 대부분이라 그때는 적지 않는다
    let body;
    if (TP.view === 'mom') body = two(list.map(r => rowHTML(r, pos(r, daysIn(r.code)))));
    else if (TP.view === 'pull') {
      // 짝과 벌어진 표에서 '싸진 쪽'으로도 나오는 종목은 짝을 함께 적는다(원본의 두 표를 겹친 표)
      const twin = Object.fromEntries((TP.mom.pair?.[TP.msrc] || []).filter(p => p[3] < 0).map(p => [p[0], TP.mom.rows[p[1]].name]));
      body = two(vTab.map(([c, , down], i) => fact(at(i), secOf(at(i)) + (twin[c] ? `, <span class="nw">${escapeHtml(twin[c])}보다 싸짐</span>` : ''),
        down >= 0.05 ? `고점보다 ${down.toFixed(1)}% 낮음` : '20일 고점')));
    } else if (TP.view === 'align') {
      const cap = TP.mom.span - 259;   // 260일선이 있는 날수 — 여기까지만 셀 수 있다
      const run = k => k >= cap ? `${cap}일 넘게` : `${k}일째`;
      const full = vTab.map((r, i) => r[1] ? fact(at(i), secOf(at(i)), run(r[1])) : '').filter(Boolean);
      const part = vTab.map((r, i) => r[1] ? '' : fact(at(i), secOf(at(i)), run(r[2]))).filter(Boolean);
      const col = (nm, rows, note, k) => `<div>${head(nm, rows.length, note)}${rows.length ? cut(rows, k).join('') : none}${moreBtn(k, rows.length - _TP_SHOW)}</div>`;
      body = `<div class="tp-two tp-ab">${col('완전 정배열', full, '종가 &gt; 20 &gt; 65 &gt; 130 &gt; 260일선', 'A')}${col('이평 정배열', part, '종가만 20일선 아래', 'B')}</div>`;
    } else if (TP.view === 'vol') body = two(vTab.map((r, i) => fact(at(i), secOf(at(i)), `한 주 폭 ${r[1].toFixed(1)}%`)));
    else body = two(vTab.map((r, i) => fact(at(i), `짝 <span class="nw">${escapeHtml(TP.mom.rows[r[1]].name)}</span>`, r[3] < 0 ? '짝보다 싸짐' : '짝보다 비싸짐')));
    html = `<div class="tp-pick">${chips(_TP_VIEWS, TP.view, 'setTpView')}${chips(_TP_MOM, TP.msrc, 'setTpMom')}
      <span class="tp-src-t">${_TP_MOM[TP.msrc][1]}${whenOf(TP.mom.list_date, TP.mom.date)} 중 <span class="nw">${_TP_VIEWS[TP.view][2](list.length)}</span></span></div>` + body;
  } else if (!isC) {
    const own = A.filter(r => _TP_OWN.some(k => r.te.extra.includes(k)))
      .sort((x, y) => y.te.extra.length - x.te.extra.length || _tpRs(x, y));
    const grp = A.filter(r => !own.includes(r)).sort((x, y) => x.below10w - y.below10w || _tpRs(x, y));
    const bySec = {};
    grp.forEach(r => { const n = r.sec?.name || '기타'; bySec[n] = (bySec[n] || 0) + 1; });
    const top = Object.entries(bySec).sort((x, y) => y[1] - x[1]).slice(0, 2);
    const colA = head('주도 업종', A.length)
      + cut(own, 'A').map(r => line(r, _tpWhy(_tpKeys(r)))).join('')
      + (grp.length ? `<div class="tp-gh"><b class="nw">업종에 신고가가 여럿 ${grp.length}개</b><span>${top.map(([n, c]) => `${secNameHTML(n)}\u00a0${c}`).join(', ')}</span></div>`
        + `<div class="tp-grid">${cut(grp, 'A').map(r => `<div class="stock-row tp-g" ${open(r)}><span class="tp-gn">${escapeHtml(r.name)}</span>${chg(r)}</div>`).join('')}</div>` : '')
      + (A.length ? '' : none)
      + moreBtn('A', Math.max(own.length - _TP_SHOW, 0) + Math.max(grp.length - _TP_SHOW, 0));
    // 두 칸으로 나란히 놓이는 폭(아래 CSS의 48em과 같은 기준)이면 B를 A 칸 높이만큼 채운다
    const wide = el.clientWidth >= 48 * parseFloat(getComputedStyle(el).fontSize);
    const nB = wide ? Math.max(_TP_SHOW, Math.min(own.length, _TP_SHOW) + (grp.length ? 1 + Math.ceil(Math.min(grp.length, _TP_SHOW) / 2) : 0)) : _TP_SHOW;
    const both = B.filter(r => r.te.a).length;
    const colB = head('힘이 센 종목', B.length, both ? `${both}개는 주도 업종에도 있음` : '')
      + cut(B.sort(_tpRs), 'B', nB).map(r => line(r, `RS\u00a0${rsNum(r.f.rs)}`,
        r.f.bl ? `${buyListWho(r.f.bl)} 매수` : _tpWhy(['tv', 'nb'].filter(k => r.f[k])))).join('')
      + (B.length ? '' : none) + moreBtn('B', B.length - nB);
    html = `<div class="tp-two tp-ab"><div>${colA}</div><div>${colB}</div></div>`;
  } else {
    // 목록 단추 + 한 줄(무엇을 몇 개)
    const when = whenOf(TP.src !== 't' ? full.find(r => r.f.br?.d)?.f.br.d : null, TP.date);
    html = `<div class="tp-pick">${chips(_TP_LISTS, TP.src, 'setTpList')}
      <span class="tp-src-t">${srcTxt}${when}${TP.whole ? '' : ` 중 <span class="nw">수급이 낮은 곳</span>`}</span>
      <button class="chip chip-sm" onclick="toggleTpWhole()">${TP.whole ? '낮은 곳만' : '전체 보기'}</button></div>`
      + (list.length ? `<div class="tp-two">${cut(list, 'C', _TP_SHOW * 2).map(r => rowHTML(r, pos(r))).join('')}</div>` + moreBtn('C', list.length - _TP_SHOW * 2)
        : _tpMsg('이 목록에는 수급이 낮은 종목이 없습니다'));
  }
  el.innerHTML = html
    + `<div style="padding:7px 12px;border-top:1px solid var(--border)">${noteFold('tp-rule', '고르는 기준 · 매수 추천이 아닙니다',
      _tpRule(isD ? TP.view : TP.filter) + (list.some(r => r?.f.rsm != null) && TP.filter !== 'C' && !(isD && TP.view !== 'pull') ? ` ${RS_MEAN}.` : ''))}
    </div>`;
}
