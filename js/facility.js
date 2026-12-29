// facility.js — RESEARCH '신규 시설투자' 페이지 (12-29)
// [원본] 태린이아빠 「일정 및 수주잔고」의 숨긴 시트 '신규시설투자'(2017 ~ 2024년 162건을 손으로 적은 표) — 칸과 규칙을 그대로:
//   회사 · 공시날짜(첫 공시 · 최근 공시) · 정정사유 · 투자대상 · 투자목적 · 투자금액 · 자기자본대비 · 투자기간, 사옥 · 항공기 투자는 뺀다
// 데이터: market_snapshot(kind = 'facility') — 백엔드 collect_facility.py(우리 공시 표가 시작된 2026-05-12부터, 정정 공시는 한 줄로)
// 의존: config.js

const FC = { sort: 'last', asc: false, p: null };
const FC_SORT = [['last', '최근 공시'], ['amt', '투자금액'], ['pct', '자기자본 대비'], ['b', '끝나는 날']];

function pFacility() {
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">상장사가 공장 · 설비를 새로 짓거나 늘리겠다고 낸 공시입니다. 정정 공시가 나오면 같은 줄을 고칩니다.</div><div id="fc-asof" class="ue-asof"></div></div>
  <div id="fc-body">${loadingHTML()}</div>`;
}

async function loadFacility() {
  const body = document.getElementById('fc-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot')
      .select('base_date,items:payload->items,skipped:payload->skipped,left:payload->left,since:payload->>since')
      .eq('kind', 'facility').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('fc-body')) return;
    if (!data?.[0]) { body.innerHTML = '<div class="ue-msg">아직 모은 공시가 없습니다.</div>'; return; }
    FC.p = data[0];
    _fcDraw();
  } catch (e) {
    console.warn('[신규 시설투자]', e);
    body.innerHTML = `<div class="ue-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}
function setFcSort(k) { if (FC.sort === k) FC.asc = !FC.asc; else { FC.sort = k; FC.asc = false; } _fcDraw(); }

function _fcDraw() {
  const body = document.getElementById('fc-body'), p = FC.p;
  if (!body) return;
  document.getElementById('fc-asof').innerHTML = `<b>${escapeHtml(p.since)} ~ ${escapeHtml(p.base_date)} 공시</b>`;
  const dir = FC.asc ? 1 : -1, k = FC.sort, md = d => d ? d.slice(2).replaceAll('-', '.') : '—';
  const rows = [...p.items].sort((a, b) => (a[k] == null || a[k] === '') - (b[k] == null || b[k] === '') || (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * dir || (a.no < b.no ? 1 : -1));
  const th = (key, name, cls = 'ae-num') => `<th class="${cls} ue-sort${k === key ? ' on' : ''}" data-kb tabindex="0" role="button" onclick="setFcSort('${key}')">${name}${k === key ? (FC.asc ? ' ↑' : ' ↓') : ''}</th>`;
  body.innerHTML = `${phSort(FC_SORT, k, FC.asc, 'setFcSort')}
    <div class="card"><div class="card-header card-header--wrap"><span class="card-title">투자 ${rows.length}건</span>${p.skipped ? `<span class="ctas-cnt">사옥 · 항공기 ${p.skipped}건은 뺐습니다</span>` : ''}</div>
    <table class="pb-mini tg-stack ph-rows fc-tbl"><thead><tr><th style="text-align:left">회사</th><th style="text-align:left">무엇에 · 왜</th>${th('amt', '투자금액')}${th('pct', '자기자본 대비')}${th('b', '투자 기간')}${th('last', '공시')}</tr></thead>
    <tbody>${rows.map(x => `<tr>
      <td class="ph-1 ph-grow fc-nm">${x.code ? `<span class="es-link" data-stock-open="${escAttr(x.code)}" data-stock-name="${escAttr(x.name)}" data-stock-tab="market">${escapeHtml(x.name)}</span>` : escapeHtml(x.name)}${x.sub ? `<small>자회사 ${escapeHtml(x.sub)}</small>` : ''}</td>
      <td class="ph-4 fc-what"><b>${escapeHtml(x.what || x.kind || '시설투자')}</b>${x.why ? `<span>${escapeHtml(x.why)}</span>` : ''}${x.fix ? `<em>정정: ${escapeHtml(x.fix)}${x.was ? ` (처음 ${_phAmt(x.was)})` : ''}</em>` : ''}</td>
      <td class="ae-num ph-1r"><b>${_phAmt(x.amt)}</b></td><td class="ae-num ph-2" data-label="자기자본의">${x.pct == null ? '—' : x.pct.toFixed(1) + '%'}</td>
      <td class="ae-num ph-2" >${md(x.a)} ~ ${md(x.b)}</td>
      <td class="ae-num ph-2r"><a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(x.no)}" target="_blank" rel="noopener">${md(x.last)}</a>${x.first && x.first !== x.last ? `<small class="fc-first">처음 ${md(x.first)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="ctas-foot">${noteFold('facility', '모으는 방법 · 자료', `
      DART의 '신규시설투자등' 공시 원문에서 투자대상 · 목적 · 금액 · 자기자본 대비 · 기간을 읽습니다. 같은 회사가 같은 이사회 결의일 · 시작일로 낸 정정 공시는 한 줄로 모으고 마지막 공시의 내용을 보입니다.
      지주회사가 대신 낸 자회사 공시는 자회사가 직접 낸 것과 금액 · 기간이 같으면 뺍니다.<br>
      칸과 '사옥 · 항공기 투자는 뺀다'는 규칙은 태린이아빠 '일정 및 수주잔고'의 표와 같습니다. 원본은 2017 ~ 2024년을 손으로 적은 것이고, 여기는 우리가 공시를 모으기 시작한 2026년 5월 12일부터입니다.`)}</div>`;
}
const _phAmt = v => v == null ? '—' : v >= 1e12 ? `${(v / 1e12).toFixed(1)}조원` : v >= 1e8 ? `${Math.round(v / 1e8).toLocaleString('ko-KR')}억원` : `${Math.round(v / 1e4).toLocaleString('ko-KR')}만원`;
