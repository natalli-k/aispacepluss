#!/usr/bin/env python3
"""2-of-2 지급 가드 — Devnet 증빙 실행 스크립트.

무엇을 하는가
  setup                 정산용 SPL Token 구조를 Devnet에 만든다.
                          민트 1개 + **2-of-2 멀티시그 볼트** + 수취인(등록 주소) 토큰 계정
  pay                   등록된 수취 주소로만 토큰을 보낸다. 두 서명자(2-of-2) 모두 서명.
  attack-unregistered   등록되지 않은 주소로 보내려는 시도 → 실행 단계 거부를 온체인에 남긴다.
  attack-single-signer  등록되지 않은 주소 명의의 토큰 계정으로 **1개 서명만으로** 보내려는 시도
                          → 멀티시그 승인 부족으로 실행 단계 거부를 온체인에 남긴다.
  status                온체인 상태 재조회(민트 공급량·볼트·수취인·미등록 잔액)
  verify                위에서 남긴 signature들을 체인에서 다시 읽어 성공/실패·에러코드를 확인

안전
  - 네트워크 상수는 devnet 하나뿐이다. mainnet URL은 코드에 없다.
  - 개인키는 keys/ 안에서만 읽고, 화면·로그·문서에는 공개키만 나간다.
  - 실제 자산은 오가지 않는다(Devnet 테스트 토큰).

사용 예
  python3 guard.py setup
  python3 guard.py pay
  python3 guard.py attack-unregistered
  python3 guard.py attack-single-signer
  python3 guard.py status
  python3 guard.py verify
"""

from __future__ import annotations

import argparse
import base64
import json
import sys
import time
from pathlib import Path
from typing import Any

from solders.hash import Hash
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.message import Message
from solders.pubkey import Pubkey
from solders.system_program import CreateAccountParams, create_account
from solders.transaction import Transaction

sys.path.insert(0, str(Path(__file__).parent))
from doqme.rpc import Rpc  # noqa: E402

# ---------------------------------------------------------------- 고정값
TOKEN_PROGRAM = Pubkey.from_string("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
SYSTEM_PROGRAM = Pubkey.from_string("11111111111111111111111111111111")
RENT_SYSVAR = Pubkey.from_string("SysvarRent111111111111111111111111111111111")
MEMO_PROGRAM = Pubkey.from_string("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr")

ROOT = Path(__file__).parent
KEYS = ROOT / "keys"
OUT = ROOT / "out" / "guard"
STATE_PATH = OUT / "state.json"
EVIDENCE_PATH = OUT / "evidence.jsonl"

MINT_DECIMALS = 6
MINT_SUPPLY = 10 * 10**MINT_DECIMALS          # 10.000000 토큰 발행
PAY_AMOUNT = 2_500_000                         # 2.5 토큰
SETTLEMENT = "DN-2026-1208"                    # 이번 증빙 건(데모용). 운영에서는 정산번호 대신 가명 8자를 넣는다(README 12/4 규칙).
EXPLORER_TX = "https://explorer.solana.com/tx/{sig}?cluster=devnet"
EXPLORER_ADDR = "https://explorer.solana.com/address/{addr}?cluster=devnet"

MINT_LEN = 82
MULTISIG_LEN = 355
TOKEN_ACCOUNT_LEN = 165

# SPL Token instruction tags
IX_INITIALIZE_MULTISIG = 2
IX_TRANSFER = 3
IX_MINT_TO = 7
IX_INITIALIZE_ACCOUNT3 = 18
IX_INITIALIZE_MINT2 = 20


# ---------------------------------------------------------------- 유틸
def log(msg: str = "") -> None:
    print(msg, flush=True)


def b58(pk: Pubkey) -> str:
    return str(pk)


def u64le(v: int) -> bytes:
    return v.to_bytes(8, "little")


def coption_pubkey(pk: Pubkey | None) -> bytes:
    if pk is None:
        return (0).to_bytes(4, "little")
    return (1).to_bytes(4, "little") + bytes(pk)


def load_keypair(name: str) -> Keypair:
    path = KEYS / f"{name}.json"
    if not path.exists():
        raise SystemExit(f"키 파일이 없습니다: {path} (setup에서 새로 만들 수 있습니다)")
    return Keypair.from_bytes(bytes(json.loads(path.read_text())))


def ensure_keypair(name: str) -> Keypair:
    path = KEYS / f"{name}.json"
    if path.exists():
        return load_keypair(name)
    kp = Keypair()
    path.write_text(json.dumps(list(bytes(kp))))
    path.chmod(0o600)
    log(f"[키 생성] keys/{name}.json (공개키만 표시: {kp.pubkey()})")
    return kp


def load_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        raise SystemExit(f"상태 파일이 없습니다. 먼저 `python3 guard.py setup` 실행: {STATE_PATH}")
    return json.loads(STATE_PATH.read_text())


def save_state(state: dict[str, Any]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, ensure_ascii=False, indent=2))


def record(kind: str, **fields: Any) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    row = {
        "time": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "kind": kind,
        "network": "devnet",
        **fields,
    }
    with EVIDENCE_PATH.open("a") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return row


def account_exists(rpc: Rpc, pk: Pubkey) -> bool:
    return rpc.call("getAccountInfo", [str(pk), {"encoding": "base64", "commitment": "confirmed"}])["value"] is not None


def rent_exempt(rpc: Rpc, size: int) -> int:
    return rpc.call("getMinimumBalanceForRentExemption", [size])


# ---------------------------------------------------------------- 트랜잭션
def send_ixs(
    rpc: Rpc,
    payer: Keypair,
    ixs: list[Instruction],
    signers: list[Keypair],
    label: str,
    skip_preflight: bool = False,
    expect_fail: bool = False,
) -> dict[str, Any]:
    """트랜잭션 1건을 만들어 보내고 결과를 dict로 돌려준다.

    expect_fail=True 이면 skipPreflight로 보내 실행 단계 실패를 온체인에 남기고,
    실패 상태(slot·err)를 그대로 반환한다(예외를 던지지 않는다).
    """
    bh = rpc.latest_blockhash()
    msg = Message.new_with_blockhash(ixs, payer.pubkey(), Hash.from_string(bh))
    tx = Transaction.new_unsigned(msg)
    all_signers = [payer] + [s for s in signers if s.pubkey() != payer.pubkey()]
    tx.sign(all_signers, Hash.from_string(bh))
    sig = str(tx.signatures[0])
    log(f"  전송: {label} ({'skipPreflight' if skip_preflight else 'preflight'}) sig={sig}")

    sent = rpc.send_raw(base64.b64encode(bytes(tx)).decode(), skip_preflight=skip_preflight)
    status = rpc.wait_any(sent, timeout_s=90)
    result: dict[str, Any] = {
        "label": label,
        "signature": sent,
        "explorer": EXPLORER_TX.format(sig=sent),
        "slot": (status or {}).get("slot"),
        "err": (status or {}).get("err"),
        "confirmationStatus": (status or {}).get("confirmationStatus"),
    }
    if expect_fail:
        if result["err"] is None:
            log("  !! 예상과 다르게 성공했습니다. 기록은 그대로 남깁니다.")
        else:
            log(f"  거부 확인: slot={result['slot']} err={json.dumps(result['err'], ensure_ascii=False)}")
    else:
        if result["err"] is not None:
            raise RuntimeError(f"{label} 실패: {result['err']} ({sent})")
        log(f"  확정: slot={result['slot']} status={result['confirmationStatus']}")
    record("tx", **result)
    return result


# ---------------------------------------------------------------- SPL Token ix
def ix_initialize_mint2(mint: Pubkey, decimals: int, mint_authority: Pubkey) -> Instruction:
    # spl-token InitializeMint2(20): decimals u8 | mint_authority Pubkey(32) | freeze_authority COption<Pubkey>
    # (InitializeMint(0)와 달리 mint_authority는 COption이 아니라 생 Pubkey다.)
    data = bytes([IX_INITIALIZE_MINT2, decimals]) + bytes(mint_authority) + coption_pubkey(None)
    return Instruction(TOKEN_PROGRAM, data, [AccountMeta(mint, is_signer=False, is_writable=True)])


def ix_initialize_account3(account: Pubkey, mint: Pubkey, owner: Pubkey) -> Instruction:
    """InitializeAccount3(18). 이 devnet 토큰 프로그램은 계정 순서 [account, mint]를 받는다(2026-12-08 실측)."""
    data = bytes([IX_INITIALIZE_ACCOUNT3]) + bytes(owner)
    return Instruction(
        TOKEN_PROGRAM,
        data,
        [
            AccountMeta(account, is_signer=False, is_writable=True),
            AccountMeta(mint, is_signer=False, is_writable=False),
        ],
    )


def ix_initialize_multisig(multisig: Pubkey, signers: list[Pubkey], m: int) -> Instruction:
    # 계정 순서: multisig(w) → rent sysvar(ro) → 서명자들(ro)  ※ rent가 두 번째다
    data = bytes([IX_INITIALIZE_MULTISIG, m])
    metas = [AccountMeta(multisig, is_signer=False, is_writable=True)]
    metas.append(AccountMeta(RENT_SYSVAR, is_signer=False, is_writable=False))
    metas += [AccountMeta(s, is_signer=False, is_writable=False) for s in signers]
    return Instruction(TOKEN_PROGRAM, data, metas)


def ix_mint_to(mint: Pubkey, dest: Pubkey, authority: Pubkey, amount: int) -> Instruction:
    data = bytes([IX_MINT_TO]) + u64le(amount)
    return Instruction(
        TOKEN_PROGRAM,
        data,
        [
            AccountMeta(mint, is_signer=False, is_writable=True),
            AccountMeta(dest, is_signer=False, is_writable=True),
            AccountMeta(authority, is_signer=True, is_writable=False),
        ],
    )


def ix_transfer(
    source: Pubkey, dest: Pubkey, multisig: Pubkey, signers: list[Pubkey], amount: int
) -> Instruction:
    """SPL Token Transfer — 권한자가 멀티시그일 때.

    accounts: [source(w), dest(w), multisig(ro, 서명 아님), signer1(ro, signer), signer2(ro, signer)]
    토큰 프로그램이 이 signers 중 multisig.m명 이상이 실제 서명했는지 실행 시점에 검사한다.
    """
    data = bytes([IX_TRANSFER]) + u64le(amount)
    metas = [
        AccountMeta(source, is_signer=False, is_writable=True),
        AccountMeta(dest, is_signer=False, is_writable=True),
        AccountMeta(multisig, is_signer=False, is_writable=False),
    ]
    metas += [AccountMeta(s, is_signer=True, is_writable=False) for s in signers]
    return Instruction(TOKEN_PROGRAM, data, metas)


def ix_memo(payer: Pubkey, memo: str) -> Instruction:
    return Instruction(
        MEMO_PROGRAM,
        memo.encode("utf-8"),
        [AccountMeta(payer, is_signer=True, is_writable=False)],
    )


def ix_create_ata_idempotent(payer: Pubkey, ata: Pubkey, owner: Pubkey, mint: Pubkey) -> Instruction:
    """ATA 프로그램의 CreateIdempotent(1) — 새 계정 서명이 필요 없는 표준 토큰 계정 생성."""
    return Instruction(
        ASSOCIATED_TOKEN_PROGRAM,
        bytes([1]),
        [
            AccountMeta(payer, is_signer=True, is_writable=True),
            AccountMeta(ata, is_signer=False, is_writable=True),
            AccountMeta(owner, is_signer=False, is_writable=False),
            AccountMeta(mint, is_signer=False, is_writable=False),
            AccountMeta(SYSTEM_PROGRAM, is_signer=False, is_writable=False),
            AccountMeta(TOKEN_PROGRAM, is_signer=False, is_writable=False),
        ],
    )


def ix_create(payer: Pubkey, new: Pubkey, lamports: int, space: int, owner: Pubkey) -> Instruction:
    return create_account(
        CreateAccountParams(
            from_pubkey=payer,
            to_pubkey=new,
            lamports=lamports,
            space=space,
            owner=owner,
        )
    )


# ---------------------------------------------------------------- setup
def cmd_setup(args: argparse.Namespace) -> int:
    """재실행에 안전하게(단계별 이어하기) 구조를 만든다.

    키는 keys/guard-*.json 에 보관하므로 중간에 실패해도 다음 실행이 같은 주소를 이어 쓴다.
    이미 온체인에 있는 계정은 건너뛴다(중복 과금·고아 계정 방지).
    """
    rpc = Rpc()
    log("== 2-of-2 지급 가드 구조 만들기 (Devnet) ==")
    log(f"RPC: {rpc.url}  health={rpc.health()}")

    if STATE_PATH.exists() and args.force:
        log("[--force] 기존 상태 파일을 덮어씁니다(온체인 계정은 그대로 둡니다).")

    payer = load_keypair("devnet-demo")
    signer_b = load_keypair("demo-partner")
    payee = ensure_keypair("demo-payee")          # 미리 '등록된' 수취 주소
    stranger = ensure_keypair("demo-stranger")    # 등록되지 않은 주소(거부 실증용)
    mint = ensure_keypair("guard-mint")
    multisig = ensure_keypair("guard-multisig")

    log(f"지급인/수수료 지갑 : {payer.pubkey()}  (잔액 {rpc.balance(str(payer.pubkey())) / 1e9:.5f} SOL)")
    log(f"서명자 A          : {payer.pubkey()}")
    log(f"서명자 B          : {signer_b.pubkey()}")
    log(f"멀티시그 볼트 권한 : {multisig.pubkey()}  (2-of-2)")
    log(f"등록 수취 주소     : {payee.pubkey()}")
    log(f"미등록 주소        : {stranger.pubkey()}")

    balance = rpc.balance(str(payer.pubkey()))
    if balance < 100_000_000:
        raise SystemExit(f"수수료 지갑 잔액 부족({balance / 1e9:.4f} SOL). Devnet faucet 필요.")

    mint_rent = rent_exempt(rpc, MINT_LEN)
    ms_rent = rent_exempt(rpc, MULTISIG_LEN)
    acct_rent = rent_exempt(rpc, TOKEN_ACCOUNT_LEN)
    log(f"렌트: mint={mint_rent} multisig={ms_rent} token_account={acct_rent} lamports")

    signers = [payer.pubkey(), signer_b.pubkey()]
    # 불트 = 멀티시그 소유 ATA(Associated Token Account).
    # 볼트 소유자가 멀티시그이므로 자금이 나가려면 멀티시그 승인 2개가 필요하다.
    vault_ata = associated_token_account(multisig.pubkey(), mint.pubkey())
    payee_ata = associated_token_account(payee.pubkey(), mint.pubkey())

    # 재실행 시 앞서 남긴 증빙 기록(setup_txs·payments·attacks)을 지우지 않는다.
    existing: dict[str, Any] = json.loads(STATE_PATH.read_text()) if STATE_PATH.exists() else {}
    state: dict[str, Any] = {
        "network": "devnet",
        "rpc": rpc.url,
        "settlement": SETTLEMENT,
        "token_program": str(TOKEN_PROGRAM),
        "mint": str(mint.pubkey()),
        "mint_decimals": MINT_DECIMALS,
        "mint_authority": str(payer.pubkey()),
        "multisig": str(multisig.pubkey()),
        "multisig_m": 2,
        "multisig_n": 2,
        "multisig_signers": [str(s) for s in signers],
        "vault": str(vault_ata),
        "vault_owner": str(multisig.pubkey()),
        "registered_payee": str(payee.pubkey()),
        "registered_payee_ata": str(payee_ata),
        "unregistered_address": str(stranger.pubkey()),
        "mint_supply": MINT_SUPPLY,
        "setup_txs": list(existing.get("setup_txs", [])),
        "payments": list(existing.get("payments", [])),
        "attacks": list(existing.get("attacks", [])),
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    }
    save_state(state)

    # 1) 민트 생성 + 초기화
    log("\n[1/5] 민트 계정 생성·초기화")
    if account_exists(rpc, mint.pubkey()):
        log("  이미 존재 — 건너뜀")
    else:
        state["setup_txs"].append(send_ixs(
            rpc, payer,
            [ix_create(payer.pubkey(), mint.pubkey(), mint_rent, MINT_LEN, TOKEN_PROGRAM),
             ix_initialize_mint2(mint.pubkey(), MINT_DECIMALS, payer.pubkey())],
            [mint], "mint:create+initializeMint2",
        ))
        save_state(state)

    # 2) 2-of-2 멀티시그 계정 생성 + 초기화
    log("\n[2/5] 2-of-2 멀티시그 계정 생성·초기화")
    if account_exists(rpc, multisig.pubkey()):
        log("  이미 존재 — 건너뜀")
    else:
        state["setup_txs"].append(send_ixs(
            rpc, payer,
            [ix_create(payer.pubkey(), multisig.pubkey(), ms_rent, MULTISIG_LEN, TOKEN_PROGRAM),
             ix_initialize_multisig(multisig.pubkey(), signers, 2)],
            [multisig], "multisig:create+initializeMultisig(m=2 of n=2)",
        ))
        save_state(state)

    # 3) 볼트(멀티시그 소유 ATA)
    log("\n[3/5] 볼트 토큰 계정 생성(멀티시그 소유 ATA)")
    if account_exists(rpc, vault_ata):
        log("  이미 존재 — 건너뜀")
    else:
        state["setup_txs"].append(send_ixs(
            rpc, payer,
            [ix_create_ata_idempotent(payer.pubkey(), vault_ata, multisig.pubkey(), mint.pubkey())],
            [], "vault:createAssociatedTokenAccountIdempotent(owner=multisig)",
        ))
        save_state(state)

    # 4) 등록 수취인 토큰 계정(ATA)
    log("\n[4/5] 등록 수취인 토큰 계정 생성(ATA)")
    if account_exists(rpc, payee_ata):
        log("  이미 존재 — 건너뜀")
    else:
        state["setup_txs"].append(send_ixs(
            rpc, payer,
            [ix_create_ata_idempotent(payer.pubkey(), payee_ata, payee.pubkey(), mint.pubkey())],
            [], "payee:createAssociatedTokenAccountIdempotent(owner=registered payee)",
        ))
        save_state(state)

    # 5) 볼트에 공급량 발행(이미 발행됨이면 건너뜀)
    log("\n[5/5] 볼트에 정산 토큰 발행")
    supply = int(rpc.call("getTokenSupply", [str(mint.pubkey()), {"commitment": "confirmed"}])["value"]["amount"])
    if supply >= MINT_SUPPLY:
        log(f"  이미 발행됨(supply={supply}) — 건너뜀")
    else:
        state["setup_txs"].append(send_ixs(
            rpc, payer,
            [ix_mint_to(mint.pubkey(), vault_ata, payer.pubkey(), MINT_SUPPLY - supply)],
            [], f"mintTo(vault, {MINT_SUPPLY - supply})",
        ))
        save_state(state)

    save_state(state)
    log(f"\n상태 저장: {STATE_PATH}")
    log(f"민트 explorer: {EXPLORER_ADDR.format(addr=mint.pubkey())}")
    log(f"불트 토큰 잔액: {token_balance(rpc, vault_ata)}")
    return 0


ASSOCIATED_TOKEN_PROGRAM = Pubkey.from_string("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")


def associated_token_account(owner: Pubkey, mint: Pubkey) -> Pubkey:
    """ATA 주소(파생만 한다). 온체인 호출 없이 결정론적으로 계산된다."""
    addr, _bump = Pubkey.find_program_address(
        [bytes(owner), bytes(TOKEN_PROGRAM), bytes(mint)],
        ASSOCIATED_TOKEN_PROGRAM,
    )
    return addr


# ---------------------------------------------------------------- pay
def cmd_pay(args: argparse.Namespace) -> int:
    rpc = Rpc()
    st = load_state()
    payer = load_keypair("devnet-demo")
    signer_b = load_keypair("demo-partner")

    vault = Pubkey.from_string(st["vault"])
    multisig = Pubkey.from_string(st["multisig"])
    payee_ata = Pubkey.from_string(st["registered_payee_ata"])
    registered = st["registered_payee"]

    dest = Pubkey.from_string(args.to) if args.to else payee_ata
    # ── 지급 가드(1단계: 실행 전) ─────────────────────────────
    if str(dest) != st["registered_payee_ata"]:
        log(f"[거부] 등록된 수취 주소가 아닙니다: {dest}")
        log(f"        등록 주소: {registered} / 토큰 계정: {payee_ata}")
        log("        (억지로 보내려면 attack-* 명령을 쓰십시오. 이 명령은 돈을 보내지 않습니다.)")
        return 3

    before = token_balance(rpc, payee_ata)
    log("== 2-of-2 승인 지급 ==")
    log(f"볼트      : {vault}  (잔액 {token_balance(rpc, vault)})")
    log(f"수취인 계정: {payee_ata}  (잔액 {before})")
    log(f"금액      : {PAY_AMOUNT} (base unit, decimals={st['mint_decimals']})")

    memo = f"DOQME:PAY:v1:{SETTLEMENT}"
    ixs = [
        ix_memo(payer.pubkey(), memo),
        ix_transfer(
            vault, payee_ata, multisig,
            [payer.pubkey(), signer_b.pubkey()],
            PAY_AMOUNT,
        ),
    ]
    res = send_ixs(
        rpc, payer, ixs,
        [signer_b],
        "transfer 2-of-2 → registered payee",
    )
    after = token_balance(rpc, payee_ata)
    log(f"수취인 잔액: {before} → {after}")
    st.setdefault("payments", []).append({**res, "memo": memo, "destination": str(payee_ata), "amount": PAY_AMOUNT})
    save_state(st)
    return 0


# ---------------------------------------------------------------- attack 1
def cmd_attack_unregistered(args: argparse.Namespace) -> int:
    """등록되지 않은 '주소'로 보내려는 시도.

    그 주소에는 이 정산 민트의 토큰 계정이 없다. 토큰 프로그램은 수취 계정을
    읽지 못해 실행 단계에서 실패한다. preflight를 건너뛰고 보내 실패를 체인에 남긴다.
    """
    rpc = Rpc()
    st = load_state()
    payer = load_keypair("devnet-demo")
    signer_b = load_keypair("demo-partner")

    vault = Pubkey.from_string(st["vault"])
    multisig = Pubkey.from_string(st["multisig"])
    stranger = Pubkey.from_string(st["unregistered_address"])

    log("== [4-a] 미등록 주소 전송 시도 (실행 단계 거부를 온체인에 남김) ==")
    log(f"볼트      : {vault}  (잔액 {token_balance(rpc, vault)})")
    log(f"대상 주소  : {stranger}  (이 정산 민트의 토큰 계정 없음)")
    log(f"등록 수취인: {st['registered_payee']} / {st['registered_payee_ata']}")

    ixs = [
        ix_memo(payer.pubkey(), f"DOQME:GUARD:v1:{SETTLEMENT}:attempt-unregistered"),
        ix_transfer(vault, stranger, multisig, [payer.pubkey(), signer_b.pubkey()], PAY_AMOUNT),
    ]
    res = send_ixs(
        rpc, payer, ixs, [signer_b],
        "transfer → unregistered address (skipPreflight)",
        skip_preflight=True, expect_fail=True,
    )
    st.setdefault("attacks", []).append({"case": "unregistered-address", **res})
    save_state(st)
    log(f"  explorer: {res['explorer']}")
    return 0


# ---------------------------------------------------------------- attack 2
def cmd_attack_single_signer(args: argparse.Namespace) -> int:
    """미등록 주소 명의의 '정상 토큰 계정'으로 1개 서명만으로 보내려는 시도.

    토큰 계정은 누구나 자기 명의로 만들 수 있으므로, 수취 계정 자체는 유효하다.
    그러나 볼트 권한이 2-of-2 멀티시그이므로 서명자 A 하나만으로는 토큰 프로그램이
    실행 단계에서 거부한다(승인 부족). 실패 트랜잭션을 체인에 남긴다.
    """
    rpc = Rpc()
    st = load_state()
    payer = load_keypair("devnet-demo")
    stranger = load_keypair("demo-stranger")

    vault = Pubkey.from_string(st["vault"])
    multisig = Pubkey.from_string(st["multisig"])
    mint = Pubkey.from_string(st["mint"])
    stranger_ata = associated_token_account(stranger.pubkey(), mint)

    log("== [4-b] 미등록 주소 계정으로 1개 서명만 시도 (멀티시그 승인 부족) ==")
    if not account_exists(rpc, stranger_ata):
        send_ixs(
            rpc, payer,
            [ix_create_ata_idempotent(payer.pubkey(), stranger_ata, stranger.pubkey(), mint)],
            [], "stranger token account create (valid account, unregistered owner)",
        )
    log(f"대상 토큰 계정: {stranger_ata} (소유자 {stranger.pubkey()} — 등록되지 않은 주소)")
    log(f"서명자        : 1명만 ({payer.pubkey()}) / 필요 2명")

    ixs = [
        ix_memo(payer.pubkey(), f"DOQME:GUARD:v1:{SETTLEMENT}:attempt-single-signer"),
        ix_transfer(vault, stranger_ata, multisig, [payer.pubkey()], PAY_AMOUNT),
    ]
    res = send_ixs(
        rpc, payer, ixs,
        [],  # 서명자 B는 넘기지 않는다 — 승인 1명뿐인 트랜잭션
        "transfer to unregistered owner's token account, 1 signer (skipPreflight)",
        skip_preflight=True, expect_fail=True,
    )
    st.setdefault("attacks", []).append({"case": "single-signer-to-unregistered", **res})
    save_state(st)
    log(f"  explorer: {res['explorer']}")
    return 0


# ---------------------------------------------------------------- attack 3
def cmd_attack_one_signer_payee(args: argparse.Namespace) -> int:
    """등록된 수취 주소(정상 목적지)로 **1개 서명만** 시도 — 승인 게이트만 분리한 대조군.

    목적지는 성공한 지급과 같은 주소이고 계정도 유효하다. 따라서 실패 원인은
    목적지가 아니라 '2-of-2 승인 부족' 하나로 좁혀진다.
    """
    rpc = Rpc()
    st = load_state()
    payer = load_keypair("devnet-demo")

    vault = Pubkey.from_string(st["vault"])
    multisig = Pubkey.from_string(st["multisig"])
    payee_ata = Pubkey.from_string(st["registered_payee_ata"])

    log("== [3-b] 등록 수취 주소로 1개 서명만 시도 (대조군) ==")
    log(f"목적지(등록·유효): {payee_ata}")
    log(f"서명자: 1명 ({payer.pubkey()}) / 필요 2명")

    ixs = [
        ix_memo(payer.pubkey(), f"DOQME:GUARD:v1:{SETTLEMENT}:attempt-one-signer-payee"),
        ix_transfer(vault, payee_ata, multisig, [payer.pubkey()], PAY_AMOUNT),
    ]
    res = send_ixs(
        rpc, payer, ixs, [],
        "transfer → registered payee, 1 signer (skipPreflight)",
        skip_preflight=True, expect_fail=True,
    )
    st.setdefault("attacks", []).append({"case": "one-signer-to-registered-payee", **res})
    save_state(st)
    log(f"  explorer: {res['explorer']}")
    return 0


# ---------------------------------------------------------------- 읽기
def token_balance(rpc: Rpc, account: Pubkey) -> int:
    info = rpc.call("getTokenAccountBalance", [str(account), {"commitment": "confirmed"}])
    return int(info["value"]["amount"])


def cmd_status(args: argparse.Namespace) -> int:
    rpc = Rpc()
    st = load_state()
    mint = Pubkey.from_string(st["mint"])
    vault = Pubkey.from_string(st["vault"])
    payee_ata = Pubkey.from_string(st["registered_payee_ata"])
    stranger_ata = associated_token_account(Pubkey.from_string(st["unregistered_address"]), mint)

    supply = rpc.call("getTokenSupply", [str(mint), {"commitment": "confirmed"}])["value"]
    log("== 온체인 상태 (devnet, confirmed) ==")
    log(f"민트         : {mint}  supply={supply['amount']} (ui {supply['uiAmountString']})")
    log(f"멀티시그      : {st['multisig']}  m={st['multisig_m']} of n={st['multisig_n']}")
    for label, addr in (("볼트", vault), ("등록 수취인", payee_ata), ("미등록 계정", stranger_ata)):
        if account_exists(rpc, addr):
            log(f"{label:<10}: {addr}  잔액 {token_balance(rpc, addr)}")
        else:
            log(f"{label:<10}: {addr}  (계정 없음)")
    log(f"수수료 지갑 : {rpc.balance(st['mint_authority']) / 1e9:.5f} SOL")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    rpc = Rpc()
    st = load_state()
    rows: list[tuple[str, str]] = []
    for p in st.get("payments", []):
        rows.append(("지급(2-of-2)", p["signature"]))
    for a in st.get("attacks", []):
        rows.append((f"거부({a['case']})", a["signature"]))
    for t in st.get("setup_txs", []):
        if t:
            rows.append((f"setup:{t['label']}", t["signature"]))

    log("== 체인에서 다시 읽은 결과 ==")
    out = []
    for label, sig in rows:
        tx = rpc.call(
            "getTransaction",
            [sig, {"encoding": "json", "commitment": "finalized", "maxSupportedTransactionVersion": 0}],
        )
        if not tx:
            log(f"{label}: {sig} → (아직 finalized 아님)")
            continue
        meta = tx["meta"]
        row = {
            "label": label,
            "signature": sig,
            "slot": tx["slot"],
            "err": meta["err"],
            "status": "success" if meta["err"] is None else "failed",
            "explorer": EXPLORER_TX.format(sig=sig),
        }
        out.append(row)
        log(f"{label}: {sig}")
        log(f"   slot={row['slot']} status={row['status']} err={json.dumps(row['err'], ensure_ascii=False)}")
    (OUT / "verify.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    log(f"\n저장: {OUT / 'verify.json'}")
    return 0


# ---------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser(description="2-of-2 지급 가드 Devnet 증빙")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("setup", help="민트·2-of-2 멀티시그·볼트·등록 수취 계정 생성")
    p.add_argument("--force", action="store_true", help="상태 파일이 있어도 새로 만들기")
    p.set_defaults(func=cmd_setup)

    p = sub.add_parser("pay", help="등록 수취 주소로만 2-of-2 승인 지급")
    p.add_argument("--to", default=None, help="(테스트용) 대상 토큰 계정. 등록 주소가 아니면 거부")
    p.set_defaults(func=cmd_pay)

    p = sub.add_parser("attack-unregistered", help="미등록 주소로 전송 시도 → 실행 단계 거부")
    p.set_defaults(func=cmd_attack_unregistered)

    p = sub.add_parser("attack-single-signer", help="미등록 주소 계정으로 1개 서명 시도 → 승인 부족 거부")
    p.set_defaults(func=cmd_attack_single_signer)

    p = sub.add_parser("attack-one-signer-payee", help="등록 수취 주소로 1개 서명만 시도(대조군)")
    p.set_defaults(func=cmd_attack_one_signer_payee)

    p = sub.add_parser("status", help="온체인 상태 조회")
    p.set_defaults(func=cmd_status)

    p = sub.add_parser("verify", help="기록된 signature들을 체인에서 재확인")
    p.set_defaults(func=cmd_verify)

    args = ap.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
