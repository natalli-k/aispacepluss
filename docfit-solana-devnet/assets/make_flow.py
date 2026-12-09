#!/usr/bin/env python3
"""제안 문서용 흐름도 PNG를 그린다 (외부 서비스 없이 PIL + Noto Sans KR)."""

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
W, H = 1600, 700
NAVY = (11, 59, 100)
INK = (15, 23, 42)
MUTED = (71, 85, 105)
LIGHT = (148, 163, 184)
BORDER = (219, 227, 238)
RED = (138, 28, 28)
REDB = (240, 180, 180)
REDBG = (255, 247, 247)
TAGBG = (238, 244, 251)


def f(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, size)


def text(d: ImageDraw.ImageDraw, xy, s, size, color=INK, bold=False, anchor="la"):
    d.text(xy, s, font=f(size), fill=color, anchor=anchor, stroke_width=1 if bold else 0, stroke_fill=color)


img = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(img)

text(d, (60, 46), "서류를 검증한 그 자리에서, 돈이 오간다", 44, INK, bold=True)
text(d, (60, 108), "DoQme Pay · Solana Devnet 최소 데모 — 실제로 도는 4단계", 23, MUTED)

cards = [
    ("1", "서류 3장", ["선하증권(B/L) · 상업송장", "· 데빗노트"], "이미 다큐미가 읽는 서류"),
    ("2", "다큐미 대조", ["번호 · 컨테이너 · 통화 ·", "합계 · 중복 청구 확인"], "틀리면 여기서 멈춤"),
    ("3", "정산서 지문 기록", ["확정된 정산서의 루트 지문", "HMAC으로 솔라나에 남긴다"], "키 없인 못 풀림 · 누구나 확인"),
    ("4", "이체 + 영수증", ["파트너에게 정산액 전송,", "트랜잭션 서명이 남는다"], "1초 확정 · 수수료 몇 원"),
]
CW, CH, GAP, Y = 340, 250, 40, 170

for i, (num, title, body, tag) in enumerate(cards):
    x = 60 + i * (CW + GAP)
    d.rounded_rectangle([x, Y, x + CW, Y + CH], radius=16, outline=BORDER, width=2, fill="white")
    d.ellipse([x + 26, Y + 26, x + 26 + 38, Y + 26 + 38], fill=NAVY)
    text(d, (x + 45, Y + 41), num, 21, "white", bold=True, anchor="mm")
    text(d, (x + 26, Y + 82), title, 27, INK, bold=True)
    for j, line in enumerate(body):
        text(d, (x + 26, Y + 132 + j * 30), line, 19, MUTED)
    tw = d.textlength(tag, font=f(16))
    d.rounded_rectangle([x + 26, Y + CH - 52, x + 26 + tw + 26, Y + CH - 22], radius=15, fill=TAGBG)
    text(d, (x + 39, Y + CH - 42), tag, 16, NAVY, bold=True)

for i in range(3):
    cx = 60 + i * (CW + GAP) + CW + GAP // 2
    text(d, (cx, Y + CH // 2), "→", 30, LIGHT, anchor="mm")

# 차단 박스
BY = 470
d.rounded_rectangle([60, BY, W - 60, BY + 104], radius=14, outline=REDB, width=2, fill=REDBG)
text(d, (86, BY + 26), "■ 차단", 22, RED, bold=True)
text(d, (170, BY + 31), "2단계에서 금액이나 서류가 맞지 않으면 3·4단계로 내려가지 않습니다.", 20, RED)
text(d, (170, BY + 67), "돈이 나가기 전에 멈추는 것이 이 제품의 첫 번째 가치입니다.", 20, RED, bold=True)

# 각주
text(d, (60, 606), "실제 서비스와 다른 점은 세 가지뿐 —", 19, LIGHT)
text(d, (60, 640), "달러 코인(USDC) 대신 Devnet SOL 소액 · PDF 대신 파싱된 JSON · 파트너 지갑 대신 코드가 만든 지갑.  나머지 흐름은 같습니다.",
     19, LIGHT)

img.save("documents/solanabusan-2026/assets/flow.png", "PNG")
img.save("documents/solanabusan-2026/assets/솔라나-데모-흐름도.png", "PNG")
print("saved")
