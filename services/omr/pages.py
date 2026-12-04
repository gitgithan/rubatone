"""Pure PDF helpers for the OMR service. No Modal import, no network."""

from __future__ import annotations


def validate_upload(data: bytes, max_bytes: int = 15_000_000) -> None:
    """Raise ValueError if data is too large or not a PDF."""
    if len(data) > max_bytes:
        raise ValueError(f"File is {len(data)} bytes; the limit is {max_bytes}.")
    if not data.startswith(b"%PDF-"):
        raise ValueError("File is not a PDF (missing %PDF- header).")


def render_pages(pdf: bytes, dpi: int = 300, max_pages: int = 8) -> list[bytes]:
    """Render each page of a PDF to PNG bytes."""
    import fitz  # pymupdf

    if not pdf.startswith(b"%PDF-"):
        raise ValueError("Input is not a PDF.")
    try:
        doc = fitz.open(stream=pdf, filetype="pdf")
    except Exception as e:
        raise ValueError(f"Could not open PDF: {e}") from e
    with doc:
        if doc.needs_pass or doc.is_encrypted:
            raise ValueError("PDF is encrypted; remove the password and retry.")
        if doc.page_count == 0:
            raise ValueError("PDF has no pages.")
        if doc.page_count > max_pages:
            raise ValueError(f"PDF has {doc.page_count} pages; the limit is {max_pages}.")
        return [page.get_pixmap(dpi=dpi).tobytes("png") for page in doc]
