// disclosure.js — 공시 탭: 오늘 실적 공시, 전체 공시 토글
// 의존: config.js (sb)
//
// [v3] daily_disclosures 테이블 조회 (app_config JSON 탈출)
//   - 카테고리별 필터 쿼리 가능
//   - 프론트 Supabase 쿼리: 1회 (category별 분리 조회 불필요 — 오늘 전체 1회)

let _allDiscLoaded = false;

function toggleAllDisclosures() {
  const panel = document.getElementById('inv-all-disclosure');
  const btn   = document.getElementById('inv-disclosure-expand-btn');
  if (!panel) return;

  const isOpen = panel.style.display !== 'none';
  panel.style.display = isOpen ? 'none' : 'block';
  btn.textContent = isOpen ? '+ 전체 공시' : '− 전체 공시';

  if (!isOpen && !_allDiscLoaded) {
    _allDiscLoaded = true;
    loadAllDisclosures();
  }
}

async function loadAllDisclosures() {
  const el = document.getElementById('inv-all-disclosure-list');
  if (!el) return;

  el.innerHTML = loadingHTML('공시 목록 불러오는 중');

  // ── daily_disclosures 오늘 전체 — 실적 시즌엔 하루 1,500~2,200건이라 페이지로 다 받는다(1,000행 잘림 방지) ──
  const todayStr = kstToday();
  let all, error = null;
  try {
    all = await fetchAllPages(sb.from('daily_disclosures')
      .select('corp_code,corp_name,report_nm,rcept_no,category,market_cap,insider_summary')
      .eq('base_date', todayStr)
      .order('category')
      .order('corp_name')
      .order('rcept_no'));   // 페이지 경계 결정성
  } catch (e) { error = e; }

  if (error || !all?.length) {
    el.innerHTML = `<div style="padding:1.25rem;text-align:center;color:var(--text2);font-size:calc(12px*var(--m-sub))">
      ${error ? '조회 오류: ' + escapeHtml(error.message) : '전체 공시 데이터 없음 (매일 18:30 업데이트)'}
    </div>`;
    return;
  }

  // 카테고리 색은 config.js DISC_CAT_STYLE 공용(분류는 백엔드 완료 — 여기선 색상만), 키 순서가 목록 순서
  const CATEGORY_STYLE = DISC_CAT_STYLE;
  const CATEGORY_ORDER = Object.keys(CATEGORY_STYLE);

  // 카테고리별 그룹핑 (d.category는 백엔드에서 부여)
  const categorized = {};
  CATEGORY_ORDER.forEach(c => { categorized[c] = []; });
  all.forEach(d => {
    const cat = d.category || '기타';
    (categorized[cat] || (categorized['기타'] = categorized['기타'] || [])).push(d);
  });

  const dartLink = (d) =>
    d.rcept_no ? `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(d.rcept_no)}` : null;

  // insider_summary → 배지 HTML
  const reasonBadge = (summary) => {
    if (!summary) return '';
    const { type, buy, sell, change, ratio_before, ratio_after, period } = summary;
    if (type === 'plan') {
      const parts = [];
      if (buy)    parts.push(`<span style="color:var(--red);font-size:calc(11px*var(--m-label));font-weight:600">▲예정취득 ${buy.toLocaleString()}주</span>`);
      if (sell)   parts.push(`<span style="color:var(--blue);font-size:calc(11px*var(--m-label));font-weight:600">▼예정처분 ${sell.toLocaleString()}주</span>`);
      if (period) parts.push(`<span class="t-meta">(${escapeHtml(period)})</span>`);
      return parts.join(' ');
    }
    if (type === 'major') return `<span style="color:var(--yellow);font-size:calc(11px*var(--m-label));font-weight:600">⚠ 최대주주 지분변동</span>`;
    if (type === 'bulk') {
      const bfRt = ratio_before != null ? ratio_before.toFixed(2) + '%' : '';
      const afRt = ratio_after  != null ? ratio_after.toFixed(2)  + '%' : '';
      const rtTxt = (bfRt && afRt && bfRt !== afRt) ? `${bfRt}→${afRt}` : (afRt || bfRt || '');
      if (change > 0)  return `<span style="color:var(--red);font-size:calc(11px*var(--m-label));font-weight:600">▲취득 ${Math.abs(change).toLocaleString()}주${rtTxt ? ' (' + rtTxt + ')' : ''}</span>`;
      if (change < 0)  return `<span style="color:var(--blue);font-size:calc(11px*var(--m-label));font-weight:600">▼처분 ${Math.abs(change).toLocaleString()}주${rtTxt ? ' (' + rtTxt + ')' : ''}</span>`;
      return `<span class="t-meta">${rtTxt ? '보유 ' + rtTxt + ' ' : ''}변동없음</span>`;
    }
    // insider
    const parts = [];
    if (buy)  parts.push(`<span style="color:var(--red);font-size:calc(11px*var(--m-label));font-weight:600">▲취득 ${buy.toLocaleString()}주</span>`);
    if (sell) parts.push(`<span style="color:var(--blue);font-size:calc(11px*var(--m-label));font-weight:600">▼처분 ${sell.toLocaleString()}주</span>`);
    return parts.join(' ');
  };

  // 지분공시: corp_code 기준 deduplicate
  const deduplicateByCorpCode = (items) => {
    const seen = {};
    return items.filter(d => {
      const key = d.corp_code || d.corp_name;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  };

  const NEEDS_BADGE = new Set(['지분공시', '대량보유', '최대주주변동', '거래계획(예고)']);

  const catHTML = CATEGORY_ORDER.map(label => {
    const items = categorized[label];
    if (!items?.length) return '';

    const style      = CATEGORY_STYLE[label];
    const isInsider  = label === '지분공시';
    const needsBadge = NEEDS_BADGE.has(label);
    const displayItems = isInsider ? deduplicateByCorpCode(items) : items;

    return `
      <div style="padding:.75rem 1rem;border-bottom:1px solid var(--border)">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span style="font-size:calc(12px*var(--m-sub));font-weight:600;padding:2px 8px;border-radius:100px;background:${style.bg};color:${style.color}">${label}</span>
          <span class="t-meta">${displayItems.length}건${isInsider && displayItems.length < items.length ? ` (${items.length}건 공시)` : ''}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(${needsBadge ? '240' : '180'}px,1fr));gap:6px">
          ${displayItems.map(d => {
            const link    = dartLink(d);
            const badge   = needsBadge ? reasonBadge(d.insider_summary) : '';
            const origCount = isInsider && d.corp_code
              ? items.filter(x => x.corp_code === d.corp_code).length : 1;
            const countBadge = isInsider && origCount > 1
              ? `<span style="display:inline-flex;align-items:center;justify-content:center;
                  min-width:18px;height:18px;padding:0 5px;border-radius:100px;
                  background:var(--tg);color:var(--on-tg);font-size:calc(11px*var(--m-label));font-weight:700;flex-shrink:0">${origCount}</span>` : '';
            return `<div style="display:flex;flex-direction:column;gap:3px;padding:6px 10px;
                background:var(--bg3);border-radius:var(--radius-sm);
                border:1px solid ${badge ? 'var(--border2)' : 'var(--border)'};
                cursor:${link ? 'pointer' : 'default'}"
                ${link ? `onclick="window.open('${escJsStr(link)}','_blank','noopener')"` : ''}>
              <div style="display:flex;align-items:center;gap:6px">
                <span style="font-size:calc(12px*var(--m-sub));font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                      title="${escAttr(d.report_nm)}">${escapeHtml(d.corp_name)}</span>
                ${countBadge}
                ${link ? `<a href="${escAttr(link)}" target="_blank" rel="noopener"
                    style="font-size:calc(11px*var(--m-label));color:var(--tg);flex-shrink:0;text-decoration:none"
                    onclick="event.stopPropagation()" title="${escAttr(d.report_nm)}">DART↗</a>` : ''}
              </div>
              ${badge ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${badge}</div>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }).join('');

  el.innerHTML = catHTML + `<div style="padding:4px 1rem 10px;font-size:calc(11px*var(--m-label));color:var(--text2)">총 ${all.length}건 표시</div>`;
}

// ── 오늘 실적 공시 목록 ──
async function loadTodayDisclosures() {
  const el = document.getElementById('inv-disclosure-list');
  if (!el) return;

  setAsOf('inv-disclosure-date', kstToday());
  // 없는 날 접어 둔 것 되돌리기(새로고침으로 다시 들어올 때)
  el.style.display = '';
  document.querySelector('#inv-disc-card .inv-disc-none')?.remove();
  const _discNone = msg => {   // 빈 칸 카드 대신 제목 옆 '없음' 한 줄(12-19 디자인 점수)
    el.style.display = 'none';
    document.querySelector('#inv-disc-card .card-title')?.insertAdjacentHTML('afterend', `<span class="inv-disc-none t-meta">${msg}</span>`);
  };

  const { data: cfg } = await sb.from('app_config')
    .select('value,description')
    .eq('key', 'today_earnings_corps')
    .maybeSingle();

  if (!cfg?.value) {
    _discNone('아직 없음 — 매일 18:30 업데이트');
    if (typeof invSum === 'function') invSum('earn', null);
    return;
  }

  let corps = [];
  try { corps = JSON.parse(cfg.value); } catch { }
  // 오늘 한 줄 (investment.js) — 오늘 실적 공시 낸 곳 수
  if (typeof invSum === 'function') invSum('earn', corps.length ? { label: '오늘 실적 공시', to: 'inv-disc-card', html: `<b>${corps.length}</b>곳` } : null);

  if (!corps.length) {
    _discNone('오늘 없음');
    return;
  }

  const reprtColor = (nm, isAmended) => {
    const base = nm.includes('사업보고서') ? { bg: 'rgba(42,171,238,.15)',  color: '#2AABEE', label: '연간' }
                : nm.includes('반기')      ? { bg: 'rgba(45,206,137,.15)',  color: '#2dce89', label: '반기' }
                : nm.includes('분기')      ? { bg: 'rgba(251,99,64,.15)',   color: '#fb6340', label: '분기' }
                :                            { bg: 'rgba(139,144,167,.15)', color: '#8b90a7', label: '공시' };
    if (isAmended) return { ...base, label: base.label + '(정정)', bg: 'color-mix(in srgb, var(--warn) 15%, transparent)', color: 'var(--warn)' };
    return base;
  };

  el.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;padding:.75rem 1rem">
      ${corps.map(c => {
        const badge = reprtColor(c.report_nm || '', c.is_amended);
        return `<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--bg3);
            border-radius:var(--radius-sm);border:1px solid ${c.is_amended ? 'rgba(245,158,11,.3)' : 'var(--border)'}">
          <span style="font-size:calc(11px*var(--m-label));padding:2px 6px;border-radius:100px;background:${badge.bg};color:${badge.color};font-weight:600;white-space:nowrap">${badge.label}</span>
          <span style="font-size:calc(13px*var(--m-body));font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(c.corp_name)}</span>
        </div>`;
      }).join('')}
    </div>
    <div style="padding:4px 1rem 8px;font-size:calc(11px*var(--m-label));color:var(--text2)">
      총 ${corps.length}개 종목 공시 · 재무 데이터 수집 완료
    </div>`;
}
