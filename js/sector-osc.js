// sector-osc.js — DISCOVER '업종 수급' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.71~72 '업종 수급 오실레이터' — 원저자 엑셀 '업종그래프' 시트의 그림(PNG)을
//   3열로 이어 보여 준다(원본 「외국인기관수급오실레이터 (업종)」: 업종 5일 (외국인+기관) 순매수 ÷ 시가총액의 MACD − 시그널).
// [여기] 같은 지표를 우리가 직접 계산한 sector_flow_osc(collect_sector_flow.py, 원본 엑셀 대조 상관 0.998)로
//   WICS 중분류 28개를 3열 작은 그림으로 그린다. 그림은 주도 업종 카드 펼침과 같은 slOscChart(sector-lead.js) —
//   28개를 한 번에 받으려고 시가총액 선은 빼고 오실레이터 선 · 0선만. 업종을 누르면 시황 주도 업종 카드처럼 크게 볼 수 있게
//   시가총액 선까지 그린 그림을 펼친다.
//   수급 위치(가로바) · 단계 이름은 종목 수급과 같은 공용 함수(config.js flowPos · flowGauge).
// 데이터: sector_flow_osc(날짜 × 중분류 × 시장 ALL · KOSPI · KOSDAQ), sector_flow_daily(펼친 업종 시가총액)
// 의존: config.js (sb, fetchAllPages, escapeHtml, escAttr, chartTheme, SERIES_PAL, flowPos · flowPosBar · flowGauge · flowGaugeBar), sector-lead.js(slOscChart), Chart.js

const SO = {
  mkt: 'ALL',
  rows: null,        // {mid_code: [행 …]} 오름차순
  asof: null,
  sort: 'osc',       // osc | pos | name
  open: null,        // 크게 펼친 업종
  charts: [],
  big: null,
};
const SO_DAYS = 190;                 // 그림 기간(달력일) — 약 6개월 = 거래일 약 125일
const SO_MKT = [['ALL', '합산'], ['KOSPI', '코스피'], ['KOSDAQ', '코스닥']];

// 휴대폰은 다섯 줄 설명이 첫 카드를 346px까지 밀어서 접어 둠(.m-fold, 12-22 재평가) — 넓은 화면은 문단 그대로
const SO_LEDE = `<b>업종(WICS 중분류 28개)별 외국인 + 기관 수급 오실레이터</b>를 한 화면에 늘어놓아, 어느 업종으로 돈이 들어오고 빠지는지 봅니다.
      빨간 선이 0 위로 올라서면 5일 순매수 흐름이 좋아지는 중이고, 아래 가로바는 최근 60거래일 안에서 지금 수급이 어디쯤인지입니다.`;

function pSectorOsc() {
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${SO_LEDE}</div>
    <div class="m-fold">${noteFold('so-lede', '이 화면 보는 법', SO_LEDE)}</div>
    <div id="so-asof" class="u5-asof"></div>
  </div>
  <div class="so-bar">
    <div class="so-chips">${SO_MKT.map(([k, n]) => `<button class="chip chip-sm${SO.mkt === k ? ' active' : ''}" data-so-mkt="${k}" onclick="setSoMkt('${k}')">${n}</button>`).join('')}</div>
    <div class="so-chips"><span class="so-lbl">정렬</span>${[['osc', '오실레이터'], ['pos', '수급 위치'], ['name', '이름']].map(([k, n]) =>
      `<button class="chip chip-sm${SO.sort === k ? ' active' : ''}" data-so-sort="${k}" onclick="setSoSort('${k}')">${n}</button>`).join('')}</div>
  </div>
  <div id="so-big"></div>
  <div id="so-grid" class="so-grid"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadSectorOsc() {
  const grid = document.getElementById('so-grid');
  if (!grid) return;
  try {
    const { data: d, error: e1 } = await sb.from('sector_flow_osc').select('base_date').order('base_date', { ascending: false }).limit(1);
    if (e1) throw e1;
    const latest = d?.[0]?.base_date;
    if (!latest) { grid.innerHTML = '<div class="u5-msg">아직 계산된 날이 없습니다 — 평일 저녁 수급 정산 뒤 채워집니다.</div>'; return; }
    const since = new Date(new Date(latest).getTime() - SO_DAYS * 864e5).toISOString().slice(0, 10);
    const mkt = SO.mkt;
    const rows = await fetchAllPages(sb.from('sector_flow_osc').select('base_date,mid_code,name,osc,x,pct,gauge,stage')
      .eq('market', mkt).gte('base_date', since).order('base_date'));
    if (!document.getElementById('so-grid') || SO.mkt !== mkt) return;   // 그새 다른 페이지 · 시장
    const by = {};
    (rows || []).forEach(r => { if (r.osc != null) (by[r.mid_code] = by[r.mid_code] || []).push(r); });
    SO.rows = by; SO.asof = latest;
    soRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[업종 수급]', e);
    grid.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function unloadSectorOsc() {
  SO.charts.forEach(c => c.destroy());
  SO.charts = [];
  if (SO.big) { SO.big.destroy(); SO.big = null; }
}

function setSoMkt(m) {
  if (SO.mkt === m) return;
  SO.mkt = m; SO.open = null;
  document.querySelectorAll('[data-so-mkt]').forEach(b => b.classList.toggle('active', b.dataset.soMkt === m));
  unloadSectorOsc();
  const grid = document.getElementById('so-grid');
  if (grid) grid.innerHTML = '<div class="u5-msg">불러오는 중...</div>';
  const big = document.getElementById('so-big');
  if (big) big.innerHTML = '';
  loadSectorOsc();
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
  const mids = Object.keys(SO.rows);
  if (asof) asof.innerHTML = `<b>${escapeHtml(SO.asof)} 기준</b> · ${escapeHtml(SO_MKT.find(x => x[0] === SO.mkt)?.[1] || '')} · 업종 ${mids.length}개 · 최근 약 ${Math.round(SO_DAYS / 30)}개월`;
  if (!mids.length) { grid.innerHTML = '<div class="u5-msg">이 시장의 업종 수급 자료가 없습니다.</div>'; return; }
  const lastOf = m => SO.rows[m][SO.rows[m].length - 1];
  const posP = m => flowPos(lastOf(m).gauge)?.p ?? -1;
  mids.sort((a, b) => SO.sort === 'name' ? (lastOf(a).name || '').localeCompare(lastOf(b).name || '', 'ko')
    : SO.sort === 'pos' ? posP(b) - posP(a) : (lastOf(b).osc ?? -9) - (lastOf(a).osc ?? -9));
  grid.innerHTML = mids.map(m => {
    const r = lastOf(m), pos = flowPos(r.gauge), g = flowGauge(r.gauge);
    return `<div class="card so-card${SO.open === m ? ' open' : ''}" data-mid="${escAttr(m)}" onclick="toggleSoBig('${escAttr(m)}')" title="누르면 시가총액 선까지 크게">
      <div class="so-h"><b>${escapeHtml(r.name || m)}</b><small>${escapeHtml(m)}</small>
        <span class="so-v" style="color:${r.osc >= 0 ? 'var(--up)' : 'var(--down)'}">${_soPct(r.osc)}</span></div>
      <div class="so-c"><canvas id="so-c-${escAttr(m)}" role="img" aria-label="${escAttr((r.name || m) + ' 수급 오실레이터')}"></canvas></div>
      <div class="so-f">${pos ? flowPosBar(pos) : '<span style="color:var(--text3)">수급 위치 —</span>'}
        ${g ? `<span style="color:${g.color};font-weight:600">${flowGaugeBar(g)} ${escapeHtml(g.label)}</span>` : ''}</div>
    </div>`;
  }).join('');
  mids.forEach(m => {
    const cv = document.getElementById(`so-c-${m}`);
    if (cv) SO.charts.push(slOscChart(cv, SO.rows[m], null, true));
  });
  if (SO.open && SO.rows[SO.open]) soRenderBig(); else { const big = document.getElementById('so-big'); if (big) big.innerHTML = ''; }
}

function toggleSoBig(m) {
  SO.open = SO.open === m ? null : m;
  document.querySelectorAll('.so-card').forEach(el => el.classList.toggle('open', el.dataset.mid === SO.open));
  if (SO.open) { soRenderBig(); document.getElementById('so-big')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else { if (SO.big) { SO.big.destroy(); SO.big = null; } const big = document.getElementById('so-big'); if (big) big.innerHTML = ''; }
}

// 크게 — 시황 주도 업종 카드 펼침과 같은 그림(시가총액 선 + 오실레이터)
async function soRenderBig() {
  const m = SO.open, mkt = SO.mkt, box = document.getElementById('so-big');
  if (!m || !box) return;
  const rows = SO.rows[m] || [];
  const r = rows[rows.length - 1] || {};
  box.innerHTML = `<div class="card u5-perf-card" style="margin-bottom:12px">
    <div class="card-header card-header--wrap"><span class="card-title">${escapeHtml(r.name || m)} <small style="color:var(--text2)">${escapeHtml(m)}</small></span>
      <span class="card-sub">흰 선 = 업종 시가총액 · 빨간 선 = 수급 오실레이터 · 최근 OSC ${_soPct(r.osc)}</span>
      <button class="chip chip-sm" style="margin-left:auto" onclick="toggleSoBig('${escAttr(m)}')">닫기</button></div>
    <div style="position:relative;height:260px;padding:0 12px"><canvas id="so-big-c" role="img" aria-label="${escAttr((r.name || m) + ' 시가총액과 수급 오실레이터')}"></canvas></div>
    <div style="padding:6px 16px 12px">${flowPosBlock(flowPos(r.gauge))}</div></div>`;
  try {
    let q = sb.from('sector_flow_daily').select('base_date,cap').like('wics_code', `${m}%`).gte('base_date', rows[0]?.base_date || '2000-01-01').order('base_date');
    if (mkt !== 'ALL') q = q.eq('market', mkt);
    const drows = await fetchAllPages(q);
    if (SO.open !== m || SO.mkt !== mkt || !document.getElementById('so-big-c')) return;
    const cap = {};
    (drows || []).forEach(x => { cap[x.base_date] = (cap[x.base_date] || 0) + (x.cap || 0); });
    if (SO.big) SO.big.destroy();
    SO.big = slOscChart(document.getElementById('so-big-c'), rows, cap);
  } catch (e) {
    console.warn('[업종 수급] 크게', e);
  }
}
