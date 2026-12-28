// sector-osc.js — DISCOVER '업종 수급' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.71~72 '업종 수급 오실레이터' — 원저자 엑셀 '업종그래프' 시트의 그림(PNG)을
//   3열로 이어 보여 준다(원본 「외국인기관수급오실레이터 (업종)」: 업종 5일 (외국인+기관) 순매수 ÷ 시가총액의 MACD − 시그널).
// [세부 업종 34개](12-22~23, 사용자 결정) 원본 12월 판과 같은 업종 묶음 — 30개는 업종 ETF의 구성종목, 4개(로봇 · 화장품 · 의료AI · 보안)는
//   원본이 손댄 고정 목록(t.fixed). 계산은 collect_sector_theme.py(12-22 원본 파일과 시가총액 대조).
// [업종지수 68개](12-27, 사용자 "원본만 동일해야") 원본 엑셀 '외인 · 기관' 시트의 업종지수 — 코스피 · 코스닥 두 줄까지 70장, 차례도 원본대로.
//   그날 그 지수에 든 종목으로 더한다. 계산은 collect_sector_flow.py · original_basis.py(09-28 원본과 시가총액 대조).
//   전에는 WICS 중분류 28개였는데 원본과 묶음이 달라 바꿨다.
// 두 묶음은 저장 모양이 같아 같은 함수로 그린다. 그림은 slOscChart(sector-lead.js) — 시가총액 선 + 오실레이터 선 + 0선.
//   수급 위치(가로바) · 단계 이름은 종목 수급과 같은 공용 함수(config.js flowPos · flowGauge).
// 셋째 보기 '거래대금 변화'(12-28)는 그림이 아니라 표라서 sector-tv.js에 있다.
// 데이터: market_snapshot(kind='sector_theme' | 'sector_index') 한 줄
// 의존: config.js (sb, escapeHtml, escAttr, chartTheme, flowPos · flowPosBar · flowGauge), sector-lead.js(slOscChart), Chart.js

const SO = {
  set: 'theme',      // theme(세부 업종 34) | index(업종지수 68 + 코스피 · 코스닥) | tv(거래대금 변화 — sector-tv.js)
  rows: null,        // {묶음 코드: [행 …]} 오름차순. 묶음 코드 = ETF 코드(보안은 이름) | 지수 코드
  theme: null,       // {묶음 코드: {name, from, fixed, n, stocks, cap:{날짜: 원}}}
  order: [],         // 원본에 놓인 순서
  compDay: null,     // 구성종목 기준일
  asof: null,
  sort: 'osc',       // osc | pos | name | base(기본 순서 = 원본 순서)
  open: null,        // 크게 펼친 업종
  jump: false,       // 다른 화면에서 그 업종 카드로 바로 오는 중(openSoTheme)
  charts: [],
  big: null,
};
const SO_DAYS = 190;                 // 그림 기간(달력일) — 약 6개월 = 거래일 약 125일
const SO_SETS = [['theme', '세부 업종'], ['index', '업종지수'], ['tv', '거래대금 변화']];
const SO_KIND = { theme: 'sector_theme', index: 'sector_index' };   // market_snapshot.kind
const SO_SORTS = [['osc', '오실레이터'], ['pos', '수급 위치'], ['name', '이름'], ['base', '기본 순서']];

// 휴대폰은 다섯 줄 설명이 첫 카드를 346px까지 밀어서 접어 둠(.m-fold, 12-22 재평가) — 넓은 화면은 문단 그대로
const _soLede = () => (SO.set === 'theme'
  ? `<b>세부 업종 34개의 외국인 + 기관 수급 오실레이터</b>입니다. 태린이아빠 '업종 수급 오실레이터'와 같은 업종이며, 업종마다 업종 ETF의 지금 구성종목을 더해 계산합니다. ETF 종목이 바뀌면 지난 그래프까지 새 종목으로 다시 그립니다.
      로봇 · 화장품 · 의료AI · 보안은 ETF 대신 태린이아빠가 고른 종목으로 계산합니다. 오실레이터 선이 오르면 5일 순매수 흐름이 좋아지는 중입니다. 0 위는 빨강, 아래는 파랑이고 다른 선은 업종 시가총액입니다.`
  : `<b>업종지수 68개와 코스피 · 코스닥의 외국인 + 기관 수급 오실레이터</b>입니다. 태린이아빠 엑셀 '업종 수급 오실레이터'와 같은 지수이며, 그날 그 지수에 든 종목을 더해 계산합니다.
      이름 앞 KRX는 거래소 지수, WISE는 테마 지수, KSQ는 코스닥 종목만 모은 지수입니다. 오실레이터 선이 오르면 5일 순매수 흐름이 좋아지는 중입니다. 0 위는 빨강, 아래는 파랑이고 다른 선은 업종 시가총액입니다.`) + ' 아래 가로바는 최근 60거래일 안에서 지금 수급이 어디쯤인지입니다.';

// 선 이름 — 그림(slOscChart)과 같은 색. 휴대폰은 설명이 접혀 있어 어느 선이 무엇인지 안 보였다(12-23)
function _soKey() {
  const ln = (c, dash) => `<i style="border-top:${dash ? '1px dashed' : '2px solid'} ${c}"></i>`;
  return `<div class="so-key"><span>${ln('var(--up)')}${ln('var(--down)')}수급 오실레이터(0 위 · 아래)</span><span>${ln('var(--text1)')}업종 시가총액</span><span>${ln('var(--text2)', true)}0선</span></div>`;
}

function pSectorOsc() { return `<div id="so-page">${_soPage()}</div>`; }

function _soPage() {
  const chips = (list, cur, attr, fn) => list.map(([k, n]) =>
    `<button class="chip chip-sm${cur === k ? ' active' : ''}" data-so-${attr}="${k}" onclick="${fn}('${k}')">${n}</button>`).join('');
  if (SO.set === 'tv') return stPage(chips(SO_SETS, SO.set, 'set', 'setSoSet'));
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${_soLede()}</div>
    <div class="m-fold">${noteFold('so-lede', '이 화면 보는 법', _soLede())}</div>
    <div id="so-asof" class="u5-asof"></div>
  </div>
  <div class="so-bar">
    <div class="so-chips">${chips(SO_SETS, SO.set, 'set', 'setSoSet')}</div>
    <div class="so-chips"><span class="so-lbl">정렬</span>${chips(SO_SORTS, SO.sort, 'sort', 'setSoSort')}</div>
  </div>
  ${_soKey()}
  <div id="so-grid" class="so-grid"><div class="u5-msg">불러오는 중...</div></div>`;
}

function setSoSet(k) {
  if (SO.set === k) return;
  SO.set = k; SO.open = null; SO.rows = null;
  unloadSectorOsc();
  const page = document.getElementById('so-page');
  if (page) page.innerHTML = _soPage();
  loadSectorOsc();
}

const _soSince = latest => new Date(new Date(latest).getTime() - SO_DAYS * 864e5).toISOString().slice(0, 10);

// 한 줄에 날짜별 시가총액 · 오실레이터가 모두 있다 → 그림 함수가 읽는 행 모양으로 바꾼다
async function _soLoad(set) {
  const { data, error } = await sb.from('market_snapshot').select('base_date,payload').eq('kind', SO_KIND[set])
    .order('base_date', { ascending: false }).limit(1);
  if (error) throw error;
  const p = data?.[0]?.payload;
  if (!p?.themes?.length) return null;
  const since = _soSince(p.asof), rows = {}, theme = {};
  p.themes.forEach(t => {
    const cap = {}, list = [];
    p.dates.forEach((d, i) => {
      if (d < since) return;
      if (t.cap[i] != null) cap[d] = t.cap[i] * 1e8;
      if (t.osc[i] != null) list.push({ base_date: d, osc: t.osc[i] });
    });
    if (!list.length) return;
    Object.assign(list[list.length - 1], { name: t.name, x: t.x, pct: t.pct, gauge: t.gauge, stage: t.stage });
    const key = t.etf || t.name;
    rows[key] = list;
    theme[key] = { name: t.name, from: t.fixed || set === 'index' ? t.etf_name : `${t.etf_name || ''} 구성종목`, fixed: t.fixed, n: t.n, stocks: t.stocks || [], cap,
      changed: (t.hist || []).slice(1).map(h => h[0]).filter(d => d >= since).pop() || '' };   // 그림 안에서 구성이 바뀐 마지막 날
  });
  return { asof: p.asof, compDay: p.comp_day, order: p.themes.map(t => t.etf || t.name), rows, theme };
}

async function loadSectorOsc() {
  if (SO.set === 'tv') return loadSectorTv();
  const grid = document.getElementById('so-grid');
  if (!grid) return;
  const set = SO.set;
  try {
    const got = await _soLoad(set);
    if (!document.getElementById('so-grid') || SO.set !== set) return;   // 그새 다른 페이지 · 묶음
    if (!got) { document.getElementById('so-grid').innerHTML = '<div class="u5-msg">아직 계산된 날이 없습니다 — 평일 저녁 수급 정산 뒤 채워집니다.</div>'; return; }
    Object.assign(SO, got);
    soRender();
    _soJump();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[업종 수급]', e);
    if (!grid.isConnected) return;   // 그새 묶음을 바꿨으면 새 화면은 그대로
    grid.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function unloadSectorOsc() {
  SO.charts.forEach(c => c.destroy());
  SO.charts = [];
  if (SO.big) { SO.big.destroy(); SO.big = null; }
}

function setSoSort(k) {
  SO.sort = k;
  document.querySelectorAll('[data-so-sort]').forEach(b => b.classList.toggle('active', b.dataset.soSort === k));
  soRender();
}

const _soPct = v => v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(3)}%`;

function soRender() {
  const grid = document.getElementById('so-grid');
  if (!grid || !SO.rows) return;
  unloadSectorOsc();
  const asof = document.getElementById('so-asof');
  const mids = Object.keys(SO.rows), from = mids.map(m => SO.rows[m][0].base_date).sort()[0] || '';
  if (asof) asof.innerHTML = `<b>${escapeHtml(SO.asof)} 기준</b> · ${SO.set === 'theme' ? '업종' : '지수'} ${mids.length}개 · ${escapeHtml(from)}부터`;
  const lastOf = m => SO.rows[m][SO.rows[m].length - 1];
  const posP = m => flowPos(lastOf(m).gauge)?.p ?? -1;
  mids.sort((a, b) => SO.sort === 'base' ? SO.order.indexOf(a) - SO.order.indexOf(b) : SO.sort === 'name' ? (lastOf(a).name || '').localeCompare(lastOf(b).name || '', 'ko')
    : SO.sort === 'pos' ? posP(b) - posP(a) : (lastOf(b).osc ?? -9) - (lastOf(a).osc ?? -9));
  grid.innerHTML = mids.map(m => {
    const r = lastOf(m), pos = flowPos(r.gauge), g = flowGauge(r.gauge);
    return `<div class="card so-card${SO.open === m ? ' open' : ''}" data-mid="${escAttr(m)}" onclick="toggleSoBig('${escAttr(m)}')" title="누르면 크게 · 구성종목">
      <div class="so-h"><b>${escapeHtml(r.name || m)}</b><small>${SO.theme[m].n.toLocaleString()}종목</small>
        <span class="so-v" style="color:${r.osc >= 0 ? 'var(--up)' : 'var(--down)'}">${_soPct(r.osc)}</span></div>
      <div class="so-c"><canvas id="so-c-${escAttr(m)}" role="img" aria-label="${escAttr((r.name || m) + ' 수급 오실레이터')}"></canvas></div>
      <div class="so-f">${pos ? `<span>${flowPosBar(pos)} <b>P${Math.round(pos.p)}</b></span>` : '<span style="color:var(--text3)">수급 위치 —</span>'}
        ${g ? `<span style="${flowStageCss(g)}">${g.up ? '↑' : '↓'} ${escapeHtml(g.label)}</span>` : ''}</div>
    </div>`;
  }).join('');
  mids.forEach(m => {
    const cv = document.getElementById(`so-c-${m}`);
    if (cv) SO.charts.push(slOscChart(cv, SO.rows[m], SO.theme[m].cap, true));
  });
  if (SO.open && SO.rows[SO.open]) soRenderBig();
}

const _soCard = m => [...document.querySelectorAll('.so-card')].find(el => el.dataset.mid === m);

function _soDropBig() {
  if (SO.big) { SO.big.destroy(); SO.big = null; }
  document.getElementById('so-big')?.remove();
}

const _soTopMin = () => (document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0) + 12;   // 탑바에 안 가리는 맨 위

// 다른 화면(ETF 좌수증가)에서 그 ETF의 업종 카드로 — 상세를 펼친 채 그 자리에서 시작
function openSoTheme(code) {
  SO.set = 'theme'; SO.open = code; SO.jump = true;
  go('sectorosc');
}
function _soJump() {
  const card = SO.jump && SO.open && _soCard(SO.open);
  SO.jump = false;
  if (card) window.scrollBy({ top: card.getBoundingClientRect().top - _soTopMin(), behavior: 'instant' });
}

// 상세는 누른 카드 바로 아래에 펼친다(12-23) — 맨 위에 열 때는 제목이 탑바에 가리고, 닫으면 보던 카드에서 몇 화면 떨어진 맨 위에 남았다
function toggleSoBig(m) {
  const card = _soCard(m);
  if (!card) return;
  const y0 = card.getBoundingClientRect().top;
  SO.open = SO.open === m ? null : m;
  document.querySelectorAll('.so-card').forEach(el => el.classList.toggle('open', el.dataset.mid === SO.open));
  _soDropBig();
  if (SO.open) soRenderBig();
  // 위쪽에 펼쳐 둔 다른 상세가 닫혀 줄이 당겨져도 누른 카드는 제자리(.so-grid는 overflow-anchor:none)
  window.scrollBy({ top: card.getBoundingClientRect().top - y0, behavior: 'instant' });
  const min = _soTopMin();
  const top = card.getBoundingClientRect().top;
  if (!SO.open) { if (top < min) window.scrollBy({ top: top - min, behavior: 'instant' }); return; }   // 상세를 내려 읽다 닫으면 그 카드로
  // 그림까지 화면에 안 들어올 때만, 들어올 만큼만 내린다(누른 카드는 화면 안에 남김)
  const big = document.getElementById('so-big').getBoundingClientRect(), nav = document.querySelector('.bnav');
  const floor = window.innerHeight - (nav?.offsetHeight || 0) - 8;
  const need = Math.min(big.top + Math.min(big.height, 370) - floor, top - min);
  if (need > 0) window.scrollBy({ top: need, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

// 크게 — 시황 주도 업종 카드 펼침과 같은 그림(시가총액 선 + 오실레이터)
function soRenderBig() {
  const m = SO.open, card = m && _soCard(m);
  if (!card) return;
  _soDropBig();
  const rows = SO.rows[m] || [];
  const r = rows[rows.length - 1] || {};
  const th = SO.theme[m];
  card.insertAdjacentHTML('afterend', `<div id="so-big" class="so-big"><div class="card u5-perf-card">
    <div class="card-header card-header--wrap"><span class="card-title">${escapeHtml(r.name || m)} <small style="color:var(--text2)">${escapeHtml(th.from)}</small></span>
      <span class="card-sub">최근 오실레이터 ${_soPct(r.osc)}</span>
      <button class="chip chip-sm" style="margin-left:auto" onclick="toggleSoBig('${escAttr(m)}')">닫기</button></div>
    ${_soKey()}
    <div style="position:relative;height:260px;padding:0 12px"><canvas id="so-big-c" role="img" aria-label="${escAttr((r.name || m) + ' 시가총액과 수급 오실레이터')}"></canvas></div>
    <div style="padding:6px 16px 12px">${flowPosBlock(flowPos(r.gauge))}</div>
    ${_soStocks(th)}</div></div>`);
  SO.big = slOscChart(document.getElementById('so-big-c'), rows, th.cap);
}

// 구성종목 [코드, 이름, 시가총액, 앱 명단 밖(스팩 · 리츠)이면 1] — 시가총액 큰 순. 누르면 종목 잠깐 보기
function _soStocks(th) {
  return `<div class="so-stk"><div class="so-lbl">구성종목 ${th.n.toLocaleString()}개 · 시가총액 큰 ${th.stocks.length < th.n ? `${th.stocks.length}개` : '순'}${th.fixed ? ' · 태린이아빠가 고른 목록' : SO.compDay ? ` · ${escapeHtml(SO.compDay)} 기준` : ''}
    ${th.changed ? `<br>구성종목이 ${escapeHtml(th.changed)}에 바뀌어, 지난 그래프까지 지금 종목으로 다시 그렸습니다.` : ''}</div>
    <div class="so-chips">${th.stocks.map(([c, n, , out]) => out ? `<span class="so-out" title="스팩·리츠는 앱에 종목 화면이 없습니다">${escapeHtml(n)}</span>`
      : `<button class="chip chip-sm" data-stock-open="${escAttr(c)}" data-stock-name="${escAttr(n)}">${escapeHtml(n)}</button>`).join('')}</div></div>`;
}
