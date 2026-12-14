#!/usr/bin/env python3
"""
공식 몬스터 스탯 카드 중앙 원작 일러스트를 정방향 회전·고해상도 선명화하여
3D 입체 아크릴/다이컷 스탠디 투명 PNG(320x380)로 생성하는 스크립트.
"""

import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

BASE_DIR = r"c:\Users\DW-PC\CascadeProjects\gloomhaven-jotl"
SRC_DIR = os.path.join(BASE_DIR, "public", "assets", "monster-stat-cards", "jaws-of-the-lion")
OUT_DIR = os.path.join(BASE_DIR, "public", "assets", "minis")

TARGET_W = 320
TARGET_H = 380
BOTTOM_PAD = 10

SPECS = [
    ("vermling_raider", "jl-vermling-raider-0.png", 90, False, (52, 42, 34), (218, 178, 112)),
    ("zealot", "jl-zealot-0.png", 90, False, (76, 22, 28), (235, 110, 96)),
    ("giant_viper", "jl-giant-viper-0.png", 90, False, (28, 64, 48), (110, 224, 160)),
    ("stone_golem", "jl-stone-golem-0.png", 90, False, (46, 56, 68), (125, 198, 255)),
    ("blood_tumor", "jl-blood-tumor-0.png", -90, True, (84, 16, 28), (248, 113, 113)),
]


def build_arch_mask(w: int, h: int, is_boss: bool) -> Image.Image:
    """4x 슈퍼샘플링으로 고딕/왕관 아치 + 하단 테이퍼 스탠디 실루엣 마스크 생성"""
    ss = 4
    sw, sh = w * ss, h * ss
    mask = Image.new("L", (sw, sh), 0)
    draw = ImageDraw.Draw(mask)

    shoulder_y = int(sh * (0.34 if is_boss else 0.30))
    taper_start_y = int(sh * 0.78)
    bottom_inset = int(sw * 0.08)

    if is_boss:
        # 웅장하고 매끄러운 왕관 고딕 아치 + 하단 테이퍼 실루엣
        pts = [
            (bottom_inset, sh - 1),
            (0, taper_start_y),
            (0, int(sh * 0.32)),
            (int(sw * 0.06), int(sh * 0.20)),
            (int(sw * 0.18), int(sh * 0.10)),
            (int(sw * 0.34), int(sh * 0.04)),
            (int(sw * 0.50), 2),
            (int(sw * 0.66), int(sh * 0.04)),
            (int(sw * 0.82), int(sh * 0.10)),
            (int(sw * 0.94), int(sh * 0.20)),
            (sw - 1, int(sh * 0.32)),
            (sw - 1, taper_start_y),
            (sw - 1 - bottom_inset, sh - 1),
        ]
        draw.polygon(pts, fill=255)
    else:
        # 둥근 고딕 아치 + 하단 테이퍼 실루엣
        draw.pieslice([0, 0, sw - 1, shoulder_y * 2], 180, 360, fill=255)
        draw.polygon(
            [
                (0, shoulder_y),
                (sw - 1, shoulder_y),
                (sw - 1, taper_start_y),
                (sw - 1 - bottom_inset, sh - 1),
                (bottom_inset, sh - 1),
                (0, taper_start_y),
            ],
            fill=255,
        )

    return mask.resize((w, h), Image.Resampling.LANCZOS)


def create_standee(
    out_id: str,
    src_file: str,
    rotate_deg: int,
    is_boss: bool,
    edge_rgb: tuple[int, int, int],
    rim_rgb: tuple[int, int, int],
) -> None:
    src_path = os.path.join(SRC_DIR, src_file)
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size

    # 중앙 금테 안쪽 순수 일러스트만 정밀 크롭
    crop_box = (int(w * 0.368), int(h * 0.368), int(w * 0.632), int(h * 0.632))
    art = img.crop(crop_box).rotate(rotate_deg, expand=True)

    stand_w = 258 if is_boss else 222
    stand_h = 342 if is_boss else 314

    # LANCZOS 업스케일 + UnsharpMask 선명화
    art_scaled = art.resize((stand_w, stand_h), Image.Resampling.LANCZOS)
    art_scaled = art_scaled.filter(ImageFilter.UnsharpMask(radius=1.2, percent=115, threshold=2))

    mask = build_arch_mask(stand_w, stand_h, is_boss)
    front = art_scaled.copy()
    front.putalpha(mask)

    # 전면 입체 셰이딩: 좌상단 반사광 + 하단 접촉 음영 + 대각선 아크릴 광택
    shade = Image.new("RGBA", (stand_w, stand_h), (0, 0, 0, 0))
    spx = shade.load()
    for y in range(stand_h):
        ny = y / max(1, stand_h - 1)
        for x in range(stand_w):
            nx = x / max(1, stand_w - 1)
            # 대각선 아크릴 하이라이트 밴드
            diag = abs((nx * 0.85 + ny * 0.55) - 0.42)
            gloss = max(0.0, 1.0 - diag / 0.14) * 34.0
            # 하단 어두움(스탠드 꽂힘 음영)
            bot_dark = max(0.0, (ny - 0.72) / 0.28) * 95.0
            if bot_dark > gloss:
                spx[x, y] = (8, 10, 16, int(min(130, bot_dark - gloss)))
            elif gloss > 2.0:
                spx[x, y] = (255, 250, 240, int(min(60, gloss)))

    # 반드시 아치 마스크 내부로 셰이딩 알파 클리핑
    shade.putalpha(ImageChops.multiply(shade.getchannel("A"), mask))
    front = Image.alpha_composite(front, shade)
    front_alpha = front.getchannel("A")

    # 전면 테두리 림 하이라이트 (내곽 3px 경계)
    eroded_inner = mask.filter(ImageFilter.MinFilter(7))
    rim_band = ImageChops.subtract(mask, eroded_inner)
    rim_layer = Image.new("RGBA", (stand_w, stand_h), (*rim_rgb, 0))
    rim_alpha = rim_band.point(lambda v: int(v * 0.58))
    rim_layer.putalpha(rim_alpha)
    # 마스크 내부로만 클리핑
    rim_layer.putalpha(ImageChops.multiply(rim_alpha, front_alpha))
    front = Image.alpha_composite(front, rim_layer)

    # 3D 입체 측면 두께(우측·상단으로 오프셋 된 매끈한 베벨 압출)
    depth_dx = 8
    depth_dy = -5
    canvas = Image.new("RGBA", (TARGET_W, TARGET_H), (0, 0, 0, 0))
    base_x = (TARGET_W - stand_w) // 2 - 2
    base_y = TARGET_H - BOTTOM_PAD - stand_h

    for step in range(depth_dx, 0, -1):
        t = step / depth_dx
        ox = base_x + step
        oy = base_y + int(round(depth_dy * t))
        shade_col = (
            int(edge_rgb[0] * (0.48 + 0.40 * (1 - t))),
            int(edge_rgb[1] * (0.48 + 0.40 * (1 - t))),
            int(edge_rgb[2] * (0.48 + 0.40 * (1 - t))),
            255,
        )
        slice_img = Image.new("RGBA", (stand_w, stand_h), shade_col)
        slice_img.putalpha(mask)
        canvas.paste(slice_img, (ox, oy), slice_img)

    # 전면 스탠디 합성
    canvas.paste(front, (base_x, base_y), front)

    os.makedirs(OUT_DIR, exist_ok=True)
    dst_path = os.path.join(OUT_DIR, f"monster-{out_id}.png")
    canvas.save(dst_path, "PNG", optimize=True)
    print(f"OK: monster-{out_id}.png ({stand_w}x{stand_h})")


if __name__ == "__main__":
    for spec in SPECS:
        create_standee(*spec)
