"""정산서(Settlement) 생성 — 이후 모든 단계의 유일한 기준값.

지문(fingerprint)은 **문서별 무작위 salt + 두 회사만 공유하는 쌍별 키(HMAC-SHA256)** 로 만든다.
- 해시 입력(정산번호·금액)이 좁아도 키가 없으면 대입으로 풀 수 없다.
- 문서마다 salt가 달라 같은 금액의 문서라도 지문이 겹치지 않는다.
- 체인에는 항목별 지문이 아니라 그것을 묶은 **루트 지문 하나**만 올린다(가명 8자 포함).
- 원문·문서번호·키·salt는 온체인에 올리지 않고 로컬에만 둔다.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from . import keys as keymod

DOCS = ("bl", "invoice", "debitNote")
ROOT_VERSION = "doqme-root/v1"


def canonical_json(obj: dict[str, Any]) -> str:
    """키 정렬·공백 제거 — 같은 내용이면 언제나 같은 바이트가 나오게 한다."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def doc_fingerprints(
    doc: dict[str, Any],
    *,
    key: bytes | None = None,
    keys_dir: str | Path = keymod.DEFAULT_KEYS_DIR,
    settlement_id: str | None = None,
) -> dict[str, str]:
    """문서 3장의 지문 — 문서별 salt 를 앞에 붙여 HMAC-SHA256."""
    sid = settlement_id or doc["debitNote"]["dnNo"]
    k = key if key is not None else keymod.pair_key(keys_dir)
    salts = keymod.doc_salts(sid, list(DOCS), keys_dir)
    return {name: keymod.hmac_hex(k, canonical_json(doc[name]), salts[name]) for name in DOCS}


def build_settlement(
    doc: dict[str, Any],
    *,
    key: bytes | None = None,
    keys_dir: str | Path = keymod.DEFAULT_KEYS_DIR,
    verified_at: str | None = None,
) -> dict[str, Any]:
    bl = doc["bl"]
    inv = doc["invoice"]
    dn = doc["debitNote"]
    return {
        "version": "doqme-settlement/v2",
        "invoiceNo": dn["dnNo"],
        "blNo": bl["blNo"],
        "containerNo": bl["containerNo"],
        "partner": doc.get("partner", {}).get("name", ""),
        "partnerWallet": doc.get("partner", {}).get("wallet", ""),
        "currency": dn["currency"],
        "amount": round(float(dn["total"]), 2),
        "incoterms": inv.get("incoterms", ""),
        "fingerprintScheme": "hmac-sha256/salt-v1",
        "docFingerprints": doc_fingerprints(doc, key=key, keys_dir=keys_dir),
        "verifiedAt": verified_at or datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def commitment_payload(settlement: dict[str, Any]) -> dict[str, Any]:
    """루트 지문이 묶는 내용 — 문서별 지문 + 정산의 핵심 값.

    `verifiedAt`(실행 시각)은 넣지 않는다. 같은 문서를 다시 확정해도 루트·가명이 같아야
    두 회사가 가명 8자만 비교해서 같은 정산서인지 확인할 수 있다.
    """
    return {
        "v": ROOT_VERSION,
        "docs": [settlement["docFingerprints"][name] for name in DOCS],
        "invoiceNo": settlement["invoiceNo"],
        "blNo": settlement["blNo"],
        "containerNo": settlement["containerNo"],
        "partner": settlement["partner"],
        "partnerWallet": settlement["partnerWallet"],
        "currency": settlement["currency"],
        "amount": settlement["amount"],
        "incoterms": settlement["incoterms"],
    }


def settlement_hash(
    settlement: dict[str, Any],
    *,
    key: bytes | None = None,
    keys_dir: str | Path = keymod.DEFAULT_KEYS_DIR,
) -> str:
    """루트 지문 — 항목별 지문들을 묶은 값 하나. 이것만 체인에 남긴다."""
    k = key if key is not None else keymod.pair_key(keys_dir)
    return keymod.hmac_hex(k, canonical_json(commitment_payload(settlement)))


def memo_anchor(settlement: dict[str, Any], **kw: Any) -> str:
    """온체인 기록용 메모 — 루트 지문 + 가명. 개인정보·문서번호·키·salt 없음.

    정산번호(DN-2026-1201 같은)는 체인에 올리지 않고, 루트 지문 앞 8자를 가명으로 쓴다.
    두 회사는 이 8자만 주고받으면 같은 정산서를 가리키는지 확인할 수 있고,
    제3자는 원래 정산번호도, 지문을 만든 키도 알 수 없다.
    형식: DOQME:v1:<루트 지문 64자>:<가명 8자>
    """
    h = settlement_hash(settlement, **kw)
    return f"DOQME:v1:{h}:{h[:8]}"


def pseudonym(settlement: dict[str, Any], **kw: Any) -> str:
    """대외 공유용 가명 — 정산번호 대신 쓰는 8자."""
    return settlement_hash(settlement, **kw)[:8]


def memo_payment(settlement: dict[str, Any], **kw: Any) -> str:
    """이체 트랜잭션 메모 — 정산번호 평문 없이 가명만."""
    return f"DOQME:PAY:v1:{pseudonym(settlement, **kw)}"
