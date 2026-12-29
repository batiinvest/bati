// alloc.js — STRATEGY '자산배분 전략' 페이지 (12-29)
// [원본] 태린이아빠 자산배분 코드 12벌 — 미국 상장 ETF 일곱 · 한국 상장 ETF 다섯. 종목 목록 · 비중 · 고르는 식 그대로
//   달마다 마지막 종가로 정해 다음 달 내내 든다. '지금 값이면'은 마지막 종가로 다시 셈한 것이라 달이 끝나기 전엔 바뀔 수 있다
//   지난 성과(표 · 연평균 성장률 · 최대 낙폭)는 원본 '테스트' 코드 그대로다(12-29 사용자 "원본처럼 바꾸기", 전에는 모두 '다음 달' 수익으로 고쳐 셈했다)
//   🔴 가속 듀얼 · 변형 듀얼 · 복합(2배)이 신호가 난 '그달' 수익을 적는 것도 원본이다 — 다시 고치지 말 것. 어느 달 수익인지는 화면에 적는다(bt.same)
// 데이터: market_snapshot(kind = 'alloc') — 백엔드 collect_alloc.py(아침 07:50 · 09:20)
// 의존: config.js, us-etf.js의 ue-* 꾸밈, market-check.js의 mcLine · mcKey · mcMon

const AL = { g: 'us', open: new Set(), full: new Set(), charts: [], p: null };
const AL_GROUPS = { us: '미국 상장 ETF', kr: '한국 상장 ETF' };
const AL_INFO = {
  haa: ['HAA', '물가연동채가 오르는 중이면 ETF 열다섯 가운데 많이 오른 넷, 아니면 채권 가운데 단기채보다 나은 것 셋까지'],
  srs: ['업종 순환', 'S&P500이 지난 열 달 평균보다 높으면 업종 ETF 아홉 가운데 많이 오른 셋, 아니면 현금'],
  acc: ['가속 듀얼 모멘텀', '미국 대형주와 선진국 소형주 가운데 더 오른 하나. 둘 다 내렸으면 장기 국채와 물가연동채 가운데 하나'],
  dual: ['변형 듀얼 모멘텀', 'S&P500이 1년 전보다 높으면 미국과 선진국 가운데 더 오른 하나, 아니면 채권 셋'],
  mix2: ['복합 — 2배 상품을 섞음', '40%는 늘 같은 다섯, 60%는 HAA처럼 달마다 고름'],
  mix3: ['복합 — 3배 상품을 섞음', '20%는 늘 같은 셋, 80%는 나스닥100과 물가연동채가 모두 오르는 중이면 많이 오른 넷, 아니면 채권 · 금에서 셋까지'],
  top2: ['많이 오른 두 종목', '나스닥100과 S&P100에서 1년 · 6달 · 3달 점수가 가장 높은 둘. 지수가 10일 · 20일 평균 아래로 내려가면 줄임'],
  haa_kr: ['HAA', '물가연동채가 오르는 중이면 많이 오른 넷, 아니면 채권 · 달러 가운데 단기자금보다 나은 둘'],
  acc_kr: ['가속 듀얼 모멘텀', '나스닥100과 S&P500 가운데 더 오른 하나. 둘 다 내렸으면 미국채와 국고채 가운데 하나'],
  dual_kr: ['변형 듀얼 모멘텀', '나스닥100이 1년 전보다 높으면 나스닥100과 S&P500 가운데 더 오른 하나, 아니면 채권 · 달러 셋'],
  mix_kr: ['복합 — 2배 상품을 섞음', '35%는 늘 같은 넷, 65%는 물가연동채가 오르는 중이면 많이 오른 넷, 아니면 안전한 둘'],
  irp: ['IRP 계좌용', '30%는 늘 같은 넷, 나머지는 나스닥100과 물가연동채가 모두 오르는 중이면 많이 오른 넷, 아니면 안전한 것 넷까지'],
};
const _alPct = (v, nd = 1) => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(nd) + '%';
const _alCol = v => !v ? 'var(--text1)' : v > 0 ? 'var(--up)' : 'var(--down)';
const _alState = on => on === null ? '반반' : on ? '공격' : '방어';
const _alMonth = m => `${+m.slice(5)}월`;
const _alVal = v => v == null ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`;      // 지난 성과 — 원본처럼 더하기 기호 없이 소수 둘째 자리
const _alYM = m => `${m.slice(0, 4)}년 ${+m.slice(5, 7)}월`;

function pAlloc() {
  return `
  <div class="ctas-bar"><div role="group" aria-label="어디에 상장된 ETF인지">${Object.entries(AL_GROUPS).map(([k, l]) =>
    `<button class="chip${AL.g === k ? ' active' : ''}" data-al-g="${k}" onclick="setAlGroup('${k}')">${l}</button>`).join('')}</div></div>
  <div id="al-body">${loadingHTML()}</div>`;
}

async function loadAlloc() {
  const body = document.getElementById('al-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'alloc').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('al-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다. 매일 아침에 채워집니다.</div>'; return; }
    AL.p = data[0].payload;
    _alDraw();
  } catch (e) {
    console.warn('[자산배분]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function unloadAlloc() { AL.charts.forEach(c => c.destroy()); AL.charts = []; }
function setAlGroup(k) { AL.g = k; chipOn('al-g', k); if (AL.p) _alDraw(); }
function alOpen(id) { if (!AL.open.delete(id)) AL.open.add(id); _alDraw(); }
function alFull(id) { if (!AL.full.delete(id)) AL.full.add(id); _alDraw(); }

function _alDraw() {
  const body = document.getElementById('al-body'), p = AL.p;
  if (!body) return;
  unloadAlloc();
  const list = p.strats.filter(s => s.g === AL.g);
  body.innerHTML = `
  <div class="ue-head"><div class="ue-lede ctas-lede">달마다 마지막 날 값으로 <b>다음 달에 담을 것</b>을 정하는 규칙들입니다. 규칙이 낸 답을 그대로 보일 뿐, 사라는 뜻이 아닙니다.</div>
    <div class="ue-asof"><b>${p[AL.g]} 종가 기준</b></div></div>
  ${_alCanary(p)}
  <div class="al-grid">${list.map(_alCard).join('')}</div>
  <div class="ctas-foot">${noteFold('alloc', '계산 방법 · 자료', `
    <b>공격 · 방어</b>는 위 두 자산(전략에 따라 S&P500)이 오르는 중인지로 갈립니다. <b>오르는 중</b>은 1 · 3 · 6 · 12달 수익률의 평균이 0보다 크다는 뜻입니다(가속 듀얼은 1 · 3 · 6달, 업종 순환은 1 · 3 · 6 · 9 · 12달, 변형 듀얼은 12달).<br>
    식과 종목 목록, 지난 성과의 셈은 모두 태린이아빠의 자산배분 코드 그대로입니다. 성과에는 세금과 수수료가 들어 있지 않고, 배당은 들어 있습니다('많이 오른 두 종목'만 배당이 없습니다). 표의 마지막 줄은 아직 끝나지 않은 이번 달입니다.<br>
    <b>그달 수익</b>이라고 적힌 전략은 그달 마지막 종가로 고른 것이 <b>그달에 이미 오른 만큼</b>을 적습니다. 고른 뒤에 담아서는 얻을 수 없는 숫자이고, 다음 달 수익으로 셈하면 훨씬 낮아집니다. <b>다음 달 수익</b>이라고 적힌 전략은 고른 뒤 한 달 동안 든 값입니다.<br>
    미국 상장 '복합 — 2배 상품을 섞음'은 늘 담는 것 가운데 S&P500 · 금 · 원자재(25%)의 등락이 셈에 들어 있지 않습니다. '많이 오른 두 종목'은 지금 지수에 든 종목으로 지난 10년을 되짚은 것이라, 그 사이 밀려난 종목이 빠져 실제보다 좋게 나옵니다.<br>
    '3배 상품을 섞음'과 'IRP 계좌용'은 지난 성과를 셈하는 코드와 담을 것을 고르는 코드가 조금 달라, 같은 달이라도 종목이 다를 수 있습니다.<br>
    2배 · 3배 상품은 날마다의 등락을 두 배 · 세 배로 따라가서, 오르내림이 되풀이되면 지수가 제자리여도 값이 줄어듭니다. IRP 계좌에는 주식 비중 한도(70%)와 살 수 없는 상품이 있어, 공격인 달의 비중은 그대로 담을 수 없을 수 있습니다.<br>
    자료는 야후 파이낸스 일봉입니다.`)}</div>`;
  _alLine();
}

function _alCanary(p) {
  const row = (t, name) => { const c = p.canary[t]; return `<tr><td class="ue-name"><b>${name}</b><small>${t}</small></td>${['m1', 'm3', 'm6', 'm12'].map(k => `<td class="ue-n al-pc">${_alPct(c[k])}</td>`).join('')}
      <td class="ue-n" style="color:${_alCol(c.avg)}"><b>${_alPct(c.avg, 2)}</b></td></tr>`; };
  const q = p.canary.QQQ.avg > 0, t = p.canary.TIP.avg > 0;
  return `<div class="card al-can"><div class="card-header"><span class="card-title">먼저 보는 두 자산</span><span class="card-sub ph-on">${q && t ? '둘 다 오르는 중 — 공격' : !q && !t ? '둘 다 내리는 중 — 방어' : `${q ? '물가연동채' : '나스닥100'}가 내리는 중 — 방어`}</span></div>
    <table class="ue-tbl"><thead><tr><th>자산</th><th class="ue-n al-pc">1달</th><th class="ue-n al-pc">3달</th><th class="ue-n al-pc">6달</th><th class="ue-n al-pc">12달</th><th class="ue-n">평균</th></tr></thead>
    <tbody>${row('QQQ', '나스닥100')}${row('TIP', '미국 물가연동채')}</tbody></table></div>`;
}

function _alPicks(w) {
  return `<ul class="al-w">${w.map(([t, v]) => `<li title="${escAttr(t.replace('.KS', ''))}"><i style="width:${v}%"></i><span>${escapeHtml(AL.p.names[t] || t)}${/^[A-Z]+$/.test(t) && t !== 'CASH' ? ` <small>${t}</small>` : ''}</span><b>${+v.toFixed(1)}%</b></li>`).join('')}</ul>`;
}

// 지난 성과 — 원본 테스트 코드가 찍는 표. 오래된 달부터, 60줄이 넘으면 원본처럼 처음 다섯과 마지막 다섯(전부 보기는 단추)
function _alPast(s) {
  const p = AL.p, b = s.bt, tip = b.rows[0]?.length > 3, long = b.rows.length > 60, full = !long || AL.full.has(s.id);
  const what = a => a.map(x => typeof x === 'string' ? (/\.KS$/.test(x) || x === 'CASH' ? escapeHtml(p.names[x] || x) : x)
    : `${/\.KS$/.test(x[0]) ? escapeHtml(p.names[x[0]] || x[0]) : x[0]} ${+x[1].toFixed(2)}%`).join(' · ');
  const tr = ([d, w, r, m]) => `<tr><td>${d}</td><td class="al-what">${what(w)}</td><td class="ue-n" style="color:${_alCol(r)}">${_alVal(r)}</td>${tip ? `<td class="ue-n">${_alVal(m)}</td>` : ''}</tr>`;
  const rows = full ? b.rows.map(tr).join('') : b.rows.slice(0, 5).map(tr).join('') + `<tr><td colspan="${tip ? 4 : 3}" class="al-gap">가운데 ${b.rows.length - 10}달</td></tr>` + b.rows.slice(-5).map(tr).join('');
  return `<table class="ue-tbl al-hist"><thead><tr><th>${s.id === 'top2' ? '고른 달' : '날짜'}</th><th class="ue-l">담은 것</th><th class="ue-n">월 수익</th>${tip ? '<th class="ue-n">TIP 모멘텀</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
    ${long ? `<button class="chip chip-sm al-more" aria-expanded="${full}" onclick="alFull('${s.id}')">${full ? '접기' : `${b.rows.length}달 전부 보기`}</button>` : ''}`;
}

function _alCard(s) {
  const [name, rule] = AL_INFO[s.id] || [s.id, ''], cur = s.cur, b = s.bt, open = AL.open.has(s.id);
  const same = cur && cur.on === s.now.on && JSON.stringify(cur.w) === JSON.stringify(s.now.w);
  const head = (t, on) => `<h4>${t}<span class="tag-q${on ? ' on' : ''}">${_alState(on)}</span></h4>`;
  const line = b?.line, C = SERIES_PAL;
  return `<div class="card al-card"><div class="card-header"><span class="card-title">${name}</span>${b ? `<span class="card-sub ph-on">연평균 성장률 <b>${_alVal(b.cagr)}</b> · 최대 낙폭 <b>${_alVal(b.mdd)}</b> · ${b.same ? '그달' : '다음 달'} 수익</span>` : ''}</div>
    <p class="al-rule">${rule}</p>
    <div class="al-cols">
      ${cur ? `<div>${head(`${_alMonth(cur.m)}에 담는 것`, cur.on)}${_alPicks(cur.w)}</div>` : ''}
      <div>${head('지금 값이면', s.now.on)}${same ? `<p class="al-same">${_alMonth(cur.m)}과 같습니다.</p>` : _alPicks(s.now.w)}</div>
    </div>
    ${b || s.score ? `<button class="btn btn-sm al-more" aria-expanded="${open}" onclick="alOpen('${s.id}')">${b ? `지난 성과 ${s.id === 'top2' ? '' : `${b.rows.length}달 `}` : '점수 상위 열 '}${open ? '접기' : '보기'}</button>` : ''}
    ${!open ? '' : `${line ? `<div class="ctas-cap">${_alYM(line.m[0])}을 1로 놓았을 때입니다.</div><div class="ue-chart ue-chart-sm"><canvas id="al-line" role="img" aria-label="전략과 S&amp;P500이 몇 배가 됐는지"></canvas></div>${mcKey([['전략', C[1]], ['S&P500', C[0]]])}` : ''}
      ${b ? _alPast(s) : ''}
      ${s.score ? `<table class="ue-tbl al-hist"><thead><tr><th colspan="2">지금 점수 상위 열</th><th class="ue-n">점수</th></tr></thead><tbody>${s.score.map(([t, v], i) => `<tr><td class="ue-rk">${i + 1}</td><td class="ue-name"><b>${escapeHtml(AL.p.names[t] || t)}</b><small>${escapeHtml(t)}</small></td><td class="ue-n">${v.toFixed(1)}</td></tr>`).join('')}</tbody></table>` : ''}`}
  </div>`;
}

function _alLine() {
  const l = AL.p.strats.find(s => s.bt?.line)?.bt.line, C = SERIES_PAL;
  if (l && document.getElementById('al-line')) mcLine(AL.charts, 'al-line', mcMon(l.m), [['전략', l.v, C[1]], ['S&P500', l.spy, C[0]]], { fmt: v => `${(+v).toFixed(1)}배`, title: m => _alYM(m), every: 12 });
}
