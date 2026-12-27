// cta-score.js — STRATEGY 'CTA 점수' 페이지 (12-22)
// [원본] 태린이아빠 회원 자료 'CTA 추세추종 포지션 추정' V3(코랩 도구, 2026-11-23판 — 원본 사이트에는 없는 메뉴)
//   종가만 보고 추세추종 펀드가 얼마나 사거나 팔아 두었을지 짐작한 점수(−100 ~ +100).
//   원본은 종목마다 최근 6년 종가 · 점수 그래프를 위에서 아래로 늘어놓고, '극단 숏 · 롱' 같은 상태 이름은 일부러 적지 않는다 → 여기도 점수만.
// [원본과 다른 점] 한눈에 견주는 '점수표'(지금 · 5거래일 전 · 21거래일 전)를 먼저 보이고, 누른 종목의 그래프를 곁에 그린다. '그래프 모두 보기'가 원본 모양.
//   계산은 백엔드 collect_cta.py — 받은 파일의 산식과 모든 종목 · 모든 날짜가 같고, 원본에 적힌 QQQ 기준값(2026-11-20 −78.70)과도 같다.
// 데이터: market_snapshot(kind = 'cta_kr' · 'cta_us', payload) — 한 줄이 1MB 안팎이라 표만 먼저 받고 그래프는 보이는 종목 것만(payload->series->키)
// 의존: config.js (sb, escapeHtml, escAttr, chartTheme, textA, dateTick, noteFold, loadingHTML), detail.js (toast), Chart.js, us-etf.js의 ue-* 꾸밈(머리 · 표 · 범례)

const CTAS = {
  m: 'kr',              // kr | us
  view: 'list',         // list | all
  years: 6,
  sort: ['s', -1],
  snap: {},             // 시장 → { base, asof, dates, items, skipped }
  series: {},           // '시장:키' → { p, s }
  pick: {},             // 시장 → 그래프로 보는 종목 키
  charts: {},           // 'pick' 또는 키 → Chart
  io: null,
};
const CTAS_LINE = 70;   // 원본 기준선(극단_숏 · 롱_기준)
const CTAS_BOXES = 5;   // 원본 네모 — −70 이하였던 최근 다섯 구간
const CTAS_MARKET = {
  kr: { name: '국장', wait: '평일 저녁 5시' },
  us: { name: '미장', wait: '매일 아침 7시 25분' },
};

function pCtaScore() {
  return `
  <div class="ue-head">
    <div class="ue-lede ctas-lede">추세추종 펀드(CTA)는 <b>오르면 사고 내리면 파는</b> 규칙대로 움직이는 자금입니다. 종가만 보고 이 자금이 지금 얼마나 사 두었거나 팔아 두었을지
      <b>−100(많이 판 쪽) ~ +100(많이 산 쪽)</b>으로 짐작합니다. 실제 보유량이 아니라 가격으로 셈한 추정치입니다.</div>
    <div id="ctas-asof" class="ue-asof"></div>
  </div>
  <div class="ctas-bar">
    ${_ctasChips('m', '시장', Object.entries(CTAS_MARKET).map(([k, c]) => [k, c.name]))}
    ${_ctasChips('view', '보기', [['list', '점수표'], ['all', '그래프 모두 보기']])}
    ${_ctasChips('years', '그래프 기간', [[6, '6년'], [3, '3년'], [1, '1년']])}
  </div>
  <div id="ctas-body">${loadingHTML()}</div>`;
}
const _ctasChips = (key, label, opts) => `<div role="group" aria-label="${label}">${opts.map(([v, n]) =>
  `<button class="chip${CTAS[key] === v ? ' active' : ''}" aria-pressed="${CTAS[key] === v}" data-ctas-set="${key}" data-v="${v}" onclick="ctasSet('${key}', '${v}')">${n}</button>`).join('')}</div>`;

function ctasSet(key, v) {
  CTAS[key] = key === 'years' ? +v : v;
  document.querySelectorAll(`[data-ctas-set="${key}"]`).forEach(b => { const on = b.dataset.v === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  if (key === 'm') loadCtaScore();
  else ctasRender();
}

async function loadCtaScore() {
  const m = CTAS.m, body = document.getElementById('ctas-body');
  if (!body) return;
  _ctasClear();
  document.getElementById('ctas-asof').innerHTML = '';
  body.innerHTML = loadingHTML();
  try {
    const { data, error } = await sb.from('market_snapshot')
      .select('base_date,asof:payload->>asof,dates:payload->dates,items:payload->items,skipped:payload->skipped')
      .eq('kind', `cta_${m}`).order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('ctas-body') || CTAS.m !== m) return;
    const r = data?.[0];
    if (!r) { body.innerHTML = `<div class="ue-msg">아직 계산된 날이 없습니다 — ${CTAS_MARKET[m].wait}에 채워집니다.</div>`; return; }
    if (CTAS.snap[m]?.base !== r.base_date) Object.keys(CTAS.series).forEach(k => { if (k.startsWith(m + ':')) delete CTAS.series[k]; });
    CTAS.snap[m] = { ...r, base: r.base_date };
    ctasRender();
  } catch (e) {
    console.warn('[CTA 점수]', e);
    if (CTAS.m === m) body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function _ctasClear() {
  CTAS.io?.disconnect();
  CTAS.io = null;
  Object.values(CTAS.charts).forEach(c => c.destroy());
  CTAS.charts = {};
}
function unloadCtaScore() { _ctasClear(); }

const _ctasNum = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
const _ctasColor = v => v == null || v === 0 ? 'var(--text1)' : v > 0 ? 'var(--up)' : 'var(--down)';
const _ctasPos = v => ((v + 100) / 2).toFixed(1);
const _ctasItem = k => CTAS.snap[CTAS.m]?.items.find(x => x.k === k);
const _ctasPrice = v => v == null ? '—' : v.toLocaleString('ko-KR', { maximumFractionDigits: 2 });

// 원본의 'Short history: partial weights' 자리 — 자료가 짧거나 시세가 끊긴 종목에만
function _ctasNote(x) {
  const notes = [];
  if (x.days < 500) notes.push(`자료가 ${x.days}거래일이라 셈할 수 있는 항목만으로 계산`);
  if (x.d !== CTAS.snap[CTAS.m].asof) notes.push(`시세가 ${escapeHtml(x.d)}까지만 있음`);
  return notes.length ? `<div class="ctas-note">${notes.join(' · ')}</div>` : '';
}

// 점수 자리 띠 — 가운데 0, 막대 = 지금, 세로선 = 21거래일 전
const _ctasTrack = x => `<span class="ctas-track" title="${escAttr(`지금 ${_ctasNum(x.s)} · 21거래일 전 ${_ctasNum(x.s21)}`)}"><i style="left:${_ctasPos(Math.min(0, x.s))}%;width:${(Math.abs(x.s) / 2).toFixed(1)}%;background:${_ctasColor(x.s)}"></i>${
  x.s21 == null ? '' : `<u style="left:${_ctasPos(x.s21)}%"></u>`}</span>`;

function _ctasSorted(items) {
  const [k, dir] = CTAS.sort;
  return [...items].sort((a, b) => ((a[k] ?? -Infinity) - (b[k] ?? -Infinity)) * dir);
}

function ctasRender() {
  const body = document.getElementById('ctas-body'), snap = CTAS.snap[CTAS.m];
  if (!body || !snap) return;
  _ctasClear();
  document.getElementById('ctas-asof').innerHTML = `<b>${escapeHtml(snap.asof)} 종가 기준</b> · ${snap.items.length}종목`;
  (CTAS.view === 'all' ? _ctasRenderAll : _ctasRenderList)(body, snap);
}

const _ctasLegend = `<div class="ue-legend">
  <span><i style="background:var(--text1)"></i>종가(위)</span>
  <span><i class="ctas-sw"></i>CTA 점수(아래) — 0 위 빨강 · 0 아래 파랑</span>
  <span><i style="height:0;border-top:1.5px dashed var(--text2);background:none"></i>±${CTAS_LINE} 기준선</span>
  <span><i class="ctas-box"></i>−${CTAS_LINE} 이하였던 최근 ${CTAS_BOXES}구간</span></div>`;

function _ctasFoot(snap) {
  const skipped = Object.keys(snap.skipped || {});
  return `<div class="ctas-foot">${skipped.length ? `<p>시세에 이상이 있어 뺀 종목: ${skipped.map(escapeHtml).join(' · ')}</p>` : ''}
    ${noteFold('ctas', '점수 계산 방법 · 자료', `
    <b>점수</b> — ① 20일 평균이 120일 평균보다 얼마나 위에 있나(최근 63일 흔들림으로 나눔) 25%, ② 종가가 최근 며칠 최저~최고의 어디쯤인가 20일 25% · 60일 20% · 125일 15% · 250일 10% · 500일 5%.
    합친 값을 이틀짜리 지수평균으로 다듬습니다. 자료가 500거래일이 안 되는 종목은 셈할 수 있는 항목끼리 비중을 다시 나누고, 120거래일이 안 되면 점수를 내지 않습니다.<br>
    <b>±${CTAS_LINE} 선과 네모</b> — 원본 그래프에 있는 기준선과, −${CTAS_LINE} 이하였던 최근 다섯 구간입니다. 원본처럼 상태 이름은 붙이지 않고 점수만 보입니다. 사고팔라는 신호가 아닙니다.<br>
    <b>자료</b> — 국장은 '국내 월 리밸런싱'과 같은 업종 ETF 26개와 코스피의 종가(분배금 반영 전, KODEX K콘텐츠 · KODEX 신재생에너지액티브는 원본처럼 2025-07-23부터),
    미장은 원본 그래프 파일과 같은 ETF 57개의 수정 종가(배당 · 분할 반영)입니다. 배당은 받은 날 바로 반영합니다. 원본 엑셀은 최근 배당을 늦게 빼서 그 직후 며칠은 점수가 조금 다를 수 있습니다.<br>
    태린이아빠 'CTA 추세추종 포지션 추정' V3(2026-11-23판)과 같은 계산입니다. 원본에 적힌 기준값(QQQ 2026-11-20, −78.70)과 맞춰 봤습니다. 실제 CTA 선물 포지션이나 MacroCharts 자료와는 다릅니다.`)}</div>`;
}

// ── 점수표 + 고른 종목 그래프 ──────────────────────────────────────────
function _ctasRenderList(body, snap) {
  const items = _ctasSorted(snap.items), n = f => snap.items.filter(f).length, [sk, dir] = CTAS.sort;
  if (!_ctasItem(CTAS.pick[CTAS.m])) CTAS.pick[CTAS.m] = snap.items[0]?.k;      // 처음엔 코스피 · SPY
  const th = (k, name, cls = '') => `<th class="ue-sort${sk === k ? ' on' : ''}${cls}" data-ctas-sort="${k}" data-kb tabindex="0" role="button">${name}${sk === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
  body.innerHTML = `
    <div class="ctas-grid">
      <div class="ctas-side" id="ctas-side"><div class="card" id="ctas-card">
        <div class="ctas-h" id="ctas-h"></div>
        <div class="ctas-cv"><canvas id="ctas-cv" role="img" aria-label="종가와 CTA 점수"></canvas></div>
        ${_ctasLegend}
      </div></div>
      <div class="card ctas-list">
        <div class="card-header card-header--wrap"><span class="card-title">지금 점수</span>
          <span class="ctas-cnt">0 위 ${n(x => x.s > 0)} · 0 아래 ${n(x => x.s < 0)} · +${CTAS_LINE} 이상 ${n(x => x.s >= CTAS_LINE)} · −${CTAS_LINE} 이하 ${n(x => x.s <= -CTAS_LINE)}</span></div>
        <div class="ctas-cap">막대는 지금, 세로선은 21거래일 전 점수입니다. 줄을 누르면 그래프를 볼 수 있습니다.</div>
        <table class="ue-tbl ue-pickable ctas-tbl">
          <thead><tr><th>종목</th><th class="ctas-axis" aria-label="점수 막대"><span><i>−${CTAS_LINE}</i><i>0</i><i>+${CTAS_LINE}</i></span></th>${th('s', '지금')}${th('s5', '5거래일 전', ' ctas-w')}${th('s21', '21거래일 전')}</tr></thead>
          <tbody>${items.map(x => `<tr data-ctas="${escAttr(x.k)}" data-kb tabindex="0"${x.k === CTAS.pick[CTAS.m] ? ' class="on" aria-current="true"' : ''}>
            <td class="ctas-nm"><b>${escapeHtml(x.t)}</b>${x.n ? `<small>${escapeHtml(x.n)}</small>` : ''}</td>
            <td class="ctas-tr">${_ctasTrack(x)}</td>
            <td class="ue-n"><b style="color:${_ctasColor(x.s)}">${_ctasNum(x.s)}</b></td>
            <td class="ue-n ctas-w">${_ctasNum(x.s5)}</td><td class="ue-n">${_ctasNum(x.s21)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </div>${_ctasFoot(snap)}`;
  body.querySelectorAll('[data-ctas-sort]').forEach(h => h.addEventListener('click', () => {
    const k = h.dataset.ctasSort, top = h.getBoundingClientRect().top;
    CTAS.sort = [k, sk === k ? -dir : -1];
    ctasRender();
    const now = document.querySelector(`[data-ctas-sort="${k}"]`);
    now.focus({ preventScroll: true });
    window.scrollBy(0, now.getBoundingClientRect().top - top);   // 그래프가 표 안에서 맨 위로 돌아가도 누른 머리글은 그 자리에
  }));
  body.querySelectorAll('tr[data-ctas]').forEach(tr => tr.addEventListener('click', () => _ctasPick(tr)));
  _ctasDrawPick();
}

function _ctasPick(tr) {
  CTAS.pick[CTAS.m] = tr.dataset.ctas;
  tr.parentElement.querySelectorAll('tr[data-ctas]').forEach(x => {
    const on = x === tr;
    x.classList.toggle('on', on);
    if (on) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current');
  });
  const card = document.getElementById('ctas-card'), side = document.getElementById('ctas-side');
  if (matchMedia('(max-width:1180px)').matches) {           // 한 줄 배치(휴대폰 · 좁은 창) — 그래프를 누른 줄 바로 아래로 옮기고, 누른 줄은 손가락 밑에 그대로
    const top = tr.getBoundingClientRect().top;
    let row = tr.parentElement.querySelector('.ctas-exp');
    if (!row) { row = document.createElement('tr'); row.className = 'ctas-exp'; row.innerHTML = '<td colspan="5"></td>'; }
    tr.after(row);
    row.firstElementChild.append(card);
    window.scrollBy(0, tr.getBoundingClientRect().top - top);
  } else if (card.parentElement !== side) {                 // 좁은 창에서 옮겨 둔 뒤 창을 넓힌 경우 — 제자리로
    side.append(card);
    tr.parentElement.querySelector('.ctas-exp')?.remove();
  }
  _ctasDrawPick();
}

async function _ctasDrawPick() {
  const m = CTAS.m, k = CTAS.pick[m], x = _ctasItem(k), h = document.getElementById('ctas-h');
  if (!x || !h) return;
  h.innerHTML = `<div><span class="card-title">${escapeHtml(x.t)}</span>${x.n ? `<span class="card-sub">${escapeHtml(x.n)}</span>` : ''}</div>
    <div class="ctas-now"><b style="color:${_ctasColor(x.s)}">${_ctasNum(x.s)}</b><span>5거래일 전 ${_ctasNum(x.s5)} · 21거래일 전 ${_ctasNum(x.s21)} · 종가 ${_ctasPrice(x.c)}</span></div>
    ${_ctasNote(x)}`;
  try {
    await _ctasFetch([k]);
    const cv = document.getElementById('ctas-cv');
    if (!cv || CTAS.m !== m || CTAS.pick[m] !== k) return;
    _ctasDraw('pick', cv, k, false);
  } catch (e) {
    console.warn('[CTA 점수] 그래프', e);
    if (h.isConnected && CTAS.pick[m] === k) h.insertAdjacentHTML('beforeend', `<div class="ctas-note">그래프를 불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`);
  }
}

// ── 그래프 모두 보기(원본 모양) — 화면에 가까워진 것만 받아 그리고, 멀어지면 지운다(휴대폰 메모리) ──
function _ctasRenderAll(body, snap) {
  const [sk, dir] = CTAS.sort;
  body.innerHTML = `
    <div class="ctas-allbar"><button class="chip chip-sm" id="ctas-ord">${sk === 's' && dir > 0 ? '점수 낮은 순 ↑' : '점수 높은 순 ↓'}</button>${_ctasLegend}</div>
    <div class="ctas-all">${_ctasSorted(snap.items).map(x => `<div class="card" data-ctas-g="${escAttr(x.k)}">
      <div class="ctas-gh"><span><b>${escapeHtml(x.t)}</b>${x.n ? `<small>${escapeHtml(x.n)}</small>` : ''}</span><b style="color:${_ctasColor(x.s)}">${_ctasNum(x.s)}</b></div>${_ctasNote(x)}
      <div class="ctas-cv sm"><canvas role="img" aria-label="${escAttr(x.t)} 종가와 CTA 점수(지금 ${_ctasNum(x.s)})"></canvas></div></div>`).join('')}</div>${_ctasFoot(snap)}`;
  body.querySelector('#ctas-ord').addEventListener('click', () => { CTAS.sort = ['s', sk === 's' && dir < 0 ? 1 : -1]; ctasRender(); });
  const near = new Set(), io = CTAS.io = new IntersectionObserver(async es => {
    const keys = [];
    es.forEach(e => {
      const k = e.target.dataset.ctasG;
      if (e.isIntersecting) { near.add(k); keys.push(k); return; }
      near.delete(k);
      CTAS.charts[k]?.destroy();
      delete CTAS.charts[k];
    });
    if (!keys.length) return;
    let err = null;
    try { await _ctasFetch(keys); } catch (e) { err = e; }
    if (CTAS.io !== io) return;                             // 그사이 시장 · 보기 · 기간이 바뀜
    if (err) {
      console.warn('[CTA 점수] 그래프', err);
      toast(`그래프를 불러오지 못했습니다 — ${err.message || '조회 실패'}`, 'error');
      return;
    }
    keys.forEach(k => { if (near.has(k) && !CTAS.charts[k]) _ctasDraw(k, body.querySelector(`[data-ctas-g="${k}"] canvas`), k, true); });
  }, { rootMargin: '500px 0px' });
  body.querySelectorAll('[data-ctas-g]').forEach(el => io.observe(el));
}

async function _ctasFetch(keys) {
  const m = CTAS.m, need = keys.filter(k => !CTAS.series[`${m}:${k}`]);
  if (!need.length) return;
  const { data, error } = await sb.from('market_snapshot').select(need.map(k => `${k}:payload->series->${k}`).join(','))
    .eq('kind', `cta_${m}`).eq('base_date', CTAS.snap[m].base).limit(1);
  if (error) throw error;
  if (!data?.[0]) throw new Error('새로 계산된 자료가 있습니다. 화면을 다시 열어 주세요');
  need.forEach(k => { CTAS.series[`${m}:${k}`] = data[0][k]; });
}

// ── 그림 — 위 종가 · 아래 점수, 가로축 하나 ─────────────────────────────
function _ctasDraw(slot, cv, k, small) {
  const snap = CTAS.snap[CTAS.m], g = CTAS.series[`${CTAS.m}:${k}`];
  if (!cv || !g) return;
  CTAS.charts[slot]?.destroy();
  const cut = `${+snap.asof.slice(0, 4) - CTAS.years}${snap.asof.slice(4)}`;
  const i0 = Math.max(0, snap.dates.findIndex((d, i) => d >= cut && g.p[i] != null));   // 늦게 상장한 종목은 상장일부터
  const labels = snap.dates.slice(i0), s = g.s.slice(i0);
  const lows = [];                                          // −70 이하로 이어진 구간 [첫 칸, 끝 칸]
  s.forEach((v, i) => { if (v == null || v > -CTAS_LINE) return; const z = lows[lows.length - 1]; if (z && z[1] === i - 1) z[1] = i; else lows.push([i, i]); });
  const boxes = lows.slice(-CTAS_BOXES);
  let t = chartTheme();
  const line = (label, data, yAxisID, o) => ({ label, data, yAxisID, pointRadius: 0, pointHoverRadius: 4, tension: 0, spanGaps: true, ...o });
  CTAS.charts[slot] = new Chart(cv.getContext('2d'), {
    type: 'line',
    data: { labels, datasets: [
      line('종가', g.p.slice(i0), 'p', { borderWidth: small ? 1.2 : 1.5 }),
      line('CTA 점수', s, 's', { borderWidth: small ? 1.1 : 1.5, segment: { borderColor: c => c.p0.parsed.y + c.p1.parsed.y >= 0 ? t.up : t.down } }),
    ] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, callbacks: {
        label: c => c.parsed.y == null ? null : ` ${c.dataset.label} ${c.datasetIndex ? _ctasNum(c.parsed.y) : _ctasPrice(c.parsed.y)}`,
        labelColor: c => { const v = !c.datasetIndex || !c.parsed.y ? t.body : c.parsed.y > 0 ? t.up : t.down; return { borderColor: v, backgroundColor: v }; },
      } } },
      scales: {
        x: { ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: small ? 6 : 8, maxRotation: 0, callback: dateTick(labels) }, grid: { display: false } },
        s: { stack: 'ctas', stackWeight: 1.15, min: -107, max: 107, afterBuildTicks: a => { a.ticks = [-100, -CTAS_LINE, 0, CTAS_LINE, 100].map(value => ({ value })); },
          ticks: { color: t.tick, font: { size: 11 }, autoSkip: false, callback: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) }, grid: { drawOnChartArea: false, drawTicks: false } },
        p: { stack: 'ctas', stackWeight: 1, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: small ? 5 : 7, callback: (v, i) => i ? v.toLocaleString('ko-KR') : '' }, grid: { color: t.grid } },   // 맨 아래 눈금 글자는 점수 '+100'과 겹쳐서 뺌
      },
    },
    plugins: [{
      id: 'ctas',
      beforeUpdate(ch) {                                    // 밝은 · 어두운 화면을 바꾸면(_recolorCharts → update) 선 색도 따라 바뀌게
        if (ch.canvas !== cv) return;                       // 그림으로 저장할 때의 복제본(card-capture.js)은 흰 바탕용으로 바꾼 색 그대로
        t = chartTheme();
        const [p, d] = ch.data.datasets;
        p.borderColor = p.backgroundColor = d.borderColor = d.backgroundColor = t.body;
        d.fill = { target: { value: 0 }, above: t.up + '2b', below: t.down + '2b' };
      },
      beforeDatasetsDraw({ ctx, options, scales: { x, s: y } }) {
        const at = v => y.getPixelForValue(v), band = (a, b) => ctx.fillRect(x.left, at(a), x.width, at(b) - at(a));
        const rule = (v, dash) => { ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x.left, Math.round(at(v)) + .5); ctx.lineTo(x.right, Math.round(at(v)) + .5); ctx.stroke(); };
        ctx.save();
        ctx.lineWidth = 1;
        ctx.fillStyle = ctx.strokeStyle = options.scales.x.ticks.color;   // 눈금 글자색 — 화면 밝기 · 흰 바탕 저장에 맞춰 이미 바뀌어 있다
        ctx.globalAlpha = .08; band(100, CTAS_LINE); band(-CTAS_LINE, -100);
        ctx.globalAlpha = .5; rule(0, []);
        ctx.globalAlpha = 1; rule(CTAS_LINE, [6, 4]); rule(-CTAS_LINE, [6, 4]);
        ctx.restore();
      },
      afterDatasetsDraw(ch) {
        const { ctx, scales: { x, s: y, p } } = ch, hit = ch.tooltip?.getActiveElements?.()[0];
        ctx.save();
        ctx.lineWidth = 1;
        ctx.strokeStyle = t.down;
        boxes.forEach(([a, b]) => { const l = Math.max(x.left, x.getPixelForValue(a) - 2), r = Math.min(x.right, x.getPixelForValue(b) + 2); ctx.strokeRect(l, y.getPixelForValue(-66), r - l, y.getPixelForValue(-105) - y.getPixelForValue(-66)); });
        if (hit) { ctx.strokeStyle = t.tick; ctx.beginPath(); ctx.moveTo(hit.element.x, p.top); ctx.lineTo(hit.element.x, y.bottom); ctx.stroke(); }
        ctx.restore();
      },
    }],
  });
}
