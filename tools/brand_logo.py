# BatiInvest 로고·앱 아이콘 만들기 (12-19 후보 D2 — 4번: 사2 + 국기 글자 + 남색 테두리)
#   바탕 = 위 블라우 · 아래 그라나, 경계는 BATI와 INVEST 사이로 오른쪽이 살짝 오르는 사선(바르사)
#   BATI = 셀레스테·흰·셀레스테 국기 3단 글자(마지막 I가 모래시계, 유리 속 같은 3단이라 한 줄로 이어짐) — 아르헨티나
#   남색 테두리 = 글자·모래시계 밑에 깐 남색(바르사 색) — 셀레스테가 블라우에 묻히지 않게 떼어 줌(대비 3.4 → 7.1)
#   INVEST = 노랑(바르사 노랑 = 아르헨티나 태양 금색, 두 팀 공통)
#   탭 아이콘(16~48px) = 모래시계 하나, 유리는 셀레스테 한 색 + 남색 테두리, 경계는 모래시계 목
#   색은 바르셀로나(블라우·그라나·노랑·남색) + 아르헨티나(셀레스테·흰색) 6가지만
#   INVEST 글자는 Noto Sans KR(SIL OFL)을 윤곽선으로 바꿔 넣음 → 글꼴 없는 기기에서도 똑같이 보임
#   글자 로고 = 한 줄(사이드바·로그인, 남색 화면용 + 밝은 화면용) · 두 줄(블로그·채널) → brand/
# 실행: python tools/brand_logo.py [출력 폴더 — 없으면 저장소]   (Windows · NotoSansKR-VF.ttf · 크롬 · fontTools · Pillow)
# 아이콘을 바꿀 땐 파일 이름을 새로 짓고 sw.js VER를 올릴 것(설치된 앱이 새 아이콘을 받게).
import os, sys, subprocess, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_PATH = 'C:/Windows/Fonts/NotoSansKR-VF.ttf'
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
NAME = 'bati-d2'          # 파일 이름 앞부분(바꾸면 새 이름 → 캐시 우회)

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
def cap_height(wght, size):
    gs = _font.getGlyphSet(location={'wght': wght}); bp = BoundsPen(gs); gs[_cmap[ord('I')]].draw(bp)
    return bp.bounds[3] * size / _upm

# ── BATI (높이 100, 선 굵기 16, 둥근 끝) · B 0 · A 72 · T 124 · 모래시계 194 → 폭 246 ──
W = 246
K = 4.5                   # 남색 테두리 굵기(글자 바깥으로)
LB = ['M9 9V91M9 9H30A19 19 0 0 1 30 47H9M9 47H33A22 22 0 0 1 33 91H9',   # B
      'M80 91L104 9L128 91M90 64H118',                                     # A
      'M132 9H180M156 9V91']                                               # T
BAND = (33.67, 66.33)     # 국기 3단의 흰 칸 — 글자(1~99)와 유리가 같은 높이
def flag_grad(gid):
    a, b = (BAND[0] - 1) / 98, (BAND[1] - 1) / 98
    return (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="99">'
            f'<stop offset="0" stop-color="{CELESTE}"/><stop offset="{a:.4f}" stop-color="{CELESTE}"/>'
            f'<stop offset="{a:.4f}" stop-color="{WHITE}"/><stop offset="{b:.4f}" stop-color="{WHITE}"/>'
            f'<stop offset="{b:.4f}" stop-color="{CELESTE}"/><stop offset="1" stop-color="{CELESTE}"/></linearGradient>')
def glass_d(x=194):
    return (f'M{x+11} 12C{x+11} 36 {x+23} 42 {x+23} 50C{x+23} 58 {x+11} 64 {x+11} 88'
            f'H{x+41}C{x+41} 64 {x+29} 58 {x+29} 50C{x+29} 42 {x+41} 36 {x+41} 12Z')
def plates(x, c, sw=16): return f'<path stroke="{c}" stroke-width="{sw}" d="M{x+8} 9H{x+44}M{x+8} 91H{x+44}"/>'
def keyline_hg(x=194, k=K):
    return (f'<path fill="{NAVY}" stroke="{NAVY}" stroke-width="{2*k}" d="{glass_d(x)}"/>' + plates(x, NAVY, 16 + 2 * k))
def hourglass(cid, x=194, flag=True):
    g = glass_d(x)
    if flag:   # 유리 속 국기 3단(글자와 같은 높이)
        body = (f'<clipPath id="{cid}"><path d="{g}"/></clipPath><g clip-path="url(#{cid})" stroke="none">'
                f'<rect x="{x}" y="0" width="52" height="100" fill="{CELESTE}"/>'
                f'<rect x="{x}" y="{BAND[0]}" width="52" height="{BAND[1] - BAND[0]:.2f}" fill="{WHITE}"/></g>')
    else:
        body = f'<path fill="{CELESTE}" stroke="none" d="{g}"/>'
    return body + plates(x, WHITE)
def grp(s): return f'<g fill="none" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">{s}</g>'
def bati(p):
    """국기 3단 BATI + 남색 테두리. p = id 앞부분(한 SVG 안에서 겹치지 않게)"""
    key = ''.join(f'<path stroke="{NAVY}" stroke-width="{16 + 2*K}" d="{d}"/>' for d in LB) + keyline_hg()
    let = ''.join(f'<path stroke="url(#{p}f)" d="{d}"/>' for d in LB)
    return f'<defs>{flag_grad(p + "f")}</defs>' + grp(key + let + hourglass(p + 'c'))
BOX_X = (1 - K, W + K)    # 남색 테두리까지 포함한 가로 범위

GAP = 34                  # BATI 아래 끝(99) ↔ INVEST 윗선 — 경계선이 지나갈 자리
INV_SIZE, INV_W = 50, 800
STACK_H = 100 + GAP + cap_height(INV_W, INV_SIZE)       # INVEST 밑줄(기준선)
SPLIT_Y = (99 + K + 100 + GAP) / 2                      # 경계선 가운데 = 테두리 아래 끝과 INVEST 윗선의 한가운데
TILT = 3                  # 경계선 기울기: 왼쪽 +3 · 오른쪽 −3(폭 100 기준)
def stacked_body(p, inv=GOLD):
    d, _ = text_path('INVEST', INV_W, INV_SIZE, W / 2, STACK_H, track=0.28, anchor='middle')
    return bati(p) + f'<path fill="{inv}" d="{d}"/>'

# ── 앱 아이콘 ──
def placed(s, cy=50):
    """글자 묶음을 (50, cy)에 s배로 놓을 때 → (transform, 경계선 높이)"""
    x0, x1 = BOX_X; y0, y1 = 1 - K, STACK_H
    tx, ty = 50 - (x0 + x1) / 2 * s, cy - (y0 + y1) / 2 * s
    return f'translate({tx:.2f} {ty:.2f}) scale({s})', ty + SPLIT_Y * s
def tile_bg(rx, split):
    """위 블라우 · 아래 그라나, 경계는 split 높이에서 오른쪽으로 살짝 오름"""
    return (f'<defs><clipPath id="tile"><rect width="100" height="100" rx="{rx}"/></clipPath></defs>'
            f'<g clip-path="url(#tile)"><rect width="100" height="100" fill="{BLAU}"/>'
            f'<path d="M0 {split + TILT:.2f}L100 {split - TILT:.2f}V100H0Z" fill="{GRANA}"/></g>')
def icon_svg(rounded=True, s=.31, title=True):
    """rounded: 모서리 둥근 타일 / False: 꽉 찬 정사각형(아이폰·안드로이드 — 기기가 모양을 자름)
       s: 글자 크기(.31 보통 · .27 안드로이드·원형 프로필 — 지름 80% 원 안에 들어감). 경계선은 s마다 글자 사이로 다시 맞춤"""
    head = ('<title>BatiInvest</title><desc>위 블라우·아래 그라나 바탕 위 국기 3단 BATI(마지막 I가 모래시계) INVEST</desc>' if title else '')
    tf, split = placed(s)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">{head}{tile_bg(22 if rounded else 0, split)}'
            f'<g transform="{tf}">{stacked_body("g")}</g></svg>')
FAV_K = 6                 # 탭 아이콘은 테두리를 조금 굵게(16px에서도 보이게)
def favicon_svg(title=True):
    """탭 아이콘 — 모래시계 하나(유리 셀레스테 한 색 + 남색 테두리), 경계는 모래시계 목"""
    head = '<title>BatiInvest</title>' if title else ''
    s = .62; tx, ty = 50 - 26 * s, 50 - 50 * s
    body = grp(keyline_hg(0, FAV_K) + hourglass('c', 0, flag=False))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img">{head}{tile_bg(22, 50)}'
            f'<g transform="translate({tx:.2f} {ty:.2f}) scale({s})">{body}</g></svg>')

# ── 글자 로고 ──
def wordmark_inline(dark=True):
    """BATI INVEST 한 줄 — 사이드바·로그인. dark = 남색 화면 위(노란 INVEST), light = 밝은 화면 위(블라우 INVEST) — 국기 글자·남색 테두리는 같음"""
    inv = GOLD if dark else BLAU
    d, w = text_path('INVEST', 700, 50, W + K + 30, 91, track=0.3)
    x0, x1 = BOX_X[0], W + K + 30 + w
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {1 - K} {x1 - x0:.1f} {98 + 2*K}" role="img"><title>BATI INVEST</title>'
            f'{bati("g")}<path fill="{inv}" d="{d}"/></svg>')
def wordmark_stacked(dark=True):
    """BATI / INVEST 두 줄 — 블로그·채널 등 바깥용"""
    inv = GOLD if dark else BLAU
    x0, x1 = BOX_X
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0 - 4} {1 - K - 4} {x1 - x0 + 8} {STACK_H - 1 + K + 8:.1f}" role="img"><title>BATI INVEST</title>'
            f'{stacked_body("g", inv)}</svg>')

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
