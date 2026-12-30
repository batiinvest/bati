// us-126.js — '미국 52주 전략' 페이지의 둘째 전략 '126일 보유' (12-30)
// [원본] 태린이아빠 코랩 코드 '미국 52주 신고가 전략 참고 할만한 전략(매매횟수가 적음)' — MODEL C + 52W / Rotation_B + FIXED 126D
//   원본이 내는 차례 그대로: 지금 시장 판정 → 전략 성과 → Rotation_B 거래 성과 → 연도별 → 판정별 날 수 → 현재 보유 → 오늘 시작한다면 → 후보 10 → 그림 넷
// [원본과 다른 점] 원본의 엑셀 저장은 없다. 최근 거래 30건을 더 보인다. 숫자는 원본 코드와 세 날짜에서 모두 같다(12-30 대조).
// 데이터: market_snapshot(kind = 'us_126') — 백엔드 collect_us_126.py, 매일 07:30 · 08:40
// 의존: config.js (sb, escapeHtml, chartTheme, SERIES_PAL, dateTick, textA, noteFold, loadingHTML), Chart.js, us-52w.js의 _u5* 숫자 도우미와 u5-* 꾸밈

const U126 = { p: null, charts: [] };
const U126_O = { '52W': ['52주 신고가', 'u5-o-52'], ROT: ['순위 급등', 'u5-o-rot'] };
const _u126Tag = o => `<span class="u5-tag ${U126_O[o]?.[1] || ''}">${U126_O[o]?.[0] || '—'}</span>`;
const _u126Etf = x => `<b>${escapeHtml(x.t)}</b><small>${escapeHtml(x.n || '')}</small>`;
const _u126Pct = (v, d = 2) => `<span style="color:${_u5Color(v)}">${_u5Signed(v, d, '%')}</span>`;

function u126Unload() { U126.charts.forEach(c => c.destroy()); U126.charts = []; }

async function u126Load() {
  const body = document.getElementById('u5-body');
  if (!body) return;
  if (!U126.p) {
    body.innerHTML = loadingHTML();
    try {
      const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', 'us_126').order('base_date', { ascending: false }).limit(1);
      if (error) throw error;
      U126.p = data?.[0]?.payload || null;
    } catch (e) {
      console.warn('[126일 보유 전략]', e);
      if (body.isConnected && U52.view === '126') body.innerHTML = `<div class="u5-msg">불러오지 못했습니다. ${escapeHtml(e.message || '')}</div>`;
      return;
    }
  }
  if (!body.isConnected || U52.view !== '126') return;
  if (!U126.p) { body.innerHTML = '<div class="u5-msg">아직 계산된 날이 없습니다. 매일 아침 7시 30분에 채워집니다.</div>'; return; }
  u126Render(body, U126.p);
}

function u126Render(body, p) {
  const s = p.now, m = p.perf.mine, b = p.perf.spy, r = p.rot, full = s.full, days = p.regime.full + p.regime.rot || 1;
  document.getElementById('u5-asof').innerHTML = `<b>${escapeHtml(p.asof)} 미국 종가 기준</b> · ${escapeHtml(p.start)}부터 · 업종 ETF ${p.n}개`;
  const cond = (name, v, hint, ok) => `<div class="u5-ex-row u5-cond"><span>${name}</span><b>${v}</b><em class="${ok ? 'km-on' : 'km-off'}" title="${hint}">${ok ? '충족' : '미충족'}</em></div>`;
  const perf = [['연 수익률', `${_u5Num(m.cagr)}%`, `${_u5Num(b.cagr)}%`], ['최대 낙폭', `${_u5Num(m.mdd)}%`, `${_u5Num(b.mdd)}%`], ['샤프', _u5Num(m.sharpe), _u5Num(b.sharpe)], ['소르티노', _u5Num(m.sortino), _u5Num(b.sortino)],
    ['칼마', _u5Num(m.calmar), _u5Num(b.calmar)], ['처음의 몇 배', `${_u5Num(m.mult)}배`, `${_u5Num(b.mult)}배`], ['평균 투자 비중', `${_u5Num(m.inv)}%`, '—'], ['평균 보유 종목', _u5Num(m.hold), '—'], ['누적 회전율', _u5Num(m.turn), '—']];
  const holdTbl = `<table class="u5-tbl tg-stack ph-rows"><thead><tr><th>ETF</th><th style="text-align:left">산 이유</th><th>비중</th><th>산 날</th><th>산 값</th><th>지금</th><th>수익률</th><th>보유일</th><th>남은 날</th></tr></thead><tbody>${p.hold.map(x => `<tr>
      <td class="u5-name ph-1">${_u126Etf(x)}</td><td class="ph-2">${_u126Tag(x.o)}</td><td class="u5-n ph-3" data-label="비중">${_u5Num(x.w)}%</td><td class="u5-n ph-3" data-label="산 날">${_u5MD(x.d)}</td>
      <td class="u5-n ph-x">${_u5Num(x.p)}</td><td class="u5-n ph-x">${_u5Num(x.c)}</td><td class="u5-n ph-1r"><b>${_u126Pct(x.r)}</b></td>
      <td class="u5-n ph-3" data-label="보유">${x.days}일</td><td class="u5-n ph-2r" data-label="남은 날">${x.left}일</td></tr>`).join('')}</tbody></table>`;
  // 오늘 시작한다면 · 후보 10 — 판정에 따라 보는 칸이 다르다(원본과 같음)
  const facts = full
    ? [['SPY 대비 6개월', x => _u126Pct(x.rs), 'ph-1r'], ['강도 순위', x => x.rk ?? '—', 'ph-3'], ['52주 고점까지', x => _u5Signed(x.gap, 2, '%'), 'ph-3']]
    : [['SPY 대비 5일', x => _u126Pct(x.rs5), 'ph-1r'], ['20일 순위', x => x.rk ?? '—', 'ph-3'], ['순위 변화', x => x.up == null ? '—' : `${x.up > 0 ? '▲' : x.up < 0 ? '▼' : ''}${Math.abs(x.up)}`, 'ph-3'], ['20일 고점까지', x => _u5Signed(x.gap, 2, '%'), 'ph-3']];
  const checks = full ? ['강도 상위 20', '52주 신고가'] : ['5일 강도', '순위 10계단', '20일 신고가'];
  const cells = x => facts.map(([l, f, c]) => `<td class="u5-n ${c}" data-label="${l}">${f(x)}</td>`).join('');
  const head = facts.map(f => `<th>${f[0]}</th>`).join('');
  body.innerHTML = `
    <div class="u5-top">
      <div class="card u5-state">
        <div class="u5-k">지금 새로 산다면</div>
        <div class="u5-status">${full ? '52주 신고가 종목' : '순위 급등 종목'}</div>
        <div class="u5-sub">${full ? '두 조건이 모두 맞아, 6개월 강도 상위 20 가운데 52주 신고가를 넘은 ETF를 삽니다.' : '두 조건이 함께 맞지 않아, 순위가 갑자기 오른 ETF를 삽니다.'}</div>
        <div class="u5-ex">
          <div class="u5-ex-h">시장 판정 <span>둘 다 맞아야 52주 신고가 종목을 삽니다</span></div>
          ${cond(`52주 고점에 가까운 정도 <small>(기준 ${_u5Num(s.cut * 100)}% 이상)</small>`, `${_u5Num(s.ah * 100)}%`, '최근 252거래일의 60% 자리', s.ah >= s.cut)}
          ${cond('120일선 위 ETF 비율 <small>(기준 60% 이상)</small>', `${_u5Num(s.wide)}%`, '60% 이상', s.wide >= 60)}
          <div class="u5-ex-f">${escapeHtml(p.start)}부터 ${days.toLocaleString('ko-KR')}거래일 가운데 신고가를 산 날은 <b>${p.regime.full}일(${_u5Num(p.regime.full / days * 100)}%)</b>, 순위 급등을 산 날은 <b>${p.regime.rot}일(${_u5Num(p.regime.rot / days * 100)}%)</b>입니다.</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header card-header--wrap"><span class="card-title">전략 성과</span><span class="card-sub ph-on">SPY를 그냥 들고 있을 때와 비교</span></div>
        <table class="u5-tbl u126-t"><thead><tr><th></th><th>전략</th><th>SPY</th></tr></thead><tbody>${perf.map(([n, a, c]) => `<tr><td>${n}</td><td class="u5-n"><b>${a}</b></td><td class="u5-n">${c}</td></tr>`).join('')}</tbody></table>
      </div>
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="card-header card-header--wrap"><span class="card-title">현재 보유</span><span class="card-sub ph-on">산 날부터 126거래일을 채우면 팝니다</span></div>
      ${p.hold.length ? `<div class="u5-scroll u126-s">${holdTbl}</div>` : '<div class="u5-msg">보유 종목이 없습니다.</div>'}
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="card-header card-header--wrap"><span class="card-title">1달러가 얼마가 됐나</span><span class="card-sub">${escapeHtml(p.start)} = 1</span></div>
      <div class="u5-chart u5-chart-lg"><canvas id="u126-eq" role="img" aria-label="전략과 SPY의 자산 곡선"></canvas></div>
      <div class="ue-legend">${_u126Lg([['126일 보유 전략', SERIES_PAL[1]], ['SPY', 'var(--text2)']])}</div>
      <div class="u126-h">고점에서 떨어진 폭</div>
      <div class="u5-chart"><canvas id="u126-dd" role="img" aria-label="전략과 SPY의 낙폭"></canvas></div>
      <div style="height:.8rem"></div>
    </div>

    <div class="u5-grid">
      <div class="card">
        <div class="card-header card-header--wrap"><span class="card-title">연도별 수익률</span></div>
        <table class="u5-tbl u126-t"><thead><tr><th>연도</th><th>전략</th><th>SPY</th></tr></thead><tbody>${p.years.map(([y, a, c]) => `<tr><td>${y}</td><td class="u5-n"><b>${_u126Pct(a)}</b></td><td class="u5-n">${_u126Pct(c)}</td></tr>`).join('')}</tbody></table>
      </div>
      <div class="card">
        <div class="card-header card-header--wrap"><span class="card-title">순위 급등으로 산 거래</span><span class="card-sub ph-on">팔린 것만</span></div>
        ${r.n ? `<table class="u5-tbl u126-t"><tbody>${[['거래 수', `${r.n}건`], ['평균 수익률', _u126Pct(r.avg)], ['가운데 값', _u126Pct(r.med)], ['오른 비율', `${_u5Num(r.win)}%`], ['번 돈 ÷ 잃은 돈', _u5Num(r.pf)], ['평균 보유일', `${_u5Num(r.days, 1)}일`], ['가장 나빴던 거래', _u126Pct(r.worst)], ['가장 좋았던 거래', _u126Pct(r.best)]]
          .map(([n, v]) => `<tr><td>${n}</td><td class="u5-n">${v}</td></tr>`).join('')}</tbody></table>` : '<div class="u5-msg">아직 팔린 거래가 없습니다.</div>'}
      </div>
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="card-header card-header--wrap"><span class="card-title">오늘 처음 시작한다면</span><span class="card-sub ph-on">${p.fresh.items.length ? `투자 ${p.fresh.items.length * 25}% · 현금 ${100 - p.fresh.items.length * 25}%` : '현금 100%'}</span></div>
      ${p.fresh.items.length ? `<div class="u5-scroll u126-s"><table class="u5-tbl tg-stack ph-rows"><thead><tr><th>ETF</th><th style="text-align:left">산 이유</th><th>비중</th><th>종가</th>${head}</tr></thead><tbody>${p.fresh.items.map(x => `<tr>
        <td class="u5-name ph-1">${_u126Etf(x)}</td><td class="ph-2">${_u126Tag(p.fresh.o)}</td><td class="u5-n ph-2r" data-label="비중">${_u5Num(x.w, 0)}%</td><td class="u5-n ph-3" data-label="종가">${_u5Num(x.c)}</td>${cells(x)}</tr>`).join('')}</tbody></table></div>`
        : '<div class="u5-msg">오늘 조건에 맞는 ETF가 없습니다.</div>'}
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="card-header card-header--wrap"><span class="card-title">다음 후보 10</span><span class="card-sub ph-on">지금 들고 있는 것은 뺐습니다</span></div>
      <div class="u5-scroll u126-s"><table class="u5-tbl tg-stack ph-rows"><thead><tr><th>ETF</th><th style="text-align:left">맞은 조건</th><th>종가</th>${head}</tr></thead><tbody>${p.pool.map(x => `<tr>
        <td class="u5-name ph-1">${_u126Etf(x)}</td><td class="ph-2 ph-grow">${checks.map((c, i) => `<span class="uf-tag u126-ck${x.ok[i] ? ' on' : ''}">${x.ok[i] ? '' : '<s>'}${c}${x.ok[i] ? '' : '</s>'}</span>`).join('')}</td><td class="u5-n ph-x">${_u5Num(x.c)}</td>${cells(x)}</tr>`).join('')}</tbody></table></div>
    </div>

    <div class="u5-grid">
      <div class="card"><div class="card-header card-header--wrap"><span class="card-title">52주 고점에 가까운 정도</span></div>
        <div class="u5-chart"><canvas id="u126-ah" role="img" aria-label="52주 고점에 가까운 정도와 기준"></canvas></div><div class="ue-legend">${_u126Lg([['ETF 평균', SERIES_PAL[0]], ['기준', 'var(--warn)']])}</div></div>
      <div class="card"><div class="card-header card-header--wrap"><span class="card-title">120일선 위 ETF 비율</span></div>
        <div class="u5-chart"><canvas id="u126-wd" role="img" aria-label="120일선 위 ETF 비율"></canvas></div><div class="ue-legend">${_u126Lg([['비율', SERIES_PAL[0]], ['기준 60%', 'var(--warn)']])}</div></div>
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="card-header card-header--wrap"><span class="card-title">최근 거래</span><span class="card-sub ph-on">새것부터 ${p.trades.length}건</span></div>
      <div class="u5-scroll"><table class="u5-tbl u126-t"><thead><tr><th>신호 날</th><th style="text-align:left">ETF</th><th></th><th>값</th><th>수익률</th></tr></thead><tbody>${[...p.trades].reverse().map(t => `<tr>
        <td>${escapeHtml(t.d.slice(2).replace(/-/g, '.'))}</td><td style="text-align:left"><b>${escapeHtml(t.t)}</b></td><td class="u5-n"><b class="u5-act ${t.a === 'BUY' ? 'buy' : 'sell'}">${t.a === 'BUY' ? '매수' : '매도'}</b></td><td class="u5-n">${_u5Num(t.p)}</td>
        <td class="u5-n">${t.net == null ? '' : _u126Pct(t.net)}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="u5-foot">${noteFold('u126', '규칙과 계산 방법', `
      <b>종목</b>은 미국 업종 ETF 54개이고 SPY가 기준입니다. 야후 수정 종가 6년을 씁니다.<br>
      <b>시장 판정</b>은 두 가지를 봅니다. 52주 고점에 가까운 정도는 ETF마다 종가를 최근 252거래일 최고 종가로 나눠 평균한 값이고, 지난 252거래일의 60% 자리보다 높아야 합니다. 120일선 위 ETF 비율은 60% 이상이어야 합니다.<br>
      <b>둘 다 맞으면</b> 6개월 동안 SPY보다 강한 상위 20 가운데 종가가 앞선 252거래일 최고를 넘은 ETF를 강한 순서로 삽니다.<br>
      <b>아니면</b> 5일 수익률이 SPY보다 높고, 20일 강도 순위가 10거래일 전보다 10계단 넘게 오르고, 앞선 20일 최고를 넘은 ETF를 많이 오른 순서로 삽니다.<br>
      <b>파는 때</b>는 126거래일이 지났을 때뿐입니다. 평균선이 깨지거나 시장 판정이 바뀌어도 팔지 않습니다.<br>
      <b>비중</b>은 종목마다 25%까지, 최대 4종목입니다. 광산 ETF와 클린에너지 ETF는 저마다 하나만 삽니다.<br>
      <b>체결</b>은 종가에서 신호를 보고 다음 거래일부터 수익을 셉니다. 사고팔 때마다 0.1%를 뺍니다.<br>
      태린이아빠 '미국 52주 신고가 전략 참고 할만한 전략'과 같은 계산입니다.`)}</div>`;
  _u126Draw(p.curve);
}

const _u126Lg = a => a.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('');

function _u126Draw(c) {
  u126Unload();
  const t = chartTheme(), warn = getComputedStyle(document.documentElement).getPropertyValue('--warn').trim();
  const draw = (id, sets, fmt, y = {}) => {
    const cv = document.getElementById(id);
    if (!cv) return;
    U126.charts.push(new Chart(cv.getContext('2d'), {
      type: 'line',
      data: { labels: c.d, datasets: sets.map(([label, data, col, w = 1.7, dash]) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: w, borderDash: dash || [], pointRadius: 0, pointHoverRadius: 3, spanGaps: true })) },
      options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, callbacks: { label: k => ` ${k.dataset.label} ${fmt(k.parsed.y)}` } } },
        scales: { x: { grid: { display: false }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 7, maxRotation: 0, callback: dateTick(c.d) } },
          y: { grid: { color: t.grid }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 6, callback: v => fmt(v, true) }, ...y } } },
    }));
  };
  const fall = a => { let top = 0; return a.map(v => { top = Math.max(top, v); return (v / top - 1) * 100; }); };
  const pct = d => (v, axis) => `${_u5Num(v, axis ? 0 : d)}%`;
  draw('u126-eq', [['전략', c.mine, SERIES_PAL[1], 2], ['SPY', c.spy, t.tick]], (v, axis) => `${_u5Num(v, axis ? 1 : 3)}`);
  draw('u126-dd', [['전략', fall(c.mine), SERIES_PAL[1]], ['SPY', fall(c.spy), t.tick, 1.3]], pct(2), { max: 0 });
  draw('u126-ah', [['ETF 평균', c.ah.map(v => v == null ? null : v * 100), SERIES_PAL[0]], ['기준', c.cut.map(v => v == null ? null : v * 100), warn, 1.3]], pct(2));
  draw('u126-wd', [['비율', c.wide, SERIES_PAL[0]], ['기준', c.d.map(() => 60), warn, 1.3, [5, 4]]], pct(1), { min: 0, max: 100 });
}
