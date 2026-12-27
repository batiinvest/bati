/**
 * taerin-picks.js — 오늘의 시황 '지켜볼 종목' (12-26 이름·모양을 저녁 마감 글 그림과 같게. 옛 이름 '오늘의 아이디어')
 *
 * 첫 화면 = A와 B를 함께(12-27 사용자 결정). 원저자가 고른 종목이 10-28은 A, 12-23은 B에서 나와 A만 먼저 보이면 놓친다
 * 두 목록은 원본에서도 따로 쓰는 것이라 섞지 않고 칸을 나눈다 — 둘 다 드는 종목은 양쪽에 나오고 몇 개인지 B 머리에 적는다
 *   A 주도 업종   = 주도 업종 ∧ 수급 빈집 ∧ (오른 종목 중 거래대금 상위 100 ∨ 컨센 상향 ∨ 250일 신고가 ∨ 신고가 군집)
 *   B 힘이 센 종목 = RS 70 이상 ∧ 그날 기관·외국인 매수 상위 150 ∧ 수급 빈집
 *   C 많이 산 종목 = 외국인 금액 · 기관 시총 대비 · 기관 금액 각 상위 50, 오른 종목 중 거래대금 상위 100 (12-27)
 *     목록과 차례는 원본 그대로(lead_flags.br · tvr = 목록 안 순위)이고, 목록을 섞지 않고 하나씩 본다.
 *     수급이 낮은 것만 먼저 보이고 '전체 보기'로 목록을 다 본다 — 원본은 거르지 않고 종목마다 수급 차트를 연다
 *   셋 다 시가총액 상위 1,400종목(우선주·리츠 포함 순위) 안에서만 고른다 — 원본이 보는 범위(lead_flags.u14, 12-26)
 *   빈집 = 수급 위치 P25 미만(config.js flowIsEmpty), 판정은 config.js taerinEval — 기업분석 표 후보 열과 같다.
 * A는 종목 자체에 이유가 있는 것(거래대금·전망·신고가)을 위에, '업종에 신고가가 여럿'뿐인 것을 아래 칸에 둔다.
 * 원자료: getFlowVerdicts()(수급 칸·lead_flags — 백엔드 collect_flow_empty·collect_leading, 평일 18:50)
 *         + 기업 이름(_msCompanies, investment.js) + 시세(INV.allMarketRows — 등락률, 늦게 오면 다시 그림)
 *
 * 의존: sb, escapeHtml, escAttr, chgColor, chgStr, secNameHTML, flowGauge, flowGaugeTip, noteFold, rsNum, RS_MEAN, buyListWho,
 *       taerinEval, getFlowVerdicts, flowPos, flowPosBar (config.js), _msCompanies·_skelList·invSum (investment.js)
 */

// ── 상태 네임스페이스 (window._* 금지 규약) ─────────────────────────────────
const TP = {
  rows:   null,   // 후보 [{code, name, te, gg, gauge, sec, f}]
  date:   null,   // 판정일
  lists:  null,   // 많이 산 종목의 원자료 [{…, br, tvr}] — 목록에 든 종목만
  ready:  true,   // false = 판정 자료가 비어 있는 날(후보 0개와 다르다)
  filter: 'AB',   // AB 고른 종목(주도 업종 + 힘이 센 종목) | C 많이 산 종목
  src:    'f',    // C의 목록 — f 외국인 금액 | c 기관 시총 대비 | a 기관 금액 | t 거래대금
  whole:  false,  // C에서 목록 전체를 보나(false = 수급이 낮은 것만)
  more:   {},     // 전부 보기 — 목록마다 따로 {A, B, C}
};
const _TP_SHOW = 6;           // 칸마다 기본으로 보이는 종목 수(그림과 같음)
// C의 목록 — [단추, 설명, 순위 읽기]
const _TP_LISTS = {
  f: ['외국인', '외국인이 산 금액 상위 50', f => f.br?.f],
  c: ['기관 시총 대비', '기관이 시가총액에 비해 많이 산 상위 50', f => f.br?.c],
  a: ['기관 금액', '기관이 산 금액 상위 50', f => f.br?.a],
  t: ['거래대금', '오른 종목 중 거래대금 상위 100', f => f.tvr],
};
const _TP_OWN = ['cons', 'nh', 'tvu'];   // 종목 자체의 이유
// 이유 이름 — [하나일 때, 둘 이상일 때]
const _TP_WHY = { cons: ['실적 전망 상향', '전망 상향'], nh: ['250일 신고가', '신고가'], tvu: ['거래대금 상위', '거래대금'],
                  cl: ['업종에 신고가 여럿', '업종 신고가'], tv: ['거래대금 상위', '거래대금'], nb: ['순매수 상위', '순매수'] };

async function loadTaerinPicks() {
  const el = document.getElementById('tp-body');
  if (!el) return;
  try {
    const [fv, comp] = await Promise.all([getFlowVerdicts(), _msCompanies()]);
    if (!fv) { el.innerHTML = _tpMsg('수급 판정이 아직 없습니다 (평일 18:50 갱신)'); return; }
    const secOf = Object.fromEntries((fv.sectors || []).map(s => [s.mid_code, s]));
    const rows = [], lists = [];
    let judged = 0;
    for (const v of Object.values(fv.byCode)) {
      const te = taerinEval(v.flow_gauge, v.lead_flags, v.flow_pctl);
      if (te) judged++;
      const f = v.lead_flags || {}, inList = f.u14 !== false && (f.br || f.tvr);
      if (!(te?.a || te?.b || inList)) continue;
      const r = {
        code: v.stock_code, name: comp?.[v.stock_code]?.name || v.stock_code,
        te, f, gauge: v.flow_gauge, gg: v.flow_gauge ? flowGauge(v.flow_gauge) : null,
        sec: f.mid ? secOf[f.mid] : null,
        below10w: !!(f.sv?.w10 && f.sv.w_c && f.sv.w_c < f.sv.w10),   // 10주 평균 아래
      };
      if (te?.a || te?.b) rows.push(r);
      if (inList) lists.push(r);
    }
    TP.rows = rows;
    TP.lists = lists;
    TP.ready = judged > 0;
    TP.date = fv.date;
    renderTaerinPicks();
  } catch (e) {
    console.warn('[지켜볼 종목]', e);
    el.innerHTML = _tpMsg('지켜볼 종목을 불러오지 못했습니다');
  }
}

const _tpMsg = msg =>
  `<div style="padding:1.5rem 1rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">${escapeHtml(msg)}</div>`;

function setTpFilter(f) {
  TP.filter = f;
  TP.more = {};
  renderTaerinPicks();
}

function setTpList(k) {
  TP.src = k;
  TP.more = {};
  renderTaerinPicks();
}

function toggleTpWhole() {
  TP.whole = !TP.whole;
  TP.more = {};
  renderTaerinPicks();
}

function toggleTpMore(k) {
  TP.more[k] = !TP.more[k];
  renderTaerinPicks();
}

const _tpRs = (x, y) => (y.f.rs ?? 0) - (x.f.rs ?? 0);
/** 이유 글 — 하나면 풀어 쓰고, 둘 이상이면 짧은 말로 두 개까지 */
function _tpWhy(keys) {
  return keys.length === 1 ? _TP_WHY[keys[0]][0] : keys.slice(0, 2).map(k => _TP_WHY[k][1]).join('·');
}
const _tpKeys = r => [..._TP_OWN, 'cl'].filter(k => r.te.extra.includes(k));

function renderTaerinPicks() {
  const el = document.getElementById('tp-body');
  if (!el || !TP.rows) return;
  document.querySelectorAll('[data-tp-filter]').forEach(b => b.classList.toggle('active', b.dataset.tpFilter === TP.filter));   // 다른 화면에 다녀와도 단추와 내용이 같게
  const mkt = {};
  (INV.allMarketRows || []).forEach(r => { mkt[r.stock_code] = r; });
  const A = TP.rows.filter(r => r.te.a), B = TP.rows.filter(r => r.te.b), isC = TP.filter === 'C';
  if (typeof invSum === 'function') invSum('tp', { label: '지켜볼 종목', to: 'tp-card',   // 둘 다 드는 종목은 한 번만 센다
    html: TP.rows.length ? `<span class="nw"><b>${TP.rows.length}</b>개</span>` : `<span class="inv-sum-none">${TP.ready ? '없음' : '판정 전'}</span>` });

  const [, srcTxt, rankOf] = _TP_LISTS[TP.src];
  const full = isC ? TP.lists.filter(r => rankOf(r.f)).sort((x, y) => rankOf(x.f) - rankOf(y.f)) : null;
  const list = !isC ? TP.rows : TP.whole ? full : full.filter(r => r.te?.empty);
  const sub = document.getElementById('tp-sub');
  if (sub) sub.hidden = isC;   // C는 목록 단추 아래 줄이 대신한다
  const cnt = document.getElementById('tp-count');
  if (cnt) {
    // 판정일은 페이지 기준일과 같으면 숨김(syncAsOf) — 개수만 남는다
    cnt.innerHTML = (list.length ? `${list.length}개` : '') + (TP.date
      ? `<span data-asof="${escAttr(TP.date)}" class="tp-date"> ${escapeHtml(TP.date)} 판정</span>` : '');
    syncAsOf(cnt.lastElementChild || undefined);
  }
  if (!list.length && !full?.length) { el.innerHTML = _tpMsg(TP.ready ? '조건에 맞는 종목이 없습니다' : '오늘은 수급 판정 자료가 아직 없습니다'); return; }

  const open = r => `data-stock-open="${r.code}" data-stock-name="${escAttr(r.name)}" data-stock-tab="market" title="${escAttr(r.gg ? flowGaugeTip(r.gauge, r.gg) : '')}"`;
  const chg = r => { const c = mkt[r.code]?.price_change_rate;
    return `<span class="tp-chg" style="color:${c != null ? chgColor(c) : 'var(--text3)'}">${c != null ? chgStr(c) : '—'}</span>`; };
  const rowHTML = (r, why) => `<div class="stock-row tp-row" ${open(r)}><span class="tp-nm">${escapeHtml(r.name)}</span>`
    + `<span class="tp-why">${why}</span>${chg(r)}</div>`;
  const line = (r, ...why) => rowHTML(r, [r.sec ? secNameHTML(r.sec.name) : '',
    ...[...why, r.below10w ? '10주 평균 아래' : ''].map(w => w && `<span class="nw">${escapeHtml(w)}</span>`)].filter(Boolean).join(', '));
  const cut = (a, k, n = _TP_SHOW) => TP.more[k] ? a : a.slice(0, n);
  const moreBtn = (k, n) => n > 0 ? `<div class="tp-more"><button class="chip chip-sm" onclick="toggleTpMore('${k}')">${TP.more[k] ? '접기' : `전부 보기 (+${n})`}</button></div>` : '';

  let html;
  if (!isC) {
    const own = A.filter(r => _TP_OWN.some(k => r.te.extra.includes(k)))
      .sort((x, y) => y.te.extra.length - x.te.extra.length || _tpRs(x, y));
    const grp = A.filter(r => !own.includes(r)).sort((x, y) => x.below10w - y.below10w || _tpRs(x, y));
    const bySec = {};
    grp.forEach(r => { const n = r.sec?.name || '기타'; bySec[n] = (bySec[n] || 0) + 1; });
    const top = Object.entries(bySec).sort((x, y) => y[1] - x[1]).slice(0, 2);
    const head = (nm, n, note) => `<div class="tp-hd"><b class="nw">${nm} ${n}개</b>${note ? `<span>${note}</span>` : ''}</div>`;
    const none = '<div class="tp-none">오늘은 맞는 종목이 없습니다</div>';
    const colA = head('주도 업종', A.length)
      + cut(own, 'A').map(r => line(r, _tpWhy(_tpKeys(r)))).join('')
      + (grp.length ? `<div class="tp-gh"><b class="nw">업종에 신고가가 여럿 ${grp.length}개</b><span>${top.map(([n, c]) => `${secNameHTML(n)}\u00a0${c}`).join(', ')}</span></div>`
        + `<div class="tp-grid">${cut(grp, 'A').map(r => `<div class="stock-row tp-g" ${open(r)}><span class="tp-gn">${escapeHtml(r.name)}</span>${chg(r)}</div>`).join('')}</div>` : '')
      + (A.length ? '' : none)
      + moreBtn('A', Math.max(own.length - _TP_SHOW, 0) + Math.max(grp.length - _TP_SHOW, 0));
    // 두 칸으로 나란히 놓이는 폭(아래 CSS의 48em과 같은 기준)이면 B를 A 칸 높이만큼 채운다
    const wide = el.clientWidth >= 48 * parseFloat(getComputedStyle(el).fontSize);
    const nB = wide ? Math.max(_TP_SHOW, Math.min(own.length, _TP_SHOW) + (grp.length ? 1 + Math.ceil(Math.min(grp.length, _TP_SHOW) / 2) : 0)) : _TP_SHOW;
    const both = B.filter(r => r.te.a).length;
    const colB = head('힘이 센 종목', B.length, both ? `${both}개는 주도 업종에도 있음` : '')
      + cut(B.sort(_tpRs), 'B', nB).map(r => line(r, `RS\u00a0${rsNum(r.f.rs)}`,
        r.f.bl ? `${buyListWho(r.f.bl)} 매수` : _tpWhy(['tv', 'nb'].filter(k => r.f[k])))).join('')
      + (B.length ? '' : none) + moreBtn('B', B.length - nB);
    html = `<div class="tp-two tp-ab"><div>${colA}</div><div>${colB}</div></div>`;
  } else {
    // 목록 단추 + 한 줄(무엇을 몇 개) — 매수 목록은 판정일보다 하루 앞선 날이 많아 날짜를 붙인다
    const d = TP.src !== 't' ? full.find(r => r.f.br?.d)?.f.br.d : null;
    const when = d && d !== TP.date ? ` <span class="nw">(${+d.slice(5, 7)}/${+d.slice(8, 10)} 기준)</span>` : '';
    const pos = r => { const p = flowPos(r.gauge);
      return `<span class="tp-sec">${r.sec ? secNameHTML(r.sec.name) : ''}</span><span class="tp-pos">수급 ${p ? `${flowPosBar(p)} P${Math.floor(p.p)}` : '—'}</span>`; };
    html = `<div class="tp-pick"><div class="tp-srcs">${Object.entries(_TP_LISTS).map(([k, [nm, tip]]) =>
        `<button class="chip chip-sm${k === TP.src ? ' active' : ''}" onclick="setTpList('${k}')" title="${escAttr(tip)}">${nm}</button>`).join('')}</div>
      <span class="tp-src-t">${srcTxt}${when}${TP.whole ? '' : ` 중 <span class="nw">수급이 낮은 곳</span>`}</span>
      <button class="chip chip-sm" onclick="toggleTpWhole()">${TP.whole ? '낮은 곳만' : '전체 보기'}</button></div>`
      + (list.length ? `<div class="tp-two">${cut(list, 'C', _TP_SHOW * 2).map(r => rowHTML(r, pos(r))).join('')}</div>` + moreBtn('C', list.length - _TP_SHOW * 2)
        : _tpMsg('이 목록에는 수급이 낮은 종목이 없습니다'));
  }
  el.innerHTML = html
    + `<div style="padding:7px 12px;border-top:1px solid var(--border)">${noteFold('tp-rule', '고르는 기준 · 매수 추천이 아닙니다', `
      시가총액 상위 1,400종목 안에서만 고릅니다.<br>
      <b style="color:var(--text1)">주도 업종</b> = 6개월 흐름과 기관·외국인 매수가 모두 상위인 업종 안에서, 수급 위치가 최근 60거래일 하위 25%인 종목입니다.
      그중 오른 종목 가운데 거래대금 상위 100, 실적 전망 상향, 250일 신고가, 같은 업종에 신고가 3개 이상 가운데 하나라도 맞아야 합니다.
      이유가 많은 차례, 같으면 코스피보다 힘이 센 차례입니다.<br>
      <b style="color:var(--text1)">힘이 센 종목</b> = RS 70 이상이면서 기관이나 외국인 매수가 상위 150이고, 수급 위치가 하위 25%인 종목입니다. RS가 높은 차례입니다. 매수 목록은 하루 늦게 나와 보통 전 거래일 값입니다.<br>
      <b style="color:var(--text1)">많이 산 종목</b> = 매수나 거래대금이 많은 차례입니다. 기관은 사모펀드, 투자신탁, 연기금을 합친 순위이고, '기관 시총 대비'는 산 금액을 시가총액으로 나눠 봅니다.
      P는 최근 60거래일 안에서 수급의 위치입니다(0이 가장 낮고 100이 가장 높음). 처음에는 하위 25%만 보이고 '전체 보기'를 누르면 목록이 다 나옵니다. 종목을 누르면 수급 차트를 볼 수 있습니다.<br>
      ${list.some(r => r.f.rsm != null) ? RS_MEAN + '.' : ''} 기업 분석 표의 후보 A·B와 같은 판정입니다.`)}
    </div>`;
}
