"""Builds the page photos and the YES/NO link-preview images.

Run from the repo root:  python tools/make_images.py
Inputs: the two original photos in the repo root and the white News in the Grove
wordmark (LOGO below). Outputs: status-dry.jpg, status-flooded.jpg,
social-no.jpg, social-yes.jpg in the repo root.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
LOGO = Path("C:/Users/news/Documents/projects/growler-gathering-2026-12-29/work/crop-nitg-logo-horiz-white.png")
FONT_BOLD = "C:/Windows/Fonts/georgiab.ttf"
FONT_REG = "C:/Windows/Fonts/georgia.ttf"

DRY_SRC = ROOT / "fernhillisnotflooded.jpg"
FLOOD_SRC = ROOT / "Fernhillisflooded.png"


def web_photo(src, out):
    im = Image.open(src).convert("RGB")
    im.thumbnail((1600, 1600), Image.LANCZOS)
    im.save(out, quality=82, optimize=True, progressive=True)
    print(out.name, im.size, out.stat().st_size // 1024, "KB")


def cover(im, w, h):
    """Scale and center-crop to exactly w x h."""
    scale = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    left = (im.width - w) // 2
    top = (im.height - h) // 2
    return im.crop((left, top, left + w, top + h))


def social(src, out, answer, color):
    W, H = 1200, 630
    bg = cover(Image.open(src).convert("RGB"), W, H)
    bg = ImageEnhance.Brightness(bg).enhance(0.55)

    # Dark gradient on the left so the type reads over any photo
    shade = Image.new("L", (W, H))
    sd = ImageDraw.Draw(shade)
    for x in range(W):
        sd.line([(x, 0), (x, H)], fill=int(170 * max(0.0, 1 - x / (W * 0.85))))
    bg = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), bg, shade)

    d = ImageDraw.Draw(bg)
    q_font = ImageFont.truetype(FONT_BOLD, 58)
    a_font = ImageFont.truetype(FONT_BOLD, 230)
    url_font = ImageFont.truetype(FONT_REG, 28)

    d.text((70, 60), "Is Fern Hill Road", font=q_font, fill="white")
    d.text((70, 128), "flooded?", font=q_font, fill="white")

    # The answer, on a colored band
    ab = d.textbbox((0, 0), answer, font=a_font)
    aw, ah = ab[2] - ab[0], ab[3] - ab[1]
    pad_x, pad_y = 34, 26
    d.rounded_rectangle((70, 225, 70 + aw + pad_x * 2, 225 + ah + pad_y * 2), radius=14, fill=color)
    d.text((70 + pad_x - ab[0], 225 + pad_y - ab[1]), answer, font=a_font, fill="white")

    d.text((70, 560), "isfernhillflooded.newsinthegrove.com", font=url_font, fill=(235, 235, 235))

    logo = Image.open(LOGO).convert("RGBA")
    lw = 360
    logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    bg.paste(logo, (W - lw - 50, H - logo.height - 48), logo)

    bg.save(out, quality=88, optimize=True)
    print(out.name, bg.size, out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    web_photo(DRY_SRC, ROOT / "status-dry.jpg")
    web_photo(FLOOD_SRC, ROOT / "status-flooded.jpg")
    social(DRY_SRC, ROOT / "social-no.jpg", "NO", (46, 125, 50))
    social(FLOOD_SRC, ROOT / "social-yes.jpg", "YES", (139, 34, 34))
