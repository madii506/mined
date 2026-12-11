"""MINED signer: the only place painter keys exist. Called by api/mined.js, never by browsers.

POST /api/sign  (header x-mined-auth: hmac(MINED_SEED, "mined/sign-api"))
  {"op": "addresses", "mint": M, "attempt": A}          -> painter home + this coin's 21 row wallets
  {"op": "fund", "utxos": [...], "outs": [[v, spk]...], "fee_rate": r}
                                                          -> funding tx from the home wallet
  {"op": "row", "mint": M, "attempt": A, "row": k, "funding": [txid, vout, value], "txs": [[kind, vsize, fee]...]}
                                                          -> the row's signed chain
  {"op": "selftest"}                                      -> fast SHRINCS == reference, and timings
"""
import hashlib
import hmac
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "painter")
sys.path.insert(0, ROOT)

import mined_paint as M  # noqa: E402

HOME_LABEL = "home"


def seed():
    s = os.environ.get("MINED_SEED", "")
    if len(s) < 16:
        return None
    return hashlib.sha256(s.encode()).digest()


def auth_token(sd):
    return hmac.new(sd, b"mined/sign-api", hashlib.sha256).hexdigest()


def home_wallet(sd):
    return M.main_wallet(sd, HOME_LABEL)


def run(body):
    sd = seed()
    if sd is None:
        return 503, {"error": "MINED_SEED is not set"}
    op = body.get("op")
    t0 = time.time()
    if op == "addresses":
        mint, attempt = body["mint"], int(body.get("attempt", 0))
        M.mint_bytes(mint)
        h = home_wallet(sd)
        rows = []
        for k in range(21):
            w = M.row_wallet(sd, mint, attempt, k)
            rows.append({"address": w.address, "spk": w.spk.hex()})
        return 200, {"home": {"address": h.address, "spk": h.spk.hex()}, "rows": rows, "ms": int((time.time() - t0) * 1000)}
    if op == "home":
        h = home_wallet(sd)
        return 200, {"home": {"address": h.address, "spk": h.spk.hex()}}
    if op == "fund":
        txid, hx, fee, change = M.sign_fund(sd, HOME_LABEL, body["utxos"], body["outs"], float(body.get("fee_rate", 2)))
        return 200, {"txid": txid, "hex": hx, "fee": fee, "change": change, "ms": int((time.time() - t0) * 1000)}
    if op == "row":
        h = home_wallet(sd)
        out = M.sign_row(sd, body["mint"], int(body.get("attempt", 0)), int(body["row"]), body["funding"], body["txs"], h.spk.hex())
        return 200, {"row": int(body["row"]), "txs": out, "ms": int((time.time() - t0) * 1000)}
    if op == "selftest":
        import fastshrincs
        ok = fastshrincs.selftest()
        t1 = time.time()
        k = M.row_wallet(b"selftest", "11111111111111111111111111111111", 0, 0)
        k.shrincs.sign(b"\x01" * 32, stateless=True)
        return 200, {"ok": ok, "stateless_sign_ms": int((time.time() - t1) * 1000), "sizes": M.sizes()}
    return 400, {"error": "unknown op"}


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self._send(405, {"error": "POST only"})

    def do_POST(self):
        sd = seed()
        if sd is None:
            return self._send(503, {"error": "MINED_SEED is not set"})
        if not hmac.compare_digest(self.headers.get("x-mined-auth", ""), auth_token(sd)):
            return self._send(401, {"error": "not allowed"})
        try:
            n = int(self.headers.get("content-length") or 0)
            body = json.loads(self.rfile.read(n) or b"{}")
            code, obj = run(body)
        except Exception as e:  # report, never leak keys
            code, obj = 500, {"error": f"{type(e).__name__}: {e}"[:400]}
        self._send(code, obj)
