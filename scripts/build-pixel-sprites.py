#!/usr/bin/env python3
from __future__ import annotations

"""
〈글룸헤이븐: 사자의 턱〉 HD-2D 상용 SRPG 스타일 고퀄리티 도트 스프라이트 생성기 (v2).
- 영웅 4종: 3D 미니어처 투명 PNG -> Hue-shifted 22색 셀 셰이딩 + 1px 다크 아웃라인 + 4프레임 아이들(224x64)
- 몬스터 5종: 공식 원작 스탯 카드 일러스트(jl-*.png) 색상/휘도 기반 배경 정밀 분리 + 하체 보강
             + 고대비 셀 셰이딩 + 1px 아웃라인 + 수작업 눈/불꽃/룬/독방울 4프레임(224x64, 보스 272x72)
- 바닥 토큰 7종: 판자결·균열·리벳 등 고밀도 픽셀 디테일(40x40)
- 검수 시트: scratch/pixel-preview-sheet.png (실제 4프레임 스트립 Frame 0/1 비교, 4x NEAREST 확대)
"""

import os
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

BASE_DIR = r"c:\Users\DW-PC\CascadeProjects\gloomhaven-jotl"
MINI_DIR = os.path.join(BASE_DIR, "public", "assets", "minis")
STAT_DIR = os.path.join(BASE_DIR, "public", "assets", "monster-stat-cards", "jaws-of-the-lion")
OUT_DIR = os.path.join(BASE_DIR, "public", "assets", "pixel")
TOKEN_DIR = os.path.join(OUT_DIR, "tokens")
PREVIEW_PATH = (
    r"C:\Users\DW-PC\.gemini\antigravity\brain\de8f20e9-f7c4-40d9-a332-99d52ea4f63a\scratch\pixel-preview-sheet.png"
)


# ---------------------------------------------------------------------------
# 공통 픽셀아트 후처리 (Hue-shift + MEDIANCUT + 1px 다크 아웃라인 + 4프레임)
# ---------------------------------------------------------------------------
def apply_hue_shift_and_quantize(rgba: Image.Image, n_colors: int = 22) -> Image.Image:
    arr = np.array(rgba, dtype=np.float32)
    alpha = arr[:, :, 3]
    mask = alpha >= 115

    # 고립 1px 정리
    clean_mask = mask.copy()
    h, w = mask.shape
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            nbrs = int(mask[y - 1, x]) + int(mask[y + 1, x]) + int(mask[y, x - 1]) + int(mask[y, x + 1])
            if mask[y, x] and nbrs == 0:
                clean_mask[y, x] = False

    ys, xs = np.where(clean_mask)
    if len(ys) == 0:
        return Image.new("RGBA", rgba.size, (0, 0, 0, 0))

    rgb = arr[ys, xs, :3]
    lum = (0.299 * rgb[:, 0] + 0.587 * rgb[:, 1] + 0.114 * rgb[:, 2]) / 255.0

    dark_t = np.clip((0.36 - lum) / 0.36, 0.0, 1.0)[:, None]
    light_t = np.clip((lum - 0.64) / 0.36, 0.0, 1.0)[:, None]
    rgb = rgb + dark_t * np.array([-8.0, -10.0, 14.0]) + light_t * np.array([14.0, 10.0, -4.0])
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    strip = Image.fromarray(rgb.reshape(1, len(rgb), 3), mode="RGB")
    q_strip = strip.quantize(colors=n_colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    q_rgb = np.array(q_strip, dtype=np.uint8).reshape(len(rgb), 3)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[ys, xs, :3] = q_rgb
    out[ys, xs, 3] = 255
    return Image.fromarray(out, mode="RGBA").copy()


def add_pixel_outline(rgba: Image.Image, outline_rgb: tuple[int, int, int], top_rim: bool = True) -> Image.Image:
    arr = np.array(rgba, dtype=np.uint8)
    h, w, _ = arr.shape
    fg = arr[:, :, 3] > 0
    out = arr.copy()

    for y in range(h):
        for x in range(w):
            if not fg[y, x]:
                has_fg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and fg[ny, nx]:
                        has_fg = True
                        break
                if has_fg:
                    out[y, x] = (*outline_rgb, 255)

    if top_rim:
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if fg[y, x] and not fg[y - 1, x] and fg[y + 1, x]:
                    r, g, b, a = out[y, x]
                    out[y, x] = (
                        min(255, int(r) + 22),
                        min(255, int(g) + 20),
                        min(255, int(b) + 14),
                        a,
                    )
    return Image.fromarray(out, mode="RGBA").copy()


def make_idle_4frames_from_base(base: Image.Image, spark_fn=None) -> Image.Image:
    fw, fh = base.size
    strip = Image.new("RGBA", (fw * 4, fh), (0, 0, 0, 0))
    arr0 = np.array(base, dtype=np.uint8)
    split_y = int(fh * 0.74)

    for fi in range(4):
        if fi == 0:
            fr = arr0.copy()
        elif fi == 1:
            fr = np.zeros_like(arr0)
            fr[split_y:, :] = arr0[split_y:, :]
            fr[1 : split_y + 1, :] = np.where(
                arr0[:split_y, :, 3:4] > 0, arr0[:split_y, :], fr[1 : split_y + 1, :]
            )
        elif fi == 2:
            fr = np.zeros_like(arr0)
            fr[split_y:, :] = arr0[split_y:, :]
            fr[: split_y - 1, :] = arr0[1:split_y, :]
            fr[split_y - 1, :] = np.where(
                arr0[split_y - 1, :, 3:4] > 0, arr0[split_y - 1, :], fr[split_y - 1, :]
            )
        else:
            fr = arr0.copy()

        fr_img = Image.fromarray(fr, mode="RGBA").copy()
        if spark_fn is not None:
            spark_fn(fr_img, fi)
        strip.paste(fr_img, (fi * fw, 0))

    return strip


def place_and_pixelize(
    src_rgba: Image.Image,
    tw: int,
    th: int,
    pad: int,
    n_colors: int,
    outline_rgb: tuple[int, int, int],
    sat: float = 1.28,
    contrast: float = 1.18,
) -> Image.Image:
    bbox = src_rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    cropped = src_rgba.crop(bbox)
    cropped = cropped.filter(ImageFilter.UnsharpMask(radius=1.5, percent=145, threshold=2))
    rgb_only = cropped.convert("RGB")
    rgb_only = ImageEnhance.Color(rgb_only).enhance(sat)
    rgb_only = ImageEnhance.Contrast(rgb_only).enhance(contrast)
    enhanced = rgb_only.convert("RGBA")
    enhanced.putalpha(cropped.getchannel("A"))

    cw, ch = enhanced.size
    avail_w = tw - pad * 2
    avail_h = th - pad * 2
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    small = enhanced.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.paste(small, ((tw - nw) // 2, th - pad - nh), small)
    quantized = apply_hue_shift_and_quantize(canvas, n_colors=n_colors)
    return add_pixel_outline(quantized, outline_rgb, top_rim=True)


# ---------------------------------------------------------------------------
# 1. 영웅 4종
# ---------------------------------------------------------------------------
HERO_OUTLINES = {
    "rg": (36, 12, 16),
    "ha": (16, 25, 38),
    "de": (36, 20, 12),
    "vw": (24, 13, 40),
}


def build_hero_pixel(hero_id: str) -> Image.Image:
    src = Image.open(os.path.join(MINI_DIR, f"hero-{hero_id}.png")).convert("RGBA")
    outlined = place_and_pixelize(src, 56, 64, 4, 22, HERO_OUTLINES[hero_id], sat=1.30, contrast=1.16)

    def hero_spark(fr_img: Image.Image, fi: int) -> None:
        p = fr_img.load()
        fw, fh = fr_img.size
        if hero_id == "rg":
            sparks = [(44, 14), (47, 16), (45, 19), (12, 32)]
            col = (255, 224, 96, 255) if fi in (1, 3) else (255, 140, 40, 255)
            sx, sy = sparks[fi]
            if 1 <= sx < fw - 1 and 1 <= sy < fh - 1 and p[sx, sy][3] == 0:
                p[sx, sy] = col
        elif hero_id == "ha":
            glints = [(12, 12), (14, 15), (44, 24), (11, 14)]
            gx, gy = glints[fi]
            if p[gx, gy][3] > 0:
                p[gx, gy] = (224, 248, 255, 255)
        elif hero_id == "de" and fi in (1, 2):
            for gy in range(22, 36):
                for gx in range(8, 48):
                    r, g, b, a = p[gx, gy]
                    if a > 0 and r > 190 and g > 100 and b < 80:
                        p[gx, gy] = (255, min(255, g + 35), 110, 255)
        elif hero_id == "vw":
            orbs = [(9, 12), (11, 9), (8, 15), (46, 23)]
            ox, oy = orbs[fi]
            if 1 <= ox < fw - 1 and 1 <= oy < fh - 1:
                p[ox, oy] = (225, 160, 255, 255) if fi % 2 == 0 else (180, 100, 255, 255)

    strip = make_idle_4frames_from_base(outlined, spark_fn=hero_spark)
    strip.save(os.path.join(OUT_DIR, f"hero-{hero_id}.png"), "PNG", optimize=True)
    print(f"OK: hero-{hero_id}.png {strip.size}")
    return strip


# ---------------------------------------------------------------------------
# 2. 공식 원작 일러스트 정밀 크롭 + 배경 분리 + 전신 하체 연결 고퀄 도트 몬스터 5종
# ---------------------------------------------------------------------------
def load_stat_art(filename: str, rotate_deg: int) -> np.ndarray:
    img = Image.open(os.path.join(STAT_DIR, filename)).convert("RGBA")
    w, h = img.size
    crop_box = (int(w * 0.370), int(h * 0.370), int(w * 0.630), int(h * 0.630))
    art = img.crop(crop_box).rotate(rotate_deg, expand=True).resize((160, 160), Image.Resampling.LANCZOS)
    return np.array(art, dtype=np.float32)


def keep_largest_components(mask: np.ndarray, min_area: int = 80, only_biggest: bool = False) -> np.ndarray:
    """자잘한 배경 점들을 BFS로 제거하고 큰 전경 덩어리(또는 최대 1개 몸체)만 유지"""
    from collections import deque

    h, w = mask.shape
    vis = np.zeros((h, w), dtype=bool)
    comps: list[list[tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not vis[y, x]:
                comp = []
                q = deque([(x, y)])
                vis[y, x] = True
                while q:
                    cx, cy = q.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not vis[ny, nx]:
                            vis[ny, nx] = True
                            q.append((nx, ny))
                if len(comp) >= min_area:
                    comps.append(comp)
    out = np.zeros((h, w), dtype=bool)
    if not comps:
        return out
    if only_biggest:
        comps = [max(comps, key=len)]
    for comp in comps:
        for cx, cy in comp:
            out[cy, cx] = True
    return out


def shade_shape(
    canvas: Image.Image,
    mask_fn,
    base_rgb: tuple[int, int, int],
    hi_rgb: tuple[int, int, int] | None = None,
    sh_rgb: tuple[int, int, int] | None = None,
    tex_grain: float = 0.0,
) -> None:
    w, h = canvas.size
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    mask_fn(d)
    m_arr = np.array(mask, dtype=np.float32) / 255.0
    ys, xs = np.where(m_arr > 0.05)
    if len(ys) == 0:
        return

    min_x, max_x = xs.min(), max(xs.min() + 1, xs.max())
    min_y, max_y = ys.min(), max(ys.min() + 1, ys.max())

    nx = (xs - (min_x + max_x) * 0.5) / ((max_x - min_x) * 0.5)
    ny = (ys - (min_y + max_y) * 0.5) / ((max_y - min_y) * 0.5)
    nz = np.sqrt(np.clip(1.0 - 0.65 * (nx * nx + ny * ny), 0.08, 1.0))

    light = np.clip(-0.52 * nx - 0.62 * ny + 0.58 * nz, 0.0, 1.0)
    rim = np.clip(0.35 * (nx * nx + ny * ny) * np.maximum(0.0, 0.4 * nx + 0.4 * ny + 0.2), 0.0, 0.35)
    shade_val = np.clip(light * 0.95 + rim + 0.12, 0.0, 1.0)

    if tex_grain > 0:
        noise = np.sin(xs * 0.65 + ys * 0.45) * np.cos(xs * 0.31 - ys * 0.71) * tex_grain
        shade_val = np.clip(shade_val + noise, 0.0, 1.0)

    b_col = np.array(base_rgb, dtype=np.float32)
    s_col = np.array(sh_rgb if sh_rgb else (b_col * np.array([0.45, 0.42, 0.56])), dtype=np.float32)
    h_col = np.array(hi_rgb if hi_rgb else np.clip(b_col * 1.42 + np.array([22, 18, 8]), 0, 255), dtype=np.float32)

    out_rgb = np.zeros((len(ys), 3), dtype=np.float32)
    mid_mask = shade_val < 0.52
    t_low = np.clip(shade_val[mid_mask] / 0.52, 0.0, 1.0)[:, None]
    out_rgb[mid_mask] = s_col * (1.0 - t_low) + b_col * t_low

    t_hi = np.clip((shade_val[~mid_mask] - 0.52) / 0.48, 0.0, 1.0)[:, None]
    out_rgb[~mid_mask] = b_col * (1.0 - t_hi) + h_col * t_hi

    layer = np.zeros((h, w, 4), dtype=np.uint8)
    layer[ys, xs, :3] = np.clip(out_rgb, 0, 255).astype(np.uint8)
    layer[ys, xs, 3] = (m_arr[ys, xs] * 255).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(layer, mode="RGBA"))


def build_vermling_from_art() -> Image.Image:
    # 버믈링 약탈자: 짙은 늑대인간 상체/어깨 가시 원작 추출 + 하체/다리/무기 합성
    arr = load_stat_art("jl-vermling-raider-0.png", 90)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    # 밝은 황금빛 숲/흰 배경 제거 (단 붉은 눈·입과 회갈색 털·가시 보존)
    yy, xx = np.mgrid[0:160, 0:160]
    in_upper_arc = ((xx - 80) / 76.0) ** 2 + ((yy - 88) / 86.0) ** 2 <= 1.08
    fg = ((lum < 168) | ((r > b + 28) & (lum < 195) & (g < 155))) & in_upper_arc
    fg = keep_largest_components(fg, 160)

    art_img = np.zeros((160, 160, 4), dtype=np.uint8)
    art_img[fg, :3] = np.clip(arr[fg, :3], 0, 255).astype(np.uint8)
    art_img[fg, 3] = 255
    art_rgba = Image.fromarray(art_img, mode="RGBA")

    # 180x210 고해상도 캔버스에 하체(허리 가죽치마+다리+단검+뼈 방패)를 먼저 배치 후 원작 상체 합성
    hi = Image.new("RGBA", (180, 210), (0, 0, 0, 0))
    # 다리 & 가죽 장화
    shade_shape(hi, lambda d: d.polygon([(58, 148), (78, 148), (72, 198), (50, 198)], fill=255), (96, 68, 52), tex_grain=0.09)
    shade_shape(hi, lambda d: d.polygon([(102, 148), (122, 148), (130, 198), (108, 198)], fill=255), (96, 68, 52), tex_grain=0.09)
    shade_shape(hi, lambda d: d.polygon([(46, 128), (134, 128), (130, 166), (50, 166)], fill=255), (84, 58, 42), tex_grain=0.12)
    # 왼손 톱니 단검
    shade_shape(hi, lambda d: d.polygon([(36, 120), (14, 88), (28, 82), (46, 114)], fill=255), (168, 174, 184), (234, 242, 252))
    # 원작 상체 합성
    hi.alpha_composite(art_rgba, (10, 4))
    # 오른손 뼈 방패 (원작 우측 위 살짝 덮기)
    shade_shape(hi, lambda d: d.ellipse([118, 108, 162, 152], fill=255), (118, 78, 46), (186, 134, 78), tex_grain=0.1)
    shade_shape(hi, lambda d: d.ellipse([130, 120, 150, 140], fill=255), (212, 198, 172), (248, 240, 220))

    base = place_and_pixelize(hi, 56, 64, 4, 22, (28, 18, 16), sat=1.32, contrast=1.22)

    def spark(fr: Image.Image, fi: int) -> None:
        p = fr.load()
        dy = 1 if fi == 1 else (-1 if fi == 2 else 0)
        col = (255, 110, 70, 255) if fi % 2 == 0 else (255, 220, 100, 255)
        p[25, 17 + dy] = col
        p[30, 17 + dy] = col
        if fi in (1, 3):
            p[8, 26] = (230, 245, 255, 255)

    strip = make_idle_4frames_from_base(base, spark)
    strip.save(os.path.join(OUT_DIR, "monster-vermling_raider.png"), "PNG", optimize=True)
    print("OK: monster-vermling_raider.png (v2)")
    return strip


def build_zealot_from_art() -> Image.Image:
    # 광신도: 붉은 로브·후드 연결 최대 1덩어리만 추출 (상단 모서리 벽 잔여물 100% 제거)
    arr = load_stat_art("jl-zealot-0.png", 90)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_sky = (b > r - 2) & (b > 75)
    fg = (~is_sky) & ((r > g + 16) | ((r + g + b) < 150))
    fg = keep_largest_components(fg, 140, only_biggest=True)

    art_img = np.zeros((160, 160, 4), dtype=np.uint8)
    art_img[fg, :3] = np.clip(arr[fg, :3], 0, 255).astype(np.uint8)
    art_img[fg, 3] = 255
    art_rgba = Image.fromarray(art_img, mode="RGBA")

    hi = Image.new("RGBA", (180, 210), (0, 0, 0, 0))
    # 펄럭이는 붉은 로브 밑자락 연장
    shade_shape(hi, lambda d: d.polygon([(46, 128), (134, 128), (154, 198), (26, 198)], fill=255), (128, 22, 28), (186, 44, 48), (54, 10, 18), tex_grain=0.10)
    # 로브 주름 음영선
    shade_shape(hi, lambda d: d.polygon([(70, 138), (82, 138), (74, 196), (62, 196)], fill=255), (68, 12, 20))
    shade_shape(hi, lambda d: d.polygon([(106, 138), (118, 138), (126, 196), (112, 196)], fill=255), (68, 12, 20))
    hi.alpha_composite(art_rgba, (10, 6))
    # 오른손 의식 단검
    shade_shape(hi, lambda d: d.polygon([(136, 134), (160, 168), (148, 172), (126, 140)], fill=255), (186, 196, 208), (242, 248, 255))

    base = place_and_pixelize(hi, 56, 64, 4, 22, (32, 10, 16), sat=1.30, contrast=1.20)

    def spark(fr: Image.Image, fi: int) -> None:
        p = fr.load()
        dy = 1 if fi == 1 else (-1 if fi == 2 else 0)
        p[27, 17 + dy] = (255, 80, 80, 255)
        p[31, 17 + dy] = (255, 80, 80, 255)
        flames = [(24, 25), (25, 24), (24, 26), (26, 25)]
        fx, fy = flames[fi]
        p[fx, fy + dy] = (255, 110, 210, 255)

    strip = make_idle_4frames_from_base(base, spark)
    strip.save(os.path.join(OUT_DIR, "monster-zealot.png"), "PNG", optimize=True)
    print("OK: monster-zealot.png (v2)")
    return strip


def build_giant_viper_from_art() -> Image.Image:
    # 거대 독사: 원작 머리/S자 목/또아리(파란 하늘 제거) + 전신 또아리 하단 보강
    arr = load_stat_art("jl-giant-viper-0.png", 90)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    is_sky = (b > r + 8) & (b > 110)
    # 어두운 산(좌측 아래) 제거: 뱀은 황갈/올리브/살구 톤(r >= b + 6)
    is_snake_col = (r >= b + 4) | ((r > 135) & (g > 115) & (b < 115))
    fg = (~is_sky) & is_snake_col
    fg = keep_largest_components(fg, 120)

    art_img = np.zeros((160, 160, 4), dtype=np.uint8)
    art_img[fg, :3] = np.clip(arr[fg, :3], 0, 255).astype(np.uint8)
    art_img[fg, 3] = 255
    art_rgba = Image.fromarray(art_img, mode="RGBA")

    hi = Image.new("RGBA", (180, 196), (0, 0, 0, 0))
    # 또아리 뱀 몸통(원작 비늘 색감에 맞춘 올리브/갈색)
    shade_shape(hi, lambda d: d.ellipse([24, 126, 156, 184], fill=255), (108, 102, 58), (178, 164, 98), (44, 48, 28), tex_grain=0.14)
    shade_shape(hi, lambda d: d.ellipse([40, 108, 140, 152], fill=255), (128, 118, 68), (196, 182, 112), (54, 56, 32), tex_grain=0.14)
    hi.alpha_composite(art_rgba, (10, 4))

    base = place_and_pixelize(hi, 56, 64, 4, 22, (22, 28, 14), sat=1.34, contrast=1.22)

    def spark(fr: Image.Image, fi: int) -> None:
        p = fr.load()
        dy = 1 if fi == 1 else (-1 if fi == 2 else 0)
        p[33, 15 + dy] = (255, 230, 70, 255)
        if fi in (1, 2):
            p[37, 18 + dy] = (239, 68, 68, 255)
            p[38, 18 + dy] = (239, 68, 68, 255)
            p[39, 17 + dy] = (252, 165, 165, 255)
        drop_y = 22 + fi * 2
        if drop_y < 54:
            p[36, drop_y] = (74, 222, 128, 255)

    strip = make_idle_4frames_from_base(base, spark)
    strip.save(os.path.join(OUT_DIR, "monster-giant_viper.png"), "PNG", optimize=True)
    print("OK: monster-giant_viper.png (v2)")
    return strip


def build_stone_golem_from_art() -> Image.Image:
    # 돌 골렘: 파란 하늘·바닥 띠 제거 + 최대 몸체 1개만 유지
    arr = load_stat_art("jl-stone-golem-0.png", 90)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    yy, xx = np.mgrid[0:160, 0:160]
    is_bg_blue = ((b - r > 26) & (r > 65) & (g > 88)) | ((yy > 128) & (b > r + 14))
    core_zone = (xx > 45) & (xx < 120) & (yy > 30) & (yy < 120)
    fg = (~is_bg_blue) | (core_zone & (b > 170))
    fg = keep_largest_components(fg, 160, only_biggest=True)

    art_img = np.zeros((160, 160, 4), dtype=np.uint8)
    art_img[fg, :3] = np.clip(arr[fg, :3], 0, 255).astype(np.uint8)
    art_img[fg, 3] = 255
    art_rgba = Image.fromarray(art_img, mode="RGBA")

    # 176x192 캔버스에 발받침 돌 다리 보강
    hi = Image.new("RGBA", (176, 192), (0, 0, 0, 0))
    shade_shape(hi, lambda d: d.polygon([(48, 134), (74, 134), (70, 182), (42, 182)], fill=255), (76, 84, 78), (118, 128, 118), tex_grain=0.16)
    shade_shape(hi, lambda d: d.polygon([(102, 134), (128, 134), (134, 182), (106, 182)], fill=255), (76, 84, 78), (118, 128, 118), tex_grain=0.16)
    hi.alpha_composite(art_rgba, (8, 4))

    base = place_and_pixelize(hi, 56, 64, 4, 22, (20, 24, 30), sat=1.35, contrast=1.24)

    def spark(fr: Image.Image, fi: int) -> None:
        p = fr.load()
        dy = 1 if fi == 1 else (-1 if fi == 2 else 0)
        glow = (210, 245, 255, 255) if fi in (1, 3) else (56, 189, 248, 255)
        # 푸른 눈/룬 포인트 강조
        for gx, gy in [(32, 16), (35, 16), (31, 25), (32, 26)]:
            if 0 <= gy + dy < 64 and p[gx, gy + dy][3] > 0:
                p[gx, gy + dy] = glow

    strip = make_idle_4frames_from_base(base, spark)
    strip.save(os.path.join(OUT_DIR, "monster-stone_golem.png"), "PNG", optimize=True)
    print("OK: monster-stone_golem.png (v2)")
    return strip


def build_blood_tumor_from_art() -> Image.Image:
    # 피의 종양(보스): 붉은 혈육 색 성분 + 최대 연결 본체 1개만 추출 (우측 떠 있는 기둥 제거)
    arr = load_stat_art("jl-blood-tumor-0.png", -90)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    fg = (r > g + 22) & (r > b + 16) & (r > 62)
    fg = keep_largest_components(fg, 100, only_biggest=True)

    art_img = np.zeros((160, 160, 4), dtype=np.uint8)
    art_img[fg, :3] = np.clip(arr[fg, :3], 0, 255).astype(np.uint8)
    art_img[fg, 3] = 255
    art_rgba = Image.fromarray(art_img, mode="RGBA")

    # 보스 68x72 도트화 (촉수 좌우 확산 포함)
    base = place_and_pixelize(art_rgba, 68, 72, 4, 24, (36, 8, 16), sat=1.38, contrast=1.24)

    def spark(fr: Image.Image, fi: int) -> None:
        p = fr.load()
        dy = 1 if fi == 1 else (-1 if fi == 2 else 0)
        glow = (255, 224, 110, 255) if fi % 2 == 0 else (255, 84, 84, 255)
        for ex, ey in [(31, 24), (37, 27), (33, 35), (29, 41)]:
            if 0 <= ey + dy < 72 and p[ex, ey + dy][3] > 0:
                p[ex, ey + dy] = glow

    strip = make_idle_4frames_from_base(base, spark)
    strip.save(os.path.join(OUT_DIR, "monster-blood_tumor.png"), "PNG", optimize=True)
    print("OK: monster-blood_tumor.png (v2)")
    return strip


# ---------------------------------------------------------------------------
# 3. 바닥 보드 토큰 7종 (고밀도 픽셀 디테일 40x40)
# ---------------------------------------------------------------------------
def build_tokens_v2() -> dict[str, Image.Image]:
    os.makedirs(TOKEN_DIR, exist_ok=True)
    S = 4
    results: dict[str, Image.Image] = {}

    def finalize_tok(name: str, canvas: Image.Image, outline=(24, 18, 16), detail_fn=None) -> None:
        small = canvas.resize((40, 40), Image.Resampling.LANCZOS)
        q = apply_hue_shift_and_quantize(small, n_colors=18)
        out = add_pixel_outline(q, outline, top_rim=True)
        if detail_fn:
            detail_fn(out)
        out.save(os.path.join(TOKEN_DIR, f"{name}.png"), "PNG", optimize=True)
        results[name] = out
        print(f"OK: tokens/{name}.png (v2)")

    # 1) 나무 문 (나무 판자 세로선 + 철 띠 + 리벳 + 황금 손잡이)
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.pieslice([7*S, 4*S, 33*S, 28*S], 180, 360, fill=255), (124, 72, 38), (186, 118, 66))
    shade_shape(c, lambda d: d.rectangle([7*S, 16*S, 33*S, 36*S], fill=255), (118, 68, 36), (176, 110, 62), tex_grain=0.10)
    shade_shape(c, lambda d: d.rectangle([7*S, 19*S, 33*S, 22*S], fill=255), (92, 104, 120), (178, 196, 216))
    shade_shape(c, lambda d: d.rectangle([7*S, 28*S, 33*S, 31*S], fill=255), (92, 104, 120), (178, 196, 216))
    shade_shape(c, lambda d: d.ellipse([25*S, 23*S, 30*S, 28*S], fill=255), (242, 196, 56), (255, 245, 160))

    def d_door(img: Image.Image) -> None:
        p = img.load()
        for y in range(10, 35):
            for x in (14, 20, 26):
                if p[x, y][3] > 0 and y not in (19, 20, 21, 28, 29, 30):
                    r, g, b, _ = p[x, y]
                    p[x, y] = (max(0, r - 35), max(0, g - 25), max(0, b - 18), 255)
        for rx in (10, 29):
            p[rx, 20] = (230, 240, 250, 255)
            p[rx, 29] = (230, 240, 250, 255)

    finalize_tok("door", c, (28, 16, 12), d_door)

    # 2) 곰덫 함정
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.ellipse([6*S, 10*S, 34*S, 32*S], fill=255), (98, 108, 122), (174, 186, 202), (40, 44, 54), tex_grain=0.1)
    shade_shape(c, lambda d: d.ellipse([12*S, 15*S, 28*S, 27*S], fill=255), (42, 26, 26), (72, 42, 42))
    for tx in (11, 16, 21, 26):
        shade_shape(c, lambda d, x=tx: d.polygon([(x*S, 14*S), ((x+2)*S, 8*S), ((x+4)*S, 14*S)], fill=255), (206, 214, 224), (250, 252, 255))
        shade_shape(c, lambda d, x=tx: d.polygon([(x*S, 28*S), ((x+2)*S, 34*S), ((x+4)*S, 28*S)], fill=255), (206, 214, 224), (250, 252, 255))

    def d_trap(img: Image.Image) -> None:
        p = img.load()
        # 중앙 발판 사각형 + 붉은 녹 포인트
        for x in range(17, 23):
            p[x, 20] = (148, 163, 184, 255)
            p[x, 21] = (100, 116, 139, 255)
        p[13, 11] = (185, 58, 58, 255)
        p[23, 30] = (185, 58, 58, 255)

    finalize_tok("trap", c, (22, 22, 28), d_trap)

    # 3) 위험 지형 (화염 균열)
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.polygon([(6*S, 25*S), (14*S, 11*S), (28*S, 10*S), (34*S, 22*S), (29*S, 34*S), (12*S, 33*S)], fill=255), (68, 26, 24), (128, 44, 30), tex_grain=0.16)
    shade_shape(c, lambda d: d.ellipse([11*S, 16*S, 29*S, 28*S], fill=255), (234, 88, 12), (253, 224, 71), (154, 52, 18))
    shade_shape(c, lambda d: d.polygon([(15*S, 21*S), (20*S, 7*S), (25*S, 21*S)], fill=255), (249, 115, 22), (254, 249, 195))
    shade_shape(c, lambda d: d.polygon([(11*S, 24*S), (14*S, 13*S), (17*S, 24*S)], fill=255), (249, 115, 22), (254, 240, 138))
    finalize_tok("hazard", c, (38, 12, 10))

    # 4) 장애물 바위 (다면체 각진 바위 + 균열선 + 이끼)
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.polygon([(6*S, 29*S), (9*S, 14*S), (19*S, 7*S), (31*S, 13*S), (35*S, 28*S), (24*S, 34*S), (11*S, 34*S)], fill=255), (102, 110, 120), (178, 188, 198), (44, 48, 58), tex_grain=0.18)
    shade_shape(c, lambda d: d.polygon([(18*S, 15*S), (30*S, 16*S), (33*S, 27*S), (22*S, 28*S)], fill=255), (84, 92, 102), (132, 142, 154))
    shade_shape(c, lambda d: d.ellipse([12*S, 10*S, 23*S, 17*S], fill=255), (78, 124, 62), (136, 184, 98), tex_grain=0.14)

    def d_rock(img: Image.Image) -> None:
        p = img.load()
        for cx, cy in [(18, 19), (19, 20), (20, 21), (20, 22), (21, 23), (17, 22), (16, 23)]:
            p[cx, cy] = (46, 52, 62, 255)

    finalize_tok("obstacle", c, (22, 24, 30), d_rock)

    # 5) 의식의 돌 (목표물 제단)
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.polygon([(10*S, 35*S), (13*S, 11*S), (20*S, 5*S), (27*S, 11*S), (30*S, 35*S)], fill=255), (84, 72, 102), (154, 138, 184), (36, 30, 50), tex_grain=0.14)
    shade_shape(c, lambda d: d.polygon([(20*S, 12*S), (25*S, 20*S), (20*S, 28*S), (15*S, 20*S)], fill=255), (192, 132, 252), (245, 208, 254), (107, 33, 168))
    finalize_tok("objective", c, (24, 14, 38))

    # 6) 황금 동전 (기둥 각인 + 반짝임)
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.ellipse([8*S, 8*S, 32*S, 32*S], fill=255), (234, 179, 8), (254, 240, 138), (161, 98, 7))
    shade_shape(c, lambda d: d.ellipse([12*S, 12*S, 28*S, 28*S], fill=255), (202, 138, 4), (253, 224, 71), (133, 77, 14))
    shade_shape(c, lambda d: d.rectangle([18*S, 14*S, 22*S, 26*S], fill=255), (254, 240, 138), (255, 252, 220))
    finalize_tok("coin", c, (56, 32, 8))

    # 7) 보물상자
    c = Image.new("RGBA", (40 * S, 40 * S), (0, 0, 0, 0))
    shade_shape(c, lambda d: d.rectangle([7*S, 14*S, 33*S, 33*S], fill=255), (146, 86, 42), (204, 132, 72), (76, 42, 20), tex_grain=0.10)
    shade_shape(c, lambda d: d.pieslice([7*S, 7*S, 33*S, 22*S], 180, 360, fill=255), (166, 100, 48), (222, 148, 82))
    shade_shape(c, lambda d: d.rectangle([7*S, 17*S, 33*S, 20*S], fill=255), (234, 179, 8), (254, 240, 138))
    shade_shape(c, lambda d: d.rectangle([18*S, 17*S, 22*S, 24*S], fill=255), (250, 204, 21), (254, 249, 195))
    finalize_tok("treasure", c, (42, 22, 10))

    return results


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)

    heroes = [build_hero_pixel(h) for h in ("rg", "ha", "de", "vw")]
    monsters = [
        build_vermling_from_art(),
        build_zealot_from_art(),
        build_giant_viper_from_art(),
        build_stone_golem_from_art(),
        build_blood_tumor_from_art(),
    ]
    tokens = list(build_tokens_v2().values())

    # 검수 시트에는 실제 스트립의 Frame 1(눈/불꽃/독방울 등 스파크 포함)을 4x NEAREST 확대로 출력
    scale = 4
    sheet = Image.new("RGBA", (1420, 960), (26, 30, 42, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, strip in enumerate(heroes):
        fw = strip.width // 4
        frame = strip.crop((fw * 2, 0, fw * 3, strip.height))
        big = frame.resize((frame.width * scale, frame.height * scale), Image.Resampling.NEAREST)
        x = 30 + idx * 250
        y = 30
        draw.rectangle([x - 4, y - 4, x + big.width + 4, y + big.height + 4], outline=(100, 116, 139, 255))
        sheet.paste(big, (x, y), big)

    for idx, strip in enumerate(monsters):
        fw = strip.width // 4
        frame = strip.crop((fw * 1, 0, fw * 2, strip.height))
        big = frame.resize((frame.width * scale, frame.height * scale), Image.Resampling.NEAREST)
        x = 30 + idx * 270
        y = 330
        draw.rectangle([x - 4, y - 4, x + big.width + 4, y + big.height + 4], outline=(100, 116, 139, 255))
        sheet.paste(big, (x, y), big)

    for idx, img in enumerate(tokens):
        big = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
        x = 30 + idx * 190
        y = 680
        draw.rectangle([x - 4, y - 4, x + big.width + 4, y + big.height + 4], outline=(100, 116, 139, 255))
        sheet.paste(big, (x, y), big)

    sheet.save(PREVIEW_PATH, "PNG")
    print(f"PREVIEW_SHEET_SAVED: {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
