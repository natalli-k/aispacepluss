#!/usr/bin/env python3
"""DoQme Pay — Devnet 최소 데모.

  B/L·송장·데빗노트 JSON 3장을 넣으면
  ① 다큐미가 3문서를 대조하고 (틀리면 여기서 차단)
  ② 확정된 정산서의 SHA-256 해시를 Solana Devnet에 기록하고
  ③ 소액(기본 0.001 SOL)을 파트너 주소로 이체한다 (USDC 자리를 SOL로 대신)
  ④ Solana Pay reference로 '그 결제 1건'을 다시 찾아 영수증을 만든다.

실행:
  python3 demo.py --check                    # 내 주소·잔액 확인
  python3 demo.py                            # 정상 문서로 전체 실행
  python3 demo.py --file fixtures/DN-2026-1202_mismatch.json   # 차단되는 모습
  python3 demo.py --dry-run                  # 전송 없이 트랜잭션만 만들어 확인

실제 돈은 오가지 않는다. Devnet(테스트넷) 전용이며 mainnet 주소는 코드에 없다.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from solders.pubkey import Pubkey

from doqme import chain, keys as keymod, settlement as st
from doqme.inspect_tx import summarize_payment
from doqme.rpc import Rpc
from doqme.verify import DIFF, NA, OK, cross_check, diff_items, display_line, verdict

ROOT = Path(__file__).resolve().parent
DEFAULT_DOC = ROOT / "fixtures" / "DN-2026-1201.json"
DEFAULT_KEY = Path("keys/devnet-demo.json")
DEMO_SOL = 1_000_000  # 0.001 SOL — Devnet 전송용 표시 금액

BAR = "─" * 64


def hr(title: str = "") -> None:
    print(f"\n{BAR}")
    if title:
        print(title)
        print(BAR)


def mark(result: str) -> str:
    return {OK: "✓", DIFF: "✕", NA: "?"}.get(result, "·")


def step1(doc: dict, show_values: bool = False) -> list:
    hr("① 다큐미 — 서류 3장 대조")
    checks = cross_check(doc)
    for c in checks:
        print(f"  {mark(c.result)} {display_line(c)}")
        if show_values and c.detail:
            print(f"      ↳ {c.result}: {c.detail}")
    passed = verdict(checks)
    print(f"\n  판정: {'통과 — 정산으로 진행' if passed else '차단 — 사람이 확인해야 함'}")
    if not passed:
        items = diff_items(checks)
        print(f"\n  불일치 항목 ({len(items)}건)")
        for name in items:
            print(f"   ✕ {name}")
        print("\n  ※ 화면에는 항목 이름만 표시됩니다. 금액·문서번호는 출력하지 않습니다.")
    return checks


def step2(doc: dict, key: bytes, keys_dir: str) -> tuple[dict, str, str]:
    hr("② 정산서 확정 — HMAC 지문 만들기")
    s = st.build_settlement(doc, key=key, keys_dir=keys_dir)
    h = st.settlement_hash(s, key=key)
    memo = st.memo_anchor(s, key=key)
    print(f"  정산번호 : {s['invoiceNo']}  (로컬에만 있음)")
    print(f"  금액     : {s['currency']} {s['amount']:,.2f}  (로컬에만 있음)")
    print("  지문 방식: HMAC-SHA256 — 문서별 salt + 두 회사만 공유하는 쌍별 키")
    for name, label in (("bl", "B/L      "), ("invoice", "송장     "), ("debitNote", "데빗노트 ")):
        print(f"    {label}: {s['docFingerprints'][name][:16]}…  (문서별 salt 적용)")
    print(f"  루트 지문: {h}")
    print(f"  가명     : {st.pseudonym(s, key=key)}  (대외 공유·온체인용 — 정산번호 대신)")
    print(f"  체인 기록: {memo}")
    print("  ※ 올리는 것: 루트 지문·가명. 올리지 않는 것: 정산번호(DN)·B/L 원본·화주 상호·품명")
    print("  ※ 키·salt는 .keys/ 로컬 파일에만 있고 화면·로그·체인에 남기지 않습니다.")
    return s, h, memo


def main() -> int:
    ap = argparse.ArgumentParser(description="DoQme Pay Devnet 데모")
    ap.add_argument("--file", default=str(DEFAULT_DOC), help="정산 문서 JSON")
    ap.add_argument("--keypair", default=str(DEFAULT_KEY), help="지갑 파일(로컬 전용)")
    ap.add_argument("--partner-wallet", default=None, help="수취 지갑 주소(기본: 문서 값)")
    ap.add_argument("--amount-lamports", type=int, default=DEMO_SOL, help="이체할 lamports")
    ap.add_argument("--dry-run", action="store_true", help="전송 없이 트랜잭션만 생성")
    ap.add_argument("--check", action="store_true", help="주소·잔액만 확인")
    ap.add_argument("--verify-only", action="store_true", help="1단계 대조만")
    ap.add_argument("--show-values", action="store_true", help="대조 상세에 금액·문서번호까지 표시(로컬 확인용)")
    ap.add_argument("--keys-dir", default=str(keymod.DEFAULT_KEYS_DIR), help="쌍별 키·문서 salt 보관 폴더(로컬 전용)")
    ap.add_argument("--partner-key-id", default="default", help="쌍별 키 이름(거래 상대별 분리 보관)")
    ap.add_argument("--rpc", default=None)
    args = ap.parse_args()

    rpc = Rpc(args.rpc) if args.rpc else Rpc()

    kp = chain.create_keypair(args.keypair) if not Path(args.keypair).exists() else chain.load_keypair(args.keypair)

    if args.check:
        bal = rpc.balance(str(kp.pubkey()))
        print(f"지갑 주소 : {kp.pubkey()}")
        print(f"Devnet 잔액: {bal / chain.LAMPORTS_PER_SOL:.9f} SOL ({bal} lamports)")
        print(f"explorer  : https://explorer.solana.com/address/{kp.pubkey()}?cluster=devnet")
        print("※ 이 주소는 Devnet 테스트 전용입니다. 실제 자산을 보내지 마세요.")
        return 0

    doc = json.loads(Path(args.file).read_text())

    checks = step1(doc, show_values=args.show_values)
    if not verdict(checks):
        hr("정산 중단")
        print("  금액·서류가 맞지 않아 온체인 기록과 이체를 하지 않았습니다.")
        print("  (사람이 확인하고 고친 뒤 다시 실행합니다 — 다큐미 업무등급 B)")
        return 2
    if args.verify_only:
        return 0

    pair_key = keymod.pair_key(args.keys_dir, partner=args.partner_key_id)
    s, sha, memo = step2(doc, pair_key, args.keys_dir)

    partner = args.partner_wallet or s.get("partnerWallet")
    try:
        partner_pk = Pubkey.from_string(partner)
    except Exception:
        print(f"\n수취 지갑 주소가 올바르지 않습니다: {partner!r}")
        return 2

    # Solana Pay reference — 건별로 하나뿐인 주소
    ref = chain.new_reference()

    bal = rpc.balance(str(kp.pubkey()))
    print(f"\n  지갑 잔액: {bal / chain.LAMPORTS_PER_SOL:.9f} SOL")

    if args.dry_run:
        hr("③④ 준비된 트랜잭션 (전송하지 않음)")
        bh = rpc.latest_blockhash()
        anchor = chain.build_memo_tx(kp, memo, bh)
        pay = chain.build_transfer_tx(
            kp,
            partner_pk,
            args.amount_lamports,
            bh,
            reference=ref,
            memo=st.memo_payment(s, key=pair_key),
        )
        print(f"  [1] 기록 tx 서명: {anchor.signatures[0]}")
        print(f"      크기 {len(bytes(anchor))} bytes")
        print(f"  [2] 이체 tx 서명: {pay.signatures[0]}")
        print(f"      크기 {len(bytes(pay))} bytes, 수취 {partner_pk}, {args.amount_lamports} lamports")
        print(f"      reference {ref}")
        print("  전송하지 않았습니다(--dry-run).")
        return 0

    if bal == 0:
        hr("잔액 없음")
        print("  Devnet SOL이 없어 트랜잭션 수수료를 낼 수 없습니다.")
        print(f"  주소 {kp.pubkey()} 에 테스트 SOL을 받은 뒤 다시 실행하세요.")
        print("  (faucet.solana.com — 1 SOL 요청. 무료·실제 돈 아님)")
        return 3

    results: dict = {"invoiceNo": s["invoiceNo"], "settlement": s, "rootFingerprint": sha, "memo": memo}

    # ③ 온체인 기록
    hr("③ Devnet에 정산서 루트 지문 기록 (메모 트랜잭션)")
    tx1 = chain.build_memo_tx(kp, memo, rpc.latest_blockhash())
    r1 = chain.send(rpc, tx1, "anchor")
    print(f"  서명: {r1['signature']}")
    print(f"  슬롯: {r1['slot']}  상태: {r1['confirmationStatus']}")
    print(f"  explorer: {r1['explorer']}")
    results["anchor"] = r1

    # ④ 이체 (실제 서비스의 USDC 자리 — Devnet에서는 SOL 소액)
    hr("④ 정산 실행 (Devnet SOL 소액 이체 · USDC 자리)")
    tx2 = chain.build_transfer_tx(
        kp,
        partner_pk,
        args.amount_lamports,
        rpc.latest_blockhash(),
        reference=ref,
        memo=st.memo_payment(s, key=pair_key),
    )
    r2 = chain.send(rpc, tx2, "payment")
    print(f"  수취: {partner_pk}  금액: {args.amount_lamports} lamports")
    print(f"  서명: {r2['signature']}")
    print(f"  explorer: {r2['explorer']}")
    results["payment"] = r2

    # ⑤ reference로 결제 감지 — 그리고 체인에서 직접 읽어 금액을 확인한다
    hr("⑤ 결제 감지 — Solana Pay reference로 이 건만 조회")
    sigs = rpc.signatures_for_address(str(ref))
    print(f"  reference 주소 {ref} 로 조회된 거래: {len(sigs)}건")
    verified: dict = {}
    if sigs:
        top = sigs[0]["signature"]
        print(f"   - {top}")
        summary = summarize_payment(rpc.transaction(top) or {}, reference=str(ref))
        if summary:
            got = [t for t in summary["transfers"] if t["to"] == str(partner_pk)]
            amount = got[0]["lamports"] if got else 0
            print(f"     체인에서 확인: 수취 {partner_pk} 에 +{amount:,} lamports"
                  f" / 수수료 {summary.get('fee'):,} lamports")
            print(f"     메모: {summary.get('memo')}")
            print(f"     reference 포함: {summary.get('reference_seen')}")
            verified = summary
        else:
            print("     (트랜잭션 내용을 읽지 못했습니다)")
    results["reference"] = str(ref)
    results["detected"] = [x["signature"] for x in sigs]
    results["verified"] = verified

    # 영수증 저장
    out = ROOT / "out" / s["invoiceNo"]
    out.mkdir(parents=True, exist_ok=True)
    (out / "settlement.json").write_text(json.dumps(s, ensure_ascii=False, indent=2))
    (out / "run.json").write_text(json.dumps(results, ensure_ascii=False, indent=2))
    receipt = render_receipt(results, partner_pk, args.amount_lamports, pair_key)
    (out / "receipt.md").write_text(receipt)
    hr("영수증")
    print(f"  {out / 'receipt.md'}")
    print(f"  {out / 'run.json'}")
    return 0


def render_receipt(results: dict, partner: Pubkey, lamports: int, key: bytes) -> str:
    s = results["settlement"]
    a, p = results["anchor"], results["payment"]
    pn = st.pseudonym(s, key=key)
    v = results.get("verified") or {}
    chain_line = (
        f"- 체인에서 재확인: 수취 `{partner}` 에 +{lamports:,} lamports, 수수료 {v.get('fee', '?')} lamports, "
        f"메모 `{v.get('memo')}`\n"
        if v
        else "- 체인에서 재확인: (이번 실행에서는 읽지 못함)\n"
    )
    return f"""# DoQme Pay 정산 영수증 (Devnet)

- 정산번호: **{s['invoiceNo']}** (로컬·영수증에만 있음 — 온체인에는 없음)
- 가명(대외 공유·온체인): `{pn}`
- B/L No.: {s['blNo']} / 컨테이너 {s['containerNo']}
- 청구 금액: {s['currency']} {s['amount']:,.2f}
- 루트 지문(HMAC-SHA256, 문서별 salt + 쌍별 키): `{results['rootFingerprint']}`
- 검증 시각(UTC): {s['verifiedAt']}

## 온체인 기록

| 단계 | 트랜잭션 서명 | Explorer |
|---|---|---|
| 정산서 지문 기록 | `{a['signature']}` | {a['explorer']} |
| 정산 이체(Devnet SOL {lamports} lamports) | `{p['signature']}` | {p['explorer']} |

- 수취 주소: `{partner}`
- Solana Pay reference: `{results['reference']}`
{chain_line}- 체인: devnet (실제 자금 아님)
- 온체인 메모에는 정산번호(DN)를 넣지 않았습니다. 루트 지문과 가명 `{pn}` 만 남았습니다.
- 쌍별 키와 문서 salt는 `.keys/` 로컬 파일에만 있으며 이 영수증·로그·체인에 남지 않습니다.

## 이 영수증이 말하는 것

루트 지문 `{results['rootFingerprint'][:16]}…` 는 위 첫 번째 트랜잭션이 기록된 시점에 존재했고,
그 뒤 내용이 바뀌지 않았다. 키를 가진 두 회사만 같은 지문을 다시 계산해 대조할 수 있다. 두 번째 트랜잭션은 그 정산서에 대응하는 이체 1건이며,
reference 주소로 다시 조회하면 이 건만 따로 찾을 수 있다.
"""


if __name__ == "__main__":
    sys.exit(main())
