// note-book.js — 투자노트의 '미국 주식' · 'IRP' 표 (12-29). 국내 표는 watchlist.js
//
// [원본] 태린이아빠 「포트폴리오 관리샘플」의 '미장' · 'IRP' 시트 — 칸과 식 그대로
//   미장  NO · 묶음 · CODE · 종목명 · 현재가 · 선호비중 · 목표비중 · 비중 · 매입가 · 수익률 · 편입가능 · 현보유 · 편입비 · 증감(수량) · 평가액(달러) · 투자사유
//   IRP   NO · CODE · 종목명 · 시가총액 · 현재가 · 비중 변경 전 · 변경 후 · 비중 · 매입가 · 수익률 · 편입가능 · 현보유 · 편입비 · 증감 · 평가액(억) · 투자사유
//   기준가 = 순자산 ÷ 원본좌수 × 1000 · 비중 = 평가액 ÷ 순자산 · 편입가능 = 순자산 × 목표비중(IRP는 변경 후) ÷ 현재가
//   편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유 · 원화 원금은 환율로 나눠 달러로(원본 K2 = K1 ÷ 1400)
// [원본과 다른 점] 순자산 = Σ(현보유 × 현재가) + 현금으로 자동, 좌수는 입출금 때만 바뀜(국내 표와 같은 10-04 사용자 결정)
//   · 현재가는 자동(원본 미장은 손으로 적음) · 원본 IRP의 PER · 산업구분 칸은 비어 있어(#N/A) 뺌
// 데이터: note_items · note_flows · note_cash · note_nav(sql/note_books.sql), market_snapshot(kind = 'us_list' · 'kr_etf_list')
//         — 백엔드 collect_note_books.py(미국 07:50 · 09:20, IRP 16:30)
// 의존: config.js, detail.js(openFormSheet · askInput · askConfirm), watchlist.js(WL · _wlNum · _wlPct · _wlAmt · _wlCellInput · _wlRecordClose …)

const NB = { d: {}, list: {} };
const NB_BOOKS = {
  us:  { name: '미국 주식', list: 'us_list', nd: 2, w1: '선호비중', w2: '목표비중', q: '종목 이름이나 티커 (예: 엔비디아, NVDA)' },
  irp: { name: 'IRP', list: 'kr_etf_list', nd: 0, w1: '변경 전', w2: '변경 후', q: 'ETF 이름이나 코드' },
};
// 원본 '미장' 시트 메모(E24~E81) 그대로
const NB_RULES = [
  ['조건에 맞춰 10개(확장 시 20개 또는 30개) 종목 포트폴리오를 뽑아줘', [
    '1. 입력 데이터',
    '오늘자 52주 신고가 종목 리스트',
    'ETF 단위의 RS 및 변동성 조정 모멘텀 지표',
    '2. ETF 시그널 생성 (합집합 로직)',
    'RS 평균 ≥ 70이거나 변동성 모멘텀 상위인 ETF만 포함',
    '해당 ETF들의 섹터를 전부 합집합으로 만든다',
    '이 ETF들은 단지 시그널로만 사용하고 직접 편입하지 않는다',
    '3. 개별 종목 교집합 필터링',
    '위에서 도출된 ETF 섹터와 교집합이 되는',
    '오늘자 52주 신고가 종목만 후보로 인정',
    'ETF명은 종목의 테마 매핑 정보로만 사용',
    '4. 최종 필터링',
    '최근 1개월 이내 컨센서스(EPS·매출) 전망치가 상향된 종목만 최종 통과, 상향되는게 뚜렷하게 보이지 않을때도 있음',
    '컨셍동향이 안보이면 52주 신고가 종목을 골랐을때 가장 최근 실적 발표가 어닝서프 또는 가이던스를 시장에서 만족한것을 좀더 우대하는게 좋음',
    '섹터 쏠림 방지:',
    '반도체·AI / 원자재·광물 / 원전·에너지 / 클린에너지 / 방산 / 중국 테크 / 통신 등으로 분산 구성',
    '5. 출력 형식',
    '10개 코어 포트폴리오 → 20개 확장 → 30개 확장 순서로 제시',
    '표로 정리:',
    'Ticker | Company | Sector/Theme | ETF 시그널 매핑 | RS/모멘텀 근거 | 컨센 동향 코멘트',
    '마지막에 가로로 티커 리스트 제시',
    'ETF 자체는 결과 표에 포함하지 않는다',
    '5번에서 거래대금 강도가 위로 오를 룸이 있는 것을 선택한다. 거래대금 강도가 과열이면 투자하지 않는다.',
    '투자하다보면 섹터가 몰릴 수 있는데 한섹터로 40% 이상 투자하지 않는다.',
  ]],
  ['매도 및 교체방법', [
    '1. 20일선 이탈하면 정리한다.',
    '(특히 과열권에 들어갔던 피어앤그리드 오실레이터가 꺽여서 내려갈때 생기면 현금 확보용 매도를 한다.)',
    '2. 주봉상 신고가 갱신후 음봉 나오면 정리한다.',
    '3. 거래대금 강도 충분히 상승했으면 정리한다.',
    '4. 피어앤그리드 오실레이터 과매도 권에서는 20일선 이탈한다고 해도 일단 냅둬 본다.',
    '(피어앤그리드 오실레이터 과매도권은 주식을 팔기보다는 사야할 시점이기 때문)',
    '5. 보유비중이 10%에서 5% 줄이는건 최근 최고가 대비 2.5ATR 정도 대충 떨어지면 비중축소로 대응하고, 10일선 이탈시 나머지 정리',
  ]],
  ['리스크 관리 기준 특히 매도기준', [
    '1) Fear & Greed 오실레이터가 꺾이면 현금화를 우선합니다.',
    '코스피 지수나 코스닥 지수가 의미있는 10일선 또는 20일선 이탈시 현금 비중 더올림',
    '(예 과열권 10%, 이평선 이탈시 20%)',
    '2) 개별 종목',
    ' - 거래대금 강도 과열권이면 매도',
    ' - 거래대금 강도 과열권과 상관없이 10일선 이탈시 기계적으로 걍 줄이자',
    ' - 일봉이나 주봉 신고가 갱신 후 음전이면 팔자',
    ' - 섹터가 소라티노 모멘텀 등수에 없으면 단체로 삭제',
    '다만 위험관리를 하면서 가질수 있는 최대 현금 비중은',
    '→ 과거 통계상 30% 정도가 합리적',
    '3) MDD -10%~15% 도달시 더 이상 현금 비중 늘리지 않고 단계적으로 주식비중 증가 고민',
    '시장이 상승추세 200일선 이상의 경우에 주로 주식비중을 MDD -10%부터 고민',
    '시장이 하락추세 200일선 이하의 경우는 MDD -15% 부터 고민필요',
  ]],
];
const _nbMoney = (b, v) => v == null ? '—' : b === 'us' ? _wlNum(v, Math.abs(v) < 1000 ? 2 : 0) + '달러' : fmtWon(v);
const _nbQty = v => v == null ? '' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 });
const _nbSg = v => (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
const _nbNoTable = e => ['PGRST205', '42P01'].includes(e?.code);

// ── 자료 ──────────────────────────────────────────────────────────────
async function _nbList(b) {
  if (!NB.list[b]) {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', NB_BOOKS[b].list).order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    const p = data?.[0]?.payload || { rows: [] };
    NB.list[b] = { asof: p.asof, rows: p.rows, by: new Map(p.rows.map(r => [r[0], r])) };
  }
  return NB.list[b];
}

async function nbLoad(b) {
  const body = document.getElementById('wl-body');
  if (!body) return;
  if (!NB.d[b]) { document.getElementById('pb-summary').innerHTML = ''; body.innerHTML = loadingHTML('불러오는 중...'); }
  try {
    const at = t => sb.from(t).select('*').eq('book', b);
    const res = await Promise.all([at('note_items').eq('closed', false).order('id'), at('note_flows').order('flow_date').order('id'), at('note_cash').limit(1),
      at('note_nav').order('base_date', { ascending: false }).limit(1)]);
    const bad = res.find(r => r.error)?.error;
    if (bad && !_nbNoTable(bad)) throw bad;
    const [items, flows, cash, nav] = res.map(r => r.data || []);
    const d = { ready: !bad, items, flows, cash: +cash[0]?.cash || 0, nav: nav[0] || null };
    // 시가총액(IRP)과 아직 종가가 기록되지 않은 새 종목의 가격은 종목 목록에서
    if (items.length && (b === 'irp' || items.some(r => !d.nav?.detail?.[r.code]?.[1]))) await _nbList(b);
    NB.d[b] = d;
    if (WL.tab === b) nbRender(b);
  } catch (e) {
    console.error('[투자노트]', b, e);
    if (WL.tab === b && document.getElementById('wl-body')) body.innerHTML = errorHTML(`${NB_BOOKS[b].name} 표를 불러오지 못했습니다: ` + (e.message || e));
  }
}

// 원본 식 — d {items, flows, cash, nav}, list 종목 목록(Map)
function nbCompute(d, list) {
  const rows = d.items.map(r => {
    const day = d.nav?.detail?.[r.code]?.[1], ref = list?.get(r.code);
    const price = day || ref?.[2] || null, qty = +r.quantity || 0;
    return { r, price, fresh: !day && !!price, cap: ref?.[3], qty, value: price ? qty * price : 0 };
  });
  const stock = rows.reduce((s, x) => s + x.value, 0), nav = stock + d.cash;
  const units = d.flows.reduce((s, f) => s + (+f.units || 0), 0);
  rows.forEach(x => {
    const tw = x.r.target_weight, buy = +x.r.avg_price || 0;
    x.weight = nav > 0 ? x.value / nav : null;
    x.ret = x.price && buy ? (x.price - buy) / buy : null;
    x.can = tw != null && x.price && nav > 0 ? nav * tw / 100 / x.price : null;
    x.fill = x.can ? x.qty / x.can : null;
    x.delta = x.can != null ? x.can - x.qty : null;
  });
  const sum = f => rows.reduce((s, x) => s + (+f(x) || 0), 0);
  return { rows, stock, nav, units, cash: d.cash, bp: units > 0 ? nav / units * 1000 : null,
    pw: sum(x => x.r.pref_weight), tw: sum(x => x.r.target_weight), w: sum(x => x.weight) };
}
const _nbNow = b => nbCompute(NB.d[b], NB.list[b]?.by);

// ── 그리기 ────────────────────────────────────────────────────────────
function nbRender(b) {
  const body = document.getElementById('wl-body'), sum = document.getElementById('pb-summary');
  if (!body) return;
  const d = NB.d[b];
  if (!d) return;                         // 받는 중 — 다 받으면 nbLoad가 다시 부른다
  body.classList.toggle('pb-show-table', _wlView === 'table');
  if (!d.ready) {
    sum.innerHTML = '';
    body.innerHTML = emptyHTML('준비 중입니다. sql/note_books.sql을 Supabase에서 한 번 실행해야 합니다', '미국 주식과 IRP를 적어 둘 표를 만듭니다');
    return;
  }
  const k = _nbNow(b);
  sum.innerHTML = _nbSummary(b, d, k);
  body.innerHTML = (k.rows.length ? _nbBook(b, d, k) : emptyHTML('종목이 없습니다', "'+ 종목 추가'로 종목을 넣으세요")) + (b === 'us' ? _nbRules() : '');
}

function _nbSummary(b, d, k) {
  const M = v => _nbMoney(b, v), ret = k.bp != null ? k.bp / 1000 - 1 : null;
  const retS = ret != null ? `<span style="color:${chgColor(ret)}">${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(2)}%</span>` : '';
  const cell = (l, v, s = '', x = '') => `<div class="pb-kpi" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-kpi-v">${v}</div>${s ? `<div class="pb-kpi-s">${s}</div>` : ''}</div>`;
  const mc = (l, v, x = '') => `<div class="pb-ms-c" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-ms-v">${v}</div></div>`;
  const fill = k.nav > 0 ? _wlPct(k.stock / k.nav) : '—', edit = `onclick="nbEditCash('${b}')" style="cursor:pointer" title="눌러서 현금잔고 입력"`;
  const start = k.units > 0 ? '' : `<div class="pb-note">좌수가 없습니다. ${k.nav > 0
    ? `<button class="chip chip-sm" onclick="nbStart('${b}')">기준가 시작</button> 지금 순자산 ${M(k.nav)}을 원본(기준가 1,000)으로 삼습니다.`
    : "'입출금'으로 첫 입금을 기록하면 기준가가 1,000에서 시작합니다."}</div>`;
  const how = `순자산 = Σ(현보유 × 현재가) + 현금 · 기준가 = 순자산 ÷ 좌수 × 1000 · 좌수는 입출금 때만 바뀝니다${d.nav ? ` · 현재가는 ${d.nav.base_date} 종가` : ''}.`
    + (b === 'irp' ? ' 원본 메모: 한 해에 넣는 돈 가운데 900만 원까지 세액공제를 받을 수 있습니다.' : '');
  return `<div class="card pb-sum">
    <div class="pb-msum"><div class="pb-ms-top">
        <div><div class="pb-kpi-l">순자산</div><div class="pb-ms-big">${M(k.nav)}</div></div>
        <div><div class="pb-kpi-l">기준가</div><div class="pb-ms-big">${k.bp != null ? _wlNum(k.bp, 2) : '—'}</div>${retS ? `<div class="pb-kpi-s">${retS} (1,000 대비)</div>` : ''}</div></div>
      <div class="pb-ms-row nb-ms-row">${mc('주식', M(k.stock))}${mc('현금 ✎', M(k.cash), edit)}${mc('편입비', fill)}</div></div>
    <div class="pb-kpis">${cell('원본좌수', k.units > 0 ? _wlNum(k.units) : '—')}${cell('순자산', M(k.nav), `주식 ${M(k.stock)} + 현금`)}
      ${cell('기준가', k.bp != null ? _wlNum(k.bp, 2) : '—', retS ? `${retS} (1,000 대비)` : '')}${cell('주식평가액', M(k.stock))}
      ${cell('현금잔고', `<span class="pb-edit-cash">${M(k.cash)} ✎</span>`, '', edit)}${cell('편입비', fill, '주식평가액 ÷ 순자산')}</div>
    ${start}
    <div class="pb-note pb-note-f" style="color:var(--text3)">${how}</div>
    <div class="pb-fold-m">${noteFold('nb-sum-' + b, '순자산·기준가 계산', how + (k.units > 0 ? ` 지금 좌수 ${_wlNum(k.units)}.` : ''))}</div></div>`;
}

const _NB_NOTE = w2 => `편입가능 = 순자산 × ${w2} ÷ 현재가 · 편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유(+ 더 살 수량, − 줄일 수량) · 수익률 = 현재가 ÷ 매입가 − 1`;

function _nbBook(b, d, k) {
  const B = NB_BOOKS[b], us = b === 'us', nd = B.nd;
  const ed = (x, f, txt, l, c = '') => `<td class="pb-ed${c}" data-nb-edit="${f}" data-nb-id="${x.r.id}" title="${l} — 눌러서 입력">${txt}</td>`;
  const n = (v, dd = 0, t = '') => `<td class="ae-num"${t ? ` title="${escAttr(t)}"` : ''}>${_wlNum(v, dd)}</td>`;
  const sg = (v, f) => v == null || !isFinite(v) ? '<td></td>' : `<td class="ae-num" style="color:${chgColor(v)}">${f(v)}</td>`;
  const pc = v => v != null ? +v + '%' : '', px = x => x.fresh ? `새로 넣은 종목 — ${NB.list[b]?.asof || '마지막'} 종가. 다음 기록 때 바뀝니다` : '';
  const body = k.rows.map((x, i) => `<tr><td class="ae-num">${i + 1}</td><td class="pb-name" title="${escAttr(x.r.name || '')}">${escapeHtml(x.r.name || x.r.code)}</td><td style="color:var(--text3)">${escapeHtml(x.r.code)}</td>
      ${us ? ed(x, 'bucket', escapeHtml(x.r.bucket || ''), '묶음', ' nb-l') : n(x.cap)}${n(x.price, nd, px(x))}
      ${ed(x, 'pref_weight', pc(x.r.pref_weight), B.w1 + '(%)')}${ed(x, 'target_weight', pc(x.r.target_weight), B.w2 + '(%)')}<td class="ae-num">${_wlPct(x.weight, 1)}</td>
      ${ed(x, 'avg_price', x.r.avg_price ? _wlNum(+x.r.avg_price, nd) : '', '매입가')}${sg(x.ret, _nbSg)}${n(x.can)}${ed(x, 'quantity', x.qty ? _nbQty(x.qty) : '', '현보유(수량)')}
      <td class="ae-num">${_wlPct(x.fill, 0)}</td>${sg(x.delta == null ? null : Math.round(x.delta), v => (v > 0 ? '+' : '') + _wlNum(v))}
      ${us ? n(x.value || null) : n(x.value ? x.value / 1e8 : null, 2)}${ed(x, 'reason', escapeHtml(x.r.reason || ''), '투자사유', ' nb-l nb-why')}
      <td><button class="pb-del" title="표에서 빼기" aria-label="${escAttr((x.r.name || x.r.code) + ' 빼기')}" onclick="nbRemove('${b}',${x.r.id})">×</button></td></tr>`).join('');
  const h = s => `<th class="ae-num">${s}</th>`;
  const note = _NB_NOTE(B.w2) + (d.nav ? ` · 현재가는 ${d.nav.base_date} 종가입니다.` : '.');
  return `
  <div class="pb-view-bar"><span>종목 ${k.rows.length}개 · 눌러서 입력</span><button type="button" id="pb-view-btn" class="pb-view-btn" onclick="wlPhoneView()">${_wlViewLabel()}</button></div>
  ${_nbCards(b, k)}
  <div class="card pb-tblcard" style="margin-bottom:1rem"><div class="table-wrap pb-wrap"><table class="pb-tbl nb-tbl">
    <thead><tr class="pb-grp"><th colspan="5"></th><th colspan="3">포트</th><th colspan="7">편입</th><th colspan="2"></th></tr>
      <tr><th class="ae-num">NO</th><th class="pb-name">종목명</th><th>CODE</th>${us ? '<th>묶음</th>' : h('시가총액(억)')}${h(us ? '현재가(달러)' : '현재가')}${h(B.w1)}${h(B.w2)}${h('비중')}
        ${h('매입가')}${h('수익률')}${h('편입가능')}${h('현보유')}${h('편입비')}${h('증감(수량)')}${h(us ? '평가액(달러)' : '평가액(억)')}<th>투자사유</th><th></th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr class="pb-total"><td></td><td class="pb-name">합계</td><td colspan="3"></td><td class="ae-num">${k.pw.toFixed(1)}%</td><td class="ae-num">${k.tw.toFixed(1)}%</td><td class="ae-num">${_wlPct(k.w, 1)}</td>
      <td colspan="6"></td><td class="ae-num">${us ? _wlNum(k.stock) : _wlNum(k.stock / 1e8, 2)}</td><td colspan="2"></td></tr></tfoot></table></div>
    <div class="pb-note pb-note-f" style="padding:6px 12px 8px;color:var(--text3)">${note}</div>
    <div class="pb-fold-m">${noteFold('nb-tbl-' + b, '표 계산', note)}</div></div>`;
}

function _nbCards(b, k) {
  const B = NB_BOOKS[b], c = (v, s) => `<span style="color:${chgColor(v)}">${s}</span>`;
  return `<div class="card pb-cards">${k.rows.map(x => {
    const dl = x.delta == null ? 0 : Math.round(x.delta), nm = x.r.name || x.r.code;
    return `<div class="pb-crow pb-crow-ed" onclick="nbEditSheet('${b}',${x.r.id},this)" aria-label="${escAttr(nm + ' 입력')}">
      <div class="pb-cl"><span class="pb-c-name">${escapeHtml(nm)}<span class="pb-c-mkt">${[x.r.code, x.r.bucket].filter(Boolean).map(escapeHtml).join(' · ')}</span></span>
        <span class="pb-c-px">${x.price ? _wlNum(x.price, B.nd) : '—'}${x.ret != null ? c(x.ret, _nbSg(x.ret)) : ''}</span></div>
      <div class="pb-cl"><span>${x.qty ? `보유 ${_nbQty(x.qty)}주` : '보유 없음'} · 비중 ${_wlPct(x.weight, 1) || '—'} / ${b === 'us' ? '목표' : B.w2} ${x.r.target_weight != null ? +x.r.target_weight + '%' : '—'}</span>
        <span>${dl ? `목표까지 ${c(dl, (dl > 0 ? '+' : '') + _wlNum(dl) + '주')}` : ''}</span></div>
      ${x.r.reason ? `<div class="pb-cl"><span>${escapeHtml(x.r.reason)}</span></div>` : ''}</div>`;
  }).join('')}
    <div class="pb-crow pb-c-total"><div class="pb-cl"><span>합계</span><span>평가액 ${_nbMoney(b, k.stock)}</span></div>
      <div class="pb-cl"><span>${B.w1} ${k.pw.toFixed(1)}% · ${B.w2} ${k.tw.toFixed(1)}%</span><span>비중 ${_wlPct(k.w, 1) || '—'}</span></div></div></div>`;
}

const _nbRules = () => `<div class="card pb-rules-card${_wlRulesOpen() ? ' open' : ''}" style="margin-top:1rem"><div class="card-header"><span class="card-title">운용 규칙</span><span class="card-sub">원본 메모 그대로</span></div>
  <div class="pb-rules">${_wlRulesText(NB_RULES)}</div>${_wlRulesBtn(NB_RULES.length)}</div>`;

// ── 입력 ──────────────────────────────────────────────────────────────
document.addEventListener('click', e => {
  const td = e.target.closest('td[data-nb-edit]');
  if (!td || td.querySelector('input')) return;
  const b = WL.tab, id = +td.dataset.nbId, f = td.dataset.nbEdit, r = NB.d[b]?.items.find(x => x.id === id);
  if (r) _wlCellInput(td, r[f], f === 'bucket' || f === 'reason', v => nbSave(b, id, { [f]: v }), () => nbRender(b));
});

// 글자 → 저장 값. 빈칸 = 없음, 숫자가 아니거나 0보다 작으면 NaN. IRP 수량은 정수
function _nbParse(b, f, raw) {
  const t = String(raw ?? '').trim();
  if (f === 'bucket' || f === 'reason') return t || null;
  if (t === '') return null;
  const v = Number(t.replace(/[,\s%]/g, ''));
  return !isFinite(v) || v < 0 ? NaN : f === 'quantity' && b === 'irp' ? Math.round(v) : v;
}

async function nbSave(b, id, vals) {
  const r = NB.d[b].items.find(x => x.id === id);
  if (!r) return;
  const upd = {};
  for (const [f, raw] of Object.entries(vals)) {
    const v = _nbParse(b, f, raw);
    if (Number.isNaN(v)) { toast('숫자만 넣을 수 있어요', 'error'); nbRender(b); return; }
    if ((r[f] ?? null) !== v) upd[f] = v;
  }
  if (!Object.keys(upd).length) { nbRender(b); return; }
  let closed = false;
  try {
    if ('quantity' in upd) {
      const prev = +r.quantity || 0, now = upd.quantity || 0;
      if (prev <= 0 && now > 0) upd.opened_at = r.opened_at || kstToday();
      if (prev > 0 && now <= 0) {
        const nd = NB_BOOKS[b].nd, px = _nbNow(b).rows.find(x => x.r === r)?.price, buy = +r.avg_price || 0;
        const sell = await askInput({ title: `${r.name || r.code} 현보유 ${_nbQty(prev)}주를 0으로 바꿉니다`, text: '전량 매도했으면 청산으로 기록해 두세요. 나중에 복기를 적을 수 있습니다.',
          label: `매도가(${b === 'us' ? '달러' : '원'})`, value: px ? _wlNum(px, nd) : '', num: true, ok: '청산으로 기록', alt: { label: '기록 없이 수량만 0으로', value: '' },
          check: s => _wlAmt(s) > 0 ? '' : '매도가를 숫자로 넣어 주세요', hint: s => buy && _wlAmt(s) > 0 ? `매입가 ${_wlNum(buy, nd)} 대비 ${fmtPct((_wlAmt(s) / buy - 1) * 100)}` : '' });
        if (sell === null) { nbRender(b); toast('저장하지 않았습니다', 'info'); return; }
        if (sell) {
          await _wlRecordClose({ stock_code: r.code, corp_name: r.name, id: null, avg_price: buy || null, opened_at: r.opened_at }, prev, _wlAmt(sell), b);
          upd.closed = closed = true;
        }
        upd.opened_at = null;
      }
    }
    await sbMust(sb.from('note_items').update({ ...upd, updated_at: new Date().toISOString() }).eq('id', id));
  } catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
  if (closed) loadWatchlist(); else nbLoad(b);          // 청산했으면 청산 기록까지 새로(그 안에서 이 표도)
}

function nbEditSheet(b, id, opener) {
  const x = _nbNow(b).rows.find(z => z.r.id === id);
  if (!x) return;
  const { r } = x, B = NB_BOOKS[b];
  const fld = (f, l, hint = '', mode = 'decimal') => `<label class="pb-f"><span class="pb-f-l">${l}${hint ? `<small>${hint}</small>` : ''}</span>
      <input class="form-input pb-f-in" data-f="${f}" type="text" ${mode ? `inputmode="${mode}"` : ''} autocomplete="off" value="${escAttr(r[f] == null ? '' : String(r[f]))}"></label>`;
  const sh = openFormSheet(`${r.name || r.code} 입력`, `
    <div class="pb-f-grid">${fld('quantity', '현보유(주)', x.can ? `편입가능 ${_wlNum(x.can)}주` : '')}${fld('avg_price', `매입가${b === 'us' ? '(달러)' : ''}`, x.price ? `현재가 ${_wlNum(x.price, B.nd)}` : '')}
      ${fld('target_weight', B.w2 + '(%)', x.weight != null ? `지금 비중 ${_wlPct(x.weight, 1)}` : '')}${fld('pref_weight', B.w1 + '(%)')}
      ${b === 'us' ? fld('bucket', '묶음', '', '') : ''}${fld('reason', '투자사유', '', '')}</div>
    <div class="pb-f-err" role="alert"></div>
    <div class="pb-f-acts"><button type="button" class="btn pb-f-del">표에서 빼기</button><button type="button" class="btn btn-primary pb-f-save">저장</button></div>`, opener);
  const err = sh.querySelector('.pb-f-err');
  const save = () => {
    const vals = {};
    for (const el of sh.querySelectorAll('[data-f]')) {
      vals[el.dataset.f] = el.value;
      if (Number.isNaN(_nbParse(b, el.dataset.f, el.value))) { err.textContent = '숫자만 넣을 수 있어요'; el.focus(); return; }
    }
    closeActSheet();
    nbSave(b, id, vals);
  };
  sh.querySelector('.pb-f-save').onclick = save;
  sh.querySelector('.pb-f-del').onclick = () => { closeActSheet(); nbRemove(b, id); };
  sh.querySelectorAll('.pb-f-in').forEach(el => {
    el.addEventListener('input', () => { err.textContent = ''; });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  });
}

async function nbRemove(b, id) {
  const r = NB.d[b].items.find(x => x.id === id);
  if (!r || !(await askConfirm({ title: `${r.name || r.code} 종목을 표에서 뺄까요?`, ok: '빼기', danger: true,
    text: +r.quantity > 0 ? `현보유 ${_nbQty(r.quantity)}주가 있습니다. 이대로 빼면 청산 기록은 남지 않습니다.` : '넣어 둔 비중과 투자사유도 함께 지워집니다.' }))) return;
  try { await sbMust(sb.from('note_items').delete().eq('id', id)); } catch (e) { toast('빼지 못했습니다: ' + e.message, 'error'); }
  nbLoad(b);
}

// ── 현금 · 좌수 ────────────────────────────────────────────────────────
const _nbSetCash = (b, v) => sbMust(sb.from('note_cash').upsert({ book: b, cash: b === 'us' ? Math.round(v * 100) / 100 : Math.round(v), updated_at: new Date().toISOString() }, { onConflict: 'book' }));

async function nbEditCash(b) {
  const raw = await askInput({ title: '현금잔고', text: '사고팔 때 현금도 함께 고쳐야 기준가가 맞습니다.\n입금·출금은 여기 말고 ‘입출금’에 기록하세요(좌수가 바뀝니다).',
    label: `금액(${b === 'us' ? '달러' : '원'})`, value: _wlNum(NB.d[b].cash, b === 'us' ? 2 : 0), num: true, ok: '저장', check: s => isFinite(_wlAmt(s)) ? '' : '숫자를 넣어 주세요' });
  if (raw === null) return;
  try { await _nbSetCash(b, _wlAmt(raw)); } catch (e) { toast('현금 저장 실패: ' + (e.message || e), 'error'); }
  nbLoad(b);
}

async function nbStart(b) {
  const k = _nbNow(b);
  if (k.units > 0 || !(k.nav > 0)) return;
  if (!(await askConfirm({ title: '기준가를 1,000에서 시작할까요?', rows: [['원본(지금 순자산)', _nbMoney(b, k.nav)], ['좌수', _wlNum(k.nav)]], text: '현금은 바뀌지 않습니다.', ok: '시작' }))) return;
  try { await sbMust(sb.from('note_flows').insert({ book: b, flow_date: kstToday(), amount: k.nav, units: k.nav, price: 1000, memo: '기준가 시작(그때 순자산)' })); }
  catch (e) { toast('저장 실패: ' + e.message, 'error'); }
  nbLoad(b);
}

async function nbFlow(b) {
  if (!NB.d[b]?.ready) { toast('sql/note_books.sql을 먼저 실행해야 합니다', 'error'); return; }
  closeModal('m-flow');
  const k = _nbNow(b), us = b === 'us';
  let fx = null;
  if (us) fx = (await sb.from('macro_data').select('usd_krw').not('usd_krw', 'is', null).order('base_date', { ascending: false }).limit(1)).data?.[0]?.usd_krw;
  const ov = document.createElement('div');
  ov.id = 'm-flow';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal" style="width:520px;max-width:95vw;max-height:90vh;overflow-y:auto">
      <div class="modal-header"><span class="modal-title">${NB_BOOKS[b].name} 입출금</span><button class="modal-close" onclick="closeModal('m-flow')">×</button></div>
      <div style="padding:1.1rem;display:flex;flex-direction:column;gap:10px">
        <div style="${_wlFs};color:var(--text2);line-height:1.6">지금 기준가 <b style="color:var(--text1)">${k.bp != null ? _wlNum(k.bp, 2) : '1,000 (시작)'}</b> · 좌수 ${_wlNum(k.units)} · 순자산 ${_nbMoney(b, k.nav)}<br>입금하면 지금 기준가로 좌수가 늘고 현금잔고에 더해집니다(출금은 반대).</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <input type="date" id="fl-date" class="form-input" aria-label="날짜" value="${kstToday()}" style="width:150px">
          <select id="fl-kind" class="form-select" aria-label="입금 · 출금" style="width:90px"><option value="1">입금</option><option value="-1">출금</option></select>
          ${us ? '<select id="fl-cur" class="form-select" aria-label="통화" style="width:90px" onchange="nbFlowHint()"><option value="usd">달러</option><option value="krw">원</option></select>' : ''}
          <input type="text" id="fl-amt" class="form-input" inputmode="decimal" placeholder="금액" oninput="nbFlowHint()" style="flex:1;min-width:120px">
        </div>
        ${us ? `<label id="fl-fx-row" style="display:none;align-items:center;gap:8px;${_wlFs};color:var(--text2)">환율(원) <input type="text" id="fl-fx" class="form-input" inputmode="decimal" value="${fx ? _wlNum(fx, 1) : ''}" oninput="nbFlowHint()" style="width:110px"><span id="fl-hint"></span></label>` : ''}
        <input type="text" id="fl-memo" class="form-input" placeholder="메모(선택)">
        <div class="pb-f-err" id="fl-err" role="alert"></div>
        <div style="display:flex;justify-content:flex-end;gap:6px"><button class="btn" onclick="closeModal('m-flow')">취소</button><button class="btn btn-primary" onclick="nbSaveFlow('${b}')">기록</button></div>
        ${NB.d[b].flows.length ? `<div class="table-wrap"><table class="pb-mini"><thead><tr><th>날짜</th><th class="ae-num">금액</th><th class="ae-num">기준가</th><th class="ae-num">좌수 변화</th><th>메모</th></tr></thead><tbody>
          ${NB.d[b].flows.slice().reverse().map(f => `<tr><td>${f.flow_date}</td><td class="ae-num" style="color:${chgColor(f.amount)}">${_nbMoney(b, +f.amount)}</td><td class="ae-num">${_wlNum(+f.price, 2)}</td>
            <td class="ae-num">${_wlNum(+f.units)}</td><td>${escapeHtml([f.fx ? `환율 ${_wlNum(+f.fx, 1)}` : '', f.memo].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>` : ''}
      </div></div>`;
  openModalEl(ov);
}

// 입금 창의 값 → {amt(그 표의 돈), fx} — 원으로 넣으면 환율로 나눠 달러로
function _nbFlowAmt() {
  const g = id => document.getElementById(id)?.value, krw = g('fl-cur') === 'krw', fx = krw ? _wlAmt(g('fl-fx')) : null;
  return { amt: krw ? _wlAmt(g('fl-amt')) / fx : _wlAmt(g('fl-amt')), fx };
}
function nbFlowHint() {
  const row = document.getElementById('fl-fx-row');
  document.getElementById('fl-err').textContent = '';
  if (!row) return;
  const { amt, fx } = _nbFlowAmt();
  row.style.display = document.getElementById('fl-cur').value === 'krw' ? 'flex' : 'none';
  document.getElementById('fl-hint').textContent = fx > 0 && amt > 0 ? `= ${_wlNum(amt, 2)}달러` : '';
}

async function nbSaveFlow(b) {
  const k = _nbNow(b), { amt: raw, fx } = _nbFlowAmt(), g = id => document.getElementById(id);
  const v = b === 'us' ? Math.round(raw * 100) / 100 : Math.round(raw), amt = v * Number(g('fl-kind').value);
  const bad = fx !== null && !(fx > 0) ? '환율을 숫자로 넣어 주세요' : !isFinite(v) || !(v > 0) ? '금액을 숫자로 넣어 주세요' : amt < 0 && v > k.nav ? `출금이 순자산(${_nbMoney(b, k.nav)})보다 큽니다` : '';
  g('fl-err').textContent = bad;
  if (bad) { g('fl-amt').focus(); return; }
  const price = k.units > 0 && k.bp ? k.bp : 1000;            // 좌수가 없으면 이 입금이 원본(기준가 1,000)
  try {
    await sbMust(sb.from('note_flows').insert({ book: b, flow_date: g('fl-date').value || kstToday(), amount: amt, units: amt / (price / 1000), price: Math.round(price * 10000) / 10000,
      fx, memo: g('fl-memo').value.trim() || null }));
    await _nbSetCash(b, NB.d[b].cash + amt);
  } catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); return; }
  closeModal('m-flow');
  nbLoad(b);
}

// ── 종목 추가 ──────────────────────────────────────────────────────────
function nbAdd(b) {
  if (!NB.d[b]?.ready) { toast('sql/note_books.sql을 먼저 실행해야 합니다', 'error'); return; }
  closeModal('m-watchlist');
  const ov = document.createElement('div');
  ov.id = 'm-watchlist';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal" style="width:480px;max-width:95vw;max-height:90vh;overflow-y:auto">
      <div class="modal-header"><span class="modal-title">${NB_BOOKS[b].name} 종목 추가</span><button class="modal-close" onclick="closeModal('m-watchlist')">×</button></div>
      <div style="padding:1.1rem;display:flex;flex-direction:column;gap:10px">
        <input type="text" id="wl-q" class="form-input" placeholder="${NB_BOOKS[b].q}" autocomplete="off" oninput="nbSearch('${b}',this.value)"><div id="wl-results"></div></div></div>`;
  openModalEl(ov);
  document.getElementById('wl-q').focus();
  _nbList(b).then(() => nbSearch(b, document.getElementById('wl-q')?.value)).catch(() => {});
}

// 코드가 같은 것 → 코드가 그 글자로 시작 → 이름이 그 글자로 시작 → 이름에 들어 있음
function nbFind(rows, q, max = 12) {
  const s = q.trim().toUpperCase().replace(/[.\-]/g, '/').replace(/\s+/g, ' '), nm = q.trim().toUpperCase();
  if (!s) return [];
  const hit = [[], [], [], []];
  for (const r of rows) {
    const n = r[1].toUpperCase(), i = r[0] === s ? 0 : r[0].startsWith(s) ? 1 : n.startsWith(nm) ? 2 : n.includes(nm) ? 3 : -1;
    if (i >= 0) hit[i].push(r);
  }
  hit[1].sort((a, c) => a[0].length - c[0].length);
  return hit.flat().slice(0, max);
}

async function nbSearch(b, q) {
  const el = document.getElementById('wl-results');
  if (!el) return;
  if (!(q || '').trim()) { el.innerHTML = ''; return; }
  const msg = t => { el.innerHTML = `<div style="${_wlFs};color:var(--text2)">${t}</div>`; };
  if (!NB.list[b]) { msg('종목 목록을 받는 중입니다'); return; }
  const have = new Set(NB.d[b].items.map(r => r.code)), found = nbFind(NB.list[b].rows, q);
  if (!found.length) { msg('찾는 종목이 없습니다'); return; }
  el.innerHTML = found.map(([c, n, p]) => `<div class="pb-sr"><span>${escapeHtml(n)} <span style="color:var(--text2)">${escapeHtml(c)}${p ? ' · ' + _wlNum(p, NB_BOOKS[b].nd) : ''}</span></span>
      ${have.has(c) ? '<span style="color:var(--text2)">표에 있음</span>' : `<button class="chip chip-sm" onclick="nbAddItem('${b}','${escJsStr(c)}','${escJsStr(n)}')">추가</button>`}</div>`).join('');
}

// 새로 넣거나, 청산해 둔 종목이면 다시 담기
async function nbAddItem(b, code, name) {
  try {
    await sbMust(sb.from('note_items').upsert({ book: b, code, name, closed: false, updated_at: new Date().toISOString() }, { onConflict: 'book,code' }));
    closeModal('m-watchlist');
    toast(`${name} 추가`, 'success');
  } catch (e) { toast('추가 실패: ' + (e.message || e), 'error'); return; }
  nbLoad(b);
}
