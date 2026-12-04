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
