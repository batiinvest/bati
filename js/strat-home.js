// strat-home.js — STRATEGY '월간 비중 요약' 페이지 (12-12)
// [원본] 태린이아빠 Market Dashboard v11.69 '홈'(render_home) — '국장 · 미장 월간 주식/현금 비중'.
//   투자전략의 한국 · 미국 월단위 리밸런싱 결과를 자동으로 가져와 시장마다 이번 달 확정 목표 · 다음 달 잠정 목표의
//   주식/현금 비중 · 국면 · Breadth와 다음 달 잠정 주식비중 변화(%p)를 보여 준다. 홈에서 전략을 다시 계산하지 않는다.
//   두 시장은 각각 100% 기준이며 합산 계좌 비중이 아니다. 미국은 금속 ETF도 투자비중에 들어간다.
// [여기] 같은 내용을 국내 · 미국 월 리밸런싱 페이지가 쓰는 market_snapshot(kr_monthly · us_monthly)에서 읽는다.
//   국면 이름 · 월 표기 · 보유 칩은 두 페이지의 공용 함수(kr-monthly.js _kmMode · _kmYM · _kmNextYM · _kmHold, us-monthly.js _kmuMode · _kmuChips).
// 데이터: market_snapshot(kind = 'kr_monthly' · 'us_monthly', payload.confirmed · preview)
// 의존: config.js (sb, escapeHtml), kr-monthly.js, us-monthly.js, km-* · u5-* 꾸밈

const STH = { kr: null, us: null };

function pStratHome() {
  return `
  <div class="u5-head">
    <div class="u5-lede"><b>국장 · 미장 월간 주식/현금 비중</b> — 국내 · 미국 월 리밸런싱 전략이 정한 이번 달 확정 목표와,
      오늘 종가를 월말로 친 다음 달 잠정 목표를 한눈에 봅니다. 잠정 비중은 실제 보유비중이나 확정 매매 신호가 아닙니다.</div>
    <div id="sth-asof" class="u5-asof"></div>
  </div>
  <div id="sth-body" class="sth-grid"><div class="u5-msg">불러오는 중...</div></div>`;
}

async function loadStratHome() {
  const body = document.getElementById('sth-body');
  if (!body) return;
  try {
    const one = kind => sb.from('market_snapshot').select('base_date,payload').eq('kind', kind)
      .order('base_date', { ascending: false }).limit(1).then(r => { if (r.error) throw r.error; return r.data?.[0]?.payload || null; });
    const [kr, us] = await Promise.all([one('kr_monthly'), one('us_monthly')]);
    if (!document.getElementById('sth-body')) return;
    STH.kr = kr; STH.us = us;
    sthRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[월간 비중 요약]', e);
    body.innerHTML = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

// 한 기간 카드 — 원본 _render_home_allocation과 같은 내용(주식 · 현금 비중, 국면, Breadth) + 보유
function _sthCard(label, s, market) {
  if (!s) return `<div class="card sth-card"><div class="sth-l">${escapeHtml(label)}</div><div class="u5-msg">확인 가능한 저장 신호가 없습니다.</div></div>`;
  const stock = Math.max(0, Math.min(1, s.exp ?? 0)), cash = s.cash ?? Math.max(0, 1 - stock);
  const [name, cls, desc] = market === 'KR' ? _kmMode(s.mode) : _kmuMode(s.mode);
  const hold = market === 'KR' ? _kmHold(s) : _kmuChips([...(s.sel || []), ...(s.metal ? [s.metal] : [])]);
  return `<div class="card sth-card">
    <div class="sth-l">${escapeHtml(label)}</div>
    <div class="sth-w"><span>주식 <b>${_kmPct(stock, 0)}</b></span><span>현금 <b>${_kmPct(cash, 0)}</b></span></div>
    <div class="sth-bar"><i style="width:${(stock * 100).toFixed(1)}%"></i></div>
    <div class="sth-m"><span class="km-mode ${cls}" title="${escAttr(desc)}">${escapeHtml(name)}</span>
      <small>Breadth ${s.breadth == null ? '—' : _kmPct(s.breadth, 1)} · ${escapeHtml((s.sd || '').slice(5).replace('-', '/'))} 신호</small></div>
    <div class="km-top sth-h">${hold}</div>
  </div>`;
}

function _sthMarket(p, market, title, page) {
  if (!p?.confirmed) return `<div><h3 class="sth-t">${title}</h3><div class="u5-msg">저장된 월단위 전략 신호를 확인할 수 없습니다.</div></div>`;
  const c = p.confirmed, v = p.preview && !p.preview.ed ? p.preview : null;
  const d = v ? ((v.exp ?? 0) - (c.exp ?? 0)) * 100 : null;
  return `<div>
    <h3 class="sth-t">${title} <small>${escapeHtml(p.version || '')} · ${escapeHtml(p.asof || '')} 기준</small>
      <a class="sth-go" onclick="go('${page}')">자세히 →</a></h3>
    ${_sthCard(`${_kmYM(c.ed || c.sd)} 확정 목표`, c, market)}
    ${_sthCard(`${_kmNextYM(v?.sd || c.sd)} 잠정 목표`, v, market)}
    ${d == null ? '' : `<div class="sth-d">다음 달 잠정 주식비중 변화: <b style="color:${d > 0 ? 'var(--up)' : d < 0 ? 'var(--down)' : 'var(--text1)'}">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(0)}%p</b></div>`}
  </div>`;
}

function sthRender() {
  const body = document.getElementById('sth-body');
  if (!body) return;
  const asof = document.getElementById('sth-asof');
  if (asof) asof.innerHTML = `자동 연동: STRATEGY → 국내 월 리밸런싱 · 미국 월 리밸런싱`;
  body.innerHTML = `
    ${_sthMarket(STH.kr, 'KR', '국장', 'krmonth')}
    ${_sthMarket(STH.us, 'US', '미장', 'usmonth')}
    <div class="u5-foot sth-foot">각 시장의 월말 목표비중입니다. 다음 달 잠정 비중은 최신 종가를 월말로 가정한 값이며, 실제 보유비중이나 확정 매매 신호가 아닙니다.
      미국 금속 ETF도 투자비중에 포함됩니다. 두 시장은 각각 100% 기준이며 합산 계좌 비중이 아닙니다. 태린이아빠 대시보드 '홈'과 같은 요약.</div>`;
}
