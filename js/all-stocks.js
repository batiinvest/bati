// all-stocks.js — '종목 찾기 > 전 종목 표' 페이지 (12-30)
// [원본] 태린이아빠 「포트폴리오 관리샘플」 엑셀의 'ALL'(전 종목, 칸 215개)과 ' Universe'(손으로 고른 417종목, 칸 81개) 시트.
//   칸 · 차례 · 묶음 · 식 · 소수 자릿수가 원본과 같다. 칸이 많아 묶음(ALS_TABS)으로 나눠 보여 줄 뿐이고, 줄 차례도 원본 차례가 기본이다.
//   원본에 저장된 재료를 넣으면 535,350칸 가운데 손으로 적은 한 칸만 다르다(12-30 대조). 이상해 보이는 식도 원본 그대로 — 뜻은 아래 '계산 방법'에 적는다.
// 데이터: market_snapshot(kind = 'all_stocks' · 'all_stocks_q'(분기 세 묶음, 누를 때만) · 'all_stocks_uni') — 백엔드 collect_all_stocks.py
//   {asof, ref 'YYYYMM', fy, cols [[묶음, 이름, 표시, 탭]], rows, tot} · q는 codes 차례가 main.rows와 같다
// 의존: config.js (sb, escapeHtml, escAttr, loadingHTML, noteFold, chipOn), ue-* · ctas-* 꾸밈

const ALS = { view: 'all', tab: 0, q: '', ind: '', sort: null, dir: -1, n: 100, d: {} };
const ALS_VIEWS = { all: '전 종목', uni: 'Universe' };
const ALS_TABS = { all: ['시세 · 밸류에이션', '연도별 실적', '분기 매출', '분기 영업이익', '분기 순이익', '배당 · 주주'], uni: ['시세 · 밸류에이션', '실적 · 추정'] };
const ALS_STEP = 100;
const _alsPhone = () => window.matchMedia('(max-width:768px)').matches;
const _alsNum = (v, nd) => (v < 0 && +Math.abs(v).toFixed(nd) ? '−' : '') + Math.abs(v).toLocaleString('ko-KR', { minimumFractionDigits: nd, maximumFractionDigits: nd });
const ALS_FMT = { i: v => _alsNum(v, 0), f: v => _alsNum(v, 1), x: v => _alsNum(v, 2), p: v => _alsNum(v * 100, 0) + '%', q: v => _alsNum(v * 100, 1) + '%', r: v => _alsNum(v * 100, 2) + '%', g: v => _alsNum(v * 100, 0) + '%' };
const _alsText = (v, f) => v == null || v === '' ? '—' : typeof v === 'string' ? escapeHtml(v) : f === 's' ? _alsNum(v, 0) : ALS_FMT[f](v);
// 색은 주가 등락 칸에만
const _alsCls = (v, c) => c[0] === '등락율' && typeof v === 'number' && v ? (v > 0 ? ' als-up' : ' als-dn') : '';

function pAllStocks() {
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">상장사 전부의 <b>주가 · 밸류에이션 · 2017년부터의 실적</b>을 한 표에 모았습니다. Universe는 그 가운데 손으로 고른 종목의 추정과 목표 배수까지 봅니다.</div>
    <div id="als-asof" class="ue-asof"></div></div>
  <div class="ctas-bar"><div role="tablist" aria-label="표">${Object.entries(ALS_VIEWS).map(([k, l]) =>
    `<button class="chip${ALS.view === k ? ' active' : ''}" role="tab" aria-selected="${ALS.view === k}" data-als-view="${k}" onclick="setAlsView('${k}')">${l}</button>`).join('')}</div>
    <div class="als-find"><input class="ue-select" id="als-q" type="search" placeholder="종목 이름 · 코드" aria-label="종목 찾기" value="${escAttr(ALS.q)}" oninput="setAlsQ(this.value)">
      <select class="ue-select" id="als-ind" aria-label="산업구분" onchange="setAlsInd(this.value)"></select>
      <select class="ue-select als-ph" id="als-sort" aria-label="줄 세우기" onchange="setAlsSortSel(this.value)"></select></div></div>
  <div id="als-tabs" class="ctas-bar"></div>
  <div id="als-body">${loadingHTML()}</div>`;
}

async function _alsGet(kind) {
  if (ALS.d[kind]) return ALS.d[kind];
  const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', kind).order('base_date', { ascending: false }).limit(1);
  if (error) throw error;
  return ALS.d[kind] = data?.[0]?.payload || null;
}

// 지금 묶음의 {cols, rows, tot, names} — names는 [코드, 종목명, 산업구분, 시장]
async function _alsData() {
  if (ALS.view === 'uni') {
    const p = await _alsGet('all_stocks_uni');
    return p && { p, cols: p.cols, rows: p.rows, tot: p.tot, names: p.rows.map(r => [r[0], r[5], r[3], r[1]]) };
  }
  const m = await _alsGet('all_stocks');
  if (!m) return null;
  const names = m.rows.map(r => [r[0], r[5], r[3], r[1]]);
  if (ALS.tab < 2 || ALS.tab > 4) return { p: m, cols: m.cols, rows: m.rows, tot: m.tot, names };
  const q = await _alsGet('all_stocks_q');
  return q && q.codes.length === m.rows.length ? { p: q, cols: q.cols, rows: q.rows, tot: q.tot, names } : null;
}

async function loadAllStocks() {
  const body = document.getElementById('als-body');
  if (!body) return;
  const key = ALS.view + ALS.tab;
  try {
    const d = await _alsData();
    if (!body.isConnected || key !== ALS.view + ALS.tab) return;          // 받는 사이 다른 묶음을 눌렀다
    if (!d) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다. 매일 새벽에 채워집니다.</div>'; return; }
    ALS.now = d;
    document.getElementById('als-asof').innerHTML = `<b>${escapeHtml(d.p.asof)} 종가 기준</b> · 최근 분기 ${d.p.ref.slice(0, 4)}년 ${+d.p.ref.slice(4) / 3}분기 · 금액 억원`;
    _alsBar();
    _alsDraw();
  } catch (e) {
    console.warn('[전 종목 표]', e);
    if (body.isConnected) body.innerHTML = `<div class="ue-msg">불러오지 못했습니다. ${escapeHtml(e.message || '')}</div>`;
  }
}

function setAlsView(v) { Object.assign(ALS, { view: v, tab: 0, sort: null, n: ALS_STEP, ind: '' }); chipOn('als-view', v); _alsWait(); }
function setAlsTab(t) { Object.assign(ALS, { tab: t, sort: null }); _alsWait(); }
function _alsWait() { document.getElementById('als-body').innerHTML = loadingHTML(); _alsBar(); loadAllStocks(); }
let _alsT = 0;
function setAlsQ(v) { ALS.q = v; ALS.n = ALS_STEP; clearTimeout(_alsT); _alsT = setTimeout(_alsDraw, 150); }
function setAlsInd(v) { ALS.ind = v; ALS.n = ALS_STEP; _alsDraw(); }
function setAlsSort(i) {
  if (ALS.sort === i && ALS.dir > 0) { ALS.sort = null; ALS.dir = -1; }    // 큰 순 → 작은 순 → 원본 차례
  else { ALS.dir = ALS.sort === i ? 1 : -1; ALS.sort = i; }
  _alsDraw();
}
function setAlsSortSel(v) { ALS.sort = v === '' ? null : +v; ALS.dir = -1; ALS.n = ALS_STEP; _alsDraw(); }
function alsMore() { ALS.n += ALS_STEP * 2; _alsDraw(true); }

function _alsBar() {
  document.getElementById('als-tabs').innerHTML = `<div role="tablist" aria-label="칸 묶음" style="flex-wrap:wrap">${ALS_TABS[ALS.view].map((l, i) =>
    `<button class="chip${ALS.tab === i ? ' active' : ''}" role="tab" aria-selected="${ALS.tab === i}" onclick="setAlsTab(${i})">${l}</button>`).join('')}</div>`;
  const d = ALS.now;
  if (!d) return;
  const inds = [...new Set(d.names.map(n => n[2]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  document.getElementById('als-ind').innerHTML = `<option value="">산업구분 전체</option>` + inds.map(x => `<option${ALS.ind === x ? ' selected' : ''}>${escapeHtml(x)}</option>`).join('');
  document.getElementById('als-sort').innerHTML = `<option value="">원본 차례</option>` + _alsCols(d).filter(([c]) => c[2] !== 's').map(([c, i]) =>
    `<option value="${i}"${ALS.sort === i ? ' selected' : ''}>${escapeHtml([c[0], c[1]].filter(Boolean).join(' '))} 큰 순</option>`).join('');
}

const _alsCols = d => d.cols.map((c, i) => [c, i]).filter(([c]) => c[3] === ALS.tab);

function _alsPick(d) {
  const q = ALS.q.trim().toLowerCase().replace(/\s/g, '');
  let ix = d.rows.map((_, i) => i).filter(i => (!ALS.ind || d.names[i][2] === ALS.ind) && (!q || (d.names[i][1] + d.names[i][0]).toLowerCase().replace(/\s/g, '').includes(q)));
  if (ALS.sort != null) {
    const s = ALS.sort, val = i => d.rows[i][s], num = v => typeof v === 'number';
    ix.sort((a, b) => { const x = val(a), y = val(b); return num(x) && num(y) ? (x - y) * ALS.dir : num(x) ? -1 : num(y) ? 1 : String(x ?? '힣').localeCompare(String(y ?? '힣'), 'ko') * -ALS.dir; });
  }
  return ix;
}

function _alsDraw(keepScroll) {
  const body = document.getElementById('als-body'), d = ALS.now;
  if (!body || !d) return;
  const ix = _alsPick(d), cols = _alsCols(d), box = body.querySelector('.als-scroll'), at = keepScroll && box ? [box.scrollLeft, box.scrollTop] : box ? [box.scrollLeft, 0] : [0, 0];
  const more = ix.length > ALS.n ? `<div class="als-more"><button class="chip" onclick="alsMore()">${ALS_STEP * 2}종목 더 보기 (${ALS.n.toLocaleString()} / ${ix.length.toLocaleString()})</button></div>` : '';
  body.innerHTML = `<div class="card"><div class="card-header"><span class="card-title">${ALS_VIEWS[ALS.view]} · ${ALS_TABS[ALS.view][ALS.tab]}</span><span class="card-sub ph-on">${ix.length.toLocaleString()}종목</span></div>
    ${!ix.length ? '<div class="ue-msg">찾는 종목이 없습니다.</div>' : _alsPhone() ? _alsList(d, cols, ix) : _alsTable(d, cols, ix)}${more}</div>
    <div class="ctas-foot">${noteFold('allstocks', '계산 방법 · 자료', _alsNote(d.p))}</div>`;
  const now = body.querySelector('.als-scroll');
  if (now) [now.scrollLeft, now.scrollTop] = at;
}

function _alsTable(d, cols, ix) {
  const own = cols.some(([c]) => c[0] === '종목명');                         // 첫 묶음은 원본 자리에 종목명이 있다. 다른 묶음은 맨 앞에 붙인다
  const groups = [];
  cols.forEach(([c, i]) => { const g = groups[groups.length - 1]; if (g && g[0] === c[0] && c[0]) g[1]++; else groups.push([c[0], 1, c, i]); });
  const nameTd = i => `<td class="als-nm">${escapeHtml(d.names[i][1])}</td>`;
  const cell = (v, c) => c[0] === '종목명' ? `<td class="als-nm">${_alsText(v, 's')}</td>` : `<td class="${c[2] === 's' ? 'als-s' : 'als-n'}${_alsCls(v, c)}"${c[2] === 's' && v && String(v).length > 9 ? ` title="${escAttr(v)}"` : ''}>${_alsText(v, c[2])}</td>`;
  const cls = c => c[0] === '종목명' ? 'als-nm' : c[2] === 's' ? 'als-s' : 'als-n';
  const aria = i => `aria-sort="${ALS.sort === i ? (ALS.dir < 0 ? 'descending' : 'ascending') : 'none'}"`;
  const btn = (i, l) => `<button class="als-sort" onclick="setAlsSort(${i})" title="누르면 큰 순 · 작은 순 · 원본 차례">${escapeHtml(l)}${ALS.sort === i ? (ALS.dir < 0 ? ' ▼' : ' ▲') : ''}</button>`;
  // 아래 칸 이름이 없는 칸은 두 줄을 합친다
  const lone = ([, n, c]) => n === 1 && !c[1];
  const head = `<tr class="als-g">${own ? '' : '<th class="als-nm" rowspan="2">종목명</th>'}${groups.map(g => lone(g)
    ? `<th rowspan="2" class="${cls(g[2])}" ${aria(g[3])}>${btn(g[3], g[0])}</th>` : `<th colspan="${g[1]}">${escapeHtml(g[0])}</th>`).join('')}</tr>
    <tr>${groups.filter(g => !lone(g)).flatMap(g => cols.slice(cols.findIndex(([, i]) => i === g[3])).slice(0, g[1])).map(([c, i]) => `<th class="${cls(c)}" ${aria(i)}>${btn(i, c[1] || '·')}</th>`).join('')}</tr>`;
  const totName = ALS.view === 'uni' ? ['합계', ''] : ['시총계', '거래소', '코스닥'];
  const tot = d.tot.map((t, k) => `<tr class="als-tot">${own ? '' : `<td class="als-nm">${totName[k]}</td>`}${cols.map(([c, i]) => cell(t[i], c)).join('')}</tr>`).join('');
  return `<div class="als-scroll"><table class="als-tbl"><thead>${head}</thead><tbody>${tot}${ix.slice(0, ALS.n).map(i =>
    `<tr class="stock-row" data-stock-open="${escAttr(d.names[i][0])}" data-stock-name="${escAttr(d.names[i][1])}">${own ? '' : nameTd(i)}${cols.map(([c, k]) => cell(d.rows[i][k], c)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// 휴대폰 — 종목마다 핵심 두세 칸, 누르면 그 묶음의 칸을 모두 펼친다
function _alsKeys(d, cols) {
  const f = (g, n) => cols.find(([c]) => c[0] === g && (n == null || c[1] === n)), r = d.p.ref, y = d.p.fy + 'AS';
  const sets = ALS.view === 'uni' ? [[f('현재가'), f('등락율', 'YTD'), f('PER', d.p.fy + 1 + 'AS')], [f('매출액', y), f('영업이익', y), f('당기순이익(지배)', y)]]
    : [[f('현재가'), f('등락율', 'YTD'), f('시가총액')], [f('년도별매출액', y), f('년도별영업익', y), f('년도별순이익', y)], ...['매출액', '영업이익', '순이익'].map(g => [f(g, r), f(g + ' 증감', '전년동기'), f(g + ' 누계', r)]), [f('최대주주명'), f('지분율'), f('시가배당율', '현재가')]];
  const s = (sets[ALS.tab] || []).filter(Boolean);
  if (ALS.sort != null && !s.some(([, i]) => i === ALS.sort)) { const c = cols.find(([, i]) => i === ALS.sort); if (c) s.splice(2, 1, c); }
  return s;
}
const _alsLabel = c => [c[0], c[1]].filter(Boolean).join(' ');

function _alsList(d, cols, ix) {
  const keys = _alsKeys(d, cols);
  const kv = (row, ks) => ks.map(([c, k]) => `<span class="als-kv"><small>${escapeHtml(_alsLabel(c))}</small><b class="${_alsCls(row[k], c).trim()}">${_alsText(row[k], c[2])}</b></span>`).join('');
  const line = (name, sub, row, id) => `<details class="als-row" data-als-row="${id}" ontoggle="alsOpen(this)"><summary><span class="als-t"><b>${escapeHtml(name)}</b><small>${escapeHtml(sub)}</small></span><span class="als-k">${kv(row, keys)}</span></summary><div class="als-all"></div></details>`;
  const tot = ALS.view === 'uni' ? '' : line('시총계', '전 종목 합계', d.tot[0], 't0');
  return `<div class="als-list">${tot}${ix.slice(0, ALS.n).map(i => line(d.names[i][1], [d.names[i][0], d.names[i][2]].filter(Boolean).join(' · '), d.rows[i], i)).join('')}</div>`;
}
function alsOpen(el) {
  const box = el.querySelector('.als-all'), id = el.dataset.alsRow, d = ALS.now;
  if (!el.open || box.innerHTML || !d) return;
  const row = id[0] === 't' ? d.tot[+id.slice(1)] : d.rows[+id], n = id[0] === 't' ? null : d.names[+id];
  let g = null;
  box.innerHTML = _alsCols(d).filter(([c]) => c[0] !== '종목명').map(([c, k]) => {
    const h = c[1] && c[0] !== g ? `<div class="als-h">${escapeHtml(c[0])}</div>` : '';
    g = c[1] ? c[0] : null;
    return `${h}<div class="als-l"><span>${escapeHtml(c[1] || c[0])}</span><b class="${_alsCls(row[k], c).trim()}">${_alsText(row[k], c[2])}</b></div>`;
  }).join('') + (n ? `<button class="btn als-go" data-stock-open="${escAttr(n[0])}" data-stock-name="${escAttr(n[1])}">종목 보기</button>` : '');
}

function _alsNote(p) {
  const q = k => { const t = +p.ref.slice(0, 4) * 4 + +p.ref.slice(4) / 3 - 1 + k; return `${Math.floor(t / 4)}년 ${t % 4 + 1}분기`; };
  return `
    <b>원본 식을 그대로 옮겼습니다.</b> 이상해 보이는 식도 고치지 않고 뜻만 적습니다.<br>
    · <b>TTM</b>(PER · ROE · PSR)은 최근 네 분기가 아니라 한 해 앞의 네 분기 합입니다: ${q(-7)} ~ ${q(-4)}.<br>
    · 분기 묶음의 <b>전년동기</b>는 (${q(1)} 전망 − ${q(-3)}) ÷ ${q(-9)}, <b>전기대비</b>는 (${q(1)} 전망 − ${q(0)}) ÷ ${q(-6)}입니다. 전망이 없는 종목은 빈칸입니다.<br>
    · <b>누계</b> 두 칸은 ${q(-12)} ~ ${q(-9)}의 합과 ${q(-8)} ~ ${q(-5)}의 합입니다. 맨 윗줄 한 종목만 새 분기로 셈합니다.<br>
    · 합계의 <b>거래소 · 코스닥</b> 줄은 시장이 아니라 표의 앞 829줄과 그 뒤 줄의 합입니다. 합계 줄의 증감도 묵은 분기를 봅니다. 열에 하나 넘게 빈 칸은 합계를 내지 않습니다.<br>
    · <b>DPS</b>는 우선주 배당금이라 우선주가 있는 회사만 값이 있습니다. 배당성향과 시가배당율도 이 값으로 셈합니다.<br>
    · 순이익은 지배주주 몫입니다. 흑전 = 적자에서 흑자, 적전 = 흑자에서 적자, 적확 = 적자 커짐, 적축 = 적자 줄어듦.<br>
    · Universe의 목표PE = 증권사 목표주가 평균 ÷ 두 해 추정 EPS 평균, 목표PB = 목표주가 ÷ 주당 지배지분, 추정 목표가 = 두 값으로 낸 주가의 평균입니다. 맨 위 금액 합계는 앞 115줄만 더하고, 추정이 없는 종목은 빠져 실제보다 작게 나옵니다.<br>
    <b>자료</b> 실적 · 최대주주 · 직원 · 배당은 DART 보고서, 추정은 한국투자증권(약 200종목, 두 해까지), 다음 분기 전망과 2023년 뒤 PER · PBR은 네이버 증권입니다. 다음 분기의 지배주주 순이익은 주당순이익 전망에서 되돌린 값입니다.
    2017 ~ 2024년 실적은 밤마다 나눠 받아 채우는 중입니다. 상장 전 기간과 우선주가 없는 회사의 배당은 원본처럼 0이고, 아직 읽지 못했거나 자료가 없는 칸은 '—'입니다.`;
}
