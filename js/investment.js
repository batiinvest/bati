// investment.js — 오늘의 시황 페이지

// ── 전체 지표 정의 ──
const INV_ALL_METRICS = [
  { col:'sp500',   name:'S&P500',   group:'미국',   color:'#2AABEE' },  // 하늘파랑
  { col:'nasdaq',  name:'나스닥',    group:'미국',   color:'#ff6b35' },  // 주황
  { col:'dow',     name:'다우',      group:'미국',   color:'#a259ff' },  // 보라
  { col:'kospi',   name:'코스피',    group:'한국',   color:'#2dce89' },  // 초록
  { col:'kosdaq',  name:'코스닥',    group:'한국',   color:'#ffd600' },  // 노랑
  { col:'bitcoin', name:'비트코인', group:'암호화폐', color:'#f7931a' },  // 비트코인 오렌지
  { col:'usd_krw', name:'USD/KRW',  group:'환율',   color:'#f5365c' },  // 빨강
  { col:'jpy_krw', name:'JPY/KRW',  group:'환율',   color:'#fb6340' },  // 주황빨강
  { col:'eur_krw', name:'EUR/KRW',  group:'환율',   color:'#ffc107' },  // 황금
  { col:'wti',     name:'WTI',      group:'원자재', color:'#8b5cf6' },  // 연보라
  { col:'gold',    name:'금',        group:'원자재', color:'#f59e0b' },  // 금색
  { col:'vix',     name:'VIX',      group:'기타',   color:'#64748b' },  // 회청
  { col:'us10y',   name:'미 금리',  group:'기타',   color:'#94a3b8' },  // 연회
];

// INV 네임스페이스 자체는 config.js에서 먼저 선언(로드 순서 문제 — market-overview 등이
// investment.js보다 먼저 로드되며 최상위에서 INV에 접근). 여기서는 시황 페이지 기본값만 주입한다.
//   selected·period: 지표 선택/기간 UI 상태
//   ── 구 window._* 수렴 (런타임 대입) ──
//   tab·highlighted·hovered: 시황 페이지 UI 상태
//   allMarketRows·macroData·marketBreadth·indMapData:
//     market-overview/chart-macro가 공유하는 시장 데이터 캐시
//   moSort·indBarChart: 섹션별 상태
INV.selected = new Set(['sp500','nasdaq','kospi','kosdaq']);
INV.period   = 7;

// (카드 SVG 아이콘 맵 _ICO → config.js로 이동 — 상세 모달 등 다른 파일도 공용 사용)

// ── 스켈레톤 리스트 헬퍼 ──
function _skelList(n=5, compact=false) {
  const h = compact ? 10 : 12, p = compact ? '5px 10px' : '7px 12px';
  return Array(n).fill(0).map(() =>
    `<div style="display:flex;align-items:center;gap:8px;padding:${p};border-bottom:1px solid var(--border)">` +
    `<span class="skeleton" style="width:18px;height:${h}px;border-radius:var(--radius-tag);flex-shrink:0"></span>` +
    `<span class="skeleton" style="flex:1;height:${h}px;border-radius:var(--radius-tag)"></span>` +
    `<span class="skeleton" style="width:44px;height:${h}px;border-radius:var(--radius-tag)"></span>` +
    `</div>`
  ).join('');
}

// ── 페이지 HTML ──
function pInvestment() {
  return `
  <!-- 휴대폰 위 네 칸 탭(12-20, invTabInit) — 카드 10장을 한 줄로 내려 보지 않게 오늘·업종·수급·종목으로 나눔.
       넓은 화면은 숨기고 카드 전부를 그대로 보여 준다 -->
  <nav class="tabs inv-tabs" id="inv-tabs" role="tablist" aria-label="시황 나눠 보기">
    ${_INV_TABS.map(t => `<button type="button" class="tab" role="tab" data-inv-tab="${t.k}" aria-selected="false" onclick="setInvTab('${t.k}')">${t.label}</button>`).join('')}
  </nav>
  <!-- 페이지 헤더 — 페이지 제목은 탑바가 보여 주므로 '오늘 한 줄' + 기준 시각·새로고침.
       오늘 한 줄(#inv-sum) = 아래 카드들의 결론만. 탑바의 지수·상승 종목 수와 바로 아래 크게 보이는 피어앤그리드는 넣지 않는다.
       휴대폰은 피어앤그리드 카드가 맨 위, 그다음 이 요약(한 줄에 하나씩), 기준 시각 순(12-24, style.css order) -->
  <div class="inv-head">
    <nav class="card inv-sum" id="inv-sum" aria-label="오늘 한 줄 — 누르면 그 카드로" hidden></nav>
    <div class="inv-head-meta">
      <div class="t-meta" id="inv-date"></div>
      <button class="btn btn-sm" id="inv-refresh-btn" onclick="refreshInvestment()">${_ICO.refresh}새로고침</button>
    </div>
  </div>

  <!-- 상단: 피어앤그리드 — 시장 심리(공포↔탐욕) 한눈에. 좌 차트 | 우 요약·구성 요소 (fear-greed.js) -->
  <!-- (구 '오늘의 시장 판단' 온도계+투자포인트 카드는 09-28 이 카드로 대체 — market-temperature/-insight.js 삭제) -->
  <div class="card card--hero inv-fold" id="fg-card" data-fold-card="fg" style="margin-bottom:1rem">
    <div class="card-header card-header--wrap">
      <span class="card-title">피어앤그리드</span>
      <span class="card-sub">시장 심리 0~100</span>
      <span id="fg-date" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:auto"></span>
      <div style="display:flex;gap:4px">
        <button class="chip chip-sm active" data-fg-market="kospi"  onclick="setFgMarket('kospi')" >코스피</button>
        <button class="chip chip-sm"        data-fg-market="kosdaq" onclick="setFgMarket('kosdaq')">코스닥</button>
      </div>
    </div>
    <!-- 오늘 위치 — 큰 숫자 + 한 문장 + 위치 자 (fear-greed.js _fgScaleHTML) -->
    <div id="fg-scale" class="fg-scale"></div>
    ${invFoldBtn('fg', '차트 · 구성 요소')}
    <div class="fg-grid inv-more">
      <!-- 좌: 지수·EMA20·시장 지수 차트 + 오실레이터 + 범례 -->
      <div class="fg-col-chart">
        <div id="fg-charts">
          <div style="padding:.75rem 1rem 0;position:relative;height:240px"><canvas id="fg-chart" role="img" aria-label="피어앤그리드와 지수 추이 차트 (기준선 20·50·80)"></canvas></div>
          <div class="fg-osc-cap">오실레이터 — 지수의 MACD에서 시그널을 뺀 값</div>
          <div style="padding:0 1rem .5rem;position:relative;height:70px"><canvas id="fg-osc-chart" role="img" aria-label="피어앤그리드 오실레이터 막대 차트"></canvas></div>
          <div id="fg-legend" class="fg-legend"></div>
        </div>
        <div id="fg-empty" style="display:none;padding:3rem 1rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))"></div>
      </div>
      <!-- 우: 원저자 규칙 + 구성 요소 -->
      <div class="fg-col-side">
        <div id="fg-rules"></div>
        <div style="padding:.6rem 1rem .75rem">
          <div id="fg-comp-h" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-bottom:4px">구성 요소별 탐욕 점수 (각 20%)</div>
          <div id="fg-comp"></div>
          <div style="font-size:calc(11px*var(--m-label));color:var(--text3);margin-top:8px;line-height:1.5">
            최근 1년 안에서 각 요소를 0~100으로 맞춘 상대 점수라, 새 고점·저점이 생기면 과거 값도 조금 바뀝니다.
          </div>
        </div>
      </div>
    </div>
    <div id="fg-extra" class="inv-more"></div>
  </div>

  <!-- 과매도·과매수(SIO) — 종목군 안의 투매·추격매수 쏠림 (sio.js, 11-12 태린이아빠 대시보드 이식) -->
  ${typeof pSio === 'function' ? pSio() : ''}

  <!-- 내 종목 현황 — 보유/관심 종목의 시세·오늘 공시·최근 보고서를 한눈에 -->
  <div class="card" id="my-stocks-card" style="margin-bottom:1rem">
    <div class="card-header card-header--wrap">
      <span class="card-title">${_ICO.doc}내 종목 현황</span>
      <span class="card-sub">시세 · 오늘 공시 · 최근 보고서</span>
    </div>
    <div id="ms-body" style="border-top:1px solid var(--border)">${_skelList(3, true)}</div>
  </div>

  <!-- 업종 보드 — 주도 업종·관심도(WICS 중분류 28개) · 쏠림지수(업종지수 26개) · 업종 국면(국내 월 화면과 같은 값), sector-lead.js.
       09-29 옛 '산업별 수급동향'(자체 산업 분류·4사분면, sector-rotation.js)을 이 카드로 대체 -->
  ${typeof pSectorLead === 'function' ? pSectorLead() : ''}

  <!-- 수급 3종 가로 배치(10-03 사용자 요청) — 기관/외국인 수급 · 투자자별 매매동향 · 신용융자 잔고.
       옛 2단(좌 수급 | 우 아이디어·공시) 레이아웃은 없앴다 -->
  <div class="inv-3col">

      <!-- 수급 요약 -->
      <div class="card" id="inv-flow-card" style="margin-bottom:0">
        <div class="card-header">
          <span class="card-title">${_ICO.flow}기관/외국인 수급</span>
          <span class="t-meta" id="flow-date-label">집계 중…</span>
        </div>
        <!-- 휴대폰: 세 칸을 세로로 쌓지 않고 하나만 — 전환 단추(setInvFlowCol). 넓은 화면은 단추 없이 세 칸 그대로 -->
        <div class="inv-seg" role="tablist" aria-label="수급 종목 고르기">
          ${[['both', '동시매수'], ['frgn', '외국인'], ['orgn', '기관']].map(([k, l]) =>
            `<button type="button" class="chip${(INV.flowCol || 'both') === k ? ' active' : ''}" role="tab" data-flow-col="${k}" aria-selected="${(INV.flowCol || 'both') === k}" onclick="setInvFlowCol('${k}')">${l}</button>`).join('')}
        </div>
        <div class="flow-grid" data-col="${INV.flowCol || 'both'}" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--border)">
          <div data-col="both">
            <div class="flow-col-h" style="padding:5px 8px;font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);background:var(--bg2);border-bottom:1px solid var(--border)">${_ICO.shuffle}동시매수</div>
            <div id="flow-body-both">${_skelList(6, true)}</div>
          </div>
          <div data-col="frgn" style="border-left:1px solid var(--border)">
            <div class="flow-col-h" style="padding:5px 8px;font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);background:var(--bg2);border-bottom:1px solid var(--border)">${_ICO.globe}외국인</div>
            <div id="flow-body-frgn">${_skelList(6, true)}</div>
          </div>
          <div data-col="orgn" style="border-left:1px solid var(--border)">
            <div class="flow-col-h" style="padding:5px 8px;font-size:calc(11px*var(--m-label));font-weight:600;color:var(--text1);background:var(--bg2);border-bottom:1px solid var(--border)">${_ICO.building}기관</div>
            <div id="flow-body-orgn">${_skelList(6, true)}</div>
          </div>
        </div>
      </div>

      <!-- 투자자별 매매동향 — 시장 전체 개인·외국인·기관 순매수 (market-investor.js) -->
      <div class="card inv-fold" id="mif-card" data-fold-card="mif" style="margin-bottom:0">
        <div class="card-header card-header--wrap">
          <span class="card-title">${_ICO.bar}투자자별 매매동향</span>
          <span class="card-sub">누가 사고 파나 — 개인·외국인·기관</span>
          <span id="mif-date" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:auto"></span>
          <div style="display:flex;gap:4px">
            <button class="chip chip-sm active" data-mif-market="kospi"  onclick="setMifMarket('kospi')" >코스피</button>
            <button class="chip chip-sm"        data-mif-market="kosdaq" onclick="setMifMarket('kosdaq')">코스닥</button>
          </div>
          <div class="inv-more" style="display:flex;gap:4px">
            ${[{d:90,l:'3달'},{d:180,l:'6달'},{d:365,l:'1년'},{d:0,l:'전체'}].map(({d,l})=>`
              <button class="chip chip-sm ${d===90?'active':''}" data-mif-period="${d}"
                onclick="setMifPeriod(${d})">${l}</button>
            `).join('')}
          </div>
        </div>
        <div id="mif-summary" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;border-top:1px solid var(--border)"></div>
        ${invFoldBtn('mif', '누적 차트 · 기간')}
        <div class="inv-more" style="padding:.75rem 1rem;position:relative;height:220px;border-top:1px solid var(--border)">
          <canvas id="mif-chart" role="img" aria-label="개인·외국인·기관 누적 순매수 추이 차트"></canvas>
          <div id="mif-empty" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">
            데이터 수집 중... (매일 18:20 업데이트)
          </div>
        </div>
      </div>

      <!-- 신용융자 잔고 추이 — KOFIA 신용공여 잔고 (credit-balance.js) -->
      <div class="card inv-fold" id="cb-card" data-fold-card="cb" style="margin-bottom:0">
        <div class="card-header card-header--wrap">
          <span class="card-title">${_ICO.bank}신용융자 잔고</span>
          <span class="card-sub">빚투 규모 — 레버리지 과열·위축</span>
          <span id="cb-date" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:auto"></span>
          <div class="inv-more" style="display:flex;gap:4px">
            ${[{d:90,l:'3달'},{d:180,l:'6달'},{d:365,l:'1년'},{d:0,l:'전체'}].map(({d,l})=>`
              <button class="chip chip-sm ${d===180?'active':''}" data-cb-period="${d}"
                onclick="setCbPeriod(${d})">${l}</button>
            `).join('')}
          </div>
        </div>
        <div id="cb-summary" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;border-top:1px solid var(--border)"></div>
        ${invFoldBtn('cb', '잔고 차트 · 기간')}
        <div class="inv-more" style="padding:.75rem 1rem;position:relative;height:220px;border-top:1px solid var(--border)">
          <canvas id="cb-chart" role="img" aria-label="코스피·코스닥 신용융자 잔고 추이 차트"></canvas>
          <div id="cb-empty" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">
            데이터 수집 중... (매일 19:00 업데이트)
          </div>
        </div>
      </div>

  </div>

      <!-- 지켜볼 종목 (전체 폭, taerin-picks.js) — 12-26 사용자 결정: 이름·모양을 저녁 마감 글 그림과 같게.
           12-27 사용자 결정: 첫 화면에 주도 업종과 힘이 센 종목을 함께.
           10-03 사용자 결정 '후보로만' — 옛 탭(주도주·신고가·실적급등·급등·전망)과 그 화면 코드는 없앴다 -->
      <div class="card" id="tp-card" style="margin-bottom:1rem">
        <div class="card-header card-header--wrap">
          <span class="card-title">${_ICO.target}지켜볼 종목 <span id="tp-count"></span></span>
          <span class="card-sub" id="tp-sub">수급이 낮은 종목만 골랐습니다</span>
          <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;margin-left:auto">
            <button class="chip chip-sm active" data-tp-filter="AB" onclick="setTpFilter('AB')">고른 종목</button>
            <button class="chip chip-sm"        data-tp-filter="C"  onclick="setTpFilter('C')">많이 산 종목</button>
            <button class="chip chip-sm"        data-tp-filter="D"  onclick="setTpFilter('D')">주가 흐름</button>
          </div>
        </div>
        <div id="tp-body" style="border-top:1px solid var(--border)">${_skelList(8, true)}</div>
      </div>

      <!-- 공시 피드 (전체 폭) -->
      <div class="card" id="inv-disc-card" style="margin-bottom:1rem">
        <div class="card-header">
          <span class="card-title">${_ICO.doc}오늘 실적 공시 종목</span>
          <span id="inv-disclosure-date" style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-left:8px"></span>
          <button id="inv-disclosure-expand-btn" class="btn btn-sm" style="margin-left:auto;font-size:calc(12px*var(--m-sub))"
            onclick="toggleAllDisclosures()">+ 전체 공시</button>
        </div>
        <div id="inv-disclosure-list" style="padding:.5rem 0">${_skelList(4)}</div>
        <div id="inv-all-disclosure" style="display:none;border-top:1px solid var(--border)">
          <div id="inv-all-disclosure-list" style="padding:.5rem 0">${_skelList(6)}</div>
        </div>
      </div>


  <!-- 이하: 상세 섹션들 (전체 너비) -->
  <div id="inv-tab-market" style="display:block">


    <!-- (산업별 수급동향 → '내 종목 현황' 카드 바로 아래로 이동) -->

    <!-- (종목별 수급 순위 → Zone C 심화 분석으로 이동) -->

    <!-- (주도 업종 → '내 종목 현황' 바로 아래 업종 보드로 이동) -->

    <!-- ⑦ 산업 동향 -->
    <div class="card inv-fold" id="inv-ind-card" data-fold-card="ind" style="margin-bottom:12px">
      <div class="card-header" style="flex-wrap:wrap;gap:4px;padding-bottom:6px">
        <span class="card-title">${_ICO.grid}산업 동향</span>
        <!-- US ETF 배너 -->
        <div id="inv-etf-banner" style="display:flex;gap:10px;align-items:center;margin-left:auto;font-size:calc(12px*var(--m-sub));flex-wrap:wrap">
          <span style="color:var(--text2)"><span class="loading"></span></span>
        </div>
      </div>
      <!-- KR 모니터링 현황 -->
      <div id="inv-industry-banner" style="padding:4px 1rem 6px;border-bottom:1px solid var(--border);font-size:calc(12px*var(--m-sub));display:flex;gap:10px;color:var(--text2)">
        <span><span class="loading"></span></span>
      </div>
      <div id="inv-industry-chart"></div>
    </div>

    <!-- Zone C — 심화 분석 (기본 접힘) -->
    <div id="inv-zonec-bar" onclick="toggleZoneC()" style="cursor:pointer;display:flex;align-items:center;gap:8px;
      padding:10px 14px;margin-bottom:12px;background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-sm)">
      <span style="font-size:calc(13px*var(--m-body));font-weight:600;color:var(--text1)">${_ICO.grid}심화 분석</span>
      <span class="card-sub">종목별 수급 · 거래대금 · 급등/급락 · 비교 차트</span>
      <span id="zonec-toggle" style="font-size:calc(12px*var(--m-sub));color:var(--text2);margin-left:auto">펼치기 ▾</span>
    </div>

    <div id="inv-zonec" style="display:none">

    <!-- ③-b 수급 지도 (종목별 수급 위치 × 5거래일 변화, 지연 로드) -->
    <div class="card" style="margin-bottom:12px">
      <div class="card-header card-header--wrap">
        <span class="card-title">${_ICO.bank}수급 지도 <span class="card-sub">(수급 위치와 5거래일 변화)</span></span>
      </div>
      <div style="padding:.75rem 1rem 0">
        ${typeof pFlowMap === 'function' ? pFlowMap() : ''}
      </div>
    </div>

    <!-- (52주 신고가 → '지켜볼 종목' 카드로 이동) -->

    <!-- ⑩ 거래대금 상위 -->
    <div class="card" style="margin-bottom:12px">
      <div class="card-header">
        <span class="card-title">${_ICO.coin}거래대금 상위</span>
        <span class="t-meta">최근 거래일 종가 기준</span>
      </div>
      <div id="inv-volume-body" style="display:grid;grid-template-columns:repeat(2,1fr);gap:0;border-top:1px solid var(--border)">
        ${_skelList(3)}
      </div>
    </div>

    <!-- ⑪ 흐름 비교 차트 (접기/펼치기) -->
    <div class="card" style="margin-bottom:12px">
      <div class="card-header" style="cursor:pointer" onclick="toggleTrendChart()">
        <span class="card-title">${_ICO.chart}흐름 비교 차트</span>
        <span id="inv-trend-toggle" style="font-size:calc(12px*var(--m-sub));color:var(--text2);margin-left:auto">접기 ▴</span>
      </div>
      <div id="inv-trend-body" style="display:block">
        <div style="flex-wrap:wrap;gap:8px;padding:.75rem 1rem;border-bottom:1px solid var(--border);display:flex;align-items:center">
          <div style="display:flex;gap:4px;margin-left:auto">
            ${[{d:7,l:'1주'},{d:30,l:'1달'},{d:90,l:'3달'}].map(({d,l})=>`
              <button class="chip chip-sm ${d===7?'active':''}" data-inv-period="${d}"
                onclick="setInvPeriod(${d})">${l}</button>
            `).join('')}
          </div>
        </div>
        <!-- 그룹 필터 버튼 -->
        <div style="padding:.5rem 1rem;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:4px;align-items:center">
          <span style="font-size:calc(11px*var(--m-label));color:var(--text2);margin-right:4px">그룹선택</span>
          ${['미국','한국','환율','원자재','기타'].map(g => `
            <button class="chip chip-sm"
              onclick="selectInvGroup('${g}')">${g}</button>
          `).join('')}
          <button class="chip chip-sm" style="margin-left:4px"
            onclick="selectInvGroup('')">전체해제</button>
        </div>
        <div style="padding:.75rem 1rem;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px" id="inv-metric-checks">
          ${INV_ALL_METRICS.map(m => `
            <label style="display:flex;align-items:center;gap:5px;cursor:pointer;padding:3px 8px;border-radius:100px;border:1px solid var(--border);font-size:calc(12px*var(--m-sub));user-select:none"
              id="inv-lbl-${m.col}">
              <input type="checkbox" style="display:none" id="inv-chk-${m.col}"
                onchange="toggleInvMetric('${m.col}')" ${['sp500','nasdaq','kospi','kosdaq'].includes(m.col)?'checked':''}>
              <span style="width:8px;height:8px;border-radius:50%;background:${m.color};flex-shrink:0"></span>
              <span>${m.name}</span>
              <span class="t-meta">${m.group}</span>
            </label>
          `).join('')}
        </div>
        <div style="padding:1rem;position:relative;height:260px">
          <canvas id="inv-trend-chart" role="img" aria-label="종목 묶음별 흐름 비교 차트"></canvas>
          <div id="inv-trend-empty" style="display:none;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text2);font-size:calc(13px*var(--m-body))">
            데이터 수집 중... (매일 09:00, 16:10 업데이트)
          </div>
        </div>
      </div>
    </div>

    <!-- ⑫ 산업별 흐름 비교 -->
    <div class="card" style="margin-bottom:12px">
      <div class="card-header card-header--wrap">
        <span class="card-title">${_ICO.chart}산업별 흐름 비교</span>
        <div style="display:flex;gap:4px;margin-left:auto">
          ${[{d:7,l:'1주'},{d:30,l:'1달'},{d:90,l:'3달'}].map(({d,l})=>`
            <button class="chip chip-sm ${d===7?'active':''}" data-ind-period="${d}"
              onclick="setIndTrendPeriod(${d})">${l}</button>
          `).join('')}
        </div>
      </div>
      <!-- ② 수익률 순위 범례 -->
      <div style="padding:.5rem 1rem .25rem;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px;align-items:center" id="ind-trend-checks">
        <!-- 상/하위 버튼 -->
        <div style="display:flex;gap:4px;margin-left:auto;flex-shrink:0">
          <button class="chip chip-sm" id="btn-top3" onclick="filterIndTrend('top')"
           >▲ 상위3</button>
          <button class="chip chip-sm" id="btn-bot3" onclick="filterIndTrend('bottom')"
           >▼ 하위3</button>
          <button class="chip chip-sm active" id="btn-all" onclick="filterIndTrend('all')"
           >전체</button>
        </div>
      </div>
      <div style="padding:1rem;position:relative;height:300px">
        <canvas id="ind-trend-chart" role="img" aria-label="산업별 흐름 비교 차트"></canvas>
      </div>
    </div>

    <!-- ⑬ US vs KR 산업 비교 차트 -->
    <div class="card" style="margin-bottom:12px">
      <div class="card-header card-header--wrap">
        <span class="card-title">${_ICO.globe}US vs KR 산업 비교</span>
        <div style="display:flex;gap:4px;margin-left:auto">
          ${[{d:7,l:'1주'},{d:30,l:'1달'},{d:90,l:'3달'}].map(({d,l})=>`
            <button class="chip chip-sm ${d===7?'active':''}" data-uskr-period="${d}"
              onclick="setUskrPeriod(${d})">${l}</button>
          `).join('')}
        </div>
      </div>
      <!-- 산업 선택 (하나 선택 → KR+US 1:1 비교) -->
      <div style="padding:.5rem 1rem;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px;align-items:center">
        ${INDUSTRIES.map((ind,i)=>`
          <button class="chip chip-sm ${i===0?'active':''}" id="uskr-btn-${ind}"
            onclick="selectUskrInd('${ind}')">${ind}</button>
        `).join('')}
      </div>
      <!-- 모드 전환 버튼 -->
      <div style="padding:.4rem 1rem;border-bottom:1px solid var(--border);display:flex;gap:6px;align-items:center">
        <span class="t-meta">표시 방식</span>
        <button class="chip chip-sm active" id="uskr-mode-avg" onclick="setUskrMode('avg')"
         >KR vs US 평균</button>
        <button class="chip chip-sm" id="uskr-mode-all" onclick="setUskrMode('all')"
         >KR + 개별 ETF 전체</button>
      </div>
      <div style="padding:1rem;position:relative;height:320px">
        <canvas id="uskr-chart" role="img" aria-label="미국 ETF와 국내 산업 흐름 비교 차트"></canvas>
      </div>
    </div>

    <!-- ⑭ 급등/급락 — 4열 그리드 -->
    <div class="surge-drop-grid">
      <div class="card" style="margin-bottom:0">
        <div class="card-header" style="padding:8px 10px">
          <span class="card-title" style="color:var(--red);font-size:calc(13px*var(--m-body))">${_ICO.arrowUp}코스피 급등</span>
        </div>
        <div id="inv-surge-kospi" style="padding:.25rem 0"></div>
      </div>
      <div class="card" style="margin-bottom:0">
        <div class="card-header" style="padding:8px 10px">
          <span class="card-title" style="color:var(--blue);font-size:calc(13px*var(--m-body))">${_ICO.arrowDn}코스피 급락</span>
        </div>
        <div id="inv-drop-kospi" style="padding:.25rem 0"></div>
      </div>
      <div class="card" style="margin-bottom:0">
        <div class="card-header" style="padding:8px 10px">
          <span class="card-title" style="color:var(--red);font-size:calc(13px*var(--m-body))">${_ICO.arrowUp}코스닥 급등</span>
        </div>
        <div id="inv-surge-kosdaq" style="padding:.25rem 0"></div>
      </div>
      <div class="card" style="margin-bottom:0">
        <div class="card-header" style="padding:8px 10px">
          <span class="card-title" style="color:var(--blue);font-size:calc(13px*var(--m-body))">${_ICO.arrowDn}코스닥 급락</span>
        </div>
        <div id="inv-drop-kosdaq" style="padding:.25rem 0"></div>
      </div>
    </div>

    </div><!-- /inv-zonec (심화 분석) -->

  </div>`;
}




// (정리됨) mkIndexCard·_macroCard·setInvTab — 매크로 카드 그리드/공시 탭 제거로 호출처 소멸.
//   매크로 지수는 전역 탑바 스트립·시장 온도계 6세부요소·Zone A 브리핑 위험배지가 담당.

// ── 날짜/시간 업데이트 ────────────────────────────────────────
function _updateInvTimestamp() {
  const el = document.getElementById('inv-date');
  if (!el) return;
  const now = new Date();
  const d = now.toLocaleDateString('ko-KR', {year:'numeric', month:'2-digit', day:'2-digit'})
    .replace(/\. /g, '-').replace('.', '').trim();
  const t = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  el.textContent = `기준: ${d} ${t}`;
}

// ── 새로고침 ──────────────────────────────────────────────────
// 진행 중 타이머 핸들 — 연타·페이지 이탈 시 중첩/유령 재로드 방지
let _invRefreshTimers = [];
function _clearInvRefreshTimers() {
  _invRefreshTimers.forEach(t => { clearInterval(t); clearTimeout(t); });
  _invRefreshTimers = [];
}

// 페이지 이탈 정리 훅 — nav go()가 PAGE_META.onUnload로 호출
function unloadInvestment() {
  _clearInvRefreshTimers();
  if (typeof resetFlowMap === 'function') resetFlowMap();   // 수급 지도 원자료 폐기
}

async function refreshInvestment() {
  _clearInvRefreshTimers();  // 연타 시 이전 폴링 취소
  resetMarketDateCache();
  const btn = document.getElementById('inv-refresh-btn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
  const restoreBtn = () => {
    const b = document.getElementById('inv-refresh-btn');
    if (b) { b.disabled = false; b.innerHTML = _ICO.refresh + '새로고침'; }
  };

  // ── 서버 수집 트리거 ──
  const isWeekend = [0, 6].includes(new Date().getDay()); // 0=일, 6=토
  try {
    const upserts = [
      sb.from('app_config').upsert({
        key: 'run_macro_flag', value: String(Date.now()),
        description: '대시보드 매크로 수동 수집 트리거'
      }, { onConflict: 'key' }),
      sb.from('app_config').upsert({
        key: 'run_leading_stocks_flag', value: String(Date.now()),
        description: '주도주 탐색기 수동 생성 트리거'
      }, { onConflict: 'key' }),
      sb.from('app_config').upsert({
        key: 'run_sector_summary_flag', value: String(Date.now()),
        description: '산업별 요약·신호탐지 수동 집계 트리거'
      }, { onConflict: 'key' }),
    ];
    if (!isWeekend) {
      upserts.push(sb.from('app_config').upsert({
        key: 'run_market_all_flag', value: String(Date.now()),
        description: '대시보드 전체 종목 시장 데이터 수집 트리거'
      }, { onConflict: 'key' }));
      // 종목별 외국인·기관 순매수 확정(inquire-investor) 즉시 수집
      upserts.push(sb.from('app_config').upsert({
        key: 'run_flow_flag', value: String(Date.now()),
        description: '기관/외국인 수급(랭킹+종목별 투자자) 수동 수집 트리거'
      }, { onConflict: 'key' }));
    }
    await Promise.all(upserts.map(sbMust));   // 실패(RLS 등)를 잡아야 150초 헛폴링을 안 한다
    toast(isWeekend
      ? '📡 매크로(환율·지수) 수집 요청 — 주말은 주식 시장 데이터 수집 제외'
      : '📡 서버 수집 요청 완료 — 수집 완료 확인 후 자동 반영됩니다', 'info');
  } catch(e) {
    toast('트리거 전송 실패: ' + e.message, 'error');
    restoreBtn();   // 구 코드: 실패 시 버튼이 ⏳로 잠긴 채 방치되던 버그 수정
    return;
  }

  // ── 수집 완료 폴링 — macro_data.updated_at이 트리거 시각 이후로 갱신되면 재로드 ──
  // (구 70초 고정 대기: 일찍 끝나면 낭비, 늦게 끝나면 미완료 데이터 재로드 → 실제 완료 신호로 교체)
  const t0 = new Date();
  let tries = 0;
  const MAX_TRIES = 15;   // 10초 간격 · 최대 150초
  const finish = async (done) => {
    _clearInvRefreshTimers();
    if (A.page !== 'investment') return;   // 페이지 이탈 — 유령 재로드 방지
    resetMarketDateCache();
    await loadInvestment();
    restoreBtn();
    toast(done ? '최신 데이터로 업데이트됐습니다'
               : '⏱ 완료 확인 시간 초과 — 현재 시점 데이터로 갱신했습니다', done ? 'success' : 'info');
  };
  const poll = setInterval(async () => {
    tries++;
    const b = document.getElementById('inv-refresh-btn');
    if (!b || A.page !== 'investment') { _clearInvRefreshTimers(); return; }
    b.textContent = `⏳ 수집 확인 ${tries * 10}초`;
    let done = false;
    try {
      const { data } = await sb.from('macro_data')
        .select('updated_at').order('base_date', { ascending: false }).limit(1).maybeSingle();
      done = !!(data?.updated_at && new Date(data.updated_at) > t0);
    } catch (e) { /* 일시 오류 — 다음 폴링에서 재확인 */ }
    if (done || tries >= MAX_TRIES) finish(done);
  }, 10000);
  _invRefreshTimers.push(poll);
}

// ── 기준일 라벨 — 지수(macro_data, 매일)와 종목데이터(market_data, 주간) 이원 표기 ──
// '오늘'을 표방하지만 종목 단위 데이터는 갱신 주기가 달라, 기준일을 분리해 정직하게 노출한다.
// loadInvestment 본문에서 분리 — 메인 로드를 블로킹하지 않고 병렬 렌더.
async function _renderInvAsOf(mktDate) {
  try {
    const { data: lastUpdate } = await sb.from('macro_data')
      .select('base_date,updated_at').order('base_date', { ascending: false }).limit(1).maybeSingle();
    if (!document.getElementById('inv-date')) return;
    if (!lastUpdate && !mktDate) { _updateInvTimestamp(); return; }
    lastSet('asof', { lastUpdate, mktDate });
    _drawInvAsOf(lastUpdate, mktDate);
  } catch(e) {
    if (!document.getElementById('inv-date')?.innerHTML) _updateInvTimestamp();
  }
}

function _drawInvAsOf(lastUpdate, mktDate) {
  const el = document.getElementById('inv-date');
  if (!el) return;

  // ① 지수/매크로 기준
  let idxStr = '';
  if (lastUpdate) {
    if (lastUpdate.updated_at) {
      const kst = new Date(new Date(lastUpdate.updated_at).getTime() + 9 * 60 * 60 * 1000);
      const t = `${String(kst.getUTCHours()).padStart(2,'0')}:${String(kst.getUTCMinutes()).padStart(2,'0')}`;
      idxStr = `지수 ${lastUpdate.base_date} ${t}`;
    } else {
      idxStr = `지수 ${lastUpdate.base_date}`;
    }
  }
  // ② 종목 데이터(breadth·수급·급등락·거래대금·신고가 공통 기준) — 신선도 경고
  let mktStr = '';
  if (mktDate) {
    const todayKst = kstToday();
    const diffDays = Math.round((new Date(todayKst) - new Date(mktDate)) / 86400000);
    const stale = diffDays >= 5; // 정상 주간 사이클(주말 포함)을 넘어선 경우만 경고
    mktStr = `<span title="breadth·수급·급등락·거래대금·신고가 공통 기준일" style="${stale ? 'color:var(--yellow);font-weight:600' : 'color:var(--text2)'}">`
      + `종목 ${mktDate}${stale ? ` ⚠ ${diffDays}일 전` : ''}</span>`;
  }
  const parts = [idxStr ? `<span style="color:var(--text2)">${idxStr}</span>` : '', mktStr].filter(Boolean);
  if (parts.length) el.innerHTML = parts.join('<span style="color:var(--border);margin:0 6px">·</span>');
  else _updateInvTimestamp();
}

// ── 오늘 한 줄 (12-18, 디자인 5단계) — 아래 카드들의 결론만 모은 줄. 누르면 그 카드로 내려간다 ──
// 탑바에 있는 지수·상승 종목 수는 넣지 않는다(사용자가 겹치는 요약 띠·브리핑 바를 두 번 뺐다).
// 각 카드 렌더가 invSum(키, {label, html, to})로 자기 칸을 채우고, 보여 줄 값이 없으면 invSum(키, null).
// html은 부르는 쪽이 escapeHtml한 조각. 칸 순서 = 화면 위→아래 카드 순서
const _INV_SUM_ORDER = ['my', 'lead', 'flowF', 'flowI', 'tp', 'earn'];
//
// 12-24: 칸이 하나씩 늘며 아래 카드를 밀던 것 → 지난번 칸으로 시작하고, 있는 칸은 값만 바꾸고,
//        칸이 늘거나 줄 일은 모두 도착한 뒤(늦으면 2.5초 뒤) 한 번에 그린다. INV.sumWait = 아직 답이 없는 칸
const _INV_SUM_DAILY = ['my', 'earn'];   // '오늘 …' 칸 — 날이 바뀌면 지난번 값을 쓰지 않는다
function _invSumStart() {
  const last = lastGet('sum');
  INV.sum = { ...(last?.v || {}) };
  if (last && last.d !== kstToday()) _INV_SUM_DAILY.forEach(k => delete INV.sum[k]);
  // 처음 여는 기기 — 늘 나오는 네 칸은 이름과 자리부터(ph = 자리만, 끝까지 값이 안 오면 뺌)
  if (!last) Object.entries({ lead: '주도 업종', flowF: '코스피 외국인 순매수', flowI: '코스피 기관 순매수', tp: '지켜볼 종목' }).forEach(([k, label]) => {
    INV.sum[k] = { label, to: '', ph: 1, html: '<span class="skeleton" style="display:inline-block;width:4.5em;height:.8em"></span>' };
  });
  INV.sumWait = new Set(_INV_SUM_ORDER);
  clearTimeout(INV.sumTimer);
  INV.sumTimer = setTimeout(_invSumDone, 2500);
  _invSumDraw();
}
function _invSumDone() {
  clearTimeout(INV.sumTimer);
  INV.sumWait = null;
  Object.keys(INV.sum || {}).forEach(k => { if (INV.sum[k].ph) delete INV.sum[k]; });
  _invSumDraw();
  if (Object.keys(INV.sum || {}).length) lastSet('sum', INV.sum);
}
function invSum(key, item) {
  const box = document.getElementById('inv-sum');
  if (!box) return;
  INV.sum = INV.sum || {};
  if (item) INV.sum[key] = item; else delete INV.sum[key];
  const cell = box.querySelector(`[data-sum="${key}"]`);
  if (item && cell) {
    cell.querySelector('.inv-sum-l').textContent = item.label;
    const v = cell.querySelector('.inv-sum-v');
    if (v.innerHTML !== item.html) v.innerHTML = item.html;
  }
  if (INV.sumWait) {
    INV.sumWait.delete(key);
    if (!INV.sumWait.size) _invSumDone();
    return;
  }
  if (!item || !cell) _invSumDraw();
  lastSet('sum', INV.sum);
}
function _invSumDraw() {
  const box = document.getElementById('inv-sum');
  if (!box) return;
  const items = _INV_SUM_ORDER.filter(k => INV.sum[k]).map(k => ({ k, ...INV.sum[k] }));
  box.hidden = !items.length;
  box.innerHTML = items.map(it =>
    `<button type="button" class="inv-sum-i" data-sum="${it.k}"${it.to ? ` onclick="invSumGo('${it.to}')"` : ''}>`
    + `<span class="inv-sum-l">${escapeHtml(it.label)}</span><span class="inv-sum-v">${it.html}</span></button>`).join('');
}

// ── 휴대폰 위 네 칸 탭 (12-20, 옛 바로가기 칩 줄 대체) ──
// 카드 10장이 넓은 화면 순서대로 한 줄로 쌓여 11화면을 내려야 했다 → 오늘·업종·수급·종목으로 나눠 한 탭 2~3화면.
// 넓은 화면(901px~)은 .inv-off를 CSS가 무시해 전부 보인다. 수급 탭 = 사용자가 묶은 '수급 3종'(10-03) 그대로.
// ids = 그 탭에 보일 맨 위 단계 요소(카드·오늘 한 줄·심화 분석 막대). 새 카드를 넣으면 여기에도 넣을 것 — 빠지면 모든 탭에 보인다
const _INV_TABS = [
  { k: 'today',  label: '오늘', ids: ['inv-sum', 'fg-card', 'sio-card'] },
  { k: 'sector', label: '업종', ids: ['sl-card', 'inv-ind-card'] },
  { k: 'flow',   label: '수급', ids: ['inv-flow-card', 'mif-card', 'cb-card'] },
  { k: 'stock',  label: '종목', ids: ['my-stocks-card', 'tp-card', 'inv-disc-card', 'inv-zonec-bar', 'inv-zonec'] },
];
const _INV_TAB_KEY = 'bati-inv-tab';   // 같은 창 안에서만 기억(sessionStorage) — 앱을 새로 열면 '오늘'부터

function _invTabOf(id) {
  return _INV_TABS.find(t => t.ids.includes(id))?.k || null;
}

function setInvTab(k, keepScroll = false) {
  if (!_INV_TABS.some(t => t.k === k)) k = 'today';
  INV.tab = k;
  try { sessionStorage.setItem(_INV_TAB_KEY, k); } catch (e) {}
  document.querySelectorAll('#inv-tabs .tab').forEach(b => {
    const on = b.dataset.invTab === k;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
  });
  _INV_TABS.forEach(t => t.ids.forEach(id => document.getElementById(id)?.classList.toggle('inv-off', t.k !== k)));
  // 세 칸 묶음(.inv-3col)은 안의 카드가 모두 꺼지면 빈 틈만 남으니 같이 끈다
  document.querySelectorAll('#content .inv-3col').forEach(g =>
    g.classList.toggle('inv-off', ![...g.children].some(c => !c.classList.contains('inv-off'))));
  if (!keepScroll && document.getElementById('inv-tabs')?.offsetParent) window.scrollTo(0, 0);
  _invRedraw(k);
}

// 숨어 있을 때 폭·높이를 재서 그린 것은 보일 때 다시 잰다(display:none이면 0)
function _invRedraw(k) {
  if (k === 'today') {
    const sc = document.getElementById('fg-scale');
    if (sc && typeof _fgPlaceScale === 'function') _fgPlaceScale(sc);
  }
  if (k === 'sector') {
    const sl = document.getElementById('sl-body');
    if (sl && typeof _slDrawLadder === 'function') { _slDrawLadder(sl); _slStickCols(sl); SL.charts.forEach(c => c.resize()); }
  }
}

function invTabInit() {
  _invFoldSet();
  document.querySelectorAll('#content [data-fold-card]').forEach(c => c.classList.toggle('open', INV.fold.has(c.dataset.foldCard)));
  let k = INV.tab;
  try { k = k || sessionStorage.getItem(_INV_TAB_KEY); } catch (e) {}
  setInvTab(k || 'today', true);
}

// ── 휴대폰 카드 접기 (12-20) — 결론(큰 숫자)만 먼저, 차트·표·설명은 단추로 펼침 ──
// 카드 = .inv-fold + data-fold-card="키", 접히는 부분 = .inv-more. 넓은 화면은 단추를 숨기고 늘 펼침(CSS).
// 펼친 카드는 localStorage에 남겨 다음에도 펼친 채로(차트를 늘 보는 사람은 한 번만 누르면 됨)
const _INV_FOLD_KEY = 'bati-inv-fold';
function _invFoldLoad() {
  try { return JSON.parse(localStorage.getItem(_INV_FOLD_KEY) || '[]'); } catch (e) { return []; }
}
function _invFoldSet() {
  return INV.fold = INV.fold || new Set(_invFoldLoad());
}
function invFoldBtn(key, label) {
  const open = _invFoldSet().has(key);
  return `<button type="button" class="inv-fold-btn" data-fold="${key}" aria-expanded="${open}" onclick="invFold('${key}')">`
    + `<span>${label}</span>${_ICO.chev}</button>`;
}
function invFold(key) {
  invFoldSet(key, !_invFoldSet().has(key));
}
// open = true 펼침 / false 접음 — 다른 파일이 '저절로 펼치기'에 씀(산업 동향 세부 섹터 누르면)
function invFoldSet(key, open) {
  _invFoldSet();
  if (open === INV.fold.has(key)) return;
  if (open) INV.fold.add(key); else INV.fold.delete(key);
  try { localStorage.setItem(_INV_FOLD_KEY, JSON.stringify([...INV.fold])); } catch (e) {}
  document.querySelectorAll(`#content [data-fold-card="${key}"]`).forEach(c => c.classList.toggle('open', open));
  document.querySelectorAll(`#content .inv-fold-btn[data-fold="${key}"]`).forEach(b => b.setAttribute('aria-expanded', open));
  if (!open) return;
  // 숨어 있다 보이는 것 다시 맞추기 — 차트(Chart.js)는 스스로 크기를 다시 잰다
  if (key === 'sio') {
    const w = document.getElementById('sio-strip-wrap');
    if (w) w.scrollLeft = w.scrollWidth;   // 오늘 쪽이 먼저 보이게(sioRender와 같음)
  }
  if (key === 'sl') {
    const sl = document.getElementById('sl-body');
    if (sl && typeof _slStickCols === 'function') _slStickCols(sl);
  }
}

// ── 휴대폰 기관/외국인 수급: 동시매수·외국인·기관 중 한 칸만 (12-20) — 세 표를 쌓아 865px이던 것 ──
// 넓은 화면은 .inv-seg를 숨기고 세 칸을 다 보여 준다(CSS). 고른 칸은 이 창에서만 기억(INV.flowCol)
function setInvFlowCol(k) {
  INV.flowCol = k;
  const g = document.querySelector('#inv-flow-card .flow-grid');
  if (g) g.dataset.col = k;
  document.querySelectorAll('#inv-flow-card .inv-seg [data-flow-col]').forEach(b => {
    const on = b.dataset.flowCol === k;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
  });
}

// 카드로 내려가며 테두리를 잠깐 노랗게 — 어디에 왔는지 보이게 (움직임 줄이기 설정이면 바로 이동·깜빡임 없음)
// 휴대폰에선 그 카드가 다른 탭에 있으면 탭부터 바꾼다
function invSumGo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const tab = _invTabOf(id);
  if (tab && tab !== INV.tab) setInvTab(tab, true);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  el.classList.remove('inv-flash');
  void el.offsetWidth;
  el.classList.add('inv-flash');
}

// ── 카드 자리 잡기 (12-24) — 지난번 카드 높이만큼 미리 비워 둬, 자료가 늦게 온 카드가 아래를 밀지 않게.
//   화면 폭·글자 크기가 그때와 같을 때만 쓰고, 자료가 다 온 뒤(3.5초) 풀고 새 높이를 적어 둔다. 지금 안 보이는 탭의 카드는 옛 값을 둔다
function _invHoldKey() { const r = getFontRoles(); return [innerWidth, getFontScale(), ...FONT_ROLE_KEYS.map(k => r[k])].join('/'); }
function _invHold() {
  const saved = lastGet('hold')?.v, key = _invHoldKey(), ids = _INV_TABS.flatMap(t => t.ids).filter(id => id !== 'inv-sum');
  const old = saved?.key === key ? saved.h : {};
  ids.forEach(id => { if (old[id]) { const el = document.getElementById(id); if (el) el.style.minHeight = old[id] + 'px'; } });
  clearTimeout(INV.holdTimer);
  INV.holdTimer = setTimeout(() => {
    if (A.page !== 'investment') return;
    const h = { ...old };
    ids.forEach(id => { const el = document.getElementById(id); if (!el) return; el.style.minHeight = ''; if (el.offsetHeight) h[id] = el.offsetHeight; });
    lastSet('hold', { key, h });
  }, 3500);
}

// 카드마다 고른 단추 — 고른 값은 남아 있으니 켜진 표시를 맞춤(config.js chipOn)
function _invChipsInit() {
  chipOn('fg-market', FG.market);
  chipOn('mif-market', MIF.market);
  chipOn('mif-period', MIF.period);
  chipOn('tp-filter', TP.filter);
  chipOn('ind-period', _indTrendPeriod);
  chipOn('uskr-period', _uskrPeriod);
  const on = (id, yes) => document.getElementById(id)?.classList.toggle('active', yes);
  [['btn-top3', 'top'], ['btn-bot3', 'bottom'], ['btn-all', 'all']].forEach(([id, m]) => on(id, IND.filterMode === m));
  ['avg', 'all'].forEach(m => on('uskr-mode-' + m, _uskrMode === m));
  document.querySelectorAll('[id^="uskr-btn-"]').forEach(b => b.classList.toggle('active', b.id === 'uskr-btn-' + _uskrSelected));
}

// ── 메인 로드 ──
async function loadInvestment() {
  // 지난번 값으로 먼저 채움(12-24, config.js lastGet) — 새 값은 카드마다 도착하는 대로 그 자리에서 바뀐다
  _invSumStart();
  const lastAsOf = lastGet('asof')?.v;
  if (lastAsOf) {
    setAsOfRef(document.getElementById('inv-date'), lastAsOf.mktDate);
    _drawInvAsOf(lastAsOf.lastUpdate, lastAsOf.mktDate);
  }
  if (!INV.macroData) {
    const m = lastGet('macro')?.v;
    if (m) { INV.macroData = m.macro; INV.marketBreadth = INV.marketBreadth || m.breadth; _renderTopbarStrip(); }
    else document.getElementById('mobile-market-strip')?.classList.remove('hidden');   // 처음 여는 기기 — 줄 자리만 먼저
  }
  invTabInit();   // 휴대폰 탭·접기 상태 — 카드 뼈대가 그려진 뒤 바로(넓은 화면은 CSS가 무시)
  _invHold();
  _invChipsInit();
  // 보유/관심 종목 교차표시용 코드 로드 (각 진입 시 최신화) — 목록 렌더 전 준비
  loadWatchlistCodes(true);
  loadMyStocksCard(); // 내 종목 현황 — 공시·보고서 먼저 비동기 로드

  // ── 독립 위젯 즉시 병렬 발사 — 매크로/종목 데이터 완료를 기다리지 않는다 ──
  loadCreditBalance();   // 신용융자 잔고 카드 (credit-balance.js) — 독립 쿼리
  loadMarketInvestor();  // 투자자별 매매동향 카드 (market-investor.js) — 독립 쿼리
  loadFearGreed();       // 피어앤그리드 카드 (fear-greed.js) — 독립 쿼리
  if (typeof loadSio === 'function') loadSio();  // 과매도·과매수 SIO 카드 (sio.js) — 독립 쿼리
  if (typeof loadSectorLead === 'function') loadSectorLead();  // 주도 업종 카드 (sector-lead.js) — 독립 쿼리
  loadTrendChart();      // 흐름 비교 차트 — macro_data 자체 조회 (loadMacroData와 독립)
  _allDiscLoaded = false;
  loadTodayDisclosures();
  loadTaerinPicks();     // '지켜볼 종목' (taerin-picks.js) — 판정 캐시 공유

  // 매크로(탑바 스트립 의존)는 병렬 시작 — 완료는 하단에서 대기
  const macroP = loadMacroData().catch(e => console.warn('[loadInvestment] macro', e));

  const maxDate = await getLatestMarketDate();
  // 이 페이지의 기준일 = 최신 거래일. 카드 머리 날짜가 이와 같으면 숨고 다를 때만 보인다(syncAsOf, config.js)
  setAsOfRef(document.getElementById('inv-date'), maxDate);
  _renderInvAsOf(maxDate);   // 기준일 라벨 — 블로킹 없이 별도 렌더

  if (!maxDate) { await macroP; return; }

  // 전체 종목 + 산업별 동향 (내부에서 INV.allMarketRows 세팅)
  await loadMarketOverview(maxDate);

  // INV.allMarketRows 확보 후 내 종목 현황 행(등락률) 갱신
  if (_myStocksWlRows) _renderMyStocks();

  // 종목 데이터만 필요한 위젯 (INV.allMarketRows 재활용)
  renderVolumeLeaders();
  renderTaerinPicks();   // 시세(등락률·거래대금)가 들어왔으니 태린 후보 다시 그림
  // 수급 지도는 Zone C를 펼칠 때만 지연 로드 — toggleZoneC 참조.
  // 단 새로고침 경로(refreshInvestment→finish→loadInvestment)는 셸을 다시 그리지 않아
  // 펼쳐둔 지도가 캐시(FM.raw)에 묶인 채 남는다 → 캐시를 버리고 열려 있으면 재조회.
  if (typeof resetFlowMap === 'function') resetFlowMap(true);

  // 매크로 의존 위젯 — 병렬 로드 완료 후 실행 (구: 직렬 await + setTimeout 1500ms 지연 호출)
  await macroP;

  // 모니터링 종목 목록 — getIndustryMap() 캐시 재활용 (companies 중복 조회 방지)
  const industryMap = await getIndustryMap();
  const monList = Object.keys(industryMap);

  if (!monList.length) return;

  // loadMarketOverview에서 이미 가져온 전체 데이터를 메모리에서 필터
  const allRows = INV.allMarketRows || [];
  const monSet  = new Set(monList);
  let mktRows   = allRows.filter(r => monSet.has(r.stock_code));

  if (!mktRows.length) return;
  const rows = mktRows.filter(r => r.price_change_rate != null);
  if (!rows.length) return;

  const rise   = rows.filter(r => r.price_change_rate > 0).length;
  const fall   = rows.filter(r => r.price_change_rate < 0).length;
  const avgChg = rows.reduce((s,r) => s + r.price_change_rate, 0) / rows.length;

  // 산업 동향 카드 배너에 모니터링 종목 현황 표시
  const indBanner = document.getElementById('inv-industry-banner');
  if (indBanner) {
    const sep = '<span style="color:var(--border)">|</span>';
    indBanner.innerHTML = [
      `<span style="color:var(--text2)">국내 모니터링 ${rows.length}개</span>`,
      sep,
      `<span style="color:var(--red);font-weight:600">▲ ${rise}개</span>`,
      sep,
      `<span style="color:var(--blue);font-weight:600">▼ ${fall}개</span>`,
      sep,
      `<span style="font-weight:600;color:${chgColor(avgChg)}">평균 ${chgStr(avgChg)}</span>`,
    ].join(' ');
  }

  // 전체 상장사 급등/급락 — loadMarketOverview가 이미 가져온 데이터를 메모리에서 계산
  // (DB 쿼리 4회 → 0회, INV.allMarketRows 재활용)
  // 최소 거래대금 5억원 필터 — 거래량 극소 껍데기 급등 종목 제거
  const _MIN_TV = 5e8; // 5억원
  const _all = (INV.allMarketRows || []).filter(r => {
    if (r.price_change_rate == null) return false;
    const tv = r.trading_value || ((r.volume ?? 0) * (r.price ?? 0));
    return tv >= _MIN_TV;
  });
  const _byMkt = (mkt, asc) => [..._all]
    .filter(r => r.market === mkt)
    .sort((a, b) => asc
      ? a.price_change_rate - b.price_change_rate
      : b.price_change_rate - a.price_change_rate)
    .slice(0, 10);
  const surgeKospi  = _byMkt('KOSPI',  false);
  const dropKospi   = _byMkt('KOSPI',  true);
  const surgeKosdaq = _byMkt('KOSDAQ', false);
  const dropKosdaq  = _byMkt('KOSDAQ', true);

  const rankRow = (r, i) => `
    <div class="stock-row" data-stock-open="${r.stock_code}" data-stock-name="${escAttr(r.corp_name||r.stock_code||'')}" data-stock-tab="market"
      style="display:flex;align-items:center;gap:5px;padding:5px 10px;border-bottom:1px solid var(--border)">
      <span style="width:14px;font-size:calc(11px*var(--m-label));color:var(--text2);font-weight:600;flex-shrink:0">${i+1}</span>
      <span style="flex:1;font-size:calc(12px*var(--m-sub));font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.corp_name)}</span>
      ${wlBadge(r.stock_code)}
      <span style="font-size:calc(12px*var(--m-sub));font-weight:700;color:${chgColor(r.price_change_rate)};flex-shrink:0">${chgStr(r.price_change_rate)}</span>
    </div>`;

  const setCard = (id, data) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = (data || []).map(rankRow).join('') || '<div style="padding:12px;color:var(--text2);font-size:calc(12px*var(--m-sub));text-align:center">데이터 없음</div>';
  };
  setCard('inv-surge-kospi',  surgeKospi  || []);
  setCard('inv-drop-kospi',   dropKospi   || []);
  setCard('inv-surge-kosdaq', surgeKosdaq || []);
  setCard('inv-drop-kosdaq',  dropKosdaq  || []);
}


// ── 거래대금 상위 (3-그리드) ───────────────────────────────────────────────────
function renderVolumeLeaders() {
  const el = document.getElementById('inv-volume-body');
  if (!el) return;

  const allRows = INV.allMarketRows || [];
  if (!allRows.length) {
    el.innerHTML = '<div style="grid-column:1/-1;padding:1rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">데이터 없음</div>';
    return;
  }

  // 거래대금 — trading_value 컬럼 우선 사용, 없으면 volume × price 근사
  const withTV = allRows
    .filter(r => r.corp_name && (r.trading_value || (r.volume && r.price)))
    .map(r => ({ ...r, tv: r.trading_value || (r.volume * r.price) }));

  const panels = [
    { label: '코스피', color: '#60a5fa', rows: withTV.filter(r => r.market === 'KOSPI') },
    { label: '코스닥', color: '#f59e0b', rows: withTV.filter(r => r.market === 'KOSDAQ') },
  ];

  el.innerHTML = panels.map((p, pi) => {
    const sorted = [...p.rows].sort((a, b) => b.tv - a.tv).slice(0, 10);
    if (!sorted.length) return `
      <div style="border-right:${pi === 0 ? '1px solid var(--border)' : 'none'}">
        <div style="padding:8px 12px;font-size:calc(12px*var(--m-sub));font-weight:700;color:${p.color};
          border-bottom:2px solid ${p.color}50;letter-spacing:.5px">${p.label}</div>
        <div style="padding:1rem;text-align:center;color:var(--text2);font-size:calc(11px*var(--m-label))">데이터 없음</div>
      </div>`;

    const maxTV = sorted[0].tv;
    const rows = sorted.map((r, i) => {
      const c     = r.price_change_rate ?? 0;
      const cc    = chgColor(c);   // 공용 색상 — 0은 회색 (인라인 재구현 제거)
      const cs    = fmtPct(c);
      const tvStr = fmtTV(r.tv);
      const barPct = Math.round(r.tv / maxTV * 100);
      return `
      <div class="stock-row" data-stock-open="${r.stock_code}" data-stock-name="${escAttr(r.corp_name||r.stock_code||'')}" data-stock-tab="market"
        style="display:flex;align-items:center;gap:8px;padding:6px 12px;
        border-bottom:1px solid var(--border)">
        <span style="min-width:16px;font-size:calc(11px*var(--m-label));color:var(--text2);font-weight:600">${i + 1}</span>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:4px;margin-bottom:3px"><span style="font-size:calc(12px*var(--m-sub));font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.corp_name)}</span>${wlBadge(r.stock_code)}</div>
          <div style="height:3px;border-radius:var(--radius-xs);background:var(--border);overflow:hidden">
            <div style="height:100%;width:${barPct}%;background:${p.color};border-radius:var(--radius-xs)"></div>
          </div>
        </div>
        <div style="text-align:right;white-space:nowrap">
          <div style="font-size:calc(12px*var(--m-sub));color:var(--text1)">${tvStr}</div>
          <div style="font-size:calc(11px*var(--m-label));font-weight:600;color:${cc}">${cs}</div>
        </div>
      </div>`;
    }).join('');

    return `
    <div style="border-right:${pi === 0 ? '1px solid var(--border)' : 'none'}">
      <div style="padding:8px 12px;font-size:calc(12px*var(--m-sub));font-weight:700;color:${p.color};
        border-bottom:2px solid ${p.color}50;letter-spacing:.5px">${p.label}</div>
      ${rows}
    </div>`;
  }).join('');
}


// ── Zone C(심화 분석) 접기/펼치기 ──────────────────────────────────────────────
// 비교 차트(inv-trend/ind-trend/uskr)는 display:none 상태에서 0px로 그려지므로,
// 펼칠 때 해당 로더를 재호출해 올바른 크기로 다시 그린다 (toggleTrendChart와 동일 패턴).
function toggleZoneC() {
  toggleSection('inv-zonec', 'zonec-toggle', ['접기 ▴', '펼치기 ▾'], () => {
    try { if (typeof loadTrendChart    === 'function') loadTrendChart();    } catch(e) { console.warn('[ZoneC] trend', e); }
    try { if (typeof loadIndTrendChart === 'function') loadIndTrendChart(); } catch(e) { console.warn('[ZoneC] indTrend', e); }
    try { if (typeof loadUskrChart     === 'function') loadUskrChart();     } catch(e) { console.warn('[ZoneC] uskr', e); }
    try { if (typeof loadFlowMap       === 'function') loadFlowMap();       } catch(e) { console.warn('[ZoneC] flowmap', e); }
  });
}


// (정리됨) 섹터수급↔산업강도 2열 그리드/높이동기화 헬퍼(switchSfImTab·_initSfImLayout·
//   _syncSfImHeight)는 sf-card(섹터 수급 트렌드) 제거로 소멸 — 업종 수급은 sector-lead.js(업종 보드).


// ── 내 종목 현황 카드 ────────────────────────────────────────────────────────
// 종목당 한 줄: [종목명][보유/관심][등락률][오늘 공시][최근 보고서]
//   → 한 종목의 등락이 오늘 공시·리포트와 상관있는지 한눈에 읽힌다.
//   이벤트(공시 or 리포트) 있는 종목을 위로, 그 안에서 등락 큰 순으로 정렬.
//   시세는 INV.allMarketRows(loadMarketOverview)에 의존 → 준비되면 _renderMyStocks() 재호출로 갱신.
let _myStocksWlRows = null;
let _myStocksData   = null;   // { wlRows, discsByCode, reportsByCode, nameToWl, fv, comp }
let _msRuleOpen     = null;   // 매매 규칙(원문·사실·교체 후보) 패널을 펼친 보유 종목 코드

// ── 교체 후보 — 태린이아빠 09-19 회원 영상 「수급 빈집 체크」 ─────────────────────
//  "보유 종목 수급 오실레이터가 차면(과열권) 같은 카테고리 안에서 수급이 비어 있고 모멘텀이 살아 있는
//   종목으로 바꾼다" (가온전선 → LS, 원익IPS → 주성엔지니어링). 보유 종목 단계가 '다 찼다'·'꺾임'이면
//  같은 테마(sub_industry) → WICS 소분류 → 중분류 순으로 넓혀 찾는다.
//  후보 = 빈집(수급 위치 P25 미만 — flowIsEmpty) ∧ 모멘텀 1개 이상(컨센↑·신고가·거래대금↑·군집·RS 70↑),
//  범위는 원본 엑셀처럼 시가총액 상위 1,400.
const _MS_SWAP_STAGES = new Set(['top', 'turn']);
const _MS_SWAP_MAX = 5, _MS_UNIVERSE = 1400;

function _msCompanies() {
  if (!CACHE.msCompanies) {
    CACHE.msCompanies = fetchPagesParallel(
      (a, b) => sb.from('companies').select('code,name,wics_code,wics_industry,sub_industry')
        .eq('active', true).order('code').range(a, b),
      sb.from('companies').select('code', { count: 'exact', head: true }).eq('active', true))
      .then(rows => Object.fromEntries(rows.map(c => [c.code, c])))
      .catch(e => { console.warn('[교체후보] 기업 분류 조회 실패', e); CACHE.msCompanies = null; return null; });
  }
  return CACHE.msCompanies;
}

function _msMomentum(f) {
  const m = [];
  if (f.cons) m.push('컨센↑');
  if (f.nh) m.push('신고가');
  if (f.tvu) m.push('거래대금↑');
  if (f.cl) m.push('군집');
  if ((f.rs || 0) >= 70) m.push(`RS ${rsNum(f.rs)}`);
  return m;
}

function _msSwapCands(code, fv, comp, heldSet) {
  const me = comp?.[code];
  if (!me || !fv) return { basis: null, list: [] };
  const capRank = {};
  (INV.allMarketRows || []).filter(r => r.market_cap).sort((a, b) => b.market_cap - a.market_cap)
    .forEach((r, i) => { capRank[r.stock_code] = i + 1; });
  const hasCap = Object.keys(capRank).length > 0;
  const levels = [
    ['같은 테마', c => me.sub_industry && c.sub_industry === me.sub_industry],
    [`같은 업종(${me.wics_industry || 'WICS 소분류'})`, c => me.wics_code && c.wics_code === me.wics_code],
    ['같은 WICS 중분류', c => me.wics_code && (c.wics_code || '').slice(0, 5) === me.wics_code.slice(0, 5)],
  ];
  for (const [basis, same] of levels) {
    const list = Object.values(comp)
      .filter(c => c.code !== code && !heldSet.has(c.code) && same(c)
        && (!hasCap || (capRank[c.code] != null && capRank[c.code] <= _MS_UNIVERSE)))
      .map(c => ({ c, v: fv.byCode[c.code] }))
      .filter(x => x.v && flowIsEmpty(x.v.flow_gauge, x.v.flow_pctl))
      .map(x => {
        const f = x.v.lead_flags || {};
        const gg = x.v.flow_gauge ? flowGauge(x.v.flow_gauge) : null;
        const te = typeof taerinEval === 'function' ? taerinEval(x.v.flow_gauge, x.v.lead_flags, x.v.flow_pctl) : null;
        return { code: x.c.code, name: x.c.name, pctl: x.v.flow_pctl, gauge: x.v.flow_gauge, gg, mom: _msMomentum(f), lead: !!f.lead, te };
      })
      .filter(x => x.mom.length)
      .sort((a, b) => ((b.te?.a ? 2 : 0) + (b.gg?.key === 'start' ? 1 : 0)) - ((a.te?.a ? 2 : 0) + (a.gg?.key === 'start' ? 1 : 0))
        || b.mom.length - a.mom.length || (a.gg?.fill ?? 9) - (b.gg?.fill ?? 9) || a.pctl - b.pctl);
    if (list.length) return { basis, list: list.slice(0, _MS_SWAP_MAX), total: list.length };
  }
  return { basis: null, list: [], total: 0 };
}

function toggleMsRule(code) {
  _msRuleOpen = _msRuleOpen === code ? null : code;
  _renderMyStocks();
}

// 수급 — 단계 글과 위치 자를 따로(줄에서 글은 왼쪽 아래, 자는 오른쪽 아래)
function _msStageHTML(v) {
  const gg = v?.flow_gauge ? flowGauge(v.flow_gauge) : null;
  if (!gg) return { text: '', bar: '' };
  const pos = flowPos(v.flow_gauge), tip = escAttr('수급 오실레이터 ' + flowGaugeTip(v.flow_gauge, gg));
  return {
    text: `<span class="ms-stage" title="${tip}" style="${flowStageCss(gg)}">수급 ${gg.label}</span>`,
    bar: `<span class="ms-pos" title="${tip}" role="img" aria-label="${escAttr(flowPosTip(pos) || '수급 ' + gg.label)}">${pos ? `${flowPosBar(pos, 5)}<i>P${Math.round(pos.p)}</i>` : flowGaugeBar(gg)}</span>`,
  };
}

function _msSwapRows(it, sw) {
  const rows = sw.list.map(x => `
    <div class="stock-row" data-stock-open="${x.code}" data-stock-name="${escAttr(x.name)}" data-stock-tab="market"
      style="display:flex;align-items:center;gap:8px;padding:5px 14px 5px 28px;border-top:1px dashed var(--border)">
      <span style="font-size:calc(12px*var(--m-sub));color:var(--text1);flex-shrink:0;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(x.name)}</span>
      ${x.te?.a ? `<span title="태린 후보 A — 주도 업종 ∧ 수급 빈 ∧ 확률 조건" class="tag-q on">A</span>` : ''}
      <span style="font-size:calc(11px*var(--m-label));white-space:nowrap;flex-shrink:0" title="${escAttr(flowGaugeTip(x.gauge, x.gg))}">${flowBadge(x.gauge, x.gg)}</span>
      <span style="font-size:calc(11px*var(--m-label));color:var(--text1);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">${escapeHtml(x.mom.join(' · '))}${x.lead ? ' · 주도 업종' : ''}</span>
    </div>`).join('');
  return `<div style="padding:0 14px 4px 28px;font-size:calc(11px*var(--m-label));color:var(--text2)">
      수급이 ${escapeHtml(it.gg.label)} —
      ${sw.basis ? `${escapeHtml(sw.basis)}에서 수급이 비어 있고 모멘텀이 있는 종목 ${sw.total}개${sw.total > sw.list.length ? ` 중 ${sw.list.length}개` : ''}` : '같은 테마·업종에 조건에 맞는 종목이 없습니다'}
      <span style="color:var(--text3)">(태린이아빠 09-19 회원 영상의 교체 방식 · 시총 상위 ${_MS_UNIVERSE})</span>
    </div>${rows}`;
}

// 매매 규칙 패널 — 태린이아빠 「외국인기관수급오실레이터(700)」 '일관성' 시트 원문 + 그 옆에 확인 가능한 사실.
//  원본은 글로 적은 규칙이라 수치 기준이 없다 → 판정(해당/아님)하지 않는다(10-03 사용자 결정 '원본 문장 + 사실만').
//  사실 = lead_flags.sv (백엔드 collect_leading.sell_facts — KIS 일봉·주봉, 판정일 정규장 종가) + 수급 칸·주도 업종
const _MS_RULE = {
  s1:  '(1) 신고가 갱신후 밀리는 음봉은 무조건 매도 — 일봉과 주봉 체크',
  l15: '주봉상 직전 양봉 중간을 깨면 정리',
  l16: '늦게 봐서 양봉보다 큰 음봉 일단정리',
  l17: '(바닥권보다는 상승중인 기업을 팔때 고려)',
  l19: '(만약 늦었다면 못해도 10주 이평선 깨지면 정리)',
  s2:  '(2) 수급 오실레이터 과열권 매도조건 — 시장 주도종목군의 경우 과열권에 매도가 나갈려면 상승추세의 종목은 '
     + '10일선 이탈이 동반되면 매도 · 하락후 반등 추세의 종목은 5일선이 이탈되면 매도 = 수급 오실레이터 과열이라도 '
     + '10일선 이탈안되거나 5일선 이탈안되면 포지션 유지하자',
  s3:  '(3) 좀더 나은 종목이 나오면 교체',
  b35: '보통은 수급오실레이터가 꺾이면 비중을 줄이거나 매도 하고 다른 종목으로 교체하는게 일반적으로는 성과가 좋다 · '
     + '10개중에 1개 정도는 차별적으로 접근해야한다 · 주도업종이고 주도주 신고가 들어가면서 수급오실레이터가 내려가면 '
     + '이구간에서는 한번참아볼만하다',
};

function _msRulePanel(it) {
  const f = it.fvRow?.lead_flags || {}, sv = f.sv, gg = it.gg;
  const fs = 'font-size:calc(11px*var(--m-label))';
  const won = v => v == null ? '—' : `${Math.round(v).toLocaleString()}원`;
  const md = d => d ? `${+d.slice(4, 6)}/${+d.slice(6, 8)}` : '—';
  const vs = (a, b) => a == null || b == null ? '' : a > b ? '위' : a < b ? '아래' : '같음';
  const candle = (o, c) => c > o ? '양봉' : c < o ? '음봉' : '보합';
  const pct = (a, b) => a == null || !b ? '' : ` ${a >= b ? '+' : ''}${((a / b - 1) * 100).toFixed(1)}%`;
  const quote = t => `<div style="padding:4px 14px 1px 28px;${fs};color:var(--text2)">「${escapeHtml(t)}」</div>`;
  const fact = t => `<div style="padding:0 14px 1px 40px;${fs};color:var(--text1)">· ${t}</div>`;
  const head = t => `<div style="padding:7px 14px 0 28px;${fs};font-weight:700;color:var(--text1)">${t}</div>`;
  const pos = flowPos(it.fvRow?.flow_gauge);
  const gauge = (pos ? `수급 위치 ${flowPosBar(pos)} P${pos.p.toFixed(1)}${pos.d5 != null ? ` (5거래일 ${pos.d5 > 0 ? '+' : ''}${pos.d5.toFixed(1)}%p)` : ''} · ` : '')
    + (gg ? `수급 칸 ${flowGaugeBar(gg)} ${gg.fill}/5 <span style="${flowStageCss(gg)}">${gg.label}</span>` : '수급 칸 —');
  const lead = `주도 업종 ${f.lead ? '<b>소속</b>' : '아님'}`;
  const hi = sv ? `52주 최고가 ${won(sv.hi)} (${md(sv.hi_d)}${sv.hi_w ? ' 주' : ''})` : '';

  let h = `<div style="padding:6px 14px 0 28px;${fs};color:var(--text2)">
      <b style="color:var(--text1)">${escapeHtml(it.name)}</b> — 태린이아빠 '일관성' 시트의 종목 매도 규칙 원문과 오늘의 사실</div>`;
  if (sv) {
    const yb = sv.yb, ybMid = yb ? (yb.o + yb.c) / 2 : null;
    h += head('2. 종목 매도')
      + quote(_MS_RULE.s1)
      + fact(hi)
      + fact(`일봉 ${md((_myStocksData?.fv?.date || '').replace(/-/g, ''))}: 시가 ${won(sv.d_o)} → 종가 ${won(sv.d_c)} <b>${candle(sv.d_o, sv.d_c)}</b> · 전날 종가 ${won(sv.d_pc)}${pct(sv.d_c, sv.d_pc)}`)
      + fact(`주봉 ${md(sv.w_d)} 주: 시가 ${won(sv.w_o)} → 종가 ${won(sv.w_c)} <b>${candle(sv.w_o, sv.w_c)}</b> · 지난주 종가 ${won(sv.w_pc)}${pct(sv.w_c, sv.w_pc)}`)
      + quote(_MS_RULE.l15)
      + fact(yb ? `직전 양봉 ${md(yb.d)} 주: ${won(yb.o)} → ${won(yb.c)} · 몸통 가운데 ${won(ybMid)} · 이번 주 종가 ${won(sv.w_c)} <b>${vs(sv.w_c, ybMid)}</b>`
                : '직전 양봉 — 1년 주봉 안에 없음')
      + quote(_MS_RULE.l16)
      + fact(`이번 주 몸통 ${won(Math.abs(sv.w_c - sv.w_o))} (${candle(sv.w_o, sv.w_c)})${yb ? ` · 직전 양봉 몸통 ${won(yb.c - yb.o)}` : ''}`)
      + quote(_MS_RULE.l17)
      + quote(_MS_RULE.l19)
      + fact(`10주선 ${won(sv.w10)} · 이번 주 종가 ${won(sv.w_c)} <b>${vs(sv.w_c, sv.w10)}</b>`)
      + quote(_MS_RULE.s2)
      + fact(`${gauge} · ${lead}`)
      + fact(`종가 ${won(sv.d_c)} · 10일선 ${won(sv.m10)} <b>${vs(sv.d_c, sv.m10)}</b> · 5일선 ${won(sv.m5)} <b>${vs(sv.d_c, sv.m5)}</b>`);
  } else {
    h += `<div style="padding:4px 14px 0 28px;${fs};color:var(--text3)">일봉·주봉 사실이 아직 없습니다 (평일 18:50 수급 판정 때 함께 계산)</div>`;
  }
  h += quote(_MS_RULE.s3)
    + (it.swap ? _msSwapRows(it, it.swap)
               : `<div style="padding:0 14px 1px 40px;${fs};color:var(--text3)">· 교체 후보는 수급이 다 찼다·꺾임일 때 같은 테마·업종에서 수급이 빈 종목을 찾습니다${gg ? ` — 지금 ${escapeHtml(gg.label)}` : ''}</div>`)
    + quote(_MS_RULE.b35)
    + fact(`${gauge} (오실레이터 ${gg ? (gg.up ? '오르는 중' : '내리는 중') : '—'}) · ${lead}${hi ? ` · ${hi}` : ''}`)
    + `<div style="padding:6px 14px 8px 28px;${fs};color:var(--text3);line-height:1.5">
      원본은 글로 적은 규칙이라 수치 기준(과열권·추세·'신고가 후'의 기간)이 없어 해당 여부는 판정하지 않습니다.
      일봉·주봉은 판정일 정규장 종가 기준 · 주도 업종은 앱의 주도 업종 판정.</div>`;
  return `<div style="background:var(--bg2)">${h}</div>`;
}

// 보유 종목 줄의 매매 규칙 칩 — 교체 후보가 있으면 그 수, 아니면 '매매 규칙'
function _msRuleChip(it) {
  if (!it.held || !(it.fvRow?.lead_flags?.sv || it.swap)) return '';
  const open = _msRuleOpen === it.code;
  const [label, tip] = it.swap
    ? [`교체 후보 ${it.swap.total}`, '같은 테마·업종에서 수급이 비어 있고 모멘텀이 있는 종목 · 매매 규칙 원문']
    : ['매매 규칙', '태린이아빠 매도 규칙 원문과 오늘의 일봉·주봉 사실'];
  return `<button class="chip chip-sm ${open ? 'active' : ''}" data-no-detail
        onclick="toggleMsRule('${escJsStr(it.code)}')" title="${escAttr(tip)}" style="flex-shrink:0">${label}</button>`;
}

async function loadMyStocksCard() {
  const body = document.getElementById('ms-body');
  if (!body) return;
  // 오늘 이미 본 줄이 있으면 그대로 먼저 보여 주고, 공시·시세가 다 오면 바꿔 끼움(12-24). 날이 바뀌었으면 '오늘 공시'가 아니라 안 씀
  const last = lastGet('ms');
  _msHeld = !!(last && last.d === kstToday() && last.v);
  if (_msHeld) body.innerHTML = last.v;

  const { data: wlRows, error: wlErr } = await sb.from('watchlist')
    .select('stock_code,corp_name,group_name');

  // 오류와 빈 목록 분리 — RLS/네트워크 오류를 "종목 없음"으로 오인시키지 않는다
  if (wlErr) {
    body.innerHTML = errorHTML('내 종목 로드 실패: ' + wlErr.message);
    return;
  }
  if (!wlRows?.length) {
    body.innerHTML = '<div style="padding:1.2rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">보유/관심 종목을 추가하면 현황이 표시됩니다</div>';
    invSum('my', null);
    return;
  }

  _myStocksWlRows = wlRows;

  const norm = s => (s || '').trim();
  const stockCodes  = [...new Set(wlRows.map(r => r.stock_code))];
  const nameToWl    = {};
  wlRows.forEach(r => { if (r.corp_name) nameToWl[norm(r.corp_name)] = r; });

  const todayKst  = kstToday();   // 공시 기준일 — KST 단일 기준 (fmtDate 로컬TZ 혼용 제거)
  const daysAgo30 = offsetDate(-30);

  // 오늘 공시는 내 종목 이름으로 좁혀 받는다 — 전체(실적 시즌 하루 1,500~2,200건)를 받으면 1,000행에서 잘려 빠짐
  const wlNames = [...new Set(wlRows.flatMap(r => [r.corp_name, norm(r.corp_name)]).filter(Boolean))];
  const [discRes, reportRes, fv, comp] = await Promise.all([
    sb.from('daily_disclosures')
      .select('corp_name,report_nm,rcept_no,category')
      .eq('base_date', todayKst)
      .in('corp_name', wlNames)
      .limit(1000),
    sb.from('dart_reports')
      .select('stock_code,stock_name,report_type,receive_date,summary')
      .in('stock_code', stockCodes)
      .gte('receive_date', daysAgo30)
      .order('receive_date', { ascending: false })
      .limit(30),
    getFlowVerdicts(),   // 수급 단계·빈집 — 기업분석 표와 같은 캐시
    _msCompanies(),      // 교체 후보의 같은 테마·업종 찾기
  ]);

  // 종목코드 기준으로 공시·보고서 묶기 (공시는 corp_name → wl → stock_code)
  const discsByCode   = {};
  (discRes.data || []).forEach(d => {
    const wl = nameToWl[norm(d.corp_name)];
    if (!wl) return;
    (discsByCode[wl.stock_code] = discsByCode[wl.stock_code] || []).push(d);
  });
  const reportsByCode = {};
  (reportRes.data || []).forEach(r => {
    (reportsByCode[r.stock_code] = reportsByCode[r.stock_code] || []).push(r);
  });

  _myStocksData = { wlRows, discsByCode, reportsByCode, nameToWl, todayKst, fv, comp };
  if (_msHeld && !INV.allMarketRows?.length) setTimeout(() => { if (_msHeld) _renderMyStocks(); }, 5000);   // 시세가 오면 그때 그림(loadInvestment) — 안 오면 5초 뒤 시세 없이
  else _renderMyStocks();
}

let _msHeld = false;   // 지난번 줄을 보여 주는 중

// 종목당 한 줄 렌더 (시세·공시·보고서 결합) — 시세가 늦게 와도 재호출로 갱신
function _renderMyStocks() {
  const body = document.getElementById('ms-body');
  if (!body || !_myStocksData) return;

  const { wlRows, discsByCode, reportsByCode, todayKst, fv, comp } = _myStocksData;
  const heldSet = new Set(wlRows.filter(w => w.group_name === '보유중').map(w => w.stock_code));
  const allRows = INV.allMarketRows || [];
  const mktByCode = {};
  allRows.forEach(r => { mktByCode[r.stock_code] = r; });

  // 종목 단위로 통합 (watchlist 중복 코드 제거)
  const seen = new Set();
  const items = [];
  wlRows.forEach(wl => {
    if (seen.has(wl.stock_code)) return;
    seen.add(wl.stock_code);
    const mkt     = mktByCode[wl.stock_code];
    const discs   = discsByCode[wl.stock_code]   || [];
    const reports = reportsByCode[wl.stock_code] || [];
    items.push({
      code: wl.stock_code,
      name: wl.corp_name || mkt?.corp_name || wl.stock_code,
      held: wl.group_name === '보유중',
      chg:  mkt?.price_change_rate,
      fvRow: fv?.byCode?.[wl.stock_code],
      discs, reports,
      hasEvent: discs.length > 0 || reports.length > 0,
    });
  });

  // 보유 먼저 → 이벤트 있는 종목 우선 → 등락 큰 순 (등락 없으면 맨 뒤)
  items.sort((a, b) => {
    if (a.held !== b.held) return a.held ? -1 : 1;
    if (a.hasEvent !== b.hasEvent) return a.hasEvent ? -1 : 1;
    const ca = a.chg == null ? -Infinity : Math.abs(a.chg);
    const cb = b.chg == null ? -Infinity : Math.abs(b.chg);
    return cb - ca;
  });

  // 교체 검토 — 보유 종목 수급이 다 찼다·꺾임
  items.forEach(it => {
    it.gg = it.fvRow?.flow_gauge ? flowGauge(it.fvRow.flow_gauge) : null;
    it.swap = it.held && it.gg && _MS_SWAP_STAGES.has(it.gg.key) ? _msSwapCands(it.code, fv, comp, heldSet) : null;
  });
  const swapCnt = items.filter(i => i.swap).length;
  const eventCnt = items.filter(i => i.hasEvent).length;
  // 오늘 한 줄 — 오늘 공시가 난 내 종목 수(없으면 칸 숨김)
  const discCnt = items.filter(i => i.discs.length).length;
  invSum('my', discCnt ? { label: '내 종목 오늘 공시', to: 'my-stocks-card', html: `<b>${discCnt}</b>종목` } : null);
  const priceReady = allRows.length > 0;

  // 12-24 한 줄에 색 하나 — 색은 등락에만. 보유·관심은 배지 대신 묶음 머리로, 공시 분류·리포트는 회색 글로.
  //   넓은 화면 = 한 줄 다섯 칸(이름·등락·위치 자·단계·공시), 휴대폰 = 두 줄(이름·등락 / 단계·공시·자) — style.css .ms-row
  const md = d => (d || '').slice(5).replace('-', '/');
  const rowHTML = it => {
    const chgHTML = it.chg != null
      ? `<span class="ms-chg" style="color:${chgColor(it.chg)}">${chgStr(it.chg)}</span>`
      : `<span class="ms-chg" style="color:var(--text3);font-weight:400">${priceReady ? '—' : '·'}</span>`;

    // 오늘 공시 — 분류 + 제목(첫 건) + 외 N건. 누르면 DART
    const ev = [];
    if (it.discs.length) {
      const d0   = it.discs[0], n = it.discs.length - 1;
      const link = d0.rcept_no ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(d0.rcept_no)}` : '';
      const text = `${escapeHtml(d0.category || '공시')}<span class="ms-dt"> ${escapeHtml(d0.report_nm || '')}</span>`;
      ev.push(`<span class="ms-disc${link ? ' go' : ''}" title="${escAttr(d0.report_nm || '')}"`
        + (link ? ` onclick="event.stopPropagation();window.open('${escJsStr(link)}','_blank','noopener')"` : '')
        + `><span class="ms-dn">${text}</span>${n ? `<span class="ms-more"> 외 ${n}건</span>` : ''}${it.reports.length ? '<span class="ms-c">,</span>' : ''}</span>`);
    }
    // 최근 보고서 (최신 1건 날짜) — 행 클릭으로 상세 진입
    if (it.reports.length) {
      const latest = it.reports[0], n = it.reports.length - 1, day = md(latest.receive_date);
      ev.push(`<span class="ms-rep" title="${escAttr(latest.report_type || 'DART 분석 보고서')}">리포트${day ? ' ' + day : ''}${n ? ` 외 ${n}건` : ''}</span>`);
    }
    const st = _msStageHTML(it.fvRow), rule = _msRuleChip(it);
    return `
    <div class="stock-row ms-row" data-stock-open="${it.code}" data-stock-name="${escAttr(it.name)}" data-stock-tab="market">
      <span class="ms-nm"><span class="ms-name">${escapeHtml(it.name)}</span>${rule}</span>
      ${chgHTML}
      ${st.bar || '<span class="ms-pos"></span>'}
      <span class="ms-sub">${st.text || '<span class="ms-stage"></span>'}<span class="ms-ev">${ev.join(' ')}</span></span>
    </div>${rule && _msRuleOpen === it.code ? _msRulePanel(it) : ''}`;
  };
  const group = (name, list) => list.length
    ? `<div class="ms-group">${name} <b>${list.length}</b></div>${list.map(rowHTML).join('')}` : '';

  body.innerHTML = `<div class="ms-head">
    <span>${eventCnt ? `오늘 <b>${eventCnt}</b>종목에 공시·리포트` : '오늘 공시·리포트 있는 종목 없음'}</span>
    ${swapCnt ? `<span title="보유 종목 수급 오실레이터가 다 찼다·꺾임 — 교체 후보 버튼에서 확인">교체 검토 <b>${swapCnt}</b>종목</span>` : ''}
  </div>`
    + group('보유', items.filter(i => i.held)) + group('관심', items.filter(i => !i.held))
    + `<div class="ms-foot">공시는 오늘(${md(todayKst)}), 리포트는 최근 30일${fv?.date ? `, 수급은 ${md(fv.date)} 판정` : ''}</div>`;
  _msHeld = false;
  if (priceReady && !_msRuleOpen) lastSet('ms', body.innerHTML);
}


// ── 시황/공시/급등 로직은 분리된 파일에서 로드 ──
// market-overview.js    : loadMacroData, loadTrendChart, loadMarketOverview
// fear-greed.js         : loadFearGreed, setFgMarket (최상단 피어앤그리드)
// disclosure.js         : loadTodayDisclosures, loadAllDisclosures, toggleAllDisclosures
// taerin-picks.js       : loadTaerinPicks, renderTaerinPicks, setTpFilter (지켜볼 종목)
