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


class NotPng(UploadError):
    code = "NOT_PNG"


class TooManyImages(UploadError):
    code = "TOO_MANY_IMAGES"


class ImageTooSmall(UploadError):
    code = "IMAGE_TOO_SMALL"


UPLOAD_ERRORS = (NotPdf, TooLarge, TooManyPages, EncryptedPdf, PageTooLarge, NotPng, TooManyImages, ImageTooSmall)

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
MAX_IMAGES = 12          # selected lines per request; each is read in its own container
MIN_IMAGE_HEIGHT = 120   # px; one staff at 300 dpi is about 85 px, so less cannot hold a line of music
MIN_IMAGE_WIDTH = 300


def png_size(data: bytes) -> tuple[int, int]:
    """Width and height from a PNG header. Raises NotPng if the header is not a PNG."""
    if len(data) < 24 or not data.startswith(PNG_MAGIC) or data[12:16] != b"IHDR":
        raise NotPng("An image is not a PNG.")
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


def validate_images(images: list[bytes], max_bytes: int = MAX_BYTES, max_images: int = MAX_IMAGES,
                    max_pixels: int = MAX_PIXELS) -> None:
    """Check selected line images before any container starts. Raises an UploadError with a stable code."""
    if not images:
        raise NotPng("No images were sent.")
    if len(images) > max_images:
        raise TooManyImages(f"{len(images)} images; the limit is {max_images}.")
    if sum(len(i) for i in images) > max_bytes:
        raise TooLarge(f"The images are larger than {max_bytes // 1_000_000} MB in total.")
    for n, data in enumerate(images, 1):
        w, h = png_size(data)
        if w * h > max_pixels:
            raise PageTooLarge(f"Image {n} is {w}x{h} pixels; the limit is {max_pixels}.")
        if h < MIN_IMAGE_HEIGHT or w < MIN_IMAGE_WIDTH:
            raise ImageTooSmall(f"Image {n} is {w}x{h} pixels; select at least one whole line of music.")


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


# --- Is this printed sheet music? Mirrors src/core/staves (findStaves); keep the two in step. ---

class NotSheetMusic(UploadError):
    code = "NOT_SHEET_MUSIC"


SKEW_MAX, SKEW_STEP, SKEW_GAIN = 1.0, 0.05, 1.05  # degrees tried either side of level; a tilt must beat level by 5%


def row_darkness_deskewed(dark_mask) -> list[float]:
    """Dark fraction per row after levelling a lightly rotated scan (mirrors rowDarknessDeskewed in src/core/staves).

    `dark_mask` is a 2-D boolean array. A scan rotated by 0.1-0.5 degrees smears each staff line over several rows;
    try tilts up to 1 degree and keep the one with the sharpest row profile (sum of squares); level wins unless beaten by 5%.
    """
    import math

    import numpy as np

    h, w = dark_mask.shape
    ys, xs = np.nonzero(dark_mask)
    off = math.ceil(math.tan(math.radians(SKEW_MAX)) * w) + 1
    n = h + 2 * off

    def profile(slope: float):
        return np.bincount(np.floor(ys - xs * slope + 0.5).astype(np.int64) + off, minlength=n).astype(np.int64)

    best = profile(0.0)
    best_score = int((best.astype(np.float64) ** 2).sum()) * SKEW_GAIN
    for a in range(1, round(SKEW_MAX / SKEW_STEP) + 1):
        for sign in (1, -1):
            c = profile(sign * math.tan(math.radians(a * SKEW_STEP)))
            sc = float((c.astype(np.float64) ** 2).sum())
            if sc > best_score:
                best, best_score = c, sc
    return (best / w).tolist()


def find_staves(dark: list[float], dpi: int = 300, min_frac: float = 0.4) -> int:
    """Count five-line staves from the dark fraction of each pixel row (see src/core/staves)."""
    import math

    low = 0.8 * min_frac  # fainter lines count only as a whole faint staff (see below)
    max_thick = max(2, 6 * dpi / 300)
    cand: list[tuple[float, float]] = []  # (row, darkest value)
    y = 0
    while y < len(dark):
        if dark[y] < low:
            y += 1
            continue
        end = y
        while end + 1 < len(dark) and dark[end + 1] >= low:
            end += 1
        peak = max(dark[y : end + 1])
        if end - y + 1 <= max_thick:
            cand.append(((y + end) / 2, peak))
        else:
            # thick run: the line is its darkest rows if everything else in the run is clearly fainter (a beam); a black box has none
            core, ok, found, a = 0.8 * peak, True, [], y
            while a <= end:
                if dark[a] < core:
                    if dark[a] > 0.7 * peak:
                        ok = False
                    a += 1
                    continue
                b = a
                while b + 1 <= end and dark[b + 1] >= core:
                    b += 1
                if b - a + 1 <= max_thick:
                    found.append(((a + b) / 2, peak))
                else:
                    ok = False
                a = b + 1
            if ok:
                cand.extend(found)
        y = end + 1
    min_s, max_s = 8 * dpi / 300, 45 * dpi / 300
    # a much fainter mark between strong lines (a beam inside the staff) is not a line; one with a strong line on one side only still counts against a staff
    def between_strong(c: tuple[float, float]) -> bool:
        strong = [o[0] for o in cand if o[1] * 0.7 > c[1] and abs(o[0] - c[0]) <= 3 * max_s]
        return any(y < c[0] for y in strong) and any(y > c[0] for y in strong)

    kept = [c for c in cand if not between_strong(c)]
    lines = [c[0] for c in kept]
    strength = [c[1] for c in kept]
    staves, i = 0, 0
    while i + 4 < len(lines):
        g = [lines[i + k] - lines[i + k - 1] for k in range(1, 5)]
        sg = sorted(g)
        s = (sg[1] + sg[2]) / 2
        even = min_s <= s <= max_s and all(0.75 * s <= x <= 1.25 * s for x in g)
        weakest = min(strength[i : i + 5])  # a fainter neighbour (a beam, a ledger line) does not count against a staff
        apart_before = i == 0 or lines[i] - lines[i - 1] > 1.6 * s or strength[i - 1] < 0.8 * weakest
        apart_after = i + 5 >= len(lines) or lines[i + 5] - lines[i + 4] > 1.6 * s or strength[i + 5] < 0.8 * weakest
        faint_ok = True
        if weakest < min_frac:  # a faint staff (the short last system of a piece): equally dark lines, quiet between them
            hw = max_thick / 2 + 1
            faint_ok = max(strength[i : i + 5]) <= 1.15 * weakest
            for k in range(i, i + 4):
                if faint_ok and any(dark[y] > 0.6 * weakest for y in range(math.ceil(lines[k] + hw), math.floor(lines[k + 1] - hw) + 1)):
                    faint_ok = False
        if even and apart_before and apart_after and faint_ok:
            staves += 1
            i += 5
        else:
            i += 1
    return staves


def staves_in_png(png: bytes, dpi: int | None = None) -> int:
    """Staves in a PNG image (needs numpy and Pillow, present in the reader image).

    Pages and line crops are a full page wide, so without a dpi it is estimated from the width (A4 is 8.27 in).
    """
    import io

    import numpy as np
    from PIL import Image

    g = np.asarray(Image.open(io.BytesIO(png)).convert("L"), dtype=np.uint8)
    dpi = dpi or min(600, max(72, round(g.shape[1] / 8.27)))
    return find_staves(row_darkness_deskewed(g < 160), dpi)


def keep_readings(xmls: list[str], selections: bool) -> list[str]:
    """Decide what a reading returns. An empty string means the image had no staves (skipped before homr).

    Selected lines: every selection must be music, else NotSheetMusic names the first bad one.
    Whole PDF: pages without music (a title page, notes) are dropped; at least one page must be music.
    """
    music = ["<note" in x for x in xmls]
    if selections:
        bad = [i + 1 for i, ok in enumerate(music) if not ok]
        if bad:
            raise NotSheetMusic(f"Selection {bad[0]} does not look like printed sheet music: no five-line staff or notes were found. Select whole lines of music.")
        return xmls
    kept = [x for x, ok in zip(xmls, music) if ok]
    if not kept:
        raise NotSheetMusic("This PDF does not look like printed sheet music: no page has five-line staves with notes. Try a different file, or an example piece.")
    return kept


# --- Choosing between two readings of the same image (homr and Audiveris). ---

def reading_quality(xml: str) -> tuple[int, int, int]:
    """(bars, bars that do not add up, notes) of a MusicXML reading.

    A bar does not add up when any voice ends after the bar length (overfull: notes squeezed or lost), or when
    a staff with notes has no voice that reaches the end of the bar (underfull: notes missing). A second voice
    that ends early is valid MusicXML (its rests may be left out), so it does not count on its own.
    Unreadable XML scores as (0, 0, 0).
    """
    import xml.etree.ElementTree as ET

    if not xml or "<note" not in xml:
        return (0, 0, 0)
    try:
        root = ET.fromstring(xml.encode("utf-8") if isinstance(xml, str) else xml)
    except ET.ParseError:
        return (0, 0, 0)
    divisions, beats, beat_type = 1, 4, 4
    bars = bad = notes = 0
    for part in root.iter("part"):
        for m in part.iter("measure"):
            for a in m.iter("attributes"):
                d = a.findtext("divisions")
                if d and d.strip().isdigit() and int(d) > 0:
                    divisions = int(d)
                t = a.find("time")
                if t is not None and (t.findtext("beats") or "").strip().isdigit() and (t.findtext("beat-type") or "").strip().isdigit():
                    beats, beat_type = int(t.findtext("beats")), int(t.findtext("beat-type"))
            expected = beats * 4 * divisions / beat_type
            cursor, ends, last = 0.0, {}, 0.0
            for el in m:
                if el.tag == "note":
                    dur = float(el.findtext("duration") or 0)
                    if el.find("grace") is not None:
                        continue
                    notes += el.find("rest") is None
                    start = last if el.find("chord") is not None else cursor
                    if el.find("chord") is None:
                        last, cursor = cursor, cursor + dur
                    v = (el.findtext("staff") or "1") + "/" + (el.findtext("voice") or "1")
                    ends[v] = max(ends.get(v, 0.0), start + dur)
                elif el.tag == "backup":
                    cursor -= float(el.findtext("duration") or 0)
                elif el.tag == "forward":
                    cursor += float(el.findtext("duration") or 0)
            bars += 1
            staff_end: dict[str, float] = {}
            for v, e in ends.items():
                st_ = v.split("/")[0]
                staff_end[st_] = max(staff_end.get(st_, 0.0), e)
            if any(e > expected + 1e-6 for e in ends.values()) or any(e < expected - 1e-6 for e in staff_end.values()):
                bad += 1
    return (bars, bad, notes)


def choose_reading(readings: list[str]) -> str:
    """The best of several readings of one image: the most bars that add up, then the most notes.

    Empty readings (no staves, or the engine failed) lose to any reading with notes.
    """
    def key(x: str) -> tuple[int, int, int]:
        bars, bad, notes = reading_quality(x)
        return (1 if notes else 0, bars - bad - bad, notes)  # a bad bar costs more than a good bar gains

    return max(readings, key=key) if readings else ""
