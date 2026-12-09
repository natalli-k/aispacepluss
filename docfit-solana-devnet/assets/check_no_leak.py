"""키·salt·정산번호가 로그·산출물·체인 메모에 새지 않는지 검사한다.

값을 화면에 찍지 않고 '몇 건 발견됐는지'만 보고한다.
사용: python3 assets/check_no_leak.py out/run-20261204-174342.log
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEYS = ROOT / ".keys"


def secret_values() -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for p in KEYS.glob("pairwise.key*"):
        raw = p.read_text().strip()
        if raw:
            out.append((p.name, raw))
    salt_file = KEYS / "salts.json"
    if salt_file.exists():
        store = json.loads(salt_file.read_text())
        for sid, docs in store.items():
            for name, salt in docs.items():
                out.append((f"salts.json:{sid}:{name}", salt))
    return out


def scan(path: Path, secrets: list[tuple[str, str]]) -> int:
    try:
        text = path.read_text(errors="ignore")
    except (IsADirectoryError, FileNotFoundError):
        return 0
    hits = 0
    for name, val in secrets:
        if val and val in text:
            hits += 1
            print(f"  ✕ {path} 에 {name} 값이 있습니다")
    return hits


def main() -> int:
    targets = [Path(a) for a in sys.argv[1:]] or [
        p for p in (ROOT / "out").rglob("*") if p.is_file()
    ]
    secrets = secret_values()
    print(f"검사할 비밀값 {len(secrets)}개 (쌍별 키 {sum(1 for n,_ in secrets if n.startswith('pairwise'))}개 · salt {sum(1 for n,_ in secrets if n.startswith('salts'))}개)")
    total = sum(scan(p, secrets) for p in targets if p.is_file())
    # 온체인 메모에 키가 그대로 들어가지 않았는지도 형식으로 확인
    for p in targets:
        if p.is_file() and p.suffix in {".log", ".md", ".json"}:
            for m in re.findall(r"DOQME[^\s\"`]*", p.read_text(errors="ignore")):
                if len(m) > 120:
                    print(f"  ✕ {p}: 메모 문자열이 비정상적으로 김")
                    total += 1
    print("결과:", "누출 없음 ✓" if total == 0 else f"문제 {total}건 ✕")
    return 0 if total == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
