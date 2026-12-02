"""Generate crisp supersampled PNG app icons for Gladiator Lift (PWA / Android Firefox / iOS)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT_DIR.mkdir(parents=True, exist_ok=True)

BG_DARK = (14, 15, 18, 255)        # #0E0F12
BG_RING = (22, 24, 30, 255)        # #16181E
STEEL_DARK = (27, 29, 36, 255)     # #1B1D24
STEEL_MID = (48, 53, 64, 255)      # #303540
STEEL_LIGHT = (198, 206, 218, 255) # #C6CEDA
STEEL_BRIGHT = (242, 244, 247, 255)# #F2F4F7
CRIMSON_DEEP = (158, 22, 36, 255)  # #9E1624
CRIMSON = (217, 38, 56, 255)       # #D92638
CRIMSON_HI = (244, 78, 94, 255)    # #F44E5E


def render_icon(size: int, maskable: bool = False) -> Image.Image:
    # Supersample 4x for razor-sharp anti-aliased edges
    S = 2048
    img = Image.new("RGBA", (S, S), BG_DARK)
    draw = ImageDraw.Draw(img)

    cx, cy = S // 2, S // 2

    # Subtle radial crimson forge glow behind shield
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    r_glow = int(S * (0.36 if maskable else 0.42))
    gdraw.ellipse((cx - r_glow, cy - r_glow, cx + r_glow, cy + r_glow), fill=(217, 38, 56, 72))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=int(S * 0.09)))
    img = Image.alpha_composite(img, glow)
    draw = ImageDraw.Draw(img)

    # Scale factor: maskable keeps entire crest comfortably inside 68% safe zone
    sc = 0.72 if maskable else 0.88

    def pt(nx: float, ny: float):
        # Normalized coordinates in [-1, 1] centered at (cx, cy)
        return (cx + nx * (S * 0.5 * sc), cy + ny * (S * 0.5 * sc))

    # --- OUTER FORGED CRIMSON SHIELD ---
    outer_shield = [
        pt(0.0, -0.94),
        pt(0.76, -0.64),
        pt(0.76, 0.04),
        pt(0.46, 0.58),
        pt(0.0, 0.94),
        pt(-0.46, 0.58),
        pt(-0.76, 0.04),
        pt(-0.76, -0.64),
    ]
    draw.polygon(outer_shield, fill=CRIMSON)

    # Top bevel highlight on shield rim
    top_bevel = [
        pt(0.0, -0.94),
        pt(0.76, -0.64),
        pt(0.66, -0.56),
        pt(0.0, -0.82),
        pt(-0.66, -0.56),
        pt(-0.76, -0.64),
    ]
    draw.polygon(top_bevel, fill=CRIMSON_HI)

    # Lower shadow bevel on shield rim
    bot_bevel = [
        pt(0.76, 0.04),
        pt(0.46, 0.58),
        pt(0.0, 0.94),
        pt(-0.46, 0.58),
        pt(-0.76, 0.04),
        pt(-0.65, 0.02),
        pt(-0.39, 0.50),
        pt(0.0, 0.81),
        pt(0.39, 0.50),
        pt(0.65, 0.02),
    ]
    draw.polygon(bot_bevel, fill=CRIMSON_DEEP)

    # --- INNER GUNMETAL ARMOR PLATE ---
    inner_shield = [
        pt(0.0, -0.80),
        pt(0.64, -0.54),
        pt(0.64, 0.02),
        pt(0.38, 0.49),
        pt(0.0, 0.80),
        pt(-0.38, 0.49),
        pt(-0.64, 0.02),
        pt(-0.64, -0.54),
    ]
    draw.polygon(inner_shield, fill=STEEL_DARK)

    # Split vertical facet for forged metallic depth
    right_facet = [
        pt(0.0, -0.80),
        pt(0.64, -0.54),
        pt(0.64, 0.02),
        pt(0.38, 0.49),
        pt(0.0, 0.80),
    ]
    draw.polygon(right_facet, fill=(21, 23, 29, 255))

    # Inner steel pinstripe
    trim_shield = [
        pt(0.0, -0.72),
        pt(0.56, -0.49),
        pt(0.56, 0.00),
        pt(0.33, 0.43),
        pt(0.0, 0.71),
        pt(-0.33, 0.43),
        pt(-0.56, 0.00),
        pt(-0.56, -0.49),
    ]
    draw.polygon(trim_shield, outline=STEEL_MID, width=max(10, int(14 * sc)))

    # --- HORIZONTAL BARBELL BAR + FORGED WEIGHT PLATES ---
    bar_y = -0.08
    bar_h = 0.048
    draw.rectangle([pt(-0.54, bar_y - bar_h), pt(0.54, bar_y + bar_h)], fill=STEEL_LIGHT)
    draw.rectangle([pt(-0.54, bar_y - bar_h), pt(0.54, bar_y)], fill=STEEL_BRIGHT)

    # Left & right forged plates cleanly inside shield silhouette
    for x0, x1, y_ext, col_top, col_bot in [
        (-0.42, -0.31, 0.25, STEEL_BRIGHT, STEEL_LIGHT),
        (-0.53, -0.45, 0.17, CRIMSON_HI, CRIMSON),
        (0.31, 0.42, 0.25, STEEL_BRIGHT, STEEL_LIGHT),
        (0.45, 0.53, 0.17, CRIMSON_HI, CRIMSON),
    ]:
        p_top = [pt(x0, bar_y - y_ext), pt(x1, bar_y - y_ext), pt(x1, bar_y), pt(x0, bar_y)]
        p_bot = [pt(x0, bar_y), pt(x1, bar_y), pt(x1, bar_y + y_ext), pt(x0, bar_y + y_ext)]
        draw.polygon(p_top, fill=col_top)
        draw.polygon(p_bot, fill=col_bot)

    # --- CENTER GLADIATOR CRIMSON SPEARHEAD / BLADE ---
    blade_left = [
        pt(0.0, -0.50),
        pt(-0.17, -0.04),
        pt(0.0, 0.56),
    ]
    blade_right = [
        pt(0.0, -0.50),
        pt(0.17, -0.04),
        pt(0.0, 0.56),
    ]
    # Dark backing outline so spearhead pops crisply across the barbell
    blade_outline = [
        pt(0.0, -0.57),
        pt(0.22, -0.04),
        pt(0.0, 0.63),
        pt(-0.22, -0.04),
    ]
    draw.polygon(blade_outline, fill=BG_DARK)
    draw.polygon(blade_left, fill=CRIMSON_HI)
    draw.polygon(blade_right, fill=CRIMSON)

    # Sharp center steel ridge inside the crimson spearhead
    ridge = [
        pt(0.0, -0.28),
        pt(0.052, -0.04),
        pt(0.0, 0.28),
        pt(-0.052, -0.04),
    ]
    draw.polygon(ridge, fill=STEEL_BRIGHT)

    # Rank 1 crown gem separated cleanly above the spearhead
    top_pip = [
        pt(-0.14, -0.66),
        pt(0.0, -0.75),
        pt(0.14, -0.66),
        pt(0.0, -0.60),
    ]
    draw.polygon(top_pip, fill=STEEL_BRIGHT)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main():
    specs = [
        ("icon-512.png", 512, False),
        ("icon-192.png", 192, False),
        ("icon-maskable-512.png", 512, True),
        ("icon-maskable-192.png", 192, True),
        ("apple-touch-icon.png", 180, False),
        ("favicon-48.png", 48, False),
        ("favicon-32.png", 32, False),
    ]
    for filename, sz, maskable in specs:
        out = render_icon(sz, maskable=maskable)
        out.save(OUT_DIR / filename, format="PNG", optimize=True)
        print(f"Generated {filename} ({sz}x{sz}, maskable={maskable})")

    # Also write real multi-size favicon.ico in public/ root for legacy / Android fetchers
    ico_src = render_icon(256, maskable=False)
    ico_path = OUT_DIR.parent / "favicon.ico"
    ico_src.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    print(f"Generated {ico_path.name} (16/32/48 ICO)")


if __name__ == "__main__":
    main()
