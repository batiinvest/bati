// kr-schedule.js — MARKET '주요일정' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.74 '주요일정'(공개 소스 app.py read_member_schedule · ACTIVE_PAGE == "주요일정").
//   관리자가 올린 「카페라떼 회원용 일정 및 수주잔고.xlsx」의 '일정' 시트를 계산 없이 그대로 표로 보여 준다.
//   읽는 규칙(원본 그대로): B~E열 · (시기, 관련종목 및 업종, 내용) 머리줄 다음 줄부터 · 연도(B) 칸이 비면 위 연도를 이어 씀 ·
//   시기 · 관련종목 · 내용이 모두 빈 줄은 건너뜀 · 칸 값은 글자로 바꾸고 앞뒤 공백 제거 · 원본 순서 유지.
//   화면: 연도 · 시기 · 관련종목 및 업종 · 내용 표(줄바꿈 유지, 열 너비 9/19/29/43%) + '전체 N개 일정'.
// [우리 자료] 12-12 사용자 결정 "우리 자료로 대체하되 부족하면 원저자 엑셀과 완전히 같게" → 원저자 표 전체를 바탕으로 둔다.
//   12-25 사용자 "엑셀을 매번 받을 수 없다" → 매일 07:15 서버(collect_schedule.py)가 새 일정(공식 달력 · 미국 실적일 · 공시 · 뉴스)을
//   더하고 지난 일정을 내려 kind = 'kr_schedule_live'로 저장한다. 바탕(kind = 'kr_schedule')은 그대로 둔다.
//   화면은 live를 보여 주되, live가 만들어진 뒤 편집자가 새 엑셀을 올렸으면(base_saved_at ≠ 바탕의 saved_at) 다음 날 아침까지 바탕을 보여 준다.
// [원본과 다른 점] 원본은 '일정' 시트만 읽는다. 12-12에 받은 판은 시트 이름이 '25년 말~26년'이라,
//   '일정' 시트가 없을 때만 머리줄이 같은 첫 시트를 읽는다(있으면 원본처럼 '일정'만).
// 데이터: market_snapshot(kind = 'kr_schedule', base_date = 올린 날, payload = { rows: [{연도, 시기, '관련종목 및 업종', 내용}],
//   file, sheet, saved_at }) — rows 모양은 원본 저장 결과와 같다. 쓰기는 편집자만(sql/kr_schedule.sql 정책).
//   kind = 'kr_schedule_live' — 같은 네 칸 + { d0, d1, src(원저자 | 공식 | 실적 | 공시 | 뉴스), sure(확정 | 예정 | 전망), url, added(처음 본 날) }
// 의존: config.js (sb, sbMust, escapeHtml, escAttr, isEditor, kstToday), detail.js (toast), xlsx-lite.js, us-52w.js의 u5-* 꾸밈

const KSCH = { p: null, base: null, live: null, busy: false };   // p = 원저자 바탕, live = 서버가 매일 만든 표
const KSCH_COLS = ['연도', '시기', '관련종목 및 업종', '내용'];

function pKrSchedule() {
  return `
  <div class="u5-head">
    <div class="u5-lede"><b>주요일정</b> — 매일 아침 새 일정을 더하고 지난 일정을 내립니다 · 바탕은 태린이아빠 「카페라떼 회원용 일정」 표</div>
    <div id="ksch-asof" class="u5-asof"></div>
  </div>
  <input type="file" id="ksch-file" accept=".xlsx" style="display:none" onchange="kschUpload(this)">
  <div id="ksch-body"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadKrSchedule() {
  const body = document.getElementById('ksch-body');
  if (!body) return;
  try {
    const [base, live] = await Promise.all(['kr_schedule', 'kr_schedule_live'].map(kind => sb.from('market_snapshot')
      .select('base_date,payload').eq('kind', kind).order('base_date', { ascending: false }).limit(1)));
    if (base.error) throw base.error;
    if (live.error) console.warn('[주요일정] 매일 표', live.error);   // 없어도 바탕은 보여 준다
    if (!document.getElementById('ksch-body')) return;
    KSCH.p = base.data?.[0]?.payload || null;
    KSCH.base = base.data?.[0]?.base_date || null;
    KSCH.live = live.data?.[0]?.payload || null;
    kschRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[주요일정]', e);
    body.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

// 지금 보여 줄 표 — 서버가 만든 표가 지금 바탕으로 만든 것이면 그것, 아니면 바탕
function _kschShown() {
  const l = KSCH.live;
  return l?.rows?.length && (!KSCH.p || l.base_saved_at === KSCH.p.saved_at) ? l : KSCH.p;
}

// 원저자 내용 칸에 글자로 적힌 주소는 '원문 보기' 링크로 바꾼다(주소가 길어 표가 늘어진다)
const _KSCH_URL = /https?:\/\/[^\s|)\]]+/g;
function _kschRow(r, fresh) {
  const body = String(r['내용'] ?? ''), text = body.replace(_KSCH_URL, '').replace(/(\s*\|\s*)+$/, '').trim();
  const urls = [...new Set([r.url, ...(body.match(_KSCH_URL) || [])].map(safeUrl).filter(Boolean))];
  const links = urls.map((u, i) => `<a href="${escAttr(u)}" target="_blank" rel="noopener">원문${urls.length > 1 ? ' ' + (i + 1) : ''} 보기</a>`).join('');
  const src = r.src && r.src !== '원저자' ? `<span class="tag-q">${escapeHtml(r.src)}</span>` : '';
  const sure = r.sure ? `<span class="tag-q${r.sure === '확정' ? ' on' : ''}">${escapeHtml(r.sure)}</span>` : '';
  return `<tr>
    <td class="ph-x">${escapeHtml(r['연도'] ?? '')}</td>
    <td class="ph-1 ph-grow"><span class="ksch-y">${escapeHtml(r['연도'] ?? '')} </span>${escapeHtml(r['시기'] ?? '')}${sure ? ` ${sure}` : ''}</td>
    <td class="ph-2 ph-grow ksch-s">${escapeHtml(r['관련종목 및 업종'] ?? '')}${fresh ? ' <span class="tag-q on">새로</span>' : ''}</td>
    <td class="ph-4">${escapeHtml(text)}${src || links ? `<div class="ksch-l">${src}${links}</div>` : ''}</td></tr>`;
}

function kschRender() {
  const body = document.getElementById('ksch-body');
  if (!body) return;
  const p = _kschShown(), rows = p?.rows || [], live = !!p && p === KSCH.live;
  const asof = document.getElementById('ksch-asof');
  if (asof) asof.innerHTML = p ? `마지막 업데이트 <b>${escapeHtml(p.saved_at || KSCH.base || '')}</b>` : '';
  const upBtn = isEditor()
    ? `<button class="chip chip-sm" style="margin-left:auto" onclick="document.getElementById('ksch-file').click()" ${KSCH.busy ? 'disabled' : ''}
        title="원저자 「카페라떼 회원용 일정 및 수주잔고.xlsx」를 새로 받았을 때 올리면 바탕 표가 바뀝니다 (편집자만 보임)">${KSCH.busy ? '읽는 중...' : '엑셀 올리기'}</button>` : '';
  if (!rows.length) {
    body.innerHTML = `<div class="card"><div class="card-header"><span class="card-title">주요일정</span>${upBtn}</div>
      <div class="u5-msg">아직 저장된 일정이 없습니다 — 편집자가 원저자 일정 엑셀을 올리면 최신 일정이 표시됩니다.</div></div>`;
    return;
  }
  // '새로' = 사흘 안에 처음 들어온 줄(서버가 만든 날 기준)
  const since = live ? new Date(Date.parse(p.asof) - 2 * 86400e3).toISOString().slice(0, 10) : '';
  const isNew = r => !!since && !!r.added && r.added >= since;
  const nNew = rows.filter(isNew).length;
  body.innerHTML = `
    <div class="card">
      <div class="card-header card-header--wrap">
        <span class="card-title">주요일정</span>
        <span class="ctas-cnt">전체 ${rows.length}개 일정${nNew ? ` · 새로 ${nNew}개` : ''}</span>
        ${upBtn}
      </div>
      ${tblFold('ksch', rows.length, `<div class="ksch-wrap"><table class="u5-tbl ksch-tbl tg-stack ph-rows">
        <colgroup><col style="width:9%"><col style="width:19%"><col style="width:29%"><col style="width:43%"></colgroup>
        <thead><tr>${KSCH_COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => _kschRow(r, isNew(r))).join('')}</tbody>
      </table></div>`)}
    </div>
    ${noteFold('ksch', '일정은 어디서 오나요', `
      <b>바탕</b> — 태린이아빠 「카페라떼 회원용 일정 및 수주잔고」 엑셀의 ‘일정’ 시트(${escapeHtml(KSCH.p?.saved_at || KSCH.base || '')} 저장).
      편집자가 새 엑셀을 올리면 바탕이 바뀌고, 다음 날 아침 새 일정이 다시 붙습니다.<br>
      <b>매일 아침 7시 15분에 더하는 것</b><br>
      · 공식 — 미국 · 유럽 · 일본 · 한국 중앙은행 회의, 미국 물가 · 고용 같은 지표 발표, 뉴욕증시 휴장일. 미국 지표는 그달 초에 날짜가 채워집니다.<br>
      · 실적 — 미국 거래대금 상위 40종목의 실적 발표일(야후).<br>
      · 공시 — 합병 · 분할 · 증자 · 공개매수(시가총액 1,000억 원 이상), 임시주주총회 · 기업설명회 · 배당(1조 원 이상).<br>
      · 뉴스 — 회사 이름과 날짜가 기사에 그대로 적힌 일정만. 방송 · 판촉 · 인사 · 계약 종료일은 뺍니다. 나중에 날짜가 바뀌어도 옛 기사 날짜가 남을 수 있으니 원문을 확인하세요.<br>
      <b>내리는 것</b> — 끝나는 날이 지난 일정. 바탕에 이미 있는 일정은 겹쳐 넣지 않습니다.<br>
      <b>확정 · 예정 · 전망</b> — 확정은 날짜가 정해진 것, 예정은 회사 · 기관의 계획, 전망은 날짜가 정해지지 않았거나 어림한 것입니다.
      바탕 표의 줄은 시기 칸 괄호에 적힌 말을 따랐습니다.`)}`;
  tblFoldFit();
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
      text: KSCH.p ? `지금 바탕 표 ${(KSCH.p.rows || []).length}개를 이 표로 바꿉니다. 서버가 더한 일정은 내일 아침 새 표에 다시 붙습니다.` : '' }))) return;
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
