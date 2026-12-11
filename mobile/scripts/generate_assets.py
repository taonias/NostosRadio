"""Generate store icons, Android adaptive/monochrome icons, splash and notification icons from the station logo.

Usage: python scripts/generate_assets.py [path/to/logo.png]
Replace the logo with a high-resolution (1024px+) or vector export for the best store-quality results.
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
LOGO = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "mockups" / "assets" / "logo.png"
OUT = ROOT / "assets"
BACKGROUND = (31, 33, 36, 255)  # #1F2124


def scaled_logo(size: int) -> Image.Image:
    logo = Image.open(LOGO).convert("RGBA")
    return logo.resize((size, size), Image.LANCZOS)


def centered(canvas_size: int, logo_size: int, background=(0, 0, 0, 0)) -> Image.Image:
    canvas = Image.new("RGBA", (canvas_size, canvas_size), background)
    logo = scaled_logo(logo_size)
    offset = (canvas_size - logo_size) // 2
    canvas.alpha_composite(logo, (offset, offset))
    return canvas


def white_mark(canvas_size: int, logo_size: int) -> Image.Image:
    """White glyphs (the N and wordmark) on transparent, for monochrome/notification icons."""
    logo = scaled_logo(logo_size)
    mark = Image.new("RGBA", logo.size, (0, 0, 0, 0))
    src = logo.load()
    dst = mark.load()
    for y in range(logo.size[1]):
        for x in range(logo.size[0]):
            r, g, b, a = src[x, y]
            whiteness = min(r, g, b)
            if a > 0 and whiteness > 140:
                dst[x, y] = (255, 255, 255, int(a * min(1.0, (whiteness - 140) / 80)))
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    offset = (canvas_size - logo_size) // 2
    canvas.alpha_composite(mark, (offset, offset))
    return canvas


def main() -> None:
    OUT.mkdir(exist_ok=True)
    centered(1024, 820, BACKGROUND).convert("RGB").save(OUT / "icon.png")
    centered(1024, 600).save(OUT / "adaptive-icon.png")
    white_mark(1024, 600).save(OUT / "adaptive-icon-monochrome.png")
    centered(1024, 1024).save(OUT / "splash-icon.png")
    white_mark(96, 92).save(OUT / "notification-icon.png")
    centered(48, 48).save(OUT / "favicon.png")
    centered(512, 512).save(OUT / "logo.png")
    print(f"Assets written to {OUT}")


if __name__ == "__main__":
    main()
