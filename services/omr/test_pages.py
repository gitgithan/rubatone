import sys
from pathlib import Path

import fitz
import pytest

sys.path.insert(0, str(Path(__file__).parent))
from pages import render_pages, validate_upload  # noqa: E402


def make_pdf(n: int) -> bytes:
    doc = fitz.open()
    for i in range(n):
        doc.new_page().insert_text((72, 72), f"page {i}")
    return doc.tobytes()


def test_one_page_renders_png():
    out = render_pages(make_pdf(1), dpi=50)
    assert len(out) == 1 and out[0].startswith(b"\x89PNG")


def test_nine_pages_rejected():
    with pytest.raises(ValueError, match="9 pages"):
        render_pages(make_pdf(9), dpi=50)


def test_eight_pages_ok():
    assert len(render_pages(make_pdf(8), dpi=30)) == 8


def test_garbage_rejected():
    with pytest.raises(ValueError, match="not a PDF"):
        render_pages(b"hello")
    with pytest.raises(ValueError):
        validate_upload(b"hello")


def test_truncated_pdf_rejected():
    with pytest.raises(ValueError):
        render_pages(b"%PDF-1.4 garbage")


def test_encrypted_rejected():
    doc = fitz.open()
    doc.new_page()
    data = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="x", owner_pw="y")
    with pytest.raises(ValueError, match="encrypted"):
        render_pages(data, dpi=30)


def test_size_limit():
    with pytest.raises(ValueError, match="limit"):
        validate_upload(b"%PDF-" + b"0" * 100, max_bytes=50)
    validate_upload(make_pdf(1))


# Property: arbitrary bytes never crash the validators; they only raise UploadError (with a known code).
from hypothesis import given, settings, strategies as st  # noqa: E402

from pages import UPLOAD_ERRORS, UploadError, page_dpi  # noqa: E402


@settings(max_examples=200, derandomize=True)
@given(st.binary(max_size=2000))
def test_arbitrary_bytes_only_raise_upload_errors(data):
    for fn in (validate_upload, lambda d: render_pages(d, dpi=30)):
        try:
            fn(data)
        except UploadError as e:
            assert isinstance(e, UPLOAD_ERRORS)


@settings(max_examples=200, derandomize=True)
@given(st.floats(1, 20000), st.floats(1, 20000))
def test_page_dpi_keeps_pixels_under_cap_or_rejects(w, h):
    # Property: the chosen dpi never renders more than MAX_PIXELS, and never exceeds the requested dpi.
    from pages import MAX_PIXELS, PageTooLarge

    try:
        d = page_dpi(w, h, 300)
    except PageTooLarge:
        return
    assert d <= 300 and (w / 72 * d) * (h / 72 * d) <= MAX_PIXELS * 1.001


def test_encrypted_has_its_own_code():
    import fitz

    doc = fitz.open()
    doc.new_page()
    with pytest.raises(UploadError) as e:
        render_pages(doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="x", owner_pw="y"), dpi=30)
    assert e.value.code == "ENCRYPTED_PDF"


# --- selected line images (R12) ---
import struct  # noqa: E402
import zlib  # noqa: E402

from hypothesis import given, settings, strategies as st  # noqa: E402

from pages import (  # noqa: E402
    MAX_IMAGES, MIN_IMAGE_HEIGHT, MIN_IMAGE_WIDTH, ImageTooSmall, NotPng, TooManyImages, png_size, validate_images,
)


def png(w: int, h: int) -> bytes:
    """A minimal valid PNG header with the given size (the body is not decoded by validation)."""
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + ihdr + struct.pack(">I", zlib.crc32(b"IHDR" + ihdr))


@settings(max_examples=300, derandomize=True)
@given(st.binary(max_size=64))
def test_property_non_png_bytes_are_never_accepted(data):
    # Property: anything without the PNG signature and IHDR chunk is rejected as NOT_PNG.
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return
    with pytest.raises(NotPng):
        validate_images([png(1000, 400), data])


@settings(max_examples=200, derandomize=True)
@given(st.integers(1, 4000), st.integers(1, 4000))
def test_property_size_read_back_and_small_crops_rejected(w, h):
    # Property: the header size reads back exactly; a crop shorter than one staff or narrower than a line is rejected.
    assert png_size(png(w, h)) == (w, h)
    if h < MIN_IMAGE_HEIGHT or w < MIN_IMAGE_WIDTH:
        with pytest.raises(ImageTooSmall):
            validate_images([png(w, h)])
    else:
        validate_images([png(w, h)])


def test_image_count_is_capped():
    validate_images([png(1000, 400)] * MAX_IMAGES)
    with pytest.raises(TooManyImages):
        validate_images([png(1000, 400)] * (MAX_IMAGES + 1))


def test_no_images_is_rejected():
    with pytest.raises(NotPng):
        validate_images([])


# --- sheet music guard (mirrors tests/core/staves.test.ts) ---
from pages import find_staves  # noqa: E402


def _page(height, lines, noise=()):
    d = list(noise)[:height] + [0.0] * max(0, height - len(noise))
    for y, thick, frac in lines:
        for t in range(thick):
            if y + t < height:
                d[y + t] = frac
    return d


@settings(max_examples=150, derandomize=True)
@given(st.integers(1, 5), st.integers(14, 30), st.integers(1, 3), st.lists(st.floats(0, 0.3), max_size=300))
def test_property_staves_counted_exactly(k, space, thick, noise):
    lines = [(100 + s * space * 9 + l * space, thick, 0.75) for s in range(k) for l in range(5)]
    assert find_staves(_page(2400, lines, noise)) == k


@settings(max_examples=80, derandomize=True)
@given(st.integers(12, 40), st.integers(14, 30))
def test_property_lined_paper_is_not_music(n, space):
    lines = [(50 + i * space, 2, 0.9) for i in range(n)]
    assert find_staves(_page(100 + n * space, lines)) == 0


@settings(max_examples=150, derandomize=True)
@given(st.lists(st.floats(0, 0.39), min_size=50, max_size=600))
def test_property_text_has_no_staves(rows):
    assert find_staves(rows) == 0


from pages import NotSheetMusic, keep_readings  # noqa: E402

xml_strategy = st.one_of(st.just(""), st.just("<score-partwise/>"), st.just("<score-partwise><note/></score-partwise>"))


@settings(max_examples=200, derandomize=True)
@given(st.lists(xml_strategy, min_size=1, max_size=12), st.booleans())
def test_property_keep_readings(xmls, selections):
    music = ["<note" in x for x in xmls]
    if selections and not all(music) or not selections and not any(music):
        with pytest.raises(NotSheetMusic):
            keep_readings(xmls, selections)
        return
    out = keep_readings(xmls, selections)
    assert all("<note" in x for x in out)
    assert len(out) == (len(xmls) if selections else sum(music))


# --- choosing between engines ---
from pages import choose_reading, reading_quality  # noqa: E402


def _xml(bars: list[list[int]], divisions: int = 1, beats: int = 4) -> str:
    """One part; each bar is a list of note durations (in divisions) in one voice."""
    ms = []
    for i, durs in enumerate(bars):
        attrs = f"<attributes><divisions>{divisions}</divisions><time><beats>{beats}</beats><beat-type>4</beat-type></time></attributes>" if i == 0 else ""
        ns = "".join(f"<note><pitch><step>C</step><octave>4</octave></pitch><duration>{d}</duration><voice>1</voice></note>" for d in durs)
        ms.append(f'<measure number="{i + 1}">{attrs}{ns}</measure>')
    return f"<score-partwise><part id='P1'>{''.join(ms)}</part></score-partwise>"


@settings(max_examples=150, derandomize=True)
@given(st.lists(st.lists(st.integers(1, 4), min_size=1, max_size=6), min_size=1, max_size=8))
def test_property_quality_counts_bars_that_do_not_add_up(bars):
    b, bad, notes = reading_quality(_xml(bars))
    assert b == len(bars)
    assert bad == sum(1 for x in bars if sum(x) != 4)  # one voice per staff here, so it must fill the bar
    assert notes == sum(len(x) for x in bars)


@settings(max_examples=150, derandomize=True)
@given(st.lists(st.lists(st.integers(1, 4), min_size=1, max_size=6), min_size=1, max_size=8), st.integers(0, 7))
def test_property_choose_prefers_the_reading_with_fewer_bad_bars(bars, k):
    good = _xml([[4] for _ in bars])
    worse = list(bars)
    worse[k % len(worse)] = [1, 1, 1, 1, 1]  # one overfull bar
    assert choose_reading([_xml(worse), good]) == good
    assert choose_reading([good, _xml(worse)]) == good


def test_choose_never_picks_an_empty_reading():
    good = _xml([[1, 1, 1, 1]])
    assert choose_reading(["", good]) == good
    assert choose_reading(["<not xml", good]) == good
    assert choose_reading(["", ""]) == ""


def test_quality_on_real_readings():
    import pathlib
    f = pathlib.Path(__file__).parents[2] / "tests/fixtures/moonlight-line1-homr.musicxml"
    bars, bad, notes = reading_quality(f.read_text())
    assert bars >= 1 and notes > 0 and 0 <= bad <= bars


def test_a_short_second_voice_is_valid():
    note = lambda d, v: f"<note><pitch><step>C</step><octave>4</octave></pitch><duration>{d}</duration><voice>{v}</voice></note>"
    bar = f"<measure number='1'><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>{note(4, 1)}<backup><duration>4</duration></backup>{note(1, 2)}</measure>"
    assert reading_quality(f"<score-partwise><part id='P1'>{bar}</part></score-partwise>") == (1, 0, 2)
