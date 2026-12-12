-- 주요일정 — 편집자가 화면에서 원저자 엑셀을 올려 market_snapshot(kind='kr_schedule')에 저장할 수 있게 (2026-12-12)
-- Supabase SQL Editor에서 한 번 실행. 여러 번 실행해도 안전합니다.
--   [원본] 태린이아빠 Market Dashboard v11.74 '주요일정' — 관리자가 「카페라떼 회원용 일정 및 수주잔고.xlsx」를 올리면
--          '일정' 시트를 표로 보여 준다(계산 없음).
--   [우리] js/kr-schedule.js가 브라우저에서 엑셀을 읽어(js/xlsx-lite.js, 원본 openpyxl과 같은 값) 이 표에 upsert한다.
--          실행 전에도 화면은 보인다(읽기 정책은 market_snapshot.sql에 이미 있음) — '엑셀 올리기' 저장만 '저장 권한이 없습니다'로 막힌다.
--   market_snapshot의 다른 kind(백엔드 계산 결과)는 지금처럼 백엔드(service_role)만 쓴다 — 편집자 쓰기는 아래 kind 목록만 연다.
--   ※ 다른 화면도 편집자 업로드가 필요하면 아래 두 정책의 kind 목록에 더해 다시 실행.

-- 역할 판별 (app_config_rls.sql과 같은 정의 — 이미 있으면 그대로 덮어씀)
create or replace function public.is_editor()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from app_users u
    where u.id = auth.uid() and u.role in ('admin', 'editor')
  );
$$;

drop policy if exists "market_snapshot_editor_insert" on market_snapshot;
create policy "market_snapshot_editor_insert" on market_snapshot for insert to authenticated
  with check (kind in ('kr_schedule') and public.is_editor());

drop policy if exists "market_snapshot_editor_update" on market_snapshot;
create policy "market_snapshot_editor_update" on market_snapshot for update to authenticated
  using (kind in ('kr_schedule') and public.is_editor())
  with check (kind in ('kr_schedule') and public.is_editor());

-- 확인: market_snapshot_read · market_snapshot_editor_insert · market_snapshot_editor_update 세 줄이 보이면 끝
select policyname, cmd, roles from pg_policies where tablename = 'market_snapshot' order by policyname;
