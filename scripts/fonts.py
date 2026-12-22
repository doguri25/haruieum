# 글꼴 파일 준비 (3.13.0). 글꼴을 더하거나 바꿀 때만 실행:  pip install fonttools brotli && python scripts/fonts.py
#
# @fontsource 의 한글 글꼴은 글자를 90여 조각으로 나눠 두는데, 조각마다 @font-face 가 생겨 모두 950개였음.
# 브라우저가 글자마다 이 목록을 훑느라 시작과 테마 바꾸기가 느렸음 → 한글이 다 든 '통짜' 파일 하나를 씀.
# 통짜에는 ※ ① ★ ℃ → 같은 기호가 없으므로, 조각에서 그런 글자만 모아 작은 보조 글꼴로 만듦 (src/fonts/sym-*.woff2).
# 보조 글꼴은 OFL 1.1 의 '수정본'이라 안쪽 이름을 'Haru Symbols …' 로 바꿔 둠.
import glob, io, os, re
from fontTools.merge import Merger, Options as MergeOptions
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = f"{ROOT}/node_modules/@fontsource", f"{ROOT}/src/fonts"
FONTS = [("jua", "Jua", 400), ("nanum-gothic", "Nanum Gothic", 400), ("nanum-gothic", "Nanum Gothic", 700), ("nanum-gothic", "Nanum Gothic", 800), ("nanum-myeongjo", "Nanum Myeongjo", 400),
         ("nanum-myeongjo", "Nanum Myeongjo", 700), ("poor-story", "Poor Story", 400), ("gamja-flower", "Gamja Flower", 400), ("do-hyeon", "Do Hyeon", 400), ("hahmlet", "Hahmlet", 700)]


def ranges(cps):
    out = []
    for c in sorted(cps):
        if out and c == out[-1][1] + 1: out[-1][1] = c
        else: out.append([c, c])
    return ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in out)


def main():
    os.makedirs(OUT, exist_ok=True)
    css = ["/* scripts/fonts.py 가 만든 파일 — 손으로 고치지 말 것. 한글 통짜 + 기호 보조 글꼴 (왜 이렇게 하는지는 그 파일에) */"]
    for slug, family, w in FONTS:
        files = f"{SRC}/{slug}/files"
        whole = f"{files}/{slug}-korean-{w}-normal.woff2"
        have, need, parts = set(TTFont(whole).getBestCmap()), set(), []
        for f in sorted(glob.glob(f"{files}/{slug}-*-{w}-normal.woff2")):
            if not re.search(rf"-(\d+|latin)-{w}-", f): continue
            font = TTFont(f)
            take = set(font.getBestCmap()) - have - need
            if not take: continue
            need |= take
            o = Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.drop_tables += ["GSUB", "GPOS", "GDEF", "DSIG", "vhea", "vmtx", "VORG", "BASE", "gasp"]
            s = Subsetter(o); s.populate(unicodes=take); s.subset(font)
            font.flavor = None
            buf = io.BytesIO(); font.save(buf); buf.seek(0); parts.append(buf)
        name = f"sym-{slug}-{w}"
        mo = MergeOptions(); mo.drop_tables = ["vhea", "vmtx"]
        sym = Merger(options=mo).merge(parts) if len(parts) > 1 else TTFont(parts[0])
        got = set(sym.getBestCmap())
        assert need <= got, f"{name}: 빠진 글자 {need - got}"
        for r in list(sym["name"].names):
            if r.nameID in (1, 3, 4, 6, 16): sym["name"].setName(f"Haru Symbols {slug} {w}" if r.nameID != 6 else f"HaruSymbols-{slug}-{w}", r.nameID, r.platformID, r.platEncID, r.langID)
        sym.flavor = "woff2"; sym.save(f"{OUT}/{name}.woff2")
        css.append(f'@font-face {{ font-family: "{family}"; font-weight: {w}; font-display: swap; src: url("@fontsource/{slug}/files/{slug}-korean-{w}-normal.woff2") format("woff2"); }}')
        css.append(f'@font-face {{ font-family: "{family}"; font-weight: {w}; font-display: swap; src: url("./fonts/{name}.woff2") format("woff2"); unicode-range: {ranges(need)}; }}')
        print(f"{name}: {len(need)}자, {os.path.getsize(f'{OUT}/{name}.woff2') // 1024}KB (조각 {len(parts)}개)")
    open(f"{ROOT}/src/fonts.css", "w", encoding="utf8").write("\n".join(css) + "\n")


main()
