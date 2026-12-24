// members.js — 텔레그램 '멤버 관리' (12-20)
//  멤버 찾기 → 방에서 내보내기 · 모든 방에서 차단 · 차단 해제 / 차단 기록
//  실제 텔레그램 호출은 백엔드(bot_requests → member_admin.py, admin만 — 백엔드가 한 번 더 확인).
//  찾은 명단은 이 화면 메모리(MEM)에만 — DB에 남기지 않는다. 차단 기록은 member_bans(sql/member_bans.sql).

const MEM = { busy: false, q: '', res: null, log: null, banned: new Set() };

const MEM_ACTION = {
  ban_all:   { label: '모든 방 차단',  color: 'var(--danger)' },
  unban_all: { label: '차단 해제',     color: 'var(--green)' },
  ban_room:  { label: '한 방 차단',    color: 'var(--danger)' },
  kick_room: { label: '방에서 내보냄', color: 'var(--warn)' },
};
const MEM_SOURCE = { app: '앱', bot: '봇', auto: '자동' };

// 멤버 관리 = 찾기·차단(이 화면) + 프로 멤버(bots.js pPro) 두 탭(12-21 메뉴 나눠 옮기기 — 예전 따로 있던 '프로 채널' 메뉴, 사이드바 '멤버 관리'가 둘 다 대표)
function membersTabs(cur) {
  const t = (page, label) => `<button type="button" class="tab${cur === page ? ' active' : ''}"${cur === page ? ' aria-current="page"' : ''} onclick="go('${page}')">${label}</button>`;
  return `<div class="tabs">${t('members', '찾기·차단')}${t('pro', '프로 멤버')}</div>`;
}

function pMembers() {
  if (!isAdmin()) return `<div class="card"><div class="card-body t-meta">admin만 쓸 수 있는 화면입니다.</div></div>`;
  const how = `<ul class="mem-how">
      <li>이름(앞부분이나 일부)은 관리자 계정이 ${A.rooms.length}개 방 멤버를 모두 뒤집니다. 1~3분 걸립니다.</li>
      <li>@아이디나 숫자 ID는 봇이 방마다 확인합니다. 30초 안팎이고, 차단된 방도 같이 보입니다.</li>
      <li>이름으로 찾으면 텔레그램 검색이 일부 방을 빠뜨릴 수 있습니다. 내보내기 전에 '모든 방 다시 확인'으로 정확한 방 목록을 보세요.</li>
      <li>봇이 요청을 1분마다 가져가서 시작까지 최대 1분 기다릴 수 있습니다.</li>
      <li>내보내기는 그 방에서만 빼고, 링크로 다시 들어올 수 있습니다. 모든 방에서 차단하면 해제하기 전까지 못 들어옵니다.</li>
      <li>운영 계정과 봇은 내보내거나 차단할 수 없습니다. 찾은 명단은 이 화면에만 있고 저장하지 않습니다.</li>
    </ul>`;
  return `
  ${membersTabs('members')}
  <div class="card mem-find">
    <div class="card-header"><span class="card-title">멤버 찾기</span></div>
    <div class="card-body">
      <form class="mem-form" onsubmit="event.preventDefault();memSearch()">
        <input id="mem-q" class="form-input" maxlength="40" autocomplete="off" enterkeyhint="search"
          aria-label="찾을 이름, @아이디 또는 숫자 ID" placeholder="이름 · @아이디 · 숫자 ID" value="${escAttr(MEM.q)}">
        <button id="mem-go" class="btn btn-primary" type="submit"${MEM.busy ? ' disabled' : ''}>찾기</button>
      </form>
      ${noteFold('mem-how', '찾는 방법과 걸리는 시간', how)}
      <div id="mem-status" class="mem-status t-meta" role="status" aria-live="polite"></div>
      <div id="mem-results"></div>
    </div>
  </div>
  <div class="card">
    <div class="card-header"><span class="card-title">차단 기록</span>
      <button class="btn btn-sm" type="button" onclick="memLoadLog()">새로고침</button></div>
    <div id="mem-log">${loadingHTML()}</div>
  </div>`;
}

function loadMembers() {
  if (!isAdmin()) return;
  memRenderResults();
  memLoadLog();
}

function memStatus(html) {
  const el = document.getElementById('mem-status');
  if (el) el.innerHTML = html;
}

// ── 찾기 ────────────────────────────────────────────────
async function memSearch() {
  const q = (document.getElementById('mem-q')?.value || '').trim();
  if (!q) { toast('찾을 이름이나 ID를 넣으세요.', 'error'); return; }
  if (MEM.busy) return;
  MEM.busy = true; MEM.q = q;
  const btn = document.getElementById('mem-go');
  if (btn) btn.disabled = true;
  const byName = !/^-?\d+$/.test(q) && !q.startsWith('@');
  memStatus('<span class="loading"></span>요청 보내는 중');
  try {
    const id = await enqueueBotRequest('member_search', { q });
    const res = await waitBotRequest(id, {
      timeoutMs: 330000,
      onTick: (row, sec) => {
        const what = row?.status === 'processing'
          ? (byName ? '모든 방 멤버를 뒤지는 중(1~3분)' : '방마다 확인하는 중')
          : '봇이 요청을 가져가길 기다리는 중';
        memStatus(`<span class="loading"></span>${what} · ${sec}초`);
      },
    });
    MEM.res = res;
    const n = res.members?.length || 0;
    memStatus(`${n ? `${n}명 찾음` : '찾은 사람 없음'} · ${res.took ?? 0}초 걸림`);
    memRenderResults();
  } catch (e) {
    memStatus('');
    const el = document.getElementById('mem-results');
    if (el) el.innerHTML = errorHTML('찾지 못했습니다 — ' + e.message);
  } finally {
    MEM.busy = false;
    const b = document.getElementById('mem-go');
    if (b) b.disabled = false;
  }
}

function memSearchId(uid) {
  const el = document.getElementById('mem-q');
  if (el) el.value = String(Number(uid));
  memSearch();
}

function memRenderResults() {
  const el = document.getElementById('mem-results');
  if (!el) return;
  const r = MEM.res;
  if (!r) { el.innerHTML = ''; return; }
  const list = r.members || [];
  if (!list.length) {
    el.innerHTML = `<p class="mem-empty t-meta">'${escapeHtml(r.q)}'(으)로 찾은 사람이 없습니다. 이름 앞부분만 넣어 보거나, 알고 있다면 숫자 ID로 찾아 보세요.</p>`;
    return;
  }
  el.innerHTML = list.map((m, i) => memRow(m, i, r.mode)).join('');
}

function memRow(m, i, mode) {
  const uid = Number(m.id);
  const banned = MEM.banned.has(uid);
  const rooms = m.room_list || [];
  const head = `<div class="mem-head">
      <span class="mem-name">${escapeHtml(m.name || String(uid))}</span>
      ${m.username ? `<span class="t-meta">${escapeHtml(m.username)}</span>` : ''}
      <span class="t-meta">ID ${uid}</span>
      ${m.last_seen ? `<span class="t-meta">마지막 접속 ${escapeHtml(m.last_seen)}</span>` : ''}
      ${m.protected ? '<span class="mem-tag">운영 계정</span>' : ''}
      ${banned ? '<span class="mem-tag mem-tag-ban">차단 중</span>' : ''}
    </div>`;
  const chips = rooms.map(x => {
    const kick = (m.protected || x.admin) ? ''
      : `<button type="button" class="mem-kick" onclick="memKick(${i},${Number(x.room_id)},this)" aria-label="${escAttr(x.name)} 방에서 내보내기">내보내기</button>`;
    return `<span class="mem-room">${escapeHtml(x.name)}${x.admin ? '<span class="t-meta">방 관리자</span>' : ''}${kick}</span>`;
  }).join('');
  const unknown = mode === 'id' && m.known === false;
  const roomsHtml = rooms.length
    ? `<div class="mem-rooms" aria-label="들어가 있는 방 ${rooms.length}곳">${chips}</div>`
    : `<div class="t-meta">${unknown ? '우리 방 어디에도 들어온 적이 없는 ID입니다' : '들어가 있는 방 없음'}</div>`;
  const nb = (m.banned_rooms || []).length;
  const bannedHtml = nb ? `<div class="t-meta">차단된 방 ${nb}곳${m.rooms_total ? ` / 모두 ${m.rooms_total}곳` : ''}</div>` : '';
  const reid = mode === 'name'
    ? `<button type="button" class="btn btn-sm" onclick="memSearchId(${uid})" title="이름 찾기는 일부 방이 빠질 수 있습니다. ID로 찾으면 봇이 모든 방을 하나씩 확인합니다.">모든 방 다시 확인</button>` : '';
  const ban = (m.protected || unknown) ? '' : `
      <button type="button" class="btn btn-sm btn-danger" onclick="memBanAll(${i},this)">모든 방에서 차단</button>
      ${(banned || nb) ? `<button type="button" class="btn btn-sm" onclick="memUnban(${uid},this)">차단 해제</button>` : ''}`;
  const acts = (reid || ban) ? `<div class="mem-acts">${ban}${reid}</div>` : '';
  return `<div class="mem-row">${head}${roomsHtml}${bannedHtml}${acts}</div>`;
}

// ── 처리(내보내기·차단·해제) — 큐에 넣고 끝날 때까지 버튼에 진행 표시 ──
async function memRun(reqType, payload, btn, doing) {
  const label = btn?.textContent;
  if (btn) btn.disabled = true;
  try {
    const id = await enqueueBotRequest(reqType, payload);
    return await waitBotRequest(id, {
      onTick: (row, sec) => { if (btn) btn.textContent = `${row?.status === 'processing' ? doing : '기다리는 중'} ${sec}초`; },
    });
  } finally {
    if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = label; }
  }
}

function memNameOf(uid) {
  const m = (MEM.res?.members || []).find(x => Number(x.id) === uid);
  if (m) return m.name || String(uid);
  const r = (MEM.log || []).find(x => Number(x.user_id) === uid && x.user_name);
  return r ? r.user_name : String(uid);
}

async function memKick(i, roomId, btn) {
  const m = MEM.res?.members?.[i];
  if (!m) return;
  const room = (m.room_list || []).find(x => Number(x.room_id) === roomId);
  if (!room) return;
  if (!(await askConfirm({ title: `${m.name}님을 '${room.name}' 방에서 내보낼까요?`, text: '링크로 다시 들어올 수는 있습니다.', ok: '내보내기', danger: true }))) return;
  try {
    const res = await memRun('member_kick', { user_id: m.id, room_id: roomId, name: m.name }, btn, '내보내는 중');
    m.room_list = m.room_list.filter(x => Number(x.room_id) !== roomId);
    toast(res.ok ? `${room.name} 방에서 내보냈습니다.` : `이미 ${room.name} 방에 없습니다.`, res.ok ? 'success' : 'info');
    memRenderResults();
    memLoadLog();
  } catch (e) {
    toast('내보내지 못했습니다 — ' + e.message, 'error');
  }
}

async function memBanAll(i, btn) {
  const m = MEM.res?.members?.[i];
  if (!m) return;
  const reason = await askInput({ title: `${m.name}님을 모든 방에서 차단할까요?`, rows: [['텔레그램 ID', m.id], ['차단할 방', `${A.rooms.length}곳`]],
    text: '차단을 풀기 전까지 다시 들어올 수 없습니다.', label: '이유 (차단 기록에 남음, 비워도 됨)', value: '스팸', ok: '차단', danger: true });
  if (reason === null) return;
  try {
    const res = await memRun('member_ban_all',
      { user_id: m.id, name: m.name, username: m.username || '', reason }, btn, '차단하는 중');
    m.room_list = [];
    MEM.banned.add(Number(m.id));
    toast(`${res.rooms_ok}/${res.rooms_total}개 방에서 차단했습니다.`, 'success');
    memRenderResults();
    memLoadLog();
  } catch (e) {
    toast('차단하지 못했습니다 — ' + e.message, 'error');
  }
}

async function memUnban(uid, btn) {
  uid = Number(uid);
  const nm = memNameOf(uid);
  if (!(await askConfirm({ title: `${nm}님의 차단을 풀까요?`, rows: [['텔레그램 ID', uid]], text: '모든 방에서 풀립니다. 풀면 링크로 다시 들어올 수 있습니다.', ok: '차단 해제' }))) return;
  try {
    const res = await memRun('member_unban_all', { user_id: uid, name: nm }, btn, '푸는 중');
    MEM.banned.delete(uid);
    const m = (MEM.res?.members || []).find(x => Number(x.id) === uid);
    if (m) m.banned_rooms = [];
    toast(`${res.rooms_ok}개 방에서 차단을 풀었습니다.`, 'success');
    await memLoadLog();
    memRenderResults();
  } catch (e) {
    toast('차단을 풀지 못했습니다 — ' + e.message, 'error');
  }
}

// ── 차단 기록 ────────────────────────────────────────────
const memTime = fmtMdHm;   // 텔레그램 화면 시각 표기 하나로(config.js)

async function memLoadLog() {
  const el = document.getElementById('mem-log');
  if (!el) return;
  const { data, error } = await sb.from('member_bans').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) {
    const missing = /member_bans|does not exist|schema cache/i.test(error.message || '') || error.code === '42P01';
    el.innerHTML = missing
      ? `<div class="card-body t-meta">차단 기록 표가 아직 없습니다. Supabase SQL 편집기에서 sql/member_bans.sql을 한 번 실행하면 그때부터 쌓입니다. 내보내기·차단·해제는 지금도 됩니다.</div>`
      : errorHTML(error.message);
    return;
  }
  MEM.log = data || [];
  // 지금 차단 중 = 계정마다 가장 최근의 '모든 방 차단/해제' 줄이 차단인지 (최근 100줄 안에서)
  const last = new Map();
  for (const r of MEM.log) {
    if ((r.action === 'ban_all' || r.action === 'unban_all') && !last.has(r.user_id)) last.set(r.user_id, r);
  }
  MEM.banned = new Set([...last.values()].filter(r => r.action === 'ban_all').map(r => Number(r.user_id)));
  memRenderResults();
  if (!MEM.log.length) {
    el.innerHTML = `<div class="card-body t-meta">아직 기록이 없습니다. 앱이나 봇에서 차단·내보내기를 하면 여기에 남습니다.</div>`;
    return;
  }
  // 휴대폰은 한 줄 = 카드(.tg-stack — 계정·해제 / 한 일 / 시각·어디서·이유)
  el.innerHTML = `<div class="table-wrap"><table class="mem-log-table tg-stack"><thead><tr>
      <th>시각</th><th>계정</th><th>한 일</th><th>어디서</th><th>이유</th><th aria-label="차단 해제"></th>
    </tr></thead><tbody>${MEM.log.map(r => {
      const a = MEM_ACTION[r.action] || { label: r.action, color: 'var(--text2)' };
      const where = r.room_name ? escapeHtml(r.room_name)
        : (r.rooms_total ? `${r.rooms_ok ?? 0}/${r.rooms_total}개 방` : '');
      const live = r.action === 'ban_all' && last.get(r.user_id) === r;
      return `<tr>
        <td class="t-meta ml-t">${memTime(r.created_at)}</td>
        <td class="ml-a"><span class="mem-name">${escapeHtml(r.user_name || String(r.user_id))}</span>
          <span class="t-meta">${r.username ? '@' + escapeHtml(r.username) + ' · ' : ''}${Number(r.user_id)}</span></td>
        <td class="ml-x"><span style="color:${a.color};font-weight:600">${a.label}</span> <span class="t-meta">${where}</span></td>
        <td class="ml-s">${MEM_SOURCE[r.source] || escapeHtml(r.source || '')}</td>
        <td class="mem-reason ml-w">${escapeHtml(r.reason || '')}</td>
        <td class="ml-b">${live ? `<button type="button" class="btn btn-sm" onclick="memUnban(${Number(r.user_id)},this)">해제</button>` : ''}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}
