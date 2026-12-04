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
