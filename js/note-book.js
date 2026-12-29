// note-book.js — 투자노트의 '미국 주식' · 'IRP' 표. 국내 표는 watchlist.js
//
// [원본] 태린이아빠 「포트폴리오 관리샘플」의 '미장' · 'IRP' 시트 — 보이는 칸 · 순서 · 식 · 표시 자릿수까지 그대로.
//   🔴 12-29 사용자: "마음대로 하지말고 원본하고 항상 똑같이해" — 편해 보인다는 이유로 원본과 다르게 바꾸지 말 것
//   미장  원금(K1) ÷ 1400 = 원본좌수(L3) · 순자산(L4)은 직접 적음, 적기 전에는 원본좌수 · 현재가(F)도 직접 적음
//   IRP   원본좌수(U3) · 순자산(U4) 직접 적음 · 종목명 · 시가총액 · 현재가는 ETF 목록에서
//   기준가 = 순자산 ÷ 원본좌수 × 1000 · 주식평가액 = 평가액 합 · 현금잔고 = 순자산 − 주식평가액 · 편입비 = 주식평가액 ÷ 순자산
//   비중 = 평가액 ÷ 순자산 · 매입가는 적기 전까지 현재가 · 편입가능 = 순자산 × 목표비중(IRP는 변경후) ÷ 현재가
//   편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유 · 평가액 = 현보유 × 현재가
//   원본 IRP의 평가액 합계(Z9)는 #REF!라 주식평가액 · 현금잔고 · 편입비도 #REF!, BM대비는 #DIV/0! → '—'
//   원본 IRP의 현보유 합계(W9)는 종목 아래 빈 줄(24~38행)을 더해 늘 '-' · 코드 · 주요생산제품 · PER 칸은 원본에서 숨긴 칸
// 원본에 없는 것: 종목 찾기(적는 것을 돕는 창), 전량 매도 때 청산 기록(10-04 사용자 결정), 줄 빼기 단추, 휴대폰 카드
// 저장(sql/note_books.sql): note_items 종목 줄 · note_flows 원금 한 줄(amount = 적은 금액, units = 원본좌수)
//   · note_nav nav = 적은 순자산, detail = {종목: [수량, 현재가]} — 미국은 사람이, IRP는 백엔드 collect_note_books.py(16:30)가 적는다
// 의존: config.js, detail.js(openFormSheet · askInput · askConfirm), watchlist.js(WL · _wlNum · _wlAmt · _wlCellInput · _wlRecordClose …)

const NB = { d: {}, list: {} };
const NB_FX = 1400;               // 원본 K2 = K1 ÷ 1400
const NB_BOOKS = {
  us:  { name: '미국 주식', list: 'us_list', nd: 2, w1: '선호비중', w2: '목표비중', q: '종목 이름이나 티커 (예: 엔비디아, NVDA)' },
  irp: { name: 'IRP', list: 'kr_etf_list', nd: 0, w1: '변경전', w2: '변경후', q: 'ETF 이름이나 코드' },
};
// 원본 '미장' 시트 메모(E24~E81) 그대로
const NB_RULES = [
  ['조건에 맞춰 10개(확장 시 20개 또는 30개) 종목 포트폴리오를 뽑아줘:', [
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
    '🚫 ETF 자체는 결과 표에 포함하지 않는다',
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
const NB_IRP_MEMO = '1년 불입중에 공제 받을수 있는 한도가 900이라서 900기준으로 만듬';   // 원본 IRP U1
const _nbNoTable = e => ['PGRST205', '42P01'].includes(e?.code);

// ── 원본 칸의 표시 형식 ────────────────────────────────────────────────
const _nbOk = v => v != null && isFinite(v);
const _nbC = (v, d = 0) => _nbOk(v) ? Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '';   // #,##0
const _nbD = (v, d = 0) => _nbOk(v) ? +v === 0 ? '-' : _nbC(v, d) : '';                                  // 0은 '-'
const _nbI = v => _nbOk(v) ? v < 0 ? `(${Math.round(-v)})` : String(Math.round(v)) : '';                 // 0_);(0)
const _nbCP = v => _nbOk(v) ? v < 0 ? `(${_nbC(-v)})` : _nbC(v) : '—';                                   // #,##0_);(#,##0)
const _nbP = (v, d = 1) => _nbOk(v) ? (v * 100).toFixed(d) + '%' : '';
const _nbW = v => v == null ? '' : _nbP(v / 100);                                                        // 적은 비중(%)

// ── 자료 ──────────────────────────────────────────────────────────────
async function _nbList(b) {
  if (!NB.list[b]) {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', NB_BOOKS[b].list).order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    const rows = data?.[0]?.payload?.rows || [];
    NB.list[b] = { rows, by: new Map(rows.map(r => [r[0], r])) };
  }
  return NB.list[b];
}

async function nbLoad(b) {
  const body = document.getElementById('wl-body');
  if (!body) return;
  if (!NB.d[b]) { document.getElementById('pb-summary').innerHTML = ''; body.innerHTML = loadingHTML('불러오는 중...'); }
  try {
    const at = (t, c = '*') => sb.from(t).select(c).eq('book', b), last = q => q.order('base_date', { ascending: false }).limit(1);
    const res = await Promise.all([at('note_items').eq('closed', false).order('id'), at('note_flows').order('id').limit(1),
      last(at('note_nav', 'base_date,nav').not('nav', 'is', null)), last(at('note_nav', 'base_date,detail').not('detail', 'is', null))]);
    const bad = res.find(r => r.error)?.error;
    if (bad && !_nbNoTable(bad)) throw bad;
    const [items, fund, nav, px] = res.map(r => r.data || []);
    if (b === 'irp' && items.length) await _nbList(b);
    NB.d[b] = { ready: !bad, items, fund: fund[0] || null, nav: nav[0]?.nav ?? null, detail: px[0]?.detail || {}, pxDate: px[0]?.base_date };
    if (WL.tab === b) nbRender(b);
  } catch (e) {
    console.error('[투자노트]', b, e);
    if (WL.tab === b && document.getElementById('wl-body')) body.innerHTML = errorHTML(`${NB_BOOKS[b].name} 표를 불러오지 못했습니다: ` + (e.message || e));
  }
}

// 원본 식 — d {items, fund, nav, detail}, list 종목 목록(Map, IRP만). 원본에서 오류가 나는 자리는 null
function nbCompute(b, d, list) {
  const irp = b === 'irp', units = d.fund ? +d.fund.units : null, nav = d.nav != null ? +d.nav : units;
  const div = (a, z) => a != null && z ? a / z : null;
  const rows = d.items.map((r, i) => {
    const ref = irp ? list?.get(r.code) : null;
    const price = +(d.detail?.[r.code]?.[1] ?? ref?.[2] ?? 0) || null, qty = +r.quantity || 0;
    const x = { r, price, cap: ref?.[3], qty, no: irp ? Math.max(1, i - 1) : i + 1, buy: +r.avg_price || price, value: qty * (price || 0) };
    x.weight = div(x.value, nav);
    x.ret = price ? div(price - x.buy, x.buy) : null;
    x.can = nav == null ? null : div(nav * (+r.target_weight || 0) / 100, price);
    x.fill = div(qty, x.can);
    x.delta = x.can != null ? x.can - qty : null;
    return x;
  });
  const sum = f => rows.reduce((s, x) => s + (+f(x) || 0), 0), total = sum(x => x.value), stock = irp ? null : total;
  return { rows, units, nav, bp: div(nav, units) != null ? nav / units * 1000 : null, stock,
    cash: stock != null && nav != null ? nav - stock : null, fill: div(stock, nav),
    pw: sum(x => x.r.pref_weight) / 100, tw: sum(x => x.r.target_weight) / 100, w: sum(x => x.weight), qty: irp ? 0 : sum(x => x.qty) };
}
const _nbNow = b => nbCompute(b, NB.d[b], NB.list[b]?.by);

// 원본의 보이는 칸 차례대로 — [머리글 윗줄, 머리글, 값, {ed 적는 칸, t 글자 칸, sum · sum2 위 합계 두 줄}]
function nbCols(b) {
  const us = b === 'us', B = NB_BOOKS[b];
  const w1 = ['', B.w1, x => _nbW(x.r.pref_weight), { ed: 'pref_weight', sum: k => _nbP(k.pw), sum2: us ? null : k => _nbP(k.pw) }];
  const w2 = ['', B.w2, x => _nbW(x.r.target_weight), { ed: 'target_weight', sum: k => _nbP(k.tw), sum2: k => _nbP(k.tw) }];
  const head = us
    ? [['', 'NO', x => x.no], ['', 'NO', x => x.r.bucket || '', { ed: 'bucket', t: 1 }], ['', 'CODE', x => x.r.code, { t: 1 }], ['', '종목명', x => x.r.name || x.r.code, { name: 1, t: 1 }],
      ['주가', '현재가', x => _nbD(x.price, 2), { ed: 'price' }]]
    : [['', 'NO', x => x.no], ['', 'NO', x => x.no], ['', 'CODE', x => 'A' + x.r.code, { t: 1 }], ['', '시장', () => '', { t: 1 }], ['', '산업구분', () => '', { t: 1 }],
      ['', '종목명', x => x.r.name || x.r.code, { name: 1, t: 1 }], ['현재가', '시가총액', x => _nbD(x.cap)], ['주가', '현재가', x => _nbD(x.price)]];
  return [...head, w1, w2, ['보유', '비중(%)', x => _nbP(x.weight), { sum: k => _nbP(k.w), sum2: k => _nbP(k.w) }],
    ['편입', '매입가', x => x.buy ? String(Math.round(x.buy)) : '', { ed: 'avg_price' }], ['편입', '수익률', x => _nbP(x.ret), { sg: x => x.ret }],
    ['', '편입가능', x => _nbI(x.can)], ['', '현보유', x => _nbI(x.qty), { ed: 'quantity', sum: k => _nbD(k.qty) }], ['', '편입비(%)', x => _nbP(x.fill, 0)],
    ['', '증감(수량)', x => _nbI(x.delta), { sg: x => Math.round(x.delta) }],
    ['평가액', us ? '달러' : '(억)', x => _nbC(us ? x.value : x.value / 1e8), { sum: k => us ? _nbC(k.stock) : '—' }],
    ['', '투자사유', x => x.r.reason || '', { ed: 'reason', t: 1, why: 1 }]];
}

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
  body.innerHTML = (k.rows.length ? _nbBook(b, k) : emptyHTML('종목이 없습니다', "'+ 종목 추가'로 종목을 넣으세요")) + (b === 'us' ? _nbRules() : '');
}

function _nbSummary(b, d, k) {
  const us = b === 'us', none = '—', C = v => _nbOk(v) ? _nbC(v) : none;
  const on = (fn, t) => `onclick="${fn}('${b}')" style="cursor:pointer" title="눌러서 ${t} 입력"`;
  const cell = (l, v, s = '', x = '') => `<div class="pb-kpi" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-kpi-v">${v}</div>${s ? `<div class="pb-kpi-s">${s}</div>` : ''}</div>`;
  const mc = (l, v, x = '') => `<div class="pb-ms-c" ${x}><div class="pb-kpi-l">${l}</div><div class="pb-ms-v">${v}</div></div>`;
  const ret = k.bp != null ? (k.bp - 1000) / 1000 : null, bp = k.bp != null ? k.bp.toFixed(2) : none;
  const retS = ret != null ? `<span style="color:${chgColor(ret)}">${_nbP(ret, 2)}</span>` : '';
  const fund = us ? ['원금(원)', d.fund ? String(+d.fund.amount) : none] : ['원본좌수', C(k.units)], fOn = on('nbEditFund', us ? '원금' : '원본좌수'), nOn = on('nbEditNav', '순자산');
  const how = us
    ? `원본좌수 = 원금 ÷ ${_nbC(NB_FX)} · 기준가 = 순자산 ÷ 원본좌수 × 1000 · 현금잔고 = 순자산 − 주식평가액 · 편입비 = 주식평가액 ÷ 순자산 · 원금 · 순자산 · 현재가는 직접 적습니다(순자산은 적기 전까지 원본좌수).`
    : `기준가 = 순자산 ÷ 원본좌수 × 1000 · 원본좌수 · 순자산은 직접 적습니다(순자산은 적기 전까지 원본좌수) · 주식평가액 · 현금잔고 · 편입비 · BM대비는 원본 식이 오류라 값이 없습니다${d.pxDate ? ` · 현재가는 ${d.pxDate} 종가` : ''}.`;
  return `<div class="card pb-sum">
    <div class="pb-msum"><div class="pb-ms-top">
        <div ${nOn}><div class="pb-kpi-l">순자산 ✎</div><div class="pb-ms-big">${C(k.nav)}</div></div>
        <div><div class="pb-kpi-l">기준가</div><div class="pb-ms-big">${bp}</div>${retS || !us ? `<div class="pb-kpi-s">${retS}${us ? '' : ` BM대비 ${none}`}</div>` : ''}</div></div>
      <div class="pb-ms-row nb-ms-row">${mc(fund[0] + ' ✎', fund[1], fOn)}${us ? mc('원본좌수', C(k.units)) : ''}${mc('주식평가액', _nbCP(k.stock))}${mc('현금잔고', _nbCP(k.cash))}${mc('편입비', _nbP(k.fill) || none)}</div></div>
    <div class="pb-kpis">${cell(fund[0], `<span class="pb-edit-cash">${fund[1]} ✎</span>`, '', fOn)}${us ? cell('원본좌수', C(k.units)) : ''}
      ${cell('순자산', `<span class="pb-edit-cash">${C(k.nav)} ✎</span>`, '', nOn)}${cell('기준가', bp, retS)}${us ? '' : cell('BM대비', none)}
      ${cell('주식평가액', _nbCP(k.stock))}${cell('현금잔고', _nbCP(k.cash))}${cell('편입비', _nbP(k.fill) || none)}</div>
    ${us ? '' : `<div class="pb-note">${escapeHtml(NB_IRP_MEMO)}</div>`}
    <div class="pb-note pb-note-f" style="color:var(--text3)">${how}</div>
    <div class="pb-fold-m">${noteFold('nb-sum-' + b, '계산 방법', how)}</div></div>`;
}

const _NB_NOTE = w2 => `비중 = 평가액 ÷ 순자산 · 편입가능 = 순자산 × ${w2} ÷ 현재가 · 편입비 = 현보유 ÷ 편입가능 · 증감 = 편입가능 − 현보유 · 매입가는 적기 전까지 현재가입니다.`;

function _nbBook(b, k) {
  const cols = nbCols(b), note = _NB_NOTE(NB_BOOKS[b].w2);
  const cls = (o, x) => [o?.name ? 'pb-name' : '', o?.t || o?.name ? '' : 'ae-num', x && o?.ed ? 'pb-ed' : '', x && o?.ed && o.t ? 'nb-l' : '', x && o?.why ? 'nb-why' : ''].filter(Boolean).join(' ');
  const td = (x, [, h, f, o]) => `<td class="${cls(o, x)}"${o?.ed ? ` data-nb-edit="${o.ed}" data-nb-id="${x.r.id}" title="${h} — 눌러서 입력"` : o?.name ? ` title="${escAttr(f(x))}"` : ''}${o?.sg ? ` style="color:${chgColor(o.sg(x))}"` : ''}>${escapeHtml(String(f(x)))}</td>`;
  const total = key => `<tr class="pb-total">${cols.map(c => `<td class="${cls(c[3])}">${c[3]?.[key] ? c[3][key](k) : ''}</td>`).join('')}<td></td></tr>`;
  return `
  <div class="pb-view-bar"><span>종목 ${k.rows.length}개 · 눌러서 입력</span><button type="button" id="pb-view-btn" class="pb-view-btn" onclick="wlPhoneView()">${_wlViewLabel()}</button></div>
  ${_nbCards(b, k)}
  <div class="card pb-tblcard" style="margin-bottom:1rem"><div class="table-wrap pb-wrap"><table class="pb-tbl nb-tbl">
    <thead><tr class="pb-grp">${cols.map(c => `<th>${c[0]}</th>`).join('')}<th></th></tr><tr>${cols.map(c => `<th class="${cls(c[3])}">${c[1]}</th>`).join('')}<th></th></tr></thead>
    <tbody>${total('sum')}${total('sum2')}${k.rows.map(x => `<tr>${cols.map(c => td(x, c)).join('')}
      <td><button class="pb-del" title="표에서 빼기" aria-label="${escAttr((x.r.name || x.r.code) + ' 빼기')}" onclick="nbRemove('${b}',${x.r.id})">×</button></td></tr>`).join('')}</tbody></table></div>
    <div class="pb-note pb-note-f" style="padding:6px 12px 8px;color:var(--text3)">${note}</div>
    <div class="pb-fold-m">${noteFold('nb-tbl-' + b, '표 계산', note)}</div></div>`;
}

function _nbCards(b, k) {
  const B = NB_BOOKS[b], us = b === 'us', c = (v, s) => `<span style="color:${chgColor(v)}">${s}</span>`;
  return `<div class="card pb-cards">${k.rows.map(x => {
    const nm = x.r.name || x.r.code;
    return `<div class="pb-crow pb-crow-ed" onclick="nbEditSheet('${b}',${x.r.id},this)" aria-label="${escAttr(nm + ' 입력')}">
      <div class="pb-cl"><span class="pb-c-name">${escapeHtml(nm)}<span class="pb-c-mkt">${[us ? x.r.code : 'A' + x.r.code, x.r.bucket].filter(Boolean).map(escapeHtml).join(' · ')}</span></span>
        <span class="pb-c-px">${_nbD(x.price, B.nd) || '현재가 —'}${x.ret != null ? c(x.ret, _nbP(x.ret)) : ''}</span></div>
      <div class="pb-cl"><span>현보유 ${_nbI(x.qty)} · 비중 ${_nbP(x.weight) || '—'} / ${B.w2} ${_nbW(x.r.target_weight) || '—'}</span><span>${x.delta != null ? `증감 ${c(Math.round(x.delta), _nbI(x.delta))}` : ''}</span></div>
      ${x.r.reason ? `<div class="pb-cl"><span>${escapeHtml(x.r.reason)}</span></div>` : ''}</div>`;
  }).join('')}
    <div class="pb-crow pb-c-total"><div class="pb-cl"><span>합계</span><span>${us ? `평가액 ${_nbC(k.stock)}` : ''}</span></div>
      <div class="pb-cl"><span>${B.w1} ${_nbP(k.pw)} · ${B.w2} ${_nbP(k.tw)}</span><span>비중 ${_nbP(k.w)}</span></div></div></div>`;
}

const _nbRules = () => `<div class="card pb-rules-card${_wlRulesOpen() ? ' open' : ''}" style="margin-top:1rem"><div class="card-header"><span class="card-title">운용 규칙</span><span class="card-sub">원본 메모 그대로</span></div>
  <div class="pb-rules">${_wlRulesText(NB_RULES)}</div>${_wlRulesBtn(NB_RULES.length)}</div>`;

// ── 입력 ──────────────────────────────────────────────────────────────
const _nbText = f => f === 'bucket' || f === 'reason';
const _nbVal = (b, r, f) => f === 'price' ? NB.d[b].detail[r.code]?.[1] ?? null : r[f] ?? null;      // 지금 적혀 있는 값

document.addEventListener('click', e => {
  const td = e.target.closest('td[data-nb-edit]');
  if (!td || td.querySelector('input')) return;
  const b = WL.tab, id = +td.dataset.nbId, f = td.dataset.nbEdit, r = NB.d[b]?.items.find(x => x.id === id);
  if (r) _wlCellInput(td, _nbVal(b, r, f), _nbText(f), v => nbSave(b, id, { [f]: v }), () => nbRender(b));
});

// 글자 → 저장 값. 빈칸 = 없음, 숫자가 아니거나 0보다 작으면 NaN
function _nbParse(f, raw) {
  const t = String(raw ?? '').trim();
  if (t === '') return null;
  if (_nbText(f)) return t;
  const v = Number(t.replace(/[,\s%]/g, ''));
  return !isFinite(v) || v < 0 ? NaN : v;
}

const _nbPut = (b, row) => sbMust(sb.from('note_nav').upsert({ book: b, base_date: kstToday(), ...row, updated_at: new Date().toISOString() }, { onConflict: 'book,base_date' }));

async function nbSave(b, id, vals) {
  const d = NB.d[b], r = d.items.find(x => x.id === id);
  if (!r) return;
  const upd = {};
  for (const [f, raw] of Object.entries(vals)) {
    const v = _nbParse(f, raw);
    if (Number.isNaN(v)) { toast('숫자만 넣을 수 있어요', 'error'); nbRender(b); return; }
    if (_nbVal(b, r, f) !== v) upd[f] = v;
  }
  if (!Object.keys(upd).length) { nbRender(b); return; }
  let closed = false;
  try {
    if ('price' in upd) {                                  // 미국 현재가 — 그날 적은 값으로
      const detail = { ...d.detail, [r.code]: [+r.quantity || 0, upd.price] };
      delete upd.price;
      await _nbPut(b, { detail });
      d.detail = detail;
    }
    if ('quantity' in upd) {
      const prev = +r.quantity || 0, now = upd.quantity || 0;
      if (prev <= 0 && now > 0) upd.opened_at = r.opened_at || kstToday();
      if (prev > 0 && now <= 0) {
        const nd = NB_BOOKS[b].nd, px = _nbNow(b).rows.find(x => x.r === r)?.price, buy = +r.avg_price || 0;
        const sell = await askInput({ title: `${r.name || r.code} 현보유 ${_nbC(prev, prev % 1 ? 2 : 0)}주를 0으로 바꿉니다`, text: '전량 매도했으면 청산으로 기록해 두세요. 나중에 복기를 적을 수 있습니다.',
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
    if (Object.keys(upd).length) await sbMust(sb.from('note_items').update({ ...upd, updated_at: new Date().toISOString() }).eq('id', id));
  } catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
  if (closed) loadWatchlist(); else nbLoad(b);          // 청산했으면 청산 기록까지 새로(그 안에서 이 표도)
}

function nbEditSheet(b, id, opener) {
  const x = _nbNow(b).rows.find(z => z.r.id === id);
  if (!x) return;
  const { r } = x, B = NB_BOOKS[b], us = b === 'us';
  const fld = (f, l, hint = '') => `<label class="pb-f"><span class="pb-f-l">${l}${hint ? `<small>${hint}</small>` : ''}</span>
      <input class="form-input pb-f-in" data-f="${f}" type="text" ${_nbText(f) ? '' : 'inputmode="decimal"'} autocomplete="off" value="${escAttr(String(_nbVal(b, r, f) ?? ''))}"></label>`;
  const sh = openFormSheet(`${r.name || r.code} 입력`, `
    <div class="pb-f-grid">${us ? fld('price', '현재가') : ''}${fld('avg_price', '매입가', x.price ? `현재가 ${_nbD(x.price, B.nd)}` : '')}${fld('quantity', '현보유', x.can ? `편입가능 ${_nbI(x.can)}` : '')}
      ${fld('target_weight', B.w2 + '(%)', x.weight != null ? `지금 비중 ${_nbP(x.weight)}` : '')}${fld('pref_weight', B.w1 + '(%)')}
      ${us ? fld('bucket', 'NO(묶음)') : ''}${fld('reason', '투자사유')}</div>
    <div class="pb-f-err" role="alert"></div>
    <div class="pb-f-acts"><button type="button" class="btn pb-f-del">표에서 빼기</button><button type="button" class="btn btn-primary pb-f-save">저장</button></div>`, opener);
  const err = sh.querySelector('.pb-f-err');
  const save = () => {
    const vals = {};
    for (const el of sh.querySelectorAll('[data-f]')) {
      vals[el.dataset.f] = el.value;
      if (Number.isNaN(_nbParse(el.dataset.f, el.value))) { err.textContent = '숫자만 넣을 수 있어요'; el.focus(); return; }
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
    text: +r.quantity > 0 ? `현보유 ${_nbI(+r.quantity)}주가 있습니다. 이대로 빼면 청산 기록은 남지 않습니다.` : '넣어 둔 비중과 투자사유도 함께 지워집니다.' }))) return;
  try { await sbMust(sb.from('note_items').delete().eq('id', id)); } catch (e) { toast('빼지 못했습니다: ' + e.message, 'error'); }
  nbLoad(b);
}

// ── 원금(원본좌수) · 순자산 ─────────────────────────────────────────────
const _nbPos = s => _wlAmt(s) > 0 ? '' : '금액을 숫자로 넣어 주세요';

async function nbEditFund(b) {
  const us = b === 'us', f = NB.d[b].fund;
  const raw = await askInput({ title: us ? '원금(원)' : '원본좌수', label: us ? '원' : '좌수(원금과 같은 수)', value: f ? _nbC(us ? f.amount : f.units) : '', num: true, ok: '저장', check: _nbPos,
    hint: s => us && _wlAmt(s) > 0 ? `원본좌수 ${_nbC(_wlAmt(s) / NB_FX)} (÷ ${_nbC(NB_FX)})` : '' });
  if (raw === null) return;
  const v = _wlAmt(raw), row = { amount: v, units: us ? v / NB_FX : v, price: 1000, fx: us ? NB_FX : null };
  try { await sbMust(f ? sb.from('note_flows').update(row).eq('id', f.id) : sb.from('note_flows').insert({ book: b, flow_date: kstToday(), ...row })); }
  catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
  nbLoad(b);
}

async function nbEditNav(b) {
  const k = _nbNow(b);
  if (!k.units) { toast(`${b === 'us' ? '원금을' : '원본좌수를'} 먼저 적어 주세요`, 'info'); return; }
  const raw = await askInput({ title: '순자산', label: b === 'us' ? '달러' : '원', value: _nbC(k.nav, b === 'us' ? 2 : 0), num: true, ok: '저장', check: _nbPos,
    hint: s => _wlAmt(s) > 0 ? `기준가 ${(_wlAmt(s) / k.units * 1000).toFixed(2)}` : '' });
  if (raw === null) return;
  const v = _wlAmt(raw);
  try { await _nbPut(b, { nav: v, units: k.units, price: v / k.units * 1000 }); } catch (e) { toast('저장 실패: ' + (e.message || e), 'error'); }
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
  el.innerHTML = found.map(([c, n]) => `<div class="pb-sr"><span>${escapeHtml(n)} <span style="color:var(--text2)">${escapeHtml(c)}</span></span>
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
