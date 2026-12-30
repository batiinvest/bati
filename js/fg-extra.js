// fg-extra.js — 공포 · 탐욕 카드 아래의 추가 그림 (12-30)
// [원본] 태린이아빠 '미국 / 한국 피어앤그리드 오실레이터' 코랩 코드에서 지수 그림 뒤에 이어지는 것들
//   미국(QQQ · SPY, 최근 6개월)  SuperMA와 거리% · Elder Impulse · TD Setup
//   한국(코스피 · 코스닥, 최근 1년) Elder Impulse · TD Setup · 개인 항복(코스피 등락 × 개인 순매수)
// [원본과 다른 점] 원본은 그림을 세로로 늘어놓는다. 여기는 단추로 하나씩 본다. 색은 앱 규칙대로 오름 빨강 · 내림 파랑(원본은 초록 · 빨강), 엇갈림은 회색.
//   개인 항복 그림에서 겹치는 날짜 글자는 뺐다(점을 누르면 날짜가 보인다).
// 데이터: market_snapshot(kind = 'fg_extra_us' · 'fg_extra_kr') — 백엔드 collect_fg_extra.py가 계산
// 의존: config.js (sb, escapeHtml, chartTheme, textA, SERIES_PAL, noteFold, dateTick), Chart.js, fear-greed.js(FG) · us-market.js(USM)

const FX = {
  us: { box: 'usfg-extra', kind: 'fg_extra_us', view: 'sma', p: null, chart: null, asked: false },
  kr: { box: 'fg-extra', kind: 'fg_extra_kr', view: 'imp', p: null, chart: null, asked: false },
};
const FX_VIEWS = {
  us: [['sma', '긴 평균과의 거리'], ['imp', '추세의 색'], ['td', '며칠째 오르내리나']],
  kr: [['imp', '추세의 색'], ['td', '며칠째 오르내리나'], ['cap', '개인이 던지는 날']],
};
const FX_NOTE = {
  sma: '20 · 60 · 120 · 200일 평균 넷을 다시 평균한 것이 긴 평균(SuperMA)입니다. 거리는 (가격 − 긴 평균) ÷ 긴 평균입니다. 배당을 반영하지 않은 종가로 셈합니다.',
  imp: '엘더 임펄스입니다. 13일 지수평균과 MACD 막대(12 · 26 · 9)가 전날보다 함께 오르면 빨강, 함께 내리면 파랑, 엇갈리면 회색입니다.',
  td: 'TD 셋업을 원저자가 고친 셈법입니다. <b>오름</b>은 나흘 전보다 높게 끝난 날이, <b>내림</b>은 이틀 전보다 낮게 끝난 날이 며칠째 이어지는지 셉니다. 끊기면 0으로 돌아갑니다. 흔히 9에 가까워지면 그 흐름이 지친 것으로 봅니다.',
  cap: '가로는 코스피 하루 등락률, 세로는 그날 개인의 코스피 순매수입니다. 왼쪽 아래 칸은 지수가 내리는데 개인도 판 날입니다. 이런 날이 2거래일 이어지면 개인 항복 후보로 봅니다. 점선은 두 값의 관계를 곧은 선으로 나타낸 것입니다.',
};
const _fxSym = m => m === 'us' ? (USM.market === 'spx' ? 'SPY' : 'QQQ') : FG.market;
const _fxName = m => m === 'us' ? _fxSym('us') : FG.market === 'kospi' ? '코스피' : '코스닥';
const _fxN = (v, d = 2) => v == null ? '—' : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
const _fxS = (v, d = 2) => v == null ? '—' : (v > 0 ? '+' : '') + _fxN(v, d);

function fxUnload(m) { FX[m].chart?.destroy(); FX[m].chart = null; }
function fxView(m, v) { FX[m].view = v; fxRender(m); }

/** 카드가 다시 그려질 때마다 부른다. 자료는 처음 한 번만 받는다. */
async function fxRender(m) {
  const s = FX[m], box = document.getElementById(s.box);
  if (!box) return;
  if (!s.p && !s.asked) {
    s.asked = true;
    try {
      const { data, error } = await sb.from('market_snapshot').select('payload').eq('kind', s.kind).order('base_date', { ascending: false }).limit(1);
      if (error) throw error;
      s.p = data?.[0]?.payload || null;
    } catch (e) { console.warn('[공포탐욕 추가]', e); }
    s.asked = false;
  }
  if (!box.isConnected || !s.p) return;
  fxUnload(m);
  const it = s.p.items[_fxSym(m)], cap = s.view === 'cap', key = `fx-${m}`;
  box.innerHTML = `<div class="fx">
    <div class="fx-bar" role="group" aria-label="추가 그림">${FX_VIEWS[m].map(([k, l]) =>
      `<button class="chip chip-sm${k === s.view ? ' active' : ''}" aria-pressed="${k === s.view}" onclick="fxView('${m}','${k}')">${l}</button>`).join('')}</div>
    <div class="fx-say">${cap ? _fxCapSay(s.p.cap) : _fxSay(s.view, it, _fxName(m))}</div>
    <div class="fx-cv${cap ? ' fx-cap' : ''}"><canvas id="${key}" role="img" aria-label="${escapeHtml(FX_VIEWS[m].find(x => x[0] === s.view)[1])}"></canvas></div>
    <div class="ue-legend">${_fxLegend(s.view, _fxName(m), s.p.cap)}</div>
    ${noteFold(key, '읽는 법', FX_NOTE[s.view] + (cap && m === 'kr' && FG.market === 'kosdaq' ? ' 이 그림은 코스피만 봅니다.' : ''))}</div>`;
  const cv = document.getElementById(key);
  s.chart = cap ? _fxCap(cv, s.p.cap) : _fxLine(cv, s.view, it, _fxName(m));
}

function _fxSay(view, it, name) {
  const at = k => it[k][it[k].length - 1], day = `${+at('d').slice(5, 7)}월 ${+at('d').slice(8)}일`;
  if (view === 'sma') return `${day} ${name}는 긴 평균보다 <b>${_fxN(Math.abs(at('gap')), 1)}% ${at('gap') >= 0 ? '위' : '아래'}</b>입니다. (종가 ${_fxN(at('p'))}, 긴 평균 ${_fxN(at('sma'))})`;
  if (view === 'td') return `${day} ${name}는 ${at('sell') ? `<b>오름 ${at('sell')}일째</b>` : at('buy') ? `<b>내림 ${at('buy')}일째</b>` : '어느 쪽으로도 이어지지 않았습'}${at('sell') || at('buy') ? '입니다' : '니다'}.${at('sell') && at('buy') ? ` 내림도 ${at('buy')}일째입니다.` : ''}`;
  let n = 1;
  while (n < it.imp.length && it.imp[it.imp.length - 1 - n] === at('imp')) n++;
  return `${day} ${name}는 <b>${{ 1: '오르는 힘', '-1': '내리는 힘', 0: '엇갈림' }[at('imp')]}</b>이고 ${n}거래일째입니다.`;
}
function _fxCapSay(c) {
  const n = c.d.length - 1, day = `${+c.d[n].slice(5, 7)}월 ${+c.d[n].slice(8)}일`;
  const say = c.streak >= 2 ? `<b>개인 항복 후보</b>입니다. 지수 하락과 개인 순매도가 ${c.streak}거래일 이어졌습니다.` : c.streak === 1 ? '왼쪽 아래 칸에 들어왔습니다. 하루 더 확인해야 합니다.' : '개인 항복 신호가 없습니다.';
  return `${day} 코스피 ${_fxS(c.x[n])}%, 개인 순매수 ${_fxS(c.y[n])}조원으로 ${say}`;
}

function _fxLegend(view, name, c) {
  const line = (col, l, dash) => `<span><i style="${dash ? `height:0;border-top:1.5px dashed ${col};background:none` : `background:${col}`}"></i>${l}</span>`;
  const dot = (col, l) => `<span><i class="fx-dot" style="background:${col}"></i>${l}</span>`;
  if (view === 'sma') return line('var(--text1)', name) + line(SERIES_PAL[1], '긴 평균', true) + line(SERIES_PAL[4], '거리(오른쪽 눈금)');
  if (view === 'imp') return dot('var(--up)', '함께 오름') + dot('var(--down)', '함께 내림') + dot('var(--text3)', '엇갈림');
  if (view === 'td') return line('var(--text1)', name) + line('var(--up)', '오름(오른쪽 눈금)') + line('var(--down)', '내림(오른쪽 눈금)');
  const y = c.d[c.d.length - 1].slice(0, 4);
  return dot('var(--up)', '항복 후보(가장 최근)') + dot('var(--warn)', `${y}년 왼쪽 아래 하루`) + dot('var(--text1)', `${y}년`) + dot('var(--text3)', '지난해') + line('var(--text2)', `관계(상관 ${_fxN(c.corr)})`, true);
}

function _fxOpt(t, labels) {
  return {
    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8 } },
    scales: { x: { grid: { display: false }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 6, maxRotation: 0, callback: dateTick(labels) } } },
  };
}

function _fxLine(cv, view, it, name) {
  const t = chartTheme(), o = _fxOpt(t, it.d), tick = { color: t.tick, font: { size: 11 }, maxTicksLimit: 6 };
  const line = (label, data, col, x = {}) => ({ label, data, borderColor: col, backgroundColor: col, borderWidth: 1.6, pointRadius: 0, pointHoverRadius: 3, spanGaps: true, yAxisID: 'y', ...x });
  const sets = [line(name, it.p, t.body)];
  o.scales.y = { grid: { color: t.grid }, ticks: { ...tick, callback: v => v.toLocaleString('ko-KR') } };
  const right = x => { o.scales.y1 = { position: 'right', grid: { drawOnChartArea: false }, ...x, ticks: { ...tick, ...x.ticks } }; };
  if (view === 'sma') {
    sets.push(line('긴 평균', it.sma, SERIES_PAL[1], { borderDash: [5, 4] }), line('거리', it.gap, SERIES_PAL[4], { yAxisID: 'y1', borderWidth: 1.3 }));
    right({ ticks: { callback: v => `${_fxN(v, 0)}%` } });
  } else if (view === 'td') {
    sets.push(line('오름', it.sell, t.up, { yAxisID: 'y1', borderWidth: 1.3 }), line('내림', it.buy, t.down, { yAxisID: 'y1', borderWidth: 1.3 }));
    right({ min: 0, max: Math.max(...it.sell, ...it.buy) + 2, ticks: { precision: 0 } });
  } else {
    const col = it.imp.map(v => v === 1 ? t.up : v === -1 ? t.down : t.dim);
    Object.assign(sets[0], { borderWidth: 1, pointRadius: innerWidth < 760 ? 1.8 : 2.6, pointBackgroundColor: col, pointBorderColor: col });
  }
  o.plugins.tooltip.callbacks = { label: c => c.parsed.y == null ? null
    : ` ${c.dataset.label} ${c.dataset.label === '거리' ? _fxS(c.parsed.y) + '%' : c.dataset.yAxisID === 'y1' ? c.parsed.y + '일째' : _fxN(c.parsed.y)}${view === 'imp' ? { 1: ' · 함께 오름', '-1': ' · 함께 내림', 0: ' · 엇갈림' }[it.imp[c.dataIndex]] ?? '' : ''}` };
  return new Chart(cv.getContext('2d'), { type: 'line', data: { labels: it.d, datasets: sets }, options: o });
}

function _fxCap(cv, c) {
  const t = chartTheme(), n = c.d.length, year = c.d[n - 1].slice(0, 4), warn = getComputedStyle(document.documentElement).getPropertyValue('--warn').trim();
  const pts = c.d.map((d, i) => ({ d, x: c.x[i], y: c.y[i], cap: !!c.run && i >= c.run[0] && i <= c.run[1], q3: c.x[i] < 0 && c.y[i] < 0, now: d.slice(0, 4) === year }));
  const [mx, my] = c.lim, lo = Math.min(...c.x), hi = Math.max(...c.x), at = x => c.fit[0] * x + c.fit[1];
  const set = (label, f, col, r) => ({ type: 'scatter', label, data: pts.filter(f), backgroundColor: col, borderColor: textA(.35), borderWidth: .6, pointRadius: r, pointHoverRadius: r + 2 });
  const axis = (max, title) => ({ min: -max, max, grid: { color: k => k.tick.value === 0 ? textA(.45) : t.grid }, title: { display: true, text: title, color: t.tick, font: { size: 11 } }, ticks: { color: t.tick, font: { size: 11 }, maxTicksLimit: 9 } });
  return new Chart(cv.getContext('2d'), {
    data: { datasets: [
      set('항복 후보', p => p.cap, t.up, 6),
      set('왼쪽 아래', p => p.now && p.q3 && !p.cap, warn, 4.5),
      set('올해', p => p.now && !p.q3 && !p.cap, t.body, 3.5),
      set('지난해', p => !p.now && !p.cap, t.dim, 3),
      { type: 'line', label: '_fit', data: [{ x: lo, y: at(lo) }, { x: hi, y: at(hi) }], borderColor: t.tick, borderDash: [2, 4], borderWidth: 1.6, pointRadius: 0, pointHoverRadius: 0 },
    ] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'nearest', intersect: true },
      plugins: { legend: { display: false }, tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, borderColor: textA(.2), borderWidth: 1, padding: 8, filter: i => i.dataset.label !== '_fit',
        callbacks: { title: a => a[0]?.raw.d || '', label: i => ` 코스피 ${_fxS(i.raw.x)}% · 개인 ${_fxS(i.raw.y)}조원` } } },
      scales: { x: axis(mx, '코스피 하루 등락률(%)'), y: axis(my, '개인 순매수(조원)') },
    },
    plugins: [{
      id: 'fxCap',
      beforeDatasetsDraw({ ctx, chartArea: a, scales: { x, y } }) {        // 왼쪽 아래 칸
        ctx.save(); ctx.globalAlpha = .1; ctx.fillStyle = t.up;
        ctx.fillRect(a.left, y.getPixelForValue(0), x.getPixelForValue(0) - a.left, a.bottom - y.getPixelForValue(0));
        ctx.restore();
      },
      afterDatasetsDraw({ ctx, chartArea: a, scales: { x, y } }) {         // 올해 크게 움직인 날의 날짜(원본 조건) — 다른 글자나 점과 겹치면 뺀다
        const dots = pts.map(p => [x.getPixelForValue(p.x), y.getPixelForValue(p.y)]), used = [];
        const fits = b => b[0] >= a.left && b[2] <= a.right && b[1] >= a.top && b[3] <= a.bottom && !dots.some(d => d[0] > b[0] && d[0] < b[2] && d[1] > b[1] && d[1] < b[3]) && !used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
        ctx.save(); ctx.font = '11px Pretendard, sans-serif'; ctx.textBaseline = 'middle';
        pts.filter(p => p.now && (p.cap || Math.abs(p.x) >= 5 || Math.abs(p.y) >= 1.5)).sort((p, q) => q.cap - p.cap || Math.abs(q.y) / my + Math.abs(q.x) / mx - Math.abs(p.y) / my - Math.abs(p.x) / mx).forEach(p => {
          const s = `${+p.d.slice(5, 7)}/${+p.d.slice(8)}`, w = ctx.measureText(s).width, px = x.getPixelForValue(p.x), py = y.getPixelForValue(p.y) + (p.y >= 0 ? -11 : 12), left = p.x >= 0 ? px + 5 : px - 5 - w;
          const box = [left - 1, py - 7, left + w + 1, py + 7];
          if (!fits(box)) return;
          used.push(box); ctx.fillStyle = p.cap ? t.up : t.tick; ctx.fillText(s, left, py);
        });
        ctx.restore();
      },
    }],
  });
}
