"""Generate with --write, otherwise verify the public portal QR without sending data.

Install the optional developer tools with pip install qrcode==8.2 cairosvg==2.9.1 zxing-cpp==3.2.2 Pillow.
Production serves the checked-in SVG directly. Never encode a session or enrollment link.
"""
import io
import sys
from pathlib import Path

from cairosvg import svg2png
from PIL import Image
import qrcode
import zxingcpp
from qrcode.image.svg import SvgPathFillImage

URL = "https://portal.bvtech.org/portal#client-start"
ASSET = Path(__file__).resolve().parents[1] / "app/static/img/client-start-qr.svg"


def main():
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_Q, box_size=10, border=4)
    qr.add_data(URL)
    svg = qr.make_image(image_factory=SvgPathFillImage).to_string()
    if "--write" in sys.argv:
        ASSET.write_bytes(svg)
    if ASSET.read_bytes() != svg:
        raise ValueError("The published asset differs from the generated QR")
    for size in (168, 176, 180, 224, 512):
        image = Image.open(io.BytesIO(svg2png(bytestring=svg, output_width=size, output_height=size)))
        decoded = zxingcpp.read_barcode(image)
        if not decoded or decoded.text != URL:
            raise ValueError(f"Incorrect public landing page at {size}px")
    print("Verified first-day URL at five sizes")


if __name__ == "__main__":
    main()
