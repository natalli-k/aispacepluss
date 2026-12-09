"""다큐미 3문서 대조 — 선하증권(B/L) · 상업송장(Invoice) · 데빗노트(Debit Note).

데모의 1단계. 여기서 '일치'가 나와야만 다음(온체인 기록·정산)으로 넘어간다.
실제 제품에서는 PDF 파서가 채우는 자리를, 데모에서는 JSON 파일이 대신한다.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Any

# 국제물류에서 실제로 쓰는 정산 항목 코드 (허용 목록)
ALLOWED_CHARGE_CODES = {
    "THC",  # Terminal Handling Charge
    "CFS",  # Container Freight Station
    "DOC",  # Document Fee
    "DO",  # Delivery Order Fee
    "BAF",  # Bunker Adjustment Factor
    "CAF",  # Currency Adjustment Factor
    "WHF",  # Warehouse Fee
    "CUSTOMS",  # 통관 대행료
}

OK, DIFF, NA = "일치", "차이", "확인불가"

# 화면·외부 공유에 쓰는 항목 이름. 값(금액·문서번호) 없이 '무엇이 다른지'만 말한다.
ITEM_NAMES = {
    "BL_NO": "B/L 번호",
    "CNTR": "컨테이너 번호",
    "CUR": "통화",
    "TOTAL": "데빗노트 합계",
    "CODE": "청구 항목 코드",
    "DUP": "중복 청구",
}


@dataclass
class Check:
    code: str
    label: str
    result: str
    detail: str  # 로컬 확인용 — 금액·문서번호가 들어 있다. 화면에 그대로 내보내지 않는다.
    public: str = ""  # 화면·외부 공유용 — 값 없는 설명

    @property
    def failed(self) -> bool:
        return self.result == DIFF


def item_name(code: str) -> str:
    return ITEM_NAMES.get(code, code)


def diff_items(checks: list["Check"]) -> list[str]:
    """차이 난 항목의 이름만 — 예: ['컨테이너 번호 불일치', '데빗노트 합계 불일치']"""
    return [f"{item_name(c.code)} 불일치" for c in checks if c.failed]


def display_line(c: "Check") -> str:
    """화면에 그대로 내보내도 되는 한 줄 (금액·문서번호 없음)."""
    if c.failed:
        return f"{item_name(c.code)} 불일치 — {c.public}"
    return f"{c.label} — {c.public or c.result}"


def _num(v: Any) -> float | None:
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None


def cross_check(doc: dict[str, Any]) -> list[Check]:
    bl = doc.get("bl", {})
    inv = doc.get("invoice", {})
    dn = doc.get("debitNote", {})
    checks: list[Check] = []

    # 1) B/L 번호가 세 문서에서 같은가
    bl_nos = {bl.get("blNo"), inv.get("blNo"), dn.get("blNo")}
    if None in bl_nos:
        checks.append(
            Check("BL_NO", "B/L 번호 일치", NA, "문서에 B/L 번호가 비어 있음", "번호가 비어 있음")
        )
    elif len(bl_nos) == 1:
        checks.append(Check("BL_NO", "B/L 번호 일치", OK, bl.get("blNo", ""), "세 문서 동일"))
    else:
        checks.append(
            Check(
                "BL_NO",
                "B/L 번호 일치",
                DIFF,
                f"문서마다 다름: {sorted(bl_nos)}",
                "세 문서의 번호가 서로 다름",
            )
        )

    # 2) 컨테이너 번호
    cntrs = {bl.get("containerNo"), inv.get("containerNo"), dn.get("containerNo")}
    if None in cntrs:
        checks.append(Check("CNTR", "컨테이너 번호 일치", NA, "번호가 비어 있음", "번호가 비어 있음"))
    elif len(cntrs) == 1:
        checks.append(
            Check("CNTR", "컨테이너 번호 일치", OK, bl.get("containerNo", ""), "세 문서 동일")
        )
    else:
        checks.append(
            Check(
                "CNTR",
                "컨테이너 번호 일치",
                DIFF,
                f"문서마다 다름: {sorted(cntrs)}",
                "문서마다 번호가 다름",
            )
        )

    # 3) 통화
    c_inv, c_dn = inv.get("currency"), dn.get("currency")
    if not c_inv or not c_dn:
        checks.append(Check("CUR", "통화 일치", NA, "통화 표기가 없음", "통화 표기가 없음"))
    elif c_inv == c_dn:
        checks.append(Check("CUR", "통화 일치", OK, c_dn, "송장·데빗노트 동일"))
    else:
        checks.append(
            Check("CUR", "통화 일치", DIFF, f"송장 {c_inv} / 데빗노트 {c_dn}", "송장과 데빗노트의 통화가 다름")
        )

    # 4) 데빗노트 합계 = 항목 합
    lines = dn.get("lines") or []
    line_sum = 0.0
    for ln in lines:
        up, qty = _num(ln.get("unitPrice")), _num(ln.get("qty")) or 0.0
        if up is None:
            continue
        line_sum += up * qty
    total = _num(dn.get("total"))
    if total is None:
        checks.append(Check("TOTAL", "데빗노트 합계 검산", NA, "합계가 비어 있음", "합계가 비어 있음"))
    elif abs(line_sum - total) <= 0.01:
        checks.append(
            Check(
                "TOTAL",
                "데빗노트 합계 검산",
                OK,
                f"{total:,.2f} (항목 합과 일치)",
                "청구 합계 = 항목 합",
            )
        )
    else:
        checks.append(
            Check(
                "TOTAL",
                "데빗노트 합계 검산",
                DIFF,
                f"청구 합계 {total:,.2f} ≠ 항목 합 {line_sum:,.2f} (차액 {total - line_sum:,.2f})",
                "청구 합계와 항목 합이 다름",
            )
        )

    # 5) 청구 코드가 실제 정산 항목인가
    codes = [ln.get("code") for ln in lines]
    unknown = [c for c in codes if c not in ALLOWED_CHARGE_CODES]
    if unknown:
        checks.append(
            Check(
                "CODE",
                "청구 항목 코드 검증",
                DIFF,
                f"모르는 코드: {unknown}",
                f"허용 목록에 없는 코드 {len(unknown)}건",
            )
        )
    else:
        checks.append(
            Check(
                "CODE",
                "청구 항목 코드 검증",
                OK,
                ", ".join(str(c) for c in codes),
                f"모두 표준 정산 항목 ({len(codes)}건)",
            )
        )

    # 6) 같은 항목이 두 번 청구되지 않았는가
    seen, dup = set(), set()
    for c in codes:
        if c in seen:
            dup.add(c)
        seen.add(c)
    if dup:
        checks.append(
            Check("DUP", "중복 청구 확인", DIFF, f"중복: {sorted(dup)}", "같은 항목이 두 번 청구됨")
        )
    else:
        checks.append(Check("DUP", "중복 청구 확인", OK, "중복 없음", "중복 없음"))

    return checks


def verdict(checks: list[Check]) -> bool:
    """차이(DIFF)가 하나도 없어야 통과. 확인불가는 통과로 보되 화면에 남긴다."""
    return not any(c.failed for c in checks)


def as_dicts(checks: list[Check]) -> list[dict[str, Any]]:
    return [asdict(c) for c in checks]
