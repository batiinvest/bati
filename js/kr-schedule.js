// kr-schedule.js — MARKET '주요일정' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.74 '주요일정'(공개 소스 app.py read_member_schedule · ACTIVE_PAGE == "주요일정").
//   관리자가 올린 「카페라떼 회원용 일정 및 수주잔고.xlsx」의 '일정' 시트를 계산 없이 그대로 표로 보여 준다.
//   읽는 규칙(원본 그대로): B~E열 · (시기, 관련종목 및 업종, 내용) 머리줄 다음 줄부터 · 연도(B) 칸이 비면 위 연도를 이어 씀 ·
//   시기 · 관련종목 · 내용이 모두 빈 줄은 건너뜀 · 칸 값은 글자로 바꾸고 앞뒤 공백 제거 · 원본 순서 유지.
//   화면: 연도 · 시기 · 관련종목 및 업종 · 내용 표(줄바꿈 유지, 열 너비 9/19/29/43%) + '전체 N개 일정'.
// [우리 자료] 12-12 사용자 결정 "우리 자료로 대체하되 부족하면 원저자 엑셀과 완전히 같게". 우리 DB에는 공시의 IR 개최 안내
//   (접수일만, 행사 날짜·시각은 본문)뿐이고 해외 실적 · 학회 · 정책 · 경제지표 일정이 없어 원저자 표를 만들 수 없다
//   → 원저자 표 전체를 우리 자료로 저장한다. 원저자가 새 판을 내면 편집자가 이 화면에서 엑셀을 올려 갱신한다.
// [원본과 다른 점] 원본은 '일정' 시트만 읽는다. 12-12에 받은 판은 시트 이름이 '25년 말~26년'이라,
//   '일정' 시트가 없을 때만 머리줄이 같은 첫 시트를 읽는다(있으면 원본처럼 '일정'만).
// 데이터: market_snapshot(kind = 'kr_schedule', base_date = 올린 날, payload = { rows: [{연도, 시기, '관련종목 및 업종', 내용}],
//   file, sheet, saved_at }) — rows 모양은 원본 저장 결과와 같다. 쓰기는 편집자만(sql/kr_schedule.sql 정책).
// 의존: config.js (sb, sbMust, escapeHtml, escAttr, isEditor, kstToday), detail.js (toast), xlsx-lite.js, us-52w.js의 u5-* 꾸밈

const KSCH = { p: null, base: null, busy: false };
const KSCH_COLS = ['연도', '시기', '관련종목 및 업종', '내용'];

function pKrSchedule() {
  return `
  <div class="u5-head">
    <div class="u5-lede"><b>주요일정</b> — 태린이아빠 「카페라떼 회원용 일정 및 수주잔고」 엑셀의 ‘일정’ 시트 기준 · 원본 순서 유지</div>
    <div id="ksch-asof" class="u5-asof"></div>
  </div>
  <input type="file" id="ksch-file" accept=".xlsx" style="display:none" onchange="kschUpload(this)">
  <div id="ksch-body"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadKrSchedule() {
  const body = document.getElementById('ksch-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('base_date,payload')
      .eq('kind', 'kr_schedule').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('ksch-body')) return;
    KSCH.p = data?.[0]?.payload || null;
    KSCH.base = data?.[0]?.base_date || null;
    kschRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[주요일정]', e);
    body.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function kschRender() {
  const body = document.getElementById('ksch-body');
  if (!body) return;
  const p = KSCH.p, rows = p?.rows || [];
  const asof = document.getElementById('ksch-asof');
  if (asof) asof.innerHTML = p ? `마지막 업데이트 <b>${escapeHtml(p.saved_at || KSCH.base || '')}</b>${p.sheet ? ` · ‘${escapeHtml(p.sheet)}’ 시트` : ''}` : '';
  const upBtn = isEditor()
    ? `<button class="chip chip-sm" style="margin-left:auto" onclick="document.getElementById('ksch-file').click()" ${KSCH.busy ? 'disabled' : ''}
        title="원저자 「카페라떼 회원용 일정 및 수주잔고.xlsx」를 올리면 ‘일정’ 시트를 원본 규칙으로 읽어 바꿉니다 (편집자만 보임)">${KSCH.busy ? '읽는 중...' : '엑셀 올리기'}</button>` : '';
  if (!rows.length) {
    body.innerHTML = `<div class="card"><div class="card-header"><span class="card-title">주요일정</span>${upBtn}</div>
      <div class="u5-msg">아직 저장된 일정이 없습니다 — 편집자가 원저자 일정 엑셀을 올리면 최신 일정이 표시됩니다.</div></div>`;
    return;
  }
  body.innerHTML = `
    <div class="card">
      <div class="card-header card-header--wrap">
        <span class="card-title">주요일정</span>
        <span class="card-sub">전체 ${rows.length}개 일정</span>
        ${upBtn}
      </div>
      <div class="ksch-wrap"><table class="u5-tbl ksch-tbl">
        <colgroup><col style="width:9%"><col style="width:19%"><col style="width:29%"><col style="width:43%"></colgroup>
        <thead><tr>${KSCH_COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr>${KSCH_COLS.map(c => `<td>${escapeHtml(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </div>
    <div class="u5-foot">
      <b>자료</b> — 원저자 엑셀 ‘일정’ 시트를 원본 앱과 같은 규칙으로 읽어 그대로 보여 줍니다: B~E열에서 ‘시기 · 관련종목 및 업종 · 내용’ 머리줄 다음 줄부터,
      연도 칸이 비면 위 연도를 이어 쓰고, 시기 · 관련종목 · 내용이 모두 빈 줄은 건너뜁니다. 계산 · 정렬 · 고침 없이 원본 순서 그대로입니다.<br>
      <b>갱신</b> — 원저자가 새 엑셀을 내면 편집자가 ‘엑셀 올리기’로 올립니다. ‘일정’ 시트가 없으면 머리줄이 같은 첫 시트를 읽습니다(12-12에 받은 판은 ‘25년 말~26년’).<br>
      <b>우리 자료로 못 바꾸는 이유</b> — 우리 DB의 일정 자료는 공시의 IR 개최 안내뿐이라, 해외 실적 · 학회 · 정책 · 경제지표 일정이 들어 있는 원저자 표를 만들 수 없습니다.
    </div>`;
}

// ── 편집자: 원저자 엑셀 올리기 ─────────────────────────
// 원본 read_member_schedule과 같은 규칙. rows = xlsxLite가 읽은 B~E열(칸 = { py: 파이썬 str(값) } 또는 null)
function _kschRecords(rows) {
  const clean = c => (c == null ? '' : xlsxLite.pyStrip(c.py));
  let header = false, year = '';
  const out = [];
  for (const r of rows) {
    const [y, period, subject, detail] = [0, 1, 2, 3].map(i => clean(r[i]));
    if (!header) {
      if (period === '시기' && subject === '관련종목 및 업종' && detail === '내용') header = true;
      continue;
    }
    if (y) year = y;
    if (!period && !subject && !detail) continue;
    out.push({ '연도': year, '시기': period, '관련종목 및 업종': subject, '내용': detail });
  }
  return header && out.length ? out : null;
}

async function kschReadWorkbook(buf) {
  const wb = await xlsxLite.open(buf);
  const hasIl = wb.sheetNames.includes('일정');
  for (const name of hasIl ? ['일정'] : wb.sheetNames) {
    const rows = _kschRecords(await wb.rows(name, { minCol: 2, maxCol: 5 }));
    if (rows) return { sheet: name, rows };
  }
  throw new Error(hasIl ? '‘일정’ 시트의 머리줄(시기 · 관련종목 및 업종 · 내용) 또는 일정이 없습니다'
    : '‘일정’ 시트가 없고, 머리줄(시기 · 관련종목 및 업종 · 내용)이 있는 시트도 없습니다');
}

// 지금 저장된 표와 줄 단위 비교(같은 줄 · 새 줄 · 빠지는 줄) — 저장 전 확인용
function _kschDiff(prev, next) {
  const key = r => KSCH_COLS.map(c => r[c] ?? '').join('\u0001');
  const left = new Map();
  prev.forEach(r => left.set(key(r), (left.get(key(r)) || 0) + 1));
  let same = 0;
  next.forEach(r => { const k = key(r), n = left.get(k) || 0; if (n) { same++; left.set(k, n - 1); } });
  return { same, added: next.length - same, removed: prev.length - same };
}

async function kschUpload(input) {
  const file = input.files?.[0];
  input.value = '';   // 같은 파일을 고쳐 다시 골라도 onchange가 뜨게
  if (!file || KSCH.busy) return;
  if (!isEditor()) { toast('편집자만 올릴 수 있습니다', 'error'); return; }
  KSCH.busy = true; kschRender();
  try {
    const { sheet, rows } = await kschReadWorkbook(await file.arrayBuffer());
    const byYear = new Map();   // 나온 순서대로
    rows.forEach(r => { const y = r['연도'] || '(연도 없음)'; byYear.set(y, (byYear.get(y) || 0) + 1); });
    const d = _kschDiff(KSCH.p?.rows || [], rows);
    const cmp = [['같은 줄', `${d.same}개`], ['새 줄', `${d.added}개`], ['빠지는 줄', `${d.removed}개`]];
    if (!(await askConfirm({ title: '이 표로 저장할까요?', ok: '저장',
      rows: [['읽은 일정', `${rows.length}개 (‘${sheet}’ 시트)`], ['연도', [...byYear].map(([y, n]) => `${y} ${n}개`).join(', ')], ...(KSCH.p ? cmp : [])],
      text: KSCH.p ? `지금 저장된 ${(KSCH.p.rows || []).length}개를 이 표로 바꿉니다.` : '' }))) return;
    const savedAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
    const payload = { rows, file: file.name, sheet, saved_at: savedAt };
    await sbMust(sb.from('market_snapshot').upsert(
      { kind: 'kr_schedule', base_date: kstToday(), payload, updated_at: new Date().toISOString() },
      { onConflict: 'kind,base_date' }));
    KSCH.p = payload; KSCH.base = kstToday();
    toast(`주요일정 ${rows.length}개 저장`, 'success');
  } catch (e) {
    const denied = /42501|row-level security|permission denied/i.test(`${e?.code} ${e?.message}`);
    console.warn('[주요일정 올리기]', e);
    toast(denied ? '저장 권한이 없습니다 — 편집자 쓰기 정책(sql/kr_schedule.sql)이 아직 적용되지 않았습니다'
      : '올리기 실패: ' + (e?.message || e), 'error');
  } finally {
    KSCH.busy = false;
    kschRender();
  }
}
