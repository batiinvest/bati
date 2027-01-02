// cycle.js — MARKET '경기 · 계절성' 페이지 (12-29)
// [원본] 태린이아빠 「일정 및 수주잔고」의 'OECD YOY'(경기선행지수)와 「특정업종 쏠림지수 국내」의 계절성 그래프 36개
//   경기선행지수 — 나라 · 지역 22곳의 지수와 전년비(G7 · G20 · 미국 · 한국) · 전월비(미국 · 한국). 원본은 2025-03에서 멈춰 있어 OECD 공개 자료로 이었다
//   계절성 — 지수 9개의 달마다 · 분기마다 '오른 해의 비율'과 '평균 등락'(2000년부터)
//   코랩 코드 셋 — '대통령 임기별, 년도별 패턴' · '하이닉스 주가와 매크로 사이클' · 'FRED 생산자 물가지수 추적관찰'
// 데이터: market_snapshot(kind = 'cycle' · 'cycle_us') — 백엔드 collect_cycle.py · collect_cycle_us.py(아침 08:25)
// 의존: config.js (sb, escapeHtml, escAttr, chartTheme, textA, dateTick, noteFold, loadingHTML, SERIES_PAL), Chart.js, us-etf.js의 ue-* 꾸밈, market-check.js(mcLine · mcCard …)

const CYC = { tab: 'cli', all: false, idx: 0, ppi: 0, yoy: false, part: 'got', p: null, u: null, base: '', charts: [] };
const CYC_TABS = { cli: '경기선행지수', season: '계절성', term: '미국 대통령 임기', semi: '반도체 사이클', ppi: '생산자 물가' };
const _cycPct = (v, nd = 1) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(nd) + '%';
const _cycYm = m => `${m.slice(0, 4)}년 ${+m.slice(5)}월`;

function pCycle() {
  return `
  <div class="ctas-bar"><div role="group" aria-label="보기" style="flex-wrap:wrap">${Object.entries(CYC_TABS).map(([k, l]) =>
    `<button class="chip${CYC.tab === k ? ' active' : ''}" data-cyc-tab="${k}" onclick="setCycTab('${k}')">${l}</button>`).join('')}</div></div>
  <div id="cyc-body">${loadingHTML()}</div>`;
}

async function loadCycle() {
  const body = document.getElementById('cyc-body');
  if (!body) return;
  try {
    const one = kind => sb.from('market_snapshot').select('base_date,payload').eq('kind', kind).order('base_date', { ascending: false }).limit(1);
    const [{ data, error }, us] = await Promise.all([one('cycle'), one('cycle_us')]);
    if (error || us.error) throw error || us.error;
    CYC.u = us.data?.[0]?.payload || null;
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
function cycSet(k, v) { CYC[k] = v; _cycDraw(); }
function setCycIdx(i) { CYC.idx = i; _cycDraw(); }

function _cycDraw() {
  const body = document.getElementById('cyc-body');
  if (!body) return;
  unloadCycle();
  if (CYC.tab === 'season') { body.innerHTML = _cycSeason(CYC.p.season); return; }
  const us = { term: _cycTerm, semi: _cycSemi, ppi: _cycPpi }[CYC.tab];
  if (us) { if (CYC.u) us(body, CYC.u[CYC.tab]); else body.innerHTML = '<div class="ue-msg">아직 계산된 자료가 없습니다.</div>'; return; }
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

// ── 미국 대통령 임기 ──────────────────────────────────────────
function _cycTerm(body, s) {
  const C = SERIES_PAL, cur = s.cyc.find(x => x.k === s.k), next = s.cyc.find(x => x.k === s.k % 4 + 1), days = Array.from({ length: 252 }, (_, i) => String(i));
  const mon = v => `${Math.min(12, Math.floor(+v / 21) + 1)}월`, now = s.ytd[s.ytd.length - 1], end = x => x.c[x.c.length - 1];
  const opt = { title: v => `${mon(v)}쯤 (${+v + 1}번째 거래일)`, every: 42, tick: mon, fmt: v => _mcS(v, 0, '%'), mark: 0 };
  const k1 = [[`${s.year}년`, C[1]], [`${s.k}년차 평균`, C[0]]], k2 = s.cyc.map((x, i) => [`${x.k}년차`, C[[0, 2, 1, 4][i]]]), k3 = s.digit.map((x, i) => [`끝자리 ${x.d}`, C[[0, 1][i]]]);
  body.innerHTML = `
  ${mcHead(`나스닥이 <b>대통령 임기 몇 년차에 어떻게 움직였는지</b>를 1971년부터 평균했습니다. ${s.year}년은 ${s.k}년차입니다. 지난 기록일 뿐, 올해도 그렇다는 뜻은 아닙니다.`, `${s.to}까지`)}
  <div class="ue-grid2">
    ${mcCard('cyc-t1', `${s.year}년과 ${s.k}년차 평균`, `올해 ${_mcS(now, 1, '%')}`, '', mcKey(k1))}
    ${mcCard('cyc-t2', '임기 네 해의 평균', '한 해 동안 쌓인 수익', '', mcKey(k2))}
    <div class="card"><div class="card-header"><span class="card-title">한 해를 마쳤을 때</span></div>
      <table class="ue-tbl"><thead><tr><th>해</th><th class="ue-n">오른 해</th><th class="ue-n">평균 수익</th></tr></thead><tbody>
        ${s.cyc.map(x => `<tr${x.k === s.k ? ' class="cyc-on"' : ''}><td>${x.k}년차${x.k === 4 ? ' (선거)' : x.k === 2 ? ' (중간선거)' : ''}</td><td class="ue-n">${x.n}번 가운데 ${x.up}번</td><td class="ue-n" style="color:${_mcCol(end(x))}">${_mcS(end(x), 1, '%')}</td></tr>`).join('')}
        ${s.digit.map(x => `<tr><td>끝자리가 ${x.d}인 해</td><td class="ue-n">${x.n}번 가운데 ${x.up}번</td><td class="ue-n" style="color:${_mcCol(end(x))}">${_mcS(end(x), 1, '%')}</td></tr>`).join('')}</tbody></table></div>
    ${mcCard('cyc-t3', '끝자리가 같은 해의 평균', '올해와 내년', '', mcKey(k3))}
  </div>
  <div class="ctas-foot">${noteFold('cyc-term', '계산 방법 · 자료', `
    해마다 첫 거래일을 0%로 놓고 쌓인 수익을 252칸에 맞춰, 임기 연차가 같은 해끼리 평균합니다. 거래일이 200일을 넘은 해만 넣으므로 연말이 되면 올해도 평균에 들어갑니다. 첫해는 1961년, 1965년처럼 취임한 해입니다.
    연차마다 열네 번 안팎, 끝자리마다 대여섯 번뿐이라 한두 해가 평균을 크게 흔듭니다. 내년은 ${next.k}년차입니다.<br>식은 태린이아빠의 코드 그대로이고 자료는 FRED의 나스닥 종합지수입니다.`)}</div>`;
  mcLine(CYC.charts, 'cyc-t1', days, [[k1[0][0], days.map((_, i) => s.ytd[i] ?? null), C[1]], [k1[1][0], cur.c, C[0]]], opt);
  mcLine(CYC.charts, 'cyc-t2', days, s.cyc.map((x, i) => [k2[i][0], x.c, k2[i][1]]), opt);
  mcLine(CYC.charts, 'cyc-t3', days, s.digit.map((x, i) => [k3[i][0], x.c, k3[i][1]]), opt);
}

// ── 반도체 사이클 ─────────────────────────────────────────────
function _cycSemi(body, s) {
  const C = SERIES_PAL, n = s.m.length - 1, L = mcMon(s.m), key = [['반도체', C[1]], ['경기만', C[0]]];
  body.innerHTML = `
  ${mcHead('주문 · 생산 · 금리 차이 · 반도체 주가 · 구리 · 환율을 섞어 <b>반도체 경기가 어디쯤인지</b> 봅니다. 50이 지난 10년의 보통이고, 60 위는 뜨거운 때, 40 아래는 식은 때입니다.', `${_cycYm(s.m[n])}까지`)}
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">지금</span></div>
      ${mcBig(_mcN(s.semi[n]), '', posRuler(s.semi[n], { ticks: [40, 50, 60], past: [[s.semi[n - 1], '한 달 전'], [s.semi[n - 12], '1년 전']], aria: `반도체 사이클 ${_mcN(s.semi[n])}` }),
        `한 달 전 ${_mcN(s.semi[n - 1])}, 1년 전 ${_mcN(s.semi[n - 12])}입니다. 반도체 주가를 뺀 경기만은 ${_mcN(s.macro[n])}입니다.`)}</div>
    <div class="card"><div class="card-header"><span class="card-title">재료</span><span class="card-sub ph-on">0이 보통, 플러스가 좋은 쪽</span></div>
      <table class="ue-tbl"><tbody>${s.z.map(([nm, w, z, m]) => `<tr><td>${escapeHtml(nm)}</td><td class="ue-n mc-dim">${_cycYm(m).slice(2)}</td><td class="ue-n"><b>${_mcS(z, 2)}</b></td></tr>`).join('')}</tbody></table></div>
    ${mcCard('cyc-s1', '사이클', '', '반도체 사이클 지수', mcKey(key))}
    <div class="card"><div class="card-header"><span class="card-title">SK하이닉스</span>
        <span class="card-sub ph-on">${[[false, '주가'], [true, '1년 수익률']].map(([v, l]) => `<button class="chip chip-sm${CYC.yoy === v ? ' active' : ''}" aria-pressed="${CYC.yoy === v}" onclick="cycSet('yoy',${v})">${l}</button>`).join(' ')}</span></div>
      <div class="ue-chart ue-chart-sm"><canvas id="cyc-s2" role="img" aria-label="SK하이닉스 월말 ${CYC.yoy ? '1년 수익률' : '주가'}"></canvas></div><div class="mc-gap"></div></div>
  </div>
  ${_cycSemiTables(s)}
  <div class="ctas-foot">${noteFold('cyc-semi', '계산 방법 · 자료', `
    재료마다 1년 전보다 얼마나 늘었는지(금리 차이는 값 그대로)를 지난 10년과 견준 표준점수로 바꿉니다. 금리 차이와 원달러는 오르면 나쁜 쪽이라 뒤집습니다. 무게는 ${s.z.map(([nm, w]) => `${nm} ${Math.round(w * 100)}`).join(', ')}입니다. 석 달 평균을 내고 20~80으로 자릅니다.<br>
    주문과 생산은 한두 달 늦게 나와, 아직 안 나온 달은 마지막 값으로 셈합니다. ${s.z[2][2] == null ? '금리 차이는 FRED가 최근 3년치만 주는 데다 달마다 첫날 값만 쓰여, 견줄 달이 아직 서른여섯이 안 됩니다. 그래서 셈에서 빠져 있고 나머지 재료로만 셈했습니다.' : '금리 차이는 FRED가 최근 3년치만 주어 최근 몇 달에만 들어가고, 그 앞 달들은 나머지 재료로 셈했습니다.'}<br>
    표의 구리는 파운드당 달러, 지수화는 첫 달을 100으로 둔 값입니다. 식과 무게는 태린이아빠의 코드 그대로이고 자료는 FRED와 야후 파이낸스입니다.`)}</div>`;
  mcLine(CYC.charts, 'cyc-s1', L, [['반도체', s.semi, C[1]], ['경기만', s.macro, C[0]]], { title: _cycYm, min: 20, max: 80, mark: 50, step: 10, fmt: v => _mcN(v, 0) });
  mcLine(CYC.charts, 'cyc-s2', L, [['SK하이닉스', CYC.yoy ? s.yoy : s.hynix, C[2]]], CYC.yoy ? { title: _cycYm, mark: 0, fmt: v => _mcS(v, 0, '%') }
    : { title: _cycYm, log: true, fmt: (v, axis) => axis && v >= 10000 ? _mcN(v / 10000, 0) + '만' : _mcN(v, 0) + '원' });
}

// 원본이 화면에 내는 표 — 최근 24개월 · 최종 결과(최근 12달) · 재료의 최근 다섯 달(받은 값 · 바꾼 값 · 표준점수)
const CYC_PART = { got: '받은 값', raw: '바꾼 값', z: '표준점수' };
function _cycSemiTables(s) {
  const ym = m => m.replace('-', '.'), F = ['미국 제조업 신규 주문', '미국 산업생산', '하이일드 스프레드'], Y = ['필라델피아 반도체', '구리', '원달러'];
  const two = r => [ym(r[0]), ...r.slice(1).map(v => _mcN(v, 2))], won = (r, i) => { const o = two(r); o[i] = _mcN(r[i], 0); return o; };
  const part = { got: () => mcStack('cyc-got1', ['달', ...F], s.parts.got[0][1].map(two)) + mcStack('cyc-got2', ['달', ...Y, 'SK하이닉스'], s.parts.got[1][1].map(r => won(r, 4))),
    raw: () => mcStack('cyc-raw', ['달', ...F, ...Y], s.parts.raw.map(two)), z: () => mcStack('cyc-z', ['달', ...F, ...Y], s.parts.z.map(two)) }[CYC.part];
  return `
  <div class="card mc-pick"><div class="card-header"><span class="card-title">최근 24개월</span></div>
    ${mcStack('cyc-24', ['달', '순수 매크로', '반도체 복합', 'SK하이닉스 주가', 'SK하이닉스 12개월 수익률'], s.last24.map(r => won(r, 3)))}</div>
  <div class="card mc-pick"><div class="card-header"><span class="card-title">최종 결과</span><span class="card-sub ph-on">최근 12달</span></div>
    ${mcStack('cyc-12', ['달', '순수 매크로', '반도체 복합', 'SK하이닉스 주가', ...Y, 'SK하이닉스 지수화', 'SK하이닉스 12개월 수익률'], s.last12.map(r => won(r, 3)))}</div>
  <div class="card mc-pick"><div class="card-header"><span class="card-title">재료</span><span class="card-sub ph-on">최근 다섯 달</span></div>
    ${mcChips('재료 보기', Object.entries(CYC_PART), CYC.part, k => `cycSet('part','${k}')`)}${part()}</div>`;
}

// ── 생산자 물가 ────────────────────────────────────────────────
function _cycPpi(body, list) {
  const it = list[CYC.ppi] || list[0], C = SERIES_PAL, y0 = +it.from.slice(0, 4), m0 = +it.from.slice(5) - 1;
  const L = it.s.map((_, i) => { const k = m0 + i; return `${y0 + Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}-01`; });
  body.innerHTML = `
  ${mcHead('미국 공장에서 나가는 <b>제품 값이 오르는지</b>를 업종마다 봅니다. 값이 오르면 그 업종의 벌이에 도움이 될 때가 많습니다.', `${_cycYm(list[0].m)}까지`)}
  <div class="ue-grid2">
    <div class="card"><div class="card-header"><span class="card-title">업종 ${list.length}가지</span><span class="card-sub">누르면 그림이 바뀝니다</span></div>
      <table class="ue-tbl"><thead><tr><th>업종</th><th class="ue-n">지수</th><th class="ue-n">한 달 전 대비</th></tr></thead><tbody>${list.map((x, i) =>
        `<tr class="cyc-row${x === it ? ' cyc-on' : ''}" onclick="cycSet('ppi',${i})"><td>${escapeHtml(x.n)}</td><td class="ue-n">${_mcN(x.v)}</td><td class="ue-n" style="color:${_mcCol(x.ch)}">${_mcS(x.ch, 2, '%')}</td></tr>`).join('')}</tbody></table></div>
    ${mcCard('cyc-p1', escapeHtml(it.n), `${it.from.slice(0, 4)}년부터`)}
  </div>
  <div class="ctas-foot">${noteFold('cyc-ppi', '계산 방법 · 자료', `
    미국 노동통계국의 생산자 물가 지수를 FRED에서 받습니다. 새 차는 소비자 물가입니다. 업종마다 기준 해가 달라 지수의 크기는 서로 견줄 수 없고, 변화만 보면 됩니다. 계절 요인을 빼지 않은 값이 섞여 있습니다.<br>
    목록은 태린이아빠의 코드 그대로입니다. 열 가지 가운데 승용차 제조는 FRED에서 자료가 없어져 뺐습니다. 매달 중순에 새 달이 나옵니다.`)}</div>`;
  mcLine(CYC.charts, 'cyc-p1', L, [[it.n, it.s, C[1]]], { title: _cycYm, fmt: v => _mcN(v, 0) });
}
