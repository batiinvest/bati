# BatiInvest 로고·앱 아이콘 만들기 (12-17)
#   심볼 = 모래시계(위 칸 모래가 아래 칸에서 계단으로 쌓임) → icons/bati-*.png·svg
#   글자 = BATI(마지막 I가 모래시계) + INVEST → brand/bati-wordmark*.svg·png
# 색은 바르사 색(css/style.css --fcb-*). 글자 INVEST는 Noto Sans KR(SIL OFL — 로고 사용 가능)을
# 윤곽선으로 바꿔 넣으므로 글꼴 없는 기기에서도 똑같이 보인다. BATI 네 글자는 직접 그린 도형.
# 실행: python tools/brand_logo.py   (Windows · NotoSansKR-VF.ttf · 크롬 · fontTools · Pillow 필요)
# 아이콘을 바꿀 땐 파일 이름을 새로 짓고 sw.js VER를 올릴 것(설치된 앱이 새 아이콘을 받게).
import os, subprocess, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_PATH = 'C:/Windows/Fonts/NotoSansKR-VF.ttf'
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

NAVY, BLAU, GRANA, GOLD, WHITE, LAV = '#181733', '#004D98', '#A50044', '#EDBB00', '#FFFFFF', '#C9C8E0'

# ── 글자(INVEST) 윤곽선 ─────────────────────────────────────
_font = TTFont(FONT_PATH)
_cmap = _font.getBestCmap()
_upm = _font['head'].unitsPerEm

def text_path(s, wght, size, x, y, track=0.0, anchor='start'):
    gs = _font.getGlyphSet(location={'wght': wght})
    sc = size / _upm
    adv = [gs[_cmap[ord(c)]].width * sc for c in s]
    tr = track * size
    total = sum(adv) + tr * (len(s) - 1)
    cx = x - {'start': 0, 'middle': total / 2, 'end': total}[anchor]
    out = []
    for c, a in zip(s, adv):
        pen = SVGPathPen(gs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        gs[_cmap[ord(c)]].draw(TransformPen(pen, (sc, 0, 0, -sc, cx, y)))
        out.append(pen.getCommands())
        cx += a + tr
    return ' '.join(out), total

# ── 심볼: 모래시계 (0..100) ─────────────────────────────────
GLASS = 'M30 19C30 34 46 40 46 50C46 60 30 66 30 81H70C70 66 54 60 54 50C54 40 70 34 70 19Z'

def hourglass(cid):
    return (f'<clipPath id="{cid}"><path d="{GLASS}"/></clipPath>'
            f'<g clip-path="url(#{cid})" fill="{GOLD}">'
            '<path d="M20 31Q50 39 80 31V52H20Z"/>'            # 위 칸: 가운데가 꺼지며 빠져나가는 모래
            '<rect x="48.9" y="46" width="2.2" height="21"/>'  # 떨어지는 모래 줄기
            '<path d="M20 82V77H37V72H44V66H80V82Z"/>'         # 아래 칸: 오른쪽으로 오르는 계단(쌓이는 수익)
            '</g>'
            f'<path d="{GLASS}" fill="none" stroke="{WHITE}" stroke-width="6" stroke-linejoin="round"/>'
            f'<rect x="20" y="11" width="60" height="9" rx="3" fill="{GOLD}"/>'
            f'<rect x="20" y="80" width="60" height="9" rx="3" fill="{GOLD}"/>')

def icon_svg(rounded=True, title=True):
    """rounded: 모서리 둥근 타일(파비콘·설치 아이콘) / False: 꽉 찬 정사각형(아이폰·maskable — 기기가 모양을 자름)"""
    rx = 22 if rounded else 0
    head = ('<title>BatiInvest</title><desc>블라우 타일 위 모래시계 — 위 칸 모래가 아래 칸에서 계단으로 쌓임</desc>'
            if title else '')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">{head}'
            f'<defs><clipPath id="tile"><rect width="100" height="100" rx="{rx}"/></clipPath></defs>'
            f'<g clip-path="url(#tile)"><rect width="100" height="100" fill="{BLAU}"/>'
            f'<path d="M0 0H38L0 38ZM100 100H62L100 62Z" fill="{GRANA}"/></g>'
            f'<g transform="translate(12 12) scale(.76)">{hourglass("glass")}</g></svg>')

# ── 글자: BATI (높이 100, 마지막 I = 모래시계) ─────────────────
B_D = ('M0 0H44C60 0 70 10 70 25C70 35 65 42 57 46C68 50 75 59 75 72C75 89 63 100 46 100H0Z'
       'M22 19H42C46.5 19 49 22 49 29.5C49 37 46.5 40 42 40H22Z'
       'M22 58H45C50 58 53 61.5 53 69.5C53 77.5 50 81 45 81H22Z')
A_D = 'M85 100L114 0H138L167 100H143L137.2 80H114.8L109 100ZM126 41.4L132.6 64H119.4Z'
T_D = 'M161 0H231V20H207V100H185V20H161Z'
I_D = ('M241 3Q241 0 244 0H284Q287 0 287 3V15H281C281 31 268.5 40 268.5 50C268.5 60 281 69 281 85H287V97'
       'Q287 100 284 100H244Q241 100 241 97V85H247C247 69 259.5 60 259.5 50C259.5 40 247 31 247 15H241Z')
BATI_W = 287

def bati(fg, accent):
    return (f'<path fill="{fg}" fill-rule="evenodd" d="{B_D}{A_D}{T_D}"/>'
            f'<path fill="{accent}" d="{I_D}"/>')

def stripe(y, w=BATI_W, n=8, h=6):
    seg = w / n
    return ''.join(f'<rect x="{i*seg:.2f}" y="{y}" width="{seg:.2f}" height="{h}" fill="{BLAU if i % 2 == 0 else GRANA}"/>'
                   for i in range(n))

def wordmark_stacked(dark=True):
    """BATI / INVEST / 블라우그라나 줄 — 블로그·채널 등 바깥용"""
    fg, acc, sub = (WHITE, GOLD, LAV) if dark else (NAVY, BLAU, NAVY)
    d, _ = text_path('INVEST', 600, 26, BATI_W / 2, 143, track=0.62, anchor='middle')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 303 178" role="img">'
            f'<title>BATI INVEST</title>{bati(fg, acc)}<path fill="{sub}" d="{d}"/>{stripe(156)}</svg>')

def wordmark_inline(dark=True):
    """BATI INVEST 한 줄 — 사이드바·로그인 화면(남색 바탕)"""
    fg, acc, sub = (WHITE, GOLD, LAV) if dark else (NAVY, BLAU, NAVY)
    d, w = text_path('INVEST', 600, 64, BATI_W + 28, 100, track=0.22)
    W = BATI_W + 28 + w
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.1f} 100" role="img">'
            f'<title>BATI INVEST</title>{bati(fg, acc)}<path fill="{sub}" d="{d}"/></svg>')

# ── 파일 쓰기 · PNG 렌더 ─────────────────────────────────────
def write(rel, s):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s + '\n')
    return p

def render_png(svg_text, w, h, sizes, out_pattern, bg='transparent', pad=0):
    """크롬 헤드리스로 크게 그린 뒤 Pillow로 줄임. sizes = [(가로, 세로), ...]"""
    with tempfile.TemporaryDirectory() as td:
        sp = os.path.join(td, 'a.svg'); hp = os.path.join(td, 'a.html'); pp = os.path.join(td, 'a.png')
        open(sp, 'w', encoding='utf-8').write(svg_text)
        open(hp, 'w', encoding='utf-8').write(
            f'<!doctype html><html><body style="margin:0;background:{bg};width:{w}px;height:{h}px;'
            f'display:flex;align-items:center;justify-content:center">'
            f'<img src="a.svg" style="width:{w - 2*pad}px;height:{h - 2*pad}px;object-fit:contain"></body></html>')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        '--default-background-color=00000000', f'--window-size={w},{h}',
                        f'--screenshot={pp}', 'file:///' + hp.replace('\\', '/')],
                       check=True, capture_output=True)
        im = Image.open(pp).convert('RGBA')
        for sw, sh in sizes:
            out = os.path.join(ROOT, out_pattern.format(w=sw, h=sh))
            os.makedirs(os.path.dirname(out), exist_ok=True)
            im.resize((sw, sh), Image.LANCZOS).save(out, optimize=True)

if __name__ == '__main__':
    # 앱 아이콘
    write('icons/bati-icon.svg', icon_svg(rounded=True))
    rnd, sq = icon_svg(True, False), icon_svg(False, False)
    render_png(rnd, 1024, 1024, [(512, 512)], 'icons/bati-512.png')
    render_png(rnd, 1024, 1024, [(192, 192)], 'icons/bati-192.png')
    render_png(rnd, 1024, 1024, [(48, 48)], 'icons/bati-favicon-48.png')
    render_png(rnd, 1024, 1024, [(32, 32)], 'icons/bati-favicon-32.png')
    render_png(sq, 1024, 1024, [(512, 512)], 'icons/bati-maskable-512.png')
    render_png(sq, 1024, 1024, [(192, 192)], 'icons/bati-maskable-192.png')
    render_png(sq, 1024, 1024, [(180, 180)], 'icons/bati-apple-180.png')
    render_png(sq, 1024, 1024, [(640, 640)], 'brand/bati-profile-640.png')   # 텔레그램·유튜브 프로필(원형으로 잘려도 안전)
    # 글자 로고
    write('brand/bati-wordmark-inline.svg', wordmark_inline(True))
    write('brand/bati-wordmark.svg', wordmark_stacked(True))
    write('brand/bati-wordmark-light.svg', wordmark_stacked(False))
    render_png(wordmark_stacked(True), 1772, 1000, [(886, 500)], 'brand/bati-logo-dark.png', bg=NAVY, pad=160)
    render_png(wordmark_stacked(False), 1772, 1000, [(886, 500)], 'brand/bati-logo-light.png', bg=WHITE, pad=160)
    print('ok')
