// auth.js — 로그인, 회원가입, 세션 관리
//
// 로그인 유지(12-19)
//   · 세션은 Supabase SDK가 'bati-auth-v2'(config.js AUTH_STORAGE_KEY)에 두고 스스로 갱신한다.
//     자동 로그인 켬(기본) = localStorage → 브라우저·설치 앱을 닫아도 남음 · 끔 = sessionStorage → 창·앱을 닫으면 로그아웃(12-20, config.js AUTH_STORE)
//   · 열 때 access token(1시간)이 지났으면 SDK가 refresh token으로 새로 받는데, 그 순간 연결이 안 되면 SDK는 약 25초
//     다시 시도한 뒤 getSession()에 '세션 없음 + AuthRetryableFetchError'를 준다(저장된 세션은 그대로 둠).
//     예전 bootAuth는 이걸 로그아웃으로 보고 로그인 화면을 띄웠다 → 이제 연결 문제면 저장된 로그인을 지키고,
//     연결되면(online·SDK 자동 갱신 TOKEN_REFRESHED) 저절로 들어간다.
//   · 로그인 화면은 저장된 로그인이 없거나 서버가 refresh token을 거절했을 때(SIGNED_OUT)만.
//   · 저장된 로그인이 있으면 index.html 머리 스크립트가 html[data-auth="restore"]를 걸어 로그인 화면 대신 시작 화면(#boot-splash,
//     로고의 모래시계)을 보인다. 느리거나 끊겨도 로그인 칸을 띄우지 않고 그 아래에 안내와 '다시 시도'를 붙인다(12-24).
//   · 비밀번호는 저장하지 않는다 — 이메일만 기억(AUTH_LAST_EMAIL_KEY). 비밀번호는 브라우저 비밀번호 관리자에 맡김(autocomplete).
const AUTH = {
  booting: null, netFail: false, told: false, loggingOut: false,   // told = 시작 화면에 안내를 띄운 상태
  hadStored: document.documentElement.dataset.auth === 'restore',   // 열 때 저장된 로그인이 있었나(머리 스크립트 판정)
};
// 화면 파일(이 뒤의 js 60여 개)이 다 실행됐을 때 — 로그인 확인은 이 파일이 실행되자마자 시작해 화면 파일보다 먼저 끝날 수 있다.
// 그때 화면을 그리면 '화면을 열지 못했습니다'가 뜨거나(nav.js 전) 빈 화면으로 남았음(investment.js 전, 12-25)
const authPageReady = document.readyState === 'loading'
  ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
const AUTH_LAST_EMAIL_KEY = 'bati-last-email';
const AUTH_LOST_MSG = '로그인이 풀렸습니다. 다시 로그인해 주세요.';

function authRetryable(e) {
  if (!e) return false;
  if (typeof supabase.isAuthRetryableFetchError === 'function' && supabase.isAuthRetryableFetchError(e)) return true;
  return e.name === 'AuthRetryableFetchError' || e instanceof TypeError;   // TypeError = fetch 자체 실패
}

function authRestoring() { return document.documentElement.dataset.auth === 'restore'; }
function authEndRestore() {
  const h = document.documentElement;
  AUTH.told = false;
  if (h.dataset.auth !== 'restore') return;
  h.dataset.auth = 'leave';   // 옅어지며 사라짐(style.css .18초)
  setTimeout(() => { if (h.dataset.auth === 'leave') delete h.dataset.auth; }, 220);
}

// 시작 화면 아래 안내 — title을 주면 바로 보이고, 안 주면 처음 상태(모래시계만, 5초 뒤 '연결이 느립니다')로
function authSplash(title = '', sub = '') {
  document.documentElement.dataset.auth = 'restore';
  AUTH.told = !!title;
  const el = document.getElementById('bs-late');
  if (!el) return;
  document.getElementById('bs-t').textContent = title || '연결이 느립니다';
  document.getElementById('bs-s').textContent = sub || '연결되면 저절로 열립니다';
  el.classList.toggle('now', !!title);
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';   // 5초를 처음부터 다시 셈
}
const authNetMsg = () => navigator.onLine === false ? '인터넷에 연결되어 있지 않습니다' : '서버에 연결하지 못했습니다';

// '다시 시도' — 연결 때문에 못 연 것이면 다시 확인, 확인·자료 받기가 걸려 있거나 화면 파일을 못 받은 것이면 처음부터(새로고침)
function authRetry() {
  if (navigator.onLine === false) { authSplash(authNetMsg()); return; }
  if (AUTH.booting || A.user || !AUTH.netFail) { location.reload(); return; }
  bootAuth();
}

function authLastEmail() {
  try { return localStorage.getItem(AUTH_LAST_EMAIL_KEY) || ''; } catch (e) { return ''; }
}

// 자동 로그인 켜고 끄기 — 고른 쪽 저장소를 쓰고, 다른 쪽에 남은 옛 세션은 지움(켬→끔으로 바꿨는데 닫아도 남는 일 없게)
function authSetRemember(on) {
  try {
    localStorage.setItem(AUTH_REMEMBER_KEY, on ? '1' : '0');
    (on ? sessionStorage : localStorage).removeItem(AUTH_STORAGE_KEY);
  } catch (e) { /* 저장소 차단 — 기본(켬)으로 동작 */ }
}

// 로그인 칸 위 안내(빨간 오류와 별개). 빈 문자열이면 숨김
function authNote(msg) {
  const el = document.getElementById('login-note');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pw    = document.getElementById('login-pw').value;
  const err   = document.getElementById('login-err');
  err.classList.add('hidden');

  if (!email || !pw) {
    err.textContent = '이메일과 비밀번호를 입력해주세요.';
    err.classList.remove('hidden'); return;
  }

  await withBtn('login-btn', '로그인 중...', async () => {
    authSetRemember(document.getElementById('login-remember')?.checked !== false);   // 세션을 쓰기 전에 저장소부터 정함
    const { error } = await sb.auth.signInWithPassword({ email, password: pw });
    if (error) throw error;
    try { localStorage.setItem(AUTH_LAST_EMAIL_KEY, email); } catch (e) { /* 저장소 차단 — 다음엔 직접 입력 */ }
  }).catch(e => {
    console.error('[login error]', e);
    err.textContent = parseAuthError(e);
    err.classList.remove('hidden');
  });
}

async function doSignup() {
  const name  = document.getElementById('signup-name').value.trim();
  const email = document.getElementById('signup-email').value.trim();
  const pw    = document.getElementById('signup-pw').value;
  const err   = document.getElementById('signup-err');
  err.style.color = 'var(--red)';
  err.classList.add('hidden');

  if (!name || !email || pw.length < 8) {
    err.textContent = '모든 항목을 입력하세요 (비밀번호 8자 이상)';
    err.classList.remove('hidden'); return;
  }

  await withBtn('signup-btn', '가입 중...', async () => {
    const { data, error } = await sb.auth.signUp({
      email, password: pw, options: { data: { name } }
    });
    if (error) throw error;

    if (data?.user?.id) {
      // 계정은 이미 만들어졌으므로 실패해도 가입은 진행 — 기록만 남김(로그인 시 loadProfile이 '프로필 로드 실패'로 알림)
      const { error: pe } = await sb.from('app_users').upsert({ id: data.user.id, name, role: 'viewer' }, { onConflict: 'id' });
      if (pe) console.warn('[signup] app_users 저장 실패:', pe.message);
    }

    err.style.color = 'var(--green)';
    err.textContent = '가입 완료! 바로 로그인해주세요.';
    err.classList.remove('hidden');
    setTimeout(() => {
      showLogin();
      document.getElementById('login-email').value = email;
    }, 1500);
  }).catch(e => {
    console.error('[signup error]', e);
    err.textContent = parseAuthError(e);
    err.classList.remove('hidden');
  });
}

async function doLogout() {
  // scope 'local' = 이 기기만 로그아웃. 기본값('global')은 휴대폰 앱 등 다른 기기의 로그인까지 모두 끊는다.
  AUTH.loggingOut = true;
  const { error } = await sb.auth.signOut({ scope: 'local' });
  if (error) {
    AUTH.loggingOut = false;
    console.warn('[logout] 실패:', error.message);
    toast('로그아웃하지 못했습니다 — 인터넷 연결을 확인해 주세요.', 'error');
    return;
  }
}

function showLogin()  { document.getElementById('login-form').classList.remove('hidden'); document.getElementById('signup-form').classList.add('hidden'); }
function showSignup() { document.getElementById('login-form').classList.add('hidden'); document.getElementById('signup-form').classList.remove('hidden'); }

// ── Auth boot: 저장된 로그인 확인 후 대시보드 또는 로그인 화면 ──
// 여러 번 불려도(시작·online·이벤트) 확인은 한 번에 하나만
function bootAuth() {
  if (A.user) return Promise.resolve();
  if (!AUTH.booting) AUTH.booting = authBoot().finally(() => { AUTH.booting = null; });
  return AUTH.booting;
}

async function authBoot() {
  if (AUTH.told) authSplash();   // 끊겼다가 다시 확인 — 안내를 걷고 모래시계만
  let session = null, err = null;
  try {
    const { data, error } = await sb.auth.getSession();   // 만료됐으면 SDK가 여기서 갱신까지 함
    session = data?.session || null;
    err = error || null;
  } catch (e) { err = e; }
  if (A.user) return;   // 그사이 이벤트(SIGNED_IN 등)로 이미 들어감

  if (session?.user) { AUTH.netFail = false; return authEnter(session.user); }

  if (authRetryable(err)) {
    // 연결 문제 — 저장된 로그인은 그대로. 연결되면 online 이벤트나 SDK 자동 갱신(TOKEN_REFRESHED)이 다시 들여보냄
    AUTH.netFail = true;
    console.warn('[auth] 로그인 확인 실패(연결) — 저장된 로그인은 유지:', err.message);
    authSplash(authNetMsg());
    return;
  }
  AUTH.netFail = false;
  if (err) console.warn('[auth] 저장된 로그인 사용 불가:', err.name, err.message);
  // 저장된 로그인이 있었는데 못 씀 = 서버가 refresh token을 거절(SDK가 SIGNED_OUT을 먼저 내고 여기선 오류 없이 빈 값일 때도 있음)
  const lost = !!err || AUTH.hadStored;
  AUTH.hadStored = false;
  showLoginScreen(lost ? AUTH_LOST_MSG : '');
}

async function authEnter(user) {
  if (A.user || !user) return;
  const stored = authRestoring();   // 저장된 로그인으로 여는 중(로그인 칸에서 들어온 게 아님)
  A.user = user;
  AUTH.hadStored = false;
  try {
    await Promise.all([loadProfile(), loadConfig(), loadRooms(), authPageReady]);   // 자료는 기다리지 않고 바로 받기 시작
    if (A.user !== user) return;   // 그사이 로그아웃됨
    showDashboard();
  } catch (e) {
    console.error('[boot error]', e);
    if (A.user !== user) return;
    A.user = null;
    // 로그인은 살아 있으니 로그인 칸 대신 안내. 연결 문제면 연결되는 대로 다시 엶(아래 online)
    if (e?.authNet) { AUTH.netFail = true; authSplash(authNetMsg()); }
    else if (stored) authSplash('화면을 열지 못했습니다', '다시 시도를 눌러 주세요');
    else showLoginScreen();
  }
}

// ── 로그인/로그아웃 이벤트 감지 ──
// 콜백 안에서 SDK를 바로 부르면 잠금이 엉킬 수 있어(Supabase 안내) 한 박자 뒤로 미룸
sb.auth.onAuthStateChange((event, session) => {
  if (session?.user && !A.user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED')) {
    setTimeout(() => { AUTH.netFail = false; authEnter(session.user); }, 0);
  } else if (event === 'SIGNED_OUT') {
    // 스스로 로그아웃한 게 아니면(서버가 refresh token 거절·다른 탭 로그아웃) 이유를 알려 줌
    const lost = !AUTH.loggingOut && (!!A.user || AUTH.hadStored);
    AUTH.loggingOut = false;
    A.user = null; A.profile = null;
    lastClear();   // 지난번 화면 값(config.js) — 다음 사람에게 남기지 않는다
    if (typeof navHistClear === 'function') navHistClear();   // 지나온 화면·열린 창과 그 뒤로 가기 칸 정리
    showLoginScreen(lost ? AUTH_LOST_MSG : '');
  }
});

// 시작할 때 연결이 안 돼 시작 화면에 머물렀다면, 연결되는 대로 다시 확인
window.addEventListener('online', () => { if (!A.user && AUTH.netFail) bootAuth(); });

async function loadProfile() {
  const { data, error } = await DB('app_users').select('*').eq('id', A.user.id).single();
  if (error) {
    console.error('[loadProfile] 실패:', error.message);
    // 연결이 끊긴 것 — 권한 없는 빈 화면으로 들어가지 않고 authEnter가 안내를 띄움
    if (navigator.onLine === false || /failed to fetch|networkerror|load failed/i.test(error.message || '')) throw Object.assign(new Error(error.message), { authNet: true });
    await authPageReady;   // toast는 뒤에 오는 detail.js
    toast('프로필 로드 실패 — 권한이 제한됩니다.', 'error');
    return;
  }
  A.profile = data;
}

async function loadConfig() {
  const { data } = await DB('app_config').select('key,value');
  if (data) data.forEach(r => A.config[r.key] = r.value);
}

async function loadRooms() {
  const { data, error } = await DB('rooms').select('*').order('cat').order('name');
  if (error) {
    console.error('[loadRooms] 실패:', error.message);
    await authPageReady;
    toast('채팅방 목록 로드 실패 — 새로고침 해주세요.', 'error');
    return;
  }
  A.rooms = data || [];
}

function showDashboard() {
  authEndRestore();
  authNote('');
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('dashboard').classList.remove('hidden');
  // 유저 정보 표시
  const name  = A.profile?.name  || A.user.email.split('@')[0];
  const email = A.user.email;
  const role  = A.profile?.role || 'viewer';
  document.getElementById('user-name').textContent  = name;
  document.getElementById('user-email').textContent = email;
  document.getElementById('user-avatar').textContent = name.slice(0,2).toUpperCase();
  document.querySelectorAll('.nav-rooms-n').forEach(b => { b.textContent = A.rooms.length; });   // 즐겨찾기에 복제된 것까지
  // 역할에 따라 네비 — admin만 쓰는 메뉴(멤버 관리·봇 설정·팀원 관리)는 아예 숨김(12-21: 잠긴 메뉴가 절반이던 것).
  // '내 설정'(사이드바 아래 내 이름 칸)은 누구나. 즐겨찾기(☆)에 복제된 메뉴까지 같이 숨기려고 id 대신 data-page로
  if (!isAdmin()) {
    document.querySelectorAll('.nav-item[data-page="team"], .nav-item[data-page="botconfig"], .nav-item[data-page="members"]')
      .forEach(el => el.classList.add('hidden'));
  }
  document.getElementById('btn-stock-search')?.classList.toggle('hidden', !canAccess('report'));   // 상단바 종목 검색(stock-search.js)
  // viewer는 '오늘의 시황'만 노출 — 나머지 메뉴·섹션 전부 숨김
  if (isViewer()) {
    document.querySelectorAll('.nav-item[data-page], .bnav-item[data-page]').forEach(el => {
      if (!VIEWER_PAGES.includes(el.dataset.page)) el.classList.add('hidden');
    });
    // 보이는 항목이 하나도 없는 섹션 헤더(DISCOVER/RESEARCH/PORTFOLIO/ADMIN) 숨김
    document.querySelectorAll('.nav .nav-sec').forEach(sec => {
      let hasVisible = false;
      for (let n = sec.nextElementSibling; n && !n.classList.contains('nav-sec'); n = n.nextElementSibling) {
        if (n.matches('.nav-item') && !n.classList.contains('hidden')) hasVisible = true;
        if (n.querySelector && n.querySelector('.nav-item:not(.hidden)')) hasVisible = true;
      }
      if (!hasVisible) sec.classList.add('hidden');
    });
    // 상단 버튼 전체 숨김
    ['btn-notice','btn-add','sync-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  } else if (!canEdit()) {
    document.getElementById('btn-notice').classList.add('hidden');
    document.getElementById('btn-add').classList.add('hidden');
    document.getElementById('sync-btn').classList.add('hidden');
  }
  resumePage();
}

// note: 로그인 칸 위 안내(연결 문제·로그인 풀림). 마지막 이메일은 미리 채움(비밀번호는 브라우저 관리자 몫)
function showLoginScreen(note = '') {
  authEndRestore();
  authNote(note);
  const em = document.getElementById('login-email');
  if (em && !em.value) em.value = authLastEmail();
  const rm = document.getElementById('login-remember');
  if (rm) rm.checked = authRemember();   // 지난번에 고른 대로
  document.getElementById('dashboard').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
}

// (botToken 제거 — 봇 토큰은 백엔드 .env에만 존재. 쓰기 작업은 bot_requests 큐로 위임)