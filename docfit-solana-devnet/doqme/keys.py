"""지문 계산용 비밀값 — 쌍별 키(pairwise key)와 문서별 salt.

- **쌍별 키**: 오르빅↔파트너 두 회사만 공유하는 32바이트 HMAC 키.
  제3자는 이 키가 없으면 같은 입력으로 같은 지문을 만들 수 없다(대입 공격 차단).
- **문서별 salt**: 문서 1장마다 새로 만드는 16바이트 난수. 같은 내용의 문서라도
  정산 건마다 지문이 달라진다. 두 회사가 그 문서와 함께 salt를 주고받아 보관한다.

두 값 모두 로컬 `.keys/` 에만 두고 체인·화면·로그·저장소에 남기지 않는다.
`.gitignore` 에 `.keys/` 가 들어 있다.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
from pathlib import Path

DEFAULT_KEYS_DIR = Path(".keys")
PAIR_KEY_FILE = "pairwise.key"
SALT_FILE = "salts.json"


def _ensure_dir(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(path, 0o700)
    except OSError:
        pass
    return path


def _write_private(path: Path, text: str) -> None:
    path.write_text(text)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def pair_key(keys_dir: str | Path = DEFAULT_KEYS_DIR, partner: str = "default") -> bytes:
    """쌍별 HMAC 키를 읽는다. 없으면 새로 만들어 로컬에만 저장한다.

    실제 서비스에서는 두 회사가 계약 시 이 키 하나를 각자 보관하고,
    키는 어떤 화면·API 응답·로그에도 나오지 않는다.
    """
    d = _ensure_dir(Path(keys_dir))
    name = PAIR_KEY_FILE if partner == "default" else f"{PAIR_KEY_FILE}.{partner}"
    p = d / name
    if p.exists():
        raw = p.read_text().strip()
        if len(raw) < 32:
            raise ValueError(f"쌍별 키 파일이 손상되었습니다: {p}")
        return bytes.fromhex(raw) if _is_hex(raw) else raw.encode("utf-8")
    key = secrets.token_bytes(32)
    _write_private(p, key.hex())
    return key


def _is_hex(s: str) -> bool:
    try:
        bytes.fromhex(s)
        return True
    except ValueError:
        return False


def doc_salts(settlement_id: str, docs: list[str], keys_dir: str | Path = DEFAULT_KEYS_DIR) -> dict[str, str]:
    """정산 건(정산번호)별 문서 salt. 처음 만들고, 이후 실행에서는 같은 값을 다시 쓴다.

    같은 정산서를 다시 대조·기록해도 지문이 그대로여야 두 회사가 가명을 비교할 수 있다.
    """
    d = _ensure_dir(Path(keys_dir))
    p = d / SALT_FILE
    store: dict[str, dict[str, str]] = {}
    if p.exists():
        try:
            store = json.loads(p.read_text())
        except json.JSONDecodeError:
            store = {}
    bucket = store.setdefault(settlement_id, {})
    changed = False
    for name in docs:
        if name not in bucket:
            bucket[name] = secrets.token_hex(16)  # 128-bit
            changed = True
    if changed:
        _write_private(p, json.dumps(store, ensure_ascii=False, indent=2))
    return {name: bucket[name] for name in docs}


def hmac_hex(key: bytes, message: str, salt_hex: str | None = None) -> str:
    """HMAC-SHA256. salt가 있으면 salt 바이트를 메시지 앞에 붙인다."""
    msg = message.encode("utf-8")
    if salt_hex:
        msg = bytes.fromhex(salt_hex) + msg
    return hmac.new(key, msg, hashlib.sha256).hexdigest()
