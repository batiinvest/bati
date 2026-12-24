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
// 공용 창 — 여닫기는 꼭 아래 함수로(클래스·요소를 직접 빼면 뒤로 가기가 한 번 헛돎, nav.js '열린 창 목록').
// index.html에 있는 창은 openModal(id), 그때그때 만드는 창은 openModalEl(요소). 닫기는 둘 다 closeModal(id)
function openModal(id) {
  document.getElementById(id).classList.add('open');
  winOpened(id, () => closeModal(id));
}
function openModalEl(ov) {
  ov.dataset.temp = '1';   // 닫으면 지움
  ov.addEventListener('click', e => { if (e.target === ov) closeModal(ov.id); });
  document.body.appendChild(ov);
  winOpened(ov.id, () => closeModal(ov.id));
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el?.dataset.temp) el.remove(); else el?.classList.remove('open');
  winClosed(id);
}
document.querySelectorAll('.modal-overlay').forEach(o => o.addEventListener('click', e => { if (e.target === o) closeModal(o.id); }));
// ESC — 맨 위 창 닫기 (잠깐 보기 창은 stock-detail.js에서 자체 처리)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && _wins.length) _wins[_wins.length - 1].close();
});
function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebar-overlay');
  if (sb.classList.contains('open')) { closeSidebar(); return; }
  sb.classList.add('open');
  ov.classList.add('active');
  winOpened('sidebar', closeSidebar);
  if (typeof navRevealActive === 'function') navRevealActive();   // 휴대폰 전체 메뉴도 지금 화면 메뉴 자리에서 열림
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
  winOpened('act-sheet', closeActSheet);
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
  winOpened('act-sheet', closeActSheet);
  return sh;
}
function closeActSheet() {
  document.querySelectorAll('.act-sheet, .act-sheet-bg').forEach(el => el.remove());
  winClosed('act-sheet');
  const o = closeActSheet._opener;
  closeActSheet._opener = null;
  if (o && document.contains(o)) o.focus({ preventScroll: true });
}

// ── 물어보는 창(12-24) — 브라우저 기본 창(confirm·prompt·alert)은 쓰지 않음. 셋 다 약속(Promise)이라 await로 ──
//   if (!(await askConfirm({ title: '…할까요?', text: '그러면 어떻게 되는지', ok: '삭제', danger: true }))) return;
//   const v = await askInput({ title, label, value, ok, check });     // 넣은 글자(앞뒤 빈칸 뺌) · 취소 null
//   const v = await askPick({ title, text, picks: [{ label, value }] });   // 고른 value · 취소 null
// 취소 = 취소 단추·바탕·Esc·뒤로 가기·다른 화면으로 감. 공용 창·종목 창 위에 겹쳐 뜨고, 아래 창은 그대로 있음.
// 글: title은 무엇을 하는지 묻는 말, 단추는 '확인' 대신 하는 일 그대로. rows: [[이름, 값]] 표(보낼 곳·내용 등).
// danger: 지우기·내보내기(빨간 단추) · final: 보내기처럼 되돌릴 수 없는 일 — 둘 다 처음 초점이 '취소'라 엔터로 실행되지 않음
// askInput: num 숫자 자판 · check(글자) 틀린 까닭(없으면 빈 값) · hint(글자) 칸 밑 도움말 · alt { label, value } 칸을 안 쓰는 다른 길
function askConfirm(o) { return _ask({ ...o, btns: [{ label: o.ok || '확인', value: true, main: true }], none: false }); }
function askInput(o) {
  const btns = [{ label: o.ok || '확인', main: true, submit: true }];
  if (o.alt) btns.push(o.alt);
  return _ask({ ...o, input: true, btns, none: null });
}
function askPick(o) { return _ask({ ...o, btns: o.picks, stack: true, none: null }); }

let _askCancel = null;
function _ask(o) {
  _askCancel?.();   // 앞 창이 남아 있으면 취소로 끝냄
  return new Promise(resolve => {
    const opener = document.activeElement, born = performance.now();
    const bg = document.createElement('div');
    bg.className = 'ask-bg';
    const row = !o.stack && o.btns.length === 1;   // 단추 둘이면 나란히(취소 왼쪽), 셋부터는 세로(취소 맨 아래)
    const btn = (b, i) => `<button type="button" class="btn${b.danger || (b.main && o.danger) ? ' btn-danger' : b.main ? ' btn-primary' : ''}" data-i="${i}">${escapeHtml(b.label)}</button>`;
    const cancel = '<button type="button" class="btn ask-no">취소</button>';
    bg.innerHTML = `<div class="ask" role="${o.input ? 'dialog' : 'alertdialog'}" aria-modal="true" aria-labelledby="ask-t" aria-describedby="ask-d">
      <div class="ask-t" id="ask-t">${escapeHtml(o.title)}</div>
      <div class="ask-d" id="ask-d">${o.rows ? `<dl class="ask-rows">${o.rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd>`).join('')}</dl>` : ''}${o.text ? `<p>${escapeHtml(o.text)}</p>` : ''}</div>
      ${o.input ? `<label class="ask-f">${o.label ? `<span>${escapeHtml(o.label)}</span>` : ''}
        <input class="form-input" type="text" autocomplete="off" ${o.num ? 'inputmode="decimal"' : ''} value="${escAttr(String(o.value ?? ''))}" aria-describedby="ask-m"></label>
        <div class="ask-m" id="ask-m" aria-live="polite"></div>` : ''}
      <div class="ask-acts${row ? ' row' : ''}">${row ? cancel + btn(o.btns[0], 0) : o.btns.map(btn).join('') + cancel}</div></div>`;
    const inp = bg.querySelector('input'), msg = bg.querySelector('.ask-m');
    const vv = inp && window.visualViewport;   // 휴대폰 자판이 올라오면 그만큼 위로
    const lift = () => bg.style.setProperty('--kb', (vv.scale > 1.05 ? 0 : Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))) + 'px');

    let done = false;
    const close = v => {
      if (done) return;
      done = true;
      _askCancel = null;
      window.removeEventListener('keydown', onKey, true);
      vv?.removeEventListener('resize', lift);
      vv?.removeEventListener('scroll', lift);
      bg.remove();
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
      resolve(v);        // 먼저 — 이어서 여는 창이 이 창의 뒤로 가기 칸을 이어 쓰게(nav.js navBackDrop)
      winClosed('ask');
    };
    const no = () => close(o.none);
    const say = (t, bad) => { if (msg) { msg.textContent = t || ''; msg.classList.toggle('bad', !!(t && bad)); } };
    const hint = () => say(o.hint?.(inp.value.trim()));
    const pick = b => {
      if (!b.submit) return close(b.value);
      const v = inp.value.trim(), bad = o.check?.(v);
      if (bad) { say(bad, true); inp.focus(); return; }
      close(v);
    };
    // 이 창이 떠 있는 동안 글쇠는 여기서만 — 아래 창이 Esc로 같이 닫히거나 숫자 글쇠로 화면이 바뀌지 않게
    const onKey = e => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); no(); }
      else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); pick(o.btns[0]); }
      else if (e.key === 'Tab') {
        const f = [...bg.querySelectorAll('input,button')], i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    };
    bg.addEventListener('click', e => {
      if (e.detail && performance.now() - born < 300) return;   // 두 번 눌러 연 창의 단추가 바로 눌리지 않게
      if (e.target === bg || e.target.closest('.ask-no')) return no();
      const b = e.target.closest('button[data-i]');
      if (b) pick(o.btns[+b.dataset.i]);
    });
    inp?.addEventListener('input', hint);

    document.body.appendChild(bg);
    window.addEventListener('keydown', onKey, true);
    winOpened('ask', no);
    _askCancel = no;
    if (inp) {
      hint();
      vv?.addEventListener('resize', lift);
      vv?.addEventListener('scroll', lift);
      inp.focus({ preventScroll: true });
      inp.select();
    } else bg.querySelector(o.danger || o.final || o.stack ? '.ask-no' : '.btn-primary').focus({ preventScroll: true });
  });
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');
  winClosed('sidebar');
}

// 아래쪽 알림 — 앞 표시는 여기서 붙이니(됐음 체크·안 됨 느낌표) 글에 ✓·이모지를 넣지 말 것. 누르면 바로 닫힘.
// 안 된 일은 읽을 시간이 더 필요해 7초, 나머지 3.5초. 셋까지만 쌓음
function toast(msg, type='info') {
  const c = document.getElementById('toasts'), t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = { success: _ICO.check, error: _ICO.alert }[type] || '';
  const s = document.createElement('span');
  s.textContent = msg;
  t.appendChild(s);
  if (type === 'error') t.setAttribute('role', 'alert');
  t.onclick = () => t.remove();
  while (c.children.length > 2) c.firstElementChild.remove();
  c.appendChild(t);
  setTimeout(() => t.remove(), type === 'error' ? 7000 : 3500);
}
