// stock-detail.js — 종목 '잠깐 보기' 창 (전 페이지 공용: data-stock-open 위임 → openStockDetail)
// financials.js에서 분리 (2026-07-17). 12-22 사용자 결정 '상세 창과 종목 리포트 합치기 + 잠깐 보고 닫는 창':
// 예전 탭 다섯(종합·시장 데이터·재무제표·수급·증권사 의견)이 종목 리포트 탭과 겹쳐서 → 탭 없이 요약 한 장 + '종목 리포트'.
// 자세한 건 종목 리포트 한 곳(시장 데이터 탭에만 있던 종목 상태·일별 시세·회전율은 리포트로 옮김).
// 휴대폰 뒤로 가기 = 창 닫기(nav.js navBackPush). _sdSupply는 리포트 수급흐름 탭·기업 분석 검색 수급이 씀
// 12-22 2차(사용자 결정 '추천안대로'): 사업 내용·최근 소식·실적 전년 대비·투자노트 보유를 넣고, 카드 넷을 한 줄씩으로 줄임.
// 수급은 수급오실레이터 막대 + 수급 위치 가로바(원본이 칸 표 대신 쓰는 것)로
// 의존: config.js(sb·포맷터·escapeHtml류·flowGauge류), financials.js(finRiskBadges·_finFlowQ), flow-map.js(flowOscOf),
//       earnings-stage.js(_esChip), report*.js(_rpConsensusSummary·_rpPriceVolChart·_rpTtmRatios·_flowVerdictQ)

// data-stock-tab(누른 자리) → '종목 리포트' 단추가 여는 리포트 탭. 나머지(overview·market)는 기업현황
const SD_RP_TAB = { financial: '재무분석', supply: '수급흐름', opinion: '최근리포트' };
// 창 아래 '자세히' 칩 — 리포트의 그 탭으로 바로
const SD_RP_LINKS = ['기업현황', '재무분석', '수급흐름', '최근리포트', 'DART 분석'];

async function openStockDetail(code, name, initTab = 'overview') {
  recentStockAdd(code, name);   // 최근 본 종목(stock-search.js)
  const canRp = typeof canAccess !== 'function' || canAccess('report');
  const canEd = typeof canEdit === 'function' ? canEdit() : true;
  const jsCode = escJsStr(code || ''), jsName = escJsStr(name || '');
  const rpTab = SD_RP_TAB[initTab] || '기업현황';
  const had = document.getElementById('m-stock-detail');
  had?.remove();
  const modal = document.createElement('div');
  modal.id = 'm-stock-detail';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', `${name || code} 잠깐 보기`);
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:var(--z-modal-top);display:flex;align-items:center;justify-content:center;padding:12px;backdrop-filter:blur(3px)';

  modal.innerHTML = `
    <div class="modal-lg sd-peek">
      <div class="modal-lg-head">
        <div class="sd-head">
          <div class="sd-head-l">
            <div class="sd-head-n">
              <span class="sd-name">${escapeHtml(name)}</span>
              <span class="sd-code">${escapeHtml(code)}</span>
            </div>
            <div id="sd-sub-info" class="t-meta"></div>
          </div>
          <div id="sd-price-badge" class="sd-price"></div>
          <button class="modal-close" onclick="sdClose()" aria-label="닫기">×</button>
        </div>
        <div id="sd-prod" class="sd-prod"></div>
        ${canRp || canEd ? `<div class="sd-acts">
          ${canRp ? `<button type="button" class="btn btn-sm btn-primary" onclick="sdToReport('${jsCode}','${jsName}','${escJsStr(rpTab)}')">종목 리포트${_ICO.chev}</button>` : ''}
          ${canEd ? `<button type="button" id="sd-watch-btn" class="btn btn-sm" style="white-space:nowrap"
            onclick="window.sdToggleWatch('${jsCode}','${jsName}')" title="관심종목 추가/해제">관심 담기</button>` : ''}
        </div>` : ''}
      </div>
      <div id="sd-body" class="modal-lg-body">${loadingHTML()}</div>
    </div>`;

  modal.addEventListener('click', e => { if (e.target === modal) sdClose(); });
  // ESC 닫기 — 창이 다른 길(×·바깥·종목 리포트·뒤로 가기)로 없어졌으면 리스너만 정리
  document.addEventListener('keydown', function _sdEsc(e) {
    if (!document.body.contains(modal)) { document.removeEventListener('keydown', _sdEsc); return; }
    if (e.key === 'Escape') { document.removeEventListener('keydown', _sdEsc); sdClose(); }
  });
  document.body.appendChild(modal);
  if (!had && typeof navBackPush === 'function') navBackPush();   // 휴대폰 뒤로 가기가 앱을 닫지 않고 이 창을 닫게(창 하나에 한 칸)

  const wlP = canEd ? _sdCheckWatch(code) : null;   // 관심종목 등록 여부 → 단추 모양 + 투자노트 보유 줄
  await _sdPeek(document.getElementById('sd-body'), code, name,
    { canRp, wlP, flowFirst: initTab === 'supply' || SD_FLOW_FIRST.has(typeof A === 'object' ? A.page : '') });
}

/** 창 닫기 — ×·바깥·Esc는 창이 잡아 둔 뒤로 가기 한 칸도 지움. 뒤로 가기로 닫힐 땐(fromBack) 이미 지워짐 */
function sdClose(fromBack) {
  const m = document.getElementById('m-stock-detail');
  if (!m) return;
  m.remove();
  if (!fromBack && typeof navBackDrop === 'function') navBackDrop();
}

/** '종목 리포트'·'자세히' 칩 — 창을 닫고 리포트의 그 탭으로. 창이 잡은 뒤로 가기 칸은 리포트 '← 이전 화면'이 이어 씀 */
function sdToReport(code, name, tab) {
  document.getElementById('m-stock-detail')?.remove();
  openReportFor(code, name, tab, { reuseBack: true });
}

// ── 상세 모달 → 관심종목(워치리스트) 토글 ────────────────────────────────────
// 버튼 상태 반영: 'in'(등록됨, ✓) / 'out'(미등록, 관심 담기)
function _sdSetWatchBtn(state) {
  const btn = document.getElementById('sd-watch-btn');
  if (!btn) return;
  btn.disabled = false;
  if (state === 'in') {
    btn.textContent      = '✓ 관심';
    btn.style.color      = 'var(--tg)';
    btn.style.borderColor = 'var(--tg)';
    btn.onmouseover = function(){ this.style.borderColor = 'var(--red)'; };
    btn.onmouseout  = function(){ this.style.borderColor = 'var(--tg)';  };
    btn.title = '관심 해제';
  } else {
    btn.textContent      = '관심 담기';
    btn.style.color      = 'var(--text1)';
    btn.style.borderColor = 'var(--border)';
    btn.onmouseover = function(){ this.style.borderColor = 'var(--tg)';    };
    btn.onmouseout  = function(){ this.style.borderColor = 'var(--border)'; };
    btn.title = '관심종목에 추가';
  }
}

// 현재 등록 여부 조회 → 버튼 상태 반영 (창 열 때). 행을 돌려줘 잠깐 보기 '투자노트' 줄(현보유·매입가)이 같이 씀
async function _sdCheckWatch(code) {
  const bare = String(code).replace(/\.(KS|KQ)$/, '');
  try {
    const { data } = await sb.from('watchlist')
      .select('id,group_name,quantity,avg_price')
      .or(`stock_code.eq.${bare},stock_code.eq.${bare}.KS,stock_code.eq.${bare}.KQ`)
      .limit(1);
    const row = data?.[0] || null;
    _sdSetWatchBtn(row && row.group_name !== '청산' ? 'in' : 'out');   // 청산 기록만 남은 행은 표에 없음
    return row;
  } catch(e) { return null; /* 조회 실패 시 기본(관심 담기) 유지 */ }
}

// 토글: 미등록→추가('관심'), 등록→해제(단, 보유/노트 보호)
window.sdToggleWatch = async function(code, name) {
  if (typeof canEdit === 'function' && !canEdit()) {
    if (typeof toast === 'function') toast('권한이 없습니다.', 'error');
    return;
  }
  const bare = String(code).replace(/\.(KS|KQ)$/, '');
  try {
    const { data } = await sb.from('watchlist')
      .select('id,group_name,quantity,target_weight,cur_port,bucket,avg_price')
      .or(`stock_code.eq.${bare},stock_code.eq.${bare}.KS,stock_code.eq.${bare}.KQ`)
      .limit(1);
    const row = data && data[0];

    if (row && row.group_name === '청산') {
      // ── 청산 기록만 남은 행 → 투자노트 표로 다시 담기 ──
      const { error } = await sb.from('watchlist').update({ group_name: '관심', updated_at: new Date().toISOString() }).eq('id', row.id);
      if (error) throw error;
      _sdSetWatchBtn('in');
      if (typeof toast === 'function') toast('투자노트에 다시 담았습니다.', 'success');
    } else if (!row) {
      // ── 추가 ──
      const ind = document.getElementById('sd-sub-info')?.dataset.ind?.trim() || null;
      const { error } = await sb.from('watchlist').insert({
        stock_code: bare,
        corp_name:  name,
        industry:   ind || null,
        group_name: '관심',
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      _sdSetWatchBtn('in');
      if (typeof toast === 'function') toast('관심종목에 추가했습니다.', 'success');
    } else {
      // ── 해제 ── 보유 포지션은 거래기록 꼬임 방지 위해 차단
      const isPosition = row.group_name === '보유중' || (row.quantity && row.quantity > 0);
      if (isPosition) {
        if (typeof toast === 'function') toast('보유 종목입니다 — 투자노트에서 관리하세요. (여기서 해제 불가)', 'info');
        _sdSetWatchBtn('in');
        return;
      }
      // 투자노트 표에 넣은 값(목표비중·현재포트·묶음·매입가)이 있으면 실수 삭제 방지 위해 확인
      const hasNotes = row.target_weight != null || row.cur_port != null || row.bucket || row.avg_price;
      if (hasNotes && !(await askConfirm({ title: `${name}, 관심종목에서 뺄까요?`, text: '투자노트에 넣은 값(목표비중·묶음 등)도 함께 지워집니다.', ok: '빼기', danger: true }))) {
        _sdSetWatchBtn('in');
        return;
      }
      const { error } = await sb.from('watchlist').delete().eq('id', row.id);
      if (error) throw error;
      _sdSetWatchBtn('out');
      if (typeof toast === 'function') toast('관심종목에서 뺐습니다.', 'success');
    }
    // 워치리스트 화면이 떠 있으면 갱신
    if (typeof loadWatchlist === 'function' && document.getElementById('wl-body')) loadWatchlist();
  } catch(e) {
    console.error('[sdToggleWatch]', e);
    if (typeof toast === 'function') toast('처리 실패: ' + e.message, 'error');
  }
};

// ─────────────────────────────────────────
// 헬퍼
// ─────────────────────────────────────────
const _sdRow2 = (label, val, color='') =>
  `<div style="display:flex;justify-content:space-between;align-items:center;
    padding:5px 0;border-bottom:1px solid var(--border)">
    <span style="font-size:calc(12px*var(--m-sub));color:var(--text)">${label}</span>
    <span style="font-size:calc(13px*var(--m-body));font-weight:600;color:${color||'var(--text1)'}">${val}</span>
  </div>`;

const _sdSec = (title, content, accent='var(--tg)') =>
  `<div style="background:var(--bg3);border-radius:var(--radius);padding:14px 16px;
    border:1px solid var(--border);border-top:2px solid ${accent}">
    <div style="font-size:calc(11px*var(--m-label));font-weight:700;color:var(--text1);
      letter-spacing:.6px;margin-bottom:10px">${title}</div>
    ${content}
  </div>`;

const _sdNum = v => v != null ? v.toLocaleString() : '—';
const _sdCap = v => v != null ? fmtCap(v) : '—';
// 순매수 주식 수 — 만·억 단위로 줄임(부호 붙임)
const _sdQty = v => {
  const a = Math.abs(v), sg = v > 0 ? '+' : v < 0 ? '-' : '';
  const s = a >= 1e8 ? (a / 1e8).toFixed(1) + '억' : a >= 1e6 ? Math.round(a / 1e4).toLocaleString() + '만'
    : a >= 1e4 ? (a / 1e4).toFixed(1) + '만' : a.toLocaleString();
  return sg + s + '주';
};
// 부호 붙은 퍼센트(한국식 색: 빨강 + · 파랑 −). 1000% 넘으면 소수 버림(실적 국면 표와 같게)
const _sdSgn = v => v == null ? '<span class="sd-dim">—</span>'
  : `<span style="color:${chgColor(v)}">${v > 0 ? '+' : ''}${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(1)}%</span>`;

// ─────────────────────────────────────────
// 잠깐 보기 한 장 — 처음 보는 종목에서 먼저 알고 싶은 순서(12-22 2차):
// 무슨 회사(머리 사업 내용) → 경고 배지 → 핵심 지표 4칸 → 90일 주가 + 기간 수익률 한 줄 → 실적·증권사 한 줄씩 →
// 수급(수급오실레이터 막대·수급 위치 가로바·외국인/기관) → 최근 소식(공시·뉴스) → 투자노트 보유 → 리포트 탭 칩.
// 수급 화면에서 열면 수급을 실적 위로(SD_FLOW_FIRST). 숫자는 다른 화면과 같은 계산:
// 실적 = 실적 국면 표(earnings_stage, 전년 같은 분기 대비), 증권사 = _rpConsensusSummary, ROE = _rpTtmRatios,
// 수급 = 판정 행(_flowVerdictQ — 기업 분석 표와 같은 값) + 오실레이터 그림(flow-map.js flowOscOf, 판정 기준일까지)
// ─────────────────────────────────────────
const SD_FLOW_FIRST = new Set(['sectorosc', 'flowrank', 'activeetf', 'etfshares']);   // 하단 탭 '수급' 네 화면
const SD_NEWS_N = 3;   // 최근 소식 줄 수

async function _sdPeek(body, code, name, opt = {}) {
  if (!body) return;
  const { canRp, wlP, flowFirst } = opt;
  try {
    const ciP = sb.from('companies').select('industry,sub_industry,market,product,corp_code')
      .or(`code.eq.${code},code.eq.${code}.KS,code.eq.${code}.KQ`).limit(1).maybeSingle();
    const fvP = typeof _flowVerdictQ === 'function' ? _flowVerdictQ(code).then(r => r.data).catch(() => null) : Promise.resolve(null);
    const [{ data: ci }, { data: md }, { data: fins }, { data: opinions }, { data: hist }, fv, { data: es }, news, wl, tv] = await Promise.all([
      ciP,
      sb.from('market_data').select('*').eq('stock_code', code)
        .order('base_date', { ascending: false }).limit(1).maybeSingle(),
      loadFinPreferred(code, 'bsns_year,quarter,revenue,operating_profit,net_income,operating_margin,roe,debt_ratio,total_assets,total_equity', { limit: 8 }),
      sb.from('analyst_opinions').select('firm_name,opinion,opinion_code,target_price,gap_rate,opinion_date')
        .eq('stock_code', code).order('opinion_date', { ascending: false }).limit(100),
      // 90일 주가 그림 + 외국인·기관 누적 + 수급오실레이터(시세 보관 120일 = 거래일 약 83개라 90행이면 다 들어옴)
      sb.from('market_data').select('base_date,price,price_change_rate,volume,market_cap,foreign_net_buy,institution_net_buy,week_return,month_return,quarter_return,year_return')
        .eq('stock_code', code).order('base_date', { ascending: false }).limit(90),
      fvP,
      sb.from('earnings_stage').select('period,stage,prev_stage,sales_yoy,op_yoy,revenue,op')
        .eq('stock_code', code).order('period', { ascending: false }).limit(1).maybeSingle(),
      ciP.then(({ data }) => _sdNewsQ(code, data?.corp_code)).catch(() => []),   // 공시는 corp_code로 찾음
      wlP || null,
      typeof frTvLines === 'function' ? frTvLines(code, fvP.then(v => v?.base_date)).catch(() => null) : null,   // 거래대금 변화 네 칸
    ]);
    if (!document.body.contains(body)) return;   // 받는 사이 창을 닫았거나 다른 종목을 열었음

    // 머리: 업종·소분류·시장 / 사업 내용 / 현재가
    const si = document.getElementById('sd-sub-info');
    if (si && ci) {
      si.textContent = [ci.industry, ci.sub_industry, ci.market].filter(Boolean).join(' · ');
      si.dataset.ind = ci.industry || '';   // 관심 담을 때 업종(sdToggleWatch)
    }
    const pd = document.getElementById('sd-prod');
    const prod = String(ci?.product || '').trim();
    if (pd && prod && prod !== '-') pd.textContent = prod;   // 금융지주 등은 '-'로 들어 있음
    const r = md || {};
    const pb = document.getElementById('sd-price-badge');
    if (pb && r.price) {
      const cc = chgColor(r.price_change_rate);
      pb.innerHTML = `<div class="sd-price-v">${numU(r.price.toLocaleString() + '원')}</div>`
        + `<div class="sd-price-c"><span style="color:${cc};font-weight:700">${chgStr(r.price_change_rate)}</span>`
        + (r.price_change != null ? ` <span style="color:${cc}">${r.price_change > 0 ? '+' : ''}${r.price_change.toLocaleString()}원</span>` : '')
        + ` <span class="t-meta">${escapeHtml((r.base_date || '').slice(5))}</span></div>`;
    }
    if (!md) {
      body.innerHTML = `<div class="sd-empty">시세 데이터 없음</div>${_sdMoreLinks(code, name, canRp)}`;
      return;
    }

    const ttm = typeof _rpTtmRatios === 'function' ? _rpTtmRatios(fins || []) : {};
    const cs  = _rpConsensusSummary(opinions || [], r.price);
    // 그림 끝을 판정 기준일에 맞춤 — 판정(평일 18:50) 전 저녁엔 오늘 수급이 먼저 들어와 하루 어긋남
    const osc = typeof flowOscOf === 'function' ? flowOscOf(hist || [], fv?.base_date, fv?.flow_gauge) : null;

    // 경고(기업 분석 표 '경고' 칸과 같은 배지) · 신고가
    const chips = [typeof finRiskBadges === 'function' ? finRiskBadges(r) : ''];
    if (r.hgpr_cls) chips.push(`<span class="sd-tag" style="color:${/저/.test(r.hgpr_cls) ? 'var(--down)' : 'var(--up)'}">${escapeHtml(r.hgpr_cls)}</span>`);
    const chipHTML = chips.filter(Boolean).join(' ');

    const blocks = { lines: _sdLines(es, fins, cs), flow: _sdFlow(fv, osc, hist, r, tv) };
    body.innerHTML = `
      ${chipHTML ? `<div class="sd-tags">${chipHTML}</div>` : ''}
      <div class="sd-kpis">
        ${[
          ['시가총액', fmtCapS(r.market_cap), _sdCap(r.market_cap)],
          ['PER', r.per ? r.per.toFixed(1) + '배' : '—'],
          ['PBR', r.pbr ? r.pbr.toFixed(2) + '배' : '—'],
          ['ROE', ttm?.roe != null ? ttm.roe.toFixed(1) + '%' : '—', '최근 4분기'],
        ].map(([k, v, tip]) => `<div class="sd-kpi"${tip ? ` title="${escAttr(tip)}"` : ''}><div class="sd-kpi-k">${k}</div><div class="sd-kpi-v">${numU(v)}</div></div>`).join('')}
      </div>
      <div class="sd-chart">
        ${typeof _rpPriceVolChart === 'function' ? _rpPriceVolChart(hist || [], 'sd-pv-fill') : ''}
        ${_sdRets(hist)}
      </div>
      ${(flowFirst ? ['flow', 'lines'] : ['lines', 'flow']).map(k => blocks[k]).join('')}
      ${_sdNewsHTML(news)}
      ${_sdHold(wl, r.price)}
      ${_sdMoreLinks(code, name, canRp)}`;
  } catch (e) {
    body.innerHTML = `<div class="sd-empty" style="color:var(--red)">불러오지 못했습니다: ${escapeHtml(e.message || String(e))}</div>`;
  }
}

/** 90일 그림 아래 기간 수익률 한 줄 — 수익률이 적힌 가장 최근 행(장중 오늘 행은 수익률 계산 전일 수 있음) */
function _sdRets(hist) {
  const r = (hist || []).find(h => h.week_return != null || h.month_return != null);
  if (!r) return '';
  const it = [['1주', r.week_return], ['1달', r.month_return], ['3달', r.quarter_return], ['1년', r.year_return]];
  return `<div class="sd-rets">${it.map(([k, v]) => `<span>${k} <b>${_sdSgn(v)}</b></span>`).join('')}</div>`;
}

/** 실적·증권사 한 줄씩. 실적은 실적 국면 표(전년 같은 분기 대비 — 전 분기 대비는 계절 영향으로 틀어짐)가
 *  재무 최신 분기만큼 새로우면 그것, 아니면 재무 최신 분기 금액만 */
function _sdLines(es, fins, cs) {
  const lf = fins?.[0];
  const lfP = lf ? `${lf.bsns_year}${lf.quarter}` : '';
  const qLbl = p => p ? `${p.slice(0, 4)} ${p.slice(4)}` : '';   // '2026Q3' → '2026 Q3'
  const amt = v => v == null ? '—' : `<span style="color:${chgColor(v)}">${fmtCap(v)}</span>`;
  let earn = '';
  if (es && es.period && (!lfP || es.period >= lfP)) {
    const rev = es.revenue != null ? es.revenue * 1e8 : null, op = es.op != null ? es.op * 1e8 : null;   // 표는 억 원
    const mg = rev > 0 && op != null ? op / rev * 100 : null;
    const opIn = [es.op_yoy != null ? `전년 ${_sdSgn(es.op_yoy)}` : '', mg != null ? `이익률 ${mg.toFixed(1)}%` : ''].filter(Boolean).join(', ');
    earn = `${qLbl(es.period)} · 매출 ${rev != null ? fmtCap(rev) : '—'}${es.sales_yoy != null ? ` (전년 ${_sdSgn(es.sales_yoy)})` : ''}`
      + ` · 영업이익 ${amt(op)}${opIn ? ` (${opIn})` : ''}`
      + (es.stage && typeof _esChip === 'function'
        ? ` · 실적 국면 ${_esChip(es.stage, `${es.period}${es.prev_stage ? ' · 전 분기 ' + es.prev_stage : ''} — 실적 국면 화면과 같은 판정`)}` : '');
  } else if (lf) {
    const mg = lf.revenue > 0 && lf.operating_profit != null ? lf.operating_profit / lf.revenue * 100 : null;
    earn = `${qLbl(lfP)} · 매출 ${lf.revenue != null ? fmtCap(lf.revenue) : '—'} · 영업이익 ${amt(lf.operating_profit)}${mg != null ? ` (이익률 ${mg.toFixed(1)}%)` : ''}`;
  }
  const cons = cs?.avgTp
    ? `목표가 ${cs.avgTp.toLocaleString()}원${cs.upside != null ? ` (현재가 대비 ${_sdSgn(cs.upside)})` : ''} · 최근 3개월 ${cs.items.length}곳 중 매수 ${cs.buy}곳`
    : '<span class="sd-dim">최근 3개월 의견 없음</span>';
  return `<div class="sd-rows">
    ${earn ? `<span class="sd-k">실적</span><span class="sd-v">${earn}</span>` : ''}
    <span class="sd-k">증권사</span><span class="sd-v">${cons}</span>
  </div>`;
}

/** 수급 — 단계·빈집·주도 업종·태린 후보(판정 행, 기업 분석 표·리포트와 같은 값) · 수급오실레이터 값과 막대(최근 3달) ·
 *  수급 위치 가로바(원본 「1400종목 수급오실레이터 퍼센타일」) · 거래대금 변화 네 칸(tv = frTvLines, 시가총액 상위 700종목) ·
 *  외국인·기관 순매수(주)와 외국인 보유 */
function _sdFlow(fv, osc, hist, r, tv = null) {
  const g   = fv?.flow_gauge || osc?.gauge || null;
  const gg  = g && typeof flowGauge === 'function' ? flowGauge(g) : null;
  const pos = g && typeof flowPos === 'function' ? flowPos(g) : null;
  const fq  = fv && typeof _finFlowQ === 'function' ? _finFlowQ(fv) : null;
  const te  = fv?.lead_flags && typeof taerinEval === 'function' ? taerinEval(fv.flow_gauge, fv.lead_flags, fv.flow_pctl) : null;
  const tags = [
    fq && fq.label !== '차있음' ? `<span class="sd-tag sd-tag-b" title="수급 위치 P25 미만">${escapeHtml(fq.label)}</span>` : '',
    fv?.lead_flags?.lead ? '<span class="sd-tag sd-tag-b" title="소속 업종(WICS 중분류)이 주도 업종">주도 업종</span>' : '',
    te?.label ? `<span class="sd-tag sd-tag-b" title="태린이아빠 매수 후보 조건(기업 분석 표와 같은 판정)">태린 후보 ${escapeHtml(te.label)}</span>` : '',
  ].filter(Boolean).join('');

  // 오실레이터 값 — 그림과 같은 값(그림이 없으면 판정 행 값). 방향은 원저자가 보는 것: 0선을 넘었나·전날보다 올랐나
  const cur = osc ? osc.cur : g?.cur, prev = osc ? osc.prev : g?.prev;
  let oscLine = '';
  if (cur != null && typeof flowOscFmt === 'function') {
    const turn = prev == null ? '' : prev < 0 && cur >= 0 ? '0선 위로 올라섬' : prev >= 0 && cur < 0 ? '0선 아래로 내려감'
      : cur > prev ? '전날보다 오름' : cur < prev ? '전날보다 내림' : '전날과 같음';
    oscLine = `<div class="sd-osc-v">수급오실레이터 <b style="color:${chgColor(cur)}">${flowOscFmt(cur)}</b>`
      + (prev != null ? ` <span class="t-meta sd-osc-m">전날 ${flowOscFmt(prev)} · ${turn}</span>` : '') + '</div>';
  }

  // 외국인·기관 누적 — 수급이 적힌 날만(장중 오늘 행은 아직 비어 있어 하루가 빠지던 것)
  const net = (days, k) => {
    const sl = (hist || []).filter(h => h[k] != null).slice(0, days);
    if (sl.length < days) return '<span class="sd-dim">—</span>';
    const s = sl.reduce((a, h) => a + h[k], 0);
    return `<span style="color:${chgColor(s)}">${_sdQty(s)}</span>`;
  };
  return `<div class="sd-flow">
    <div class="sd-flow-h">
      <span class="sd-flow-t">수급</span>
      ${gg ? `<b style="${flowStageCss(gg)}" title="${escAttr(typeof flowGaugeTip === 'function' ? flowGaugeTip(g, gg) : gg.tip || '')}">${escapeHtml(gg.label)}</b>` : ''}
      ${tags}
      ${fv?.base_date ? `<span class="t-meta sd-flow-d">판정 ${escapeHtml(fv.base_date.slice(5))}</span>` : ''}
    </div>
    ${oscLine}
    ${osc ? _sdOscBars(osc.ser) : ''}
    ${pos ? `<div class="sd-pos">${flowPosBlock(pos)}</div>` : ''}
    ${!gg && !osc ? '<div class="sd-none">수급 판정 없음(수급 수집 대상 밖이거나 이력 부족)</div>' : ''}
    <div class="sd-flow-n">
      ${tv ? `<span class="sd-k" title="${escAttr(tv.tvTip)}">거래대금</span><span>${tv.tv}</span>` : ''}
      ${tv?.buy ? `<span class="sd-k" title="${escAttr(tv.buyTip)}">연기금·사모·투신</span><span>${tv.buy}</span>` : ''}
      <span class="sd-k">외국인</span><span>5일 ${net(5, 'foreign_net_buy')} · 20일 ${net(20, 'foreign_net_buy')}${r.foreign_hold_rate != null ? ` · 보유 ${r.foreign_hold_rate.toFixed(1)}%` : ''}</span>
      <span class="sd-k">기관</span><span>5일 ${net(5, 'institution_net_buy')} · 20일 ${net(20, 'institution_net_buy')}</span>
    </div>
  </div>`;
}

/** 수급오실레이터 막대(최근 3달) — 0선 위 빨강·아래 파랑(한국식), 마지막 막대만 진하게. 막대에 손을 대면 날짜·값 */
function _sdOscBars(ser) {
  if (!ser?.length) return '';
  const n = ser.length, step = 6, W = n * step, H = 56;
  const vs = ser.map(o => o.v);
  const hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), span = (hi - lo) || 1;
  const Y = v => (hi - v) / span * H;
  const y0 = Y(0);
  const bars = ser.map((o, i) => {
    const y = Y(o.v), top = Math.min(y, y0), h = Math.max(1, Math.abs(y - y0));
    return `<rect x="${i * step + 1}" y="${top.toFixed(1)}" width="${step - 2}" height="${h.toFixed(1)}" fill="${chgColor(o.v)}" opacity="${i === n - 1 ? 1 : 0.55}"><title>${o.d.slice(5)} ${flowOscFmt(o.v)}</title></rect>`;
  }).join('');
  const last = ser[n - 1];
  return `<div class="sd-osc">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${escAttr(`수급오실레이터 막대 ${ser[0].d}~${last.d}, 마지막 ${flowOscFmt(last.v)}`)}" class="sd-osc-svg">
      ${bars}
      <line x1="0" y1="${y0.toFixed(1)}" x2="${W}" y2="${y0.toFixed(1)}" stroke="var(--text3)" stroke-width="1" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="sd-osc-x"><span>${escapeHtml(ser[0].d.slice(5))}</span><span>최근 ${n}거래일 · 0선 점선</span><span>${escapeHtml(last.d.slice(5))}</span></div>
  </div>`;
}

/** 최근 소식 원자료 — 공시(daily_disclosures, 매일 18:30 저장)·뉴스(daily_news) 섞어 최근 것부터 SD_NEWS_N개.
 *  공시는 접수일만 있어 같은 날이면 공시 먼저. 제목 앞부분이 같은 뉴스(여러 언론사 같은 기사)는 하나만 */
async function _sdNewsQ(code, corpCode) {
  const [{ data: disc }, { data: news }] = await Promise.all([
    corpCode ? sb.from('daily_disclosures').select('report_nm,rcept_no,rcept_dt').eq('corp_code', corpCode)
      .order('rcept_dt', { ascending: false }).limit(SD_NEWS_N) : { data: [] },
    sb.from('daily_news').select('title,link,source,published_at').eq('stock_code', code)
      .order('published_at', { ascending: false }).limit(SD_NEWS_N * 3),
  ]);
  const items = [];
  for (const d of disc || []) {
    const dt = String(d.rcept_dt || '');
    if (dt.length < 8) continue;
    items.push({ day: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`, k: 0, ts: '', t: String(d.report_nm || '').trim(), tag: '공시', tip: '금감원 공시 원문',
      url: d.rcept_no ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(d.rcept_no)}` : '' });
  }
  const seen = new Set();
  for (const nw of news || []) {
    const key = String(nw.title || '').replace(/[^0-9A-Za-z가-힣]/g, '').slice(0, 14);
    if (!key || !nw.published_at || seen.has(key)) continue;
    seen.add(key);
    const kst = new Date(new Date(nw.published_at).getTime() + 9 * 3600e3).toISOString();
    items.push({ day: kst.slice(0, 10), k: 1, ts: nw.published_at, t: nw.title, tag: '뉴스', tip: nw.source || '', url: nw.link || '' });
  }
  items.sort((a, b) => b.day.localeCompare(a.day) || a.k - b.k || b.ts.localeCompare(a.ts));
  return items.slice(0, SD_NEWS_N);
}

function _sdNewsHTML(items) {
  if (!items?.length) return '';
  return `<div class="sd-news"><div class="sd-news-t">최근 소식</div>${items.map(it => {
    const u = safeUrl(it.url), t = escapeHtml(it.t);
    return `<div class="sd-news-i"><span class="sd-news-d">${escapeHtml(it.day.slice(5))}</span><span class="sd-news-k">${it.tag}</span>`
      + (u ? `<a href="${escAttr(u)}" target="_blank" rel="noopener" title="${escAttr(it.tip)}">${t}</a>` : `<span>${t}</span>`) + '</div>';
  }).join('')}</div>`;
}

/** 투자노트 보유 줄 — 편집자이고 현보유가 있을 때만(투자노트 표의 현보유·매입가). 손익 색은 한국식(빨강 = 이익) */
function _sdHold(wl, price) {
  const q = Number(wl?.quantity) || 0;
  if (!wl || wl.group_name === '청산' || q <= 0) return '';
  const avg = Number(wl.avg_price) || 0;
  const pl  = avg > 0 && price ? (price - avg) / avg * 100 : null;
  const amt = avg > 0 && price ? (price - avg) * q : null;
  return `<div class="sd-rows sd-hold"><span class="sd-k">투자노트</span><span class="sd-v">보유 ${q.toLocaleString()}주`
    + (avg > 0 ? ` · 매입가 ${Math.round(avg).toLocaleString()}원` : '')
    + (pl != null ? ` · 손익 <b>${_sdSgn(pl)}</b> <span style="color:${chgColor(amt)}">(${fmtWon(amt, true)})</span>` : '')
    + '</span></div>';
}

/** 창 맨 아래 '자세히' — 종목 리포트의 그 탭으로(리포트를 못 여는 권한이면 없음) */
function _sdMoreLinks(code, name, canRp) {
  if (!canRp) return '';
  const c = escJsStr(code || ''), n = escJsStr(name || '');
  return `<div class="sd-more"><span class="sd-more-k">종목 리포트에서 자세히</span>
    ${SD_RP_LINKS.map(t => `<button type="button" class="chip" onclick="sdToReport('${c}','${n}','${escJsStr(t)}')">${t}</button>`).join('')}
  </div>`;
}

// ─────────────────────────────────────────
// 외국인·기관·프로그램 수급 상세 — 종목 리포트 수급흐름 탭·기업 분석 검색 수급(report.js rpFlowCardsFill)이 씀
// (예전 상세 창 수급 탭. 12-22 창이 잠깐 보기 한 장이 된 뒤에도 여기 둠)
// ─────────────────────────────────────────
async function _sdSupply(body, code, name) {
  try {
    const { data: hist } = await sb.from('market_data')
      .select('base_date,price,price_change_rate,foreign_net_buy,institution_net_buy,foreign_hold_rate,foreign_hold_qty,program_net_buy,short_sell_qty,loan_balance_rate,volume,trading_value')
      .eq('stock_code', code)
      .order('base_date', { ascending:false }).limit(30);

    const { data: latest } = await sb.from('market_data')
      .select('foreign_hold_rate,foreign_hold_qty,foreign_net_buy,institution_net_buy,program_net_buy,short_sell_qty,loan_balance_rate,volume,trading_value,listing_shares')
      .eq('stock_code', code)
      .order('base_date',{ascending:false}).limit(1).maybeSingle();

    const r = latest || {};
    const rows = (hist||[]).slice().reverse();

    // 외국인·기관 누적 (최근 5일/10일/20일)
    const fNet = (days, k = 'foreign_net_buy') => {
      const sl = rows.slice(-days);
      const sum = sl.reduce((a,h)=>a+(h[k]||0),0);
      return `<span style="color:${chgColor(sum)}">${sum>=0?'+':''}${sum.toLocaleString()}</span>`;
    };
    const iNet = days => fNet(days, 'institution_net_buy');
    const netCell = v => `<td style="text-align:right;color:${chgColor(v||0)}">${v!=null?v.toLocaleString():'—'}</td>`;

    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-bottom:16px">
        ${_sdSec('외국인 수급', `
          ${_sdRow2('보유율', r.foreign_hold_rate!=null?r.foreign_hold_rate.toFixed(2)+'%':'—')}
          ${_sdRow2('보유수량', r.foreign_hold_qty!=null?_sdNum(r.foreign_hold_qty)+'주':'—')}
          ${_sdRow2('당일 순매수', r.foreign_net_buy!=null?`<span style="color:${chgColor(r.foreign_net_buy||0)}">
            ${r.foreign_net_buy.toLocaleString()}주</span>`:'—')}
          ${_sdRow2('5일 누적', fNet(5)+'주')}
          ${_sdRow2('10일 누적', fNet(10)+'주')}
          ${_sdRow2('20일 누적', fNet(20)+'주')}
        `, 'var(--tg)')}
        ${_sdSec('기관 수급', `
          ${_sdRow2('당일 순매수', r.institution_net_buy!=null?`<span style="color:${chgColor(r.institution_net_buy||0)}">
            ${r.institution_net_buy.toLocaleString()}주</span>`:'—')}
          ${_sdRow2('5일 누적', iNet(5)+'주')}
          ${_sdRow2('10일 누적', iNet(10)+'주')}
          ${_sdRow2('20일 누적', iNet(20)+'주')}
        `, '#fb6340')}
        ${_sdSec('프로그램 · 공매도', `
          ${_sdRow2('프로그램 순매수', r.program_net_buy!=null?`<span style="color:${chgColor(r.program_net_buy||0)}">
            ${_sdNum(r.program_net_buy)}주</span>`:'—')}
          ${_sdRow2('공매도 체결수량', r.short_sell_qty!=null?_sdNum(r.short_sell_qty)+'주':'—')}
          ${_sdRow2('융자잔고율', r.loan_balance_rate!=null?r.loan_balance_rate.toFixed(2)+'%':'—')}
        `, 'var(--yellow)')}
        ${_sdSec('거래 강도', `
          ${_sdRow2('거래량', _sdNum(r.volume))}
          ${_sdRow2('거래대금', _sdCap(r.trading_value))}
          ${_sdRow2('상장주수', r.listing_shares?_sdNum(r.listing_shares)+'주':'—')}
          ${r.listing_shares&&r.volume?_sdRow2('일 회전율', (r.volume/r.listing_shares*100).toFixed(3)+'%'):''}
        `, 'var(--green)')}
      </div>
      <div style="font-size:calc(11px*var(--m-label));font-weight:700;color:var(--text1);letter-spacing:.6px;margin-bottom:8px">최근 30일 수급 추이</div>
      <div class="table-wrap"><table>
        <thead><tr>
          <th>기준일</th><th style="text-align:right">종가</th><th style="text-align:right">등락률</th>
          <th style="text-align:right">외국인순매수</th><th style="text-align:right">기관순매수</th><th style="text-align:right">외국인보유율</th>
          <th style="text-align:right">프로그램순매수</th><th style="text-align:right">공매도</th>
          <th style="text-align:right">융자잔고율</th>
        </tr></thead>
        <tbody>${rows.slice().reverse().map(h=>{
          const hc = h.price_change_rate;
          return `<tr>
            <td class="t-meta">${h.base_date}</td>
            <td style="text-align:right;font-weight:600">${fmtPrice(h.price)}</td>
            <td style="text-align:right;color:${chgColor(hc)};font-weight:600">${chgStr(hc)}</td>
            ${netCell(h.foreign_net_buy)}${netCell(h.institution_net_buy)}
            <td style="text-align:right">${h.foreign_hold_rate!=null?h.foreign_hold_rate.toFixed(1)+'%':'—'}</td>
            <td style="text-align:right;color:${chgColor(h.program_net_buy||0)}">
              ${h.program_net_buy!=null?h.program_net_buy.toLocaleString():'—'}
            </td>
            <td style="text-align:right;color:var(--text1)">${h.short_sell_qty!=null?h.short_sell_qty.toLocaleString():'—'}</td>
            <td style="text-align:right;color:var(--text1)">${h.loan_balance_rate!=null?h.loan_balance_rate.toFixed(2)+'%':'—'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;
  } catch(e) { body.innerHTML=`<div style="color:var(--red);padding:20px">오류: ${e.message}</div>`; }
}
