// accel.js — DISCOVER '가속화 모멘텀' 페이지 (12-29)
// [원본] 태린이아빠 「가속화모멘텀」 엑셀 — 다섯 지수마다 점수가 낮은 30종목과 24달 이력
//   점수 = Σ (k달 수익률 × 가중치), 가중치 1 · 0.6 · 0.3 · 0.15 · −0.05 · −0.34 · −0.37 · −0.4 · −0.43 · −0.47 · −0.5 · −1. 낮은 순서.
//   수정하지 않은 종가를 써서 병합 · 감자를 한 종목이 앞에 온다 — 원본 그대로 두고, 원본처럼 '급변동 확인' 표시를 단다
// 데이터: market_snapshot(kind = 'accel') — 백엔드 collect_accel.py. 원본 이력 다섯 지수 × 23달과 차례까지 같다(KRX300은 원본 명단으로 셈할 때)
// 의존: config.js, us-etf.js의 ue-* 꾸밈

const AC = { grp: 'k200', month: '', all: false, p: null };
const AC_GRPS = { k200: '코스피200', kq150: '코스닥150', klarge: '코스피 대형주', krx300: 'KRX300', kosdaq: '코스닥' };
const AC_W = [1, .6, .3, .15, -.05, -.34, -.37, -.4, -.43, -.47, -.5, -1];
const _acYm = m => `${m.slice(0, 4)}년 ${+m.slice(4)}월`;
const _acPct = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) >= 9.995 ? Math.round(Math.abs(v) * 100).toLocaleString('ko-KR') : (Math.abs(v) * 100).toFixed(1)) + '%';
const _acNum = (v, nd = 2) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(nd);

function pAccel() {
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">지난 1년 동안 <b>많이 오른 뒤 최근 몇 달은 덜 오르거나 내린</b> 종목이 앞에 옵니다. 점수가 낮을수록 앞입니다.</div><div id="ac-asof" class="ue-asof"></div></div>
  <div class="ctas-bar"><div role="group" aria-label="지수" style="flex-wrap:wrap">${Object.entries(AC_GRPS).map(([k, l]) =>
    `<button class="chip${AC.grp === k ? ' active' : ''}" data-ac-grp="${k}" onclick="setAcGrp('${k}')">${l}</button>`).join('')}</div>
    <select class="ue-select" id="ac-month" aria-label="달" onchange="setAcMonth(this.value)"></select></div>
  <div id="ac-body">${loadingHTML()}</div>`;
}

async function loadAccel() {
  const body = document.getElementById('ac-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('base_date,payload').eq('kind', 'accel').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('ac-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다 — 평일 저녁에 채워집니다.</div>'; return; }
    const p = AC.p = data[0].payload, months = [p.month, ...Object.keys(p.hist).sort().reverse()];
    if (!months.includes(AC.month)) AC.month = p.month;
    document.getElementById('ac-month').innerHTML = months.map((m, i) => `<option value="${m}"${m === AC.month ? ' selected' : ''}>${_acYm(m)}${i ? '' : ' (지금까지)'}</option>`).join('');
    _acDraw();
  } catch (e) {
    console.warn('[가속화 모멘텀]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}
function setAcGrp(k) { AC.grp = k; chipOn('ac-grp', k); if (AC.p) _acDraw(); }
function setAcMonth(m) { AC.month = m; if (AC.p) _acDraw(); }

function _acDraw() {
  const body = document.getElementById('ac-body'), p = AC.p, now = AC.month === p.month, g = p.groups[AC.grp];
  if (!body) return;
  document.getElementById('ac-asof').innerHTML = now ? `<b>${escapeHtml(p.asof)} 종가 기준</b>` : `<b>${_acYm(AC.month)} 마지막 종가 기준</b>`;
  // 지난 달은 [코드, 점수, 종가]만 있다
  const rows = now ? g.top.map(([c, s, px, r, j]) => ({ c, s, px, r, j })) : p.hist[AC.month][AC.grp].map(([c, s, px]) => ({ c, s, px }));
  const phone = [0, 2, 5, 11];           // 휴대폰은 1 · 3 · 6 · 12달만
  const jump = now ? rows.filter(r => r.j).length : 0;
  body.innerHTML = `
    ${jump ? `<div class="ctas-cap"><b>급변동</b> 표시 ${jump}종목은 지난 1년 안에 한 달 사이 2.5배 넘게 뛴 적이 있습니다. 주식을 합치거나 줄여서(병합 · 감자) 숫자만 커진 것일 수 있습니다.</div>` : ''}
    <div class="card"><table class="pb-mini tg-stack ph-rows ac-tbl"><thead><tr><th></th><th style="text-align:left">종목</th><th class="ae-num">점수</th><th class="ae-num">종가</th>
      ${now ? AC_W.map((_, i) => `<th class="ae-num">${i + 1}달</th>`).join('') : ''}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="stock-row" data-stock-open="${escAttr(r.c)}" data-stock-name="${escAttr(p.names[r.c])}" data-stock-tab="market">
      <td class="ph-1 ac-rk">${i + 1}</td><td class="ph-1 ph-grow ac-nm">${escapeHtml(p.names[r.c])}${r.j ? ' <span class="tag-q">급변동</span>' : ''}</td>
      <td class="ae-num ph-1r"><b>${_acNum(r.s)}</b></td><td class="ae-num ph-2r">${r.px.toLocaleString('ko-KR')}원</td>
      ${now ? r.r.map((v, k) => `<td class="ae-num ${phone.includes(k) ? 'ph-3' : 'ph-x'}" data-label="${k + 1}달">${_acPct(v)}</td>`).join('') : ''}</tr>`).join('')}</tbody></table></div>
    <div class="ctas-foot">${noteFold('accel', '계산 방법 · 자료', `
      1달 ~ 12달 수익률에 차례로 ${AC_W.map(w => _acNum(w, 2).replace(/0$/, '').replace(/\.0$/, '')).join(' · ')}을 곱해 더한 값이 점수입니다. 음수 가중치가 여섯 달보다 앞선 상승에 크게 걸려 있어, 그동안 많이 오른 종목일수록 점수가 낮습니다.<br>
      ${AC_GRPS[AC.grp]} ${g.n}종목 가운데 열세 달 종가가 다 있는 ${g.ok}종목을 셌습니다. 거래가 한 번도 없던 달과 지금 시장에 오르기 전 달은 종가가 없는 것으로 봅니다. 지난 달들도 지금의 구성종목으로 셈합니다.<br>
      <b>주식 병합 · 감자를 고치지 않은 종가</b>를 씁니다(태린이아빠 '가속화모멘텀' 엑셀과 같음). 원본의 2025년 1월 ~ 2026년 11월 이력 가운데 코스피200 · 코스닥150 · 코스피 대형주 · 코스닥은 30종목의 차례까지 모두 같습니다.
      KRX300은 식은 같지만 원본이 쓴 명단과 지금 명단이 달라 몇 종목이 다릅니다. '급변동' 표시의 기준(150%)은 원본에 적혀 있지 않아 원본에서 표시된 종목을 보고 정했습니다. 매수 추천이 아닙니다.`)}</div>`;
}
