// alloc.js — STRATEGY '자산배분 전략' 페이지 (12-29)
// [원본] 태린이아빠 자산배분 코드 12벌 — 미국 상장 ETF 일곱 · 한국 상장 ETF 다섯. 종목 목록 · 비중 · 고르는 식 그대로
//   달마다 마지막 종가로 정해 다음 달 내내 든다. '지금 값이면'은 마지막 종가로 다시 셈한 것이라 달이 끝나기 전엔 바뀔 수 있다
//   ⚠️ 성과는 신호가 난 다음 달 수익이다 — 원본 가속 듀얼 · 변형 듀얼 · 복합(2배) 코드는 신호가 난 그달 수익을 붙여 부풀려져 있다
// 데이터: market_snapshot(kind = 'alloc') — 백엔드 collect_alloc.py(아침 07:50 · 09:20)
// 의존: config.js, us-etf.js의 ue-* 꾸밈

const AL = { g: 'us', open: new Set(), p: null };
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
const _alSum = a => a.length && a.every(v => v != null) ? (a.reduce((x, v) => x * (1 + v / 100), 1) - 1) * 100 : null;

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

function setAlGroup(k) { AL.g = k; chipOn('al-g', k); if (AL.p) _alDraw(); }
function alOpen(id) { if (!AL.open.delete(id)) AL.open.add(id); _alDraw(); }

function _alDraw() {
  const body = document.getElementById('al-body'), p = AL.p;
  if (!body) return;
  const list = p.strats.filter(s => s.g === AL.g);
  body.innerHTML = `
  <div class="ue-head"><div class="ue-lede ctas-lede">달마다 마지막 날 값으로 <b>다음 달에 담을 것</b>을 정하는 규칙들입니다. 규칙이 낸 답을 그대로 보일 뿐, 사라는 뜻이 아닙니다.</div>
    <div class="ue-asof"><b>${p[AL.g]} 종가 기준</b></div></div>
  ${_alCanary(p)}
  <div class="al-grid">${list.map(_alCard).join('')}</div>
  <div class="ctas-foot">${noteFold('alloc', '계산 방법 · 자료', `
    <b>공격 · 방어</b>는 위 두 자산(전략에 따라 S&P500)이 오르는 중인지로 갈립니다. <b>오르는 중</b>은 1 · 3 · 6 · 12달 수익률의 평균이 0보다 크다는 뜻입니다(가속 듀얼은 1 · 3 · 6달, 업종 순환은 1 · 3 · 6 · 9 · 12달, 변형 듀얼은 12달).<br>
    <b>수익</b>은 신호가 난 달의 마지막 종가에 담아 다음 달 마지막 종가까지 든 값입니다. 배당을 넣고 세금과 수수료는 뺐습니다. 이번 달은 아직 끝나지 않은 값입니다.<br>
    식과 종목 목록은 태린이아빠의 자산배분 코드 그대로입니다. 다만 코드 몇 벌(가속 듀얼 · 변형 듀얼 · 복합 2배)은 신호가 난 <b>그달</b>의 수익을 성과로 적어 숫자가 부풀려집니다. 여기서는 모두 <b>다음 달</b> 수익으로 셈했습니다.
    '많이 오른 두 종목'은 지금 지수에 든 종목으로 지난달을 되짚으면 결과가 좋게 나와 지난 기록을 싣지 않습니다.<br>
    2배 · 3배 상품은 날마다의 등락을 두 배 · 세 배로 따라가서, 오르내림이 되풀이되면 지수가 제자리여도 값이 줄어듭니다. IRP 계좌에는 주식 비중 한도(70%)와 살 수 없는 상품이 있어, 공격인 달의 비중은 그대로 담을 수 없을 수 있습니다.<br>
    자료는 야후 파이낸스 일봉입니다.`)}</div>`;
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
  return `<ul class="al-w">${w.map(([t, v]) => `<li title="${escAttr(t.replace('.KS', ''))}"><i style="width:${v}%"></i><span>${escapeHtml(AL.p.names[t] || t)}</span><b>${+v.toFixed(1)}%</b></li>`).join('')}</ul>`;
}

function _alCard(s) {
  const [name, rule] = AL_INFO[s.id] || [s.id, ''], p = AL.p, bench = p.bench[s.g], bn = s.g === 'us' ? 'S&P500' : '코스피200';
  const cur = s.hist[s.hist.length - 1], same = cur && cur.on === s.now.on && JSON.stringify(cur.w) === JSON.stringify(s.now.w);
  const y = _alSum(s.hist.slice(0, -1).map(h => h.ret)), by = _alSum(bench.slice(0, -1)), open = AL.open.has(s.id);
  const head = (t, on) => `<h4>${t}<span class="tag-q${on ? ' on' : ''}">${_alState(on)}</span></h4>`;
  return `<div class="card al-card"><div class="card-header"><span class="card-title">${name}</span>${cur ? `<span class="card-sub ph-on">지난 12달 <b style="color:${_alCol(y)}">${_alPct(y)}</b> · ${bn} ${_alPct(by)}</span>` : ''}</div>
    <p class="al-rule">${rule}</p>
    <div class="al-cols">
      ${cur ? `<div>${head(`${_alMonth(cur.m)}에 담는 것`, cur.on)}${_alPicks(cur.w)}</div>` : ''}
      <div>${head('지금 값이면', s.now.on)}${same ? `<p class="al-same">${_alMonth(cur.m)}과 같습니다.</p>` : _alPicks(s.now.w)}</div>
    </div>
    <button class="btn btn-sm al-more" aria-expanded="${open}" onclick="alOpen('${s.id}')">${s.hist.length ? '지난 열두 달' : '점수 상위 열'} ${open ? '접기' : '보기'}</button>
    ${!open ? '' : s.hist.length ? `<table class="ue-tbl al-hist"><thead><tr><th>달</th><th class="ue-l">담은 것</th><th class="ue-n">수익</th><th class="ue-n al-pc">${bn}</th></tr></thead><tbody>
      ${s.hist.map((h, i) => `<tr><td>${h.m.slice(2).replace('-', '.')} <span class="tag-q${h.on ? ' on' : ''}">${_alState(h.on)}</span></td><td class="al-what">${h.w.map(([t, v]) => `${escapeHtml(p.names[t] || t)}${h.w.length > 1 ? ` ${Math.round(v)}` : ''}`).join(' · ')}</td>
        <td class="ue-n" style="color:${_alCol(h.ret)}">${_alPct(h.ret)}</td><td class="ue-n al-pc">${_alPct(bench[i])}</td></tr>`).reverse().join('')}</tbody></table>`
      : `<table class="ue-tbl al-hist"><tbody>${s.score.map(([t, v], i) => `<tr><td class="ue-rk">${i + 1}</td><td class="ue-name"><b>${escapeHtml(p.names[t] || t)}</b><small>${escapeHtml(t)}</small></td><td class="ue-n">${v.toFixed(1)}</td></tr>`).join('')}</tbody></table>`}
  </div>`;
}
