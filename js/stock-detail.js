// stock-detail.js — 종목 '잠깐 보기' 창 (전 페이지 공용: data-stock-open 위임 → openStockDetail)
// financials.js에서 분리 (2026-07-17). 12-22 사용자 결정 '상세 창과 종목 리포트 합치기 + 잠깐 보고 닫는 창':
// 예전 탭 다섯(종합·시장 데이터·재무제표·수급·증권사 의견)이 종목 리포트 탭과 겹쳐서 → 탭 없이 요약 한 장 + '종목 리포트'.
// 자세한 건 종목 리포트 한 곳(시장 데이터 탭에만 있던 종목 상태·일별 시세·회전율은 리포트로 옮김).
// 휴대폰 뒤로 가기 = 창 닫기(nav.js navBackPush). _sdSupply는 리포트 수급흐름 탭·기업 분석 검색 수급이 씀
// 의존: config.js(sb·포맷터·escapeHtml류), financials.js(finRiskBadges·_finFlowQ), report*.js(_rpConsensusSummary·_rpPriceVolChart·_rpTtmRatios·_flowVerdictQ)

// data-stock-tab(누른 자리) → '종목 리포트' 단추가 여는 리포트 탭. 나머지(overview·market)는 기업현황
const SD_RP_TAB = { financial: '재무분석', supply: '수급흐름', opinion: '최근리포트' };
// 창 아래 '자세히' 칩 — 리포트의 그 탭으로 바로
const SD_RP_LINKS = ['기업현황', '재무분석', '수급흐름', '최근리포트', 'DART 분석'];

async function openStockDetail(code, name, initTab = 'overview') {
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
        ${canRp || canEd ? `<div class="sd-acts">
          ${canRp ? `<button type="button" class="btn btn-sm btn-primary" onclick="sdToReport('${jsCode}','${jsName}','${escJsStr(rpTab)}')">종목 리포트${_ICO.chev}</button>` : ''}
          ${canEd ? `<button type="button" id="sd-watch-btn" class="btn btn-sm" style="white-space:nowrap"
            onclick="window.sdToggleWatch('${jsCode}','${jsName}')" title="관심종목 추가/해제">⭐ 관심</button>` : ''}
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

  if (canEd) _sdCheckWatch(code);   // 관심종목 등록 여부 → 단추 모양
  await _sdPeek(document.getElementById('sd-body'), code, name, canRp);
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
// 버튼 상태 반영: 'in'(등록됨, ✓) / 'out'(미등록, ⭐)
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
    btn.textContent      = '⭐ 관심';
    btn.style.color      = 'var(--text1)';
    btn.style.borderColor = 'var(--border)';
    btn.onmouseover = function(){ this.style.borderColor = 'var(--tg)';    };
    btn.onmouseout  = function(){ this.style.borderColor = 'var(--border)'; };
    btn.title = '관심종목에 추가';
  }
}

// 현재 등록 여부 조회 → 버튼 상태 반영 (모달 오픈 시)
async function _sdCheckWatch(code) {
  const bare = String(code).replace(/\.(KS|KQ)$/, '');
  try {
    const { data } = await sb.from('watchlist')
      .select('id,group_name')
      .or(`stock_code.eq.${bare},stock_code.eq.${bare}.KS,stock_code.eq.${bare}.KQ`)
      .limit(1);
    _sdSetWatchBtn(data && data.length && data[0].group_name !== '청산' ? 'in' : 'out');   // 청산 기록만 남은 행은 표에 없음
  } catch(e) { /* 조회 실패 시 기본(⭐) 유지 */ }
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
      if (typeof toast === 'function') toast('⭐ 투자노트에 다시 담았습니다.', 'success');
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
      if (typeof toast === 'function') toast('⭐ 관심종목에 추가했습니다.', 'success');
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
      if (hasNotes && !confirm(`'${name}'의 투자노트 입력값(목표비중·묶음 등)이 함께 삭제됩니다. 관심에서 제거할까요?`)) {
        _sdSetWatchBtn('in');
        return;
      }
      const { error } = await sb.from('watchlist').delete().eq('id', row.id);
      if (error) throw error;
      _sdSetWatchBtn('out');
      if (typeof toast === 'function') toast('관심종목에서 제거했습니다.', 'success');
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

const _sdPct = v => v != null ? v.toFixed(1)+'%' : '—';
const _sdNum = v => v != null ? v.toLocaleString() : '—';
const _sdCap = v => v != null ? fmtCap(v) : '—';
const _sdWon = fmtPrice;  // config.js 전역 헬퍼 — 동일 동작

function _sdW52bar(r) {
  const hi = r.w52_high||0, lo = r.w52_low||0, cur = r.price||0;
  const pct = hi>lo ? Math.round((cur-lo)/(hi-lo)*100) : 50;
  const c = pct>=80?'var(--red)':pct<=20?'var(--blue)':'var(--tg)';
  return `
    <div style="margin:8px 0 4px">
      <div style="display:flex;justify-content:space-between;font-size:calc(11px*var(--m-label));color:var(--text1);margin-bottom:4px">
        <span>저 ${_sdWon(lo)}</span>
        <span style="color:${c};font-weight:700">현재 ${pct}%</span>
        <span>고 ${_sdWon(hi)}</span>
      </div>
      <div style="height:5px;background:var(--border);border-radius:var(--radius-tag);position:relative">
        <div style="position:absolute;left:0;width:${pct}%;height:100%;
          background:${c};border-radius:var(--radius-tag);opacity:.5"></div>
        <div style="position:absolute;left:${pct}%;transform:translateX(-50%);
          width:11px;height:11px;background:${c};border:2px solid var(--bg2);
          border-radius:50%;top:-3px"></div>
      </div>
    </div>`;
}

// ─────────────────────────────────────────
// 잠깐 보기 한 장 — 경고 배지 · 핵심 지표 · 90일 주가 · 가격·실적·컨센서스·수급 카드 · 리포트 탭 칩
// 숫자는 종목 리포트와 같은 계산(컨센서스 _rpConsensusSummary, ROE 최근 4분기 _rpTtmRatios, 수익률 market_data)
// ─────────────────────────────────────────
async function _sdPeek(body, code, name, canRp) {
  if (!body) return;
  try {
    const [{ data: ci }, { data: md }, { data: fins }, { data: opinions }, { data: hist }, fv] = await Promise.all([
      sb.from('companies').select('industry,sub_industry,market')
        .or(`code.eq.${code},code.eq.${code}.KS,code.eq.${code}.KQ`).limit(1).maybeSingle(),
      sb.from('market_data').select('*').eq('stock_code', code)
        .order('base_date', { ascending: false }).limit(1).maybeSingle(),
      loadFinPreferred(code, 'bsns_year,quarter,revenue,operating_profit,net_income,operating_margin,roe,debt_ratio,total_assets,total_equity', { limit: 8 }),
      sb.from('analyst_opinions').select('firm_name,opinion,opinion_code,target_price,gap_rate,opinion_date')
        .eq('stock_code', code).order('opinion_date', { ascending: false }).limit(100),
      sb.from('market_data').select('base_date,price,price_change_rate,volume,foreign_net_buy,institution_net_buy')
        .eq('stock_code', code).order('base_date', { ascending: false }).limit(90),
      typeof _flowVerdictQ === 'function' ? _flowVerdictQ(code).then(r => r.data).catch(() => null) : null,
    ]);
    if (!document.body.contains(body)) return;   // 받는 사이 창을 닫았거나 다른 종목을 열었음

    // 머리: 업종·소분류·시장 / 현재가
    const si = document.getElementById('sd-sub-info');
    if (si && ci) {
      si.textContent = [ci.industry, ci.sub_industry, ci.market].filter(Boolean).join(' · ');
      si.dataset.ind = ci.industry || '';   // 관심 담을 때 업종(sdToggleWatch)
    }
    const r = md || {};
    const pb = document.getElementById('sd-price-badge');
    if (pb && r.price) {
      const cc = chgColor(r.price_change_rate);
      pb.innerHTML = `<div class="sd-price-v">${r.price.toLocaleString()}원</div>`
        + `<div class="sd-price-c"><span style="color:${cc};font-weight:700">${chgStr(r.price_change_rate)}</span>`
        + (r.price_change != null ? ` <span style="color:${cc}">${r.price_change > 0 ? '+' : ''}${r.price_change.toLocaleString()}원</span>` : '')
        + ` <span class="t-meta">${escapeHtml((r.base_date || '').slice(5))}</span></div>`;
    }
    if (!md) {
      body.innerHTML = `<div class="sd-empty">시세 데이터 없음</div>${_sdMoreLinks(code, name, canRp)}`;
      return;
    }

    const lf = fins?.[0] || {}, pf = fins?.[1] || {};
    const ttm = typeof _rpTtmRatios === 'function' ? _rpTtmRatios(fins || []) : {};
    const cs = _rpConsensusSummary(opinions || [], r.price);
    const qoqOp = lf.operating_profit != null && pf.operating_profit ? (lf.operating_profit - pf.operating_profit) / Math.abs(pf.operating_profit) * 100 : null;
    const sign = v => v == null ? '—' : `<span style="color:${chgColor(v)}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
    const sec  = (t, c) => _sdSec(t, c, 'var(--border2)');   // 카드 위 띠는 무채색(색은 뜻에만 — 12-17 규약)
    const won  = v => v == null ? '—' : `<span style="color:${chgColor(v)}">${_sdCap(v)}</span>`;

    // 경고(기업 분석 표 '경고' 칸과 같은 배지) · 신고가
    const chips = [typeof finRiskBadges === 'function' ? finRiskBadges(r) : ''];
    if (r.hgpr_cls) chips.push(`<span class="sd-tag" style="color:${/저/.test(r.hgpr_cls) ? 'var(--down)' : 'var(--up)'}">${escapeHtml(r.hgpr_cls)}</span>`);
    const chipHTML = chips.filter(Boolean).join(' ');

    // 수급 — 판정(기업 분석 표·리포트 수급흐름과 같은 칸) + 외국인·기관 누적(주)
    const gg = fv?.flow_gauge && typeof flowGauge === 'function' ? flowGauge(fv.flow_gauge) : null;
    const fq = fv && typeof _finFlowQ === 'function' ? _finFlowQ(fv) : null;
    const net = (days, k) => {
      const sl = (hist || []).slice(0, days);
      if (sl.length < days || sl.every(h => h[k] == null)) return '—';
      const s = sl.reduce((a, h) => a + (h[k] || 0), 0);
      return `<span style="color:${chgColor(s)}">${s >= 0 ? '+' : ''}${s.toLocaleString()}</span>`;
    };

    body.innerHTML = `
      ${chipHTML ? `<div class="sd-tags">${chipHTML}</div>` : ''}
      <div class="sd-kpis">
        ${[
          ['시가총액', _sdCap(r.market_cap)],
          ['PER', r.per ? r.per.toFixed(1) + '배' : '—'],
          ['PBR', r.pbr ? r.pbr.toFixed(2) + '배' : '—'],
          ['ROE', ttm?.roe != null ? ttm.roe.toFixed(1) + '%' : '—'],
          ['외국인 보유', r.foreign_hold_rate != null ? r.foreign_hold_rate.toFixed(1) + '%' : '—'],
        ].map(([k, v]) => `<div class="sd-kpi"><div class="sd-kpi-k">${k}</div><div class="sd-kpi-v">${v}</div></div>`).join('')}
      </div>
      <div class="sd-chart">${typeof _rpPriceVolChart === 'function' ? _rpPriceVolChart(hist || [], 'sd-pv-fill') : ''}</div>
      <div class="sd-grid">
        ${sec('가격 · 수익률', `
          ${_sdW52bar(r)}
          ${_sdRow2('1주 / 1달', `${sign(r.week_return)} / ${sign(r.month_return)}`)}
          ${_sdRow2('3달 / 1년', `${sign(r.quarter_return)} / ${sign(r.year_return)}`)}
          ${_sdRow2('거래대금', _sdCap(r.trading_value))}
        `)}
        ${sec(`최근 실적 · ${escapeHtml(lf.bsns_year || '—')} ${escapeHtml(lf.quarter || '')}`, `
          ${_sdRow2('매출액', _sdCap(lf.revenue))}
          ${_sdRow2('영업이익', won(lf.operating_profit))}
          ${_sdRow2('영업이익률', _sdPct(lf.operating_margin))}
          ${_sdRow2('순이익', won(lf.net_income))}
          ${qoqOp != null ? _sdRow2('영업이익 전 분기 대비', sign(qoqOp)) : ''}
          ${_sdRow2('부채비율', _sdPct(lf.debt_ratio))}
        `)}
        ${sec('증권사 컨센서스', cs.avgTp ? `
          ${_sdRow2('평균 목표주가', `${cs.avgTp.toLocaleString()}원`)}
          ${cs.upside != null ? _sdRow2('현재가 대비', sign(cs.upside)) : ''}
          ${_sdRow2('증권사', `최근 3개월 ${cs.items.length}곳 · 매수 ${cs.buy}곳`)}
          ${cs.items.slice(0, 3).map(o => _sdRow2(escapeHtml(o.firm_name || ''),
            `${escapeHtml(o.opinion || '')} ${o.target_price ? o.target_price.toLocaleString() + '원' : ''}`)).join('')}
        ` : `<div class="sd-none">최근 3개월 의견 없음</div>`)}
        ${sec('수급', `
          ${_sdRow2('수급 칸', gg ? `${flowGaugeBar(gg)} <b style="color:${gg.color}">${escapeHtml(gg.label)}</b>` : '판정 없음')}
          ${fq ? _sdRow2('빈집', escapeHtml(fq.label)) : ''}
          ${_sdRow2('외국인 5일 / 20일', `${net(5, 'foreign_net_buy')} / ${net(20, 'foreign_net_buy')}`)}
          ${_sdRow2('기관 5일 / 20일', `${net(5, 'institution_net_buy')} / ${net(20, 'institution_net_buy')}`)}
          <div class="sd-note">단위 주 · 판정은 기업 분석 표와 같음</div>
        `)}
      </div>
      ${_sdMoreLinks(code, name, canRp)}`;
  } catch (e) {
    body.innerHTML = `<div class="sd-empty" style="color:var(--red)">불러오지 못했습니다: ${escapeHtml(e.message || String(e))}</div>`;
  }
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
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:16px">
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
