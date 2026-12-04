"""Adversarial tests for the sheet-music guard (R12): parity with TypeScript, and properties.

Parity: tests/fixtures/staves-cases.json is read by this file and by tests/core/staves-parity.test.ts.
A case with `pending` would be an open bug (.kiro/specs/sheet-music-guard/bugfix.md) and must still fail here;
none are open now.
"""

import io
import json
import sys
from pathlib import Path

import pytest
from hypothesis import given, settings, strategies as st

sys.path.insert(0, str(Path(__file__).parent))
from pages import find_staves, staves_in_png  # noqa: E402

FIXTURE = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "staves-cases.json"
CASES = json.loads(FIXTURE.read_text())["cases"]


def to_vector(c: dict) -> list[float]:
    d = [0.0] * c["length"]
    for y, n, f in c["runs"]:
        for t in range(n):
            if y + t < c["length"]:
                d[y + t] = max(d[y + t], f)
    return d


def test_fixture_is_well_formed():
    assert len(CASES) > 10 and len({c["name"] for c in CASES}) == len(CASES)
    for c in CASES:
        for y, n, f in c["runs"]:
            assert 0 <= y and y + n <= c["length"] and 0 <= f <= 1


@pytest.mark.parametrize(
    "case",
    [pytest.param(c, marks=pytest.mark.xfail(strict=True, reason=c["pending"])) if c.get("pending") else c for c in CASES],
    ids=[c["name"] for c in CASES],
)
def test_parity_case(case):
    assert find_staves(to_vector(case), case["dpi"]) == case["expected"]


# ---------------------------------------------------------------------------------------------------------------
# Generators. What real printed music looks like, as row darkness (fraction of the page width that is dark per row):
#  - a staff is five thin lines (1-4 px at 300 dpi) evenly spaced 15-26 px apart (1.3-2.2 mm), as wide as the system,
#    so 0.6-0.95 of the page width. Grand staff: a second staff 3+ spaces below. Systems are 7+ spaces apart.
#  - between and around the lines: noteheads and stems add 0-0.3 in each row.
#  - ledger lines are short (two note widths): 1-2 rows at 0.03-0.15, at line positions above or below the staff.
#  - beams are 0.35-0.5 space thick and as dark as the part of the bar they span: at most 0.6 of the staff lines.
# ---------------------------------------------------------------------------------------------------------------


def _paint(d, y, n, f):
    for t in range(n):
        if 0 <= y + t < len(d):
            d[y + t] = max(d[y + t], f)


@st.composite
def music_page(draw, with_beams=True):
    dpi = draw(st.sampled_from([150, 300]))
    scale = dpi / 300
    k = draw(st.integers(1, 4))
    s = draw(st.integers(round(15 * scale), round(26 * scale)))
    thick = draw(st.integers(1, 4 if dpi == 300 else 2))
    cover = draw(st.floats(0.6, 0.95))
    gap = draw(st.integers(7 * s, 12 * s))
    d = [0.0] * (60 + k * (4 * s + gap) + 6 * s)
    for n in range(k):
        top = 3 * s + n * (4 * s + gap)
        for i in range(30 + 4 * s):  # noteheads and stems
            _paint(d, top - s + i, 1, draw(st.floats(0, 0.3)))
        if with_beams and draw(st.booleans()):
            bt = max(2, round(draw(st.floats(0.35, 0.5)) * s))
            by = top + draw(st.integers(-3 * s, 7 * s))
            _paint(d, by, bt, draw(st.floats(0.4, 0.6)) * cover)
    for n in range(k):
        top = 3 * s + n * (4 * s + gap)
        for i in range(5):
            _paint(d, top + i * s, thick, cover - draw(st.floats(0, 0.05)))
        for m in range(draw(st.integers(0, 3))):  # ledger lines
            _paint(d, top + (5 + m) * s, 1, draw(st.floats(0.03, 0.15)))
            _paint(d, top - (1 + m) * s, 1, draw(st.floats(0.03, 0.15)))
    return d, k, dpi


@settings(max_examples=300, derandomize=True, deadline=None)
@given(music_page(with_beams=False))
def test_property_real_music_without_beams_is_never_refused(case):
    # Property: k printed staves with notes and ledger lines are counted as exactly k (no false refusal).
    d, k, dpi = case
    assert find_staves(d, dpi) == k


@settings(max_examples=300, derandomize=True, deadline=None)
@given(music_page(with_beams=True))
def test_property_real_music_with_beams_is_never_refused(case):
    # Property: same as above with one beam per staff, up to 0.6 as dark as the lines, anywhere from 3 spaces above
    # to 3 spaces below the staff. A beam hanging from a line merges with it into a run thicker than 6 px.
    d, k, dpi = case
    assert find_staves(d, dpi) == k


@settings(max_examples=200, derandomize=True, deadline=None)
@given(st.floats(0.34, 0.95), st.integers(15, 26), st.integers(1, 3), st.integers(0, 4), st.integers(0, 2**31))
def test_property_a_short_last_system_is_not_refused(cover, s, thick, notes, seed):
    # Property: the last system of a piece may be 1-2 bars: its lines cover 0.34-0.95 (a third of the page is the narrowest accepted) of the page width, with a few
    # notes (each at most 0.4 of the line darkness) between them. It is still one staff.
    import random

    rnd = random.Random(seed)
    d = [0.0] * (60 + 6 * s)
    for _ in range(notes):
        _paint(d, 30 + rnd.randrange(4 * s), rnd.randint(2, s), rnd.uniform(0, 0.4) * cover)
    for i in range(5):
        _paint(d, 30 + i * s, thick, cover)
    assert find_staves(d) == 1


# --- non-music ---

@settings(max_examples=300, derandomize=True, deadline=None)
@given(st.integers(6, 40), st.integers(14, 45), st.integers(1, 3), st.floats(0.5, 0.95), st.lists(st.floats(0, 0.3), min_size=8, max_size=200))
def test_property_ruled_paper_and_tables_are_not_music(n, space, thick, dark, cells):
    # Property: six or more equal rules (ruled paper, a table with 5+ rows) never count, even with text between them.
    d = [0.0] * (80 + n * space)
    for i in range(len(d)):
        d[i] = cells[i % len(cells)]
    for i in range(n):
        _paint(d, 40 + i * space, thick, dark)
    assert find_staves(d) == 0


@settings(max_examples=300, derandomize=True, deadline=None)
@given(st.integers(1, 60), st.integers(10, 30), st.floats(0.4, 0.6), st.one_of(st.just(0), st.integers(8, 40)), st.booleans(), st.booleans())
def test_property_dense_text_pages_are_not_music(lines, half_pitch, peak, heading, header_rule, footer_rule):
    # Property: justified small print has an x-height stroke and a baseline stroke per line (2-3 px, up to 0.6 of the
    # width), so its runs come in pairs. Plus a bold heading (a block at least 8 px tall; a thinner one would be a
    # rule) and header/footer rules. Never a staff.
    d = [0.0] * (200 + lines * 2 * half_pitch + heading)
    _paint(d, 20, heading, 0.5)
    for k in range(lines):
        base = 40 + heading + k * 2 * half_pitch
        _paint(d, base, 3, peak)
        _paint(d, base + half_pitch, 3, peak)
    if header_rule:
        _paint(d, 5, 2, 0.9)
    if footer_rule:
        _paint(d, len(d) - 5, 2, 0.9)
    assert find_staves(d) == 0


@settings(max_examples=300, derandomize=True, deadline=None)
@given(st.lists(st.floats(-0.15, 0.15), min_size=100, max_size=3000), st.floats(0, 1))
def test_property_photos_are_not_music(steps, start):
    # Property: a photo's row darkness is a smooth random walk in [0, 1] (no ruler-straight evenly spaced lines).
    d, v = [], start
    for x in steps:
        v = min(1.0, max(0.0, v + x))
        d.append(v)
    assert find_staves(d) == 0


@settings(max_examples=100, derandomize=True, deadline=None)
@given(st.integers(0, 6), st.integers(0, 6), st.integers(100, 3000))
def test_property_blank_page_with_scanner_shadow_is_not_music(top, bottom, h):
    # Property: a blank scan with dark edge rows (scanner shadow, at most 6 rows each) has no staff.
    d = [0.0] * h
    _paint(d, 0, top, 1.0)
    _paint(d, h - bottom, bottom, 1.0)
    assert find_staves(d) == 0


# --- skewed scans, through the image path (staves_in_png) ---

def _png_of_staves(k, s, thick, angle_deg, w=1240, notes=0, seed=0):
    import math
    import random

    import numpy as np
    from PIL import Image

    rnd = random.Random(seed)
    slope = math.tan(math.radians(angle_deg))
    gap = 8 * s
    h = int(60 + k * (4 * s + gap) + abs(slope) * w + 6 * s)
    img = np.full((h, w), 255, dtype=np.uint8)
    xs = np.arange(int(0.06 * w), int(0.94 * w))
    for n in range(k):
        top = 3 * s + n * (4 * s + gap) + (int(-slope * w) if slope < 0 else 0)
        for i in range(5):
            for t in range(thick):
                img[np.clip(top + i * s + t + np.round(xs * slope).astype(int), 0, h - 1), xs] = 0
        for _ in range(notes):  # noteheads (s wide, 0.8 s tall) and stems
            x = rnd.randrange(xs[0], xs[-1] - s)
            y = top + rnd.randrange(4 * s) + int(x * slope)
            img[max(0, y) : y + int(0.8 * s), x : x + s] = 0
            img[max(0, y - 3 * s) : y, x + s - 1 : x + s] = 0
    buf = io.BytesIO()
    Image.fromarray(img).save(buf, "PNG")
    return buf.getvalue()


def test_image_path_straight_staff_is_counted():
    # sanity for the image helper: an unskewed staff at 150 dpi (1240 px wide) is one staff
    assert staves_in_png(_png_of_staves(1, 10, 1, 0.0)) == 1
    assert staves_in_png(_png_of_staves(2, 10, 1, 0.0, notes=12)) == 2


@settings(max_examples=60, derandomize=True, deadline=None)
@given(st.integers(1, 3), st.integers(8, 13), st.integers(1, 2), st.floats(0.1, 0.5), st.sampled_from([1, -1]), st.integers(0, 14), st.integers(0, 99))
def test_property_a_lightly_skewed_scan_is_not_refused(k, s, thick, angle, sign, notes, seed):
    # Property: a flatbed scan rotated by 0.1-0.5 degrees (either way) still shows k staves. At 1240 px wide that is
    # a 2-11 px drop across the page, which spreads each 1-2 px line over several rows.
    assert staves_in_png(_png_of_staves(k, s, thick, sign * angle, notes=notes, seed=seed)) == k


# --- non-music through the image path (the deskew search must not turn noise into staves) ---

def _png(img):
    import io as _io

    from PIL import Image

    buf = _io.BytesIO()
    Image.fromarray(img).save(buf, "PNG")
    return buf.getvalue()


@settings(max_examples=40, derandomize=True, deadline=None)
@given(st.integers(6, 30), st.integers(14, 30), st.floats(-0.8, 0.8), st.integers(0, 99))
def test_property_skewed_ruled_paper_is_not_music(n, space, angle, seed):
    # Property: ruled paper (6+ equal rules, any scan tilt up to 0.8 degrees) is not music; levelling must not hide a rule.
    import math

    import numpy as np

    w, h = 1240, 100 + n * space + 40
    img = np.full((h, w), 255, np.uint8)
    xs = np.arange(60, w - 60)
    for i in range(n):
        img[np.clip(50 + i * space + np.round(xs * math.tan(math.radians(angle))).astype(int), 0, h - 1), xs] = 0
    assert staves_in_png(_png(img)) == 0


@settings(max_examples=30, derandomize=True, deadline=None)
@given(st.integers(0, 2**31), st.floats(0.05, 0.6))
def test_property_photo_noise_is_not_music(seed, density):
    # Property: random grey-level noise (a photo's texture) at any darkness has no staff after levelling.
    import numpy as np

    rng = np.random.default_rng(seed)
    img = (rng.random((900, 1240)) > density).astype(np.uint8) * 255
    assert staves_in_png(_png(img)) == 0
