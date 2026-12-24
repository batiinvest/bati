// export-10d.js — '수출 데이터' 페이지의 '10일 잠정치' 탭 (12-25)
// [출처] 관세청 10일 단위 잠정치 통계(무료 API, 이용 제한 없음 → 모두에게 보임) — 10대 품목·10개 나라, 2016-01부터, 금액만
//   1~10일치는 11일, 1~20일치는 21일, 한 달치는 다음 달 1일에 나온다. 세부 품목(디램·라면 등) 잠정치는 여기 없다(TRASS 붙여넣기).
// 전년비 = 작년 같은 기간 금액과 비교(관세청 발표와 같음) · 일평균 = 금액 ÷ 조업일수(평일 1·토 0.5·공휴일 0, 백엔드가 셈)
// 데이터: market_snapshot(kind = 'export_10d', payload.rows = [ym, 기간, 조업일수, 수출 품목[11], 수출 나라[11], 수입 품목[11], 수입 나라[11]], 천 달러, 0번 = 전체)
//   매일 09:40·12:40·17:40 — 백엔드 collect_exports_10d.py
// 의존: export-data.js (EXP, EXP_PERIOD, _exYm, _exUsd, _exRow), config.js

const X10 = {
  names: null,    // {ei, ec, ii, ic} 칸 이름
  rows: [],       // 오래된 → 최신
  at: {},         // 'ym|기간' → 행
  per: null,      // 고른 기간 ('10' · '20' · 'm'), null = 가장 최근에 나온 것
  by: 'i',        // i 품목 · c 나라
  sel: null,      // 자세히 연 칸 {col, i}
};
const X10_COL = { ei: 3, ec: 4, ii: 5, ic: 6 };

async function x10Load() {
  const { data, error } = await sb.from('market_snapshot').select('payload')
    .eq('kind', 'export_10d').order('base_date', { ascending: false }).limit(1);
  if (error) throw error;
  const p = data?.[0]?.payload;
  if (!p?.rows?.length) return;
  X10.names = p.names;
  X10.rows = p.rows;
  X10.at = Object.fromEntries(p.rows.map(r => [`${r[0]}|${r[1]}`, r]));
}

const _x10Last = per => { for (let i = X10.rows.length - 1; i >= 0; i--) if (X10.rows[i][1] === per) return X10.rows[i]; return null; };
const _x10Now = () => (X10.per && _x10Last(X10.per)) || X10.rows[X10.rows.length - 1];
const _x10Name = r => `${+r[0].slice(5)}월 ${EXP_PERIOD[r[1]]}`;

// 한 칸 계산 — usd 달러, 비율은 0.1 = 10%
function _x10Cell(r, col, i) {
  const c = X10_COL[col], v = r[c][i], day = x => x && x[2] ? x[c][i] / x[2] : null;
  const py = X10.at[`${_exYm(r[0], -12)}|${r[1]}`], pm = X10.at[`${_exYm(r[0], -1)}|${r[1]}`];
  const g = (a, b) => a != null && b ? a / b - 1 : null;
  return { usd: v * 1000, day: day(r) == null ? null : day(r) * 1000, share: r[c][0] ? v / r[c][0] : null,
           yoy: g(v, py?.[c][i]), dyoy: g(day(r), day(py)), dmom: g(day(r), day(pm)), pyUsd: py ? py[c][i] * 1000 : null };
}
// 2016년 이후 같은 기간 가운데 가장 많은가
const _x10Top = (r, col, i) => X10.rows.every(x => x[1] !== r[1] || x[X10_COL[col]][i] <= r[X10_COL[col]][i]);

const _x10P = v => v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${Math.abs(v) >= 1 ? Math.round(v * 100) : (v * 100).toFixed(1)}%`;
const _x10C = v => `<span style="color:${v > 0 ? 'var(--up)' : v < 0 ? 'var(--down)' : 'var(--text2)'}">${_x10P(v)}</span>`;

// 품목 목록의 총수출·미국·중국 줄 — 한 달치만 쓴다(확정치 다음 달이면 '한 달' 표시)
function x10MonthRows(part) {
  const i = part.cn ? { US: 2, CN: 1 }[part.cn] : 0;
  if (i == null) return [];
  return X10.rows.filter(r => r[1] === 'm' && EXP.wd[r[0]]).map(r => {
    const o = _exRow(r[0], r[X10_COL.ec][i] * 1000, null, EXP.wd[r[0]]);
    return r[0] > (EXP.latest || '') ? { ...o, prelim: 'm' } : o;
  });
}

const X10_NOTE = `관세청이 매달 11일(1~10일치) · 21일(1~20일치) · 다음 달 1일(한 달치)에 내는 통관 기준 잠정치입니다. 나오면 그날 자동으로 바뀝니다.<br>
  전년비 = 작년 같은 기간 금액과 비교. 일평균 = 금액 ÷ 조업일수(평일 1일, 토요일 0.5일, 공휴일 0일). 전월비 = 지난달 같은 기간의 일평균과 비교.<br>
  지난달까지는 신고 정정이 반영돼 발표 당시 값과 조금 다를 수 있습니다. 중량이 없어 판가는 계산하지 못합니다. '최다'는 2016년 이후 같은 기간 가운데 가장 많다는 뜻입니다.`;

function x10Render() {
  const body = document.getElementById('ex-body');
  if (!body) return;
  if (!X10.rows.length) { body.innerHTML = emptyHTML('10일 잠정치를 아직 받지 못했습니다', '매일 09:40 · 12:40 · 17:40에 받습니다'); return; }
  const r = _x10Now(), py = X10.at[`${_exYm(r[0], -12)}|${r[1]}`];
  const ex = _x10Cell(r, 'ei', 0), im = _x10Cell(r, 'ii', 0), bal = ex.usd - im.usd;
  const pbal = ex.pyUsd != null && im.pyUsd != null ? ex.pyUsd - im.pyUsd : null;
  const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${_exUsd(Math.abs(v))}`;
  const sum = (l, c, col) => `<div><span class="x10-l">${l}${_x10Top(r, col, 0) ? ' <span class="tag-q">최다</span>' : ''}</span>
      <span class="x10-v">${_exUsd(c.usd)}</span> <span class="x10-g">${_x10C(c.yoy)}</span>
      <span class="x10-s">일평균 ${_exUsd(c.day)} · ${_x10P(c.dyoy)}</span></div>`;
  body.innerHTML = `
  <div class="card ex-card">
    <div class="card-header card-header--wrap">
      <span class="card-title">${r[0].slice(0, 4)}년 ${_x10Name(r)} 수출입</span>
      <span class="card-sub" style="margin-right:auto">조업일수 ${r[2]}일${py ? ` (작년 ${py[2]}일)` : ''}</span>
      <span class="ex-tabs">${['10', '20', 'm'].map(p => { const l = _x10Last(p); return l
        ? `<button class="chip chip-sm ${l === r ? 'active' : ''}" onclick="setX10Per('${p}')">${_x10Name(l)}</button>` : ''; }).join('')}</span>
    </div>
    <div class="x10-sum">${sum('수출', ex, 'ei')}${sum('수입', im, 'ii')}
      <div><span class="x10-l">무역수지</span><span class="x10-v">${signed(bal)}</span>
        <span class="x10-s">${pbal == null ? '' : `작년 같은 기간 ${signed(pbal)}`}</span></div></div>
    <div class="ex-meta">${noteFold('x10', '숫자 읽는 법', X10_NOTE)}</div>
  </div>
  <div class="ex-tabs x10-by">${[['i', '품목별'], ['c', '나라별']].map(([k, l]) =>
    `<button class="chip chip-sm ${X10.by === k ? 'active' : ''}" onclick="setX10By('${k}')">${l}</button>`).join('')}</div>
  <div class="x10-two">${_x10Table(r, 'e' + X10.by, '수출')}${_x10Table(r, 'i' + X10.by, '수입')}</div>`;
}

function _x10Table(r, col, title) {
  const list = X10.names[col].map((n, i) => ({ n, i, c: _x10Cell(r, col, i) })).slice(1).sort((a, b) => b.c.usd - a.c.usd);
  const rest = 1 - list.reduce((s, x) => s + (x.c.share || 0), 0);
  return `<div class="card ex-card">
    <div class="card-header"><span class="card-title">${title} ${col[1] === 'i' ? '10대 품목' : '10개 나라·지역'}</span></div>
    <div class="table-wrap"><table class="ex-tbl tg-stack ph-rows">
    <thead><tr><th class="ex-name">${col[1] === 'i' ? '품목' : '나라'}</th><th class="ex-num">금액</th><th class="ex-num">비중</th>
      <th class="ex-num" title="작년 같은 기간 금액과 비교 — 관세청 발표와 같은 값">전년비</th>
      <th class="ex-num" title="조업일수로 나눈 하루 금액을 작년 같은 기간과 비교">일평균 전년비</th>
      <th class="ex-num" title="조업일수로 나눈 하루 금액을 지난달 같은 기간과 비교">일평균 전월비</th></tr></thead>
    <tbody>${list.map(({ n, i, c }) => `<tr class="ex-row ${X10.sel?.col === col && X10.sel.i === i ? 'active' : ''}" onclick="openX10('${col}',${i})">
      <td class="ex-name ph-1 ph-grow">${escapeHtml(n)}${_x10Top(r, col, i) ? ' <span class="tag-q">최다</span>' : ''}</td>
      <td class="ex-num ph-3" data-label="금액">${_exUsd(c.usd)}</td><td class="ex-num ph-3" data-label="비중">${(c.share * 100).toFixed(1)}%</td>
      <td class="ex-num ph-1r">${_x10C(c.yoy)}</td><td class="ex-num ph-3" data-label="일평균 전년비">${_x10P(c.dyoy)}</td>
      <td class="ex-num ph-x">${_x10P(c.dmom)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="ex-foot">그 밖의 ${col[1] === 'i' ? '품목' : '나라'} ${(rest * 100).toFixed(1)}% · 줄을 누르면 지난 3년이 열립니다</div></div>`;
}

function setX10Per(p) { X10.per = p; x10Render(); if (X10.sel) _x10Detail(); }
function setX10By(k) { X10.by = k; x10CloseDetail(); x10Render(); }

function x10CloseDetail() {
  X10.sel = null;
  if (EXP.chart) { EXP.chart.destroy(); EXP.chart = null; }
  const el = document.getElementById('ex-detail');
  if (el) el.innerHTML = '';
}

function openX10(col, i) {
  if (X10.sel?.col === col && X10.sel.i === i) { x10CloseDetail(); x10Render(); return; }
  X10.sel = { col, i };
  x10Render();
  _x10Detail();
  document.getElementById('ex-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function _x10Detail() {
  const el = document.getElementById('ex-detail');
  if (!el || !X10.sel) return;
  if (EXP.chart) { EXP.chart.destroy(); EXP.chart = null; }
  const { col, i } = X10.sel, per = _x10Now()[1], unit = col[0] === 'e' ? '수출' : '수입', name = X10.names[col][i];
  const hist = X10.rows.filter(x => x[1] === per).slice(-36).map(x => ({ ym: x[0], days: x[2], ..._x10Cell(x, col, i) }));
  const rows = [...hist].reverse();
  el.innerHTML = `
  <div class="card ex-card ex-detail">
    <div class="card-header card-header--wrap">
      <span class="card-title">${escapeHtml(name)} ${unit}</span>
      <span class="card-sub" style="margin-right:auto">매달 ${EXP_PERIOD[per]} · 지난 3년</span>
      <button class="chip chip-sm" onclick="openX10('${col}',${i})">닫기</button>
    </div>
    <div class="ex-chart"><canvas id="ex-canvas" role="img" aria-label="${escAttr(`${name} ${unit} 매달 ${EXP_PERIOD[per]} 금액 막대 차트`)}"></canvas></div>
    <div class="ex-two x10-hist">${tblFold(`x10-${col}`, rows.length, `<div class="table-wrap ex-scroll"><table class="ex-tbl">
      <thead><tr><th>년월</th><th class="ex-num">금액</th><th class="ex-num">전년비</th><th class="ex-num">일평균</th><th class="ex-num">일평균 전년비</th></tr></thead>
      <tbody>${rows.map(h => `<tr><td>${h.ym.replace('-', '.')}</td><td class="ex-num">${_exUsd(h.usd)}</td><td class="ex-num">${_x10C(h.yoy)}</td>
        <td class="ex-num">${_exUsd(h.day)}</td><td class="ex-num">${_x10P(h.dyoy)}</td></tr>`).join('')}</tbody></table></div>`)}</div>
  </div>`;
  tblFoldFit();
  const cv = document.getElementById('ex-canvas');
  if (!cv || typeof Chart === 'undefined') return;
  const t = chartTheme();
  EXP.chart = new Chart(cv, {
    type: 'bar',
    data: { labels: hist.map(h => h.ym.slice(2).replace('-', '.')),
            datasets: [{ label: `${unit} 금액`, data: hist.map(h => h.usd), backgroundColor: 'rgba(91,141,239,.6)' }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false },
                 tooltip: { callbacks: { label: c => `${_exUsd(c.raw)} · 전년비 ${_x10P(hist[c.dataIndex].yoy)}` } } },
      scales: { x: { ticks: { color: t.dim, maxTicksLimit: 12, maxRotation: 0 }, grid: { display: false } },
                y: { ticks: { color: t.dim, callback: v => _exUsd(v) }, grid: { color: t.grid } } },
    },
  });
}
