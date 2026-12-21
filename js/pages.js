// pages.js — 텔레그램 채널 관련 페이지 (overview, rooms, notice, logs)
// 투자현황 → investment.js / 스크리너 → screener.js

/**
 * PAGE_META — 페이지 키 → { title, fn, onLoad, onUnload } 단일 정의
 * nav.js와 draw()가 이 테이블을 참조 (타이틀/함수명 중복 정의 방지)
 *
 * onLoad:   draw() 후 추가로 실행할 초기화 함수명 (문자열 or null)
 * onUnload: 다른 페이지로 떠날 때 정리 함수명 (타이머·폴링·차트 해제) — go()가 호출
 */
const PAGE_META = {
  overview:   { title: '채널 대시보드', fn: 'pOverview',    onLoad: null },
  rooms:      { title: '채팅방 관리',   fn: 'pRooms',       onLoad: null },
  notice:     { title: '공지 발송',     fn: 'pNotice',      onLoad: 'loadNotices' },
  logs:       { title: '동기화 기록',   fn: 'pLogs',        onLoad: 'loadLogs' },
  members:    { title: '멤버 관리',     fn: 'pMembers',     onLoad: 'loadMembers' },
  botconfig:  { title: '봇 관리',       fn: 'pBotConfig',   onLoad: 'loadBotConfig' },
  investment: { title: '오늘의 시황',   fn: 'pInvestment',  onLoad: 'loadInvestment', onUnload: 'unloadInvestment' },
  usmarket:   { title: '미국 지표',     fn: 'pUsMarket',    onLoad: 'loadUsMarket', onUnload: 'unloadUsMarket' },
  krsched:    { title: '주요일정',      fn: 'pKrSchedule',  onLoad: 'loadKrSchedule' },
  company:    { title: '모니터링 종목',  fn: 'pCompany',     onLoad: 'loadCompanyPage' },
  watchlist:  { title: '투자노트',      fn: 'pWatchlist',   onLoad: '_initWatchlist' },
  screener:   { title: '종목 스크리너', fn: 'pScreener',    onLoad: null },
  highlow:    { title: '고가/저가 근접', fn: 'pHighLow',     onLoad: 'loadHighLow' },
  flowrank:   { title: '일별 수급',     fn: 'pFlowRank',    onLoad: 'loadFlowRank' },
  sectorosc:  { title: '업종 수급',     fn: 'pSectorOsc',   onLoad: 'loadSectorOsc', onUnload: 'unloadSectorOsc' },
  activeetf:  { title: '액티브 ETF',    fn: 'pActiveEtf',   onLoad: 'loadActiveEtf' },
  etfshares:  { title: 'ETF 좌수증가',  fn: 'pEtfShares',   onLoad: 'loadEtfShares' },
  warnrelease:{ title: '투자경고 해제', fn: 'pWarnRelease', onLoad: 'loadWarnRelease' },
  estage:     { title: '실적 국면',     fn: 'pEarnStage',   onLoad: 'loadEarnStage', onUnload: 'unloadEarnStage' },
  runway:     { title: '현금 버티기',   fn: 'pCashRunway',  onLoad: 'loadCashRunway' },
  financials: { title: '기업 분석',     fn: 'pFinancials',  onLoad: 'initFinancials' },
  report:     { title: '종목 리포트',   fn: 'pReport',      onLoad: null },
  comparison: { title: '기업 비교 분석',fn: 'pComparison',  onLoad: 'initCmpPage' },
  sectorearn: { title: '섹터 실적',     fn: 'pSectorEarn',  onLoad: 'loadSectorEarn' },
  exports:    { title: '수출 데이터',   fn: 'pExports',     onLoad: 'loadExports', onUnload: 'unloadExports' },
  twrev:      { title: '대만 월매출',   fn: 'pTwRevenue',   onLoad: 'loadTwRevenue', onUnload: 'unloadTwRevenue' },
  jptw:       { title: '일본·대만 시세', fn: 'pJpTw',        onLoad: 'loadJpTw', onUnload: 'unloadJpTw' },
  aihw:       { title: 'AI 하드웨어',   fn: 'pAiHw',        onLoad: 'loadAiHw', onUnload: 'unloadAiHw' },
  krbacklog:  { title: '주요 수주잔고', fn: 'pKrBacklog',   onLoad: 'loadKrBacklog', onUnload: 'unloadKrBacklog' },
  strathome:  { title: '월간 비중 요약', fn: 'pStratHome',  onLoad: 'loadStratHome' },
  usetf:      { title: '미국 ETF',      fn: 'pUsEtf',       onLoad: 'loadUsEtf', onUnload: 'unloadUsEtf' },
  us52w:      { title: '미국 52주 전략', fn: 'pUs52w',       onLoad: 'loadUs52w', onUnload: 'unloadUs52w' },
  usinverse:  { title: '미국 인버스 혼용', fn: 'pUsInverse', onLoad: 'loadUsInverse', onUnload: 'unloadUsInverse' },
  kretf:      { title: '한국 ETF',      fn: 'pKrEtf',       onLoad: 'loadKrEtf', onUnload: 'unloadUsEtf' },
  krmonth:    { title: '국내 월 리밸런싱', fn: 'pKrMonthly', onLoad: 'loadKrMonthly', onUnload: 'unloadKrMonthly' },
  usmonth:    { title: '미국 월 리밸런싱', fn: 'pUsMonthly', onLoad: 'loadUsMonthly', onUnload: 'unloadUsMonthly' },
  stocks:     { title: '종목 관리',     fn: 'pStocks',      onLoad: 'loadStocks' },
  pro:        { title: '프로 채널',     fn: 'pPro',         onLoad: 'initPro' },
  team:       { title: '팀원 관리',     fn: 'pTeam',        onLoad: 'loadTeam' },
  settings:   { title: '설정',          fn: 'pSettings',    onLoad: null },
};

// watchlist 초기화 래퍼 (onLoad 단일 함수 제약 우회)
function _initWatchlist() { loadWatchlist(); }

// 휴대폰에선 순위 상자가 따로 스크롤되지 않게 쭉 펼치되 위 10곳만, 나머지는 '더 보기'(12-20 텔레그램 점수)
const OV_RANK_SHOW = 10;
// 방 상태 이름·색 = 채팅방 관리 표와 같은 기준(rooms.status) — 12-20 숫자 이름 맞추기
//   예전엔 유료(paid)를 '정원 마감'으로 세고, 방별 목록은 멤버 수로만 마감/입장을 갈라 화면마다 달랐다
const ROOM_STATE = {
  open: { short: '입장', color: 'var(--green)' },
  paid: { short: '유료', color: 'var(--accent)' },
  full: { short: '마감', color: 'var(--warn)' },
};
function pOverview() {
  // 기업/산업 채팅방 분리
  const companyRooms  = A.rooms.filter(r => r.room_type !== 'industry');
  const industryRooms = A.rooms.filter(r => r.room_type === 'industry');

  const total  = companyRooms.length;
  const paid   = companyRooms.filter(r => r.status === 'paid').length;
  const fullN  = companyRooms.filter(r => r.status === 'full').length;
  const open   = companyRooms.filter(r => r.status === 'open').length;
  const totalM = companyRooms.reduce((s,r) => s + (r.members||0), 0);
  const pct = n => total ? Math.round(n / total * 100) : 0;

  // 산업별 집계 (기업 채팅방 기준, 산업채팅방만 있는 경우도 포함)
  const catMap = {};
  // 산업채팅방만 있는 경우도 catMap에 키 생성
  industryRooms.forEach(r => {
    if (!catMap[r.cat]) catMap[r.cat] = { n:0, m:0, industryM:0, industryLink:'' };
    catMap[r.cat].industryM    = r.members || 0;
    catMap[r.cat].industryLink = r.link || '';
  });
  companyRooms.forEach(r => {
    if (!catMap[r.cat]) catMap[r.cat] = { n:0, m:0, industryM:0, industryLink:'' };
    catMap[r.cat].n++;
    catMap[r.cat].m += r.members || 0;
  });

  const sortedRooms = [...companyRooms].sort((a,b) => b.members - a.members);
  return `
  <div class="metrics-grid">
    <div class="metric-card"><div class="metric-label">기업방</div><div class="metric-value">${total}</div><div class="metric-sub">산업방 ${industryRooms.length}곳은 따로 · 모두 ${A.rooms.length}곳</div></div>
    <div class="metric-card"><div class="metric-label">기업방 멤버</div><div class="metric-value">${totalM.toLocaleString()}</div><div class="metric-sub" title="멤버 수는 봇이 매일 07:10에 다시 셉니다. 채팅방 관리의 동기화 버튼으로 바로 셀 수도 있습니다.">${ovSyncedAt()}</div></div>
    <div class="metric-card"><div class="metric-label">일반 입장</div><div class="metric-value" style="color:${ROOM_STATE.open.color}">${open}</div><div class="metric-sub">기업방의 ${pct(open)}%</div></div>
    <div class="metric-card"><div class="metric-label">유료 입장</div><div class="metric-value" style="color:${ROOM_STATE.paid.color}">${paid}</div><div class="metric-sub">${fullN ? `정원 마감 ${fullN}곳 따로` : '일반 정원이 차서 유료로 바꾼 방'}</div></div>
  </div>
  <div class="ov-2col">
    <div class="card"><div class="card-header"><span class="card-title">산업별 현황</span></div><div class="card-body" style="padding:.75rem 1rem">
      ${Object.entries(catMap).sort((a,b)=>b[1].m-a[1].m).map(([cat,v])=>{
        const compList = companyRooms.filter(r=>r.cat===cat).sort((a,b)=>b.members-a.members);
        const catId = 'cat-' + cat.replace(/[^a-zA-Z0-9가-힣]/g,'');
        const indLink = safeUrl(v.industryLink);  // javascript: 등 비정상 스킴 차단
        return `
        <div style="border-bottom:1px solid var(--border)">
          <div class="ov-cat-row" style="display:flex;align-items:center;gap:10px;padding:9px 0;cursor:pointer"
               aria-expanded="false" aria-controls="${catId}" onclick="toggleCatDetail('${catId}', this)">
            <span class="cat-dot" style="background:${CATS[cat]||'#888'}"></span>
            <span class="ov-c-name" style="font-weight:600;font-size:calc(13px*var(--m-body));min-width:56px">${cat}</span>
            <span class="ov-c-sub">${v.industryM > 0 ? `
            <span style="font-size:calc(12px*var(--m-sub));color:var(--text2)">
              ${indLink
                ? `<a href="${escAttr(indLink)}" target="_blank" rel="noopener" class="ov-ind-link" onclick="event.stopPropagation()">산업방</a>`
                : '산업방'}
              <span style="color:var(--text1);margin-left:3px">${v.industryM.toLocaleString()}명</span>
            </span>` : '<span></span>'}
            <span class="ov-c-sp" style="flex:1"></span>
            <span style="font-size:calc(12px*var(--m-sub));color:var(--text1)">기업방 <b>${v.n}</b>개</span></span>
            <span class="ov-c-m" style="font-size:calc(13px*var(--m-body));font-weight:600;min-width:70px;text-align:right">${v.m.toLocaleString()}명</span>
            <span class="ov-c-ic" aria-hidden="true">${_ICO.chev}</span>
          </div>
          <div id="${catId}" style="display:none;padding:2px 0 10px 18px">
            ${compList.map(r=>`
              <div style="display:flex;align-items:center;gap:6px;padding:3px 0">
                <span style="font-size:calc(12px*var(--m-sub));flex:1;color:var(--text1)">${escapeHtml(r.name)}</span>
                <span style="font-size:calc(12px*var(--m-sub));color:var(--text1);min-width:52px;text-align:right">${(r.members||0).toLocaleString()}명</span>
                <span style="font-size:calc(12px*var(--m-sub));font-weight:400;min-width:28px;text-align:center;color:${(ROOM_STATE[r.status]||ROOM_STATE.open).color}">${(ROOM_STATE[r.status]||ROOM_STATE.open).short}</span>
                ${safeUrl(r.link)?`<a href="${escAttr(safeUrl(r.link))}" target="_blank" rel="noopener" class="ov-room-link" aria-label="${escAttr(r.name)} 방 열기">${_ICO.chev}</a>`:'<span style="width:12px"></span>'}
              </div>`).join('')}
          </div>
        </div>`;
      }).join('')}
    </div></div>
    <div class="card"><div class="card-header"><span class="card-title">채팅방 멤버 순위</span></div><div class="card-body ov-rank">
      ${sortedRooms.map((r,i)=>`<div${i >= OV_RANK_SHOW ? ' class="ov-extra"' : ''} style="display:flex;align-items:center;gap:8px;padding:5px 0;font-size:calc(13px*var(--m-body))"><span style="width:18px;color:var(--text2);font-size:calc(12px*var(--m-sub));font-weight:600">${i+1}</span><span style="flex:1">${escapeHtml(r.name)}</span><span style="color:var(--text1);font-size:calc(12px*var(--m-sub))">${(r.members||0).toLocaleString()}</span><div style="width:50px"><div class="progress"><div class="progress-fill" style="background:${CATS[r.cat]||'#888'};width:${Math.min(100,Math.round((r.members||0)/(r.max_members||1000)*100))}%"></div></div></div></div>`).join('')}
      ${sortedRooms.length > OV_RANK_SHOW ? `<button type="button" class="sub-more-btn ov-more-btn" onclick="this.parentElement.classList.add('ov-all')">${sortedRooms.length - OV_RANK_SHOW}곳 더 보기</button>` : ''}
    </div></div>
  </div>`;
}

// ── 채팅방 목록 행 렌더링 (순수 함수 — 부분 업데이트에도 재사용) ──
//  12-20: Chat ID 칸은 상세로(없을 때만 이름 옆 표시), 버튼은 하는 일을 글자로, 휴대폰은 카드(style.css .rooms-table)
const ROOM_BADGE = {
  open: { cls: 'badge-open', label: '일반 입장' },
  paid: { cls: 'badge-paid', label: '유료 입장' },
  full: { cls: 'badge-full', label: '정원 마감' },
};
const ROOM_NEXT_LABEL = { open: '유료로 바꾸기', paid: '마감으로 바꾸기', full: '일반으로 바꾸기' };
function _renderRoomRow(r) {
  const fill = Math.min(100, Math.round((r.members||0) / (r.max_members||1000) * 100));
  const barColor = fill > 90 ? 'var(--warn)' : 'var(--tg)';   // 정원에 가까움 = 주황(빨강은 '오름' 뜻이라 안 씀)
  const st = ROOM_BADGE[r.status] || ROOM_BADGE.open;
  const noCid = !String(r.chat_id || '').trim();
  return `<tr>
    <td class="rm-name"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <span class="cat-dot" style="background:${CATS[r.cat]||'#888'}"></span>
      <span style="font-weight:600">${escapeHtml(r.name)}</span>
      ${r.code ? `<span class="t-meta">${escapeHtml(r.code)}</span>` : ''}
      ${noCid ? '<span class="rm-warn" title="봇이 이 방을 모릅니다 — 상세에서 Chat ID를 넣으세요">Chat ID 없음</span>' : ''}
    </div></td>
    <td class="rm-cat">
      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
        <span class="badge badge-cat">${escapeHtml(r.cat || '')}</span>
        ${r.room_type==='industry' ? '<span class="rm-ind">산업방</span>' : ''}
        ${r.sub_cat && r.sub_cat !== '산업전체' ? `<span class="rm-sub">${escapeHtml(r.sub_cat)}</span>` : ''}
      </div>
    </td>
    <td class="rm-mem">
      <div>${(r.members||0).toLocaleString()}<span style="color:var(--text2)">/${(r.max_members||1000).toLocaleString()}</span></div>
      <div class="progress" style="margin-top:4px" role="img" aria-label="정원의 ${fill}%">
        <div class="progress-fill" style="background:${barColor};width:${fill}%"></div>
      </div>
    </td>
    <td class="rm-st"><span class="badge ${st.cls}">${r.status === 'paid' ? _ICO.lock : ''}${st.label}</span></td>
    <td class="rm-acts"><div class="room-acts">
      <button type="button" class="btn btn-sm" onclick="openDetail(${r.id})">상세</button>
      ${canEdit() ? `<button type="button" class="btn btn-sm" onclick="syncOne(${r.id})" title="이 방 멤버 수를 지금 다시 셉니다">멤버 수 세기</button>
        <button type="button" class="btn btn-sm" onclick="toggleStatus(${r.id})">${ROOM_NEXT_LABEL[r.status] || ROOM_NEXT_LABEL.open}</button>` : ''}
      <button type="button" class="btn btn-sm rm-more" onclick="roomActSheet(${r.id}, this)" aria-haspopup="dialog" aria-label="${escAttr(r.name)} 관리">관리</button>
    </div></td>
  </tr>`;
}

/** 휴대폰 채팅방 카드의 '관리' — 상세·멤버 수 세기·상태 바꾸기를 아래에서 올라오는 창으로(12-20, 카드 두 줄로 줄이며) */
function roomActSheet(id, opener) {
  const r = (A.rooms || []).find(x => x.id === id);
  if (!r) return;
  const acts = [{ label: '상세 보기', run: () => openDetail(id) }];
  if (canEdit()) {
    acts.push({ label: '멤버 수 세기', run: () => syncOne(id) });
    acts.push({ label: ROOM_NEXT_LABEL[r.status] || ROOM_NEXT_LABEL.open, run: () => toggleStatus(id) });
  }
  openActSheet(r.name, acts, opener);
}

/** 현재 A 상태 기준으로 채팅방 필터+정렬 결과 반환 */
function _getFilteredRooms() {
  const q = A.q.trim().toLowerCase();
  let filtered = A.rooms.filter(r => {
    const cOk = A.cat === 'all' || r.cat === A.cat;
    const sOk = A.status === 'all' || r.status === A.status;
    const qOk = !q || r.name.toLowerCase().includes(q) || (r.keywords||'').toLowerCase().includes(q);
    return cOk && sOk && qOk;
  });
  if (A.sortBy === 'members') {
    filtered = [...filtered].sort((a, b) =>
      A.sortDir === 'asc' ? (a.members||0) - (b.members||0) : (b.members||0) - (a.members||0)
    );
  }
  return filtered;
}

// ── 필터 적용 후 목록만 업데이트 (draw() 전체 재렌더링 없음 → IME 버그 해결) ──
function _filterAndRenderRooms() {
  const filtered = _getFilteredRooms();

  const tbody = document.getElementById('room-tbody');
  const count = document.getElementById('room-count');
  if (tbody) tbody.innerHTML = filtered.map(_renderRoomRow).join('');
  if (count) count.textContent = `${filtered.length}개`;
  const catSel = document.getElementById('room-cat-sel');   // 휴대폰 산업 고르기 상자(칩과 같은 A.cat)
  if (catSel) catSel.value = A.cat;

  // 멤버 수 컬럼 헤더 정렬 아이콘 업데이트
  const th = document.getElementById('th-members');
  if (th) th.textContent = '멤버 수 ' + (A.sortBy === 'members' ? (A.sortDir === 'asc' ? '▲' : '▼') : '↕');

  // 칩 active 상태 업데이트
  document.querySelectorAll('[data-status]').forEach(b =>
    b.classList.toggle('active', b.dataset.status === A.status));
  document.querySelectorAll('[data-cat]').forEach(b =>
    b.classList.toggle('active', b.dataset.cat === A.cat));
}

// 채팅방 관리 ↔ 동기화 기록 — 한 메뉴 안의 두 탭(12-20 메뉴 8→7, 사이드바 '채팅방 관리'가 둘 다 대표)
function roomsTabs(cur) {
  const t = (page, label) => `<button type="button" class="tab${cur === page ? ' active' : ''}"${cur === page ? ' aria-current="page"' : ''} onclick="go('${page}')">${label}</button>`;
  return `<div class="tabs">${t('rooms', '채팅방 목록')}${t('logs', '동기화 기록')}</div>`;
}

function pRooms() {
  const cats = [...new Set(A.rooms.map(r => r.cat))].sort();
  const filtered = _getFilteredRooms();
  return `
  ${roomsTabs('rooms')}
  <div class="filter-bar rooms-filter">
    <input class="search-box" id="room-search-input" aria-label="채팅방 이름·키워드로 찾기" placeholder="이름·키워드 검색..." value="${escAttr(A.q)}">
    <select class="form-select rf-cat-sel" id="room-cat-sel" aria-label="산업으로 거르기" onchange="A.cat=this.value;_filterAndRenderRooms()">
      <option value="all">전체 산업</option>
      ${cats.map(c => `<option value="${escAttr(c)}"${A.cat===c?' selected':''}>${escapeHtml(c)}</option>`).join('')}
    </select>
    <button class="chip ${A.status==='all'?'active':''}" data-status="all"
      onclick="A.status='all';_filterAndRenderRooms()">전체</button>
    <button class="chip ${A.status==='open'?'active':''}" data-status="open"
      onclick="A.status='open';_filterAndRenderRooms()">일반 입장</button>
    <button class="chip ${A.status==='paid'?'active':''}" data-status="paid"
      onclick="A.status='paid';_filterAndRenderRooms()">유료 입장</button>
    <button class="chip ${A.status==='full'?'active':''}" data-status="full"
      onclick="A.status='full';_filterAndRenderRooms()">정원 마감</button>
    <span class="rf-div" style="width:1px;height:14px;background:var(--border2);margin:0 2px"></span>
    <button class="chip ${A.cat==='all'?'active':''}" data-cat="all"
      onclick="A.cat='all';_filterAndRenderRooms()">전체 산업</button>
    ${cats.map(c => `<button class="chip ${A.cat===c?'active':''}" data-cat="${escAttr(c)}"
      onclick="A.cat='${escJsStr(c)}';_filterAndRenderRooms()">${escapeHtml(c)}</button>`).join('')}
  </div>
  <div style="font-size:calc(12px*var(--m-sub));color:var(--text2);margin-bottom:.75rem" id="room-count">${filtered.length}개</div>
  <div class="card"><div class="table-wrap"><table class="rooms-table">
    <thead><tr><th>채팅방</th><th>산업</th><th id="th-members" onclick="A.sortBy='members';A.sortDir=(A.sortDir==='desc'?'asc':'desc');_filterAndRenderRooms()" style="cursor:pointer;user-select:none">멤버 수 ↕</th><th>상태</th><th>관리</th></tr></thead>
    <tbody id="room-tbody">${filtered.map(_renderRoomRow).join('')}</tbody>
  </table></div></div>`;
}

function pNotice() {
  if (!canEdit()) return `<div style="padding:2rem;text-align:center;color:var(--text2);font-size:calc(13px*var(--m-body))">발송 권한이 없습니다 (viewer)</div>`;

  const rooms = A.rooms;
  const openCount    = rooms.filter(r => r.status === 'open').length;
  const companyCount = rooms.filter(r => r.room_type === 'company').length;

  // 어드민 채널: app_config.admin_chat_id (@batiinvest)
  const adminChatId = (A.config?.admin_chat_id || '').trim();
  const adminRoom   = adminChatId
    ? rooms.find(r => (r.chat_id || '').trim() === adminChatId)
    : null;
  const adminTarget = adminRoom ? `room:${adminRoom.id}` : (adminChatId ? 'admin_direct' : '');

  // 바티인베스트 채팅방 (@BatiInvestChat)
  const batiChatRoom = rooms.find(r =>
    (r.chat_id || '').toLowerCase().includes('batiinvestchat') ||
    (r.link   || '').toLowerCase().includes('batiinvestchat')
  );
  const batiTarget = batiChatRoom ? `room:${batiChatRoom.id}` : 'bati_direct';

  const indChips = INDUSTRIES.map(i => {
    const n = rooms.filter(r => r.cat === i).length;
    return n ? `<button class="chip chip-sm" data-nt onclick="ntPickTarget('${escJsStr(i)}',this)"><span class="cat-dot" style="background:${CATS[i]||'#888'}"></span> ${escapeHtml(i)} <b>${n}</b></button>` : '';
  }).join('');

  const roomOptions = [...rooms]
    .sort((a,b) => a.name.localeCompare(b.name, 'ko'))
    .map(r => `<option value="room:${r.id}">[${r.cat||r.room_type}] ${escapeHtml(r.name)}</option>`)
    .join('');

  return `
  <div class="card">
    <div class="card-header">
      <span class="card-title">새 공지 작성</span>
      <span class="card-sub" id="i-target-info">→ 전체 ${rooms.length}개</span>
    </div>
    <div class="card-body">
      <input type="hidden" id="i-target" value="all">

      <div class="nt-step">
        <div class="nt-step-label"><span class="nt-step-num">1</span>발송 대상</div>
        <div class="nt-chips" id="nt-chips">
          <button class="chip active" data-nt onclick="ntPickTarget('all',this)">전체 <b>${rooms.length}</b></button>
          <button class="chip" data-nt onclick="ntPickTarget('open',this)"><span class="cat-dot" style="background:var(--green)"></span> 일반 입장 <b>${openCount}</b></button>
          <button class="chip" data-nt onclick="ntPickTarget('${batiTarget}',this)">바티인베스트</button>
          ${adminTarget ? `<button class="chip" data-nt onclick="ntPickTarget('${adminTarget}',this)">어드민</button>` : ''}
          <span class="nt-chip-div"></span>
          ${indChips}
          <select class="form-select nt-room-select" id="nt-room-select" aria-label="개별 채팅방 고르기" onchange="ntPickTarget(this.value||'all',null)">
            <option value="">개별 채팅방…</option>
            ${roomOptions}
          </select>
        </div>
      </div>

      <div class="nt-step">
        <div class="nt-step-label"><span class="nt-step-num">2</span>내용 작성
          <span class="nt-toolbar">
            <button class="btn btn-sm" onclick="autoGenIntro()" style="background:rgba(237,187,0,.12);border-color:rgba(237,187,0,.3);color:var(--tg)">${_ICO.doc}소개 글 생성</button>
            <button class="btn btn-sm" onclick="autoGenIntro(true)" title="수정본 무시하고 채팅방 데이터로 새로 생성">${_ICO.refresh}새로 생성</button>
            <button class="btn btn-sm" onclick="clearNoticeContent()">지우기</button>
            <select class="form-select" id="i-parse-mode" aria-label="발송 형식" onchange="ntUpdateSummary()" title="발송 형식">
              <option value="HTML">HTML</option>
              <option value="Markdown">Markdown</option>
            </select>
          </span>
        </div>
        <div class="nt-editor-grid">
          <div>
            <textarea class="form-input nt-textarea" id="i-content" aria-label="공지 내용"
              placeholder="직접 입력하거나 [소개 글 생성] 버튼을 누르세요&#10;&#10;--- 단독 줄을 넣으면 그 지점에서 메시지가 나뉘어 발송됩니다"
              oninput="ntPreview(this.value)"></textarea>
            <div class="nt-count" id="nt-count">0자</div>
          </div>
          <div class="nt-tg">
            <div class="nt-tg-head">
              <span class="nt-tg-avatar">B</span>
              <span>
                <span class="nt-tg-name">바티인베스트</span>
                <span class="nt-tg-sub">발송 미리보기</span>
              </span>
            </div>
            <div class="nt-tg-body" id="i-prev"></div>
          </div>
        </div>
      </div>

      <div class="nt-sendbar">
        <div id="i-prog" class="hidden"></div>
        <span class="nt-summary" id="nt-summary"></span>
        <button class="btn btn-primary" id="i-btn" onclick="sendInline()">
          <svg style="width:13px;height:13px;vertical-align:-2px;margin-right:4px" viewBox="0 0 16 16" fill="none"><path d="M14.5 1.5 7 9M14.5 1.5l-4.5 13-2.5-5.5L2 6.5l12.5-5Z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>발송
        </button>
      </div>
    </div>
  </div>

  <div class="card nt-desc-card${_invFoldSet().has('ntdesc') ? ' open' : ''}" data-fold-card="ntdesc">   <!-- 휴대폰은 접어 둠(838px) -->
    <div class="card-header">
      <span class="card-title">종목방 소개글 <span class="card-sub">— 그룹 설명(Description) · <code>{name}</code> 자리에 종목명 자동 치환 · 텔레그램 255자 제한</span></span>
    </div>
    <div class="card-body">
      <div class="nt-editor-grid">
        <div>
          <textarea class="form-input nt-textarea nt-textarea-sm" id="desc-template" aria-label="종목방 소개글 틀" oninput="descPreview()" placeholder="불러오는 중…"></textarea>
          <div class="nt-count" id="desc-count">—</div>
        </div>
        <div class="nt-tg nt-tg-sm">
          <div class="nt-tg-head">
            <span class="nt-tg-avatar">B</span>
            <span>
              <span class="nt-tg-name">그룹 설명 미리보기</span>
              <span class="nt-tg-sub">예시 종목: 펩트론</span>
            </span>
          </div>
          <div class="nt-tg-body" id="desc-prev"></div>
        </div>
      </div>
      <div class="nt-sendbar">
        <span class="nt-summary">종목 채팅방 <b>${companyCount}</b>개 · 기존 설명 덮어쓰기</span>
        <button class="btn btn-sm" onclick="saveDescTemplate()">저장만</button>
        <button class="btn btn-primary btn-sm" id="desc-sync-btn" onclick="syncDescriptions()">저장 + 일괄 적용</button>
      </div>
    </div>
    ${invFoldBtn('ntdesc', `소개글 틀 고치기 (종목방 ${companyCount}개)`)}
  </div>

  <div class="section-header"><span class="section-title">발송 기록</span><button class="btn btn-sm" onclick="loadNotices()">새로고침</button></div>
  <div class="card" id="notice-list">${loadingHTML()}</div>`;
}

async function loadNotices() {
  // 작성 위젯 초기화 (첫 draw 시 미리보기·요약바 세팅)
  if (document.getElementById('nt-summary') && typeof ntPreview === 'function')
    ntPreview(document.getElementById('i-content')?.value || '');
  if (typeof loadDescTemplate === 'function') loadDescTemplate();

  const el = document.getElementById('notice-list'); if (!el) return;
  const { data, error } = await DB('notice_history').select('*').order('created_at',{ascending:false}).limit(30);
  if (error) { el.innerHTML = errorHTML(error.message); return; }
  // 휴대폰은 한 줄 = 카드(.tg-stack — 시각·대상·결과 / 내용), style.css '텔레그램 표 → 카드'
  el.innerHTML=`<div class="table-wrap"><table class="tg-stack nh-tbl"><thead><tr><th>시각</th><th>대상</th><th>내용</th><th style="text-align:right">결과</th></tr></thead><tbody>
    ${!data.length?'<tr><td colspan="4" class="empty-row">발송 기록이 없습니다. 공지를 작성하고 발송하면 여기에 기록됩니다.</td></tr>':data.map(h=>{
      const sent = h.sent_count || 0, ok = h.ok_count || 0;
      const resColor = ok >= sent && sent > 0 ? 'var(--green)' : ok > 0 ? 'var(--warn)' : 'var(--danger)';
      const dot = CATS[h.target] ? `<span class="cat-dot" style="background:${CATS[h.target]}"></span> ` : '';
      const txt = (h.content||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
      return `<tr>
      <td class="nh-t" style="font-size:calc(12px*var(--m-sub));color:var(--text1);white-space:nowrap">${fmtMdHm(h.created_at)}</td>
      <td class="nh-g"><span class="badge badge-cat">${dot}${escapeHtml(h.target||'—')}</span></td>
      <td class="nh-c" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(12px*var(--m-sub));color:var(--text1)" title="${escAttr(txt.slice(0,300))}">${escapeHtml(txt.slice(0,50))}${txt.length>50?'…':''}</td>
      <td class="nh-r" data-label="성공" style="text-align:right;font-weight:600;color:${resColor}">${ok}/${sent}</td>
    </tr>`;}).join('')}
  </tbody></table></div>${nhMoreBtn(data.length)}`;
}

// 발송 기록 휴대폰 '더 보기'(12-21) — 카드가 내용 전체를 보여 길어서 처음엔 최근 5개(style.css .nh-tbl), 넓은 화면은 단추 없이 전부
const NH_FIRST = 5;
function nhMoreBtn(n) {
  return n > NH_FIRST ? `<button type="button" class="nh-more" onclick="nhMore(this)">더 보기 (${n - NH_FIRST}개 남음)</button>` : '';
}
function nhMore(btn) {
  btn.parentElement.querySelector('.nh-tbl')?.classList.add('nh-all');
  btn.remove();
}

// 대시보드 '기업방 멤버' 밑 — 언제 센 숫자인지(app_config rooms_synced_at, 매일 07:10 자동·동기화 버튼이 적음)
function ovSyncedAt() {
  const iso = A.config?.rooms_synced_at;
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d)) return '매일 07:10 자동으로 셈';
  return `${fmtMdHm(d)}에 셈 · 매일 07:10`;
}

function pLogs() {
  return `${roomsTabs('logs')}
  <div class="section-header"><span class="section-title">멤버 수를 셀 때마다 바뀐 방</span><button class="btn btn-sm" onclick="loadLogs()">새로고침</button></div>
  <div id="log-list">${loadingHTML()}</div>`;
}

// 늘어남/줄어듦 — 앱 전체 규칙(한국식: 오름 빨강 --up, 내림 파랑 --down)
const syncDelta = d => `<span style="font-weight:600;color:${d > 0 ? 'var(--up)' : d < 0 ? 'var(--down)' : 'var(--text3)'}">${d > 0 ? '+' : ''}${d.toLocaleString()}</span>`;

async function loadLogs() {
  const el = document.getElementById('log-list'); if (!el) return;
  const { data, error } = await DB('sync_logs').select('*').order('synced_at',{ascending:false}).limit(300);
  if (error) { el.innerHTML = errorHTML(error.message); return; }
  if (!data.length) { el.innerHTML = '<div class="card"><div class="card-body empty-row">동기화 기록이 없습니다. 멤버 수를 세면 바뀐 방이 여기에 남습니다.</div></div>'; return; }
  // 한 번 셀 때(같은 분·같은 사람) 묶음으로 — 예전엔 같은 시각이 50줄 반복됐다
  const runs = [];
  for (const l of data) {
    const key = fmtMdHm(l.synced_at) + '|' + (l.synced_by || '');
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.rows.push(l); else runs.push({ key, at: l.synced_at, by: l.synced_by, rows: [l] });
  }
  el.innerHTML = runs.map((run, i) => {
    const sum = run.rows.reduce((s, l) => s + ((l.after || 0) - (l.before || 0)), 0);
    const who = run.by ? '직접 셈' : '자동';
    return `<details class="card sync-run"${i === 0 ? ' open' : ''}>
      <summary class="sync-run-head">
        <span class="sync-run-time">${fmtMdHm(run.at)}</span>
        <span>${run.rows.length}개 방 바뀜 · 합계 ${syncDelta(sum)}명</span>
        <span class="t-meta">${who}</span>
      </summary>
      <div class="table-wrap"><table><thead><tr><th>채팅방</th><th class="num">이전</th><th class="num">이후</th><th class="num">변화</th></tr></thead><tbody>
      ${run.rows.map(l => `<tr>
        <td style="font-weight:600">${escapeHtml(l.room_name || '')}</td>
        <td class="num">${(l.before||0).toLocaleString()}</td><td class="num">${(l.after||0).toLocaleString()}</td>
        <td class="num">${syncDelta((l.after||0) - (l.before||0))}</td>
      </tr>`).join('')}
      </tbody></table></div>
    </details>`;
  }).join('');
}

// ── 재무 상태 ──

function toggleCatDetail(id, row) {
  const open = toggleSection(id);
  if (row) { row.classList.toggle('open', !!open); row.setAttribute('aria-expanded', String(!!open)); }
}
