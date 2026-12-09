"""온체인 트랜잭션을 '읽어서' 확인하는 부분 — 영수증에 실제 금액을 적기 위해."""

from __future__ import annotations

from typing import Any


def summarize_payment(tx: dict[str, Any], reference: str | None = None) -> dict[str, Any]:
    """getTransaction 결과에서 이체 금액·메모·수수료를 뽑아낸다.

    구조가 예상과 다르면 예외 대신 빈 dict를 돌려준다(데모가 멈추지 않게).
    """
    try:
        meta = tx.get("meta") or {}
        msg = tx.get("transaction", {}).get("message", {})
        keys = msg.get("accountKeys") or []
        keys = [k["pubkey"] if isinstance(k, dict) else k for k in keys]
        pre = meta.get("preBalances") or []
        post = meta.get("postBalances") or []

        out: dict[str, Any] = {
            "signature": tx.get("transaction", {}).get("signatures", [None])[0],
            "slot": tx.get("slot"),
            "fee": meta.get("fee"),
            "err": meta.get("err"),
            "accounts": keys,
            "transfers": [],
            "memo": None,
            "reference_seen": bool(reference and reference in keys),
        }

        # 잔액이 줄어든 계정 → 늘어난 계정 (수수료 낸 계정 제외)
        for i, k in enumerate(keys):
            if i >= len(pre) or i >= len(post):
                continue
            delta = post[i] - pre[i]
            if delta > 0:
                out["transfers"].append({"to": k, "lamports": delta})

        # 메모 프로그램이 붙인 문자열은 로그에서 찾는 쪽이 가장 견고하다
        for line in meta.get("logMessages") or []:
            if line.startswith("Program log: ") and "DOQME" in line:
                s = line.replace("Program log: ", "", 1).strip()
                if '"' in s:  # Memo (len 22): "DOQME:PAY:..." → 따옴표 안만
                    s = s.split('"')[1]
                out["memo"] = s
        return out
    except Exception:
        return {}
