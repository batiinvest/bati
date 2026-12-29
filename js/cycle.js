// cycle.js — MARKET '경기 · 계절성' 페이지 (12-29)
// [원본] 태린이아빠 「일정 및 수주잔고」의 'OECD YOY'(경기선행지수)와 「특정업종 쏠림지수 국내」의 계절성 그래프 36개
//   경기선행지수 — 나라 · 지역 22곳의 지수와 전년비(G7 · G20 · 미국 · 한국) · 전월비(미국 · 한국). 원본은 2025-03에서 멈춰 있어 OECD 공개 자료로 이었다
//   계절성 — 지수 9개의 달마다 · 분기마다 '오른 해의 비율'과 '평균 등락'(2000년부터)
// 데이터: market_snapshot(kind = 'cycle') — 백엔드 collect_cycle.py
// 의존: config.js (sb, escapeHtml, escAttr, chartTheme, textA, dateTick, noteFold, loadingHTML, SERIES_PAL), Chart.js, us-etf.js의 ue-* 꾸밈

const CYC = { tab: 'cli', all: false, idx: 0, p: null, base: '', charts: [] };
const CYC_TABS = { cli: '경기선행지수', season: '계절성' };
const _cycPct = (v, nd = 1) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(nd) + '%';
const _cycYm = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`;

function pCycle() {
  return `
  <div class="ctas-bar"><div role="group" aria-label="보기">${Object.entries(CYC_TABS).map(([k, l]) =>
    `<button class="chip${CYC.tab === k ? ' active' : ''}" data-cyc-tab="${k}" onclick="setCycTab('${k}')">${l}</button>`).join('')}</div></div>
  <div id="cyc-body">${loadingHTML()}</div>`;
}

async function loadCycle() {
  const body = document.getElementById('cyc-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('base_date,payload').eq('kind', 'cycle').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('cyc-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 계산된 자료가 없습니다.</div>'; return; }
    CYC.p = data[0].payload; CYC.base = data[0].base_date;
    _cycDraw();
  } catch (e) {
    console.warn('[경기 · 계절성]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}
function unloadCycle() { CYC.charts.forEach(c => c.destroy()); CYC.charts = []; }

function setCycTab(k) { CYC.tab = k; chipOn('cyc-tab', k); if (CYC.p) _cycDraw(); }
function setCycAll(v) { CYC.all = v; _cycDraw(); }
function setCycIdx(i) { CYC.idx = i; _cycDraw(); }

function _cycDraw() {
  const body = document.getElementById('cyc-body');
  if (!body) return;
  unloadCycle();
  if (CYC.tab === 'season') { body.innerHTML = _cycSeason(CYC.p.season); return; }
  body.innerHTML = _cycCli(CYC.p.cli);
  const c = CYC.p.cli, name = Object.fromEntries(c.areas), cut = v => CYC.all ? v.slice(12) : v.slice(-60);     // 전체 = 전년비가 생기는 2018년부터
  _cycChart('cyc-yoy', cut(c.months), [['KOR', 0], ['USA', 1], ['G7', 2], ['G20', 4]].map(([a, i]) => [name[a], cut(c.yoy[a]), SERIES_PAL[i]]), 2);
  _cycChart('cyc-mom', cut(c.months), [['KOR', 0], ['USA', 1]].map(([a, i]) => [name[a], cut(c.mom[a]), SERIES_PAL[i]]), 2);
}

// ── 경기선행지수 ─────────────────────────────────────────────
function _cycCli(c) {
  const last = c.months.length - 1, name = Object.fromEntries(c.areas), key = a => `<span><i style="background:${SERIES_PAL[a[1]]}"></i>${escapeHtml(name[a[0]])}</span>`;
  const cols = [last - 12, last - 2, last - 1, last].filter(i => i >= 0);
  const top = ['KOR', 'USA', 'G7', 'G20'], rows = [...top, ...c.areas.map(a => a[0]).filter(a => !top.includes(a))];
  const f = v => v == null ? '—' : v.toFixed(2);
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">OECD가 매달 내는 지수입니다. <b>100이 긴 기간의 평균</b>이고, 몇 달 뒤 경기가 어느 쪽으로 돌지 미리 보려고 만든 숫자입니다.</div>
    <div class="ue-asof"><b>${_cycYm(c.months[last])}분까지</b></div></div>
  <div class="ue-tabs" role="group" aria-label="기간">${[[false, '최근 5년'], [true, '2018년부터']].map(([v, l]) => `<button class="chip chip-sm${CYC.all === v ? ' active' : ''}" aria-pressed="${CYC.all === v}" onclick="setCycAll(${v})">${l}</button>`).join('')}</div>
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">1년 전과 비교</span></div>
      <div class="ue-chart ue-chart-sm"><canvas id="cyc-yoy" role="img" aria-label="경기선행지수 전년비 — 한국 · 미국 · G7 · G20"></canvas></div>
      <div class="ue-legend">${[['KOR', 0], ['USA', 1], ['G7', 2], ['G20', 4]].map(key).join('')}</div></div>
    <div class="card"><div class="card-header"><span class="card-title">한 달 전과 비교</span></div>
      <div class="ue-chart ue-chart-sm"><canvas id="cyc-mom" role="img" aria-label="경기선행지수 전월비 — 한국 · 미국"></canvas></div>
      <div class="ue-legend">${[['KOR', 0], ['USA', 1]].map(key).join('')}</div></div>
  </div>
  <div class="card" style="margin-top:1rem"><div class="card-header"><span class="card-title">나라 · 지역 ${rows.length}곳</span></div>
    <table class="ue-tbl cyc-tbl"><thead><tr><th>나라 · 지역</th>${cols.map(i => `<th class="ue-n${i === last - 2 ? ' cyc-pc' : ''}">${c.months[i].slice(2).replace('-', '.')}</th>`).join('')}<th class="ue-n">1년 전 대비</th></tr></thead>
    <tbody>${rows.map(a => { const v = c.level[a], y = v[last] != null && v[last - 12] ? v[last] / v[last - 12] - 1 : null;
      return `<tr><td>${escapeHtml(name[a])}</td>${cols.map(i => `<td class="ue-n${i === last - 2 ? ' cyc-pc' : ''}">${f(v[i])}</td>`).join('')}
        <td class="ue-n" style="color:${!y ? 'var(--text1)' : y > 0 ? 'var(--up)' : 'var(--down)'}">${_cycPct(y)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="ctas-foot">${noteFold('cyc-cli', '계산 방법 · 자료', `
    <b>1년 전과 비교</b>는 이달 지수 ÷ 열두 달 전 지수 − 1, <b>한 달 전과 비교</b>는 이달 지수 ÷ 지난달 지수 − 1입니다. 태린이아빠 '일정 및 수주잔고'의 식과 같습니다.<br>
    자료는 OECD 경기선행지수(진폭 조정)입니다. OECD는 새 달을 낼 때 지난 몇 해의 값도 함께 고칩니다. 그래서 원본 엑셀에 남은 2025년 3월까지의 숫자와는 조금 다릅니다(전년비 차이 최대 1.0%p).
    매달 중순에 새 달이 나옵니다.`)}</div>`;
}

function _cycChart(id, labels, sets, nd) {
  const cv = document.getElementById(id), t = chartTheme();
  if (!cv) return;
  CYC.charts.push(new Chart(cv.getContext('2d'), {
    type: 'line',
    data: { labels: labels.map(m => m + '-01'), datasets: sets.map(([label, d, col]) => ({
      label, data: d.map(v => v == null ? null : v * 100), borderColor: col, backgroundColor: col, borderWidth: 1.6, pointRadius: 0, pointHoverRadius: 3, spanGaps: true })) },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, callbacks: {
        title: a => _cycYm(a[0].label), label: c => c.parsed.y == null ? null : ` ${c.dataset.label} ${_cycPct(c.parsed.y / 100, nd)}` } } },
      scales: { x: { grid: { color: t.grid }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 7, maxRotation: 0, callback: dateTick(labels.map(m => m + '-01')) } },
        y: { grid: { color: gridMark(0, textA(.45)) }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 6, callback: v => (v < 0 ? '−' : '') + Math.abs(+v.toFixed(2)) + '%' } } },
    },
  }));
}

// ── 계절성 ───────────────────────────────────────────────────
function _cycSeason(s) {
  const it = s.items[CYC.idx] || s.items[0], now = new Date(), mo = now.getMonth(), qu = Math.floor(mo / 3);
  const cols = (d, names, on) => `<div class="cyc-cols${names.length > 6 ? ' many' : ''}" style="--n:${names.length}">${names.map((n, i) => {
    const r = d.n[i] ? d.up[i] / d.n[i] : null, a = d.avg[i];
    return `<div class="cyc-col${i === on ? ' on' : ''}" title="${escAttr(`${n} — ${d.n[i]}번 가운데 ${d.up[i]}번 오름, 평균 ${_cycPct(a)}`)}">
      <b>${r == null ? '—' : Math.round(r * 100)}</b><span class="cyc-bar"><i style="height:${r == null ? 0 : (r * 100).toFixed(0)}%"></i></span>
      <em>${n}</em><small style="color:${!a ? 'var(--text2)' : a > 0 ? 'var(--up)' : 'var(--down)'}">${a == null ? '—' : _cycPct(a).replace('%', '')}</small></div>`; }).join('')}</div>`;
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">2000년부터 해마다 그 달(분기)에 <b>오른 해가 몇 퍼센트였는지</b>와 <b>평균 등락</b>입니다. 지난 기록일 뿐, 올해도 그렇다는 뜻은 아닙니다.</div>
    <div class="ue-asof"><b>${_cycYm(s.to)}까지</b></div></div>
  <div class="ue-tabs" role="group" aria-label="지수">${s.items.map((x, i) => `<button class="chip${x === it ? ' active' : ''}" aria-pressed="${x === it}" onclick="setCycIdx(${i})">${escapeHtml(x.n)}</button>`).join('')}</div>
  <div class="ue-grid2 cyc-grid">
    <div class="card"><div class="card-header"><span class="card-title">달마다</span></div>${cols(it.m, Array.from({ length: 12 }, (_, i) => `${i + 1}월`), mo)}</div>
    <div class="card"><div class="card-header"><span class="card-title">분기마다</span></div>${cols(it.q, ['1분기', '2분기', '3분기', '4분기'], qu)}</div>
  </div>
  <div class="ctas-cap">막대와 위 숫자는 오른 해의 비율(%), 아래 숫자는 평균 등락(%)입니다. 밝은 칸이 이번 달(분기)입니다.</div>
  <div class="ctas-foot">${noteFold('cyc-season', '계산 방법 · 자료', `
    달마다 = 이달 마지막 종가 ÷ 지난달 마지막 종가 − 1, 분기마다 = 분기 마지막 종가 ÷ 앞 분기 마지막 종가 − 1. 이 지수는 ${it.m.n.reduce((a, b) => a + b, 0)}달을 셌습니다(${_cycYm(it.from)} 종가부터).
    아직 끝나지 않은 달과 분기는 넣지 않습니다.<br>
    자료는 한국투자증권 지수 월봉입니다. 태린이아빠의 그래프와 맞춰 보니 3월과 1분기는 지수 9개 모두 같았고, 나머지 달은 센 해의 수는 같은데 평균이 0.0~1%p 다릅니다.
    원본에는 그림의 숫자만 있고 바탕 자료가 없어 까닭은 확인하지 못했습니다.`)}</div>`;
}
