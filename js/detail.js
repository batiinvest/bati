// detail.js — 채팅방 상세 모달, 사이드바, 유틸리티
function openDetail(id) {
  const r = A.rooms.find(x => x.id === id); if (!r) return;
  A.room = r;
  document.getElementById('d-title').textContent = r.name;
  document.getElementById('d-tg').onclick = () => { const u = safeUrl(r.link); if (u) window.open(u, '_blank'); };
  dtab('info', document.querySelector('#m-detail .tab'));
  openModal('m-detail');
}

function dtab(tab, el) {
  const tabs = [...document.querySelectorAll('#m-detail .tab')];
  tabs.forEach(t => t.classList.remove('active'));
  (el || tabs.find(t => t.getAttribute('onclick')?.includes(`'${tab}'`)))?.classList.add('active');   // 코드에서 바꿀 때도 탭 표시가 남게
  const r = A.room; if (!r) return;
  const body = document.getElementById('d-body');
  if (tab === 'info') {
    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:2px;margin-bottom:1rem">
        ${[['이름',escapeHtml(r.name)],['종목코드',escapeHtml(r.code||'-')],['산업',escapeHtml(r.cat)],['세부 분야',escapeHtml(r.sub_cat||'-')],['멤버',`${(r.members||0).toLocaleString()} / ${r.max_members||1000}`],['상태',`<span class="badge ${(ROOM_BADGE[r.status]||ROOM_BADGE.open).cls}">${r.status==='paid'?_ICO.lock:''}${(ROOM_BADGE[r.status]||ROOM_BADGE.open).label}</span>`],['Chat ID',`<code style="font-size:calc(12px*var(--m-sub));background:var(--bg3);padding:2px 6px;border-radius:var(--radius-tag)">${escapeHtml(r.chat_id)}</code>`],['링크',safeUrl(r.link)?`<a href="${escAttr(safeUrl(r.link))}" target="_blank" rel="noopener">${escapeHtml(r.link.slice(0,45))}</a>`:'-'],['키워드',r.keywords?`<span style="font-size:calc(12px*var(--m-sub));color:var(--text1)">${escapeHtml(r.keywords)}</span>`:'-']].map(([k,v])=>`<div class="d-row"><span class="d-k">${k}</span><span class="d-v">${v}</span></div>`).join('')}
      </div>
      ${canEdit()?`<div class="d-acts">
        <button class="btn btn-sm" onclick="syncOne(${r.id})">멤버 수 세기</button>
        <button class="btn btn-sm" onclick="toggleStatus(${r.id})">${ROOM_NEXT_LABEL[r.status] || ROOM_NEXT_LABEL.open}</button>
        ${canDel()?`<button class="btn btn-sm btn-danger d-del" onclick="deleteRoom(${r.id})">삭제</button>`:''}
      </div>`:''}`;
  } else if (tab === 'edit') {
    if (!canEdit()) { body.innerHTML='<div style="padding:1rem;color:var(--text2);font-size:calc(13px*var(--m-body));text-align:center">수정 권한이 없습니다.</div>'; return; }
    const cats = INDUSTRIES;  // config.js 단일 정의 참조
    body.innerHTML=`
      <div class="form-row"><div class="form-group"><label class="form-label">이름</label><input class="form-input" id="e-name" value="${escAttr(r.name)}"></div><div class="form-group"><label class="form-label">종목코드</label><input class="form-input" id="e-code" value="${escAttr(r.code||'')}"></div></div>
      <div class="form-row"><div class="form-group"><label class="form-label">산업</label><select class="form-select" id="e-cat">${cats.map(c=>`<option ${c===r.cat?'selected':''}>${c}</option>`).join('')}</select></div><div class="form-group"><label class="form-label">세부 분야</label><input class="form-input" id="e-sub" value="${escAttr(r.sub_cat||'')}"></div></div>
      <div class="form-row"><div class="form-group"><label class="form-label">Chat ID</label><input class="form-input" id="e-chatid" value="${escAttr(r.chat_id)}"></div><div class="form-group"><label class="form-label">최대 정원</label><input class="form-input" type="number" id="e-max" value="${r.max_members||1000}"></div></div>
      <div class="form-group"><label class="form-label">초대 링크</label><input class="form-input" id="e-link" value="${escAttr(r.link||'')}"></div>
      <div class="form-group"><label class="form-label">키워드</label><input class="form-input" id="e-kw" value="${escAttr(r.keywords||'')}"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:.5rem"><button class="btn btn-primary" onclick="saveEdit(${r.id})">DB에 저장</button></div>`;
  } else if (tab === 'msg') {
    if (!canEdit()) { body.innerHTML='<div style="padding:1rem;color:var(--text2);font-size:calc(13px*var(--m-body));text-align:center">발송 권한이 없습니다.</div>'; return; }
    body.innerHTML=`
      <div class="form-group"><label class="form-label">${escapeHtml(r.name)}에만 발송</label><textarea class="form-input" id="s-content" rows="4" oninput="prev(this.value,'s-prev')"></textarea></div>
      <div class="form-group"><label class="form-label">미리보기</label><div id="s-prev" style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px 12px;font-size:calc(13px*var(--m-body));min-height:32px;color:var(--text1)"></div></div>
      <div style="display:flex;justify-content:flex-end"><button class="btn btn-primary" onclick="sendSingleNotice(${r.id})">발송 + DB 저장</button></div>`;
  } else if (tab === 'log') {
    body.innerHTML = `<div id="r-log"><span class="loading"></span></div>`;
    DB('sync_logs').select('*').eq('room_id', r.id).order('synced_at',{ascending:false}).limit(20)
      .then(({data}) => {
        document.getElementById('r-log').innerHTML = !data?.length ? '<div style="color:var(--text2);font-size:calc(13px*var(--m-body));padding:.5rem">이력 없음</div>' :
          data.map(l=>{const d=l.after-l.before;return`<div class="activity-item"><span class="activity-time">${fmtMdHm(l.synced_at)}</span><span>${(l.before||0).toLocaleString()} → <strong>${(l.after||0).toLocaleString()}</strong></span><span style="margin-left:auto">${syncDelta(d)}</span></div>`;}).join('');
      });
  }
}

// ══════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════
const prev = (v, id) => { const el = document.getElementById(id); if (el) el.innerHTML = v || '<span style="color:var(--text2)">미리보기</span>'; };
// 공용 창(index.html .modal-overlay) — 열 때 뒤로 가기 한 칸을 잡아 두어 휴대폰 뒤로 가기가 앱 대신 창을 닫음(12-23, nav.js navBackPush).
// 창을 닫을 땐 꼭 closeModal로(클래스만 빼면 잡아 둔 칸이 남아 다음 뒤로 가기가 헛돎). 뒤로 가기로 닫힐 땐(fromBack) 칸이 이미 지워짐
const _openModals = [];
function openModal(id) {
  const el = document.getElementById(id);
  if (el.classList.contains('open')) return;
  el.classList.add('open');
  _openModals.push(id);
  navBackPush();
}
function closeModal(id, fromBack) {
  document.getElementById(id).classList.remove('open');
  const i = _openModals.indexOf(id);
  if (i < 0) return;
  _openModals.splice(i, 1);
  if (fromBack !== true) navBackDrop();
}
// 뒤로 가기(nav.js popstate) — 맨 위 창 하나를 닫음. 닫은 게 있으면 true
function closeTopWindow() {
  if (document.querySelector('.act-sheet')) { closeActSheet(true); return true; }
  if (_openModals.length) { closeModal(_openModals[_openModals.length - 1], true); return true; }
  return false;
}
document.querySelectorAll('.modal-overlay').forEach(o => o.addEventListener('click', e => { if (e.target === o) closeModal(o.id); }));
// ESC — 열려 있는 공용 모달 닫기 (종목 상세 모달은 financials.js에서 자체 처리)
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.modal-overlay.open');
  if (_openModals.includes(open?.id)) closeModal(open.id);
  else if (open) open.classList.remove('open');
});
function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebar-overlay');
  const isOpen = sb.classList.contains('open');
  sb.classList.toggle('open', !isOpen);
  ov.classList.toggle('active', !isOpen);
  if (!isOpen && typeof navRevealActive === 'function') navRevealActive();   // 휴대폰 전체 메뉴도 지금 화면 메뉴 자리에서 열림
}
// 아래에서 올라오는 동작 창(넓은 화면은 가운데 작은 창) — 휴대폰 카드의 '관리' 같은 곳에서 버튼 여러 개를 한 곳에 모을 때.
// acts = [{ label, run }] · 바깥·Esc·취소로 닫히고, 닫히면 연 버튼으로 초점이 돌아감
// acts: { label, run } — { head }는 묶음 이름 줄, on: true는 지금 것(체크·aria-current). cls는 창에 붙일 클래스(12-21 텔레그램 메뉴 창에 쓰다 그 창은 지움 — 지금은 안 씀)
function openActSheet(title, acts, opener, cls = '') {
  closeActSheet();
  const bg = document.createElement('div');
  bg.className = 'act-sheet-bg';
  bg.onclick = closeActSheet;
  const sh = document.createElement('div');
  sh.className = 'act-sheet' + (cls ? ' ' + cls : '');
  sh.setAttribute('role', 'dialog');
  sh.setAttribute('aria-modal', 'true');
  sh.setAttribute('aria-label', title);
  const t = document.createElement('div');
  t.className = 'act-sheet-t';
  t.textContent = title;
  sh.appendChild(t);
  acts.forEach(a => {
    if (a.head) {
      const h = document.createElement('div');
      h.className = 'act-sheet-h';
      h.textContent = a.head;
      sh.appendChild(h);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (a.on ? ' on' : '');
    if (a.on) { b.setAttribute('aria-current', 'page'); b.innerHTML = _ICO.check + escapeHtml(a.label); }
    else b.textContent = a.label;
    b.onclick = () => { closeActSheet(); a.run(); };
    sh.appendChild(b);
  });
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'btn';
  cancel.style.color = 'var(--text2)';
  cancel.textContent = '취소';
  cancel.onclick = closeActSheet;
  sh.appendChild(cancel);
  sh.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); closeActSheet(); } };
  closeActSheet._opener = opener || null;
  document.body.append(bg, sh);
  navBackPush();   // 뒤로 가기 = 창 닫기
  (sh.querySelector('.btn.on') || sh.querySelector('.btn'))?.focus();
}
// 아래에서 올라오는 입력 창(12-21) — openActSheet와 같은 틀(.act-sheet, 넓은 화면은 가운데 창), 내용은 bodyHTML.
// 닫기는 closeActSheet(바탕 누르기·Esc 포함). 만든 창 요소를 돌려줌 — 부른 쪽이 입력·단추에 일을 붙임
function openFormSheet(title, bodyHTML, opener) {
  closeActSheet();
  const bg = document.createElement('div');
  bg.className = 'act-sheet-bg';
  bg.onclick = closeActSheet;
  const sh = document.createElement('div');
  sh.className = 'act-sheet form-sheet';
  sh.setAttribute('role', 'dialog');
  sh.setAttribute('aria-modal', 'true');
  sh.setAttribute('aria-label', title);
  sh.innerHTML = `<div class="act-sheet-t"></div>${bodyHTML}`;
  sh.querySelector('.act-sheet-t').textContent = title;
  sh.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); closeActSheet(); } };
  closeActSheet._opener = opener || null;
  document.body.append(bg, sh);
  navBackPush();   // 뒤로 가기 = 창 닫기
  return sh;
}
// onclick에 그대로 붙여 쓰므로 첫 값은 눌림 정보일 수 있음 — fromBack은 true일 때만
function closeActSheet(fromBack) {
  const had = !!document.querySelector('.act-sheet');
  document.querySelectorAll('.act-sheet, .act-sheet-bg').forEach(el => el.remove());
  if (had && fromBack !== true) navBackDrop();
  const o = closeActSheet._opener;
  closeActSheet._opener = null;
  if (o && document.contains(o)) o.focus({ preventScroll: true });
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');
}

function toast(msg, type='info') {
  const c = document.getElementById('toasts'), t = document.createElement('div');
  t.className = `toast toast-${type}`; t.textContent = msg; c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
