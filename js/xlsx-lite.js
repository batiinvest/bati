// xlsx-lite.js — 브라우저에서 .xlsx를 읽는 작은 도구 (라이브러리 없음) (12-12)
//   .xlsx = zip 묶음 안의 XML. zip은 브라우저 내장 DecompressionStream('deflate-raw')로 풀고, XML은 DOMParser로 읽는다.
//   칸 값은 openpyxl load_workbook(read_only=True, data_only=True)과 같은 값으로 바꾼다 — 태린이아빠 원본 앱이 openpyxl로
//   엑셀을 읽으므로, 같은 엑셀이면 같은 글자가 나와야 원본 화면과 같아진다.
//     · 공유 문자열 = 일반 글(t) + 서식 조각(r/t)을 이은 것(발음 rPh 제외), 그 뒤 'x005F_' 지움(openpyxl reader/strings.py)
//     · 숫자 = 글에 '.' · 'e' · 'E'가 있으면 실수, 아니면 정수 / 날짜 서식(openpyxl is_date_format)이면 날짜·시각
//     · 수식은 저장된 결과값만(data_only), 빈 <v>는 빈 칸, 시트 크기(<dimension>)를 넘는 줄은 읽지 않음(read_only 동작)
//   쓰는 곳: kr-schedule.js(주요일정 — 원저자 엑셀 '일정' 시트)
//
//   const wb = await xlsxLite.open(arrayBuffer);
//   wb.sheetNames                         → ['일정', ...]
//   await wb.rows('일정', { minCol: 2, maxCol: 5 })
//                                         → [[칸, 칸, ...], ...]  (1번 줄부터, 빈 칸 = null, 칸 = { v: 값, py: 파이썬 str(값) })
//   await wb.file('xl/media/image1.png')  → Uint8Array (zip 안 파일 그대로) · wb.paths = zip 안 파일 이름 목록
//   xlsxLite.pyStrip(s)                   → 파이썬 str.strip()과 같은 앞뒤 공백 제거

const xlsxLite = (() => {
  // ── zip ───────────────────────────────────────────────
  function readZip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const u16 = p => dv.getUint16(p, true), u32 = p => dv.getUint32(p, true);
    const u64 = p => Number(dv.getBigUint64(p, true));
    let eocd = -1;
    for (let p = u8.length - 22; p >= Math.max(0, u8.length - 22 - 65535); p--) {
      if (u32(p) === 0x06054b50) { eocd = p; break; }
    }
    if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다 — zip 끝 표시가 없습니다');
    let count = u16(eocd + 10), cdOff = u32(eocd + 16);
    if (cdOff === 0xFFFFFFFF || count === 0xFFFF) {                 // zip64
      const loc = eocd - 20;
      if (loc < 0 || u32(loc) !== 0x07064b50) throw new Error('zip64 위치 정보를 찾지 못했습니다');
      const z64 = u64(loc + 8);
      if (u32(z64) !== 0x06064b50) throw new Error('zip64 끝 정보를 찾지 못했습니다');
      count = u64(z64 + 32); cdOff = u64(z64 + 48);
    }
    const dec = new TextDecoder('utf-8');
    const entries = new Map();
    let p = cdOff;
    for (let i = 0; i < count; i++) {
      if (u32(p) !== 0x02014b50) throw new Error('zip 목록이 깨졌습니다');
      const method = u16(p + 10), nlen = u16(p + 28), xlen = u16(p + 30), clen = u16(p + 32);
      let csize = u32(p + 20), usize = u32(p + 24), lho = u32(p + 42);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      // zip64 덧붙임(0x0001): 0xFFFFFFFF인 값만 usize · csize · lho 순서로 들어 있다
      let x = p + 46 + nlen;
      const xend = x + xlen;
      while (x + 4 <= xend) {
        const id = u16(x), sz = u16(x + 2);
        if (id === 0x0001) {
          let q = x + 4;
          if (usize === 0xFFFFFFFF) { usize = u64(q); q += 8; }
          if (csize === 0xFFFFFFFF) { csize = u64(q); q += 8; }
          if (lho === 0xFFFFFFFF) { lho = u64(q); q += 8; }
        }
        x += 4 + sz;
      }
      entries.set(name, { method, csize, usize, lho });
      p += 46 + nlen + xlen + clen;
    }
    return entries;
  }

  async function inflate(u8, entry) {
    if (u32At(u8, entry.lho) !== 0x04034b50) throw new Error('zip 파일 머리가 깨졌습니다');
    const nlen = u8[entry.lho + 26] | (u8[entry.lho + 27] << 8);
    const xlen = u8[entry.lho + 28] | (u8[entry.lho + 29] << 8);
    const start = entry.lho + 30 + nlen + xlen;
    const raw = u8.subarray(start, start + entry.csize);
    if (entry.method === 0) return raw.slice();
    if (entry.method !== 8) throw new Error(`지원하지 않는 압축 방식(${entry.method})입니다`);
    if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 압축 풀기를 지원하지 않습니다 — 최신 크롬·엣지에서 해 주세요');
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const u32At = (u8, p) => (u8[p] | (u8[p + 1] << 8) | (u8[p + 2] << 16) | (u8[p + 3] << 24)) >>> 0;

  // ── XML 도우미 (이름공간과 상관없이 localName으로) ──────────
  const kids = (el, name) => Array.from(el ? el.children : []).filter(c => c.localName === name);
  const kid = (el, name) => kids(el, name)[0] || null;
  const all = (el, name) => Array.from(el ? el.getElementsByTagNameNS('*', name) : []);
  function parseXml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('엑셀 안 XML을 읽지 못했습니다');
    return doc;
  }
  // openpyxl Text.content: 일반 글(t) + 서식 조각마다 r/t (발음 표기 rPh는 뺌)
  function textContent(el) {
    let s = '';
    const t = kid(el, 't');
    if (t) s += t.textContent;
    kids(el, 'r').forEach(r => { const rt = kid(r, 't'); if (rt) s += rt.textContent; });
    return s;
  }
  // zip 안 경로 정리: 'worksheets/sheet1.xml'(기준 폴더 기준) · '/xl/…'(맨 위 기준) · '../' 처리
  function resolvePath(base, target) {
    const parts = (target.startsWith('/') ? target.slice(1) : base + target).split('/');
    const out = [];
    parts.forEach(s => { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); });
    return out.join('/');
  }
  const colIndex = ref => {
    let n = 0;
    for (const ch of ref.toUpperCase()) {
      const c = ch.charCodeAt(0);
      if (c < 65 || c > 90) break;
      n = n * 26 + (c - 64);
    }
    return n;
  };

  // ── 파이썬 str() 흉내 ─────────────────────────────────
  // 파이썬 str.isspace() 문자 — JS trim()과 달리 \x1c~\x1f · \x85를 지우고 ﻿(BOM)는 남긴다
  const PY_WS = '\\t\\n\\x0b\\x0c\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
  const PY_STRIP_RE = new RegExp(`^[${PY_WS}]+|[${PY_WS}]+$`, 'g');
  const pyStrip = s => String(s).replace(PY_STRIP_RE, '');

  // 파이썬 repr(float): 가장 짧은 자리수는 JS와 같고, 지수 표기 기준(e<-4 또는 e>=16)과 모양(1e+16 · 1.5e-05)만 다르다
  function pyFloat(x) {
    if (Number.isNaN(x)) return 'nan';
    if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
    if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
    const [m, e] = x.toExponential().split('e');
    const exp = +e, neg = m.startsWith('-');
    const digits = m.replace('-', '').replace('.', '');
    if (exp < -4 || exp >= 16) {
      const mant = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
      return `${neg ? '-' : ''}${mant}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
    }
    let s;
    if (exp >= 0) {
      const ip = digits.slice(0, exp + 1).padEnd(exp + 1, '0'), fp = digits.slice(exp + 1);
      s = `${ip}.${fp || '0'}`;
    } else {
      s = `0.${'0'.repeat(-exp - 1)}${digits}`;
    }
    return (neg ? '-' : '') + s;
  }
  const pyInt = text => { try { return BigInt(text.replace(/^\+/, '')).toString(); } catch (e) { return text; } };
  const roundHalfEven = x => { const f = Math.floor(x), d = x - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const fracStr = us => (us ? '.' + pad(us, 6) : '');

  // openpyxl from_excel(value, epoch, timedelta) → 파이썬 str()
  const DAY_MS = 86400000;
  const WIN_EPOCH = Date.UTC(1899, 11, 30), MAC_EPOCH = Date.UTC(1904, 0, 1);
  function excelDateStr(value, date1904, isTd) {
    if (isTd) {                                              // timedelta(days=value), 마이크로초는 천 단위로 반올림
      let us = roundHalfEven(value * 864e8);
      if (us % 1e6) us = Math.floor(us / 1e6) * 1e6 + roundHalfEven((us - Math.floor(us / 1e6) * 1e6) / 1000) * 1000;
      const days = Math.floor(us / 864e8);
      let rest = us - days * 864e8;
      const micro = rest % 1e6; rest = (rest - micro) / 1e6;
      const hh = Math.floor(rest / 3600), mm = Math.floor((rest % 3600) / 60), ss = rest % 60;
      return `${days ? `${days} day${Math.abs(days) !== 1 ? 's' : ''}, ` : ''}${hh}:${pad(mm)}:${pad(ss)}${fracStr(micro)}`;
    }
    let day = Math.floor(value);
    const fraction = value - day;
    const diffMs = roundHalfEven(fraction * DAY_MS);
    if (value >= 0 && value < 1 && diffMs < DAY_MS) {          // 시각만
      const t = new Date(diffMs);
      return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}${fracStr(t.getUTCMilliseconds() * 1000)}`;
    }
    if (!date1904 && value > 0 && value < 60) day += 1;        // 엑셀 1900-02-29 버그 보정(openpyxl과 같음)
    const d = new Date((date1904 ? MAC_EPOCH : WIN_EPOCH) + day * DAY_MS + diffMs);
    const y = d.getUTCFullYear();
    if (!(y >= 1 && y <= 9999)) return '#VALUE!';
    return `${pad(y, 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${fracStr(d.getUTCMilliseconds() * 1000)}`;
  }
  // t="d"(ISO 날짜 글) → 파이썬 str(datetime/date/time) 대략
  function isoStr(s) {
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?Z?$/);
    if (m) return m[4] == null ? `${m[1]}-${m[2]}-${m[3]}` : `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}${m[7] && +m[7] ? '.' + m[7].padEnd(6, '0').slice(0, 6) : ''}`;
    m = s.match(/^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/);
    if (m) return `${m[1]}:${m[2]}:${m[3] || '00'}${m[4] && +m[4] ? '.' + m[4].padEnd(6, '0').slice(0, 6) : ''}`;
    return s;
  }

  // openpyxl styles/numbers.py — 내장 서식 중 날짜·시각(14~22, 45~47)과 is_date_format · is_timedelta_format
  const BUILTIN_DATE = { 14: 'mm-dd-yy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM',
    20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yy h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mmss.0' };
  const STRIP_FMT_RE = /".*?"|\[(?!hh?\]|mm?\]|ss?\])[^\]]*\]/g;
  const isDateFormat = f => f != null && /(?<![_\\])[dmhysDMHYS]/.test(f.split(';')[0].replace(STRIP_FMT_RE, ''));
  const isTdFormat = f => f != null && /\[hh?\](:mm(:ss(\.0*)?)?)?|\[mm?\](:ss(\.0*)?)?|\[ss?\](\.0*)?/i.test(f.split(';')[0]);

  // ── 통합 문서 ─────────────────────────────────────────
  async function open(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const entries = readZip(u8);
    const file = async path => {
      const e = entries.get(path);
      if (!e) throw new Error(`엑셀 안에 ${path}가 없습니다`);
      return inflate(u8, e);
    };
    const dec = new TextDecoder('utf-8');
    const xml = async path => parseXml(dec.decode(await file(path)));
    const relsOf = async path => {                           // 'xl/workbook.xml' → 'xl/_rels/workbook.xml.rels'
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
      const relPath = `${dir}_rels/${path.slice(dir.length)}.rels`;
      if (!entries.has(relPath)) return [];
      return all(await xml(relPath), 'Relationship').map(r => ({
        id: r.getAttribute('Id'), type: r.getAttribute('Type') || '',
        target: resolvePath(dir, r.getAttribute('Target') || ''),
      }));
    };

    // 통합 문서 위치(_rels/.rels의 officeDocument) — 보통 xl/workbook.xml
    const rootRels = await relsOf('.rels').catch(() => []);
    const wbPath = (rootRels.find(r => /\/officeDocument$/.test(r.type)) || {}).target || 'xl/workbook.xml';
    const wbDoc = await xml(wbPath);
    const wbRels = await relsOf(wbPath);
    const relById = Object.fromEntries(wbRels.map(r => [r.id, r]));
    const date1904 = ['1', 'true'].includes((all(wbDoc, 'workbookPr')[0]?.getAttribute('date1904') || '').toLowerCase());
    const sheets = all(wbDoc, 'sheet').map(s => {
      const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
        || s.getAttribute('r:id') || Array.from(s.attributes).find(a => a.localName === 'id')?.value;
      return { name: s.getAttribute('name'), path: relById[rid]?.target };
    });

    // 공유 문자열 · 날짜 서식 (처음 쓸 때 한 번)
    let shared = null, styles = null;
    const loadShared = async () => {
      if (shared) return shared;
      const r = wbRels.find(x => /\/sharedStrings$/.test(x.type));
      const path = r ? r.target : 'xl/sharedStrings.xml';
      shared = entries.has(path) ? all(await xml(path), 'si').map(si => textContent(si).replace(/x005F_/g, '')) : [];
      return shared;
    };
    const loadStyles = async () => {
      if (styles) return styles;
      styles = { date: new Set(), td: new Set() };
      const r = wbRels.find(x => /\/styles$/.test(x.type));
      const path = r ? r.target : 'xl/styles.xml';
      if (!entries.has(path)) return styles;
      const doc = await xml(path);
      const custom = {};
      all(doc, 'numFmt').forEach(n => { custom[+n.getAttribute('numFmtId')] = n.getAttribute('formatCode'); });
      const cellXfs = all(doc, 'cellXfs')[0];
      kids(cellXfs, 'xf').forEach((xf, idx) => {
        const id = +(xf.getAttribute('numFmtId') || 0);
        const fmt = id in custom ? custom[id] : BUILTIN_DATE[id];   // 내장 중 날짜가 아닌 것은 판정에 상관없음
        if (isDateFormat(fmt)) styles.date.add(idx);
        if (isTdFormat(fmt)) styles.td.add(idx);
      });
      return styles;
    };

    // 칸 → { v, py } (openpyxl WorkSheetParser.parse_cell, data_only=True)
    function cellValue(c, ss, st) {
      const t = c.getAttribute('t') || 'n';
      const sId = +(c.getAttribute('s') || 0);
      if (t === 'inlineStr') {
        const is = kid(c, 'is');
        if (!is) return null;
        const s = textContent(is);
        return { v: s, py: s };
      }
      const vEl = kid(c, 'v');
      const raw = vEl ? vEl.textContent : '';
      if (raw === '') return null;                               // findtext(...) or None
      if (t === 'n') {
        const isFloat = /[.eE]/.test(raw);
        const num = Number(raw);
        if (st.date.has(sId)) return { v: num, py: excelDateStr(num, date1904, st.td.has(sId)) };
        return { v: num, py: isFloat ? pyFloat(num) : pyInt(raw) };
      }
      if (t === 's') { const s = ss[+raw]; return s == null ? null : { v: s, py: s }; }
      if (t === 'b') { const b = !!+raw; return { v: b, py: b ? 'True' : 'False' }; }
      if (t === 'd') return { v: raw, py: isoStr(raw) };
      return { v: raw, py: raw };                                // str(수식 글 결과) · e(오류 글) 등
    }

    // 시트 줄 읽기 — openpyxl ReadOnlyWorksheet.iter_rows(min_col, max_col, values_only=True)와 같은 범위
    async function rows(name, { minCol = 1, maxCol = null } = {}) {
      const sh = sheets.find(s => s.name === name);
      if (!sh || !sh.path) throw new Error(`'${name}' 시트가 없습니다`);
      const [ss, st, doc] = await Promise.all([loadShared(), loadStyles(), xml(sh.path)]);
      // 시트 크기 <dimension ref="A1:H215">: 끝 줄을 넘는 줄은 버리고, 열 끝을 안 주면 그 열까지 채운다(openpyxl read_only와 같음)
      const dimRef = all(doc, 'dimension')[0]?.getAttribute('ref');
      let maxRow = null;
      if (dimRef) {
        const last = dimRef.split(':').pop();
        maxRow = +(last.match(/\d+/) || [0])[0] || null;
        if (!maxCol) maxCol = colIndex(last) || null;
      }
      const out = [];
      let rowCounter = 0;
      for (const rEl of all(doc, 'row')) {
        const rAttr = rEl.getAttribute('r');
        rowCounter = rAttr != null ? Math.trunc(+rAttr) : rowCounter + 1;
        if (maxRow != null && rowCounter > maxRow) break;
        let colCounter = 0;
        const cells = [];
        kids(rEl, 'c').forEach(c => {
          const ref = c.getAttribute('r');
          colCounter = ref ? colIndex(ref) : colCounter + 1;
          cells.push([colCounter, c]);
        });
        const lastCol = maxCol || (cells.length ? cells[cells.length - 1][0] : 0);
        const width = Math.max(0, lastCol + 1 - minCol);
        const row = new Array(width).fill(null);
        cells.forEach(([col, c]) => { if (col >= minCol && col <= lastCol) row[col - minCol] = cellValue(c, ss, st); });
        while (out.length < rowCounter - 1) out.push(maxCol ? new Array(Math.max(0, maxCol + 1 - minCol)).fill(null) : []);
        if (out.length === rowCounter - 1) out.push(row);
      }
      if (maxRow != null) while (out.length < maxRow) out.push(maxCol ? new Array(Math.max(0, maxCol + 1 - minCol)).fill(null) : []);
      return out;
    }

    return { sheetNames: sheets.map(s => s.name), paths: Array.from(entries.keys()), file, rows };
  }

  return { open, pyStrip };
})();
