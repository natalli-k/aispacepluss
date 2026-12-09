"""Solana JSON-RPC 최소 클라이언트 (외부 SDK 서버 불필요, requests만 사용)."""

from __future__ import annotations

import time
from typing import Any

import requests

DEVNET = "https://api.devnet.solana.com"


class RpcError(RuntimeError):
    def __init__(self, method: str, error: dict[str, Any]):
        self.method = method
        self.error = error
        super().__init__(f"{method}: {error.get('message')} {error.get('data')}")


class Rpc:
    def __init__(self, url: str = DEVNET, timeout: int = 40):
        self.url = url
        self.timeout = timeout

    def call(self, method: str, params: list[Any] | None = None) -> Any:
        payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or []}
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                r = requests.post(self.url, json=payload, timeout=self.timeout)
                r.raise_for_status()
                body = r.json()
                if "error" in body:
                    raise RpcError(method, body["error"])
                return body["result"]
            except RpcError:
                raise
            except Exception as e:  # 네트워크 순단
                last_err = e
                time.sleep(1.5 * (attempt + 1))
        raise RuntimeError(f"RPC {method} 실패: {last_err}")

    # --- 자주 쓰는 호출 ---
    def health(self) -> str:
        return self.call("getHealth")

    def balance(self, pubkey: str, commitment: str = "confirmed") -> int:
        return self.call("getBalance", [pubkey, {"commitment": commitment}])["value"]

    def latest_blockhash(self) -> str:
        return self.call("getLatestBlockhash", [{"commitment": "confirmed"}])["value"]["blockhash"]

    def send_raw(self, tx_b64: str, skip_preflight: bool = False) -> str:
        opts: dict[str, Any] = {"encoding": "base64", "preflightCommitment": "confirmed"}
        if skip_preflight:
            # 실행 단계에서 실패할 트랜잭션을 '온체인에 남기기' 위한 옵션.
            # preflight 시뮬레이션에서 막히면 체인에 기록되지 않으므로 건너뛴다.
            opts["skipPreflight"] = True
        return self.call("sendTransaction", [tx_b64, opts])

    def status(self, signature: str) -> dict[str, Any] | None:
        res = self.call(
            "getSignatureStatuses", [[signature], {"searchTransactionHistory": True}]
        )
        return res["value"][0]

    def signatures_for_address(self, address: str, limit: int = 10) -> list[dict[str, Any]]:
        return self.call("getSignaturesForAddress", [address, {"limit": limit}])

    def transaction(self, signature: str) -> dict[str, Any] | None:
        return self.call(
            "getTransaction",
            [
                signature,
                {
                    "encoding": "json",
                    "commitment": "confirmed",
                    "maxSupportedTransactionVersion": 0,
                },
            ],
        )

    def wait_any(self, signature: str, timeout_s: int = 60) -> dict[str, Any] | None:
        """성공·실패를 가리지 않고 상태가 잡힐 때까지 폴링(실패 트랜잭션 증빙용)."""
        deadline = time.time() + timeout_s
        last = None
        while time.time() < deadline:
            last = self.status(signature)
            if last:
                return last
            time.sleep(1.0)
        return last

    def confirm(self, signature: str, timeout_s: int = 60) -> dict[str, Any]:
        """finalized(또는 confirmed 실패)까지 폴링."""
        deadline = time.time() + timeout_s
        while time.time() < deadline:
            st = self.status(signature)
            if st:
                if st.get("err"):
                    raise RuntimeError(f"트랜잭션 실행 실패: {st['err']} ({signature})")
                if st.get("confirmationStatus") in ("confirmed", "finalized"):
                    return st
            time.sleep(1.0)
        raise TimeoutError(f"확정 대기 시간 초과: {signature}")
