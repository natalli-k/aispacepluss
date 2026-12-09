"""Devnet 트랜잭션 생성·서명·전송.

- 지갑 개인키는 로컬 파일(keys/)에만 있고 밖으로 나가지 않는다.
- 실제 자금이 오가는 mainnet은 이 코드에서 아예 다루지 않는다(주소 상수도 devnet뿐).
- 메모(Memo) 프로그램: 정산서 해시 기록용. 별도 스마트컨트랙트 배포 없이
  '이 시점에 이 정산서가 존재했다'는 사실을 온체인에 남긴다.
"""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path
from typing import Any

from solders.hash import Hash
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.message import Message
from solders.pubkey import Pubkey
from solders.system_program import TransferParams, transfer
from solders.transaction import Transaction

from .rpc import Rpc

MEMO_PROGRAM_ID = Pubkey.from_string("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr")
LAMPORTS_PER_SOL = 1_000_000_000
EXPLORER = "https://explorer.solana.com/tx/{sig}?cluster=devnet"
EXPLORER_ADDR = "https://explorer.solana.com/address/{addr}?cluster=devnet"


# ---------------------------------------------------------------- 지갑
def load_keypair(path: str | Path) -> Keypair:
    raw = json.loads(Path(path).read_text())
    return Keypair.from_bytes(bytes(raw))


def create_keypair(path: str | Path) -> Keypair:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    kp = Keypair()
    p.write_text(json.dumps(list(bytes(kp))))
    os.chmod(p, 0o600)
    return kp


# ---------------------------------------------------------------- 트랜잭션
def _memo_ix(payer: Pubkey, memo: str) -> Instruction:
    return Instruction(
        program_id=MEMO_PROGRAM_ID,
        accounts=[AccountMeta(pubkey=payer, is_signer=True, is_writable=False)],
        data=memo.encode("utf-8"),
    )


def _with_reference(msg: Message, reference: Pubkey) -> Message:
    """Solana Pay의 reference를 읽기 전용 계정으로 끼워 넣는다.

    이 주소로 getSignaturesForAddress를 조회하면 '그 결제 1건'만 정확히 찾을 수 있다.
    (금액이 같은 건이 여러 개여도 섞이지 않는다.)
    """
    if reference in msg.account_keys:
        return msg
    h = msg.header
    return Message.new_with_compiled_instructions(
        h.num_required_signatures,
        h.num_readonly_signed_accounts,
        h.num_readonly_unsigned_accounts + 1,
        list(msg.account_keys) + [reference],
        msg.recent_blockhash,
        msg.instructions,
    )


def build_memo_tx(kp: Keypair, memo: str, blockhash: str) -> Transaction:
    msg = Message.new_with_blockhash([_memo_ix(kp.pubkey(), memo)], kp.pubkey(), Hash.from_string(blockhash))
    tx = Transaction.new_unsigned(msg)
    tx.sign([kp], Hash.from_string(blockhash))
    return tx


def build_transfer_tx(
    kp: Keypair,
    to: Pubkey,
    lamports: int,
    blockhash: str,
    reference: Pubkey | None = None,
    memo: str | None = None,
) -> Transaction:
    ixs = [transfer(TransferParams(from_pubkey=kp.pubkey(), to_pubkey=to, lamports=lamports))]
    if memo:
        ixs.append(_memo_ix(kp.pubkey(), memo))
    msg = Message.new_with_blockhash(ixs, kp.pubkey(), Hash.from_string(blockhash))
    if reference:
        msg = _with_reference(msg, reference)
    tx = Transaction.new_unsigned(msg)
    tx.sign([kp], Hash.from_string(blockhash))
    return tx


def tx_b64(tx: Transaction) -> str:
    return base64.b64encode(bytes(tx)).decode()


def send(rpc: Rpc, tx: Transaction, label: str = "") -> dict[str, Any]:
    sig = str(tx.signatures[0])
    sent = rpc.send_raw(tx_b64(tx))
    st = rpc.confirm(sent)
    return {
        "label": label,
        "signature": sent,
        "explorer": EXPLORER.format(sig=sent),
        "slot": st.get("slot"),
        "confirmationStatus": st.get("confirmationStatus"),
        "feeLamports": 5000,
    }


def explorer_link(sig: str) -> str:
    return EXPLORER.format(sig=sig)


def new_reference() -> Pubkey:
    """Solana Pay reference로 쓸, 건마다 새로 만드는 읽기 전용 주소."""
    return Keypair().pubkey()
