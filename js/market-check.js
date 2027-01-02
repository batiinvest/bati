// market-check.js — MARKET '시장 점검' 페이지 (12-29)
// [원본] 태린이아빠 코랩 코드 다섯 — 'BOFA 열화판'(과열도) · '코포크지표 중장기추세' 둘(장기 추세) · '피어앤그리드 월간'(월간 심리)
//   · '주도업종의 힘이 빠지는지를 체크하는 방법'(반도체 힘) · '톰리 시장 형세 판단'(바닥 확인 — 선행 PER은 원본처럼 손으로 넣는다)
// 데이터: market_snapshot(kind = 'mcheck') — 백엔드 collect_market_check.py(아침 07:50 · 09:20)
// 의존: config.js(chartTheme, textA, gridMark, dateTick, posRuler, noteFold, SERIES_PAL), Chart.js, us-etf.js의 ue-* 꾸밈
// mcLine은 cycle.js(임기 · 반도체 사이클 · 생산자 물가)도 쓴다

const MC = { tab: 'heat', idx: 0, speed: 'slow', view: 'cop', mood: 'spx', all: false, p: null, charts: [] };
const MC_TABS = { heat: '과열도', cop: '장기 추세', mfg: '월간 심리', semi: '반도체 힘', floor: '바닥 확인' };
const MC_VIEW = { cop: '코포크', rsi: 'RSI', sto: '스토캐스틱', osc: 'MACD' };
const MC_LV = { strong: '강세', peak: '고점 경계', normal: '정상', careful: '주의', neutral: '중립', risk: '위험', weak_up: '약세 반등',
  dump: '투매 진행', dump_up: '투매 후 반등', fade1: '피크아웃 경고', fade2: '피크아웃 강경고', none: '데이터 부족' };      // 원본 단계 이름 그대로
const MC_NOW = ['20일선 위 종목 비율', '60일선 위 종목 비율', '200일선 위 종목 비율', '60일 수익률 플러스 비율', 'Breadth Score', 'Breadth Score MA5', 'Breadth Diff',
  '3일 기울기', '5일 기울기', '10일 기울기', '최근 10일 하락 일수', '20일 고점 대비 Breadth'];                           // 원본 '현재값' 12줄의 이름과 차례
const MC_DAY = ['20일선 위', '60일선 위', '200일선 위', '60일 플러스', 'Breadth Score MA5', 'Breadth Diff', '5일 기울기', '10일 기울기', '20일 고점 대비', 'Bearish Divergence', 'Strong Bearish Divergence'];
const MC_PART = { risk: ['하이일드 ÷ 국채', 1.2], credit: ['하이일드 ÷ 우량 회사채', 1.0], style: ['대형주 쏠림', .8], spy: ['S&P500의 200일선 거리', .8], qqq: ['나스닥100의 200일선 거리', .8] };
const _mcN = (v, nd = 1) => v == null ? '—' : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('ko-KR', { minimumFractionDigits: nd, maximumFractionDigits: nd });
const _mcS = (v, nd = 1, u = '') => v == null ? '—' : (v > 0 ? '+' : '') + _mcN(v, nd) + u;
const _mcCol = v => !v ? 'var(--text1)' : v > 0 ? 'var(--up)' : 'var(--down)';

function pMarketCheck() {
  return `
  <div class="ctas-bar"><div role="group" aria-label="보기" style="flex-wrap:wrap">${Object.entries(MC_TABS).map(([k, l]) =>
    `<button class="chip${MC.tab === k ? ' active' : ''}" data-mc-tab="${k}" onclick="setMcTab('${k}')">${l}</button>`).join('')}</div></div>
  <div id="mc-body">${loadingHTML()}</div>`;
}

async function loadMarketCheck() {
  const body = document.getElementById('mc-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'mcheck').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('mc-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다. 매일 아침에 채워집니다.</div>'; return; }
    MC.p = data[0].payload;
    _mcDraw();
  } catch (e) {
    console.warn('[시장 점검]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}
function unloadMarketCheck() { MC.charts.forEach(c => c.destroy()); MC.charts = []; }

function setMcTab(k) { MC.tab = k; chipOn('mc-tab', k); if (MC.p) _mcDraw(); }
function mcSet(k, v) { MC[k] = v; _mcDraw(); }

function _mcDraw() {
  const body = document.getElementById('mc-body');
  if (!body) return;
  unloadMarketCheck();
  ({ heat: _mcHeat, cop: _mcCop, mfg: _mcMood, semi: _mcSemi, floor: _mcFloor })[MC.tab](body, MC.p);
}

// 선 차트 하나 — sets [[이름, 값[], 색, 점만?]…] · o { fmt, title, min, max, mark(진한 눈금), marks(더 그을 눈금), ticks(눈금을 이 값들로만), log, tick(가로 글자), every(몇 칸마다 눈금), step }
function mcLine(store, id, labels, sets, o = {}) {
  const cv = document.getElementById(id), t = chartTheme();
  if (!cv) return;
  const fmt = o.fmt || (v => _mcN(v));
  store.push(new Chart(cv.getContext('2d'), {
    type: 'line',
    data: { labels, datasets: sets.map(([label, data, col, dots]) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: dots ? 0 : 1.6, showLine: !dots,
      pointRadius: dots ? 3.5 : 0, pointHoverRadius: dots ? 5 : 3, spanGaps: true, order: dots ? 0 : 1 })) },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, callbacks: {
        title: a => o.title ? o.title(a[0].label) : a[0].label, label: c => c.parsed.y == null ? null : ` ${c.dataset.label} ${fmt(c.parsed.y)}` } } },
      scales: { x: { grid: { color: t.grid }, ...(o.every ? { afterBuildTicks: ax => { ax.ticks = ax.ticks.filter(k => k.value % o.every === 0); } } : {}), ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 7, maxRotation: 0, callback: o.tick || dateTick(labels) } },
        y: { type: o.log ? 'logarithmic' : 'linear', min: o.min, max: o.max,
          ...(o.ticks || o.marks ? { afterBuildTicks: ax => { ax.ticks = (o.ticks || [...new Set([...ax.ticks.map(k => k.value), ...o.marks])].sort((a, b) => a - b)).map(value => ({ value })); } } : {}), grid: { color: o.mark == null ? t.grid : gridMark(o.mark, textA(.45)) },
          ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 6, autoSkip: !o.ticks, stepSize: o.step, callback: v => o.marks && !v ? '' : fmt(v, true) } } },
    },
  }));
}
const mcKey = sets => `<div class="ue-legend">${sets.map(([n, c]) => `<span><i style="background:${c}"></i>${escapeHtml(n)}</span>`).join('')}</div>`;
const mcCard = (id, title, sub, aria, key = '') => `<div class="card"><div class="card-header"><span class="card-title">${title}</span>${sub ? `<span class="card-sub ph-on">${sub}</span>` : ''}</div>
    <div class="ue-chart ue-chart-sm"><canvas id="${id}" role="img" aria-label="${escAttr(aria || title)}"></canvas></div>${key || '<div class="mc-gap"></div>'}</div>`;
// 칸이 많은 표 — 넓은 화면은 표 그대로, 휴대폰은 한 줄을 칸 이름과 함께 네 칸씩 쌓는다(첫 칸 왼쪽 · tail이면 끝 칸이 첫 줄 오른쪽). 칸은 이미 만든 HTML
const mcStack = (key, head, rows, tail) => `<div class="tbl-fold mc-fold${TBL_OPEN.has(key) ? ' all' : ''}" data-fold="${key}"><div class="mc-scroll"><table class="ue-tbl tg-stack mc-stack${tail ? ' mc-tail' : ''}">
    <thead><tr>${head.map((h, i) => `<th${i ? ' class="ue-n"' : ''}>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ` class="ue-n" data-label="${escAttr(head[i])}"` : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${rows.length > 8 ? `<div class="tbl-fold-b"><button class="chip chip-sm" aria-expanded="${TBL_OPEN.has(key)}" onclick="toggleTblFold(this)" data-more="${rows.length - 5}">${_tblFoldLabel(TBL_OPEN.has(key), rows.length - 5)}</button></div>` : ''}</div>`;
const mcChips = (label, pairs, on, fn) => `<div class="ue-tabs" role="group" aria-label="${label}">${pairs.map(([k, l]) =>
  `<button class="chip chip-sm${k === on ? ' active' : ''}" aria-pressed="${k === on}" onclick="${fn(k)}">${escapeHtml(l)}</button>`).join('')}</div>`;
const mcYm = m => `${m.slice(0, 4)}년 ${+m.slice(5, 7)}월`;
const mcMon = a => a.map(m => m + '-01');
const mcHead = (html, asof) => `<div class="ue-head"><div class="ue-lede ctas-lede">${html}</div><div class="ue-asof"><b>${asof}</b></div></div>`;
const mcBig = (v, unit, ruler, text) => `<div class="mc-now"><div class="mc-big">${v}<small>${unit}</small></div>${ruler}<p>${text}</p></div>`;

// ── 과열도 ───────────────────────────────────────────────────
function _mcHeat(body, p) {
  const h = p.heat, v = h.heat[h.heat.length - 1], C = SERIES_PAL, gap = h.gap || [];
  const why = gap.length
    ? `<b>시장이 식었다는 뜻이 아니라 셈하지 못했다는 뜻입니다.</b> 야후가 미국 휴장일(${gap.join(' · ')})에 VIX 값만 보내 1년 평균과 200일 평균이 끊겼습니다.`
    : h.trend && h.raw < 2.5 ? `S&P500이 200일 평균 위에 있고 그 평균도 오르는 중이라 2.5보다 낮게는 적지 않습니다. 그대로 셈하면 ${_mcN(h.raw)}입니다.`
    : h.trend ? 'S&P500이 200일 평균 위에 있고 그 평균도 오르는 중입니다.' : 'S&P500이 200일 평균 아래이거나 그 평균이 내려가는 중입니다.';
  body.innerHTML = `
  ${mcHead('미국 시장에 돈이 얼마나 들떠 있는지를 0~10으로 봅니다. <b>7.5 위는 과열</b>, <b>2 아래는 식은 상태</b>입니다.', `${p.asof} 종가 기준`)}
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">지금</span></div>
      ${mcBig(_mcN(v), ' / 10', posRuler(v * 10, { ticks: [20, 75], aria: `과열도 10점 가운데 ${_mcN(v)}` }),
        why)}
      <table class="ue-tbl"><tbody>${Object.entries(MC_PART).map(([k, [n, w]]) => `<tr><td>${n}</td><td class="ue-n">${_mcN(h.parts[k])}</td></tr>`).join('')}</tbody></table></div>
    <div class="card"><div class="card-header"><span class="card-title">충격 신호</span><span class="card-sub ph-on">${h.on ? '켜짐' : '꺼짐'}</span></div>
      <table class="ue-tbl"><thead><tr><th>보는 것</th><th class="ue-n">지금</th><th class="ue-n">켜지는 값</th></tr></thead><tbody>
        <tr><td>VIX 사흘 변화</td><td class="ue-n">${_mcS(h.vix3, 1, '%')}</td><td class="ue-n">+30% 이상</td></tr>
        <tr><td>하이일드 ÷ 우량 회사채 닷새 변화</td><td class="ue-n">${_mcS(h.cr5, 1, '%')}</td><td class="ue-n">−2% 이하</td></tr></tbody></table>
      <div class="ctas-cap" style="padding-bottom:12px">${h.d[0].slice(0, 4)}년부터 켜진 날은 ${h.shock.length}일입니다.${h.shock.length ? ` 마지막은 ${h.shock[h.shock.length - 1]}입니다.` : ''} 앞날을 맞히는 신호가 아니라, 이미 충격이 왔다는 표시입니다.</div></div>
  </div>
  <div class="card mc-pick"><div class="card-header"><span class="card-title">S&amp;P500 · 나스닥100과 과열도</span><span class="card-sub ph-on">${h.d[0].slice(0, 4)}년 첫날 = 100</span></div>
    <div class="ue-chart"><canvas id="mc-c1" role="img" aria-label="${h.d[0].slice(0, 4)}년부터 S&P500 · 나스닥100과 과열도"></canvas></div>
    ${mcKey([['S&P500', C[0]], ['나스닥100', C[2]], ['과열도(오른쪽 눈금)', C[1]], ['충격 신호가 켜진 날', C[3]]])}</div>
  <div class="ctas-foot">${noteFold('mc-heat', '계산 방법 · 자료', `
    다섯 가지를 저마다 지난 1년과 견준 표준점수로 바꿔 0~10으로 만들고, 1.2 · 1.0 · 0.8 · 0.8 · 0.8의 무게로 섞어 열흘 평균을 냅니다. 대형주 쏠림은 S&P500 종목을 똑같이 담은 ETF(RSP)가 보통 S&P500보다 처질수록 커집니다.<br>
    S&P500이 200일 평균 위이고 그 평균이 20일 전보다 높으면 2.5를 바닥으로 둡니다. 가로 점선은 7.5와 2.0입니다. 처음 1년은 견줄 지난 값이 없어 0입니다.<br>
    평균을 낼 날 가운데 하루라도 값이 비면 그 평균은 셈하지 않고, 과열도는 0으로 적힙니다. 식과 숫자는 이런 점까지 태린이아빠의 코드 그대로입니다. 자료는 야후 파이낸스 일봉(배당 반영)입니다.`)}</div>`;
  _mcHeatChart(h);
}

// 원본처럼 한 장 — 왼쪽 눈금은 두 지수(첫날 = 100), 오른쪽 눈금은 과열도(점선) · 충격(점) · 7.5와 2.0 선
function _mcHeatChart(h) {
  const cv = document.getElementById('mc-c1'), t = chartTheme(), C = SERIES_PAL, on = new Set(h.shock), tick = { color: t.tick, font: { size: 11 }, maxTicksLimit: 6 };
  if (!cv) return;
  const line = (label, data, col, x = {}) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: 1.4, pointRadius: 0, pointHoverRadius: 3, order: 2, ...x });
  const right = { yAxisID: 'y1' }, bar = v => line('_' + v, h.d.map(() => v), textA(.5), { ...right, borderWidth: 1, borderDash: [5, 4], pointHoverRadius: 0, order: 3 });
  MC.charts.push(new Chart(cv.getContext('2d'), {
    type: 'line',
    data: { labels: h.d, datasets: [line('S&P500', h.spy, C[0]), line('나스닥100', h.qqq, C[2]), line('과열도', h.heat, C[1], { ...right, borderWidth: 1.2, borderDash: [4, 2], order: 1 }),
      line('충격', h.d.map((d, i) => on.has(d) ? h.heat[i] : null), C[3], { ...right, showLine: false, pointRadius: innerWidth < 760 ? 1.8 : 2.6, order: 0 }), bar(7.5), bar(2)] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8,
        filter: c => c.dataset.label[0] !== '_' && c.parsed.y != null,
        callbacks: { label: c => c.dataset.label === '충격' ? ' 충격 신호 켜짐' : ` ${c.dataset.label} ${_mcN(c.parsed.y, c.dataset.yAxisID ? 1 : 0)}` } } },
      scales: { x: { grid: { color: t.grid }, ticks: { ...tick, maxTicksLimit: 7, maxRotation: 0, callback: dateTick(h.d) } },
        y: { grid: { color: t.grid }, ticks: { ...tick, callback: v => _mcN(v, 0) } },
        y1: { position: 'right', min: 0, max: 10, grid: { drawOnChartArea: false }, ticks: { ...tick, stepSize: 2.5, callback: v => _mcN(v) } } },
    },
  }));
}

// ── 장기 추세(코포크) ──────────────────────────────────────────
function _mcCop(body, p) {
  const it = p.cop[MC.idx] || p.cop[0], s = it[MC.speed], C = SERIES_PAL, v = MC.view, last = a => a[a.length - 1], prev = a => a[a.length - 2];
  const nd = v === 'cop' || v === 'osc' ? 1 : 0, dir = a => last(a) > prev(a) ? '오르는 중' : '내려가는 중';
  body.innerHTML = `
  ${mcHead('여러 달의 수익률을 섞어 <b>큰 흐름이 돌아서는 때</b>를 봅니다. 0 아래로 깊이 내려갔다가 위로 고개를 들면 바닥을 지난 것으로 읽습니다.', `${mcYm(last(s.m))}까지`)}
  <div class="card"><div class="card-header"><span class="card-title">지수 넷</span></div>
    <table class="ue-tbl"><thead><tr><th>지수</th><th class="ue-n">느린 것</th><th class="ue-n mc-pc">한 달 전</th><th class="ue-n">빠른 것</th><th class="ue-n mc-pc">한 달 전</th></tr></thead>
    <tbody>${p.cop.map(x => `<tr><td>${x.n}</td>${['slow', 'fast'].map(k => `<td class="ue-n"><b>${_mcN(last(x[k].cop))}</b> <span class="mc-dir">${dir(x[k].cop)}</span></td><td class="ue-n mc-pc">${_mcN(prev(x[k].cop))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="mc-pick">${mcChips('지수', p.cop.map((x, i) => [i, x.n]), MC.idx, k => `mcSet('idx',${k})`)}${mcChips('빠르기', [['slow', '느린 것'], ['fast', '빠른 것']], MC.speed, k => `mcSet('speed','${k}')`)}${mcChips('보조 지표', Object.entries(MC_VIEW), v, k => `mcSet('view','${k}')`)}</div>
  <div class="ue-grid2">
    ${mcCard('mc-c1', it.n, '달마다 마지막 값')}
    ${mcCard('mc-c2', v === 'cop' ? '코포크' : `코포크의 ${MC_VIEW[v]}`, MC.speed === 'slow' ? '14달 + 11달 수익률' : '4달 + 6달 수익률')}
  </div>
  <div class="ctas-foot">${noteFold('mc-cop', '계산 방법 · 자료', `
    <b>느린 것</b>은 14달 수익률과 11달 수익률을 더해 열 달 지수평균을 냅니다. <b>빠른 것</b>은 4달과 6달을 더해 석 달 평균을 냅니다. RSI · 스토캐스틱 · MACD는 주가가 아니라 이 값에 다시 셈한 것입니다.<br>
    이번 달은 마지막 날 값이 두 번 들어가 달이 끝나면 조금 달라집니다. 태린이아빠의 식이 그렇게 되어 있어 그대로 두었습니다. 자료는 야후 파이낸스 지수(2000년부터)입니다.`)}</div>`;
  const t = { title: mcYm };
  mcLine(MC.charts, 'mc-c1', mcMon(s.m), [[it.n, s.px, C[0]]], { ...t, fmt: x => _mcN(x, 0), log: true });
  mcLine(MC.charts, 'mc-c2', mcMon(s.m), [[MC_VIEW[v], s[v], C[1]]], { ...t, fmt: x => _mcN(x, nd), ...(v === 'rsi' || v === 'sto' ? { min: 0, max: 100, mark: 50, step: 25 } : { mark: 0 }) });
}

// ── 월간 심리 ─────────────────────────────────────────────────
function _mcMood(body, p) {
  const s = p.mfg[MC.mood], C = SERIES_PAL, n = s.f.length - 1, name = MC.mood === 'spx' ? 'S&P500' : '나스닥';
  const f = s.f.map(v => v / 100), osc = s.osc.map(v => v == null ? null : v / 100);     // 원본처럼 0~1로 보인다(저장은 ×100)
  body.innerHTML = `
  ${mcHead('날마다가 아니라 <b>달마다</b> 보는 미국 시장 심리입니다. 0에 가까우면 겁먹은 때, 1에 가까우면 욕심이 큰 때입니다.', `${mcYm(s.m[n])}까지`)}
  ${mcChips('지수', [['spx', 'S&P500'], ['ndx', '나스닥']], MC.mood, k => `mcSet('mood','${k}')`)}
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">지금</span></div>
      ${mcBig(_mcN(f[n], 2), ' / 1', posRuler(s.f[n], { ticks: [25, 50, 75], past: [[s.f[n - 1], '한 달 전'], [s.f[n - 12], '1년 전']], aria: `월간 심리 ${_mcN(f[n], 2)}` }),
        `한 달 전 ${_mcN(f[n - 1], 2)}, 1년 전 ${_mcN(f[n - 12], 2)}입니다. 2017년 8월부터의 범위는 ${_mcN(Math.min(...f), 2)}~${_mcN(Math.max(...f), 2)}입니다.`)}</div>
    ${mcCard('mc-c1', name, '달마다 마지막 값')}
    ${mcCard('mc-c2', '월간 심리')}
    ${mcCard('mc-c3', '심리의 힘', '0 위면 좋아지는 중')}
  </div>
  <div class="ctas-foot">${noteFold('mc-mfg', '계산 방법 · 자료', `
    125달 평균과의 거리, 열 달 RSI, 10년과 5년 금리의 차이, VIX(거꾸로), 하이일드 ÷ 국채를 저마다 0~1로 늘여 20%씩 섞습니다. 늘이는 기준이 받은 기간 전체의 가장 낮은 값과 높은 값이라, 새 기록이 나오면 지난 값도 조금 바뀝니다.
    심리의 힘은 여섯 달과 열아홉 달 지수평균의 차이에서 그 여섯 달 평균을 뺀 값입니다. 식은 태린이아빠의 코드 그대로이고 자료는 야후 파이낸스입니다.`)}</div>`;
  const L = mcMon(s.m), t = { title: mcYm };
  mcLine(MC.charts, 'mc-c1', L, [[name, s.px, C[0]]], { ...t, fmt: x => _mcN(x, 0), log: true });
  mcLine(MC.charts, 'mc-c2', L, [['심리', f, C[1]]], { ...t, fmt: x => _mcN(x, 2), min: 0, max: 1, mark: .5, step: .25 });
  mcLine(MC.charts, 'mc-c3', L, [['힘', osc, C[4]]], { ...t, fmt: x => _mcN(x, 3), mark: 0 });
}

// ── 반도체 힘 ─────────────────────────────────────────────────
function _mcSemi(body, p) {
  const s = p.semi, C = SERIES_PAL, t = chartTheme(), v = s.score[s.score.length - 1], rows = MC.all ? s.items : s.items.slice(0, 15);
  const on = x => x == null ? '—' : x ? '위' : '<span class="mc-dim">아래</span>', yes = x => x ? '<b>해당</b>' : '<span class="mc-dim">아님</span>';
  const pct = (a, n) => n ? _mcN(a / n * 100) + '%' : '—';
  body.innerHTML = `
  ${mcHead(`주도 업종의 힘이 빠지는지를 <b>몇 종목이 함께 오르는지</b>로 봅니다. 미국 · 한국 · 일본 · 대만의 반도체 · AI 하드웨어 ${s.n}종목입니다.`, `${p.asof} 종가 기준`)}
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">지금</span><span class="card-sub ph-on">${MC_LV[s.lv] || ''}</span></div>
      ${mcBig(_mcN(v), ' / 100', posRuler(v, { ticks: [35, 50, 60, 70], aria: `Breadth Score 5일 평균 ${_mcN(v)}` }), `5일 전보다 ${_mcS(s.now[8])}, 10일 전보다 ${_mcS(s.now[9])}입니다.`)}
      <table class="ue-tbl"><tbody>${MC_NOW.map((n, i) => `<tr><td>${n}</td><td class="ue-n">${_mcN(s.now[i])}</td></tr>`).join('')}
        <tr><td>Bearish Divergence</td><td class="ue-n">${yes(s.div[0])}</td></tr><tr><td>Strong Bearish Divergence</td><td class="ue-n">${yes(s.div[1])}</td></tr></tbody></table></div>
    <div class="card"><div class="card-header"><span class="card-title">오른 종목과 내린 종목</span></div>
      <table class="ue-tbl mc-cnt"><thead><tr><th>기간</th>${['오름', '내림', '보합', '전체', '오름 비율', '내림 비율'].map(h => `<th class="ue-n">${h}</th>`).join('')}</tr></thead>
        <tbody>${s.cnt.map(([l, a, b, z, n]) => `<tr><td>${l}</td>${[a, b, z, n, pct(a, n), pct(b, n)].map(x => `<td class="ue-n">${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="ue-chart ue-chart-sm"><canvas id="mc-c0" role="img" aria-label="기간마다 오른 종목 수와 내린 종목 수"></canvas></div>${mcKey([['오름', t.up], ['내림', t.down]])}</div>
    ${mcCard('mc-c1', '이동평균 위 종목 비율', '%', '', mcKey([['20일선', C[0]], ['60일선', C[1]], ['200일선', C[2]]]))}
    ${mcCard('mc-c2', 'Breadth Score', '', '', mcKey([['그날', C[1] + '66'], ['5일 평균', C[1]]]))}
    ${mcCard('mc-c3', 'Breadth 기울기', '점수 변화', '', mcKey([['5일', C[0]], ['10일', C[1]]]))}
    ${mcCard('mc-c4', `${s.n}종목 동일 비중 지수와 Breadth`, `${s.d[0].slice(0, 7).replace('-', '.')} = 100`, '', mcKey([['동일 비중 지수', C[0]], ['Breadth Score 5일 평균(오른쪽 눈금)', C[1]], [`Strong Bearish Divergence ${s.strong.length}일`, C[3]]]))}
  </div>
  <div class="card mc-pick"><div class="card-header"><span class="card-title">최근 ${s.recent.length}거래일</span></div>
    ${mcStack('semi-days', ['날짜', ...MC_DAY, '위험 단계'], s.recent.map(r => [r[0].slice(2).replaceAll('-', '.'), ...r.slice(1, 6).map(x => _mcN(x)), ...r.slice(6, 10).map(x => _mcS(x)), yes(r[10]), yes(r[11]), `<b>${MC_LV[r[12]]}</b>`]), true)}</div>
  <div class="card mc-pick"><div class="card-header"><span class="card-title">종목</span><span class="card-sub">1달 수익 큰 순</span></div>
    <table class="ue-tbl"><thead><tr><th>종목</th><th class="ue-n">1달</th><th class="ue-n">3달</th><th class="ue-n mc-pc">6달</th><th class="ue-n mc-pc">20일선</th><th class="ue-n">60일선</th><th class="ue-n">200일선</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td class="ue-name"><b>${escapeHtml(r[1])}</b></td><td class="ue-n" style="color:${_mcCol(r[2])}">${_mcS(r[2], 1, '%')}</td><td class="ue-n">${_mcS(r[3], 1, '%')}</td><td class="ue-n mc-pc">${_mcS(r[4], 1, '%')}</td>
      <td class="ue-n mc-pc">${on(r[5])}</td><td class="ue-n">${on(r[6])}</td><td class="ue-n">${on(r[7])}</td></tr>`).join('')}</tbody></table>
    <button class="btn btn-sm al-more" aria-expanded="${MC.all}" onclick="mcSet('all',${!MC.all})">${MC.all ? '접기' : `${s.items.length}종목 모두 보기`}</button></div>
  <div class="ctas-foot">${noteFold('mc-semi', '계산 방법 · 자료', `
    <b>Breadth Score</b>는 20일 · 60일 · 200일 평균 위에 있는 종목의 비율과 60일 전보다 오른 종목의 비율을 20 · 35 · 25 · 20으로 섞은 점수(0~100)입니다. <b>MA5</b>는 그 5일 평균, <b>Diff</b>는 그날 점수에서 5일 평균을 뺀 값, <b>기울기</b>는 5일 평균이 며칠 전보다 얼마나 달라졌는지입니다.<br>
    <b>단계</b> — 70 이상은 기울기(5일)가 오르면 강세, 내리면 고점 경계. 60 이상은 정상. 50 이상은 기울기가 내리면 주의, 아니면 중립. 35 이상은 10일 기울기가 내리면 위험, 아니면 약세 반등. 35 아래는 기울기가 내리면 투매 진행, 아니면 투매 후 반등입니다.<br>
    <b>Bearish Divergence</b>는 지수가 20일 최고의 1% 안에 있는데 점수(5일 평균)는 20일 최고보다 10 넘게 낮고 내려가는 때입니다. 20 넘게 낮으면 Strong이고, 그날을 그림에 세로줄로 적습니다.<br>
    종목 목록과 식은 태린이아빠의 코드 그대로이고 자료는 야후 파이낸스 3년치(배당 반영)입니다.`)}</div>`;
  const one = { fmt: x => _mcN(x) };
  _mcSemiBars(s);
  mcLine(MC.charts, 'mc-c1', s.d, [['20일선', s.ma['20'], C[0]], ['60일선', s.ma['60'], C[1]], ['200일선', s.ma['200'], C[2]]], { ...one, min: 0, max: 100, ticks: [0, 30, 50, 70, 100] });
  mcLine(MC.charts, 'mc-c2', s.d, [['그날', s.day, C[1] + '66'], ['5일 평균', s.score, C[1]]], { ...one, min: 0, max: 100, ticks: [0, 35, 50, 60, 70, 100] });
  mcLine(MC.charts, 'mc-c3', s.d, [['5일', s.sl5, C[0]], ['10일', s.sl10, C[1]]], { fmt: x => _mcS(x), mark: 0, marks: [-10, 10] });
  _mcSemiOver(s);
}

function _mcSemiBars(s) {      // 원본 첫 그림 — 기간마다 오른 종목 수와 내린 종목 수
  const cv = document.getElementById('mc-c0'), t = chartTheme(), tick = { color: t.tick, font: { size: 11 } };
  if (cv) MC.charts.push(new Chart(cv.getContext('2d'), {
    type: 'bar',
    data: { labels: s.cnt.map(r => r[0]), datasets: [['오름', 1, t.up], ['내림', 2, t.down]].map(([label, i, c]) => ({ label, data: s.cnt.map(r => r[i]), backgroundColor: c, maxBarThickness: 34 })) },
    options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, callbacks: { label: c => ` ${c.dataset.label} ${c.parsed.y}종목` } } },
      scales: { x: { grid: { display: false }, ticks: tick }, y: { beginAtZero: true, grid: { color: t.grid }, ticks: { ...tick, maxTicksLimit: 6, precision: 0 } } } },
  }));
}

function _mcSemiOver(s) {      // 원본 다섯째 그림 — 지수(왼쪽)와 점수(오른쪽), Strong Bearish Divergence 날은 세로줄
  const cv = document.getElementById('mc-c4'), t = chartTheme(), C = SERIES_PAL, tick = { color: t.tick, font: { size: 11 }, maxTicksLimit: 6 };
  if (!cv) return;
  const at = s.strong.map(d => s.d.indexOf(d)), line = (label, data, col, x = {}) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: 1.6, pointRadius: 0, pointHoverRadius: 3, spanGaps: true, ...x });
  MC.charts.push(new Chart(cv.getContext('2d'), {
    type: 'line',
    data: { labels: s.d, datasets: [line('동일 비중 지수', s.idx, C[0]), line('Breadth Score 5일 평균', s.score, C[1], { yAxisID: 'y1' })] },
    plugins: [{ id: 'mcStrong', beforeDatasetsDraw: ({ ctx, chartArea: a, scales: { x } }) => {
      ctx.save(); ctx.fillStyle = C[3]; ctx.globalAlpha = .55; at.forEach(i => ctx.fillRect(x.getPixelForValue(i) - 1, a.top, 2, a.bottom - a.top)); ctx.restore(); } }],
    options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8,
        callbacks: { label: c => c.parsed.y == null ? null : ` ${c.dataset.label} ${_mcN(c.parsed.y)}`, footer: a => at.includes(a[0]?.dataIndex) ? 'Strong Bearish Divergence' : '' } } },
      scales: { x: { grid: { color: t.grid }, ticks: { ...tick, maxTicksLimit: 7, maxRotation: 0, callback: dateTick(s.d) } }, y: { grid: { color: t.grid }, ticks: { ...tick, callback: v => _mcN(v, 0) } },
        y1: { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { ...tick, stepSize: 25 } } } },
  }));
}

// ── 바닥 확인 ─────────────────────────────────────────────────
// 선행 PER은 원본처럼 손으로 넣는다(이 기기에 기억). 판정 차례도 원본 그대로 — 20 이상이면 위험 지표를 함께 보고, 17 아래면 싸다고 본다
const MC_PER = 'bati-mc-forward-per';
function _mcPer() { try { const v = parseFloat(localStorage.getItem(MC_PER)); return v > 0 ? v : null; } catch (e) { return MC.per ?? null; } }
function setMcPer(v) {
  const n = parseFloat(v); MC.per = n > 0 ? n : null;
  try { MC.per == null ? localStorage.removeItem(MC_PER) : localStorage.setItem(MC_PER, String(MC.per)); } catch (e) { /* 저장소 차단 — 이번 화면에만 */ }
  mcSet('per', MC.per);
}
function mcPerRead(per, f) {
  if (per == null) return ['값을 넣으면 보입니다', false];
  if (per >= 20) return !f.hy_ok || !f.vix_ok ? ['비싸고 위험 지표도 높음 (고점 경고)', false] : ['비싸지만 하이일드 · VIX는 안정 (강세 여지)', false];
  return per < 17 ? ['싼 편 (저점 매력)', true] : ['중간', false];
}

function _mcFloor(body, p) {
  const f = p.floor, C = SERIES_PAL, per = _mcPer(), [say, good] = mcPerRead(per, f);
  const row = (n, now, need, [t, y]) => `<tr><td class="mc-wrap"><b>${n}</b></td><td class="ue-n">${now}</td><td class="mc-wrap ue-n">${need}</td><td class="mc-wrap ue-n"><span class="tag-q${y ? ' on' : ''}">${t}</span></td></tr>`;
  body.innerHTML = `
  ${mcHead('많이 내린 뒤 <b>바닥에서 되돌아서는 힘</b>이 있는지를 네 가지로 봅니다.', `${p.asof} 종가 기준`)}
  <div class="card"><div class="card-header"><span class="card-title">시장 형세</span>${f.spx == null ? '' : `<span class="card-sub ph-on">S&P500 <b>${_mcN(f.spx, 2)}</b></span>`}</div>
    <table class="ue-tbl"><thead><tr><th>보는 것</th><th class="ue-n">지금</th><th class="ue-n">기준</th><th class="ue-n">판단</th></tr></thead><tbody>
      ${row('열흘 평균 오른 종목 비율', `${_mcN(f.z * 100)}%<br><small class="mc-dim">최근 최저 ${_mcN(f.low * 100)}%</small>`, '61.5% 위, 최근 최저는 40% 아래', f.zbt ? ['바닥 신호 발생', true] : ['조건 못 채움', false])}
      ${row('VIX', _mcN(f.vix, 2), '20 아래', f.vix_ok ? ['안정 (공포 완화)', true] : ['높음 (시장 불안정)', false])}
      ${row('하이일드 금리 차이', `${_mcN(f.hy, 2)}%`, '3.5% 아래', f.hy_ok ? ['좁음 (위험자산 선호)', true] : ['벌어짐 (위험 경계)', false])}
      ${row('<label for="mc-per">선행 PER</label>', `<input class="mc-per" id="mc-per" type="number" inputmode="decimal" step="0.1" min="0" placeholder="예: 21.3" value="${per ?? ''}" onchange="setMcPer(this.value)">`, '17 아래면 쌈, 20 이상이면 비쌈', [say, good])}</tbody></table></div>
  ${f.s?.length ? mcCard('mc-c1', '열흘 평균 오른 종목 비율', '', '', mcKey([['열흘 평균', C[0]], ['바닥 신호 61.5%', C[2]], ['바닥 40%', C[3]]])) : ''}
  <div class="ctas-foot">${noteFold('mc-floor', '계산 방법 · 자료', `
    <b>열흘 평균 오른 종목 비율</b> — 나스닥100과 S&P100의 ${f.n}종목 가운데 그날 오른 종목의 비율을 열흘 평균합니다. 40% 아래에 있다가 61.5% 위로 빠르게 올라오면 사는 힘이 한꺼번에 몰렸다는 뜻으로 봅니다(츠바이크의 폭 넓은 상승 신호). 저점에서 되돌아설 때 보는 지표이고, 고점을 알려 주지는 않습니다.<br>
    <b>하이일드 금리 차이</b> — FRED 값이고 하루 이틀 늦습니다(${f.hy_d}).<br>
    <b>선행 PER</b> — S&P500의 앞으로 12개월 이익 기준 PER입니다. 태린이아빠의 코드처럼 손으로 넣습니다. 넣은 값은 이 기기에만 남으니, 새 값이 나오면 고쳐 넣으세요.
    20 이상이면 VIX나 하이일드가 기준을 넘었는지 함께 보고 판단합니다. 매수 추천이 아닙니다.`)}</div>`;
  if (f.s?.length) mcLine(MC.charts, 'mc-c1', f.d, [['열흘 평균', f.s.map(v => v * 100), C[0]], ['바닥 신호', f.s.map(() => 61.5), C[2]], ['바닥', f.s.map(() => 40), C[3]]], { fmt: v => `${_mcN(+v)}%` });
}
