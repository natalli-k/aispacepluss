# DoQme Pay — Solana Devnet 최소 데모

선하증권(B/L)·상업송장(Invoice)·데빗노트(Debit Note) JSON 3장을 넣으면,

1. **다큐미가 3장을 대조**하고 (틀리면 여기서 멈춘다 — 돈이 나가지 않는다)
2. 확정된 정산서의 **루트 지문을 Solana Devnet에 기록**하고 (메모 트랜잭션, 정산번호 대신 가명)
3. **소액을 파트너 주소로 이체**한다 (실제 서비스의 USDC 자리를 Devnet에서는 SOL로 대신)
4. **Solana Pay reference** 주소로 그 결제 1건만 다시 찾아 영수증을 만든다

스마트컨트랙트(Anchor 프로그램)는 쓰지 않는다. 정산서 공증은 솔라나에 내장된
**메모(Memo) 프로그램**으로 충분하고, 12/9까지 남은 시간에 맞는 범위다.
트랙도 사업모델 트랙(TRACK 02 Solana Venture)이라 프로그램 배포보다
"문서 → 금액 → 결제 → 기록"이 한 줄로 이어지는 모습이 중요하다.

## 실제 돈은 오가지 않는다

- 체인은 **devnet(테스트넷)** 하나뿐이다. mainnet 주소는 코드에 없다.
- 지갑 키는 `keys/` 안에만 있고 `.gitignore`로 제외된다. 절대 커밋되지 않는다.
- Devnet SOL은 무료 테스트 코인이다. faucet.solana.com에서 받는다 (1일 2회, 1 SOL).

## 화면에 무엇을 보여주는가 (2026-12-04 보강)

- 대조 결과는 **항목 이름**으로만 말한다. 틀린 문서를 넣으면
  `컨테이너 번호 불일치 / 데빗노트 합계 불일치 / 중복 청구 불일치` 처럼 어느 항목이 다른지만 찍고 멈춘다(종료코드 2).
  금액·문서번호는 화면에 평문으로 나가지 않는다. 로컬에서 값까지 보려면 `--show-values`.
- **지문은 문서별 무작위 salt + 두 회사만 공유하는 쌍별 키의 HMAC-SHA256**이다(2026-12-04 보강).
  문서별 지문 3개를 묶은 **루트 지문 하나만** 체인에 남긴다. 키·salt는 `.keys/`(git 제외, 600)에만 둔다.
  키가 없으면 정산번호·금액을 대입해도 원문을 되살릴 수 없다.
- **같은 문서를 다시 확정해도 가명은 그대로다**(지문에서 실행 시각을 뺐다). 단, `.keys/`가 없는 새 PC에서 처음 실행하면
  키·salt가 새로 만들어져 가명이 달라진다. 두 회사가 같은 가명을 비교하려면 같은 `.keys/`(쌍별 키·문서 salt)를
  안전한 경로로 주고받아야 하며, 그 배포·회수 절차는 실제 서비스 단계의 일이다.
- **온체인 메모에는 정산번호(DN)를 넣지 않는다.** 루트 지문 64자 + 그 앞 8자를 가명으로 넣는다.
  - 지문 기록: `DOQME:v1:<루트 지문 64자>:<가명 8자>`  (예: `…:931193fd`)
  - 이체: `DOQME:PAY:v1:<가명 8자>`  (예전에는 `DOQME:PAY:DN-2026-1201` 처럼 정산번호가 그대로 올라갔다)
  - 가명 8자는 두 회사가 서로 주고받아도 같은 정산서인지 확인되는 값이고, 제3자는 원래 정산번호를 알 수 없다.
- 기록(메모)과 결제는 **사람 승인 뒤에만** 나간다. 코드는 `demo.py` 실행 한 번에 두 단계를 이어서 하므로,
  실제 운영에서는 승인 게이트 뒤에서 같은 순서로 호출한다(기획안 B등급 원칙).

## 준비

```bash
pip install -r requirements.txt      # solders, requests 두 개뿐
```

파이썬 3.10 이상. node/npm은 필요 없다.

## 실행

```bash
python3 demo.py --check
# 내 Devnet 주소와 잔액 확인. 주소가 나오면 faucet.solana.com 에서 1 SOL 요청.

python3 demo.py
# 전체 실행: 대조 → 지문(HMAC) → 온체인 기록 → 이체 → 결제 감지 → 영수증(out/…)

python3 demo.py --file fixtures/DN-2026-1202_mismatch.json
# 일부러 틀린 문서. 여기서 '차단'되고 온체인 전송은 일어나지 않는다 (종료코드 2).

python3 demo.py --dry-run
# 잔액이 없어도 트랜잭션 2건을 만들어 서명·크기만 확인한다 (전송 안 함).

python3 demo.py --verify-only
# 1단계(문서 대조)만 실행.

python3 assets/make_shots.py
# 실행 로그 2개를 화면 캡처 PNG로 만든다 (out/evidence/shot-*.png)

python3 assets/check_bruteforce.py
# 옛 SHA-256은 대입으로 풀리고, 새 HMAC 지문은 키 없이 재현되지 않는 것을 확인한다.

python3 assets/check_no_leak.py
# 키·salt 값이 로그·산출물에 새지 않았는지 확인한다(값은 찍지 않음).
```

## 파일

```
demo.py               실행 진입점 — 5단계를 화면에 출력
doqme/verify.py       3문서 대조 규칙 (B/L번호·컨테이너·통화·합계 검산·코드·중복)
doqme/settlement.py   정산서 정규화(JSON) + 문서별 지문(HMAC) + 루트 지문 + 가명 + 메모 문자열
doqme/keys.py         쌍별 키·문서 salt 생성·보관 (.keys/ 로컬 전용)
doqme/chain.py        트랜잭션 생성·서명·전송, Solana Pay reference 삽입, 확정 대기
doqme/rpc.py          Solana JSON-RPC 최소 클라이언트
fixtures/             정상 1건, 불일치 1건 (실제 포워딩 정산서 구조를 축약)
keys/                 지갑 파일 (git 제외, 로컬 전용)
.keys/                쌍별 HMAC 키·문서 salt (git 제외, 600, 로컬 전용)
out/<정산번호>/       settlement.json · run.json · receipt.md
```

## 검증 상태 (2026-12-04 17:43 재실행 · HMAC 지문 + 항목명 출력 + 가명 메모)

| 항목 | 상태 |
|---|---|
| 지문 방식 | **검증됨** — 문서별 salt + 쌍별 키 HMAC-SHA256, 체인에는 루트 지문 1개만 (`doqme/keys.py`) |
| 대입 공격 차단 | **검증됨** — 옛 키 없는 SHA-256은 정산번호 1만 회 대입에 1 ms로 풀림, 새 지문은 키 없이 재현 불가 (`assets/check_bruteforce.py`) |
| 키·salt 미노출 | **검증됨** — 로그·run.json·receipt.md 에 키·salt 값 없음 (`assets/check_no_leak.py`) |
| 불일치 항목 출력(값 비노출) | **검증됨** — 3건 출력, 종료코드 2, 전송 없음 (`out/evidence/shot-1-block-2026-12-04.png`) |
| 메모 가명화 | **검증됨** — 온체인 로그에 `DN-` 문자열 없음 (`DOQME:v1:931193fd…:931193fd`) |
| 실제 온체인 전송·확정 | **검증됨** — 2건 모두 finalized, err 없음 (`out/DN-2026-1201/receipt.md`) |
| 같은 문서 재실행 시 가명 유지 | **검증됨** — 지문에서 실행 시각(verifiedAt)을 제외해 재실행해도 `931193fd` 그대로 |
| USDC(SPL) 이체 | 미검증 — Devnet USDC는 Circle API 키 필요 |
| Anchor 상태관리·회사 디렉터리·브라우저 지문계산·MCP 정문 | 만들지 않음(설계 STEP 2~3으로만 남김) |

### 2026-12-04 17:43 트랜잭션 (HMAC 지문 · 실제 값)

| 단계 | 서명 | explorer |
|---|---|---|
| 정산서 루트 지문 기록 (슬롯 529,327,669) | `367384WP9eyNdu4GB1xjZL1E6aN4qYEZhwoQK7hgYJnYk996EbXHwaAGYkNw855wZcvLMVh4dqKoNcRobfa44kAf` | https://explorer.solana.com/tx/367384WP9eyNdu4GB1xjZL1E6aN4qYEZhwoQK7hgYJnYk996EbXHwaAGYkNw855wZcvLMVh4dqKoNcRobfa44kAf?cluster=devnet |
| 정산 이체 0.001 SOL (슬롯 529,327,677) | `2tY47V5cqA3EYe5MtRWdBCH3SQQME4yvK5LDzLtasnwAeBJhcJwWPA9pk4bep5bKMAfPQqjPB5uHCaujv7hPNAAF` | https://explorer.solana.com/tx/2tY47V5cqA3EYe5MtRWdBCH3SQQME4yvK5LDzLtasnwAeBJhcJwWPA9pk4bep5bKMAfPQqjPB5uHCaujv7hPNAAF?cluster=devnet |

- 루트 지문 `931193fdcd7bbb8f365aeec0d45bdbd443cb965d3fdcbead2c29f3444256ead4`, 가명 `931193fd`
- 문서별 지문(로컬 확인용, 앞 16자): B/L `01c2b628510b8769…` · 송장 `38fbd265da503929…` · 데빗노트 `da2900d732482ef7…`
- 온체인 메모(실제): `DOQME:v1:931193fd…4256ead4:931193fd` (82 bytes) / 이체 `DOQME:PAY:v1:931193fd` (21 bytes)
- 수수료 각 0.000005 SOL. reference `4PYWEaud5xwDMkU7REkccyfLf32MKUTEgh3EUdU8wJ2z` 로 조회한 결제 1건.

### 이전 실행 (보관)

- 2026-12-04 16:40 (`5w4KX7n…`, `29MgT5q…`, 가명 `4c69187c`): 키 없는 SHA-256 지문이던 시점의 기록. `out/_archive-2026-12-04-1640/`
- 2026-12-03 (`GWU6mzy…`, `39tKQ3k…`): 이체 메모에 정산번호 평문이 들어간 이전 형식. `out/_archive-2026-12-03/`
- Devnet·가상 문서라 실피해는 없다. mainnet 형식은 위 HMAC·가명 형식을 쓴다.

실행 결과 전체는 `out/DN-2026-1201/run.json`, 영수증은 `out/DN-2026-1201/receipt.md`.
explorer 화면 캡처는 `out/evidence/` 에 있다 (`explorer-hmac-*-2026-12-04.png`).

## 다음 단계 (데모 이후)

- USDC(SPL) 전송으로 교체: Devnet USDC 민트 + 파트너 ATA 생성 (Circle Devnet Faucet API 키 필요)
- 정산 상태를 프로그램(PDA)으로 관리: Anchor 배포, `hash`·`status`·`paidAt` 조회

## 2-of-2 지급 가드 (2026-12-08 추가)

`guard.py` — 정산 볼트를 표준 **SPL Token 멀티시그(2-of-2)** 로 잠그고, 등록 수취 계정으로만 지급하는 실행본입니다.
`demo.py`(SOL 직접 이체)와 별개 스크립트이며, 토큰(SPL) 경로를 씁니다.

```bash
python3 guard.py setup                   # 민트·2-of-2 멀티시그·볼트(ATA)·등록 수취 ATA + 발행 (중간 실패 시 이어서 재실행)
python3 guard.py pay                     # 등록 수취 주소로 2-of-2 지급 (등록 주소 아니면 exit 3, 돈 안 나감)
python3 guard.py attack-unregistered     # 미등록 주소로 전송 시도 → 실패 tx를 온체인에 남김
python3 guard.py attack-single-signer    # 미등록 주소 명의 정상 계정으로 서명 1개 시도
python3 guard.py attack-one-signer-payee # 대조군: 등록 수취 주소로 서명 1개 시도
python3 guard.py status | verify         # 온체인 상태 / 남긴 signature 재확인
```

| 역할 | Devnet 주소 |
|---|---|
| 민트(6 decimals) | `BQJnXWgfTQjn1wrr5znasxSZuGtV1ktq4HXmTCwVk4aQ` |
| 2-of-2 멀티시그 (m=2, n=2) | `HzfkMzrC6ZopSrRmP22Z7xcZgHUcPNHphY3JHJiABcYY` |
| 볼트(멀티시그 소유 ATA) | `3hygxWS6eWdK8ij5m7yfpBdGJkNsvEp3VC8zfpJ7EwjW` |
| 등록 수취 ATA | `4WV17DcRc6jUW6SKMJEXvtrxrdTFwE5i3P6aGBt8w6tY` |

- 지급(2-of-2, finalized): `5XFpN1JEnd3i5TDmRmeEhwxa653U1v7EH9eRQibAYK8s5NHee9vVjiF3UYcLRb1PBa1aXep54RR2hQAPnBcknk2r` (slot 530,811,132)
- 미등록 주소 거부: `EiY1w16Uu9PjjACRkih1J7W8eGCcC7dA5ybEwPAbxUV7TZnKCDx7Zx35gjBBqLZLVya4xzWdwD4uYdV9f7oYiFb` (slot 530,811,178, `InvalidAccountData`)
- 승인 1개 거부(미등록 주소 계정): `hUtfktmHPVec2UW3aPy41BUtiQm1bz7hWsR7QzTM4SX2wxqAPVSoido3KKDgz9Tbq6v6QqXVtC9jwhWTqjB6Zbj` (slot 530,811,203, `MissingRequiredSignature`)
- 대조군(등록 수취인·승인 1개): `4JsTUgfvYvHWVSdod8ZonFdGCf3GQTBZSZWtLFejjS7L7Fm17kSeh6JQfFZDyVVGEeRc3zJCG1ZD35eqbom7XPNd` (slot 530,811,392)

**한계(문서에 명시)**: 허용목록을 강제하는 커스텀 프로그램은 배포하지 않았습니다. 미등록 주소 거부는 ① 수취 계정 부재(InvalidAccountData) ② 멀티시그 승인 부족(MissingRequiredSignature)으로 일어납니다.
같은 민트의 토큰 계정을 수취인 명의로 만들고 2명이 서명하면 전송은 성공합니다(시뮬레이션 확인).
프로그램 수준 allowlist는 Anchor PDA 또는 Token-2022 TransferHook으로 후속 구현 대상입니다.

키는 `keys/`(gitignore)에만 있고, 개인키는 로그·문서에 남기지 않습니다.

**메모 주의**: 이번 증빙 트랜잭션은 데모 식별을 위해 메모에 정산번호를 그대로 넣었습니다(`DOQME:PAY:v1:DN-2026-1208`). 12/4 규칙(가명 8자만)을 지키려면 `guard.py`의 `SETTLEMENT`를 가명으로 바꾸십시오.
