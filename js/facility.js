// facility.js — RESEARCH '신규 시설투자' 페이지 (12-29 · 12-30 원본의 칸과 차례로 다시 만듦)
// [원본] 태린이아빠 「일정 및 수주잔고」의 숨긴 시트 '신규시설투자' — 2017 ~ 2024년 538줄. 칸 · 차례 · 숫자 표시(원 단위 그대로)가 원본과 같다:
//   번호 · 회사명 · 공시날짜(정정전 · 최근공시) · 정정사유 · 투자대상 · 투자목적 · 투자금액(원) · 자기자본대비비율 · 투자기간(시작일 · 종료일) · 공시주소
//   줄은 종료일이 이른 차례. 원본은 끝난 투자 아래에 진행 중인 투자가 번호 1부터 이어지는데, 여기서는 그 둘을 단추로 나눈다.
// 데이터: market_snapshot(kind = 'facility') — 백엔드 collect_facility.py {done, going, skipped, base_end}. 2024-09-21부터는 공시를 읽어 이어 붙인 줄
// 의존: config.js (sb, escapeHtml, escAttr, loadingHTML, noteFold, chipOn), als-* · ue-* · ctas-* 꾸밈

const FC = { view: 'going', q: '', sort: '', n: 100, p: null };
const FC_VIEWS = { going: '진행 중', done: '끝난 투자' };
const FC_SORT = { '': '원본 차례', amt: '투자금액 큰 순', pct: '비율 큰 순', last: '최근 공시 순' };
const FC_STEP = 100;

function pFacility() {
  return `
  <div class="ue-head"><div class="ue-lede ctas-lede">상장사가 공장 · 설비를 새로 짓거나 늘리겠다고 낸 공시입니다. <b>종료일이 이른 차례</b>로 놓았고, 정정 공시가 나오면 같은 줄을 고칩니다.</div><div id="fc-asof" class="ue-asof"></div></div>
  <div class="ctas-bar"><div role="tablist" aria-label="투자">${Object.entries(FC_VIEWS).map(([k, l]) =>
    `<button class="chip${FC.view === k ? ' active' : ''}" role="tab" aria-selected="${FC.view === k}" data-fc-view="${k}" onclick="setFcView('${k}')">${l}</button>`).join('')}</div>
    <div class="als-find"><input class="ue-select" id="fc-q" type="search" placeholder="회사 · 투자대상" aria-label="회사나 투자대상 찾기" value="${escAttr(FC.q)}" oninput="setFcQ(this.value)">
      <select class="ue-select" aria-label="줄 세우기" onchange="setFcSort(this.value)">${Object.entries(FC_SORT).map(([k, l]) => `<option value="${k}"${FC.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
  <div id="fc-body">${loadingHTML()}</div>`;
}

async function loadFacility() {
  const body = document.getElementById('fc-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot')
      .select('base_date,done:payload->done,going:payload->going,skipped:payload->skipped')
      .eq('kind', 'facility').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!body.isConnected) return;
    if (!data?.[0]?.going) { body.innerHTML = '<div class="ue-msg">아직 모은 공시가 없습니다.</div>'; return; }
    FC.p = data[0];
    document.getElementById('fc-asof').innerHTML = `<b>${escapeHtml(FC.p.base_date)} 공시까지</b>`;
    Object.entries(FC_VIEWS).forEach(([k, l]) => { document.querySelector(`[data-fc-view="${k}"]`).textContent = `${l} ${FC.p[k].length.toLocaleString('ko-KR')}`; });
    _fcDraw();
  } catch (e) {
    console.warn('[신규 시설투자]', e);
    if (body.isConnected) body.innerHTML = `<div class="ue-msg">불러오지 못했습니다. ${escapeHtml(e.message || '')}</div>`;
  }
}
function setFcView(v) { FC.view = v; FC.n = FC_STEP; chipOn('fc-view', v); _fcDraw(); }
function setFcSort(k) { FC.sort = k; FC.n = FC_STEP; _fcDraw(); }
let _fcT = 0;
function setFcQ(v) { FC.q = v; FC.n = FC_STEP; clearTimeout(_fcT); _fcT = setTimeout(_fcDraw, 150); }
function fcMore() { FC.n += FC_STEP * 2; _fcDraw(true); }

const _fcUrl = no => `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(no)}`;
const _fcWon = v => v == null ? '—' : v.toLocaleString('ko-KR');

function _fcDraw(keepScroll) {
  const body = document.getElementById('fc-body'), p = FC.p;
  if (!body || !p) return;
  const q = FC.q.trim().toLowerCase().replace(/\s/g, ''), k = FC.sort;
  // 번호는 원본처럼 묶음마다 1부터 — 찾거나 다시 세워도 그 줄의 번호는 그대로
  const rows = p[FC.view].map((x, i) => ({ ...x, i: i + 1 })).filter(x => !q || `${x.name}${x.code}${x.what}${x.why}`.toLowerCase().replace(/\s/g, '').includes(q));
  if (k) rows.sort((a, b) => (a[k] == null) - (b[k] == null) || (a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0));
  const box = body.querySelector('.als-scroll'), at = box ? [box.scrollLeft, keepScroll ? box.scrollTop : 0] : null;
  const more = rows.length > FC.n ? `<div class="als-more"><button class="chip" onclick="fcMore()">${FC_STEP * 2}건 더 보기 (${FC.n} / ${rows.length})</button></div>` : '';
  body.innerHTML = `<div class="card"><div class="card-header card-header--wrap"><span class="card-title">${FC_VIEWS[FC.view]}</span><span class="card-sub ph-on">${rows.length.toLocaleString('ko-KR')}건</span></div>
    ${!rows.length ? '<div class="ue-msg">찾는 투자가 없습니다.</div>' : window.matchMedia('(max-width:768px)').matches ? _fcList(rows.slice(0, FC.n)) : _fcTable(rows.slice(0, FC.n))}${more}</div>
    <div class="ctas-foot">${noteFold('facility', '모으는 방법 · 자료', _fcNote(p))}</div>`;
  const now = body.querySelector('.als-scroll');
  if (now && at) [now.scrollLeft, now.scrollTop] = at;
}

const _fcName = x => x.code ? `<span class="es-link" data-stock-open="${escAttr(x.code)}" data-stock-name="${escAttr(x.name)}" data-stock-tab="market">${escapeHtml(x.name)}</span>` : escapeHtml(x.name);
const _fcHl = x => x.hl ? ` fc-hl-${x.hl === 'r' ? 'r' : 'y'}` : '';

function _fcTable(rows) {
  const t = s => `<td class="fc-t">${escapeHtml(s || '')}</td>`;
  return `<div class="als-scroll"><table class="als-tbl fc-tbl"><thead>
    <tr class="als-g"><th rowspan="2" class="als-n">N</th><th rowspan="2" class="als-nm">회사명</th><th colspan="2">공시날짜</th><th rowspan="2">정정사유</th><th rowspan="2">투자대상</th><th rowspan="2">투자목적</th><th rowspan="2" class="als-n">투자금액(원)</th><th rowspan="2" class="als-n">자기자본대비비율</th><th colspan="2">투자기간</th><th rowspan="2">공시주소</th></tr>
    <tr><th>정정전</th><th>최근공시</th><th>시작일</th><th>종료일</th></tr></thead>
    <tbody>${rows.map(x => `<tr class="${_fcHl(x).trim()}"><td class="als-n">${x.i}</td><td class="als-nm">${_fcName(x)}</td><td>${escapeHtml(x.was)}</td><td>${escapeHtml(x.last)}</td>${t(x.fix)}${t(x.what)}${t(x.why)}
      <td class="als-n"><b>${_fcWon(x.amt)}</b></td><td class="als-n">${x.pct ?? '—'}</td><td>${escapeHtml(x.a || '-')}</td><td>${escapeHtml(x.b || '-')}</td>
      <td class="fc-u">${x.no ? `<a href="${_fcUrl(x.no)}" target="_blank" rel="noopener">${escapeHtml(_fcUrl(x.no))}</a>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// 휴대폰 — 칸이 많아 한 건을 한 장으로. 칸 차례는 표와 같다
function _fcList(rows) {
  const l = (n, v) => v ? `<div class="als-l"><span>${n}</span><b>${v}</b></div>` : '';
  return `<div class="als-list fc-list">${rows.map(x => `<details class="als-row${_fcHl(x)}"><summary><div class="als-t"><small>${x.i}</small><b>${_fcName(x)}</b><small>${escapeHtml(x.last)} 공시</small></div>
      <div class="fc-what">${escapeHtml(x.what || '')}</div>
      <div class="als-k"><span class="als-kv"><small>투자금액(원)</small><b>${_fcWon(x.amt)}</b></span><span class="als-kv"><small>자기자본대비비율</small><b>${x.pct ?? '—'}</b></span><span class="als-kv"><small>종료일</small><b>${escapeHtml(x.b || '-')}</b></span></div></summary>
    <div class="als-all">${l('정정전', escapeHtml(x.was))}${l('최근공시', escapeHtml(x.last))}${l('정정사유', escapeHtml(x.fix))}${l('투자목적', escapeHtml(x.why))}${l('시작일', escapeHtml(x.a || '-'))}
      ${x.no ? `<a class="btn als-go" href="${_fcUrl(x.no)}" target="_blank" rel="noopener">공시 보기</a>` : ''}</div></details>`).join('')}</div>`;
}

const _fcNote = p => `
  태린이아빠 '일정 및 수주잔고'의 표를 칸과 차례 그대로 옮겼습니다. 2024년 9월 20일 공시까지는 원본에 적힌 538건이고, 그 뒤는 DART의 '신규시설투자등' 공시를 읽어 같은 방식으로 이어 붙였습니다.
  원본에 있던 투자도 그 뒤에 정정 공시가 나왔으면 새 내용으로 고쳤습니다.<br>
  <b>정정전</b>은 처음 낸 공시, <b>최근공시</b>는 마지막 정정 공시의 날짜입니다. <b>투자대상</b>은 공시의 투자대상이고, 그 항목이 없는 공시는 투자구분을 적었습니다. 비율은 자기자본의 몇 %인지입니다.
  종료일이 지나면 '끝난 투자'로 옮깁니다. 공시에 적힌 예정일이라 실제로 다 지었다는 뜻은 아닙니다.
  투자를 거둬들인 공시가 나오면 금액과 기간을 비우고 '끝난 투자'의 맨 뒤에 둡니다.<br>
  원본에는 '사옥 · 항공기는 제외'라고 적혀 있습니다. 그래도 원본에 들어 있던 여섯 건은 그대로 두었고, 새로 붙인 것에서는 ${p.skipped}건을 뺐습니다.
  지주회사가 대신 낸 자회사 공시는 자회사가 직접 낸 것과 금액 · 기간이 같으면 뺍니다.<br>
  붉은 줄과 노란 줄은 원본에서 색칠해 둔 줄입니다. 무슨 뜻인지는 원본에 적혀 있지 않습니다.`;
