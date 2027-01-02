// us-rank.js — STRATEGY '미국 종목 순위' 페이지 (12-29)
// [원본] 태린이아빠 코랩 코드 셋 — '상대강도 종목(미국S&P)500' · '나스닥100 상대강도 상위' · '미국 S&P500 과 업종 거래대금 분석'
//   rs 상대강도(S&P500, SPY 대비 60·120·250일) · vam 흔들림 대비 상승(최근 10거래일 상위 20) · ndx 나스닥100(최근 10거래일 상위 15) · dv 거래대금 급증(종목 · 업종 ETF 30)
// 데이터: market_snapshot(kind = 'us_rank') — 백엔드 collect_us_rank.py(아침 07:50 · 09:20 '미국 가격 압력'에 이어서)
// 의존: config.js, us-etf.js의 ue-* 꾸밈

const UR = { tab: 'rs', all: false, dv: 'sp', on: '', p: null };
const UR_TABS = { rs: '상대강도', vam: '흔들림 대비 상승', ndx: '나스닥100', dv: '거래대금 급증' };
const UR_SHOW = 30;

function pUsRank() {
  return `
  <div class="ctas-bar"><div role="group" aria-label="보기" style="flex-wrap:wrap">${Object.entries(UR_TABS).map(([k, l]) =>
    `<button class="chip${UR.tab === k ? ' active' : ''}" data-ur-tab="${k}" onclick="setUrTab('${k}')">${l}</button>`).join('')}</div></div>
  <div id="ur-body">${loadingHTML()}</div>`;
}

async function loadUsRank() {
  const body = document.getElementById('ur-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('base_date,payload').eq('kind', 'us_rank').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('ur-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다 — 매일 아침에 채워집니다.</div>'; return; }
    UR.p = data[0].payload;
    _urDraw();
  } catch (e) {
    console.warn('[미국 종목 순위]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function setUrTab(k) { UR.tab = k; UR.on = ''; chipOn('ur-tab', k); if (UR.p) _urDraw(); }
function setUrDv(k) { UR.dv = k; _urDraw(); }
function urMore() { UR.all = true; _urDraw(); }
function urPick(t) {      // 표에서 티커를 누르면 날마다 그 종목 자리를 칠한다
  UR.on = UR.on === t ? '' : t;
  document.querySelectorAll('.ur-mat td[data-t]').forEach(c => c.classList.toggle('on', c.dataset.t === UR.on));
}

const _urUsd = m => m == null ? '—' : `${m < 0 ? '−' : ''}${Math.abs(m) >= 1000 ? Math.round(Math.abs(m) / 100).toLocaleString('ko-KR') + '억' : Math.abs(m) >= 100 ? (Math.abs(m) / 100).toFixed(1) + '억' : Math.round(Math.abs(m) * 100).toLocaleString('ko-KR') + '만'} 달러`;   // m = 백만 달러
const _urN = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
const _urName = t => { const n = UR.p.names[t]; return `<b>${escapeHtml(n?.[0] || t)}</b> <small>${escapeHtml(t)}${n?.[1] ? ' · ' + escapeHtml(n[1]) : ''}</small>`; };

function _urDraw() {
  const body = document.getElementById('ur-body'), p = UR.p;
  if (!body) return;
  const [lede, html, note] = { rs: _urRs, vam: _urVam, ndx: _urNdx, dv: _urDv }[UR.tab](p);
  body.innerHTML = `<div class="ue-head"><div class="ue-lede ctas-lede">${lede}</div><div class="ue-asof"><b>${escapeHtml(p.asof)} 종가 기준</b></div></div>${html}
    <div class="ctas-foot">${noteFold('ur-' + UR.tab, '계산 방법 · 자료', note + `<br>자료는 야후 일봉입니다.${UR.tab === 'rs' || UR.tab === 'vam' ? ' S&amp;P500 명단은 위키백과의 지금 구성종목입니다.' : ''} 매수 추천이 아닙니다.`)}</div>`;
}

function _urRs(p) {
  const it = p.rs.items, rows = UR.all ? it : it.slice(0, UR_SHOW);
  return [`S&amp;P500 종목을 <b>S&amp;P500 ETF(SPY)와 견준 힘</b>입니다. 점수가 50이면 지수와 같고, ${p.rs.strong ? '<b>70 이상</b>만 모았습니다' : '오늘은 70 이상이 없어 상위 10종목을 보입니다'}.`, `
    <div class="card"><div class="card-header card-header--wrap"><span class="card-title">${p.rs.strong ? '70 이상 ' : '상위 '}${it.length}종목</span><span class="ctas-cnt">${p.rs.n}종목 가운데</span></div>
    <table class="ue-tbl ur-tbl"><thead><tr><th class="ue-rk"></th><th class="ue-l">종목</th><th class="ue-n">점수</th><th class="ue-n">평균</th><th class="ue-n ur-pc">60일</th><th class="ue-n ur-pc">120일</th><th class="ue-n ur-pc">250일</th>${[60, 120, 250].map(d => `<th class="ue-n ur-pc">${d}일 점수</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td class="ue-rk">${i + 1}</td><td class="ue-name">${_urName(r[0])}</td><td class="ue-n"><b>${r[5].toFixed(2)}</b></td>
      <td class="ue-n">${_urN(r[4])}</td>${[1, 2, 3].map(k => `<td class="ue-n ur-pc">${_urN(r[k])}</td>`).join('')}${[6, 7, 8].map(k => `<td class="ue-n ur-pc">${r[k] == null ? '—' : r[k].toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${it.length > rows.length ? `<div class="uf-more"><button class="chip" onclick="urMore()">전부 보기 (+${it.length - rows.length})</button></div>` : ''}</div>`, `
    종목 종가 ÷ SPY 종가를 날마다 구하고, 오늘 값이 그 60 · 120 · 250일 평균보다 몇 % 위에 있는지를 셉니다. <b>평균</b>은 셋의 평균, <b>점수</b>는 그 평균을 0~100으로 바꾼 값(100 ÷ (1 + e<sup>−평균÷12</sup>))입니다. 기간마다의 점수도 같은 식입니다.
    태린이아빠의 '미국 S&amp;P500 상대강도' 코드와 같은 식입니다.`];
}

/** 날마다의 상위 목록 — 왼쪽은 마지막 날(이름), 오른쪽은 열흘 표(티커). 누르면 같은 종목이 날마다 어디 있었는지 칠한다 */
function _urDays(d, what) {
  const last = d.top[d.top.length - 1], cnt = t => d.top.filter(x => x.includes(t)).length;
  return `<div class="ue-rank-grid">
    <div class="card"><div class="card-header"><span class="card-title">${what} 상위 ${last.length}</span></div>
      <table class="ue-tbl ur-tbl"><thead><tr><th class="ue-rk"></th><th class="ue-l">종목</th><th class="ue-n">10일 중</th></tr></thead>
      <tbody>${last.map((t, i) => `<tr><td class="ue-rk">${i + 1}</td><td class="ue-name">${_urName(t)}</td><td class="ue-n">${cnt(t)}일</td></tr>`).join('')}</tbody></table></div>
    <div class="card"><div class="card-header card-header--wrap"><span class="card-title">최근 10거래일</span><span class="ctas-cnt">누르면 그 종목 자리를 칠합니다</span></div>
      <table class="ue-mat ur-mat"><thead><tr><th></th>${d.days.map((x, i) => `<th class="${i === d.days.length - 1 ? 'last' : ''}${i < 5 ? ' ur-pc' : ''}">${x.slice(5).replace('-', '/')}</th>`).join('')}</tr></thead>
      <tbody>${last.map((_, r) => `<tr><td class="ue-rk">${r + 1}</td>${d.top.map((x, i) => `<td data-t="${escAttr(x[r] || '')}" data-kb tabindex="0" role="button" class="${i === d.top.length - 1 ? 'last' : ''}${i < 5 ? ' ur-pc' : ''}${x[r] && x[r] === UR.on ? ' on' : ''}" onclick="urPick('${escJsStr(x[r] || '')}')">${escapeHtml(x[r] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  </div>`;
}

function _urVam(p) {
  return [`S&amp;P500에서 <b>덜 흔들리면서 오른</b> 종목입니다. 많이 올랐어도 날마다 크게 출렁였으면 뒤로 밀립니다.`, _urDays(p.vam, '오늘'), `
    최근 63 · 126 · 252거래일마다 하루 수익률의 평균 ÷ 표준편차를 구해 셋을 평균합니다. 날마다 상위 20종목입니다. 최근 1년 동안 종가가 하루라도 빈 종목은 빼고 ${p.vam.n}종목을 봅니다.
    태린이아빠의 '변동성 조정 모멘텀' 표와 같은 식입니다.`];
}

function _urNdx(p) {
  return [`나스닥100에서 <b>최근 석 달 · 여섯 달 · 1년 수익률이 높은</b> 종목입니다.`,
    (p.ndx.neg?.length ? `<div class="ctas-cap">${p.ndx.neg.map(d => d.slice(5).replace('-', '/')).join(' · ')}은 SPY의 값이 0보다 작아 원본 식대로 나누면 차례가 거꾸로 됩니다.</div>` : '') + _urDays(p.ndx, '오늘'), `
    63 · 126 · 252거래일 하루 수익률의 평균에 0.5 · 0.3 · 0.2를 곱해 더하고, 같은 식으로 구한 SPY의 값으로 나눕니다. 날마다 상위 15종목입니다. 배당을 반영한 종가를 씁니다.
    명단은 원본 코드에 적힌 101종목(2025년판) 그대로라 지금의 나스닥100 구성종목과 다릅니다. 그 가운데 ANSS는 상장폐지된 앤시스의 티커인데, 지금은 어떤 주식이 내리면 오르는 하루 −1배 ETF가 이 티커를 씁니다. 원본 코드가 그 ETF의 주가를 받으므로 여기서도 그대로 둡니다.
    태린이아빠의 '나스닥100 상대강도 상위' 코드와 같은 식입니다.`];
}

function _urDv(p) {
  const etf = UR.dv === 'etf', rows = p.dv[UR.dv];
  const nm = t => etf ? `<b>${escapeHtml(t)}</b> <small>${escapeHtml(p.etf[t]?.[0] || '')}</small>` : _urName(t);
  return [`마지막 날 거래대금이 <b>그 앞 닷새 평균보다 얼마나 늘었는지</b>입니다. 늘어난 금액이 큰 차례로 30개입니다.${rows.some(r => r[3] < 0) ? ` 이날은 늘어난 것이 30개가 안 돼 줄어든 것도 섞여 있습니다.` : ''}`, `
    <div class="ue-tabs" role="group" aria-label="대상">${[['sp', 'S&amp;P500 종목'], ['etf', '업종 ETF']].map(([k, l]) => `<button class="chip${UR.dv === k ? ' active' : ''}" aria-pressed="${UR.dv === k}" onclick="setUrDv('${k}')">${l}</button>`).join('')}</div>
    <div class="card"><table class="ue-tbl ur-tbl"><thead><tr><th class="ue-rk"></th><th class="ue-l">${etf ? 'ETF' : '종목'}</th><th class="ue-n">늘어난 금액</th><th class="ue-n">비율</th><th class="ue-n ur-pc">마지막 날</th><th class="ue-n ur-pc">앞 닷새 평균</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td class="ue-rk">${i + 1}</td><td class="ue-name">${nm(r[0])}</td><td class="ue-n"><b>${_urUsd(r[3])}</b></td><td class="ue-n">${r[4] == null ? '—' : _urN(r[4] * 100) + '%'}</td>
      <td class="ue-n ur-pc">${_urUsd(r[1])}</td><td class="ue-n ur-pc">${_urUsd(r[2])}</td></tr>`).join('')}</tbody></table></div>`, `
    거래대금 = 종가 × 거래량. 늘어난 금액 = 마지막 날 − 그 앞 5거래일 평균. 값이 오른 날인지 내린 날인지는 가리지 않습니다. ${p.dv.n ? `S&amp;P500 명단은 원본처럼 한국경제의 S&amp;P500 페이지에서 그날그날 가져와 ${p.dv.n}종목을 봅니다. 그 페이지에 없거나 시세가 없는 종목은 빠집니다. ` : ''}업종 ETF는 원본 코드에 적힌 170개를 봅니다.
    태린이아빠의 '미국 S&amp;P500과 업종 거래대금 분석' 코드와 같은 식입니다.`];
}
