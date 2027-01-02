// etf-lists.js — '한국 ETF' 페이지의 '해외 · 전체 ETF 순위' 탭 (12-30)
// [원본] 태린이아빠 코랩 코드 둘 — '해외 etf(한국상장) 활용한 상대강도 추출(야후용)'(38개, 날짜마다 상위 15) · '상대강도 코드(etf)'(국내외 101개, 끝 순위까지)
//   해외 점수 = 63 · 126 · 252거래일마다 (하루 수익률 평균 ÷ 표준편차)를 구해 셋의 평균. 전체 점수 = 200거래일 수익률 ÷ 하루 수익률의 표준편차. 최근 10거래일.
// [원본과 다른 점] 원본 표는 날짜가 세로, 순위가 가로인데 여기는 같은 페이지의 순위 표처럼 날짜를 가로에 둔다. 칸을 누르면 그 ETF를 따라 본다.
//   원본 101개 가운데 상장이 끝난 둘(TIGER 방송통신 · KOSEF Fn유전자혁신기술)은 시세가 없어 뺐다.
// 데이터: market_snapshot(kind = 'kr_etf_ranks') — 백엔드 collect_kr_etf_ranks.py, 평일 16:50
// 의존: config.js (sb, escapeHtml, escAttr, loadingHTML, noteFold), us-etf.js(USE · _ueMD · ue-* 꾸밈)

const EL = { p: null, which: 'over', pick: {}, all: false };
const EL_SETS = { over: ['해외 투자 ETF', '한국에 상장된 해외 투자 ETF'], all: ['국내외 ETF', '한국에 상장된 국내외 ETF'] };
const EL_FIRST = 30;      // 전체 순위는 먼저 30위까지
const _elShort = n => n.replace(/^(KODEX|TIGER|SOL|PLUS|ACE|HANARO|RISE|KIWOOM|KOSEF|TIMEFOLIO|1Q|WON)\s+/, '');

async function elRender(body) {
  if (!EL.p) {
    body.innerHTML = loadingHTML();
    try {
      const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'kr_etf_ranks').order('base_date', { ascending: false }).limit(1);
      if (error) throw error;
      EL.p = data?.[0]?.payload || null;
    } catch (e) {
      console.warn('[ETF 순위 목록]', e);
      if (body.isConnected && USE.tab === 'lists') body.innerHTML = `<div class="ue-msg">불러오지 못했습니다. ${escapeHtml(e.message || '')}</div>`;
      return;
    }
  }
  if (!body.isConnected || USE.tab !== 'lists') return;
  if (!EL.p) { body.innerHTML = '<div class="ue-msg">아직 계산된 날이 없습니다. 평일 16시 50분에 채워집니다.</div>'; return; }
  _elDraw(body);
}

function elSet(k) { EL.which = k; EL.all = false; _elDraw(document.getElementById('ue-body')); }
function elAll() { EL.all = !EL.all; _elDraw(document.getElementById('ue-body')); }

function _elDraw(body) {
  const p = EL.p, k = EL.which, L = p[k], name = c => p.names[c] || c, top = L.ranks[L.ranks.length - 1], prev = L.ranks[L.ranks.length - 2] || [];
  const n = Math.max(...L.ranks.map(r => r.length)), shown = EL.all ? n : Math.min(n, EL_FIRST), last = L.dates.length - 1;
  if (!top.includes(EL.pick[k])) EL.pick[k] = top[0];
  const move = c => { const i = prev.indexOf(c); if (i < 0) return '<span class="ue-new">새로</span>'; const d = i - top.indexOf(c); return d ? `<span style="color:var(--${d > 0 ? 'up' : 'down'})">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : '<span class="ue-flat">–</span>'; };
  const more = n > EL_FIRST ? `<div class="uf-more"><button class="chip" aria-expanded="${EL.all}" onclick="elAll()">${EL.all ? '접기' : `${n}위까지 보기`}</button></div>` : '';
  document.getElementById('ue-asof').innerHTML = `<b>${escapeHtml(p.asof)} 기준</b> · ${EL_SETS[k][1]} ${p.n[k === 'over' ? 0 : 1]}개`;
  body.innerHTML = `
    <div class="ue-listsel"><div>${Object.entries(EL_SETS).map(([key, [label]], i) => `<button class="chip chip-sm${key === k ? ' active' : ''}" aria-pressed="${key === k}" onclick="elSet('${key}')">${label} ${p.n[i]}</button>`).join('')}</div></div>
    <div class="ue-rank-grid ue-rank-kr">
      <div class="card">
        <div class="card-header card-header--wrap"><span class="card-title">${k === 'over' ? '상위 15' : '전체 순위'}</span><span class="card-sub ph-on">${_ueMD(L.dates[last])} 종가</span></div>
        <table class="ue-tbl ue-pickable"><thead><tr><th>순위</th><th class="ue-l">ETF</th><th>전일 대비</th><th title="최근 10거래일 가운데 15위 안에 든 날">15위 안</th></tr></thead><tbody>${top.slice(0, shown).map((c, i) =>
          `<tr class="${c === EL.pick[k] ? 'on' : ''}" data-el="${escAttr(c)}" data-kb tabindex="0" role="button"><td class="ue-n ue-rk">${i + 1}</td><td class="ue-name el-nm"><b>${escapeHtml(name(c))}</b><small>${escapeHtml(c)}</small></td><td class="ue-n">${move(c)}</td><td class="ue-n">${L.ranks.filter(r => r.slice(0, 15).includes(c)).length}일</td></tr>`).join('')}</tbody></table>${more}
      </div>
      <div class="card">
        <div class="card-header card-header--wrap"><span class="card-title">최근 ${L.dates.length}거래일 순위</span><span class="card-sub">누른 ETF를 따라 봅니다</span></div>
        <div class="ue-scroll el-mat"><table class="ue-mat ue-mat-kr"><thead><tr><th></th>${L.dates.map((d, i) => `<th class="${i === last ? 'last' : ''}">${_ueMD(d)}</th>`).join('')}</tr></thead>
          <tbody>${Array.from({ length: shown }, (_, r) => `<tr><td class="ue-rk">${r + 1}</td>${L.ranks.map((row, i) => row[r]
            ? `<td class="${row[r] === EL.pick[k] ? 'on' : ''}${i === last ? ' last' : ''}" data-el="${escAttr(row[r])}" title="${escAttr(`${name(row[r])} (${row[r]})`)}">${escapeHtml(_elShort(name(row[r])))}</td>` : '<td class="none">·</td>').join('')}</tr>`).join('')}</tbody></table></div>
      </div>
    </div>
    <div class="ue-foot">${noteFold('etf-lists', '계산 방법', `${k === 'over' ? '63 · 126 · 252거래일마다 하루 수익률의 평균을 표준편차로 나누고, 그 셋을 평균한 값이 높은 순서입니다. 1년치 시세만 받으므로 252거래일 칸은 받은 기간 전부입니다.' : '200거래일 수익률을 같은 기간 하루 수익률의 표준편차로 나눈 값이 높은 순서입니다.'} 많이 올랐고 덜 흔들렸을수록 위로 갑니다.
      분배금을 반영한 야후 종가를 씁니다.${p.missing.length ? ` 시세를 받지 못해 빠진 ETF는 ${escapeHtml(p.missing.map(name).join(', '))}입니다.` : ''}
      태린이아빠의 ${k === 'over' ? "'해외 ETF 상대강도' 코드와 같은 계산입니다." : "'상대강도 코드(ETF)'와 같은 계산입니다. 원본 101개 가운데 상장이 끝난 두 개는 뺐습니다."}`)}</div>`;
  body.querySelectorAll('[data-el]').forEach(el => el.addEventListener('click', () => {
    EL.pick[k] = el.dataset.el;
    body.querySelectorAll('[data-el]').forEach(x => x.classList.toggle('on', x.dataset.el === EL.pick[k]));
  }));
  const mat = body.querySelector('.el-mat');
  mat.scrollLeft = mat.scrollWidth;                  // 좁은 화면은 최신 날짜(오른쪽 끝)부터
}
