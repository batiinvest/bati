// sector-tv.js — '업종 수급'의 셋째 보기 '거래대금 변화' (12-28)
// [원본] 태린이아빠 「외국인기관수급오실레이터 (업종)」 엑셀의 '업종비중' 시트 — 세 장(전체 업종 · 코스닥 · 업종과 테마 지수), 줄마다 네 칸.
//   칸의 뜻과 식은 종목 표(flow-rank.js '거래대금 변화')와 같다. 계산은 sector_tv.py(09-28 원본에 저장된 숫자와 대조).
//   원본처럼 대 · 중 · 소분류가 한 표에 섞여 있고 첫 칸이 큰 차례 — 이름이 같은 줄이 있어 분류를 함께 적는다.
// 데이터: market_snapshot(kind='sector_tv') 한 줄 — {date, buy_date, wics · ksq · wi: [[코드, 이름, 5일, 20일, 산 금액, 평균 뺀 값] …]}, 억원
// 의존: config.js(sb, escapeHtml, emptyHTML, noteFold, phSort), flow-rank.js(frtHead · frtCells · frtSort · frtResort · frtMd · _frTvStep)

const ST = { data: null, tab: 'wics', sort: ['d5', -1], show: 0 };
const ST_TABS = [['wics', '전체 업종'], ['ksq', '코스닥'], ['wi', '업종·테마 지수']];
const ST_COL = { d5: 2, d20: 3, b: 4, b5: 5 };
const ST_WHAT = { wics: '코스피와 코스닥을 합친 업종', ksq: '코스닥 종목만 모은 업종', wi: '에프앤가이드 업종지수와 테마 지수' };
// 코드 길이로 분류를 안다 — WICS G45 · G4530 · G453010, 지수 WI620 · WI62010 · WTI0501
const _stKind = c => c.startsWith('WI') ? (c.length === 5 ? '업종' : '세부 업종') : c[0] === 'W' ? '테마' : { 3: '대분류', 5: '중분류', 7: '소분류' }[c.length];

function stPage(sets) {
  return `
  <div class="so-bar"><div class="so-chips">${sets}</div></div>
  <div class="so-chips st-tabs" role="group" aria-label="업종 묶음">${ST_TABS.map(([k, n]) =>
    `<button class="chip chip-sm${ST.tab === k ? ' active' : ''}" data-st-tab="${k}" onclick="setStTab('${k}')">${n}</button>`).join('')}</div>
  <div id="st-body"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadSectorTv() {
  if (ST.data) stRender();
  try {
    const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'sector_tv')
      .order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    ST.data = data?.[0]?.payload || null;
    stRender();
  } catch (e) {
    console.warn('[업종 거래대금]', e);
    const el = document.getElementById('st-body');
    if (el && !ST.data) el.innerHTML = `<div class="u5-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function setStTab(k) {
  if (ST.tab === k) return;
  ST.tab = k; ST.show = 0;
  document.querySelectorAll('[data-st-tab]').forEach(b => b.classList.toggle('active', b.dataset.stTab === k));
  stRender();
}

function setStSort(k) {
  const [now, dir] = ST.sort;
  ST.sort = [k, now === k ? -dir : -1];
  ST.show = 0;
  frtResort(k, stRender);
}

function moreSt() {
  ST.show = (ST.show || _frTvStep()) + _frTvStep();
  const y = window.scrollY;
  stRender();
  window.scrollTo({ top: y, behavior: 'instant' });
}

function stRender() {
  const body = document.getElementById('st-body'), t = ST.data;
  if (!body) return;                                            // 그새 다른 보기 · 다른 페이지
  if (!t?.[ST.tab]?.length) { body.innerHTML = emptyHTML('업종 거래대금 표가 아직 없습니다 (평일 저녁 7시쯤 갱신)'); return; }
  const [key, dir] = ST.sort, list = frtSort(t[ST.tab], ST_COL[key], dir, ST_COL.d5);
  const shown = list.slice(0, ST.show || _frTvStep()), left = list.length - shown.length;
  body.innerHTML = `<div class="card frt-card">
    <div class="card-header card-header--wrap"><span class="card-title">거래대금 변화</span><span class="card-sub frt-at">${ST_WHAT[ST.tab]} ${list.length}개, <span class="nw">${frtMd(t.date)} 기준${t.buy_date ? `(산 금액은 ${frtMd(t.buy_date)})` : ''}</span></span></div>
    ${phSort([['d5', '5일 평균보다'], ['d20', '20일 평균보다'], ['b', '연기금·사모·투신'], ['b5', '연기금·사모·투신, 평균 빼면']], key, dir > 0, 'setStSort')}
    <table class="ae-tbl frt st-tbl tg-stack ph-rows">${frtHead('<th rowspan="2">업종</th><th rowspan="2">분류</th>', ST.sort, 'setStSort')}
      <tbody>${shown.map(([c, n, ...v]) => `<tr><td class="ae-name ph-1 ph-grow">${escapeHtml(n)}</td><td class="frt-ind st-kind ph-1r">${_stKind(c)}</td>${frtCells(...v)}</tr>`).join('')}</tbody></table>
    ${left > 0 ? `<div class="uf-more"><button class="chip" onclick="moreSt()">${Math.min(_frTvStep(), left)}개 더 보기 (남은 ${left})</button></div>` : ''}
  </div>
  <div class="fr-foot">${noteFold('st-tv', '계산 방법', `
    <b>거래대금</b> — 그 업종에 든 종목의 오늘 거래대금을 더하고, 같은 종목들의 최근 5거래일, 20거래일 평균(오늘 포함)을 뺀 값입니다. 오늘은 장 마감 때 값이라 시간외 거래가 빠져 있고 지난 날은 확정값입니다.<br>
    <b>연기금·사모·투신</b> — 세 곳이 하루에 산 금액의 합입니다. 판 금액은 빼지 않습니다. 그날 값은 다음 날 나와서 하루 전 거래일 것을 씁니다.
    '평균 뺀 값'에서 빼는 평균은 최근 5거래일을 세 곳으로 나눠 센 15칸의 평균입니다. 하루 합의 평균보다 작아서 대부분 0보다 크게 나오니, 업종끼리 견줄 때만 쓰세요.<br>
    <b>업종</b> — 전체 업종과 코스닥은 WICS 대분류, 중분류, 소분류를 한 표에 놓았습니다. 큰 업종의 금액에는 그 아래 업종이 모두 들어 있습니다.
    업종·테마 지수는 에프앤가이드 지수에 든 종목으로 더합니다. 스팩은 창업투자에, 리츠는 부동산에 셉니다. 종목이 하나도 없는 업종은 빈칸으로 맨 끝에 있습니다.<br>
    계산은 원본의 '업종비중' 표와 같습니다. 매수 추천이 아닙니다.`)}</div>`;
}
