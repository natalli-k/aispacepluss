#!/usr/bin/env python3
"""실행 로그 2개를 터미널 화면 영상(mp4)으로 만든다."""
import os
import subprocess
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
BG = (14, 16, 22)
FG = (226, 230, 238)
DIM = (140, 150, 165)
OK = (110, 214, 150)
BAD = (240, 120, 120)
ACC = (170, 140, 255)
FONT = "/usr/share/fonts/pickle-hwp/NotoSansMonoCJKkr-Regular.otf"
FONT_B = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"

f = ImageFont.truetype(FONT, 21)
fb = ImageFont.truetype(FONT_B, 21)
fh = ImageFont.truetype(FONT_B, 19)
_cache = {}


def mono(size):
    if size not in _cache:
        _cache[size] = ImageFont.truetype(FONT, size)
    return _cache[size]

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(BASE, "out", "video")


def color_for(line):
    if "✕" in line or "차단" in line or "중단" in line or "불일치" in line:
        return BAD
    if "✓" in line or "finalized" in line or "통과" in line:
        return OK
    if "explorer" in line or "메모" in line:
        return ACC
    if line.strip().startswith("─") or "※" in line or line.strip() == "":
        return DIM
    return FG


def frame(lines, title, footer=""):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 46], fill=(30, 33, 44))
    for i, c in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
        d.ellipse([18 + i * 24, 17, 34 + i * 24, 33], fill=c)
    d.text((110, 13), title, font=fh, fill=(200, 206, 218))
    y = 70
    for line in lines:
        line = line.replace("\t", "    ").rstrip()
        fo = f
        size = 21
        while d.textlength(line, font=mono(size)) > W - 56 and size > 12:
            size -= 1
        fo = mono(size)
        d.text((28, y), line, font=fo, fill=color_for(line))
        y += 26
        if y > H - 40:
            break
    if footer:
        d.rectangle([0, H - 34, W, H], fill=(24, 26, 34))
        d.text((28, H - 30), footer, font=fh, fill=DIM)
    return img


def build(segments, fps=10):
    frames = []
    for title, lines, per_line, hold, footer in segments:
        maxlines = (H - 110) // 26
        shown = []
        for line in lines:
            shown.append(line)
            if len(shown) > maxlines:
                shown = shown[-maxlines:]
            img = frame(shown, title, footer)
            frames.extend([img] * max(1, int(per_line * fps)))
        img = frame(shown, title, footer)
        frames.extend([img] * int(hold * fps))
    tmp = os.path.join(OUT, "frames")
    os.makedirs(tmp, exist_ok=True)
    for old in os.listdir(tmp):
        os.remove(os.path.join(tmp, old))
    for i, img in enumerate(frames):
        img.save(os.path.join(tmp, f"f{i:05d}.png"))
    mp4 = os.path.join(OUT, "doqme-devnet-demo.mp4")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps),
         "-i", os.path.join(tmp, "f%05d.png"),
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
         mp4], check=True)
    print(mp4, len(frames), "frames", round(len(frames) / fps, 1), "s")
    return mp4


def read(name):
    with open(os.path.join(OUT, name), encoding="utf-8") as fh_:
        lines = fh_.read().splitlines()
    return [ln.replace(BASE + os.sep, "").replace(BASE, "").replace("✕", "×") for ln in lines]


if __name__ == "__main__":
    block = read("log-1-block.txt")
    run = read("log-2-run.txt")
    segs = [
        ("다큐미 — 서류 3장 대조 (틀린 서류를 넣었을 때)", block, 0.28, 3.2,
         "정산 중단 · 체인 전송 없음 · 종료코드 2"),
        ("다큐미 — 같은 서류 3장, 금액·번호가 모두 맞을 때", run, 0.26, 3.5,
         "Devnet(테스트넷) 실거래 · 2026-12-07 · 실제 자산 아님"),
    ]
    build(segs)
