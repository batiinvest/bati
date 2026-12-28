-- financials에 지배지분 칸 추가 (2026-12-29)
-- 투자노트의 목표PB·추정 목표가가 원본처럼 '지배기업 소유주 몫'의 순자산을 쓴다.
-- 채우기: 백엔드 collect_financials._pick_parent_equity(새 분기), scripts/backfill_parent_equity.py(지난 최근 분기 한 번)
-- 칸이 없는 동안에는 앱이 지배지분을 총자본으로 보고 계산한다(js/watchlist.js _wlEquity).
alter table financials add column if not exists parent_equity bigint;
