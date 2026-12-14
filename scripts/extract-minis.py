#!/usr/bin/env python3
"""
크로마키(초록/마젠타) 배경을 정밀 제거해 320x380 투명 PNG 미니어처로 추출하는 스크립트.
모서리·외곽 BFS + 내부 고립된 순수 크로마키 틈새 제거 + 경계 2px 디프린지(de-spill) 적용.
"""

from collections import deque
import os
import sys
from PIL import Image


TARGET_W = 320
TARGET_H = 380
BOTTOM_PAD = 10
SIDE_PAD = 10


def chroma_score(r: int, g: int, b: int, key: str) -> float:
    if key == "green":
        # 순수 초록(#00FF00)일수록 점수가 255에 가까움
        return float(g - max(r, b)) if g >= 95 else -999.0
    else:
        # 순수 마젠타(#FF00FF)일수록 점수가 255에 가까움
        return float(min(r, b) - g) if (r >= 95 and b >= 95) else -999.0


def extract_miniature(src_path: str, dst_path: str, key: str) -> None:
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    px = img.load()

    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_seed_or_connected_bg(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return chroma_score(r, g, b, key) >= 28.0

    # 외곽 1px 테두리 전체에서 크로마키 시드 수집
    for x in range(w):
        for y in (0, h - 1):
            if not bg[y][x] and is_seed_or_connected_bg(x, y):
                bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not bg[y][x] and is_seed_or_connected_bg(x, y):
                bg[y][x] = True
                q.append((x, y))

    # BFS로 외곽 연결 배경 확장
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                if is_seed_or_connected_bg(nx, ny):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # 팔/다리/사슬 사이 갇힌 순수 크로마키 틈새도 제거
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, _ = px[x, y]
                if chroma_score(r, g, b, key) >= 72.0:
                    bg[y][x] = True

    # 알파 적용 및 경계 2px 디프린지(색상 번짐 억제 + 소프트 페더링)
    # 1단계: 배경과의 맨해튼 거리 계산 (0=배경, 1=경계 바로 앞, 2=두번째 픽셀)
    dist = [[99] * w for _ in range(h)]
    dq: deque[tuple[int, int]] = deque()
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                dist[y][x] = 0
                dq.append((x, y))
                px[x, y] = (0, 0, 0, 0)

    while dq:
        cx, cy = dq.popleft()
        cd = dist[cy][cx]
        if cd >= 2:
            continue
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and dist[ny][nx] > cd + 1:
                dist[ny][nx] = cd + 1
                dq.append((nx, ny))

    for y in range(h):
        for x in range(w):
            d = dist[y][x]
            if d == 0:
                continue
            r, g, b, a = px[x, y]
            sc = chroma_score(r, g, b, key)
            if d <= 2:
                # 경계 픽셀: 잔여 크로마키 색 성분(spill) 제거
                if key == "green":
                    g = min(g, int(max(r, b) * (0.94 if d == 1 else 1.02)))
                else:
                    lim = int(g * (1.06 if d == 1 else 1.14) + 14)
                    r = min(r, max(r, lim) if r < lim else lim)
                    b = min(b, max(b, lim) if b < lim else lim)
                if d == 1 and sc > 8.0:
                    # 배경색 잔영이 큰 1px 경계는 반투명 페더링
                    alpha_ratio = max(0.18, 1.0 - (sc - 8.0) / 26.0)
                    a = int(a * alpha_ratio)
                px[x, y] = (r, g, b, a)
            elif sc > 20.0:
                # 내부 안티앨리어싱 약한 스필 억제
                if key == "green":
                    g = min(g, max(r, b) + 12)
                else:
                    lim = g + 18
                    r = min(r, lim)
                    b = min(b, lim)
                px[x, y] = (r, g, b, a)

    # 고립된 1~2px 배경 노이즈 섬 제거 (단순 4이웃 체크)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if px[x, y][3] > 0:
                transparent_nbrs = sum(
                    1
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                    if px[nx, ny][3] == 0
                )
                if transparent_nbrs == 4:
                    px[x, y] = (0, 0, 0, 0)

    # 알파 > 20 바운딩 박스 크롭
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 20:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y

    if max_x < min_x or max_y < min_y:
        raise RuntimeError(f"추출된 전경 픽셀이 없습니다: {src_path}")

    cropped = img.crop((min_x, min_y, max_x + 1, max_y + 1))
    cw, ch = cropped.size
    avail_w = TARGET_W - SIDE_PAD * 2
    avail_h = TARGET_H - BOTTOM_PAD - 8
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (TARGET_W, TARGET_H), (0, 0, 0, 0))
    paste_x = (TARGET_W - nw) // 2
    paste_y = TARGET_H - BOTTOM_PAD - nh
    canvas.paste(resized, (paste_x, paste_y), resized)

    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    canvas.save(dst_path, "PNG", optimize=True)
    print(f"OK: {os.path.basename(dst_path)} ({cw}x{ch} -> {nw}x{nh})")


if __name__ == "__main__":
    # 사용법: python extract-minis.py <src> <dst> <green|magenta>
    if len(sys.argv) != 4:
        print("Usage: python extract-minis.py <src> <dst> <green|magenta>")
        sys.exit(1)
    extract_miniature(sys.argv[1], sys.argv[2], sys.argv[3])
