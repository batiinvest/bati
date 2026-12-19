# BatiInvest 로고·앱 아이콘 만들기 (12-19 최종본 D1 — 12-17 로고를 바꿈)
#   앱 아이콘 = 블라우|그라나 대각선 바탕 + 흰 BATI(마지막 I가 모래시계) + 노란 INVEST
#   모래시계 = 흰 받침 + 유리 속 아르헨티나 국기 3단(셀레스테·흰·셀레스테), 모래 없음
#   탭 아이콘(16~48px) = 모래시계 하나, 유리는 셀레스테 한 색(작은 크기에서 3단이 뭉개져서)
#   색은 바르셀로나(블라우·그라나·노랑·남색) + 아르헨티나(셀레스테·흰색) 6가지만
#   INVEST 글자는 Noto Sans KR(SIL OFL)을 윤곽선으로 바꿔 넣음 → 글꼴 없는 기기에서도 똑같이 보임
#   글자 로고 = 한 줄(사이드바·로그인, 남색 화면용 + 밝은 화면용) · 두 줄(블로그·채널) → brand/
# 실행: python tools/brand_logo.py [출력 폴더 — 없으면 저장소]   (Windows · NotoSansKR-VF.ttf · 크롬 · fontTools · Pillow)
# 아이콘을 바꿀 땐 파일 이름을 새로 짓고 sw.js VER를 올릴 것(설치된 앱이 새 아이콘을 받게).
import os, sys, subprocess, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_PATH = 'C:/Windows/Fonts/NotoSansKR-VF.ttf'
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
NAME = 'bati-d1'          # 파일 이름 앞부분(바꾸면 새 이름 → 캐시 우회)

BLAU, GRANA, GOLD, NAVY, CELESTE, WHITE = '#004D98', '#A50044', '#EDBB00', '#181733', '#75AADB', '#FFFFFF'

# ── INVEST 윤곽선 ──
_font = TTFont(FONT_PATH); _cmap = _font.getBestCmap(); _upm = _font['head'].unitsPerEm
def text_path(s, wght, size, x, y, track=0.0, anchor='start'):
    gs = _font.getGlyphSet(location={'wght': wght}); sc = size / _upm
    adv = [gs[_cmap[ord(c)]].width * sc for c in s]; tr = track * size
    total = sum(adv) + tr * (len(s) - 1)
    cx = x - {'start': 0, 'middle': total / 2, 'end': total}[anchor]; out = []
    for c, a in zip(s, adv):
        pen = SVGPathPen(gs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        gs[_cmap[ord(c)]].draw(TransformPen(pen, (sc, 0, 0, -sc, cx, y))); out.append(pen.getCommands()); cx += a + tr
    return ' '.join(out), total

# ── BATI (높이 100, 선 굵기 16, 둥근 끝) · B 0 · A 72 · T 124 · 모래시계 194 → 폭 246 ──
W = 246
def letters(c):
    return (f'<path stroke="{c}" d="M9 9V91M9 9H30A19 19 0 0 1 30 47H9M9 47H33A22 22 0 0 1 33 91H9"/>'
            f'<path stroke="{c}" d="M80 91L104 9L128 91M90 64H118"/>'
            f'<path stroke="{c}" d="M132 9H180M156 9V91"/>')
def glass_d(x=194):
    return (f'M{x+11} 12C{x+11} 36 {x+23} 42 {x+23} 50C{x+23} 58 {x+11} 64 {x+11} 88'
            f'H{x+41}C{x+41} 64 {x+29} 58 {x+29} 50C{x+29} 42 {x+41} 36 {x+41} 12Z')
def hourglass(cid, plate, x=194, flag=True, outline=None):
    g = glass_d(x)
    if flag:   # 유리 속 국기 3단
        body = (f'<clipPath id="{cid}"><path d="{g}"/></clipPath><g clip-path="url(#{cid})" stroke="none">'
                f'<rect x="{x}" y="0" width="52" height="100" fill="{CELESTE}"/><rect x="{x}" y="37.3" width="52" height="25.4" fill="{WHITE}"/></g>')
    else:
        body = f'<path fill="{CELESTE}" stroke="none" d="{g}"/>'
    if outline: body += f'<path fill="none" stroke="{outline}" stroke-width="3.5" stroke-linejoin="round" d="{g}"/>'
    return body + f'<path stroke="{plate}" d="M{x+8} 9H{x+44}M{x+8} 91H{x+44}"/>'
def grp(s): return f'<g fill="none" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">{s}</g>'
def bati(cid, fg=WHITE, outline=None): return grp(letters(fg) + hourglass(cid, fg, outline=outline))

STACK_H = 160                       # BATI(1~99) + INVEST(대문자 124~160)
def stacked_body(cid, fg=WHITE, inv=GOLD, outline=None):
    d, _ = text_path('INVEST', 800, 50, W / 2, STACK_H, track=0.28, anchor='middle')
    return bati(cid, fg, outline) + f'<path fill="{inv}" d="{d}"/>'

# ── 앱 아이콘 ──
def tile_bg(rx):
    return (f'<defs><clipPath id="tile"><rect width="100" height="100" rx="{rx}"/></clipPath></defs>'
            f'<g clip-path="url(#tile)"><rect width="100" height="100" fill="{BLAU}"/><path d="M100 0V100H0Z" fill="{GRANA}"/></g>')
def place(body, w, h, s): return f'<g transform="translate({50 - w*s/2:.2f} {50 - h*s/2:.2f}) scale({s})">{body}</g>'
def icon_svg(rounded=True, s=.31, title=True):
    """rounded: 모서리 둥근 타일 / False: 꽉 찬 정사각형(아이폰·안드로이드 — 기기가 모양을 자름)
       s: 글자 크기(.31 보통 · .27 안드로이드·원형 프로필 — 지름 80% 원 안에 들어감)"""
    head = ('<title>BatiInvest</title><desc>블라우·그라나 대각선 바탕 위 BATI(마지막 I가 모래시계) INVEST</desc>' if title else '')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">{head}{tile_bg(22 if rounded else 0)}'
            f'{place(stacked_body("g1"), W, STACK_H, s)}</svg>')
def favicon_svg(title=True):
    """탭 아이콘 — 모래시계 하나(유리 셀레스테 한 색)"""
    head = '<title>BatiInvest</title>' if title else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">{head}{tile_bg(22)}'
            f'{place(grp(hourglass("g1", WHITE, x=0, flag=False)), 52, 100, .66)}</svg>')

# ── 글자 로고 ──
def wordmark_inline(dark=True):
    """BATI INVEST 한 줄 — 사이드바·로그인. dark = 남색 화면 위(흰 BATI·노란 INVEST), light = 밝은 화면 위(남색 BATI·블라우 INVEST)"""
    fg, inv, ol = (WHITE, GOLD, None) if dark else (NAVY, BLAU, CELESTE)
    d, w = text_path('INVEST', 700, 50, W + 34, 91, track=0.3)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W + 34 + w:.1f} 100" role="img"><title>BATI INVEST</title>'
            f'{bati("g1", fg, ol)}<path fill="{inv}" d="{d}"/></svg>')
def wordmark_stacked(dark=True):
    """BATI / INVEST 두 줄 — 블로그·채널 등 바깥용"""
    fg, inv, ol = (WHITE, GOLD, None) if dark else (NAVY, BLAU, CELESTE)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 {W + 8} {STACK_H + 8}" role="img"><title>BATI INVEST</title>'
            f'{stacked_body("g1", fg, inv, ol)}</svg>')

# ── 파일 쓰기 · PNG ──
def write(rel, s):
    p = os.path.join(ROOT, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f: f.write(s + '\n')
def render_png(svg_text, w, h, sizes, out_pattern, bg='transparent', pad=0):
    with tempfile.TemporaryDirectory() as td:
        sp, hp, pp = (os.path.join(td, n) for n in ('a.svg', 'a.html', 'a.png'))
        open(sp, 'w', encoding='utf-8').write(svg_text)
        open(hp, 'w', encoding='utf-8').write(
            f'<!doctype html><html><body style="margin:0;background:{bg};width:{w}px;height:{h}px;display:flex;align-items:center;justify-content:center">'
            f'<img src="a.svg" style="width:{w - 2*pad}px;height:{h - 2*pad}px;object-fit:contain"></body></html>')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
                        f'--window-size={w},{h}', f'--screenshot={pp}', 'file:///' + hp.replace('\\', '/')], check=True, capture_output=True)
        im = Image.open(pp).convert('RGBA')
        for sw, sh in sizes:
            out = os.path.join(ROOT, out_pattern.format(w=sw, h=sh)); os.makedirs(os.path.dirname(out), exist_ok=True)
            im.resize((sw, sh), Image.LANCZOS).save(out, optimize=True)

if __name__ == '__main__':
    N = NAME
    write(f'icons/{N}-icon.svg', icon_svg(True))                 # 매니페스트(크기 무관)
    write(f'icons/{N}-favicon.svg', favicon_svg())               # 브라우저 탭
    rnd, sq, safe = icon_svg(True, title=False), icon_svg(False, title=False), icon_svg(False, .27, False)
    render_png(rnd, 1024, 1024, [(512, 512), (192, 192)], f'icons/{N}-{{w}}.png')
    render_png(sq, 1024, 1024, [(180, 180)], f'icons/{N}-apple-180.png')
    render_png(safe, 1024, 1024, [(512, 512), (192, 192)], f'icons/{N}-maskable-{{w}}.png')
    render_png(safe, 1280, 1280, [(640, 640)], f'brand/{N}-profile-640.png')   # 텔레그램·유튜브 프로필(원형으로 잘려도 안전)
    fav = favicon_svg(False)
    render_png(fav, 768, 768, [(48, 48), (32, 32)], f'icons/{N}-favicon-{{w}}.png')
    write(f'brand/{N}-wordmark-inline.svg', wordmark_inline(True))
    write(f'brand/{N}-wordmark-inline-light.svg', wordmark_inline(False))
    write(f'brand/{N}-wordmark.svg', wordmark_stacked(True))
    write(f'brand/{N}-wordmark-light.svg', wordmark_stacked(False))
    render_png(wordmark_stacked(True), 1772, 1000, [(886, 500)], f'brand/{N}-logo-dark.png', bg=NAVY, pad=170)
    render_png(wordmark_stacked(False), 1772, 1000, [(886, 500)], f'brand/{N}-logo-light.png', bg=WHITE, pad=170)
    print('ok', ROOT)
