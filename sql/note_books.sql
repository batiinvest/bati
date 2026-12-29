-- =====================================================================
--  투자노트 — 미국 주식 표 · IRP 표 (원본 「포트폴리오 관리샘플」의 '미장' · 'IRP' 시트) — 2026-12-29
--  Supabase SQL Editor에서 한 번 실행하세요. 다시 실행해도 괜찮습니다. 국내 표(watchlist · portfolio_*)는 건드리지 않습니다.
--
--  읽기 · 쓰기 모두 관리자(app_users.role = admin · editor)만. IRP 현재가는 백엔드 collect_note_books.py가 넣습니다.
-- =====================================================================

-- 역할 판별 (app_config_rls.sql과 같은 정의 — 이미 있으면 그대로 덮어씀)
create or replace function public.is_editor()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from app_users u where u.id = auth.uid() and u.role in ('admin', 'editor'));
$$;

-- 종목 — 사람이 넣는 칸: 묶음 · 선호비중(IRP는 변경 전) · 목표비중(IRP는 변경 후) · 현보유 · 매입가 · 투자사유
create table if not exists public.note_items (
  id            bigserial primary key,
  book          text not null check (book in ('us', 'irp')),
  code          text not null,
  name          text,
  bucket        text,
  pref_weight   numeric,                    -- %
  target_weight numeric,                    -- %
  quantity      numeric,                    -- 미국은 소수점 수량도
  avg_price     numeric,                    -- 미국 = 달러, IRP = 원
  reason        text,
  closed        boolean not null default false,
  opened_at     date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (book, code)
);

-- 원금 — 표마다 한 줄 (원본 미장 K1 · L3, IRP U3)
create table if not exists public.note_flows (
  id         bigserial primary key,
  book       text not null check (book in ('us', 'irp')),
  flow_date  date not null default current_date,
  amount     numeric not null,              -- 적은 원금 (미국 표도 원)
  units      numeric not null,              -- 원본좌수 (미국 = 원금 ÷ 1400)
  price      numeric,                       -- 1000
  fx         numeric,                       -- 미국 = 1400
  memo       text,
  created_at timestamptz not null default now()
);

create table if not exists public.note_cash (
  book       text primary key check (book in ('us', 'irp')),
  cash       numeric not null default 0,
  updated_at timestamptz not null default now()
);

-- 적은 순자산(nav)과 현재가(detail) — 미국은 사람이, IRP 현재가는 백엔드가. note_cash는 쓰지 않음(현금 = 순자산 − 주식평가액)
create table if not exists public.note_nav (
  book        text not null check (book in ('us', 'irp')),
  base_date   date not null,
  stock_value numeric,
  cash        numeric,
  nav         numeric,
  units       numeric,
  price       numeric,
  detail      jsonb,                        -- {종목: [수량, 현재가]}
  updated_at  timestamptz not null default now(),
  primary key (book, base_date)
);

do $$
declare t text;
begin
  foreach t in array array['note_items', 'note_flows', 'note_cash', 'note_nav'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_editor', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_editor()) with check (public.is_editor())', t || '_editor', t);
  end loop;
end $$;
grant usage, select on sequence public.note_items_id_seq, public.note_flows_id_seq to authenticated, service_role;

-- 청산 기록에 어느 표의 것인지 — 지금까지의 기록은 모두 국내('kr')
alter table public.trade_journal add column if not exists book text not null default 'kr';
-- 미국 · IRP 청산 기록은 관리자만 읽게 (국내 기록의 규칙은 그대로)
drop policy if exists trade_journal_book on public.trade_journal;
create policy trade_journal_book on public.trade_journal as restrictive
  for select to authenticated using (book = 'kr' or public.is_editor());

-- 확인: 네 줄이 나오면 끝
select tablename, policyname from pg_policies where schemaname = 'public' and tablename like 'note\_%' order by 1;
