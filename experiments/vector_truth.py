"""Ground truth for a vector-engraved piano score: read every notehead's letter and octave straight from the PDF.

Works on PDFs engraved with the Opus music font (like the Mulan arrangement used in docs/omr-comparison.md): noteheads are
glyphs, staff lines are drawn lines, so a notehead's pitch is its height above the staff's bottom line. Accidentals are
ignored (letter + octave only), which tests the main OMR risks: wrong notes, wrong octaves, missed or invented notes.

    python -I experiments/vector_truth.py score.pdf PAGE reading1.xml [reading2.xml ...]    (PAGE counts from 1)
"""
import collections
import re
import sys

import pymupdf

LETTERS = "CDEFGAB"
NOTEHEADS = {"œ", "˙", "w", "ª"}  # Opus: filled head, half head, whole head


def diatonic(pos_from_bottom: int, bottom_index: int) -> str:
    i = bottom_index + pos_from_bottom
    return f"{LETTERS[i % 7]}{i // 7}"


def truth(pdf: str, page: int) -> collections.Counter:
    p = pymupdf.open(pdf)[page - 1]
    ys = sorted({round(it[1].y, 2) for x in p.get_drawings() for it in x["items"]
                 if it[0] == "l" and abs(it[1].y - it[2].y) < 0.05 and abs(it[1].x - it[2].x) > 150})
    staves = [ys[i:i + 5] for i in range(0, len(ys) - 4, 5)]
    glyphs = [(ch["c"], ch["origin"][0], ch["origin"][1]) for b in p.get_text("rawdict")["blocks"] for l in b.get("lines", [])
              for s in l["spans"] if "Opus" in s["font"] for ch in s["chars"]]
    out: collections.Counter = collections.Counter()
    for st in staves:
        top, bot = st[0], st[-1]
        gap = (bot - top) / 4
        clefs = [(c, x, y) for c, x, y in glyphs if c in "&?" and top - 2 * gap < y < bot + 2 * gap and x < 90]
        treble = not clefs or min(clefs, key=lambda g: g[1])[0] == "&"
        bottom_index = (4 + 7 * 4) if treble else (2 + 7 * 2)  # E4 (index 4 in C D E F G A B, octave 4) or G2
        for c, x, y in glyphs:
            if c in NOTEHEADS and top - 6 * gap < y < bot + 6 * gap and abs(y - (top + bot) / 2) < 5 * gap:
                out[diatonic(round((bot - y) / (gap / 2)), bottom_index)] += 1
    return out


def reading(xml: str) -> collections.Counter:
    out: collections.Counter = collections.Counter()
    for n in re.findall(r"<note[ >].*?</note>", xml, re.S):
        m = re.search(r"<pitch>(.*?)</pitch>", n, re.S)
        if m and "<rest" not in n:
            s, o = re.search(r"<step>(\w)</step>", m[1]), re.search(r"<octave>(\d)</octave>", m[1])
            if s and o:
                out[f"{s[1]}{o[1]}"] += 1
    return out


if __name__ == "__main__":
    t = truth(sys.argv[1], int(sys.argv[2]))
    print(f"truth: {sum(t.values())} noteheads on the page")
    for f in sys.argv[3:]:
        r = reading(open(f).read())
        ok = sum((t & r).values())
        print(f"{f.split('/')[-1]}: {sum(r.values())} notes; right {ok} ({100 * ok // sum(t.values())}% of truth); "
              f"wrong or invented {sum(r.values()) - ok}; missed {sum(t.values()) - ok}")
