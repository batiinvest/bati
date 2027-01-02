// us-high.js — '미국 가격 압력' 페이지의 '업종별 신고가' (12-30)
// [원본] 태린이아빠 코랩 코드 'S&P500 52주 신고가 업종별' · '나스닥100 52주 신고가 업종별' — 신고가 종목을 업종으로 묶고 회사 소개를 한국어로 붙인다.
//   S&P500은 배당을 반영하지 않은 종가, 나스닥100은 반영한 종가로 견준다(원본이 서로 다르다).
//   명단은 원본처럼 한국경제의 S&P500 · 나스닥100 페이지에서 뽑는다(01-02). 업종 안의 차례도 그 명단 차례다.
// [원본과 다른 점] 업종 이름은 야후 영문 이름을 한글로 옮겨 보인다. 소개 번역은 원본의 구글 번역 대신 Gemini가 한다. 소개는 접어 두고 누르면 펼친다.
// 데이터: market_snapshot(kind = 'us_high') — 백엔드 collect_us_high.py, 매일 07:50 · 09:20(collect_us_flow 다음)
// 의존: config.js (sb, escapeHtml, loadingHTML, noteFold), us-flow.js(UF)

const UH = { p: null, set: 'sp' };
const UH_SETS = { sp: 'S&P500', nd: '나스닥100' };
const UH_SEC = { 'Basic Materials': '소재', 'Communication Services': '커뮤니케이션', 'Consumer Cyclical': '경기소비재', 'Consumer Defensive': '필수소비재', Energy: '에너지',
  'Financial Services': '금융', Healthcare: '헬스케어', Industrials: '산업재', 'Real Estate': '부동산', Technology: '기술', Utilities: '유틸리티', 'No sector information': '업종 정보 없음' };

async function uhLoad() {
  const body = document.getElementById('uf-body');
  if (!body) return;
  if (!UH.p) {
    body.innerHTML = loadingHTML();
    try {
      const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'us_high').order('base_date', { ascending: false }).limit(1);
      if (error) throw error;
      UH.p = data?.[0]?.payload || null;
    } catch (e) {
      console.warn('[미국 신고가]', e);
      if (body.isConnected && UF.view === 'high') body.innerHTML = `<div class="ue-msg">불러오지 못했습니다. ${escapeHtml(e.message || '')}</div>`;
      return;
    }
  }
  if (!body.isConnected || UF.view !== 'high') return;
  if (!UH.p) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다. 매일 아침 7시 50분에 채워집니다.</div>'; return; }
  _uhDraw(body);
}

function uhSet(k) { UH.set = k; _uhDraw(document.getElementById('uf-body')); }

function _uhDraw(body) {
  const p = UH.p, cnt = k => p[k].reduce((s, [, t]) => s + t.length, 0), groups = p[UH.set];
  document.getElementById('uf-asof').innerHTML = `<b>${escapeHtml(p.asof)} 종가 기준</b>`;
  body.innerHTML = `
    <div class="ctas-bar"><div role="group" aria-label="지수">${Object.entries(UH_SETS).map(([k, l]) => `<button class="chip${k === UH.set ? ' active' : ''}" aria-pressed="${k === UH.set}" onclick="uhSet('${k}')">${l} ${cnt(k)}</button>`).join('')}</div></div>
    ${groups.length ? `<div class="uh-grid">${groups.map(([sec, list]) => `<div class="card">
      <div class="card-header"><span class="card-title">${escapeHtml(UH_SEC[sec] || sec)}</span><span class="card-sub ph-on">${list.length}종목</span></div>
      ${list.map(t => { const [ko, en, about] = p.info[t] || ['', '', '']; return `<details class="uh-row"><summary><b>${escapeHtml(ko || en || t)}</b><small>${escapeHtml(t)}</small></summary><p>${escapeHtml(about || '회사 소개를 받지 못했습니다.')}</p></details>`; }).join('')}
    </div>`).join('')}</div>` : `<div class="card"><div class="ue-msg">${UH_SETS[UH.set]}에서 52주 신고가를 낸 종목이 없습니다.</div></div>`}
    <div class="ctas-foot">${noteFold('ushigh', '계산 방법 · 자료', `오늘 종가가 최근 1년 종가 가운데 가장 높은 종목입니다. 원본을 따라 S&amp;P500은 배당을 반영하지 않은 종가로, 나스닥100은 반영한 종가로 견줍니다. 그래서 같은 종목이 한쪽에만 있을 수 있습니다.<br>
      ${p.n ? `명단은 원본처럼 한국경제의 S&amp;P500 · 나스닥100 페이지에서 가져와 시세가 있는 ${p.n[0]}종목과 ${p.n[1]}종목을 봅니다. 그 페이지에 없는 종목은 빠지므로 '가격 압력' 표의 신고가 표시와 조금 다를 수 있습니다.<br>` : ''}
      업종과 회사 소개는 야후 자료이고, 소개는 AI가 한국어로 옮겼습니다. 태린이아빠의 '52주 신고가 업종별' 코드 두 개와 같은 계산입니다.`)}</div>`;
}
