// etf-shares.js — DISCOVER 'ETF 좌수증가' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.70 '한국 ETF 좌수증가'(공개 소스 app.py run_etf_share_top30 · _etfs_*).
//   상장좌수(설정 · 환매로 늘고 준다)가 최근 늘어난 국내 업종 ETF Top30 — 돈이 들어오는 업종을 ETF 설정으로 확인한다.
//   · 대상: 이름으로 나눈 '업종 대상'(레버리지·인버스 · 커버드콜 · 채권·금리 · 원자재 · 해외 · 코스피/코스닥 등 시장대표지수가 아닌
//     국내 주식형 가운데 업종 단어가 걸리는 것). · 1일 · 3거래일 · 5거래일 좌수증감률.
//   · 정렬: 날짜 6개면 5거래일 증감률이 0보다 큰 것 중 큰 순 30개 → 1일 증감률 큰 순으로 다시 놓음(원본과 같음).
// [원본과 다른 점] 원본은 관리자가 올린 엑셀(날짜 시트별 상장좌수)로 계산하고 표 1장. 여기는 KIS 종목 마스터의 상장좌수를
//   백엔드(collect_etf_shares.py, 평일 저녁)가 날마다 쌓아 최근 6거래일로 계산하고(12-24까지는 KRX에서 받았고 두 값은 같다), 업종 묶음 칩과 업종 칸을 더했다.
// 데이터: market_snapshot(kind = 'kr_etf_shares', payload)
// 의존: config.js (sb, escapeHtml, escAttr), us-52w.js의 u5-* 꾸밈(표 · 머리글)

const ETFS = {
  p: null, sector: null,
  open: new Set(),   // 펼친 줄(ETF 코드)
  links: null,       // {so, ae}: 업종 수급 · 액티브 ETF 화면에 있는 ETF 코드 — 줄을 처음 펼칠 때 한 번 받음
};
const ETFS_KEY = 'g1';   // 줄 순서 = 1일 증감률 큰 순. 강조 열도 같은 열로(12-23 — 30개를 고르는 기준인 5거래일을 강조해 순서가 어긋나 보였음)

// 휴대폰은 접어 둠(.m-fold, 12-22 재평가) — 넓은 화면은 문단 그대로
const ETFS_LEDE = `<b>상장좌수가 늘어난 국내 업종 ETF Top30</b> — ETF 좌수는 투자자가 새로 사려고 설정하면 늘고 환매하면 줄어,
      어느 업종으로 돈이 들어오는지 가격보다 먼저 보이기도 합니다. 시장대표지수 · 레버리지 · 해외 · 채권형은 빼고 업종 ETF만 봅니다.`;

function pEtfShares() {
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${ETFS_LEDE}</div>
    <div class="m-fold">${noteFold('etfs-lede', '이 화면 보는 법', ETFS_LEDE)}</div>
    <div id="etfs-asof" class="u5-asof"></div>
  </div>
  <div id="etfs-body"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadEtfShares() {
  const body = document.getElementById('etfs-body');
  if (!body) return;
  try {
    const { data, error } = await sb.from('market_snapshot').select('base_date,payload')
      .eq('kind', 'kr_etf_shares').order('base_date', { ascending: false }).limit(1);
    if (error) throw error;
    if (!document.getElementById('etfs-body')) return;
    ETFS.p = data?.[0]?.payload || null;
    if (!ETFS.p) { body.innerHTML = '<div class="u5-msg">아직 계산된 날이 없습니다 — 평일 저녁 7시 40분쯤 채워집니다.</div>'; return; }
    etfsRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[ETF 좌수증가]', e);
    body.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

// 칩은 다시 그리지 않고 고른 표시와 표 줄만 바꾼다 — 누른 자리가 움직이지 않게(12-23).
// 표가 30줄 → 한두 줄로 줄면 화면이 짧아져 위로 최대 123px 튀었다 → 지금 보는 화면 바닥까지는 높이를 잡아 둠
function setEtfsSector(s) {
  s = s || null;   // 빈 값 = '전체'
  ETFS.sector = ETFS.sector === s ? null : s;
  const body = document.getElementById('etfs-body'), tb = body?.querySelector('.etfs-tbl tbody');
  if (!tb) return;
  body.style.minHeight = `${Math.max(0, Math.ceil(window.innerHeight - body.getBoundingClientRect().top))}px`;
  body.querySelectorAll('.etfs-chips .chip').forEach(b => b.classList.toggle('active', (b.dataset.s || null) === ETFS.sector));
  tb.innerHTML = _etfsRows();
  body.querySelector('.etfs-box').scrollTop = 0;
}

const _etfsPct = v => v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(2)}%`;
const _etfsColor = v => v > 0 ? 'var(--up)' : v < 0 ? 'var(--down)' : 'var(--text2)';
const _etfsMan = v => v == null ? '' : v >= 1e8 ? `${(v / 1e8).toFixed(1)}억좌` : `${Math.round(v / 1e4).toLocaleString()}만좌`;   // 휴대폰 둘째 줄(넓은 화면은 끝 칸에 전체 숫자)
const _etfsMD = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '—';

function _etfsRows() {
  const all = ETFS.p.table || [];
  const rows = all.filter(r => !ETFS.sector || r.sector === ETFS.sector);
  return rows.length ? rows.map(r => `<tr class="etfs-row${ETFS.open.has(r.code) ? ' open' : ''}" data-code="${escAttr(r.code)}" aria-expanded="${ETFS.open.has(r.code)}" onclick="toggleEtfsRow(this)">
          <td class="u5-n u5-rk">${all.indexOf(r) + 1}</td>
          <td class="u5-name"><span class="etfs-l1"><b>${escapeHtml(r.name)}</b><small class="etfs-m">${escapeHtml(r.sector)}</small><i class="etfs-ar" aria-hidden="true">▾</i></span><small class="etfs-l2">${escapeHtml(r.code)}<span class="etfs-m">${_etfsMan(r.shares)}</span></small></td>
          <td class="u5-why etfs-w">${escapeHtml(r.sector)}</td>
          ${['g1', 'g3', 'g5'].map(k => `<td class="u5-n etfs-g${k === ETFS_KEY ? ' etfs-key' : ''}" style="color:${_etfsColor(r[k])}">${_etfsPct(r[k])}</td>`).join('')}
          <td class="u5-n etfs-w">${r.shares == null ? '—' : Math.round(r.shares).toLocaleString()}</td></tr>${ETFS.open.has(r.code) ? _etfsMore(r) : ''}`).join('')
    : '<tr><td colspan="7" class="u5-msg">조건에 맞는 ETF가 없습니다.</td></tr>';
}

// 줄을 누르면 바로 아래에: 며칠 새 늘어난 좌수 + 이어 볼 화면(12-24 — 눌러도 반응이 없던 줄). 누른 줄은 제자리
function toggleEtfsRow(tr) {
  const code = tr.dataset.code, open = !ETFS.open.has(code);
  ETFS.open[open ? 'add' : 'delete'](code);
  tr.classList.toggle('open', open);
  tr.setAttribute('aria-expanded', open);
  if (!open) { tr.nextElementSibling?.remove(); return; }
  tr.insertAdjacentHTML('afterend', _etfsMore(ETFS.p.table.find(r => r.code === code)));
  // 펼친 칸이 화면(하단 탭) 밖일 때만 보일 만큼 — 여백은 style.css scroll-margin
  tr.nextElementSibling.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  if (!ETFS.links) _etfsLoadLinks();
}

// 늘어난 좌수는 위 증감률과 같은 열(1일·3거래일·5거래일)에 놓는다
function _etfsMore(r) {
  const inc = g => {
    if (g == null || r.shares == null) return '—';
    const v = r.shares - r.shares / (1 + g), a = Math.abs(v), n = (x, d) => x.toLocaleString(undefined, { maximumFractionDigits: d });
    return `${v > 0 ? '+' : v < 0 ? '−' : ''}${a >= 1e8 ? n(a / 1e8, 1) + '억' : n(a / 1e4, a >= 1e6 ? 0 : 1) + '만'}`;
  };
  return `<tr class="etfs-more">
    <td class="u5-rk"></td>
    <td class="u5-name"><span class="etfs-more-t">늘어난 좌수</span><span class="etfs-more-l" data-code="${escAttr(r.code)}"><a class="chip chip-sm" href="https://m.stock.naver.com/domestic/stock/${encodeURIComponent(r.code)}/total" target="_blank" rel="noopener">네이버 증권에서 보기</a>${_etfsInApp(r.code)}</span></td>
    <td class="etfs-w"></td>
    ${[r.g1, r.g3, r.g5].map(g => `<td class="u5-n etfs-g">${inc(g)}</td>`).join('')}
    <td class="etfs-w"></td>
  </tr>`;
}
const _etfsInApp = code => !ETFS.links ? '' :
  (ETFS.links.so.has(code) ? `<button class="chip chip-sm" onclick="openSoTheme('${escAttr(escJsStr(code))}')">업종 수급에서 보기</button>` : '')
  + (ETFS.links.ae.has(code) ? `<button class="chip chip-sm" onclick="openAeEtf('${escAttr(escJsStr(code))}')">구성종목 변화 보기</button>` : '');

// 이 ETF가 업종 수급(세부 업종)·액티브 ETF 화면에도 있으면 단추를 뒤에 덧붙임 — 못 받으면 네이버 단추만
async function _etfsLoadLinks() {
  try {
    const [so, ae] = await Promise.all([
      SO.order.length ? SO.order : _soLoadTheme().then(g => g?.order || []),
      AE.etfs || sbMust(sb.from('active_etfs').select('code')).then(r => r.data || []),
    ]);
    if (ETFS.links) return;
    ETFS.links = { so: new Set(so), ae: new Set(ae.map(e => e.code)) };
    document.querySelectorAll('.etfs-more-l').forEach(el => el.insertAdjacentHTML('beforeend', _etfsInApp(el.dataset.code)));
  } catch (e) { console.warn('[ETF 좌수증가] 이어 볼 화면', e); }
}

function etfsRender() {
  const p = ETFS.p, body = document.getElementById('etfs-body');
  if (!body || !p) return;
  const asof = document.getElementById('etfs-asof');
  const ds = p.dates || [];
  if (asof) asof.innerHTML = `<b>${escapeHtml(p.asof)} 기준</b> · 상장좌수 ${_etfsMD(ds[0])} ~ ${_etfsMD(ds[ds.length - 1])} ${p.observations}거래일 · ${p.sort_key === 'g1' ? '' : `${escapeHtml(p.sort_basis || '')} 상위 ${(p.table || []).length}개를 `}<span style="white-space:nowrap">1일 증감률 순으로</span>`;
  // '전체' 칩은 늘 둔다 — 업종을 고를 때만 맨 앞에 끼어들면 나머지 칩이 한 칸씩 밀렸다(12-23)
  // 휴대폰은 일곱 칸(633px)이 안 들어가 정작 볼 증감률 셋이 화면 밖이었음(12-22) → style.css가 한 ETF를 두 줄로 쌓음:
  // 이름·업종 / 코드·좌수 … 1일·3거래일·5거래일. .etfs-w = 넓은 화면 칸(업종·상장좌수), .etfs-m = 같은 값을 휴대폰에서 이름 칸 안에
  const th = (k, n, tip) => `<th class="etfs-g${k === ETFS_KEY ? ' etfs-key' : ''}"${k === ETFS_KEY ? ' aria-sort="descending"' : ''} title="${escAttr(tip)}">${n}${k === ETFS_KEY ? ' ▼' : ''}</th>`;
  body.innerHTML = `
    <div class="card u5-perf-card etfs-card">
      <div class="card-header card-header--wrap">
        <span class="card-title">좌수증가 Top${(p.table || []).length}</span>
        <span class="card-sub">ETF ${p.n_etf?.toLocaleString() || '—'}개 중 업종 대상 ${p.n_target ?? '—'}개 · ${escapeHtml(p.sort_basis || '')} 0 초과 ${p.n_positive ?? '—'}개</span>
      </div>
      ${(p.by_sector || []).length ? `<div class="etfs-chips"><button class="chip chip-sm${ETFS.sector ? '' : ' active'}" data-s="" onclick="setEtfsSector(this.dataset.s)">전체</button>${p.by_sector.map(([s, n]) =>
        `<button class="chip chip-sm${ETFS.sector === s ? ' active' : ''}" data-s="${escAttr(s)}" onclick="setEtfsSector(this.dataset.s)">${escapeHtml(s)} <b>${n}</b></button>`).join('')}</div>` : ''}
      <div class="u5-scroll etfs-box"><table class="u5-tbl etfs-tbl">
        <thead><tr><th>순위</th><th style="text-align:left">ETF</th><th class="etfs-w" style="text-align:left">업종</th>
          ${th('g1', '1일', '최신 상장좌수 ÷ 하루 전 − 1')}${th('g3', '3거래일', '최신 상장좌수 ÷ 3거래일 전 − 1')}${th('g5', '5거래일', '최신 상장좌수 ÷ 5거래일 전 − 1')}
          <th class="etfs-w" title="최신 상장좌수">상장좌수</th></tr></thead>
        <tbody>${_etfsRows()}</tbody>
      </table></div>
    </div>
    <div class="u5-foot">
      <b>대상</b> — ETF 이름으로 유형을 나눠 레버리지·인버스 · 커버드콜·옵션 · 채권·금리·현금 · 원자재·통화 · 해외주식 · 국내 시장대표지수(코스피 · 코스닥 · KRX · 200 등)를 빼고,
      남은 국내 주식형 가운데 업종 단어(반도체 · 2차전지 · 전력/원전 · 방산 · 조선 · 바이오 · 금융 · 로봇/AI 등)가 걸리는 ETF만 봅니다.<br>
      <b>순위</b> — 날짜가 6개면 5거래일 좌수증감률(4개 이상이면 3거래일)이 0보다 큰 ETF를 큰 순으로 30개 고른 뒤, 1일 증감률 큰 순으로 다시 놓습니다. 그 사이 날짜에 빠진 ETF는 그 칸이 —.<br>
      <b>자료</b> — 한국투자증권 종목 정보의 날짜별 상장좌수. 계산 방법은 태린이아빠 '한국 ETF 좌수증가'와 같습니다.${p.observations < 6 ? ' 자료 받는 곳을 바꿔 12월 24일부터 새로 쌓는 중이라, 6거래일이 찰 때까지는 1일이나 3거래일 증감률로 고릅니다.' : ''}
    </div>`;
}
