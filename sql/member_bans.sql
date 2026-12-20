-- member_bans.sql — 채팅방 차단·해제·내보내기 기록 (앱 '멤버 관리' 화면, 12-20)
-- ⚠️ Supabase SQL Editor에서 수동 실행 필요 (1회)
--
-- 쓰는 곳: 백엔드 ban_log.py (service_role, RLS 우회)
--   어디서 막았든 한 줄씩 남는다 — 앱 버튼 · 봇 DM /차단 · 그룹 답장 /차단 · 스팸 알림 버튼 · 피싱 자동 차단
-- 읽는 곳: 앱 '멤버 관리' → 차단 기록 (admin만)
--
-- action : ban_all(모든 방 차단) · unban_all(모든 방 차단 해제) · ban_room(한 방 차단) · kick_room(한 방에서 내보냄, 다시 들어올 수 있음)
-- source : app(앱) · bot(관리자가 봇에서) · auto(봇이 스스로)
-- 지금 차단 중인지 = 그 user_id의 가장 최근 ban_all / unban_all 줄이 ban_all인지
--
-- 실행 전에도 차단은 그대로 된다(기록만 빠짐). 실행 후 확인:
--   1) 앱 '멤버 관리' → 차단 기록 카드가 'SQL 실행 필요' 대신 목록(처음엔 빈 목록)으로 바뀜
--   2) 봇이나 앱에서 한 번 차단하면 한 줄 생김

create table if not exists public.member_bans (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  action      text not null check (action in ('ban_all', 'unban_all', 'ban_room', 'kick_room')),
  user_id     bigint not null,
  user_name   text,
  username    text,
  room_name   text,
  rooms_ok    int,
  rooms_total int,
  source      text not null default 'bot' check (source in ('app', 'bot', 'auto')),
  reason      text,
  by_user     uuid references auth.users(id)
);

create index if not exists member_bans_created_idx on public.member_bans (created_at desc);
create index if not exists member_bans_user_idx    on public.member_bans (user_id, created_at desc);

-- 역할 판별 헬퍼 — app_config_rls.sql과 동일 정의 (독립 실행 가능하도록 중복 생성)
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from app_users u
    where u.id = auth.uid() and u.role = 'admin'
  );
$$;

alter table public.member_bans enable row level security;

drop policy if exists member_bans_select on public.member_bans;

-- SELECT: admin만 (차단된 계정 이름·아이디가 들어 있다)
create policy member_bans_select on public.member_bans
  for select to authenticated
  using (public.is_admin());

-- INSERT/UPDATE/DELETE 정책 없음 — 기록은 백엔드(service_role) 전용, 앱에서 고치거나 지울 수 없다
