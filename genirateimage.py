#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
generate_cards.py
------------------
سكربت يأخذ:
  1) صورة فريم (قالب) فارغة لبطاقة يو-غي-أوه
  2) ملف JSON يحوي بيانات بطاقة واحدة أو أكثر (نفس الشكل الذي أرسلته)
ويُنتج صورة نهائية بدقة عالية لكل بطاقة، بعد وضع:
  - صورة البطاقة (image_url_cropped) داخل صندوق الصورة
  - اسم البطاقة داخل الشريط العلوي
  - نوع البطاقة (humanReadableCardType) + نص الوصف (desc) داخل الصندوق السفلي
  - ATK / DEF إن وُجدت (بطاقات الوحوش)

الاستخدام:
    python3 genirateimage.py
    python3 genirateimage.py --json cards_ar.json --out output_cards
    python3 genirateimage.py --frame card-frame-link.jpg --json cards_ar.json --out output_cards

المتطلبات:
    pip install pillow requests arabic_reshaper python-bidi --break-system-packages
"""

import argparse
import colorsys
import io
import json
import math
import os
import sys

from typing import Optional

import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

import arabic_reshaper
from arabic_reshaper import ArabicReshaper
from bidi.algorithm import get_display

# مُشكِّل عربي موحّد — أفضل توافق مع خطوط Noto
_AR_RESHAPER = ArabicReshaper({
    "delete_harakat": True,
    "support_ligatures": True,
    "use_unshaped_instead_of_isolated": True,
})

# ----------------------------------------------------------------------------
# مسارات افتراضية بجانب السكربت
# ----------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_FRAME = os.path.join(SCRIPT_DIR, "card-frame-link.jpg")
DEFAULT_JSON = os.path.join(SCRIPT_DIR, "cards_ar.json")
FONT_DIR = os.path.join(SCRIPT_DIR, "fonts")
FONT_REGULAR = os.path.join(FONT_DIR, "IBMPlexSansArabic-Regular.ttf")
FONT_BOLD = os.path.join(FONT_DIR, "IBMPlexSansArabic-Bold.ttf")
FONT_SEMIBOLD = os.path.join(FONT_DIR, "IBMPlexSansArabic-SemiBold.ttf")
# خط العرض لاسم البطاقة (SemiBold أقل ثقلاً من Bold)
FONT_NAME = FONT_SEMIBOLD
FONT_NAME_FALLBACK = FONT_BOLD

# ----------------------------------------------------------------------------
# 1) إحداثيات الصناديق الثلاثة، مقاسة على فريم بحجم أساس 590 × 860 بكسل.
#    عند استخدام فريم بدقة مختلفة، يعاد حساب هذه القيم تلقائياً بالنسبة.
# ----------------------------------------------------------------------------
BASE_SIZE = (590, 860)          # الحجم الذي قِيست عليه الصناديق أدناه
# مقاسة على card-frame-link.jpg
NAME_BOX = (33, 28, 557, 98)    # شريط الاسم العلوي
STAR_BOX = (72, 102, 518, 148)  # صف نجوم المستوى / الرتبة
ART_BOX = (72, 159, 518, 606)   # صندوق صورة البطاقة
DESC_BOX = (46, 647, 544, 808)  # صندوق النوع + الوصف السفلي

# دقة الإخراج النهائية (يتم تكبير الفريم إليها بجودة عالية قبل الرسم عليه)
TARGET_WIDTH = 1500
MAX_LEVEL_STARS = 12
OUTER_MARGIN_BASE = 16  # بكسل على أساس 590 — حافة خارجية بدون إعادة تلوين + تضليل
STAR_IMAGE_PATH = os.path.join(SCRIPT_DIR, "star.png")
_STAR_SRC_CACHE: Optional[Image.Image] = None

# ----------------------------------------------------------------------------
# ألوان الإطار حسب frameType (YGOPRODeck) — وليس Attribute/Race
# ----------------------------------------------------------------------------
FRAME_COLORS = {
    "normal": (242, 205, 72),          # أصفر
    "effect": (230, 120, 40),          # برتقالي
    "ritual": (55, 115, 210),          # أزرق
    "fusion": (150, 70, 185),          # بنفسجي
    "synchro": (225, 225, 230),        # أبيض/فضي
    "xyz": (32, 32, 36),               # أسود
    "link": (30, 75, 165),             # أزرق غامق
    "spell": (28, 145, 75),            # أخضر
    "trap": (190, 45, 115),            # وردي
    "skill": (70, 90, 120),
    "token": (160, 160, 160),
}

# الجزء الأخضر السفلي لبطاقات البندول
PENDULUM_GREEN = (35, 150, 85)

# إطار البندول: (لون علوي من نوع الوحش, متدرج مع الأخضر)
PENDULUM_TOP = {
    "normal_pendulum": "normal",
    "effect_pendulum": "effect",
    "fusion_pendulum": "fusion",
    "synchro_pendulum": "synchro",
    "xyz_pendulum": "xyz",
    "ritual_pendulum": "ritual",
}

# تحويل القيم العربية (بعد الترجمة) إلى مفاتيح frameType الإنجليزية
FRAME_TYPE_FROM_AR = {
    "عادي": "normal",
    "تأثير": "effect",
    "طقسي": "ritual",
    "اندماج": "fusion",
    "تزامن": "synchro",
    "إكسز": "xyz",
    "اكسز": "xyz",
    "ربط": "link",
    "سحر": "spell",
    "فخ": "trap",
    "مهارة": "skill",
    "رمز": "token",
    "عادي_بندول": "normal_pendulum",
    "تأثير_بندول": "effect_pendulum",
    "اندماج_بندول": "fusion_pendulum",
    "تزامن_بندول": "synchro_pendulum",
    "إكسز_بندول": "xyz_pendulum",
    "طقسي_بندول": "ritual_pendulum",
}


def normalize_frame_type(card: dict) -> str:
    """يعتمد على frameType فقط (EN أو AR)."""
    raw = (card.get("frameType") or "").strip()
    if not raw:
        return "effect"
    key = raw.lower().replace(" ", "_")
    if key in FRAME_COLORS or key in PENDULUM_TOP:
        return key
    if raw in FRAME_TYPE_FROM_AR:
        return FRAME_TYPE_FROM_AR[raw]
    if key in FRAME_TYPE_FROM_AR:
        return FRAME_TYPE_FROM_AR[key]
    return key


def _is_recolorable_frame_pixel(r: int, g: int, b: int) -> bool:
    """يلوّن رخام الإطار فقط؛ يترك الأبيض/الرمادي/الذهبي كما هو."""
    mx, mn = max(r, g, b), min(r, g, b)
    if mx - mn < 22:
        return False
    if r > 185 and g > 185 and b > 175:
        return False
    # صندوق الوصف الرمادي الفاتح
    avg = (r + g + b) / 3
    if 145 < avg < 220 and mx - mn < 40:
        return False
    # حدود ذهبية للصناديق
    if r > 105 and g > 70 and b < 95 and r >= g and (r - b) > 35:
        return False
    # رخام الإطار الأزرق الأصلي (ودرجاته)
    return b >= r - 15 and b >= g - 25


def _colorize_pixels(frame: Image.Image, target_rgb: tuple) -> Image.Image:
    """إعادة تلوين بكسلات الإطار مع الحفاظ على الإضاءة/النسيج."""
    th, ts, tv = colorsys.rgb_to_hsv(*(c / 255.0 for c in target_rgb))
    src = frame.convert("RGB")
    out = Image.new("RGB", src.size)
    sp = src.load()
    op = out.load()
    w, h = src.size

    # لا تلمس نافذة الفن ولا صندوق الوصف أبداً (حتى لو تسرب لون)
    art = ART_BOX
    desc = DESC_BOX
    pad = 2
    # الحافة الخارجية الرفيعة (ظل/إطار خارجي) تبقى بدون إعادة تلوين
    outer = max(10, int(round(OUTER_MARGIN_BASE * w / BASE_SIZE[0])))

    for y in range(h):
        for x in range(w):
            r, g, b = sp[x, y]
            on_outer = (
                x < outer or y < outer or x >= w - outer or y >= h - outer
            )
            in_art = (art[0] + pad <= x <= art[2] - pad and art[1] + pad <= y <= art[3] - pad)
            in_desc = (desc[0] + pad <= x <= desc[2] - pad and desc[1] + pad <= y <= desc[3] - pad)
            if on_outer or in_art or in_desc or not _is_recolorable_frame_pixel(r, g, b):
                op[x, y] = (r, g, b)
                continue
            _, ss, vv = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)

            if ts < 0.12:
                if tv > 0.7:
                    nv = min(1.0, 0.55 + vv * 0.55)
                    ns = min(0.12, ss * 0.25)
                else:
                    nv = vv * 0.35 + 0.05
                    ns = min(0.18, ss * 0.3)
                nr, ng, nb = colorsys.hsv_to_rgb(th, ns, nv)
            else:
                ns = min(1.0, max(ts * 0.75, ss * 0.55))
                nv = min(1.0, vv * (0.65 + 0.45 * tv))
                nr, ng, nb = colorsys.hsv_to_rgb(th, ns, nv)
            op[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255))
    return out


def apply_card_edge_finish(img: Image.Image) -> Image.Image:
    """
    يقوّي التضليل في الحافة الخارجية (~16px) ويضيف بوردر أسود ناعم حاد
    لإبراز البطاقة عن الخلفية.
    """
    out = img.convert("RGB")
    w, h = out.size
    margin = max(10, int(round(OUTER_MARGIN_BASE * w / BASE_SIZE[0])))
    hard = max(2, int(round(3.2 * w / BASE_SIZE[0])))  # سمك الخط الأسود الخارجي
    px = out.load()

    for y in range(h):
        for x in range(w):
            d = min(x, y, w - 1 - x, h - 1 - y)
            if d >= margin:
                continue

            r, g, b = px[x, y]

            # بوردر أسود حاد في أقصى الحافة
            if d < hard:
                # تدرج ناعم داخل السمك: أسود → رمادي غامق جداً
                t = d / max(1, hard)
                v = int(8 + 28 * t)
                px[x, y] = (v, v, v)
                continue

            # تضليل أقوى داخل الـ 16px: أغمق عند الخارج وأفتح نحو الداخل
            # d=hard → darkest shade, d=margin → almost original
            t = (d - hard) / max(1, margin - hard)  # 0..1
            # مضاعف الإضاءة: 0.42 عند بداية التضليل → 1.0 عند نهايته
            shade = 0.42 + 0.58 * (t ** 0.85)
            px[x, y] = (
                max(0, min(255, int(r * shade))),
                max(0, min(255, int(g * shade))),
                max(0, min(255, int(b * shade))),
            )

    # خط أسود ناعم إضافي بطبقة outline رفيعة جداً
    draw = ImageDraw.Draw(out)
    draw.rectangle([0, 0, w - 1, h - 1], outline=(0, 0, 0))
    if hard >= 2:
        draw.rectangle([1, 1, w - 2, h - 2], outline=(10, 10, 12))
    return out


def apply_frame_color(frame: Image.Image, frame_type: str) -> Image.Image:
    """
    يطبّق لون الإطار حسب frameType.
    بطاقات البندول: تدرج علوي (لون الوحش) + أخضر سفلي.
    """
    if frame_type in PENDULUM_TOP:
        top_key = PENDULUM_TOP[frame_type]
        top_rgb = FRAME_COLORS.get(top_key, FRAME_COLORS["effect"])
        top_img = _colorize_pixels(frame, top_rgb)
        bot_img = _colorize_pixels(frame, PENDULUM_GREEN)
        w, h = frame.size
        out = Image.new("RGB", (w, h))
        # تدرج عمودي حول منتصف البطاقة تقريباً
        y0, y1 = int(h * 0.48), int(h * 0.62)
        for y in range(h):
            if y <= y0:
                t = 0.0
            elif y >= y1:
                t = 1.0
            else:
                t = (y - y0) / max(1, y1 - y0)
            row_top = top_img.crop((0, y, w, y + 1))
            row_bot = bot_img.crop((0, y, w, y + 1))
            row = Image.blend(row_top, row_bot, t)
            out.paste(row, (0, y))
        return out

    target = FRAME_COLORS.get(frame_type, FRAME_COLORS["effect"])
    # رابط: الإطار الأصلي أزرق غامق أصلاً — نعيد تلوينه قليلاً لتوحيد الدرجة
    return _colorize_pixels(frame, target)

# ----------------------------------------------------------------------------
# أدوات النص العربي (إعادة تشكيل الحروف + ترتيب الاتجاه RTL)
# ----------------------------------------------------------------------------
def normalize_text(text: str) -> str:
    """يزيل الأسطر الجديدة ويوحّد المسافات — Pillow لا يقيس نصاً متعدد الأسطر بـ textlength."""
    if not text:
        return ""
    return " ".join(str(text).replace("\r\n", "\n").replace("\r", "\n").split())


def shape_ar(text: str) -> str:
    """يعيد تشكيل الحروف العربية (اتصال الحروف) بدون تغيير ترتيب الأسطر."""
    return _AR_RESHAPER.reshape(text)


def visual_ar(text: str) -> str:
    """يحوّل النص المُشكَّل إلى ترتيب العرض الصحيح (يمين ليسار)."""
    return get_display(text)


def text_width(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> float:
    """قياس عرض نص بسطر واحد بأمان (يرفض الأسطر المتعددة)."""
    safe = text.replace("\n", " ").replace("\r", " ")
    return draw.textlength(safe, font=font)


def draw_engraved_text(draw: ImageDraw.ImageDraw, xy, text: str, font: ImageFont.FreeTypeFont,
                        scale: float = 1.0, fill=(31, 36, 48)):
    """
    حفر خفيف جداً: ظل رفيع + نص بلون أنيق (#1F2430) بدل الأسود الصافي.
    """
    x, y = xy
    o = max(1, int(round(0.45 * scale)))
    fr, fg, fb = fill

    # ظل داخلي رفيع فقط
    draw.text((x - o, y - o), text, font=font, fill=(max(0, fr - 18), max(0, fg - 18), max(0, fb - 14)))
    # لمعة بسيطة جداً
    draw.text((x + o, y + o), text, font=font, fill=(min(255, fr + 35), min(255, fg + 38), min(255, fb + 42)))
    # النص الأساسي
    draw.text((x, y), text, font=font, fill=fill)


def wrap_arabic_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont,
                      max_width: int):
    """
    يلف الفقرة العربية على عدة أسطر بحيث يناسب عرض كل سطر max_width.
    يعيد قائمة أسطر جاهزة للرسم (بعد تطبيق bidi على كل سطر).
    """
    reshaped_full = shape_ar(normalize_text(text))
    words = reshaped_full.split(" ")

    lines = []
    current = ""
    for word in words:
        trial = (current + " " + word).strip() if current else word
        w = text_width(draw, trial, font)
        if w <= max_width or not current:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)

    return [visual_ar(line) for line in lines]


def fit_wrapped_text(draw, text, box_w, box_h, font_path,
                      max_size=40, min_size=10, line_spacing=1.25):
    """
    يجرّب أحجام خطوط تنازلياً حتى يجد أكبر حجم يجعل النص (بعد اللف)
    يدخل بالكامل داخل box_w × box_h. يعيد (font, lines, line_height).
    """
    text = normalize_text(text)
    for size in range(max_size, min_size - 1, -1):
        font = ImageFont.truetype(font_path, size)
        lines = wrap_arabic_text(draw, text, font, box_w)
        line_h = int(font.size * line_spacing)
        total_h = line_h * len(lines)
        max_line_w = max((text_width(draw, l, font) for l in lines), default=0)
        if total_h <= box_h and max_line_w <= box_w:
            return font, lines, line_h
    font = ImageFont.truetype(font_path, min_size)
    lines = wrap_arabic_text(draw, text, font, box_w)
    return font, lines, int(font.size * line_spacing)


def load_name_font(size: int) -> ImageFont.FreeTypeFont:
    """خط اسم البطاقة: IBM Plex Sans Arabic SemiBold."""
    size = max(8, int(size))
    if os.path.isfile(FONT_NAME):
        return ImageFont.truetype(FONT_NAME, size)
    if os.path.isfile(FONT_NAME_FALLBACK):
        return ImageFont.truetype(FONT_NAME_FALLBACK, size)
    return ImageFont.truetype(FONT_REGULAR, size)


def fit_single_line(draw, text, box_w, box_h, font_path, max_size=48, min_size=10,
                     name_style: bool = False):
    """يجد أكبر حجم خط يجعل سطراً واحداً (الاسم مثلاً) يدخل في العرض والارتفاع."""
    shaped = visual_ar(shape_ar(normalize_text(text)))
    for size in range(max_size, min_size - 1, -1):
        font = load_name_font(size) if name_style else ImageFont.truetype(font_path, size)
        w = text_width(draw, shaped, font)
        if w <= box_w and font.size <= box_h:
            return font, shaped
    font = load_name_font(min_size) if name_style else ImageFont.truetype(font_path, min_size)
    return font, shaped


# ----------------------------------------------------------------------------
# تحميل صورة البطاقة (art) من الإنترنت مع محاولات إعادة + رأس User-Agent
# ----------------------------------------------------------------------------
def download_image(url: str, timeout=20, retries=3) -> Image.Image:
    headers = {"User-Agent": "Mozilla/5.0 (compatible; CardGenBot/1.0)"}
    last_err = None
    for _ in range(retries):
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            resp.raise_for_status()
            return Image.open(io.BytesIO(resp.content)).convert("RGB")
        except Exception as e:  # noqa: BLE001
            last_err = e
    raise RuntimeError(f"تعذر تحميل الصورة من {url}: {last_err}")


def cover_resize(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """يكبّر/يصغّر الصورة مع المحافظة على النسبة، ثم يقصّ الزائد لتغطية الصندوق بالكامل."""
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    new_w, new_h = int(src_w * scale + 0.5), int(src_h * scale + 0.5)
    img = img.resize((new_w, new_h), Image.LANCZOS)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    return img.crop((left, top, left + target_w, top + target_h))


def _star_points(cx: float, cy: float, outer_r: float, inner_r: float, points: int = 5):
    """إحداثيات مضلع نجمة خماسية (احتياطي إذا تعذّر تحميل star.png)."""
    coords = []
    angle0 = -math.pi / 2
    for i in range(points * 2):
        r = outer_r if i % 2 == 0 else inner_r
        a = angle0 + i * math.pi / points
        coords.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return coords


def load_star_source() -> Image.Image:
    """يحمّل star.png ويجعل الخلفية السوداء شفافة."""
    global _STAR_SRC_CACHE
    if _STAR_SRC_CACHE is not None:
        return _STAR_SRC_CACHE

    if not os.path.isfile(STAR_IMAGE_PATH):
        raise FileNotFoundError(STAR_IMAGE_PATH)

    src = Image.open(STAR_IMAGE_PATH).convert("RGBA")
    pixels = src.load()
    w, h = src.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            # خلفية سوداء / شبه سوداء → شفافة
            if r < 28 and g < 28 and b < 28:
                pixels[x, y] = (0, 0, 0, 0)
    _STAR_SRC_CACHE = src
    return src


def make_level_star(size: int, kind: str = "level") -> Image.Image:
    """
    نجمة المستوى من star.png (مع تحجيم).
    لإكسز: تُغمَّق قليلاً مع لمسة ذهبية.
    """
    size = max(8, int(size))
    try:
        src = load_star_source()
        star = src.resize((size, size), Image.LANCZOS)
        if kind == "rank":
            # تغميق خفيف لنجوم الرتبة
            r, g, b, a = star.split()
            rgb = Image.merge("RGB", (r, g, b))
            rgb = ImageEnhance.Brightness(rgb).enhance(0.72)
            rgb = ImageEnhance.Color(rgb).enhance(0.85)
            star = Image.merge("RGBA", (*rgb.split(), a))
        return star
    except Exception:
        # احتياطي: نجمة مرسومة
        img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)
        cx = cy = size / 2
        outer = size * 0.46
        inner = size * 0.20
        pts = _star_points(cx, cy, outer, inner)
        fill = (18, 18, 22, 255) if kind == "rank" else (236, 140, 28, 255)
        outline = (210, 175, 70, 255) if kind == "rank" else (120, 55, 10, 255)
        draw.polygon(pts, fill=fill, outline=outline)
        return img


def is_xyz_card(card: dict) -> bool:
    return normalize_frame_type(card) in {"xyz", "xyz_pendulum"}


def paste_level_stars(canvas: Image.Image, card: dict, star_box: tuple, scale: float):
    """
    يضع نجوم المستوى/الرتبة من star.png في صفها تحت الاسم.
    - المستوى العادي: بمحاذاة اليمين.
    - إكسز: بمحاذاة اليسار (مع تغميق خفيف).
    """
    level = card.get("level")
    if level is None:
        return
    try:
        n = int(level)
    except (TypeError, ValueError):
        return
    if n <= 0:
        return
    n = min(n, MAX_LEVEL_STARS)

    kind = "rank" if is_xyz_card(card) else "level"
    x1, y1, x2, y2 = star_box
    row_w = x2 - x1
    row_h = y2 - y1
    star_size = int(min(row_h * 0.72, row_w / max(n, 1) * 0.72))
    star_size = max(int(12 * scale), star_size)
    gap = max(1, int(star_size * 0.08))
    total_w = n * star_size + (n - 1) * gap
    y = y1 + (row_h - star_size) // 2
    start_x = x1 if kind == "rank" else x2 - total_w

    star = make_level_star(star_size, kind=kind)
    for i in range(n):
        x = int(start_x + i * (star_size + gap))
        canvas.paste(star, (x, y), star)


# ----------------------------------------------------------------------------
# الدالة الرئيسية: توليد صورة بطاقة واحدة
# ----------------------------------------------------------------------------
def build_card(card: dict, frame_path: str, out_path: str,
                target_width: int = TARGET_WIDTH):
    frame = Image.open(frame_path).convert("RGB")

    # لون الإطار من frameType قبل التكبير (أسرع + أدق)
    frame_type = normalize_frame_type(card)
    frame = apply_frame_color(frame, frame_type)

    # تكبير الفريم إلى دقة عالية بجودة LANCZOS قبل الرسم عليه
    scale = target_width / BASE_SIZE[0]
    target_height = int(frame.size[1] * scale)
    if frame.size != (target_width, int(BASE_SIZE[1] * scale)):
        # نحافظ على أبعاد الفريم الأصلية النسبية إن اختلفت قليلاً عن BASE_SIZE
        base_scale = target_width / frame.size[0]
        target_height = int(frame.size[1] * base_scale)
        frame = frame.resize((target_width, target_height), Image.LANCZOS)
        scale = target_width / BASE_SIZE[0]  # النسبة تبقى محسوبة على القياس الأصلي BASE_SIZE

    def sbox(box):
        return tuple(int(v * scale) for v in box)

    name_box = sbox(NAME_BOX)
    star_box = sbox(STAR_BOX)
    art_box = sbox(ART_BOX)
    desc_box = sbox(DESC_BOX)

    canvas = frame.copy()

    # -------------------- 1) صورة البطاقة --------------------
    img_url = None
    if card.get("card_images"):
        img_url = card["card_images"][0].get("image_url_cropped") or card["card_images"][0].get("image_url")
    if img_url:
        try:
            art = download_image(img_url)
            aw = art_box[2] - art_box[0]
            ah = art_box[3] - art_box[1]
            art = cover_resize(art, aw, ah)
            canvas.paste(art, (art_box[0], art_box[1]))
        except Exception as e:  # noqa: BLE001
            print(f"[تحذير] لم يتم تحميل صورة البطاقة: {e}", file=sys.stderr)

    draw = ImageDraw.Draw(canvas)

    # -------------------- 2) اسم البطاقة --------------------
    name = card.get("name", "").strip()
    if name:
        # محاذاة يمين الاسم مع حافة صندوق الصورة + padding
        margin_right = int(30 * scale)
        name_right = art_box[2] - margin_right
        name_left = art_box[0] + int(8 * scale)
        nb_h = name_box[3] - name_box[1]
        avail_w = max(40, name_right - name_left)
        # حجم التايتل (~42–46px عند عرض 1500)
        max_name = max(16, min(46, int(17.5 * scale)))
        min_name = max(11, int(10 * scale))

        font, shaped_name = fit_single_line(
            draw, name, avail_w, nb_h, FONT_NAME,
            max_size=max_name, min_size=min_name,
            name_style=True,
        )
        text_w = text_width(draw, shaped_name, font)
        text_h = font.size
        x = name_right - text_w
        y = name_box[1] + (nb_h - text_h) / 2
        draw_engraved_text(draw, (x, y), shaped_name, font, scale=scale, fill=(31, 36, 48))

    # -------------------- 2b) نجوم المستوى في صفها الأصلي تحت الاسم --------------------
    paste_level_stars(canvas, card, star_box, scale)
    draw = ImageDraw.Draw(canvas)
    # -------------------- 3) نوع البطاقة + الوصف --------------------
    db_w = desc_box[2] - desc_box[0]
    db_h = desc_box[3] - desc_box[1]

    type_line = card.get("humanReadableCardType") or card.get("type") or ""
    desc = card.get("desc", "").strip()

    cursor_y = desc_box[1]

    if type_line:
        tl_font, tl_shaped = fit_single_line(draw, f"[ {type_line} ]", db_w, int(26 * scale),
                                              FONT_REGULAR, max_size=int(15 * scale),
                                              min_size=int(8 * scale))
        tl_w = draw.textlength(tl_shaped, font=tl_font)
        draw.text((desc_box[2] - tl_w, cursor_y), tl_shaped, font=tl_font, fill=(60, 40, 10))
        cursor_y += int(tl_font.size * 1.35)

    remaining_h = desc_box[3] - cursor_y
    if desc and remaining_h > 0:
        # احجز مساحة بسيطة لسطر ATK/DEF إن وُجد
        stats_reserve = int(36 * scale) if (card.get("atk") is not None or card.get("def") is not None) else 0
        font, lines, line_h = fit_wrapped_text(
            draw, desc, db_w, max(1, remaining_h - stats_reserve), FONT_REGULAR,
            max_size=int(14 * scale), min_size=int(7 * scale),
            line_spacing=1.2,
        )
        y = cursor_y
        for line in lines:
            lw = draw.textlength(line, font=font)
            draw.text((desc_box[2] - lw, y), line, font=font, fill=(15, 15, 15))
            y += line_h

    # -------------------- 4) ATK / DEF (بطاقات الوحوش فقط) --------------------
    atk = card.get("atk")
    de_f = card.get("def")
    if atk is not None or de_f is not None:
        stats_txt = f"ATK/{atk if atk is not None else '?'}   DEF/{de_f if de_f is not None else '?'}"
        st_font = ImageFont.truetype(FONT_BOLD, int(14 * scale))
        stw = draw.textlength(stats_txt, font=st_font)
        sx = desc_box[2] - stw
        # هامش سفلي تحت ATK/DEF داخل مربع النص
        sy = desc_box[3] - int(28 * scale)

        # خط فاصل بين مربع النص و ATK/DEF
        line_y = sy - int(6 * scale)
        inset = int(4 * scale)
        draw.line(
            [(desc_box[0] + inset, line_y), (desc_box[2] - inset, line_y)],
            fill=(145, 140, 135),
            width=max(1, int(1.4 * scale)),
        )

        draw.text((sx, sy), stats_txt, font=st_font, fill=(0, 0, 0))

    canvas = apply_card_edge_finish(canvas)
    canvas.save(out_path, quality=95)
    return out_path


def main():
    ap = argparse.ArgumentParser(description="توليد صور بطاقات يو-غي-أوه من فريم + JSON")
    ap.add_argument(
        "--frame",
        default=DEFAULT_FRAME,
        help=f"مسار صورة الفريم الفارغة (الافتراضي: {DEFAULT_FRAME})",
    )
    ap.add_argument(
        "--json",
        default=DEFAULT_JSON,
        help=f"مسار ملف JSON (الافتراضي: {DEFAULT_JSON})",
    )
    ap.add_argument("--out", default="output_cards", help="مجلد الإخراج")
    ap.add_argument("--width", type=int, default=TARGET_WIDTH, help="عرض الصورة النهائية بالبكسل")
    args = ap.parse_args()

    if not os.path.isfile(args.frame):
        raise SystemExit(f"ملف الفريم غير موجود: {args.frame}")
    if not os.path.isfile(args.json):
        raise SystemExit(f"ملف JSON غير موجود: {args.json}")
    if not os.path.isfile(FONT_REGULAR):
        raise SystemExit(f"ملف الخط غير موجود: {FONT_REGULAR}")
    if not os.path.isfile(FONT_BOLD):
        raise SystemExit(f"ملف الخط غير موجود: {FONT_BOLD}")

    os.makedirs(args.out, exist_ok=True)

    with open(args.json, "r", encoding="utf-8") as f:
        data = json.load(f)

    cards = data if isinstance(data, list) else [data]

    print(f"الفريم: {args.frame}")
    print(f"البيانات: {args.json} ({len(cards)} بطاقة)")
    for card in cards:
        safe_name = "".join(c for c in str(card.get("id", card.get("name", "card")))
                             if c.isalnum() or c in "-_")
        out_path = os.path.join(args.out, f"{safe_name}.png")
        try:
            build_card(card, args.frame, out_path, target_width=args.width)
            print(f"[تم] {out_path}")
        except Exception as e:  # noqa: BLE001
            print(f"[خطأ] فشل توليد بطاقة {card.get('name')}: {e}", file=sys.stderr)


if __name__ == "__main__":
    main()