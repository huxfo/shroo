#!/usr/bin/env python3
"""
Generates every logo/icon asset from the two brand masters:

  assets/images/shroo-logo.png  (2000x2000 "SHROO" wordmark on red — the logo)
  assets/images/favicon.png     (2000x2000 single "S" on red — the tab icon)

The "S" exists because six letters squeezed into a 16x16 or 32x32 browser tab
are illegible; browser tabs, Safari tab groups and home-screen shortcuts all
get the "S", everything else gets the full wordmark.

Run with: python3 scripts/generateBrandAssets.py
Outputs:
  assets/images/icon.png                    app icon (copy of the logo)
  assets/images/splash-icon.png             native splash (copy of the logo)
  assets/images/shroo-wordmark.png          wordmark cropped tight-ish, on red
  assets/images/shroo-mark.png              wordmark letters only, transparent
                                            (ShrooLogo tints it)
  assets/images/android-icon-foreground.png adaptive icon letters, transparent
  assets/images/android-icon-monochrome.png themed-icon letters, white
  assets/images/android-icon-background.png solid logo red
  public/favicon-16x16.png, favicon-32x32.png, favicon-48x48.png
  public/apple-touch-icon.png               180x180 (Safari/iOS)
  public/icon-192.png, icon-512.png         web manifest icons (Chrome/Android)
  public/og-image.png                       1200x630 link-preview card

public/favicon.ico (16/32/48) is written here too and linked with ?v= in
app/+html.tsx; app.json has no web.favicon, so Expo adds no unversioned link.
"""

from PIL import Image

LOGO = "assets/images/shroo-logo.png"
TAB_MARK = "assets/images/favicon.png"
BG = (187, 38, 43)        # #BB262B — sampled from the logo masters
LETTER = (255, 243, 197)  # #FFF3C5


def letter_mask(img: Image.Image) -> Image.Image:
    """Alpha mask of the cream letters: distance from the red background,
    so the anti-aliased edges keep their partial coverage."""
    r, g, _ = img.convert("RGB").split()
    # Red stays ~constant between BG and LETTER; green goes 38 -> 243.
    span = LETTER[1] - BG[1]
    return g.point(lambda v: max(0, min(255, round((v - BG[1]) * 255 / span))))


def solid_letters(mask: Image.Image, colour) -> Image.Image:
    out = Image.new("RGBA", mask.size, colour + (0,))
    out.putalpha(mask)
    return out


def padded_mark(tab: Image.Image, scale: float = 0.6, bg=BG, fg=LETTER) -> Image.Image:
    """The "S" centred on a solid red square, its height `scale` of the side."""
    mask = letter_mask(tab)
    bbox = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
    letter = mask.crop(bbox)
    side = tab.width
    h = round(side * scale)
    w = round(letter.width * h / letter.height)
    letter = letter.resize((w, h), Image.LANCZOS)
    out = Image.new("RGB", (side, side), bg)
    out.paste(Image.new("RGB", (w, h), fg), ((side - w) // 2, (side - h) // 2), letter)
    return out


def write_tab_icons(source: Image.Image) -> None:
    """Site icons (cream S on red) and the browser-tab icons (red S on cream).

    Everything in the page's HTML is cream S on red: Google results, link
    previews, home screens. The red-S-on-cream `tab-icon-*` files are swapped
    in by app/_layout.tsx once the page runs in a browser, so only the tab
    shows them. Safari in dark mode puts a white plate behind a tab icon it
    judges too dark, and the red square trips that.
    """
    home = padded_mark(source)
    home.save("assets/images/favicon-tab.png")
    home.save("public/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    for px, name in ((16, "favicon-16x16.png"), (32, "favicon-32x32.png"), (48, "favicon-48x48.png"),
                     (96, "favicon-96x96.png"), (180, "apple-touch-icon.png"), (192, "icon-192.png"),
                     (512, "icon-512.png")):
        home.resize((px, px), Image.LANCZOS).save(f"public/{name}")
    tab = padded_mark(source, bg=LETTER, fg=BG)
    for px in (32, 64, 192):
        tab.resize((px, px), Image.LANCZOS).save(f"public/tab-icon-{px}.png")


def tab_icons_only():
    """Regenerate just the tab/home-screen icons (python3 scripts/generateBrandAssets.py tab)."""
    write_tab_icons(Image.open(TAB_MARK).convert("RGB"))
    print("tab icons done")


def main():
    logo = Image.open(LOGO).convert("RGB")
    tab = Image.open(TAB_MARK).convert("RGB")

    logo.save("assets/images/icon.png")
    logo.save("assets/images/splash-icon.png")

    mask = letter_mask(logo)
    bbox = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
    letters = mask.crop(bbox)

    # Transparent wordmark, tinted at runtime by components/ShrooLogo.tsx.
    solid_letters(letters, LETTER).save("assets/images/shroo-mark.png")
    print(f"shroo-mark.png {letters.size} (update ShrooLogo ASPECT if this changes)")

    # Wordmark on red with breathing room.
    pad_x, pad_y = int(letters.width * 0.12), int(letters.height * 0.6)
    wm = logo.crop((bbox[0] - pad_x, bbox[1] - pad_y, bbox[2] + pad_x, bbox[3] + pad_y))
    wm.save("assets/images/shroo-wordmark.png")

    # Android adaptive icon: letters inside the central 66% safe zone.
    size = 1024
    target_w = int(size * 0.62)
    scaled = letters.resize((target_w, round(letters.height * target_w / letters.width)), Image.LANCZOS)
    pos = ((size - scaled.width) // 2, (size - scaled.height) // 2)
    for name, colour in (("foreground", LETTER), ("monochrome", (255, 255, 255))):
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        canvas.paste(solid_letters(scaled, colour), pos)
        canvas.save(f"assets/images/android-icon-{name}.png")
    Image.new("RGBA", (size, size), BG + (255,)).save("assets/images/android-icon-background.png")

    # Browser tab / home-screen icons from the "S": solid red all over, with
    # the S centred at about 60% of the height. The master's S nearly fills
    # its square, which at 16-32px reads as a cream block with thin red edges.
    write_tab_icons(tab)

    # Link-preview card: the logo's centred 1200:630 band.
    w, h = 1200, 630
    band_h = round(logo.width * h / w)
    top = (logo.height - band_h) // 2
    og = logo.crop((0, top, logo.width, top + band_h)).resize((w, h), Image.LANCZOS)
    og.save("public/og-image.png")
    print("done")


if __name__ == "__main__":
    import sys
    tab_icons_only() if sys.argv[1:] == ["tab"] else main()
