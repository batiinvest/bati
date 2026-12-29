// cash-runway.js — 현금 버티기: 가진 현금으로 지금처럼 돈을 쓰면 몇 년 버티나 (12-19)
// 적자 바이오처럼 쓰는 돈이 버는 돈보다 많은 회사를 보려는 지표. 두 곳에서 같은 계산을 쓴다:
//   · 종목 리포트 '재무분석' 탭 맨 위 카드 — runwayFillCard(elId, code)
//   · 사이드바 '현금 버티기' 페이지 — 업종별 표(기본 바이오), 버티는 기간 짧은 순
// 데이터: financials
//   · 보유현금 = 최근 분기 재무상태표의 유동 현금성 합계(liquid_funds: 현금 + 단기금융상품 + 유동 금융자산).
//     장기 금융자산(lt_fin_assets: 비유동 금융자산)은 바로 쓸 돈이 아니라 '포함하면'으로만 따로 본다.
//     세 칸은 백엔드 collect_financials._pick_cash가 DART 재무상태표에서 채운다(SQL로 칸을 만들기 전엔 42703 → 준비 중).
//   · 연간 사용 = 최근 연속 4분기 합. 영업활동 현금흐름 적자와 영업손실 중 큰 쪽(보수적으로).
//     기술료가 한 번에 들어오면 현금흐름이 좋아 보이고, 영업손실엔 감가상각처럼 현금이 안 나가는 비용이 섞여서 둘 다 보여 준다.
//     1~3분기 누적 행은 finNormalizeQuarters가 현금흐름을 비워 두므로, 그때는 영업손실만으로 계산된다.
//   · 버티는 기간 = 보유현금 ÷ 연간 사용. 둘 다 적자가 아니면 '흑자'(현금이 줄지 않음).
//   · 영업손실이어도 4분기 영업현금흐름이 흑자면 '영업현금 흑자'로 따로 둔다 — 기간을 계산하지 않음(12-20 사용자 결정:
//     삼일제약처럼 감가상각이 큰 회사가 손실 기준 0.1년으로 맨 위에 올라와 헷갈렸다).
//   · 분기 뒤의 증자 · 전환사채 발행은 반영되지 않는다 — 기준 분기를 꼭 같이 적는다.
// 의존: config.js (sb, fetchAllPages, finPreferFs, finNormalizeQuarters, fmtCap, escapeHtml, escAttr,
//        INDUSTRIES, getLatestFullMarketDate), us-52w.js의 u5-* 꾸밈(표 · 머리글)

const RUNWAY_BASE_COLS = 'stock_code,fs_div,is_cumulative,bsns_year,quarter,revenue,operating_profit,operating_cashflow,capex_total';
const RUNWAY_CASH_COLS = 'cash_equivalents,liquid_funds,lt_fin_assets';
const RW = { ind: '바이오', sort: 'runway', asc: true, showProfit: false, rows: null, noCash: false, asof: null };

const _rwQn = r => Number(String(r.quarter || '').replace(/\D/g, '')) || 0;
const _rwPos = r => Number(r.bsns_year) * 4 + _rwQn(r);
const _rwQLabel = r => r ? `${r.bsns_year}년 ${_rwQn(r)}분기` : '—';

// financials 조회 — 현금 칸이 아직 없으면(42703) 현금 칸 없이 다시 받아 noCash 표시
async function _rwFetchFin(build) {
  try {
    return { rows: await build(`${RUNWAY_BASE_COLS},${RUNWAY_CASH_COLS}`), noCash: false };
  } catch (e) {
    if (e?.code !== '42703' && !/does not exist/.test(e?.message || '')) throw e;
    return { rows: await build(RUNWAY_BASE_COLS), noCash: true };
  }
}

// 한 종목의 분기 행들(정리 전) → 버티기 계산 결과. 연결(CFS) 우선이지만, 연결이 최근 분기에만 있고
// 그 전은 별도(OFS)뿐이라 연속 4분기가 안 되면 별도로 계산한다(알지노믹스 2026: 3분기만 연결).
// 연결을 더 내지 않는 회사(별도가 더 최근)도 별도로 — 옛 연결 분기의 현금으로 계산하지 않게(12-29).
// 그때 보유현금은 별도에 없으면 연결 최근 분기 값을 쓴다.
function runwayCalc(rawRows) {
  const rows = rawRows || [];
  const cfs = _rwCalcOne(rows.filter(r => r.fs_div === 'CFS'));
  const ofs = _rwCalcOne(rows.filter(r => r.fs_div !== 'CFS'));
  const stale = cfs && ofs && _rwPos(ofs.last) > _rwPos(cfs.last);
  if (cfs && cfs.burn != null && !(stale && ofs.burn != null)) return cfs;
  if (!ofs || ofs.burn == null) return cfs || ofs;
  if (ofs.liquid == null && cfs?.liquid != null) {
    const { cashRow, liquid, cash, lt } = cfs;
    const burn = ofs.burn;
    return { ...ofs, cashRow, liquid, cash, lt,
      years: burn > 0 ? liquid / burn : null, yearsLt: burn > 0 ? (liquid + (lt || 0)) / burn : null };
  }
  return ofs;
}

function _rwCalcOne(rawRows) {
  if (!rawRows.length) return null;
  const qs = finNormalizeQuarters(rawRows)
    .filter(r => r.bsns_year && _rwQn(r)).sort((a, b) => _rwPos(a) - _rwPos(b));
  const last = qs[qs.length - 1];
  if (!last) return null;
  const last4 = qs.slice(-4);
  const contiguous = last4.length === 4 && _rwPos(last4[3]) - _rwPos(last4[0]) === 3;
  const sum = k => contiguous && last4.every(r => r[k] != null) ? last4.reduce((s, r) => s + r[k], 0) : null;
  const ocf = sum('operating_cashflow'), op = sum('operating_profit'), capex = sum('capex_total');
  const burnCf = ocf == null ? null : Math.max(0, -ocf);
  const burnOp = op == null ? null : Math.max(0, -op);
  // 영업현금이 흑자면 영업손실이 있어도 현금은 줄지 않았다 → 사용 0(기간 계산 안 함), cfPlus로 따로 표시
  const cfPlus = ocf != null && ocf >= 0 && op != null && op < 0;
  const burn = burnCf == null && burnOp == null ? null
    : ocf != null && ocf >= 0 ? 0 : Math.max(burnCf ?? 0, burnOp ?? 0);
  // 현금은 가장 최근 분기에서 — 그 분기에 아직 없으면 바로 앞 분기까지(기준 분기를 따로 적는다)
  const cashRow = [...qs].reverse().slice(0, 2).find(r => r.liquid_funds != null || r.cash_equivalents != null) || null;
  const liquid = cashRow ? (cashRow.liquid_funds ?? cashRow.cash_equivalents) : null;
  const lt = cashRow?.lt_fin_assets ?? null;
  const years = burn > 0 && liquid != null ? liquid / burn : null;
  const yearsLt = burn > 0 && liquid != null ? (liquid + (lt || 0)) / burn : null;
  return {
    last, cashRow, liquid, cash: cashRow?.cash_equivalents ?? null, lt,
    ocf, op, capex, burnCf, burnOp, burn, years, yearsLt,
    burnBy: burn > 0 ? (burnOp != null && burnOp >= (burnCf ?? 0) ? 'op' : 'cf') : null,
    profitable: burn === 0 && !cfPlus, cfPlus, contiguous,
  };
}

const _rwYears = y => y == null ? '—' : y >= 10 ? '10년 이상' : `${y.toFixed(1)}년`;
const _rwTone = y => y == null ? '' : y < 1 ? 'rw-bad' : y < 2 ? 'rw-mid' : 'rw-ok';

// ── 종목 리포트 카드 ────────────────────────────────────────────────────────
async function runwayFillCard(elId, code) {
  const el = document.getElementById(elId);
  if (!el || !code) return;
  try {
    const { rows, noCash } = await _rwFetchFin(cols => sb.from('financials').select(cols)
      .eq('stock_code', code).order('bsns_year', { ascending: false }).order('quarter', { ascending: false })
      .limit(16).then(r => { if (r.error) throw r.error; return r.data || []; }));
    if (!document.getElementById(elId)) return;
    el.innerHTML = runwayCardHTML(runwayCalc(rows), noCash);
  } catch (e) {
    console.warn('[현금 버티기]', e);
    el.innerHTML = '';
  }
}

function runwayCardHTML(r, noCash) {
  if (!r) return '';
  const head = (sub) => `<div class="card-header card-header--wrap"><span class="card-title">현금 버티기</span>
    <span class="card-sub">${sub}</span></div>`;
  if (noCash) {
    return `<div class="card rw-card">${head('보유현금 칸 준비 중')}
      <div class="rw-note">재무상태표의 현금 · 단기금융상품을 아직 받지 않았습니다. 준비되면 이 자리에 버티는 기간이 나옵니다.</div></div>`;
  }
  if (r.profitable) {
    return `<div class="card rw-card rw-slim">${head(`${escapeHtml(_rwQLabel(r.last))}까지 최근 4분기`)}
      <div class="rw-note"><b>흑자 — 현금이 줄지 않음.</b> 최근 4분기 영업활동 현금흐름 ${fmtCap(r.ocf)}, 영업이익 ${fmtCap(r.op)}.
      ${r.liquid != null ? `보유현금 ${fmtCap(r.liquid)}(${escapeHtml(_rwQLabel(r.cashRow))}).` : ''}</div></div>`;
  }
  if (r.cfPlus) {
    return `<div class="card rw-card rw-slim">${head(`${escapeHtml(_rwQLabel(r.last))}까지 최근 4분기`)}
      <div class="rw-note"><b>영업현금 흑자 — 현금이 줄지 않음.</b> 영업손실 ${fmtCap(-r.op)}이지만 영업활동 현금흐름은 +${fmtCap(r.ocf)}입니다.
      감가상각처럼 현금이 안 나가는 비용이 크거나 기술료 · 선수금이 들어온 경우라, 버티는 기간은 계산하지 않습니다.
      ${r.liquid != null ? `보유현금 ${fmtCap(r.liquid)}(${escapeHtml(_rwQLabel(r.cashRow))}).` : ''}</div></div>`;
  }
  if (r.burn == null) {
    return `<div class="card rw-card rw-slim">${head('계산 불가')}
      <div class="rw-note">연속된 4분기 실적이 없어 연간 사용액을 구할 수 없습니다.</div></div>`;
  }
  const other = r.burnBy === 'op'
    ? (r.burnCf != null ? `현금흐름 기준 ${fmtCap(r.burnCf)}` : '현금흐름은 누적값이라 제외')
    : `영업손실 기준 ${fmtCap(r.burnOp)}`;
  const fin = r.liquid != null && r.cash != null ? r.liquid - r.cash : null;
  return `<div class="card rw-card">${head(`보유현금 ${escapeHtml(_rwQLabel(r.cashRow))} · 사용액 ${escapeHtml(_rwQLabel(r.last))}까지 4분기`)}
    <div class="rw-grid">
      <div class="rw-tile rw-main ${_rwTone(r.years)}"><span>버티는 기간</span><b>${r.liquid == null ? '—' : _rwYears(r.years)}</b>
        <small>${r.liquid == null ? '보유현금 미수집' : `장기 금융자산까지 ${_rwYears(r.yearsLt)}`}</small></div>
      <div class="rw-tile"><span>보유현금</span><b>${fmtCap(r.liquid)}</b>
        <small>${r.cash != null ? `현금 ${fmtCap(r.cash)}${fin ? ` + 단기금융 · 금융자산 ${fmtCap(fin)}` : ''}` : ''}</small></div>
      <div class="rw-tile"><span>연간 사용</span><b>${fmtCap(r.burn)}</b>
        <small>${r.burnBy === 'op' ? '영업손실' : '영업현금흐름'} 기준 · ${other}</small></div>
      <div class="rw-tile"><span>장기 금융자산</span><b>${fmtCap(r.lt)}</b><small>바로 쓸 돈은 아님(참고)</small></div>
    </div>
    <div class="rw-note">버티는 기간 = 보유현금 ÷ 연간 사용. 연간 사용은 최근 4분기 영업현금흐름 적자와 영업손실 중 큰 쪽입니다.
      분기 뒤의 유상증자 · 전환사채 발행, 기술료 수령은 반영되지 않습니다.</div></div>`;
}

// ── 페이지: 업종별 현금 버티기 표 ───────────────────────────────────────────
const RW_LEDE = `<b>가진 현금으로 몇 년 버티나</b> — 최근 분기 보유현금(현금 + 단기금융상품 + 유동 금융자산)을
      최근 4분기 연간 사용액으로 나눴습니다. 적자 바이오처럼 쓰는 돈이 버는 돈보다 많은 회사가 언제 다시 돈을 구해야 할지 가늠하는 지표입니다.`;
function pCashRunway() {
  return `
  <div class="u5-head">
    <div class="u5-lede m-fold-src">${RW_LEDE}</div>
    <div class="m-fold">${noteFold('rw-lede', '이 화면 보는 법', RW_LEDE)}</div>
    <div id="rw-asof" class="u5-asof"></div>
  </div>
  <div class="etfs-chips rw-chips" id="rw-inds">${INDUSTRIES.map(s =>
    `<button class="chip chip-sm${RW.ind === s ? ' active' : ''}" onclick="setRunwayInd('${escAttr(s)}')">${escapeHtml(s)}</button>`).join('')}</div>
  <div id="rw-body"><div class="u5-msg">불러오는 중...</div></div>`;
}

function setRunwayInd(s) {
  RW.ind = s;
  document.querySelectorAll('#rw-inds .chip').forEach(b => b.classList.toggle('active', b.textContent === s));
  loadCashRunway();
}

async function loadCashRunway() {
  const body = document.getElementById('rw-body');
  if (!body) return;
  const ind = RW.ind;
  body.innerHTML = '<div class="u5-msg">불러오는 중...</div>';
  try {
    const { data: cos, error } = await sb.from('companies').select('code,name').eq('industry', ind).eq('active', true);
    if (error) throw error;
    const names = {};
    for (const c of cos || []) {
      const k = String(c.code || '').replace(/\.(KS|KQ)$/, '');
      if (k) names[k] = c.name;
    }
    const codes = Object.keys(names);
    const fromYear = String(new Date().getFullYear() - 2);
    const chunks = [];
    for (let i = 0; i < codes.length; i += 150) chunks.push(codes.slice(i, i + 150));
    const date = await getLatestFullMarketDate();
    const [fin, caps] = await Promise.all([
      _rwFetchFin(cols => Promise.all(chunks.map(ch => fetchAllPages(sb.from('financials').select(cols)
        .in('stock_code', ch).gte('bsns_year', fromYear)
        .order('stock_code').order('bsns_year').order('quarter').order('fs_div')))).then(a => a.flat())),
      Promise.all(chunks.map(ch => sb.from('market_data').select('stock_code,market_cap').eq('base_date', date).in('stock_code', ch)
        .then(r => { if (r.error) throw r.error; return r.data || []; }))).then(a => a.flat()),
    ]);
    if (RW.ind !== ind || !document.getElementById('rw-body')) return;
    const capOf = Object.fromEntries(caps.map(r => [r.stock_code, r.market_cap]));
    const byCode = {};
    for (const r of fin.rows) (byCode[r.stock_code] = byCode[r.stock_code] || []).push(r);
    RW.noCash = fin.noCash;
    RW.asof = date;
    RW.rows = codes.map(code => {
      const c = runwayCalc(byCode[code] || []);
      const cap = capOf[code] ?? null;
      return { code, name: names[code], cap, ...(c || {}), none: !c,
        cashCap: c?.liquid != null && cap ? c.liquid / cap * 100 : null };
    });
    runwayRender();
  } catch (e) {
    console.warn('[현금 버티기]', e);
    body.innerHTML = `<div class="u5-msg">불러오지 못했습니다 — ${escapeHtml(e.message || '조회 실패')}</div>`;
  }
}

function setRunwaySort(k) {
  if (RW.sort === k) RW.asc = !RW.asc;
  else { RW.sort = k; RW.asc = k === 'runway'; }
  runwayRender();
}

function toggleRunwayProfit() { RW.showProfit = !RW.showProfit; runwayRender(); }

function runwayRender() {
  const body = document.getElementById('rw-body');
  if (!body || !RW.rows) return;
  const all = RW.rows;
  const burning = all.filter(r => r.burn > 0);
  const cfPlus = all.filter(r => r.cfPlus);
  const cnt = {
    bad: burning.filter(r => r.years != null && r.years < 1).length,
    mid: burning.filter(r => r.years != null && r.years >= 1 && r.years < 2).length,
    ok: burning.filter(r => r.years != null && r.years >= 2).length,
    nocash: burning.filter(r => r.years == null).length,
    profit: all.filter(r => r.profitable).length,
    cf: cfPlus.length,
    none: all.filter(r => r.none || r.burn == null).length,
  };
  const asof = document.getElementById('rw-asof');
  if (asof) asof.innerHTML = `<b>재무 최근 분기 기준</b> · 시가총액 ${escapeHtml(RW.asof || '—')}`;
  if (RW.noCash) {
    body.innerHTML = `<div class="card"><div class="u5-msg">보유현금 칸 준비 중 — 재무상태표의 현금 · 단기금융상품을 아직 받지 않았습니다.
      준비되면 ${escapeHtml(RW.ind)} ${all.length}곳의 버티는 기간이 여기에 나옵니다.</div></div>`;
    return;
  }
  const key = {
    runway: r => r.years, cash: r => r.liquid, burn: r => r.burn, cap: r => r.cap, cashcap: r => r.cashCap,
  }[RW.sort] || (r => r.years);
  // 값이 없는 행은 뒤로: 현금을 쓰는 곳(현금 미수집) → 영업현금 흑자 → 흑자, 같은 묶음은 시총 큰 순
  const grp = r => r.burn > 0 ? 0 : r.cfPlus ? 1 : 2;
  const list = (RW.showProfit ? all.filter(r => !r.none) : burning.concat(cfPlus)).slice().sort((a, b) => {
    const va = key(a), vb = key(b);
    if (va == null && vb == null) return grp(a) - grp(b) || (b.cap || 0) - (a.cap || 0);
    if (va == null) return 1;
    if (vb == null) return -1;
    return RW.asc ? va - vb : vb - va;
  });
  const th = (k, n, tip) => `<th class="rw-sort${RW.sort === k ? ' on' : ''}" title="${escAttr(tip)}" onclick="setRunwaySort('${k}')">${n}${RW.sort === k ? (RW.asc ? ' ▲' : ' ▼') : ''}</th>`;
  const tr = r => {
    const tone = r.profitable || r.cfPlus ? '' : _rwTone(r.years);
    const fin = r.liquid != null && r.cash != null ? r.liquid - r.cash : null;
    return `<tr class="stock-row" data-stock-open="${escAttr(r.code)}" data-stock-name="${escAttr(r.name)}">
      <td class="u5-name ph-1 ph-grow"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.code)}</small></td>
      <td class="u5-n ph-2r" data-label="시총">${_phCap(r.cap)}</td>
      <td class="u5-n ph-2" data-label="현금" title="${escAttr(r.cash != null ? `현금 ${fmtCap(r.cash)} + 단기금융 · 금융자산 ${fmtCap(fin)}` : '')}">${fmtCap(r.liquid)}
        ${r.cashRow && r.last && _rwPos(r.cashRow) !== _rwPos(r.last) ? `<small>${_rwQn(r.cashRow)}분기</small>` : ''}</td>
      <td class="u5-n ${r.profitable ? 'ph-x' : 'ph-2'}"${r.cfPlus ? '' : ' data-label="연간 사용"'}>${r.cfPlus ? `<small>영업손실 ${fmtCap(-r.op)}</small><small>현금흐름 +${fmtCap(r.ocf)}</small>`
        : r.profitable ? '<small>흑자</small>' : fmtCap(r.burn)}
        ${r.burn > 0 ? `<small class="rw-by">${r.burnBy === 'op' ? '영업손실' : '현금흐름'}</small>` : ''}</td>
      <td class="u5-n ph-1r"><span class="rw-yr ${tone}"${r.cfPlus ? ' title="영업손실이지만 영업현금흐름이 흑자라 현금이 줄지 않음 — 기간 계산 안 함"' : ''}>${
        r.cfPlus ? '영업현금 흑자' : r.profitable ? '흑자' : r.liquid == null ? '—' : _rwYears(r.years)}</span></td>
      <td class="u5-n ph-x">${r.burn > 0 && r.liquid != null ? _rwYears(r.yearsLt) : '—'}</td>
      <td class="u5-n ph-x${RW.sort === 'cashcap' ? ' on' : ''}" data-label="현금/시총">${r.cashCap == null ? '—' : `${r.cashCap.toFixed(0)}%`}</td>
      <td class="u5-n ph-x"><small>${escapeHtml(r.last ? `${String(r.last.bsns_year).slice(2)}.${_rwQn(r.last)}Q` : '—')}</small></td>
    </tr>`;
  };
  body.innerHTML = `
    <div class="card">
      <div class="card-header card-header--wrap">
        <span class="card-title">${escapeHtml(RW.ind)} 현금 버티기</span>
        <span class="card-sub">${all.length}곳 중 현금을 쓰는 곳 ${burning.length} · 영업현금 흑자 ${cnt.cf} · 흑자 ${cnt.profit}${cnt.none ? ` · 실적 부족 ${cnt.none}` : ''}</span>
        <button class="chip chip-sm${RW.showProfit ? ' active' : ''}" style="margin-left:auto" onclick="toggleRunwayProfit()">흑자 기업도 보기</button>
      </div>
      <div class="rw-sum">
        <span class="rw-yr rw-bad">1년 미만 ${cnt.bad}</span><span class="rw-yr rw-mid">1~2년 ${cnt.mid}</span>
        <span class="rw-yr rw-ok">2년 이상 ${cnt.ok}</span>${cnt.nocash ? `<span class="rw-yr">현금 미수집 ${cnt.nocash}</span>` : ''}
        ${cnt.cf ? `<span class="rw-yr" title="영업손실이지만 영업현금흐름이 흑자 — 표 아래쪽에 따로">영업현금 흑자 ${cnt.cf}</span>` : ''}
      </div>
      ${phSort([['runway', '버티는 기간'], ['cap', '시가총액'], ['cash', '보유현금'], ['burn', '연간 사용'], ['cashcap', '현금/시총']], RW.sort, RW.asc, 'setRunwaySort')}
      ${tblFold('rw-' + RW.ind, list.length, `<div class="u5-scroll rw-scroll"><table class="u5-tbl rw-tbl tg-stack ph-rows">
        <thead><tr><th>기업</th>${th('cap', '시가총액', '최근 거래일 시가총액')}
          ${th('cash', '보유현금', '최근 분기 현금 + 단기금융상품 + 유동 금융자산')}
          ${th('burn', '연간 사용', '최근 4분기 영업현금흐름 적자와 영업손실 중 큰 쪽')}
          ${th('runway', '버티는 기간', '보유현금 ÷ 연간 사용')}
          <th title="장기 금융자산(비유동 금융자산)까지 더하면">장기 포함</th>
          ${th('cashcap', '현금/시총', '보유현금 ÷ 시가총액')}<th title="실적 기준 분기">기준</th></tr></thead>
        <tbody>${list.length ? list.map(tr).join('') : '<tr><td colspan="8" class="u5-msg">해당하는 회사가 없습니다.</td></tr>'}</tbody>
      </table></div>`)}
    </div>
    <div class="u5-foot">
      <b>보유현금</b> — 최근 분기 재무상태표의 현금및현금성자산 + 단기금융상품 + 유동 금융자산(공정가치 · 상각후원가 · 기타 유동 금융자산).
      채권 · 대여금 · 파생상품은 뺍니다. 장기 금융자산(장기금융상품 · 지분 투자 등)은 바로 쓸 돈이 아니라 '장기 포함'에만 더합니다.<br>
      <b>연간 사용</b> — 최근 연속 4분기의 영업활동 현금흐름 적자와 영업손실 중 큰 쪽(보수적으로). 기술료가 한 번에 들어오면 현금흐름이 좋아 보이고,
      영업손실엔 감가상각처럼 현금이 안 나가는 비용이 섞여 있어 둘 중 큰 값을 씁니다.<br>
      <b>영업현금 흑자</b> — 영업손실이어도 최근 4분기 영업활동 현금흐름이 흑자면 현금이 줄지 않은 것이라 기간을 계산하지 않고 표 아래쪽에 따로 둡니다
      (감가상각이 큰 설비 회사, 기술료 · 선수금이 들어온 회사). 1~3분기가 누적값뿐이라 현금흐름을 못 쓰는 회사는 영업손실로만 계산합니다.<br>
      <b>주의</b> — 분기 뒤의 유상증자 · 전환사채 발행이나 기술료 수령은 반영되지 않습니다. 행을 누르면 종목 상세가 열립니다.
    </div>`;
  tblFoldFit();
}
