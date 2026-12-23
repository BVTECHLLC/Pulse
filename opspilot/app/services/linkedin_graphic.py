"""Render one BVTech worksheet as an RGB feed image, with no network I/O."""
from functools import lru_cache
from io import BytesIO
from math import cos, pi, sin

from PIL import Image, ImageDraw, ImageFont

_INK = "#07233F"
_PAPER = "#F8FCFF"
_BLUE = "#144BCB"
_MINT = "#61F0CD"
_S = 2  # Supersample the linework.


@lru_cache(maxsize=64)
def _font(size, bold):
    face = "DejaVuSans-Bold" if bold else "DejaVuSans"
    return ImageFont.truetype(f"{face}.ttf", _S * size)


def _fit(text, width, maximum, bold, wrap):
    """Balance a two-line heading or value by measured width. Never truncate copy."""
    options = [(text,)]
    if wrap:
        breaks = [i for i, c in enumerate(text) if c == " "]
        options.extend((text[:i], text[i + 1:]) for i in sorted(breaks, key=lambda i: abs(2 * i - len(text))))
    for size in range(maximum, 27, -2):
        font = _font(size, bold)
        for lines in options:
            if all(font.getlength(s) <= width * _S for s in lines):
                return lines, font, size
    # A single long filename may have no natural word boundaries.
    if wrap:
        mid = len(text) // 2
        lines = (text[:mid].strip(), text[mid:].strip())
        for size in range(maximum, 27, -2):
            font = _font(size, bold)
            if all(font.getlength(s) <= width * _S for s in lines):
                return lines, font, size
    raise ValueError("LinkedIn artwork text does not fit")


def render_card(theme: str, step: int, title: str, rows: list[tuple[str, str]], kind: str) -> bytes:
    """Create a 1200 × 1350 PNG. 'step' is Monday through Friday, numbered 1–5."""
    if kind not in {"script", "check", "compare", "plan", "log"} or step not in range(1, 6) or len(rows) != 3:
        raise ValueError("Invalid LinkedIn worksheet")
    fields = [(theme, 32), (title, 40)] + [(s, n) for a, b in rows for s, n in ((a, 14), (b, 32))]
    if any(not s.strip() or not s.isprintable() or len(s) > n for s, n in fields):
        raise ValueError("Invalid LinkedIn worksheet field")
    dark = kind in {"script", "plan", "log"}
    bg = {"plan": "#08274B", "script": "#071E39", "log": "#0B3651",
          "check": "#E9F6F7", "compare": "#EAF0FF"}[kind]
    ink, accent, faint, trace = ((_PAPER, _MINT, "#39617B", "#194868") if dark else
                                 (_INK, "#006B70", "#A0BDCC", "#D0E1EC"))
    image = Image.new("RGB", (1200 * _S, 1350 * _S), bg)
    draw = ImageDraw.Draw(image)

    def line(points, color, weight=2):
        draw.line([(round(x * _S), round(y * _S)) for x, y in points],
                  fill=color, width=weight * _S, joint="curve")

    def box(left, top, right, bottom, color, radius=0, border=None):
        draw.rounded_rectangle(tuple(int(v * _S) for v in (left, top, right, bottom)),
                               radius=radius * _S, fill=color, outline=border, width=4 * _S)

    def write(x, y, text, size, color, width, *, bold=True, wrap=False, anchor="lm"):
        lines, font, used = _fit(text, width, size, bold, wrap)
        for i, s in enumerate(lines):
            yy = y + (i - (len(lines) - 1) / 2) * used * 1.1
            draw.text((x * _S, round(yy * _S)), s, font=font, anchor=anchor, fill=color)
        return font.getlength(lines[-1]) / _S

    # A light contour motif stays behind the editorial header only.
    for j in range(19):
        line([(1210 + (190 + 18 * j) * cos(i * pi / 80 + j * .025),
               352 + (64 + 5 * j) * sin(i * pi / 80 + j * .025) + j * 1.5 * cos(i * pi / 40))
              for i in range(161)], trace)
    start = write(68, 83, "BV", 56, accent, 110)
    write(68 + start - 2, 83, "Tech", 56, ink, 180)
    for n in range(1, 6):
        x = 682 + n * 53
        box(x, 79, x + 40, 89, accent if n <= step else faint, 5)
    write(1132, 83, f"0{step} / 05", 34, ink, 155, anchor="rm")
    line([(68, 151), (1132, 151)], faint)
    write(68, 218, theme, 43, accent, 1064)
    write(64, 377, title, 90, ink, 1072, wrap=True)

    if kind == "check":
        box(58, 541, 1142, 1281, "#CFE6EA", 40)
        box(58, 530, 1142, 1270, "white", 40)
    elif kind == "plan":
        line([(132, 642), (132, 1152)], accent, 5)
    elif kind == "log":
        box(59, 530, 1141, 1270, _PAPER, 24)
        line([(153, 530), (153, 1270)], "#B1D6D8", 3)
    for i, (label, value) in enumerate(rows):
        y = 649 + i * 250
        if kind == "check":
            if i:
                line([(104, y - 125), (1096, y - 125)], "#C9DFEA", 3)
            box(110, y - 37, 184, y + 37, "#D1F9EF", 17)
            line([(126, y), (141, y + 15), (170, y - 17)], "#007C72", 9)
            write(228, y - 60, label, 38, accent, 855)
            write(228, y + 29, value, 50, _INK, 855, wrap=True)
        elif kind == "plan":
            box(73, y - 59, 191, y + 59, bg, 59, accent)
            write(132, y, str(i + 1), 54, accent, 94, anchor="mm")
            write(239, y - 60, label, 39, accent, 892)
            write(239, y + 29, value, 53, ink, 892, wrap=True)
        elif kind == "script":
            x = 90 if i != 1 else 160
            color = _PAPER if i != 1 else _MINT
            box(x, y - 107, x + 951, y + 107, color, 44)
            draw.polygon([(_S * (x + dx), _S * (y + dy))
                          for dx, dy in ((-30, 106), (28, 43), (52, 106))], fill=color)
            write(x + 45, y - 58, label, 36, "#035D70", 866)
            write(x + 45, y + 27, value, 48, _INK, 866, bold=False, wrap=True)
        elif kind == "compare":
            box(61, y - 112, 1139, y + 112, "white", 24)
            fill = (_INK, _BLUE, "#006B70")[i]
            box(61, y - 112, 417, y + 112, fill, 24)
            box(380, y - 112, 417, y + 112, fill)
            write(240, y, label, 40, "white", 312, wrap=True, anchor="mm")
            write(457, y, value, 46, _INK, 644, wrap=True)
        else:
            if i:
                line([(59, y - 125), (1140, y - 125)], "#B1CEDF", 3)
            box(91, y - 15, 121, y + 15, bg, 15)
            write(201, y - 60, label, 38, "#006B70", 890)
            write(201, y + 29, value, 50, _INK, 890, wrap=True)

    output = BytesIO()
    image.resize((1200, 1350), Image.Resampling.LANCZOS).save(output, format="PNG")
    return output.getvalue()
