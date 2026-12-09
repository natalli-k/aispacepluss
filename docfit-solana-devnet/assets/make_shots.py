#!/usr/bin/env python3
"""실행 로그를 화면 캡처 형태의 PNG로 만든다 (PIL + Noto Sans KR).

로그 파일의 글자를 그대로 옮겨 그린다 — 없는 내용을 더하지 않는다.
  python3 assets/make_shots.py
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/pickle-hwp/NotoSansMonoCJKkr-Regular.otf"
FONT_UI = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"

NAVY = (0, 28, 107)        # #001C6B
BLUE = (15, 98, 254)       # #0F62FE
GOLD = (224, 163, 60)      # #E0A33C
PAPER = (244, 242, 237)    # #F4F2ED
INK = (23, 32, 48)
MUTED = (110, 120, 138)
RED = (180, 35, 24)
GREEN = (15, 110, 70)
RULE = (206, 203, 196)

FS, LH = 17, 27


def mono(size: int = FS) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, size)


def ui(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_UI, size)


def line_color(s: str) -> tuple[int, int, int]:
    if s.startswith("─"):
        return RULE
    if "✕" in s:
        return RED
    if "✓" in s:
        return GREEN
    if "explorer" in s:
        return BLUE
    if s.strip()[:1] in "①②③④⑤":
        return NAVY
    return INK


def glyph_fix(s: str) -> str:
    """모노 폰트에 없는 ✕ 글자는 × 로 그린다(뜻은 같다)."""
    return s.replace("✕", "×")


def render(log_path: Path, out_path: Path, step: str, title: str, subtitle: str) -> Path:
    text = log_path.read_text(encoding="utf-8").rstrip("\n")
    lines = text.split("\n")
    f_body = mono()
    widths = [f_body.getlength(s) for s in lines] or [600]
    W = int(max(widths) + 140)
    W = max(W, 1080)
    H = 96 + 40 + LH * len(lines) + 62

    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # 상단 브랜드 바
    d.rectangle([0, 0, W, 88], fill=NAVY)
    d.rectangle([0, 88, W, 92], fill=GOLD)
    f_step, f_title = ui(26), ui(27)
    d.text((44, 22), step, font=f_step, fill=GOLD, stroke_width=1, stroke_fill=GOLD)
    tx = 44 + f_step.getlength(step) + 18
    d.text((tx, 20), title, font=f_title, fill=(255, 255, 255), stroke_width=1, stroke_fill=(255, 255, 255))
    d.text((tx, 55), subtitle, font=ui(16), fill=(196, 208, 236))

    y = 88 + 30
    for s in lines:
        if s.startswith("─"):
            d.line([(44, y + LH // 2), (W - 44, y + LH // 2)], fill=RULE, width=1)
        else:
            d.text((44, y), glyph_fix(s), font=f_body, fill=line_color(s))
        y += LH

    cap = "ORBIQ · DoQme Pay · Solana Devnet  |  위 글자는 실제 실행 로그를 그대로 옮긴 화면입니다."
    d.text((44, H - 40), cap, font=ui(14), fill=MUTED)
    img.save(out_path, "PNG")
    return out_path


def main() -> int:
    ev = ROOT / "out" / "evidence"
    logs = sorted(ev.glob("run-*.log"))
    mis = sorted(ev.glob("mismatch-run-*.log"))
    if not logs or not mis:
        print("로그 파일이 없습니다. demo.py 를 먼저 실행하세요.")
        return 1
    a = render(
        mis[-1],
        ev / "shot-1-block-2026-12-04.png",
        "①",
        "서류가 틀리면 — 어느 항목이 다른지만 말하고 멈춘다",
        "불일치 픽스처 실행 · 종료코드 2 · 온체인 전송 없음",
    )
    b = render(
        logs[-1],
        ev / "shot-2-run-hmac-2026-12-04.png",
        "②③④",
        "정산서 지문(HMAC-SHA256 + 가명) 기록 → 이체 → 결제 감지",
        "정상 문서 실행 · Devnet · 트랜잭션 2건 finalized · 키·salt 미노출",
    )
    print(a)
    print(b)
    return 0


if __name__ == "__main__":
    sys.exit(main())
