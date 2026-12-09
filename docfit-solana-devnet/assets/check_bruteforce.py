"""지문 방식이 실제로 대입 공격을 막는지 확인하는 검사.

① 옛 방식(키 없는 SHA-256): 정산번호 + 금액을 그대로 해시한 값은
   금액을 아는 제3자가 정산번호 1만 개를 대입하는 것만으로 원문이 나온다 — 실제로 풀린다.
② 새 방식(HMAC-SHA256, 쌍별 키 + 문서별 salt): 키가 없으면 같은 값을 다시 만들 수 없다.

키·salt 값은 화면에 찍지 않는다.
"""

from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from doqme import keys as km, settlement as st  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
doc = json.loads((ROOT / "fixtures" / "DN-2026-1201.json").read_text())
real_no, real_amount = doc["debitNote"]["dnNo"], doc["debitNote"]["total"]

# ① 옛 방식 — 정산번호 + 금액만 키 없는 SHA-256 (금액을 아는 상태에서 정산번호 대입)
old_target = hashlib.sha256(f"{real_no}:{real_amount:.2f}".encode()).hexdigest()
t0 = time.time()
found = None
for n in range(1, 10000):
    guess = f"DN-2026-{n:04d}:{real_amount:.2f}"
    if hashlib.sha256(guess.encode()).hexdigest() == old_target:
        found = guess
        break
elapsed = time.time() - t0
print(f"① 옛 SHA-256 대입: {'풀림 → ' + found if found else '못 풀림'}  (정산번호 10,000회, {elapsed * 1000:.0f} ms)")

# ② 새 방식 — 키 없이 같은 루트 지문을 재현할 수 있는가
k = km.pair_key(ROOT / ".keys")
s = st.build_settlement(doc, key=k, keys_dir=ROOT / ".keys")
new_target = st.settlement_hash(s, key=k)
fake_key = bytes(32)  # 키를 모르는 제3자의 시도 (salt는 안다고 쳐도)
guess_target = st.settlement_hash(s, key=fake_key)
print(f"② HMAC 지문(제3자가 키를 모를 때 재현): {'같음 ✕' if guess_target == new_target else '다름 ✓'}")
print(f"   지문 길이 {len(new_target)}자 · 키 256비트 · salt는 문서별 128비트")
