"""Pure PDF helpers for the OMR service. No Modal import, no network."""

from __future__ import annotations

MAX_BYTES = 15_000_000
MAX_PAGES = 8
MAX_PIXELS = 40_000_000  # per rendered page; protects the render container's memory
MIN_DPI = 100            # below this homr cannot read the staff lines


class UploadError(ValueError):
    """A rejected upload. `code` is a stable error code from the service contract."""

    code = "NOT_PDF"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotPdf(UploadError):
    code = "NOT_PDF"


class TooLarge(UploadError):
    code = "TOO_LARGE"


class TooManyPages(UploadError):
    code = "TOO_MANY_PAGES"


class EncryptedPdf(UploadError):
    code = "ENCRYPTED_PDF"


class PageTooLarge(UploadError):
    code = "PAGE_TOO_LARGE"


UPLOAD_ERRORS = (NotPdf, TooLarge, TooManyPages, EncryptedPdf, PageTooLarge)


def validate_upload(data: bytes, max_bytes: int = MAX_BYTES) -> None:
    """Raise TooLarge or NotPdf if data is too large or not a PDF."""
    if len(data) > max_bytes:
        raise TooLarge(f"File is {len(data)} bytes; the limit is {max_bytes}.")
    if not data.startswith(b"%PDF-"):
        raise NotPdf("File is not a PDF (missing %PDF- header).")


def page_dpi(width_pt: float, height_pt: float, dpi: int = 300, max_pixels: int = MAX_PIXELS) -> int:
    """Highest dpi <= `dpi` that keeps the page under max_pixels. Raises PageTooLarge below MIN_DPI."""
    if width_pt <= 0 or height_pt <= 0:
        raise NotPdf("PDF page has no size.")
    area_in2 = (width_pt / 72) * (height_pt / 72)
    fit = int((max_pixels / area_in2) ** 0.5)
    if fit >= dpi:
        return dpi  # the requested dpi fits; MIN_DPI only guards pages we had to shrink
    out = fit
    if out < MIN_DPI:
        raise PageTooLarge(f"A page is {width_pt / 72:.0f} x {height_pt / 72:.0f} inches; too large to read.")
    return out


def render_pages(pdf: bytes, dpi: int = 300, max_pages: int = MAX_PAGES) -> list[bytes]:
    """Render each page of a PDF to PNG bytes. Raises only UploadError subclasses for bad input."""
    import fitz  # pymupdf

    if not pdf.startswith(b"%PDF-"):
        raise NotPdf("Input is not a PDF.")
    try:
        doc = fitz.open(stream=pdf, filetype="pdf")
    except Exception as e:
        raise NotPdf("Could not open the PDF.") from e
    with doc:
        if doc.needs_pass or doc.is_encrypted:
            raise EncryptedPdf("PDF is encrypted; remove the password and retry.")
        if doc.page_count == 0:
            raise NotPdf("PDF has no pages.")
        if doc.page_count > max_pages:
            raise TooManyPages(f"PDF has {doc.page_count} pages; the limit is {max_pages}.")
        out = []
        for page in doc:
            d = page_dpi(page.rect.width, page.rect.height, dpi)
            try:
                out.append(page.get_pixmap(dpi=d).tobytes("png"))
            except Exception as e:
                raise NotPdf("A page of the PDF could not be drawn.") from e
        return out
