// us-flow.js — STRATEGY '미국 가격 압력' 페이지 (12-24)
// [원본] 태린이아빠 코랩 코드 '미장 자체개발 오실레이터'(US Flow Oscillator, 2026-09-23) — '생각하는 투자방법론' 미장 조건의 '가격의 압력을 이용한 오실레이터'.
//   미국은 투자자별 순매수가 공개되지 않아, 하루 안에서 종가가 어디로 눌렸는지 · 전일 대비 등락 · 거래량(회전율)으로 수급을 짐작한다.
//   위치 = 오실레이터가 최근 252거래일 가운데 어디쯤인가. 25 이하면 빈집, 거기서 전 거래일보다 오르면 원본의 'EMPTY-HOUSE REVERSAL CANDIDATE'.
// [원본과 다른 점] 원본은 적어 넣은 티커(예시 7개)를 하나씩 그린다. 여기서는 원저자의 다른 미국 코드가 쓰는 S&P500 + 나스닥100을 한 표로 먼저 보이고,
//   누른 종목의 그래프(원본의 세 칸 — 주가 · 오실레이터 · 위치)를 곁에 그린다. 미장 조건의 나머지 사실(52주 신고가 · 거래대금)을 칸으로 붙였다.
//   계산은 백엔드 collect_us_flow.py — 원본 예시 7종목의 값 · 위치 · 방향이 같다(12-23 종가).
// 데이터: market_snapshot(kind = 'us_flow', payload) — 표만 먼저 받고 그래프는 고른 종목 것만(payload->series->키)
// 의존: config.js (sb, escapeHtml, escAttr, chartTheme, textA, dateTick, posRuler, noteFold, loadingHTML), Chart.js,
//       us-etf.js의 ue-*(머리 · 표 · 범례) · cta-score.js의 ctas-*(표 + 그래프 배치) 꾸밈

const UF = {
  view: 'flow',         // flow = 가격 압력 | high = 업종별 신고가(us-high.js)
  zone: 'all',          // all | rev | low | high
  nh: false,            // 52주 신고가만
  sec: '',
  q: '',
  sort: ['q', 1],       // 비어 있는 순
  show: 50,
  snap: null,           // { base, asof, dates, items }
  series: {},
  pick: null,
  chart: null,
};
const UF_NARROW = matchMedia('(max-width:1180px)');      // 한 줄 배치(style.css .ctas-grid와 같은 폭) — 목록이 먼저, 그래프는 누른 줄 아래에만
UF_NARROW.addEventListener('change', () => { if (UF.snap && document.getElementById('uf-list')) _ufList(); });
const UF_STEP = 50;
const UF_LINES = [10, 25, 50, 75, 90];                // 원본 위치 그래프의 선(50은 점선)
const UF_ZONES = {
  all:  ['전체', () => true],
  rev:  ['빈집에서 돌아섬', x => x.rev],
  low:  ['빈집', x => x.q <= 25],
  high: ['차 있음', x => x.q >= 75],
};

function setUfView(v) {
  if (v === UF.view) return;
  UF.view = v;
  unloadUsFlow();
  document.getElementById('uf-body').parentElement.innerHTML = pUsFlow();
  loadUsFlow();
}
const _ufViews = () => `<div class="ue-tabs" role="tablist">${[['flow', '가격 압력'], ['high', '업종별 52주 신고가']].map(([k, n]) =>
  `<button class="chip${UF.view === k ? ' active' : ''}" role="tab" aria-selected="${UF.view === k}" onclick="setUfView('${k}')">${n}</button>`).join('')}</div>`;

function pUsFlow() {
  if (UF.view === 'high') return `
  <div class="ue-head">
    <div class="ue-lede ctas-lede">S&amp;P500과 나스닥100에서 <b>오늘 52주 신고가를 낸 종목</b>을 업종별로 모았습니다. 종목을 누르면 회사 소개가 펼쳐집니다.</div>
    <div id="uf-asof" class="ue-asof"></div>
  </div>
  ${_ufViews()}
  <div id="uf-body">${loadingHTML()}</div>`;
  return `
  <div class="ue-head">
    <div class="ue-lede ctas-lede">미국은 기관 · 외국인 순매수가 나오지 않아 <b>가격이 눌린 방향과 거래량</b>으로 수급을 짐작합니다.
      위치는 최근 1년(252거래일) 가운데 지금이 어디쯤인지이고, <b>25 이하면 빈집</b>입니다. 빈집이면서 전 거래일보다 오르면 <b>돌아섬</b>으로 표시합니다.</div>
    <div id="uf-asof" class="ue-asof"></div>
  </div>
  ${_ufViews()}
  <div id="uf-body">${loadingHTML()}</div>`;
}

async function loadUsFlow() {
  const body = document.getElementById('uf-body');
  if (!body) return;
  if (UF.view === 'high') return uhLoad();
  try {
    const { data, error } = await sb.from('market_snapshot')
      .select('base_date,asof:payload->>asof,dates:payload->dates,items:payload->items,skipped:payload->skipped')
      .eq('kind', 'us_flow').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('uf-body') || UF.view !== 'flow') return;
    const r = data?.[0];
    if (!r) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다 — 매일 아침 7시 50분에 채워집니다.</div>'; return; }
    if (UF.snap?.base !== r.base_date) UF.series = {};
    UF.snap = { ...r, base: r.base_date };
    ufRender();
  } catch (e) {
    console.warn('[미국 가격 압력]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}
function unloadUsFlow() { UF.chart?.destroy(); UF.chart = null; }

const _ufPct = (v, nd = 1) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(nd) + '%';
const _ufCol = v => !v ? 'var(--text1)' : v > 0 ? 'var(--up)' : 'var(--down)';
const _ufUsd = m => m == null ? '—' : m >= 100 ? `${Math.round(m / 100).toLocaleString('ko-KR')}억 달러` : `${(m / 100).toFixed(1)}억 달러`;   // m = 백만 달러
const _ufPrice = v => v == null ? '—' : '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _ufZone = q => q <= 10 ? '아주 비어 있음' : q <= 25 ? '비어 있음' : q >= 90 ? '아주 차 있음' : q >= 75 ? '차 있음' : '보통';
const _ufDir = u => u > 0 ? '<b class="uf-dir" style="color:var(--up)" title="전 거래일보다 오름">▲</b>' : u < 0 ? '<b class="uf-dir" style="color:var(--down)" title="전 거래일보다 내림">▼</b>' : '<b class="uf-dir" title="전 거래일과 같음">–</b>';
const _ufRuler = x => posRuler(x.q, { ticks: [10, 25, 75, 90], past: x.q5 == null ? [] : [[x.q5, `5거래일 전 ${x.q5}`]], aria: `위치 ${x.q}` });
const _ufTags = x => `${x.rev ? '<span class="uf-tag on">돌아섬</span>' : ''}${x.nh ? '<span class="uf-tag">52주 신고가</span>' : ''}`;

function _ufRows() {
  const [k, dir] = UF.sort, q = UF.q.trim().toLowerCase();
  return UF.snap.items
    .filter(x => UF_ZONES[UF.zone][1](x) && (!UF.nh || x.nh) && (!UF.sec || x.sec === UF.sec)
      && (!q || x.t.toLowerCase().startsWith(q) || x.n.toLowerCase().includes(q) || x.en.toLowerCase().includes(q)))
    .sort((a, b) => ((a[k] ?? -Infinity) - (b[k] ?? -Infinity)) * dir || b.dv - a.dv);
}

function ufRender() {
  const body = document.getElementById('uf-body'), snap = UF.snap;
  if (!body || !snap) return;
  document.getElementById('uf-asof').innerHTML = `<b>${escapeHtml(snap.asof)} 종가 기준</b> · ${snap.items.length}종목`;
  unloadUsFlow();
  const secs = [...new Set(snap.items.map(x => x.sec))].sort((a, b) => a.localeCompare(b, 'ko'));
  body.innerHTML = `
    <div class="ctas-bar uf-bar">
      <div role="group" aria-label="위치" id="uf-zones"></div>
      <div class="uf-find">
        <select class="ue-select" id="uf-sec" aria-label="업종"><option value="">모든 업종</option>${secs.map(s => `<option${s === UF.sec ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}</select>
        <input class="ue-select" id="uf-q" type="search" placeholder="종목 이름 · 티커" aria-label="종목 찾기" value="${escAttr(UF.q)}">
      </div>
    </div>
    <div class="ctas-grid">
      <div class="ctas-side" id="uf-side"><div class="card" id="uf-card">
        <div class="ctas-h" id="uf-h"></div>
        <div class="ctas-cv uf-cv"><canvas id="uf-cv" role="img" aria-label="주가 · 오실레이터 · 위치"></canvas></div>
        <div class="ue-legend">
          <span><i style="background:var(--text1)"></i>주가</span><span><i style="background:${SERIES_PAL[1]}"></i>20일선</span><span><i style="background:${SERIES_PAL[0]}"></i>50일선</span>
          <span><i class="ctas-sw"></i>오실레이터</span><span><i style="background:var(--tg)"></i>오실레이터 3일 평균</span>
          <span><i style="height:0;border-top:1.5px dashed var(--text2);background:none"></i>위치 10 · 25 · 75 · 90</span></div>
      </div></div>
      <div class="card ctas-list" id="uf-list"></div>
    </div>
    <div class="ctas-foot">${noteFold('usflow', '계산 방법 · 자료', `
      <b>하루 압력</b> — ① 종가가 그날 고가~저가의 어디에서 끝났나(고가면 +1, 저가면 −1) 60%, ② 전일 대비 등락률(±10%에서 자름) 40%를 섞습니다.
      여기에 회전율(거래량 ÷ 유통주식수)을 곱해 5거래일을 더합니다.<br>
      <b>오실레이터</b> — 그 합의 12일 평균과 26일 평균의 차이에서, 다시 그 10일 평균을 뺀 값입니다. 0 위면 사는 힘이 붙는 중, 0 아래면 빠지는 중입니다.<br>
      <b>위치</b> — 최근 252거래일 가운데 오실레이터가 오늘 값 이하였던 날의 비율입니다. 10 이하 아주 비어 있음 · 25 이하 비어 있음 · 75 이상 차 있음 · 90 이상 아주 차 있음.<br>
      <b>돌아섬</b> — 위치가 25 이하이면서 오실레이터가 전 거래일보다 오른 종목입니다. 원본은 이것을 '빈집 반등 후보'라고 부릅니다. 사라는 신호가 아니라 원저자가 신고가 · 주도 업종으로 고른 종목을 마지막에 거르는 데 쓰는 값입니다.<br>
      <b>52주 신고가</b> — 오늘 종가가 최근 1년 종가 가운데 가장 높은 종목입니다.<br>
      <b>자료</b> — 야후 일봉 2년(분할만 반영). 종목은 S&amp;P500과 나스닥100이고, 상장한 지 석 달 안팎인 종목은 위치를 낼 수 없어 빠집니다. 실제 투자자별 매매가 아니라 가격과 거래량으로 셈한 추정치입니다.<br>
      태린이아빠 '미장 자체개발 오실레이터'와 같은 식입니다. 원본 예시 7종목(NVDA · AMD · AVGO · MU · CRWD · DELL · SNDK)의 값과 맞춰 봤습니다.`)}</div>`;
  document.getElementById('uf-sec').addEventListener('change', e => { UF.sec = e.target.value; UF.show = UF_STEP; _ufList(); });
  document.getElementById('uf-q').addEventListener('input', e => { UF.q = e.target.value; UF.show = UF_STEP; _ufList(); });
  _ufList();
}

function _ufChips() {
  const it = UF.snap.items, chip = (on, attr, label) => `<button class="chip${on ? ' active' : ''}" aria-pressed="${on}" ${attr}>${label}</button>`;
  const box = document.getElementById('uf-zones');
  box.innerHTML = Object.entries(UF_ZONES).map(([k, [name, f]]) => chip(UF.zone === k, `data-uf-zone="${k}"`, `${name} ${it.filter(f).length}`)).join('')
    + chip(UF.nh, 'data-uf-nh', `52주 신고가만 ${it.filter(x => x.nh && UF_ZONES[UF.zone][1](x)).length}`);
  box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.ufZone) UF.zone = b.dataset.ufZone; else UF.nh = !UF.nh;
    UF.show = UF_STEP;
    _ufList();
    box.querySelector(b.dataset.ufZone ? `[data-uf-zone="${UF.zone}"]` : '[data-uf-nh]').focus({ preventScroll: true });
  }));
}

function _ufList() {
  const list = document.getElementById('uf-list'), card = document.getElementById('uf-card'), side = document.getElementById('uf-side');
  if (!list) return;
  if (card.parentElement !== side) side.append(card);          // 좁은 창에서 줄 아래로 옮겨 둔 그래프를 지우지 않게 먼저 제자리로
  _ufChips();
  const rows = _ufRows(), shown = rows.slice(0, UF.show), [sk, dir] = UF.sort;
  const th = (k, name, cls = '') => `<th class="ue-sort${sk === k ? ' on' : ''}${cls}" data-uf-sort="${k}" data-kb tabindex="0" role="button">${name}${sk === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
  if (UF_NARROW.matches) UF.pick = null;
  else if (!rows.some(x => x.k === UF.pick)) UF.pick = rows[0]?.k ?? UF.pick ?? UF.snap.items[0]?.k;
  list.innerHTML = `
    <div class="card-header card-header--wrap"><span class="card-title">종목 ${rows.length}</span><span class="ctas-cnt">줄을 누르면 그래프를 볼 수 있습니다</span></div>
    <div class="ctas-cap">노란 바늘은 지금 위치, 동그라미는 5거래일 전입니다. 왼쪽일수록 비어 있습니다.</div>
    ${rows.length ? `<table class="ue-tbl ue-pickable uf-tbl">
      <thead><tr><th>종목</th>${th('q', '위치', ' uf-q')}<th class="uf-r" aria-hidden="true"></th>${th('h52', '고점 대비')}${th('dv', '거래대금')}</tr></thead>
      <tbody>${shown.map(x => `<tr data-uf="${escAttr(x.k)}" data-kb tabindex="0"${x.k === UF.pick ? ' class="on" aria-current="true"' : ''}>
        <td class="uf-nm"><b>${escapeHtml(x.n)}</b> <small>${escapeHtml(x.t)} · ${escapeHtml(x.sec)}</small>${_ufTags(x)}</td>
        <td class="ue-n uf-q"><b>${x.q.toFixed(1)}</b>${_ufDir(x.up)}</td>
        <td class="uf-r">${_ufRuler(x)}</td>
        <td class="ue-n uf-h"><span class="uf-lb">고점 대비 </span>${x.nh ? '신고가' : _ufPct(x.h52)}</td>
        <td class="ue-n uf-d"><span class="uf-lb">거래대금 </span>${_ufUsd(x.dv)}</td></tr>`).join('')}</tbody></table>
      ${rows.length > shown.length ? `<div class="uf-more"><button class="chip" id="uf-more">${Math.min(UF_STEP, rows.length - shown.length)}종목 더 보기 (남은 ${rows.length - shown.length})</button></div>` : ''}`
      : '<div class="ue-msg">조건에 맞는 종목이 없습니다.</div>'}`;
  list.querySelectorAll('[data-uf-sort]').forEach(h => h.addEventListener('click', () => {
    const k = h.dataset.ufSort, top = h.getBoundingClientRect().top;
    UF.sort = [k, sk === k ? -dir : k === 'q' ? 1 : -1];
    _ufList();
    const now = document.querySelector(`[data-uf-sort="${k}"]`);
    now.focus({ preventScroll: true });
    window.scrollBy(0, now.getBoundingClientRect().top - top);
  }));
  list.querySelectorAll('tr[data-uf]').forEach(tr => tr.addEventListener('click', () => _ufPick(tr)));
  document.getElementById('uf-more')?.addEventListener('click', () => {
    UF.show += UF_STEP;
    const y = window.scrollY;
    _ufList();
    window.scrollTo({ top: y, behavior: 'instant' });
  });
  _ufDrawPick();
}

function _ufPick(tr) {
  const close = UF_NARROW.matches && UF.pick === tr.dataset.uf;   // 좁은 화면에서 연 줄을 다시 누르면 닫음
  UF.pick = close ? null : tr.dataset.uf;
  tr.parentElement.querySelectorAll('tr[data-uf]').forEach(x => {
    const on = x === tr && !close;
    x.classList.toggle('on', on);
    if (on) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current');
  });
  const card = document.getElementById('uf-card'), side = document.getElementById('uf-side');
  if (close) {
    side.append(card);
    tr.parentElement.querySelector('.ctas-exp')?.remove();
    return;
  }
  if (UF_NARROW.matches) {                                    // 그래프를 누른 줄 바로 아래로, 누른 줄은 손가락 밑에 그대로(CTA 점수와 같음)
    const top = tr.getBoundingClientRect().top;
    let row = tr.parentElement.querySelector('.ctas-exp');
    if (!row) { row = document.createElement('tr'); row.className = 'ctas-exp'; row.innerHTML = '<td colspan="5"></td>'; }
    tr.after(row);
    row.firstElementChild.append(card);
    window.scrollBy(0, tr.getBoundingClientRect().top - top);
  } else if (card.parentElement !== side) {
    side.append(card);
    tr.parentElement.querySelector('.ctas-exp')?.remove();
  }
  _ufDrawPick();
}

async function _ufDrawPick() {
  const k = UF.pick, x = UF.snap.items.find(i => i.k === k), h = document.getElementById('uf-h');
  if (!x || !h) return;
  const notes = [];
  if (x.d !== UF.snap.asof) notes.push(`시세가 ${escapeHtml(x.d)}까지만 있음`);
  if (x.days < 252) notes.push(`자료가 ${x.days}거래일이라 그 안에서의 위치`);
  if (x.rel) notes.push('주식수를 몰라 회전율 대신 평균 거래량 대비로 계산');
  h.innerHTML = `<div><span class="card-title">${escapeHtml(x.n)}</span><span class="card-sub">${escapeHtml(x.t)} · ${escapeHtml(x.sec)}</span>${_ufTags(x)}</div>
    <div class="ctas-now"><b>${x.q.toFixed(1)}</b><span>${_ufZone(x.q)} · 전 거래일보다 ${x.up > 0 ? '오름' : x.up < 0 ? '내림' : '같음'}(${x.q1 ?? '—'}) · 5거래일 전 ${x.q5 ?? '—'}</span></div>
    <div class="ctas-now"><span>종가 ${_ufPrice(x.c)} <i style="font-style:normal;color:${_ufCol(x.chg)}">${_ufPct(x.chg, 2)}</i> · ${x.nh ? '52주 신고가' : `52주 고점 대비 ${_ufPct(x.h52)}`} · 거래대금 ${_ufUsd(x.dv)}</span></div>
    ${notes.length ? `<div class="ctas-note">${notes.join(' · ')}</div>` : ''}`;
  try {
    if (!UF.series[k]) {
      const { data, error } = await sb.from('market_snapshot').select(`s:payload->series->${k}`).eq('kind', 'us_flow').eq('base_date', UF.snap.base).limit(1);
      if (error) throw error;
      if (!data?.[0]?.s) throw new Error('새로 계산된 자료가 있습니다. 화면을 다시 열어 주세요');
      UF.series[k] = data[0].s;
    }
    const cv = document.getElementById('uf-cv');
    if (cv && UF.pick === k) _ufDraw(cv, UF.series[k]);
  } catch (e) {
    console.warn('[미국 가격 압력] 그래프', e);
    if (h.isConnected && UF.pick === k) h.insertAdjacentHTML('beforeend', `<div class="ctas-note">그래프를 불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`);
  }
}

/** 이동평균 — 값이 있는 날끼리 n일(모자라면 빈칸) */
function _ufMa(vals, n) {
  const win = [];
  return vals.map(v => {
    if (v == null) return null;
    win.push(v);
    if (win.length > n) win.shift();
    return win.length < n ? null : win.reduce((a, b) => a + b, 0) / n;
  });
}

// ── 그림 — 원본의 세 칸(주가 · 오실레이터 · 위치), 가로축 하나 ─────────────
function _ufDraw(cv, g) {
  UF.chart?.destroy();
  const n = g.o.length, labels = UF.snap.dates.slice(-n), cut = a => a.slice(-n);
  let e = null;
  const e3 = g.o.map(o => o == null ? null : (e = e == null ? g.e0 ?? o : (o + e) / 2));     // EMA(3) — 첫 값만 받아 이어 계산
  let t = chartTheme();
  const line = (label, data, yAxisID, o) => ({ type: 'line', label, data, yAxisID, pointRadius: 0, pointHoverRadius: 3, tension: 0, spanGaps: true, borderWidth: 1.4, ...o });
  const num = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toPrecision(3);
  const tick = { font: { size: 11 } };
  UF.chart = new Chart(cv.getContext('2d'), {
    data: { labels, datasets: [
      line('주가', cut(g.p), 'p', { borderWidth: 1.7 }),
      line('20일선', cut(_ufMa(g.p, 20)), 'p', { borderColor: SERIES_PAL[1], backgroundColor: SERIES_PAL[1], borderWidth: 1.1 }),
      line('50일선', cut(_ufMa(g.p, 50)), 'p', { borderColor: SERIES_PAL[0], backgroundColor: SERIES_PAL[0], borderWidth: 1.1 }),
      { type: 'bar', label: '오실레이터', data: g.o, yAxisID: 'o', order: 2, barPercentage: 1, categoryPercentage: .86 },
      line('3일 평균', e3, 'o', { order: 1 }),
      line('위치', g.q, 'q', {}),
    ] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, callbacks: {
        label: c => c.parsed.y == null ? null : ` ${c.dataset.label} ${c.dataset.yAxisID === 'p' ? _ufPrice(c.parsed.y) : c.dataset.yAxisID === 'o' ? num(c.parsed.y) : c.parsed.y.toFixed(1)}`,
        labelColor: c => { const v = c.dataset.yAxisID === 'o' && c.dataset.type === 'bar' ? (c.parsed.y >= 0 ? t.up : t.down) : c.dataset.borderColor; return { borderColor: v, backgroundColor: v }; },
      } } },
      scales: {
        x: { ticks: { ...tick, color: t.tick, maxTicksLimit: 7, maxRotation: 0, callback: dateTick(labels) }, grid: { display: false } },
        q: { stack: 'uf', stackWeight: 1.2, min: 0, max: 100, afterBuildTicks: a => { a.ticks = UF_LINES.map(value => ({ value })); },
          ticks: { ...tick, color: t.tick, autoSkip: false }, grid: { drawOnChartArea: false, drawTicks: false } },
        o: { stack: 'uf', stackWeight: 1.5, grace: '6%', ticks: { ...tick, color: t.tick, maxTicksLimit: 5, callback(v) { return (v - this.min) / (this.max - this.min) > .06 ? +v.toPrecision(3) : ''; } }, grid: { color: t.grid } },
        p: { stack: 'uf', stackWeight: 2.2, ticks: { ...tick, color: t.tick, maxTicksLimit: 6, callback: (v, i) => i ? v.toLocaleString('en-US') : '' }, grid: { color: t.grid } },
      },
    },
    plugins: [{
      id: 'uf',
      beforeUpdate(ch) {                                       // 밝은 · 어두운 화면을 바꾸면 선 색도 따라 바뀌게(cta-score.js와 같은 규칙)
        if (ch.canvas !== cv) return;
        t = chartTheme();
        const [p, , , o, e, q] = ch.data.datasets, tg = getComputedStyle(document.documentElement).getPropertyValue('--tg').trim();
        p.borderColor = p.backgroundColor = q.borderColor = q.backgroundColor = t.body;
        e.borderColor = e.backgroundColor = tg;
        o.backgroundColor = g.o.map(v => (v >= 0 ? t.up : t.down) + '99');
      },
      beforeDatasetsDraw({ ctx, options, scales: { x, q, o } }) {
        const rule = (y, dash, a) => { ctx.globalAlpha = a; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x.left, Math.round(y) + .5); ctx.lineTo(x.right, Math.round(y) + .5); ctx.stroke(); };
        ctx.save();
        ctx.lineWidth = 1;
        ctx.fillStyle = ctx.strokeStyle = options.scales.x.ticks.color;
        ctx.globalAlpha = .1;                                  // 빈집(25 이하) 칸
        ctx.fillRect(x.left, q.getPixelForValue(25), x.width, q.getPixelForValue(0) - q.getPixelForValue(25));
        UF_LINES.forEach(v => rule(q.getPixelForValue(v), v === 50 ? [1, 3] : [6, 4], v === 50 ? .6 : .9));
        rule(o.getPixelForValue(0), [], .6);
        ctx.restore();
      },
      afterDatasetsDraw(ch) {
        const hit = ch.tooltip?.getActiveElements?.()[0], { ctx, chartArea: a } = ch;
        if (!hit) return;
        ctx.save();
        ctx.lineWidth = 1;
        ctx.strokeStyle = t.tick;
        ctx.beginPath(); ctx.moveTo(hit.element.x, a.top); ctx.lineTo(hit.element.x, a.bottom); ctx.stroke();
        ctx.restore();
      },
    }],
  });
}
