"""
Gladiator Lift — Biomechanical 3.8s–4.2s Looping Form GIF Generator
Renders crisp, supersampled (2x AA) anatomical kinematics for every gym and climbing
+ Climbing strength exercise in Dark Gunmetal Grey & Arena Crimson.
"""

import math
import os
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "gifs")
os.makedirs(OUT_DIR, exist_ok=True)

# Supersampled render size (2x) -> downsampled cleanly to 380x240
W, H = 760, 480
OUT_W, OUT_H = 380, 240

# Gladiator Lift Palette (Dark Gunmetal Grey & Arena Crimson)
BG = (19, 21, 26)
HEADER_BG = (14, 15, 19)
BORDER = (46, 50, 60)
FLOOR = (56, 62, 74)
STEEL_DARK = (42, 46, 56)
STEEL_MID = (86, 94, 108)
STEEL_LIGHT = (132, 142, 158)
BODY = (224, 229, 236)
BODY_DIM = (158, 166, 178)
JOINT = (30, 33, 40)
CRIMSON = (217, 38, 56)
CRIMSON_BRIGHT = (242, 70, 88)
CRIMSON_DIM = (128, 28, 38)
TEXT_PRI = (242, 244, 247)
TEXT_SEC = (164, 172, 184)


def load_font(size: int, bold: bool = False):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/bahnschrift.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


FONT_TITLE = load_font(24, bold=True)
FONT_PHASE = load_font(20, bold=True)
FONT_CUE = load_font(20, bold=False)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def blend_color(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def ease_in_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 0.5 - 0.5 * math.cos(math.pi * t)


def rep_wave(u: float, drive_end=0.38, hold_end=0.58) -> tuple[float, str, float]:
    """Returns (progress 0..1, phase_label, tension 0..1)."""
    if u < drive_end:
        p = ease_in_out(u / drive_end)
        return p, "DRIVE", 0.35 + 0.65 * p
    elif u < hold_end:
        return 1.0, "HOLD", 1.0
    else:
        p = 1.0 - ease_in_out((u - hold_end) / (1.0 - hold_end))
        return p, "CONTROL", 0.25 + 0.55 * p


def solve_ik_2d(p0, p2, l1: float, l2: float, flip: int = 1):
    """2-bone inverse kinematics in 2D screen space."""
    dx = p2[0] - p0[0]
    dy = p2[1] - p0[1]
    d = math.hypot(dx, dy)
    d = max(abs(l1 - l2) + 0.01, min(l1 + l2 - 0.01, d))
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h_sq = max(0.0, l1 * l1 - a * a)
    h = math.sqrt(h_sq)
    mx = p0[0] + a * dx / d
    my = p0[1] + a * dy / d
    rx = -dy * (h / d) * flip
    ry = dx * (h / d) * flip
    return (mx + rx, my + ry)


def pt_from(origin, length: float, angle_deg: float):
    rad = math.radians(angle_deg)
    return (origin[0] + length * math.cos(rad), origin[1] + length * math.sin(rad))


def draw_limb(draw: ImageDraw.ImageDraw, p1, p2, width: int, color, outline_joint=True):
    draw.line([p1, p2], fill=color, width=width)
    r = width // 2
    draw.ellipse([p1[0] - r, p1[1] - r, p1[0] + r, p1[1] + r], fill=color)
    draw.ellipse([p2[0] - r, p2[1] - r, p2[0] + r, p2[1] + r], fill=color)
    if outline_joint:
        jr = max(4, r // 2)
        draw.ellipse([p1[0] - jr, p1[1] - jr, p1[0] + jr, p1[1] + jr], fill=JOINT)


def draw_head(draw: ImageDraw.ImageDraw, center, radius: int = 20, color=BODY):
    x, y = center
    draw.ellipse([x - radius, y - radius, x + radius, y + radius], fill=color, outline=JOINT, width=3)


def draw_dumbbell(draw: ImageDraw.ImageDraw, center, angle_deg=0, scale=1.0):
    x, y = center
    rad = math.radians(angle_deg)
    dx, dy = math.cos(rad) * 16 * scale, math.sin(rad) * 16 * scale
    px, py = -math.sin(rad) * 12 * scale, math.cos(rad) * 12 * scale
    draw.line([(x - dx, y - dy), (x + dx, y + dy)], fill=STEEL_LIGHT, width=int(6 * scale))
    for sign in (-1, 1):
        cx, cy = x + sign * dx, y + sign * dy
        draw.line([(cx - px, cy - py), (cx + px, cy + py)], fill=CRIMSON, width=int(10 * scale))


def draw_barbell_plate(draw: ImageDraw.ImageDraw, center, r: int = 24):
    x, y = center
    draw.ellipse([x - r, y - r, x + r, y + r], fill=STEEL_DARK, outline=CRIMSON, width=5)
    draw.ellipse([x - 6, y - 6, x + 6, y + 6], fill=STEEL_LIGHT)


def draw_arrow(draw: ImageDraw.ImageDraw, p1, p2, color=CRIMSON_BRIGHT, width=4):
    draw.line([p1, p2], fill=color, width=width)
    ang = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
    head = 14
    for delta in (2.55, -2.55):
        hx = p2[0] + head * math.cos(ang + delta)
        hy = p2[1] + head * math.sin(ang + delta)
        draw.line([p2, (hx, hy)], fill=color, width=width)


def make_base_frame(title: str, phase: str, cue: str, progress: float, tension: float):
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Top header bar
    draw.rectangle([0, 0, W, 58], fill=HEADER_BG)
    draw.line([(0, 58), (W, 58)], fill=BORDER, width=2)
    draw.text((22, 16), title.upper(), fill=TEXT_PRI, font=FONT_TITLE)

    # Active phase badge (chamfered rectangle, crimson when peak tension)
    badge_col = blend_color(STEEL_DARK, CRIMSON, tension)
    bx1, by1, bx2, by2 = W - 160, 12, W - 20, 46
    draw.rectangle([bx1, by1, bx2, by2], fill=badge_col, outline=BORDER, width=2)
    bbox = draw.textbbox((0, 0), phase, font=FONT_PHASE)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text((bx1 + (bx2 - bx1 - tw) / 2, by1 + (by2 - by1 - th) / 2 - 2), phase, fill=TEXT_PRI, font=FONT_PHASE)

    # Bottom cue bar
    draw.rectangle([0, H - 56, W, H], fill=HEADER_BG)
    draw.line([(0, H - 56), (W, H - 56)], fill=BORDER, width=2)
    draw.text((22, H - 40), cue, fill=TEXT_SEC, font=FONT_CUE)

    # Progress bar along bottom edge
    bar_w = int((W - 44) * progress)
    draw.rectangle([22, H - 10, W - 22, H - 4], fill=STEEL_DARK)
    if bar_w > 0:
        draw.rectangle([22, H - 10, 22 + bar_w, H - 4], fill=CRIMSON)

    return img, draw


def save_gif(filename: str, frames: list[Image.Image], fps: int = 16):
    out_frames = [f.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS) for f in frames]
    pal_frames = [f.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for f in out_frames]
    duration_ms = int(1000 / fps)
    path = os.path.join(OUT_DIR, filename)
    pal_frames[0].save(
        path,
        save_all=True,
        append_images=pal_frames[1:],
        duration=duration_ms,
        loop=0,
        optimize=True,
    )
    return path


# ---------------------------------------------------------------------------
# INDIVIDUAL EXERCISE KINEMATIC RENDERERS (64 frames @ 16fps = 4.0s loop)
# ---------------------------------------------------------------------------

def render_pull_ups():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.35, 0.52)
        img, draw = make_base_frame("Strict Pull-Up", phase, "Scap shrug first · Chest to round bar · 1s hold", u, tens)

        # Pull-up bar & uprights
        bar_y = 86
        draw.line([(160, bar_y), (600, bar_y)], fill=STEEL_LIGHT, width=10)
        draw.line([(170, bar_y), (170, 412)], fill=STEEL_DARK, width=8)
        draw.line([(590, bar_y), (590, 412)], fill=STEEL_DARK, width=8)

        # Body vertical travel (feet strictly above y=410)
        shoulder_y = lerp(200, 118, p)
        hip_y = shoulder_y + 94
        cx = 380
        ls, rs = (cx - 38, shoulder_y), (cx + 38, shoulder_y)
        lh, rh = (cx - 88, bar_y), (cx + 88, bar_y)
        le = solve_ik_2d(ls, lh, 66, 64, flip=-1)
        re = solve_ik_2d(rs, rh, 66, 64, flip=1)

        lat_col = blend_color(BODY, CRIMSON, tens)
        # Torso + highlighted lat wings
        draw.polygon([(cx - 42, shoulder_y), (cx + 42, shoulder_y), (cx + 24, hip_y), (cx - 24, hip_y)], fill=lat_col)
        draw.polygon([(cx - 28, shoulder_y + 4), (cx + 28, shoulder_y + 4), (cx + 20, hip_y), (cx - 20, hip_y)], fill=BODY)
        draw_head(draw, (cx, shoulder_y - 25), 20)

        # Arms
        draw_limb(draw, ls, le, 16, BODY)
        draw_limb(draw, le, lh, 14, BODY)
        draw_limb(draw, rs, re, 16, BODY)
        draw_limb(draw, re, rh, 14, BODY)

        # Legs (hollow body slight forward tuck, clear of footer)
        knee_y = hip_y + 54
        foot_y = hip_y + 102
        draw_limb(draw, (cx - 14, hip_y), (cx - 18, knee_y), 18, BODY_DIM)
        draw_limb(draw, (cx - 18, knee_y), (cx - 12, foot_y), 15, BODY_DIM)
        draw_limb(draw, (cx + 14, hip_y), (cx + 18, knee_y), 18, BODY_DIM)
        draw_limb(draw, (cx + 18, knee_y), (cx + 12, foot_y), 15, BODY_DIM)

        if p > 0.15:
            draw_arrow(draw, (240, 225), (240, 150), CRIMSON_BRIGHT, 4)

        frames.append(img)
    return save_gif("pull-ups.gif", frames)


def render_scapular_shrugs(filename="scapular-shrugs.gif", title="Scapular Pull-Up Shrug"):
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.30, 0.62)
        img, draw = make_base_frame(title, phase, "Elbows 100% locked · Depress scaps · 2s hold", u, tens)

        bar_y = 98
        draw.line([(170, bar_y), (590, bar_y)], fill=STEEL_LIGHT, width=10)
        cx = 380
        # Pure scapular elevation/depression (30px travel, arms stay straight!)
        shoulder_y = lerp(242, 206, p)
        hip_y = shoulder_y + 130
        lh, rh = (cx - 72, bar_y), (cx + 72, bar_y)
        ls, rs = (cx - 48, shoulder_y), (cx + 48, shoulder_y)

        # Straight locked arms
        draw_limb(draw, ls, lh, 18, BODY)
        draw_limb(draw, rs, rh, 18, BODY)

        # Torso with glowing scapulae / lower traps
        draw.polygon([(cx - 50, shoulder_y), (cx + 50, shoulder_y), (cx + 30, hip_y), (cx - 30, hip_y)], fill=BODY)
        scap_col = blend_color(STEEL_MID, CRIMSON_BRIGHT, tens)
        # Left & right scapular triangles pulling down & inward
        shift = lerp(0, 10, p)
        draw.polygon([(cx - 36 + shift, shoulder_y + 16), (cx - 12 + shift, shoulder_y + 22), (cx - 24 + shift, shoulder_y + 62)], fill=scap_col)
        draw.polygon([(cx + 36 - shift, shoulder_y + 16), (cx + 12 - shift, shoulder_y + 22), (cx + 24 - shift, shoulder_y + 62)], fill=scap_col)

        draw_head(draw, (cx, shoulder_y - 26 + lerp(10, -4, p)), 22)

        # Downward scap depression arrows
        draw_arrow(draw, (248, 210), (248, 268), CRIMSON_BRIGHT, 5)
        draw_arrow(draw, (512, 210), (512, 268), CRIMSON_BRIGHT, 5)
        frames.append(img)
    return save_gif(filename, frames)


def render_single_arm_db_row():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.52)
        img, draw = make_base_frame("Single-Arm DB Row", phase, "Flat spine · Pull dumbbell to hip pocket · Zero twist", u, tens)

        floor_y = 390
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Flat bench
        draw.rectangle([180, 268, 490, 290], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(205, 290), (205, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(465, 290), (465, floor_y)], fill=STEEL_MID, width=8)

        # Lifter braced on bench (facing left)
        shoulder = (310, 200)
        hip = (448, 212)
        # Support hand & knee on bench
        draw_limb(draw, shoulder, (250, 268), 15, BODY_DIM)
        draw_limb(draw, hip, (428, 268), 18, BODY_DIM)
        draw_limb(draw, (428, 268), (478, 268), 15, BODY_DIM)
        # Planted outside leg
        draw_limb(draw, hip, (485, 300), 18, BODY)
        draw_limb(draw, (485, 300), (508, floor_y - 6), 15, BODY)

        # Torso with lat highlight
        lat_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 32, lat_col, outline_joint=False)
        draw_head(draw, (268, 184), 20)

        # Rowing arm sweeping toward hip
        hand = (lerp(312, 412, p), lerp(346, 250, p))
        elbow = solve_ik_2d(shoulder, hand, 76, 74, flip=-1)
        draw_limb(draw, shoulder, elbow, 17, BODY)
        draw_limb(draw, elbow, hand, 15, BODY)
        draw_dumbbell(draw, hand, angle_deg=12, scale=1.2)

        draw_arrow(draw, (326, 336), (398, 264), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("single-arm-db-row.gif", frames)


def render_dragon_flag():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        # Slow eccentric focus
        p, phase, tens = rep_wave(u, 0.28, 0.44)
        phase_lbl = "LIFT" if phase == "DRIVE" else ("LOCK" if phase == "HOLD" else "SLOW LOWER")
        img, draw = make_base_frame("Dragon Flag / Hollow", phase_lbl, "Rigid straight body · Zero hip sag · Slow negative", u, tens)

        floor_y = 390
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Bench
        draw.rectangle([160, 310, 560, 334], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(195, 334), (195, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(525, 334), (525, floor_y)], fill=STEEL_MID, width=8)

        # Anchor shoulders & hands gripping bench behind head
        shoulder = (252, 298)
        draw_head(draw, (214, 294), 19)
        draw_limb(draw, shoulder, (182, 314), 14, BODY_DIM)

        # Body lever angle: 12 deg (bottom hover) to 72 deg (top)
        ang = -lerp(12, 72, p)
        hip = pt_from(shoulder, 118, ang)
        knee = pt_from(hip, 92, ang)
        foot = pt_from(knee, 86, ang)

        core_col = blend_color(BODY, CRIMSON, 0.45 + 0.55 * (1.0 - p))
        draw_limb(draw, shoulder, hip, 26, core_col, outline_joint=False)
        draw_limb(draw, hip, knee, 20, BODY)
        draw_limb(draw, knee, foot, 16, BODY)

        draw_arrow(draw, (530, 145), (555, 255), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("dragon-flag.gif", frames)


def render_hanging_leg_raise():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.52)
        img, draw = make_base_frame("Hanging Leg Raise", phase, "Dead hang · Curl pelvis up · Zero swinging", u, tens)

        bar_y = 92
        draw.line([(230, bar_y), (530, bar_y)], fill=STEEL_LIGHT, width=10)
        hand = (360, bar_y)
        shoulder = (360, 178)
        hip = (360 + lerp(0, 14, p), 268 - lerp(0, 10, p))

        draw_limb(draw, hand, shoulder, 16, BODY)
        draw_head(draw, (348, 164), 19)
        core_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 26, core_col, outline_joint=False)

        # Legs sweeping from vertical down (90 deg) up to horizontal/above (-25 deg)
        leg_ang = lerp(90, -22, p)
        knee = pt_from(hip, 82, leg_ang)
        foot = pt_from(knee, 78, leg_ang + lerp(0, 12, p))
        draw_limb(draw, hip, knee, 19, BODY)
        draw_limb(draw, knee, foot, 15, BODY)

        draw_arrow(draw, (465, 360), (500, 230), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("hanging-leg-raise.gif", frames)


def render_forearm_armor():
    frames = []
    N = 72  # 4.5s at 16fps so both panels are super easy to follow
    font_sub = load_font(17, bold=True)
    font_tiny = load_font(15, bold=False)

    for i in range(N):
        u = i / N
        s = math.sin(2 * math.pi * u)  # -1 -> +1 -> -1
        tens = 0.35 + 0.65 * abs(s)
        phase = "TWIST & TILT"
        img, draw = make_base_frame(
            "6-Degree Forearm (DB Levers)",
            phase,
            "Hold ONE end of a light DB like a hammer · Forearm pinned flat",
            u,
            tens,
        )

        # Center divider separating Panel 1 (Front View Twist) & Panel 2 (Side View Tilt)
        mid_x = W // 2
        draw.line([(mid_x, 66), (mid_x, H - 64)], fill=BORDER, width=2)

        # Panel headers
        draw.text((24, 70), "1. PRONATE / SUPINATE (FRONT VIEW)", fill=CRIMSON_BRIGHT, font=font_sub)
        draw.text((mid_x + 22, 70), "2. RADIAL / ULNAR TILT (SIDE VIEW)", fill=CRIMSON_BRIGHT, font=font_sub)

        # ===================================================================
        # LEFT PANEL: FRONT-ON VIEW LOOKING DOWN FOREARM (HAMMER TWIST)
        # ===================================================================
        cx1, cy1 = 190, 294
        # Bench / thigh support under wrist
        draw.rectangle([76, cy1 + 26, 304, cy1 + 54], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.text((130, cy1 + 60), "FOREARM PINNED", fill=TEXT_SEC, font=font_tiny)

        # Rotation arc guide above fist (-75 deg to +75 deg)
        draw.arc([cx1 - 124, cy1 - 124, cx1 + 124, cy1 + 124], 195, 345, fill=STEEL_MID, width=3)
        # Curved direction indicator labels
        draw.text((42, 168), "PALM", fill=TEXT_SEC, font=font_tiny)
        draw.text((42, 186), "DOWN", fill=TEXT_SEC, font=font_tiny)
        draw.text((294, 168), "PALM", fill=TEXT_SEC, font=font_tiny)
        draw.text((294, 186), "UP", fill=TEXT_SEC, font=font_tiny)

        # End-loaded DB handle sticking UP out of fist, rotating like a windshield wiper
        twist_ang = s * 74  # -74 deg left (pronate) to +74 deg right (supinate)
        top_bell = pt_from((cx1, cy1), 112, -90 + twist_ang)
        bot_cap = pt_from((cx1, cy1), 28, 90 + twist_ang)
        draw.line([bot_cap, top_bell], fill=STEEL_LIGHT, width=10)

        # Top heavy dumbbell head (big crimson bell) vs small bottom cap
        rad1 = math.radians(-90 + twist_ang)
        px1, py1 = -math.sin(rad1) * 26, math.cos(rad1) * 26
        draw.line([(top_bell[0] - px1, top_bell[1] - py1), (top_bell[0] + px1, top_bell[1] + py1)], fill=CRIMSON_BRIGHT, width=22)
        # Small bottom bell (showing you hold the bottom end!)
        px1s, py1s = -math.sin(rad1) * 14, math.cos(rad1) * 14
        draw.line([(bot_cap[0] - px1s, bot_cap[1] - py1s), (bot_cap[0] + px1s, bot_cap[1] + py1s)], fill=STEEL_MID, width=12)

        # Front-on fist gripping bottom of handle + thumb notch showing roll
        fist_col = blend_color(BODY, CRIMSON, 0.2 + 0.45 * abs(s))
        draw.ellipse([cx1 - 26, cy1 - 26, cx1 + 26, cy1 + 26], fill=fist_col, outline=JOINT, width=3)
        # Knuckle stripe rotating with hand so twist is unmistakable
        k1 = pt_from((cx1, cy1), 18, twist_ang)
        k2 = pt_from((cx1, cy1), 18, twist_ang + 180)
        draw.line([k1, k2], fill=JOINT, width=5)

        twist_lbl = "PRONATE (IN)" if s < -0.2 else ("SUPINATE (OUT)" if s > 0.2 else "NEUTRAL")
        draw.text((126, 112), twist_lbl, fill=TEXT_PRI, font=font_sub)

        # ===================================================================
        # RIGHT PANEL: SIDE VIEW OF FOREARM ON BENCH (HAMMER CHOP UP/DOWN)
        # ===================================================================
        elbow_x, wrist_x, arm_y = mid_x + 48, mid_x + 196, 286
        # Bench pad under forearm
        draw.rectangle([mid_x + 30, arm_y + 20, wrist_x + 10, arm_y + 52], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.text((mid_x + 56, arm_y + 58), "ELBOW & ARM FLAT", fill=TEXT_SEC, font=font_tiny)

        # Forearm resting horizontally (muscles highlight crimson on upward tilt)
        tilt_p = 0.5 + 0.5 * s  # 0 (down) -> 1 (up)
        forearm_col = blend_color(BODY, CRIMSON, 0.25 + 0.65 * tilt_p)
        draw_limb(draw, (elbow_x, arm_y), (wrist_x, arm_y), 32, forearm_col, outline_joint=False)

        # Lever dumbbell extending FORWARD out of fist, tilting UP (-52 deg) <-> DOWN (+28 deg)
        lever_ang = lerp(28, -54, tilt_p)
        wrist_pt = (wrist_x, arm_y)
        front_bell = pt_from(wrist_pt, 118, lever_ang)
        rear_cap = pt_from(wrist_pt, 24, lever_ang + 180)

        # Vertical hammer chop arc guide
        draw.arc([wrist_x - 128, arm_y - 128, wrist_x + 128, arm_y + 128], 300, 38, fill=STEEL_MID, width=3)
        draw.line([rear_cap, front_bell], fill=STEEL_LIGHT, width=10)

        # Big heavy front bell + small rear end
        rad2 = math.radians(lever_ang)
        px2, py2 = -math.sin(rad2) * 26, math.cos(rad2) * 26
        draw.line([(front_bell[0] - px2, front_bell[1] - py2), (front_bell[0] + px2, front_bell[1] + py2)], fill=CRIMSON_BRIGHT, width=22)
        px2s, py2s = -math.sin(rad2) * 13, math.cos(rad2) * 13
        draw.line([(rear_cap[0] - px2s, rear_cap[1] - py2s), (rear_cap[0] + px2s, rear_cap[1] + py2s)], fill=STEEL_MID, width=12)

        # Fist gripping near rear end (thumb on top)
        draw.ellipse([wrist_x - 22, arm_y - 22, wrist_x + 22, arm_y + 22], fill=BODY, outline=JOINT, width=3)

        # Clear Up/Down motion arrow on far right
        if s >= 0:
            draw_arrow(draw, (W - 34, 290), (W - 34, 188), CRIMSON_BRIGHT, 4)
        else:
            draw_arrow(draw, (W - 34, 188), (W - 34, 290), STEEL_LIGHT, 4)

        tilt_lbl = "TILT UP (RADIAL)" if tilt_p > 0.6 else ("LOWER SLOWLY" if tilt_p < 0.4 else "WRIST ONLY")
        draw.text((mid_x + 88, 112), tilt_lbl, fill=TEXT_PRI, font=font_sub)

        frames.append(img)
    return save_gif("forearm-armor.gif", frames)


def render_incline_db_bench():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.52)
        img, draw = make_base_frame("Incline DB Bench Press", phase, "30 deg incline · Elbows tucked 45 deg · Vertical forearms", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # 30 deg incline bench
        seat_l, seat_r = (365, 320), (470, 320)
        back_top = (242, 232)
        draw.line([back_top, seat_l], fill=STEEL_MID, width=16)
        draw.line([seat_l, seat_r], fill=STEEL_MID, width=16)
        draw.line([(295, 274), (295, floor_y)], fill=STEEL_DARK, width=10)
        draw.line([(445, 320), (445, floor_y)], fill=STEEL_DARK, width=10)

        shoulder = (290, 236)
        hip = (394, 304)
        knee = (488, 306)
        foot = (496, floor_y - 6)

        pec_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 30, pec_col, outline_joint=False)
        draw_head(draw, (250, 202), 20)
        draw_limb(draw, hip, knee, 20, BODY_DIM)
        draw_limb(draw, knee, foot, 16, BODY_DIM)

        # Dumbbell travels cleanly from chest level -> straight overhead lockout with elbow BELOW hand (flip=1)
        hand = (lerp(334, 308, p), lerp(218, 114, p))
        elbow = solve_ik_2d(shoulder, hand, 64, 62, flip=1)
        draw_limb(draw, shoulder, elbow, 17, BODY)
        draw_limb(draw, elbow, hand, 15, BODY)
        draw_dumbbell(draw, hand, angle_deg=0, scale=1.2)

        draw_arrow(draw, (388, 224), (388, 124), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("incline-db-bench.gif", frames)


def render_bulgarian_split_squat():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        # Inverted wave: start standing -> descend -> drive up
        p_raw, phase, tens = rep_wave(u, 0.42, 0.56)
        phase_lbl = "DESCEND" if phase == "DRIVE" else ("BOTTOM" if phase == "HOLD" else "DRIVE UP")
        depth = p_raw  # 0=top, 1=bottom
        img, draw = make_base_frame("Bulgarian Split Squat", phase_lbl, "High-step climber power · Knee tracks toes · Drive tall", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Rear bench
        draw.rectangle([165, 308, 290, 330], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(185, 330), (185, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(270, 330), (270, floor_y)], fill=STEEL_MID, width=8)

        front_foot = (496, floor_y - 6)
        rear_foot = (255, 304)
        hip = (lerp(395, 385, depth), lerp(220, 296, depth))
        shoulder = (hip[0] + lerp(12, 26, depth), hip[1] - lerp(96, 86, depth))

        # Rear leg (knee drops cleanly DOWN toward floor: flip=-1)
        rear_knee = solve_ik_2d(hip, rear_foot, 82, 78, flip=-1)
        draw_limb(draw, hip, rear_knee, 18, BODY_DIM)
        draw_limb(draw, rear_knee, rear_foot, 15, BODY_DIM)

        # Front working leg highlighted crimson
        quad_col = blend_color(BODY, CRIMSON, tens)
        front_knee = solve_ik_2d(hip, front_foot, 88, 86, flip=-1)
        draw_limb(draw, hip, front_knee, 22, quad_col)
        draw_limb(draw, front_knee, front_foot, 17, BODY)

        # Torso + DBs hanging straight
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0] + 6, shoulder[1] - 28), 20)
        hand = (shoulder[0] + 4, shoulder[1] + 114)
        draw_limb(draw, shoulder, hand, 15, BODY)
        draw_dumbbell(draw, hand, angle_deg=0, scale=1.15)

        draw_arrow(draw, (578, 305), (578, 215), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("bulgarian-split-squat.gif", frames)


def render_hamstring_curl():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.56)
        img, draw = make_base_frame("Hamstring Curl (Heel-Hook)", phase, "1s peak squeeze · Builds violent heel-hook pull power", u, tens)

        floor_y = 390
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Lying leg curl bench
        draw.line([(160, 296), (360, 268), (470, 296)], fill=STEEL_MID, width=16)
        draw.line([(200, 294), (200, floor_y)], fill=STEEL_DARK, width=10)
        draw.line([(450, 294), (450, floor_y)], fill=STEEL_DARK, width=10)

        shoulder = (224, 266)
        hip = (360, 250)
        knee = (464, 276)
        # Lower leg curling from 12 deg down up to -108 deg (toward glutes)
        shin_ang = lerp(12, -108, p)
        ankle = pt_from(knee, 96, shin_ang)

        ham_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (184, 252), 19)
        draw_limb(draw, shoulder, (186, 306), 14, BODY_DIM)
        draw_limb(draw, hip, knee, 24, ham_col)
        draw_limb(draw, knee, ankle, 17, BODY)

        # Roller pad + lever arm
        draw.line([knee, ankle], fill=STEEL_LIGHT, width=6)
        draw.ellipse([ankle[0] - 15, ankle[1] - 15, ankle[0] + 15, ankle[1] + 15], fill=CRIMSON, outline=TEXT_PRI, width=3)

        draw.arc([knee[0] - 116, knee[1] - 116, knee[0] + 116, knee[1] + 116], 255, 360, fill=CRIMSON_BRIGHT, width=3)
        frames.append(img)
    return save_gif("hamstring-curl.gif", frames)


def render_face_pulls():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.56)
        img, draw = make_base_frame("Cable Face Pull", phase, "Pull rope to temples · Thumbs rotate back · Squeeze rear delts", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Cable tower on left
        draw.rectangle([120, 96, 162, floor_y], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        pulley = (162, 168)
        draw.ellipse([pulley[0] - 10, pulley[1] - 10, pulley[0] + 10, pulley[1] + 10], fill=STEEL_LIGHT)

        # Standing braced athlete on right
        foot_f, foot_b = (425, floor_y - 6), (510, floor_y - 6)
        hip = (462, 258)
        shoulder = (474, 164)
        draw_limb(draw, hip, (445, 326), 18, BODY_DIM)
        draw_limb(draw, (445, 326), foot_f, 15, BODY_DIM)
        draw_limb(draw, hip, (492, 326), 18, BODY_DIM)
        draw_limb(draw, (492, 326), foot_b, 15, BODY_DIM)

        delt_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw.ellipse([shoulder[0] - 20, shoulder[1] - 16, shoulder[0] + 20, shoulder[1] + 16], fill=delt_col)
        draw_head(draw, (466, 134), 20)

        # Textbook face pull: straight arms forward -> elbow pulls BEHIND shoulder + forearm rotates UP (external rotation)
        elbow = (lerp(410, 528, p), lerp(168, 160, p))
        hand = (lerp(346, 496, p), lerp(168, 124, p))
        draw.line([pulley, hand], fill=CRIMSON, width=5)
        draw_limb(draw, shoulder, elbow, 17, BODY)
        draw_limb(draw, elbow, hand, 15, BODY)

        draw_arrow(draw, (318, 134), (416, 134), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("face-pulls.gif", frames)


def render_external_rotation():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.56)
        img, draw = make_base_frame("Banded External Rotation", phase, "Elbow locked 90 deg at ribs · Rotate forearm out smoothly", u, tens)

        # Anchor post left
        draw.rectangle([120, 100, 156, 392], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        anchor = (156, 252)

        # Front-view upper torso
        cx = 430
        draw.polygon([(cx - 54, 172), (cx + 54, 172), (cx + 38, 340), (cx - 38, 340)], fill=BODY_DIM)
        draw_head(draw, (cx, 136), 24)

        shoulder = (cx + 54, 184)
        elbow = (cx + 58, 266)
        cuff_col = blend_color(BODY, CRIMSON, tens)
        draw.ellipse([shoulder[0] - 20, shoulder[1] - 18, shoulder[0] + 20, shoulder[1] + 18], fill=cuff_col)
        draw_limb(draw, shoulder, elbow, 18, BODY)

        # Forearm pivoting across torso -> outward
        hand = (lerp(cx - 10, cx + 136, p), lerp(264, 248, p))
        draw.line([anchor, hand], fill=CRIMSON_BRIGHT, width=6)
        draw_limb(draw, elbow, hand, 16, BODY)

        draw_arrow(draw, (cx + 15, 296), (cx + 125, 296), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("external-rotation.gif", frames)


def render_reverse_wrist_curl():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.56)
        img, draw = make_base_frame("Reverse Wrist Curl + Splay", phase, "Extensor antagonist armor · Slow wrist lift · Full control", u, tens)

        # Bench pad
        draw.rectangle([150, 276, 440, 326], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        ext_col = blend_color(BODY, CRIMSON, tens)
        # Forearm resting palm-down
        draw_limb(draw, (175, 252), (425, 252), 34, ext_col, outline_joint=False)

        # Hand extending upward from -35 deg down to +45 deg up
        hand_ang = lerp(35, -45, p)
        knuckle = pt_from((425, 252), 78, hand_ang)
        draw_limb(draw, (425, 252), knuckle, 22, BODY)
        draw_dumbbell(draw, knuckle, angle_deg=hand_ang + 90, scale=1.25)

        draw_arrow(draw, (545, 290), (545, 190), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("reverse-wrist-curl.gif", frames)


def render_hip_90_90():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        s = math.sin(2 * math.pi * u)
        tens = abs(s)
        phase = "ROTATE LEFT" if s < -0.15 else ("ROTATE RIGHT" if s > 0.15 else "OPEN")
        img, draw = make_base_frame("90/90 Hip Switches", phase, "Tall chest · Drive knees smoothly side-to-side · Unlock high steps", u, tens)

        floor_y = 376
        draw.line([(90, floor_y), (670, floor_y)], fill=FLOOR, width=4)
        cx = 380
        pelvis = (cx, 312)
        hip_col = blend_color(BODY, CRIMSON, 0.35 + 0.65 * tens)

        # Seated torso (front view)
        draw.polygon([(cx - 42, 184), (cx + 42, 184), (cx + 34, 312), (cx - 34, 312)], fill=BODY_DIM)
        draw.ellipse([cx - 42, 290, cx + 42, 336], fill=hip_col)
        draw_head(draw, (cx, 148), 23)

        # Two planted feet, knees windshield-wipering left/right
        l_foot = (cx - 95, floor_y - 8)
        r_foot = (cx + 95, floor_y - 8)
        l_knee = (cx - 95 + s * 78, 272 + abs(s) * 44)
        r_knee = (cx + 95 + s * 78, 272 + abs(s) * 44)

        draw_limb(draw, (cx - 26, 312), l_knee, 22, BODY)
        draw_limb(draw, l_knee, l_foot, 17, BODY)
        draw_limb(draw, (cx + 26, 312), r_knee, 22, BODY)
        draw_limb(draw, r_knee, r_foot, 17, BODY)

        draw.arc([cx - 170, 232, cx + 170, 340], 200, 340, fill=CRIMSON_BRIGHT, width=3)
        frames.append(img)
    return save_gif("hip-90-90.gif", frames)


def render_thoracic_open_book():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.38, 0.58)
        phase_lbl = "OPEN" if phase != "CONTROL" else "RETURN"
        img, draw = make_base_frame("Thoracic Open Books", phase_lbl, "Pin knees together · Sweep top arm open · Breathe at end range", u, tens)

        floor_y = 376
        draw.line([(80, floor_y), (680, floor_y)], fill=FLOOR, width=4)
        # Side-lying figure viewed slightly angled
        hip = (420, 324)
        shoulder = (340, 296)
        draw_limb(draw, hip, (520, 292), 20, BODY_DIM)
        draw_limb(draw, (520, 292), (558, 356), 16, BODY_DIM)

        tspine_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 32, tspine_col, outline_joint=False)
        draw_head(draw, (302, 286), 20)

        # Bottom arm planted forward
        draw_limb(draw, shoulder, (465, 340), 14, BODY_DIM)
        # Top arm opening smoothly in a 165 deg overhead arc
        ang = lerp(18, -158, p)
        hand = pt_from(shoulder, 134, ang)
        draw_limb(draw, shoulder, hand, 16, BODY)

        draw.arc([shoulder[0] - 144, shoulder[1] - 144, shoulder[0] + 144, shoulder[1] + 144], 200, 365, fill=CRIMSON_BRIGHT, width=3)
        frames.append(img)
    return save_gif("thoracic-open-book.gif", frames)


def render_shoulder_dislocates():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.42, 0.54)
        phase_lbl = "PASS OVER" if phase != "CONTROL" else "RETURN"
        img, draw = make_base_frame("Banded Shoulder Dislocates", phase_lbl, "Arms straight · Wide grip on band · Smooth arc front-to-back", u, tens)

        floor_y = 398
        draw.line([(90, floor_y), (670, floor_y)], fill=FLOOR, width=4)
        # Side profile standing athlete
        cx = 380
        shoulder = (cx, 190)
        hip = (cx, 288)
        draw_limb(draw, hip, (cx, floor_y - 6), 20, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (cx, 156), 20)

        delt_col = blend_color(BODY, CRIMSON, tens)
        draw.ellipse([shoulder[0] - 18, shoulder[1] - 18, shoulder[0] + 18, shoulder[1] + 18], fill=delt_col)

        # Straight arm sweeping from front hip (+65 deg) overhead (-90 deg) to rear glute (-240 deg)
        ang = lerp(65, -240, p)
        hand = pt_from(shoulder, 106, ang)
        draw_limb(draw, shoulder, hand, 16, BODY)
        draw.ellipse([hand[0] - 10, hand[1] - 10, hand[0] + 10, hand[1] + 10], fill=CRIMSON_BRIGHT)
        draw.arc([shoulder[0] - 114, shoulder[1] - 114, shoulder[0] + 114, shoulder[1] + 114], 125, 425, fill=STEEL_MID, width=3)
        frames.append(img)
    return save_gif("shoulder-dislocates.gif", frames)


def render_wrist_circles():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        ang = 2 * math.pi * u
        tens = 0.5 + 0.5 * math.sin(ang)
        phase = "FLEX / EXTEND" if math.sin(ang) > 0 else "ROTATE"
        img, draw = make_base_frame("Wrist 6-Degree & Glides", phase, "Lubricate sheath · Full slow wrist circles · Gentle finger glide", u, tens)

        wrist = (370, 260)
        forearm_col = blend_color(BODY, CRIMSON, 0.35 + 0.55 * tens)
        draw_limb(draw, (170, 260), wrist, 34, forearm_col, outline_joint=False)

        # Smooth circular wrist orbit + gentle finger curl
        hx = wrist[0] + 76 + math.cos(ang) * 26
        hy = wrist[1] + math.sin(ang) * 44
        draw_limb(draw, wrist, (hx, hy), 22, BODY)
        tip_ang = math.sin(ang) * 45
        tip = pt_from((hx, hy), 52, tip_ang)
        draw_limb(draw, (hx, hy), tip, 14, BODY)

        draw.ellipse([wrist[0] + 46, wrist[1] - 50, wrist[0] + 106, wrist[1] + 50], outline=CRIMSON_BRIGHT, width=3)
        frames.append(img)
    return save_gif("wrist-circles.gif", frames)


def render_incline_walk():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        # 2 full stride cycles per 4s loop
        cyc = 4 * math.pi * u
        tens = 0.5 + 0.5 * abs(math.sin(cyc))
        img, draw = make_base_frame("Zone 2 Incline Walk", "12% GRADE", "Nasal breathing · 130–145 bpm · Hands off rails", u, tens)

        # 12% inclined treadmill belt
        b1, b2 = (140, 368), (580, 294)
        draw.line([b1, b2], fill=STEEL_MID, width=18)
        draw.line([(540, 300), (578, 152)], fill=STEEL_DARK, width=12)
        draw.line([(536, 160), (595, 148)], fill=STEEL_LIGHT, width=10)

        # Animated belt tread ticks
        for k in range(6):
            frac = ((k / 6.0) - (u * 2.5)) % 1.0
            tx = lerp(b1[0], b2[0], frac)
            ty = lerp(b1[1], b2[1], frac)
            draw.ellipse([tx - 4, ty - 4, tx + 4, ty + 4], fill=CRIMSON)

        bob = abs(math.sin(cyc)) * 8
        hip = (368, 232 - bob)
        shoulder = (382, 144 - bob)
        draw_limb(draw, shoulder, hip, 26, BODY, outline_joint=False)
        draw_head(draw, (388, 114 - bob), 19)

        # Striding legs
        for idx, phase_off in enumerate((0.0, math.pi)):
            s = math.sin(cyc + phase_off)
            c = math.cos(cyc + phase_off)
            fx = 368 + s * 64
            fy = lerp(b1[1], b2[1], (fx - b1[0]) / (b2[0] - b1[0])) - 10 - max(0, c) * 24
            col = blend_color(BODY, CRIMSON, 0.65) if idx == 0 else BODY_DIM
            knee = solve_ik_2d(hip, (fx, fy), 62, 60, flip=-1)
            draw_limb(draw, hip, knee, 18, col)
            draw_limb(draw, knee, (fx, fy), 15, col)

        # Swinging arm
        arm_s = math.sin(cyc + math.pi)
        elbow = pt_from(shoulder, 48, 90 + arm_s * 34)
        hand = pt_from(elbow, 44, 30 + arm_s * 24)
        draw_limb(draw, shoulder, elbow, 14, BODY)
        draw_limb(draw, elbow, hand, 12, BODY)

        frames.append(img)
    return save_gif("incline-walk.gif", frames)


def render_rowing_machine():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.48)
        phase_lbl = "LEG DRIVE" if (phase == "DRIVE" and p < 0.6) else ("PULL" if phase == "DRIVE" else ("FINISH" if phase == "HOLD" else "RECOVER"))
        img, draw = make_base_frame("Concept2 Rower", phase_lbl, "Legs -> Lean Back -> Pull to ribs · Reverse on recovery", u, tens)

        floor_y = 388
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Rower flywheel & rail on left
        fly = (168, 286)
        draw.ellipse([fly[0] - 50, fly[1] - 50, fly[0] + 50, fly[1] + 50], fill=STEEL_DARK, outline=STEEL_LIGHT, width=6)
        draw.line([(216, 326), (620, 326)], fill=STEEL_MID, width=10)
        draw.line([(168, 336), (168, floor_y)], fill=STEEL_DARK, width=10)
        draw.line([(590, 326), (590, floor_y)], fill=STEEL_DARK, width=10)
        foot_plate = (264, 318)
        chain_exit = (212, 260)

        # Proper Concept2 stroke phasing:
        # 1) Legs extend first (0.0 -> 0.65)
        leg_p = min(1.0, p / 0.65)
        # 2) Torso rocks forward (-114 deg at catch) -> leaning back (-68 deg at finish)
        lean_p = max(0.0, min(1.0, (p - 0.30) / 0.55))
        # 3) Arms pull handle to ribs last (0.55 -> 1.0)
        arm_p = max(0.0, min(1.0, (p - 0.50) / 0.50))

        hip = (lerp(340, 492, leg_p), 296)
        # Seat block sliding on rail
        draw.rectangle([hip[0] - 22, 314, hip[0] + 22, 326], fill=STEEL_LIGHT)

        torso_ang = lerp(-114, -68, lean_p)
        shoulder = pt_from(hip, 102, torso_ang)

        chain_col = blend_color(BODY, CRIMSON, tens)
        # Knee bends UP toward chest at catch (flip=1), flattens cleanly at finish
        knee = solve_ik_2d(hip, foot_plate, 86, 84, flip=1)
        draw_limb(draw, hip, knee, 20, chain_col)
        draw_limb(draw, knee, foot_plate, 16, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, chain_col, outline_joint=False)
        draw_head(draw, pt_from(shoulder, 28, torso_ang), 19)

        # Straight arm reach at catch -> elbows pull cleanly BEHIND ribs at finish
        hand_straight = (shoulder[0] - 96, shoulder[1] + 54)
        hand_finish = (shoulder[0] - 28, shoulder[1] + 54)
        hand = (lerp(hand_straight[0], hand_finish[0], arm_p), lerp(hand_straight[1], hand_finish[1], arm_p))

        elbow_straight = (shoulder[0] - 48, shoulder[1] + 28)
        elbow_finish = (shoulder[0] + 36, shoulder[1] + 58)
        elbow = (lerp(elbow_straight[0], elbow_finish[0], arm_p), lerp(elbow_straight[1], elbow_finish[1], arm_p))

        draw.line([chain_exit, hand], fill=CRIMSON_BRIGHT, width=5)
        draw_limb(draw, shoulder, elbow, 16, BODY)
        draw_limb(draw, elbow, hand, 14, BODY)

        frames.append(img)
    return save_gif("rowing-machine.gif", frames)


def render_weighted_dips():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.50)
        phase_lbl = "LOWER" if phase == "DRIVE" else ("90 DEG" if phase == "HOLD" else "PRESS")
        img, draw = make_base_frame("Parallel Bar Dips", phase_lbl, "Slight forward lean · Hit 90 deg elbows · Press to lockout", u, tens)

        bar_y = 266
        draw.line([(250, bar_y), (510, bar_y)], fill=STEEL_LIGHT, width=10)
        draw.line([(270, bar_y), (270, 410)], fill=STEEL_DARK, width=8)
        draw.line([(490, bar_y), (490, 410)], fill=STEEL_DARK, width=8)

        hand = (380, bar_y)
        shoulder = (394, lerp(164, 232, p))
        hip = (368, shoulder[1] + 92)
        elbow = solve_ik_2d(shoulder, hand, 62, 60, flip=1)

        tri_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 28, tri_col, outline_joint=False)
        draw_head(draw, (shoulder[0] + 12, shoulder[1] - 26), 20)
        draw_limb(draw, shoulder, elbow, 17, tri_col)
        draw_limb(draw, elbow, hand, 15, BODY)
        draw_limb(draw, hip, (358, hip[1] + 74), 19, BODY_DIM)
        draw_limb(draw, (358, hip[1] + 74), (328, hip[1] + 106), 15, BODY_DIM)

        frames.append(img)
    return save_gif("weighted-dips.gif", frames)


def render_rdl():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.42, 0.56)
        phase_lbl = "HINGE" if phase == "DRIVE" else ("STRETCH" if phase == "HOLD" else "LOCKOUT")
        img, draw = make_base_frame("Romanian Deadlift (RDL)", phase_lbl, "Push hips back · Flat spine · Soft knees · Heel-hook power", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        foot = (396, floor_y - 6)
        knee = (lerp(398, 408, p), 310)
        hip = (lerp(392, 336, p), lerp(230, 246, p))
        torso_ang = lerp(-88, -14, p)
        shoulder = pt_from(hip, 108, torso_ang)

        post_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, hip, knee, 22, post_col)
        draw_limb(draw, knee, foot, 17, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, post_col, outline_joint=False)
        draw_head(draw, pt_from(shoulder, 28, torso_ang), 19)

        # Arms hanging straight vertically with bar/DB close to shins
        hand = (shoulder[0], shoulder[1] + 114)
        draw_limb(draw, shoulder, hand, 15, BODY)
        draw_barbell_plate(draw, hand, 22)

        draw_arrow(draw, (365, 224), (295, 224), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("rdl.gif", frames)


def render_overhead_press():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.52)
        img, draw = make_base_frame("Overhead Press", phase, "Hollow braced core · Press straight overhead · Stack ribs", u, tens)

        floor_y = 396
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        cx = 380
        hip = (cx, 266)
        shoulder = (cx, 174)
        draw_limb(draw, hip, (cx, floor_y - 6), 20, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (cx, 144), 19)

        delt_col = blend_color(BODY, CRIMSON, tens)
        draw.ellipse([shoulder[0] - 18, shoulder[1] - 16, shoulder[0] + 18, shoulder[1] + 16], fill=delt_col)

        hand = (lerp(cx + 18, cx + 4, p), lerp(164, 78, p))
        elbow = solve_ik_2d(shoulder, hand, 54, 52, flip=-1)
        draw_limb(draw, shoulder, elbow, 16, delt_col)
        draw_limb(draw, elbow, hand, 14, BODY)
        draw_barbell_plate(draw, hand, 18)

        draw_arrow(draw, (458, 176), (458, 86), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("overhead-press.gif", frames)


def render_farmers_carry():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        cyc = 4 * math.pi * u  # 2 smooth loaded stride cycles per 4s loop
        tens = 0.65 + 0.35 * abs(math.sin(cyc))
        img, draw = make_base_frame("Farmer's Carry", "MARCH", "Pack scaps down · Tall braced core · Crush round handles", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Moving floor ground markers to convey forward march
        for k in range(7):
            fx = 80 + (((k / 7.0) - u * 2.0) % 1.0) * 600
            draw.line([(fx, floor_y + 2), (fx + 22, floor_y + 2)], fill=CRIMSON_DIM, width=4)

        bob = abs(math.sin(cyc)) * 6
        cx = 380
        hip = (cx, 252 - bob)
        shoulder = (cx + 4, 158 - bob)

        # Striding legs
        for idx, phase_off in enumerate((0.0, math.pi)):
            s = math.sin(cyc + phase_off)
            c = math.cos(cyc + phase_off)
            foot_x = cx + s * 62
            foot_y = floor_y - 6 - max(0.0, c) * 20
            col = BODY if idx == 0 else BODY_DIM
            knee = solve_ik_2d(hip, (foot_x, foot_y), 74, 72, flip=-1)
            draw_limb(draw, hip, knee, 19, col)
            draw_limb(draw, knee, (foot_x, foot_y), 16, col)

        # Braced torso + glowing upper traps & core
        core_col = blend_color(BODY, CRIMSON, 0.55)
        trap_col = blend_color(BODY, CRIMSON_BRIGHT, tens)
        draw_limb(draw, shoulder, hip, 30, core_col, outline_joint=False)
        draw.ellipse([shoulder[0] - 20, shoulder[1] - 16, shoulder[0] + 20, shoulder[1] + 16], fill=trap_col)
        draw_head(draw, (shoulder[0] + 4, shoulder[1] - 28), 20)

        # Loaded straight arms holding heavy farmer's dumbbells/handles at sides
        hand = (shoulder[0] + 4, shoulder[1] + 114)
        forearm_col = blend_color(BODY, CRIMSON_BRIGHT, tens)
        elbow = (shoulder[0] + 4, shoulder[1] + 58)
        draw_limb(draw, shoulder, elbow, 17, BODY)
        draw_limb(draw, elbow, hand, 16, forearm_col)
        draw_dumbbell(draw, hand, angle_deg=0, scale=1.45)

        # Forward march vector
        draw_arrow(draw, (486, 175), (566, 175), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("farmers-carry.gif", frames)


def render_lat_pulldown():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.54)
        img, draw = make_base_frame("Lat Pulldown", phase, "Drive elbows to ribs · Pull bar to upper chest · 1s squeeze", u, tens)

        floor_y = 396
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Lat pulldown tower & thigh pad
        draw.line([(380, 74), (380, 108)], fill=STEEL_MID, width=6)
        draw.rectangle([332, 312, 428, 334], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(380, 334), (380, floor_y)], fill=STEEL_DARK, width=10)

        cx = 380
        shoulder_y = 216
        hip_y = 304
        # Bar pulling from overhead (108) down to upper chest (208)
        bar_y = lerp(108, 206, p)
        draw.line([(380, 74), (380, bar_y)], fill=CRIMSON, width=4)
        draw.line([(cx - 110, bar_y), (cx + 110, bar_y)], fill=STEEL_LIGHT, width=9)

        ls, rs = (cx - 38, shoulder_y), (cx + 38, shoulder_y)
        lh, rh = (cx - 94, bar_y), (cx + 94, bar_y)
        le = solve_ik_2d(ls, lh, 62, 60, flip=-1)
        re = solve_ik_2d(rs, rh, 62, 60, flip=1)

        lat_col = blend_color(BODY, CRIMSON, tens)
        draw.polygon([(cx - 42, shoulder_y), (cx + 42, shoulder_y), (cx + 26, hip_y), (cx - 26, hip_y)], fill=lat_col)
        draw.polygon([(cx - 28, shoulder_y + 4), (cx + 28, shoulder_y + 4), (cx + 20, hip_y), (cx - 20, hip_y)], fill=BODY)
        draw_head(draw, (cx, shoulder_y - 26), 20)

        draw_limb(draw, ls, le, 16, BODY)
        draw_limb(draw, le, lh, 14, BODY)
        draw_limb(draw, rs, re, 16, BODY)
        draw_limb(draw, re, rh, 14, BODY)

        # Seated legs
        draw_limb(draw, (cx - 20, hip_y), (cx - 26, floor_y - 6), 18, BODY_DIM)
        draw_limb(draw, (cx + 20, hip_y), (cx + 26, floor_y - 6), 18, BODY_DIM)

        draw_arrow(draw, (236, 134), (236, 204), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("lat-pulldown.gif", frames)


def render_cable_scap_pull():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.32, 0.60)
        img, draw = make_base_frame("Cable Scap Pulldown", phase, "Arms locked straight · Depress shoulder blades · 2s hold", u, tens)

        floor_y = 396
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        cx = 380
        bar_y = lerp(104, 138, p)
        shoulder_y = lerp(220, 240, p)
        hip_y = 336

        draw.line([(cx, 74), (cx, bar_y)], fill=CRIMSON, width=4)
        draw.line([(cx - 98, bar_y), (cx + 98, bar_y)], fill=STEEL_LIGHT, width=9)

        lh, rh = (cx - 74, bar_y), (cx + 74, bar_y)
        ls, rs = (cx - 46, shoulder_y), (cx + 46, shoulder_y)
        draw_limb(draw, ls, lh, 17, BODY)
        draw_limb(draw, rs, rh, 17, BODY)

        draw.polygon([(cx - 48, shoulder_y), (cx + 48, shoulder_y), (cx + 30, hip_y), (cx - 30, hip_y)], fill=BODY)
        scap_col = blend_color(STEEL_MID, CRIMSON_BRIGHT, tens)
        shift = lerp(0, 10, p)
        draw.polygon([(cx - 34 + shift, shoulder_y + 14), (cx - 12 + shift, shoulder_y + 20), (cx - 22 + shift, shoulder_y + 56)], fill=scap_col)
        draw.polygon([(cx + 34 - shift, shoulder_y + 14), (cx + 12 - shift, shoulder_y + 20), (cx + 22 - shift, shoulder_y + 56)], fill=scap_col)
        draw_head(draw, (cx, shoulder_y - 26), 21)

        draw_arrow(draw, (244, 198), (244, 256), CRIMSON_BRIGHT, 5)
        draw_arrow(draw, (516, 198), (516, 256), CRIMSON_BRIGHT, 5)
        frames.append(img)
    return save_gif("cable-scap-pull.gif", frames)


def render_dead_bug():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        s = math.sin(2 * math.pi * u)
        ext = abs(s)
        phase = "EXTEND L/R" if s > 0.15 else ("EXTEND R/L" if s < -0.15 else "BRACE")
        img, draw = make_base_frame("Dead Bug (Core Brace)", phase, "Glue lower back to floor · Slow opposite arm & leg reach", u, 0.35 + 0.65 * ext)

        floor_y = 358
        draw.line([(80, floor_y), (680, floor_y)], fill=FLOOR, width=5)
        # Exercise mat
        draw.rectangle([140, floor_y - 10, 620, floor_y], fill=STEEL_DARK, outline=STEEL_MID, width=2)

        shoulder = (292, floor_y - 24)
        hip = (420, floor_y - 24)
        core_col = blend_color(BODY, CRIMSON, 0.35 + 0.65 * ext)
        draw_limb(draw, shoulder, hip, 28, core_col, outline_joint=False)
        draw_head(draw, (248, floor_y - 28), 20)

        # Two alternating sides
        side_a = max(0.0, s)
        side_b = max(0.0, -s)

        # Back arm + back leg (dim)
        arm_b_ang = lerp(-90, -172, side_b)
        draw_limb(draw, shoulder, pt_from(shoulder, 98, arm_b_ang), 14, BODY_DIM)
        knee_b = (hip[0] + lerp(10, 86, side_b), hip[1] - lerp(76, 18, side_b))
        foot_b = (knee_b[0] + lerp(70, 78, side_b), knee_b[1] - lerp(4, -6, side_b))
        draw_limb(draw, hip, knee_b, 17, BODY_DIM)
        draw_limb(draw, knee_b, foot_b, 14, BODY_DIM)

        # Front arm + front leg (bright)
        arm_a_ang = lerp(-90, -172, side_a)
        draw_limb(draw, shoulder, pt_from(shoulder, 98, arm_a_ang), 16, BODY)
        knee_a = (hip[0] + lerp(10, 86, side_a), hip[1] - lerp(76, 18, side_a))
        foot_a = (knee_a[0] + lerp(70, 78, side_a), knee_a[1] - lerp(4, -6, side_a))
        draw_limb(draw, hip, knee_a, 19, BODY)
        draw_limb(draw, knee_a, foot_a, 15, BODY)

        draw_arrow(draw, (220, 260), (165, 292), CRIMSON_BRIGHT, 4)
        draw_arrow(draw, (535, 250), (602, 294), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("dead-bug.gif", frames)


def render_lying_knee_tuck():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.56)
        img, draw = make_base_frame("Bent-Knee Core Tucks", phase, "Curl tailbone off bench · Pull knees to chest · Zero momentum", u, tens)

        floor_y = 390
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Flat bench
        draw.rectangle([160, 312, 540, 336], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(195, 336), (195, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(505, 336), (505, floor_y)], fill=STEEL_MID, width=8)

        shoulder = (258, 296)
        hip = (390 - lerp(0, 12, p), 296 - lerp(0, 18, p))
        core_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 28, core_col, outline_joint=False)
        draw_head(draw, (216, 292), 19)
        draw_limb(draw, shoulder, (182, 316), 14, BODY_DIM)

        # Bent knees tucking smoothly toward chest
        thigh_ang = lerp(8, -118, p)
        knee = pt_from(hip, 84, thigh_ang)
        foot = pt_from(knee, 74, thigh_ang + lerp(42, 108, p))
        draw_limb(draw, hip, knee, 20, BODY)
        draw_limb(draw, knee, foot, 16, BODY)

        draw_arrow(draw, (485, 292), (370, 198), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("lying-knee-tuck.gif", frames)


def render_incline_pushup():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p_raw, phase, tens = rep_wave(u, 0.38, 0.54)
        phase_lbl = "LOWER" if phase == "DRIVE" else ("CHEST PAD" if phase == "HOLD" else "PRESS")
        img, draw = make_base_frame("Incline Push-Up", phase_lbl, "Straight plank line · Elbows 45 deg · Chest to bench edge", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Bench on right
        draw.rectangle([450, 270, 610, 294], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(472, 294), (472, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(588, 294), (588, floor_y)], fill=STEEL_MID, width=8)

        foot = (176, floor_y - 6)
        hand = (474, 268)
        # Rigid body angle pivots around foot: top (-36 deg) -> bottom (-20 deg)
        body_ang = -lerp(36, 21, p_raw)
        hip = pt_from(foot, 152, body_ang)
        shoulder = pt_from(hip, 134, body_ang)
        elbow = solve_ik_2d(shoulder, hand, 58, 56, flip=1)

        pec_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, foot, hip, 19, BODY_DIM)
        draw_limb(draw, hip, shoulder, 28, pec_col, outline_joint=False)
        draw_head(draw, pt_from(shoulder, 28, body_ang), 19)
        draw_limb(draw, shoulder, elbow, 17, pec_col)
        draw_limb(draw, elbow, hand, 15, BODY)

        draw_arrow(draw, (420, 150), (446, 214), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("incline-pushup.gif", frames)


def render_goblet_split_squat():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        depth, phase, tens = rep_wave(u, 0.42, 0.56)
        phase_lbl = "LOWER" if phase == "DRIVE" else ("BOTTOM" if phase == "HOLD" else "DRIVE UP")
        img, draw = make_base_frame("Goblet Split Squat", phase_lbl, "Both feet planted on floor · Hold weight at chest · Tall torso", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)

        front_foot = (486, floor_y - 6)
        rear_foot = (276, floor_y - 6)
        hip = (386, lerp(224, 302, depth))
        shoulder = (hip[0] + 6, hip[1] - 94)

        rear_knee = solve_ik_2d(hip, rear_foot, 86, 82, flip=-1)
        draw_limb(draw, hip, rear_knee, 18, BODY_DIM)
        draw_limb(draw, rear_knee, rear_foot, 15, BODY_DIM)

        quad_col = blend_color(BODY, CRIMSON, tens)
        front_knee = solve_ik_2d(hip, front_foot, 88, 86, flip=-1)
        draw_limb(draw, hip, front_knee, 22, quad_col)
        draw_limb(draw, front_knee, front_foot, 17, BODY)

        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0] + 4, shoulder[1] - 28), 20)

        # Goblet dumbbell cradled high at chest
        hand = (shoulder[0] + 34, shoulder[1] + 24)
        elbow = (shoulder[0] + 16, shoulder[1] + 48)
        draw_limb(draw, shoulder, elbow, 15, BODY)
        draw_limb(draw, elbow, hand, 14, BODY)
        draw_dumbbell(draw, hand, angle_deg=90, scale=1.15)

        draw_arrow(draw, (568, 306), (568, 214), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("goblet-split-squat.gif", frames)


def render_bench_dips():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        depth, phase, tens = rep_wave(u, 0.38, 0.52)
        phase_lbl = "LOWER" if phase == "DRIVE" else ("90 DEG" if phase == "HOLD" else "PRESS")
        img, draw = make_base_frame("Bench Dips (Beginner)", phase_lbl, "Knees bent on floor · Hips skim bench · Press to lockout", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Bench on left
        draw.rectangle([160, 274, 330, 298], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(182, 298), (182, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(308, 298), (308, floor_y)], fill=STEEL_MID, width=8)

        hand = (324, 272)
        shoulder = (356, lerp(194, 248, depth))
        hip = (368, shoulder[1] + 74)
        knee = (454, hip[1] + 6)
        foot = (470, floor_y - 6)
        elbow = solve_ik_2d(shoulder, hand, 52, 50, flip=1)

        tri_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, hip, knee, 20, BODY_DIM)
        draw_limb(draw, knee, foot, 16, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0] + 6, shoulder[1] - 26), 19)
        draw_limb(draw, shoulder, elbow, 17, tri_col)
        draw_limb(draw, elbow, hand, 15, BODY)

        draw_arrow(draw, (426, 260), (426, 186), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("bench-dips.gif", frames)


def render_pancake_stretch():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.38, 0.62)
        phase_lbl = "HINGE" if phase == "DRIVE" else ("HOLD 30S" if phase == "HOLD" else "BREATHE")
        img, draw = make_base_frame("1. Pancake Stretch", phase_lbl, "Wide straddle · Flat lower back · Hinge chest forward · 2x30s", u, tens)

        floor_y = 376
        draw.line([(80, floor_y), (680, floor_y)], fill=FLOOR, width=4)
        cx = 380
        pelvis = (cx, 336)

        # Wide straddle legs viewed from front-angle
        adductor_col = blend_color(BODY, CRIMSON, tens)
        l_foot = (146, floor_y - 8)
        r_foot = (614, floor_y - 8)
        draw_limb(draw, (cx - 24, 338), l_foot, 22, adductor_col)
        draw_limb(draw, (cx + 24, 338), r_foot, 22, adductor_col)

        # Torso hinging forward toward floor (foreshortens cleanly downward)
        shoulder_y = lerp(220, 294, p)
        draw.polygon([(cx - 38, shoulder_y), (cx + 38, shoulder_y), (cx + 28, 338), (cx - 28, 338)], fill=BODY)
        draw_head(draw, (cx, shoulder_y - 24 + lerp(0, 12, p)), 20)

        # Arms reaching smoothly forward on floor
        hand_y = lerp(330, 368, p)
        draw_limb(draw, (cx - 34, shoulder_y + 6), (cx - 54, hand_y), 14, BODY_DIM)
        draw_limb(draw, (cx + 34, shoulder_y + 6), (cx + 54, hand_y), 14, BODY_DIM)

        draw_arrow(draw, (cx, 174), (cx, 250), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("pancake-stretch.gif", frames)


def render_figure_4_stretch():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.64)
        phase_lbl = "PULL IN" if phase == "DRIVE" else ("HOLD 30S" if phase == "HOLD" else "RELAX")
        img, draw = make_base_frame("2. Figure 4 Stretch", phase_lbl, "Ankle across opposite knee · Pull thigh gently to chest · 2x30s", u, tens)

        floor_y = 372
        draw.line([(80, floor_y), (680, floor_y)], fill=FLOOR, width=4)
        draw.rectangle([130, floor_y - 10, 630, floor_y], fill=STEEL_DARK, outline=STEEL_MID, width=2)

        shoulder = (254, floor_y - 24)
        hip = (394, floor_y - 24)
        glute_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw.ellipse([hip[0] - 24, hip[1] - 22, hip[0] + 24, hip[1] + 22], fill=glute_col)
        draw_head(draw, (206, floor_y - 28), 20)

        # Support leg bent & pulling smoothly toward chest
        knee_base = (hip[0] + lerp(92, 26, p), hip[1] - lerp(72, 92, p))
        foot_base = (knee_base[0] + 68, knee_base[1] + 44)
        draw_limb(draw, hip, knee_base, 20, BODY_DIM)
        draw_limb(draw, knee_base, foot_base, 16, BODY_DIM)

        # Crossed Figure-4 leg (ankle resting on opposite knee, glute glowing crimson)
        knee_top = (hip[0] + lerp(68, 12, p), hip[1] - lerp(38, 62, p))
        draw_limb(draw, hip, knee_top, 22, glute_col)
        draw_limb(draw, knee_top, knee_base, 16, BODY)

        # Arms reaching behind support thigh
        draw_limb(draw, shoulder, (knee_base[0] - 10, knee_base[1] + 18), 14, BODY)
        draw_arrow(draw, (512, 224), (424, 224), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("figure-4-stretch.gif", frames)


def render_hip_flexor_stretch():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.64)
        phase_lbl = "TUCK & SHIFT" if phase == "DRIVE" else ("HOLD 30S" if phase == "HOLD" else "EASE")
        img, draw = make_base_frame("3. Hip Flexor Stretch", phase_lbl, "Squeeze rear glute · Tuck pelvis · Shift hips gently forward · 2x30s", u, tens)

        floor_y = 388
        draw.line([(70, floor_y), (690, floor_y)], fill=FLOOR, width=4)

        rear_knee = (284, floor_y - 10)
        rear_foot = (182, floor_y - 8)
        front_foot = (512, floor_y - 6)

        hip = (lerp(336, 396, p), lerp(276, 286, p))
        shoulder = (hip[0] - 4, hip[1] - 96)
        front_knee = solve_ik_2d(hip, front_foot, 88, 84, flip=-1)

        flex_col = blend_color(BODY, CRIMSON, tens)
        # Rear kneeling leg (hip flexor highlighted crimson)
        draw_limb(draw, hip, rear_knee, 22, flex_col)
        draw_limb(draw, rear_knee, rear_foot, 16, BODY_DIM)
        # Front lunge leg
        draw_limb(draw, hip, front_knee, 20, BODY)
        draw_limb(draw, front_knee, front_foot, 16, BODY)

        # Tall upright torso + overhead reach for deeper psoas stretch
        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0], shoulder[1] - 28), 20)
        draw_limb(draw, shoulder, (shoulder[0] - 8, shoulder[1] - 84), 14, BODY_DIM)

        draw_arrow(draw, (320, 260), (410, 260), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("hip-flexor-stretch.gif", frames)


def render_chest_stretch():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.64)
        phase_lbl = "OPEN CHEST" if phase == "DRIVE" else ("HOLD 30S" if phase == "HOLD" else "EASE")
        img, draw = make_base_frame("4. Chest Stretch", phase_lbl, "Forearm planted on wall/rack · Gently rotate chest away · 2x30s", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Wall / squat rack upright on left
        draw.rectangle([168, 92, 204, floor_y], fill=STEEL_DARK, outline=STEEL_MID, width=3)

        cx = lerp(332, 376, p)
        shoulder = (cx, 186)
        hip = (cx - 6, 280)
        pec_col = blend_color(BODY, CRIMSON, tens)

        # Staggered standing legs
        draw_limb(draw, hip, (cx + 28, floor_y - 6), 19, BODY_DIM)
        draw_limb(draw, hip, (cx - 28, floor_y - 6), 19, BODY_DIM)

        # Torso leaning / opening smoothly forward away from wall arm
        draw_limb(draw, shoulder, hip, 30, pec_col, outline_joint=False)
        draw_head(draw, (cx + 6, 152), 20)

        # Arm anchored back against rack/wall at 90 deg
        elbow = (218, 188)
        hand = (204, 128)
        draw_limb(draw, shoulder, elbow, 17, BODY)
        draw_limb(draw, elbow, hand, 15, BODY)

        draw_arrow(draw, (420, 206), (510, 206), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("chest-stretch.gif", frames)


def render_lat_stretch():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.36, 0.64)
        phase_lbl = "SINK CHEST" if phase == "DRIVE" else ("HOLD 30S" if phase == "HOLD" else "RISE")
        img, draw = make_base_frame("5. Lat Stretch (Bench)", phase_lbl, "Elbows on bench · Sit hips back · Sink chest to floor · 2x30s", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)
        # Flat bench on left
        draw.rectangle([118, 250, 286, 274], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(140, 274), (140, floor_y)], fill=STEEL_MID, width=8)
        draw.line([(264, 274), (264, floor_y)], fill=STEEL_MID, width=8)

        # Kneeling athlete sinking chest down between straight/bent arms
        knee = (486, floor_y - 10)
        foot = (584, floor_y - 8)
        hip = (lerp(478, 520, p), lerp(258, 288, p))
        shoulder = (lerp(368, 362, p), lerp(236, 294, p))
        elbow = (264, 248)
        hand = (232, 198)

        lat_col = blend_color(BODY, CRIMSON, tens)
        draw_limb(draw, hip, knee, 20, BODY_DIM)
        draw_limb(draw, knee, foot, 16, BODY_DIM)
        draw_limb(draw, shoulder, hip, 28, lat_col, outline_joint=False)
        draw_head(draw, (shoulder[0] - 22, shoulder[1] + 18), 19)
        draw_limb(draw, shoulder, elbow, 17, lat_col)
        draw_limb(draw, elbow, hand, 15, BODY)

        draw_arrow(draw, (365, 168), (365, 242), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("lat-stretch.gif", frames)


def render_cardio_bike():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        cyc = 4 * math.pi * u  # 2 smooth pedal rotations per 4s loop
        tens = 0.45 + 0.55 * abs(math.sin(cyc))
        img, draw = make_base_frame("Cardio Bike (Zone 2)", "80-95 RPM", "Neutral spine · Slight knee bend at bottom · Steady cadence", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)

        # Stationary bike frame, flywheel, saddle & handlebars
        crank = (370, 322)
        flywheel = (510, 316)
        saddle = (302, 246)
        bars = (488, 198)
        draw.line([(260, floor_y - 4), (540, floor_y - 4)], fill=STEEL_DARK, width=10)
        draw.ellipse([flywheel[0] - 46, flywheel[1] - 46, flywheel[0] + 46, flywheel[1] + 46], fill=STEEL_DARK, outline=STEEL_LIGHT, width=6)
        # Spinning flywheel spoke
        sp_ang = cyc * 1.5
        draw.line([flywheel, (flywheel[0] + 40 * math.cos(sp_ang), flywheel[1] + 40 * math.sin(sp_ang))], fill=CRIMSON, width=5)
        draw.line([saddle, crank], fill=STEEL_MID, width=8)
        draw.line([crank, flywheel], fill=STEEL_MID, width=8)
        draw.line([(488, floor_y - 6), bars], fill=STEEL_MID, width=8)
        draw.line([(280, 246), (322, 246)], fill=STEEL_LIGHT, width=10)

        hip = (308, 232)
        shoulder = (394, 152)
        # Back leg (dim) & front working leg (crimson highlight)
        for idx, off in enumerate((math.pi, 0.0)):
            fx = crank[0] + 44 * math.cos(cyc + off)
            fy = crank[1] + 44 * math.sin(cyc + off)
            col = blend_color(BODY, CRIMSON, 0.55 + 0.35 * max(0, math.sin(cyc + off))) if idx == 1 else BODY_DIM
            knee = solve_ik_2d(hip, (fx, fy), 76, 74, flip=-1)
            draw_limb(draw, hip, knee, 19, col)
            draw_limb(draw, knee, (fx, fy), 15, col)
            draw.line([crank, (fx, fy)], fill=STEEL_LIGHT, width=5)

        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (414, 126), 19)
        draw_limb(draw, shoulder, (444, 184), 15, BODY)
        draw_limb(draw, (444, 184), bars, 14, BODY)

        frames.append(img)
    return save_gif("cardio-bike.gif", frames)


def render_elliptical():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        cyc = 4 * math.pi * u  # 2 smooth elliptical glides per 4s loop
        tens = 0.5 + 0.5 * abs(math.sin(cyc))
        img, draw = make_base_frame("Elliptical Cross-Trainer", "GLIDE", "Tall posture · Push/pull handles · Low-impact aerobic engine", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)

        # Elliptical rear flywheel & front upright mast
        draw.line([(180, floor_y - 4), (570, floor_y - 4)], fill=STEEL_DARK, width=10)
        draw.ellipse([215, 314, 295, 390], fill=STEEL_DARK, outline=STEEL_LIGHT, width=5)
        draw.line([(500, floor_y - 6), (528, 170)], fill=STEEL_MID, width=10)

        bob = abs(math.sin(cyc)) * 6
        hip = (374, 240 - bob)
        shoulder = (388, 148 - bob)

        # Gliding elliptical pedals & moving arm poles
        for idx, off in enumerate((math.pi, 0.0)):
            s = math.sin(cyc + off)
            c = math.cos(cyc + off)
            fx = 374 + s * 68
            fy = 352 + c * 22
            col = blend_color(BODY, CRIMSON, 0.55) if idx == 1 else BODY_DIM
            knee = solve_ik_2d(hip, (fx, fy), 72, 70, flip=-1)
            draw_limb(draw, hip, knee, 18, col)
            draw_limb(draw, knee, (fx, fy), 15, col)
            draw.line([(fx - 22, fy + 6), (fx + 22, fy + 6)], fill=STEEL_LIGHT, width=7)

        draw_limb(draw, shoulder, hip, 28, BODY, outline_joint=False)
        draw_head(draw, (396, 118 - bob), 19)

        # Moving front handle pole synced opposite front leg
        arm_s = math.sin(cyc + math.pi)
        handle_top = (476 + arm_s * 38, 180)
        draw.line([(508, 300), handle_top], fill=CRIMSON_BRIGHT, width=7)
        elbow = solve_ik_2d(shoulder, handle_top, 56, 54, flip=1)
        draw_limb(draw, shoulder, elbow, 15, BODY)
        draw_limb(draw, elbow, handle_top, 13, BODY)

        frames.append(img)
    return save_gif("elliptical.gif", frames)


def render_curved_treadmill():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        cyc = 4 * math.pi * u  # 2 athletic running strides per 4s loop
        tens = 0.55 + 0.45 * abs(math.sin(cyc))
        img, draw = make_base_frame("Curved Treadmill Run", "MIDFOOT RUN", "Step forward to speed up · Midfoot strike · Drive arms tall", u, tens)

        floor_y = 392
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=4)

        # Signature curved non-motorized treadmill deck (concave U-curve)
        curve_pts = []
        for k in range(17):
            t = k / 16.0
            x = lerp(170, 565, t)
            # Shallow concave parabola lowest at center x=368
            y = 368 - 44 * ((2 * t - 1) ** 2)
            curve_pts.append((x, y))
        draw.line(curve_pts, fill=STEEL_MID, width=16)

        # Animated rubber slats moving backward along curve
        for k in range(8):
            frac = ((k / 8.0) - u * 3.0) % 1.0
            sx = lerp(176, 558, frac)
            sy = 368 - 44 * ((2 * frac - 1) ** 2)
            draw.ellipse([sx - 4, sy - 4, sx + 4, sy + 4], fill=CRIMSON)

        # Curved side handrail frame
        draw.line([(536, 332), (568, 154)], fill=STEEL_DARK, width=10)
        draw.line([(486, 178), (574, 150)], fill=STEEL_LIGHT, width=8)

        # Forward athletic running lean
        bob = abs(math.sin(cyc)) * 12
        hip = (376, 224 - bob)
        shoulder = (398, 136 - bob)

        for idx, off in enumerate((math.pi, 0.0)):
            s = math.sin(cyc + off)
            c = math.cos(cyc + off)
            fx = 376 + s * 78
            deck_t = max(0.0, min(1.0, (fx - 170) / 395.0))
            deck_y = 368 - 44 * ((2 * deck_t - 1) ** 2) - 10
            lift = max(0.0, c) * 44
            fy = deck_y - lift
            col = blend_color(BODY, CRIMSON, 0.7) if idx == 1 else BODY_DIM
            knee = solve_ik_2d(hip, (fx, fy), 68, 66, flip=-1)
            draw_limb(draw, hip, knee, 19, col)
            draw_limb(draw, knee, (fx, fy), 15, col)

        draw_limb(draw, shoulder, hip, 26, BODY, outline_joint=False)
        draw_head(draw, (408, 108 - bob), 19)

        # Athletic 90 deg running arm pump
        arm_s = math.sin(cyc + math.pi)
        elbow = pt_from(shoulder, 46, 95 + arm_s * 42)
        hand = pt_from(elbow, 42, 12 + arm_s * 34)
        draw_limb(draw, shoulder, elbow, 14, BODY)
        draw_limb(draw, elbow, hand, 12, BODY)

        draw_arrow(draw, (452, 114), (528, 114), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("curved-treadmill.gif", frames)


def render_hip_thrust():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.34, 0.56)
        phase_lbl = "DRIVE" if phase == "DRIVE" else ("SQUEEZE" if phase == "HOLD" else "LOWER")
        img, draw = make_base_frame(
            "Barbell / Machine Hip Thrust",
            phase_lbl,
            "Chin tucked · Vertical shins · Full glute lockout",
            u,
            tens,
        )

        floor_y = 394
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=5)

        # Bench behind upper back
        draw.rectangle([128, 266, 294, 294], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(154, 294), (154, floor_y)], fill=STEEL_MID, width=10)
        draw.line([(272, 294), (272, floor_y)], fill=STEEL_MID, width=10)
        draw.line([(154, 356), (272, 356)], fill=STEEL_MID, width=6)

        # Upper back braced at bench edge; torso hinges to flat tabletop at lockout
        shoulder = (lerp(282, 292, p), lerp(274, 258, p))
        torso_ang = lerp(46.0, 0.0, p)
        hip = pt_from(shoulder, 134, torso_ang)

        # Foot planted flat so shins are vertical (90 deg knee) at top lockout
        foot = (552, floor_y - 10)
        k_a = solve_ik_2d(hip, foot, 126, 124, flip=-1)
        k_b = solve_ik_2d(hip, foot, 126, 124, flip=1)
        knee = k_a if k_a[1] < k_b[1] else k_b

        glute_col = blend_color(BODY, CRIMSON, 0.25 + 0.75 * tens)

        # Back leg (subtle depth)
        knee_b = (knee[0] + 10, knee[1] - 4)
        foot_b = (foot[0] + 10, foot[1])
        draw_limb(draw, hip, knee_b, 20, BODY_DIM)
        draw_limb(draw, knee_b, foot_b, 16, BODY_DIM)

        # Torso + Glute highlight zone
        draw_limb(draw, shoulder, hip, 30, BODY, outline_joint=False)
        draw.ellipse([hip[0] - 18, hip[1] - 18, hip[0] + 18, hip[1] + 18], fill=glute_col)

        # Front thigh (glute/hamstring activation tint) & vertical shin
        draw_limb(draw, hip, knee, 22, glute_col)
        draw_limb(draw, knee, foot, 17, BODY)
        draw.line([(foot[0] - 8, floor_y - 4), (foot[0] + 30, floor_y - 4)], fill=BODY, width=10)

        # Head with chin tucked (eyes looking forward, no neck hyperextension)
        head_ang = lerp(torso_ang - 146.0, -158.0, p)
        head_pos = pt_from(shoulder, 38, head_ang)
        draw_head(draw, head_pos, 20)

        # Arm stabilizing barbell across hips (always bends gently upward/outward)
        bar_pos = (hip[0] + 6, hip[1] - 14)
        e_a = solve_ik_2d(shoulder, bar_pos, 72, 72, flip=-1)
        e_b = solve_ik_2d(shoulder, bar_pos, 72, 72, flip=1)
        elbow = e_a if e_a[1] < e_b[1] else e_b
        draw_limb(draw, shoulder, elbow, 14, BODY)
        draw_limb(draw, elbow, bar_pos, 13, BODY)

        # Barbell pad + crimson bumper plate across hip crease
        bx, by = int(bar_pos[0]), int(bar_pos[1])
        draw.ellipse([bx - 38, by - 38, bx + 38, by + 38], fill=STEEL_DARK, outline=CRIMSON, width=7)
        draw.ellipse([bx - 22, by - 22, bx + 22, by + 22], fill=STEEL_MID, outline=BODY_DIM, width=3)
        draw.ellipse([bx - 8, by - 8, bx + 8, by + 8], fill=BODY)

        # Upward drive vector arrow above hips
        draw_arrow(draw, (bx + 2, by - 92), (bx + 2, by - 140), CRIMSON_BRIGHT, 5)
        frames.append(img)
    return save_gif("hip-thrust.gif", frames)


def render_twist_stance():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        # Smooth sink into low twist stance -> hold isometric torque -> slight reset
        p, phase, tens = rep_wave(u, 0.30, 0.72)
        phase_lbl = "TWIST" if phase == "DRIVE" else ("HOLD" if phase == "HOLD" else "RESET")
        img, draw = make_base_frame(
            "Twist Stance (Tendon Hold)",
            phase_lbl,
            "Feet planted · Rotate hips & chest · Active leg tension",
            u,
            tens,
        )

        floor_y = 402
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=5)

        # Planted feet (staggered cross-stance: rear foot crossed behind front foot)
        front_foot = (412, floor_y - 8)
        rear_foot = (316, floor_y - 12)  # ball of rear foot planted behind

        # Hips sink low and shift slightly forward over planted front leg as torso twists
        hip = (lerp(362, 376, p), lerp(258, 306, p))
        shoulder = (lerp(362, 390, p), lerp(152, 206, p))

        # Rear leg (dim, tucked behind front calf in classic twist stance / Xie Bu)
        rk_a = solve_ik_2d(hip, rear_foot, 92, 92, flip=1)
        rk_b = solve_ik_2d(hip, rear_foot, 92, 92, flip=-1)
        rear_knee = rk_a if rk_a[0] > rk_b[0] else rk_b
        draw_limb(draw, hip, rear_knee, 19, BODY_DIM)
        draw_limb(draw, rear_knee, rear_foot, 15, BODY_DIM)
        draw.line([(rear_foot[0] - 12, floor_y - 5), (rear_foot[0] + 18, floor_y - 5)], fill=BODY_DIM, width=9)

        # Front loaded leg (crimson tendon activation across quad -> knee -> Achilles)
        fk_a = solve_ik_2d(hip, front_foot, 96, 96, flip=1)
        fk_b = solve_ik_2d(hip, front_foot, 96, 96, flip=-1)
        front_knee = fk_a if fk_a[0] > fk_b[0] else fk_b

        tendon_col = blend_color(BODY, CRIMSON, 0.25 + 0.75 * tens)
        draw_limb(draw, hip, front_knee, 22, tendon_col)
        draw_limb(draw, front_knee, front_foot, 17, tendon_col)
        # Planted flat front foot
        draw.line([(front_foot[0] - 10, floor_y - 4), (front_foot[0] + 28, floor_y - 4)], fill=BODY, width=10)

        # Highlight patellar & Achilles tendon rings during isometric torque hold
        if tens > 0.25:
            fkx, fky = int(front_knee[0]), int(front_knee[1])
            fax, fay = int(front_foot[0]), int(front_foot[1])
            draw.ellipse([fkx - 16, fky - 16, fkx + 16, fky + 16], outline=CRIMSON_BRIGHT, width=3)
            draw.ellipse([fax - 12, fay - 12, fax + 12, fay + 12], outline=CRIMSON_BRIGHT, width=3)

        # Upright rotated torso (twist hips + chest toward right)
        draw_limb(draw, hip, shoulder, 30, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0] + lerp(2, 10, p), shoulder[1] - 32), 20)

        # Rotated arms showing clear chest twist (lead arm sweeps right, trail arm crosses front)
        lead_hand = (shoulder[0] + lerp(48, 92, p), shoulder[1] + lerp(16, -6, p))
        trail_hand = (shoulder[0] - lerp(44, 62, p), shoulder[1] + lerp(24, 18, p))
        draw_limb(draw, shoulder, trail_hand, 13, BODY_DIM)
        draw_limb(draw, shoulder, lead_hand, 14, BODY)

        # Curved rotational torque indicator around hips/knees
        arc_y = int(hip[1] - 18)
        draw.arc([294, arc_y - 18, 466, arc_y + 22], start=10, end=170, fill=CRIMSON_BRIGHT, width=4)
        draw_arrow(draw, (452, arc_y + 4), (476, arc_y - 4), CRIMSON_BRIGHT, 4)

        frames.append(img)
    return save_gif("twist-stance.gif", frames)


def render_copenhagen_plank():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        p, phase, tens = rep_wave(u, 0.30, 0.72)
        phase_lbl = "LIFT" if phase == "DRIVE" else ("HOLD" if phase == "HOLD" else "LOWER")
        img, draw = make_base_frame(
            "Copenhagen Adductor Plank",
            phase_lbl,
            "Top inner foot on bench · Stack hips tall · Squeeze adductor",
            u,
            tens,
        )

        floor_y = 396
        draw.line([(60, floor_y), (700, floor_y)], fill=FLOOR, width=5)

        # Flat bench supporting top leg on the right
        draw.rectangle([458, 266, 638, 294], fill=STEEL_DARK, outline=STEEL_MID, width=3)
        draw.line([(484, 294), (484, floor_y)], fill=STEEL_MID, width=10)
        draw.line([(612, 294), (612, floor_y)], fill=STEEL_MID, width=10)

        # Bottom forearm & elbow planted on floor
        elbow = (188, floor_y - 14)
        wrist = (246, floor_y - 14)
        shoulder = (192, lerp(276, 264, p))
        hip = (356, lerp(304, 260, p))
        top_ankle = (526, 256)

        # Bottom hovering leg tucked cleanly beneath the bench
        bot_knee = (426, lerp(352, 314, p))
        bot_foot = (492, lerp(356, 316, p))
        draw_limb(draw, hip, bot_knee, 18, BODY_DIM)
        draw_limb(draw, bot_knee, bot_foot, 15, BODY_DIM)

        # Supporting bottom arm (vertical humerus + flat forearm)
        draw_limb(draw, shoulder, elbow, 16, BODY)
        draw_limb(draw, elbow, wrist, 14, BODY)

        # Straight side-plank torso + head
        adductor_col = blend_color(BODY, CRIMSON, 0.3 + 0.7 * tens)
        draw_limb(draw, shoulder, hip, 30, BODY, outline_joint=False)
        draw_head(draw, (shoulder[0] - 46, shoulder[1] - 8), 20)

        # Top loaded leg anchored on top of bench (crimson adductor glow!)
        top_knee = ((hip[0] + top_ankle[0]) * 0.5, (hip[1] + top_ankle[1]) * 0.5 - 2)
        draw_limb(draw, hip, top_knee, 21, adductor_col)
        draw_limb(draw, top_knee, top_ankle, 16, BODY)
        draw.line([(top_ankle[0] - 6, 256), (top_ankle[0] + 18, 240)], fill=BODY, width=9)

        # Top arm braced on hip for balance
        top_elbow = (shoulder[0] + 62, shoulder[1] - 46)
        draw_limb(draw, shoulder, top_elbow, 13, BODY)
        draw_limb(draw, top_elbow, (hip[0] - 18, hip[1] - 12), 12, BODY)

        # Upward hip-stack vector arrow
        draw_arrow(draw, (356, 368), (356, 322), CRIMSON_BRIGHT, 5)
        frames.append(img)
    return save_gif("copenhagen-plank.gif", frames)


def render_dead_hang():
    frames = []
    N = 64
    for i in range(N):
        u = i / N
        # Gentle passive -> active shoulder decompression breathing cycle
        p, phase, tens = rep_wave(u, 0.35, 0.65)
        phase_lbl = "DECOMPRESS" if phase == "DRIVE" else ("HOLD" if phase == "HOLD" else "SETTLE")
        img, draw = make_base_frame(
            "Timed Dead Hang (Tendon)",
            phase_lbl,
            "Locked elbows · Full grip wrap · Relaxed long lats & shoulders",
            u,
            0.45 + 0.55 * tens,
        )

        # Pull-up bar & uprights
        bar_y = 108
        draw.line([(160, bar_y), (600, bar_y)], fill=STEEL_LIGHT, width=9)
        draw.line([(178, bar_y), (178, 412)], fill=STEEL_MID, width=8)
        draw.line([(582, bar_y), (582, 412)], fill=STEEL_MID, width=8)

        # Hands gripping shoulder-width overhand
        l_hand = (324, bar_y)
        r_hand = (436, bar_y)

        # Subtle vertical shoulder decompression sink (12px elongation)
        sink = lerp(0.0, 12.0, p)
        l_sh = (336, 206 + sink)
        r_sh = (424, 206 + sink)
        l_elb = ((l_hand[0] + l_sh[0]) * 0.5, (l_hand[1] + l_sh[1]) * 0.5)
        r_elb = ((r_hand[0] + r_sh[0]) * 0.5, (r_hand[1] + r_sh[1]) * 0.5)

        tendon_col = blend_color(BODY, CRIMSON, 0.35 + 0.65 * tens)

        # Straight arms & forearms glowing crimson (forearm flexors, distal biceps, shoulder capsule)
        draw_limb(draw, l_hand, l_elb, 14, tendon_col)
        draw_limb(draw, l_elb, l_sh, 16, tendon_col)
        draw_limb(draw, r_hand, r_elb, 14, tendon_col)
        draw_limb(draw, r_elb, r_sh, 16, tendon_col)

        # Shoulder capsule highlight rings
        for sx, sy in [l_sh, r_sh]:
            draw.ellipse([sx - 13, sy - 13, sx + 13, sy + 13], outline=CRIMSON_BRIGHT, width=3)

        # Torso & head
        hip_y = 304 + sink
        draw.polygon(
            [(l_sh[0] - 4, l_sh[1]), (r_sh[0] + 4, r_sh[1]), (410, hip_y), (350, hip_y)],
            fill=BODY,
        )
        # Subtle lat stretch highlight along torso sides
        draw.line([(l_sh[0] - 3, l_sh[1] + 6), (351, hip_y - 8)], fill=tendon_col, width=7)
        draw.line([(r_sh[0] + 3, r_sh[1] + 6), (409, hip_y - 8)], fill=tendon_col, width=7)
        draw_head(draw, (380, 174 + sink * 0.7), 20)

        # Clean hollow-body straight legs (staying well above footer!)
        draw_limb(draw, (362, hip_y), (362, 356 + sink * 0.4), 18, BODY)
        draw_limb(draw, (362, 356 + sink * 0.4), (362, 398 + sink * 0.2), 14, BODY)
        draw_limb(draw, (398, hip_y), (398, 356 + sink * 0.4), 18, BODY)
        draw_limb(draw, (398, 356 + sink * 0.4), (398, 398 + sink * 0.2), 14, BODY)

        # Downward traction arrows showing decompression vector
        draw_arrow(draw, (246, 175), (246, 232), CRIMSON_BRIGHT, 4)
        draw_arrow(draw, (514, 175), (514, 232), CRIMSON_BRIGHT, 4)
        frames.append(img)
    return save_gif("dead-hang.gif", frames)


def main():
    jobs = [
        ("pull-ups.gif", render_pull_ups),
        ("dead-hang.gif", render_dead_hang),
        ("lat-pulldown.gif", render_lat_pulldown),
        ("scapular-shrugs.gif", lambda: render_scapular_shrugs("scapular-shrugs.gif", "Scapular Pull-Up Shrug")),
        ("cable-scap-pull.gif", render_cable_scap_pull),
        ("scap-shrugs-warmup.gif", lambda: render_scapular_shrugs("scap-shrugs-warmup.gif", "Dead-Hang Scap Warmup")),
        ("single-arm-db-row.gif", render_single_arm_db_row),
        ("dragon-flag.gif", render_dragon_flag),
        ("dead-bug.gif", render_dead_bug),
        ("hanging-leg-raise.gif", render_hanging_leg_raise),
        ("lying-knee-tuck.gif", render_lying_knee_tuck),
        ("forearm-armor.gif", render_forearm_armor),
        ("farmers-carry.gif", render_farmers_carry),
        ("incline-db-bench.gif", render_incline_db_bench),
        ("incline-pushup.gif", render_incline_pushup),
        ("bulgarian-split-squat.gif", render_bulgarian_split_squat),
        ("goblet-split-squat.gif", render_goblet_split_squat),
        ("hip-thrust.gif", render_hip_thrust),
        ("twist-stance.gif", render_twist_stance),
        ("copenhagen-plank.gif", render_copenhagen_plank),
        ("hamstring-curl.gif", render_hamstring_curl),
        ("face-pulls.gif", render_face_pulls),
        ("external-rotation.gif", render_external_rotation),
        ("reverse-wrist-curl.gif", render_reverse_wrist_curl),
        ("pancake-stretch.gif", render_pancake_stretch),
        ("figure-4-stretch.gif", render_figure_4_stretch),
        ("hip-flexor-stretch.gif", render_hip_flexor_stretch),
        ("chest-stretch.gif", render_chest_stretch),
        ("lat-stretch.gif", render_lat_stretch),
        ("hip-90-90.gif", render_hip_90_90),
        ("thoracic-open-book.gif", render_thoracic_open_book),
        ("shoulder-dislocates.gif", render_shoulder_dislocates),
        ("wrist-circles.gif", render_wrist_circles),
        ("incline-walk.gif", render_incline_walk),
        ("rowing-machine.gif", render_rowing_machine),
        ("cardio-bike.gif", render_cardio_bike),
        ("elliptical.gif", render_elliptical),
        ("curved-treadmill.gif", render_curved_treadmill),
        ("weighted-dips.gif", render_weighted_dips),
        ("bench-dips.gif", render_bench_dips),
        ("rdl.gif", render_rdl),
        ("overhead-press.gif", render_overhead_press),
    ]
    for name, fn in jobs:
        out = fn()
        size_kb = os.path.getsize(out) / 1024.0
        print(f"[OK] {name:<28s} {size_kb:6.1f} KB")
    print(f"Generated {len(jobs)} looping 4.0s form GIFs in {OUT_DIR}")


if __name__ == "__main__":
    main()
