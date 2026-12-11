"""MINED painter: sign the transactions that draw a coin's 21 x 21 logo into one SHRINCSnet block.

Layout (what the explorer draws, 86 units wide, first fit, rows grow upward):

    band k (4 units tall) = [lead] + 21 pixels (4 x 4) + 6 fillers + child

  * pixel  : P2MR spend through the post-quantum leaf with a STATELESS SHRINCS signature
             (5,777 bytes) and a 32-byte OP_RETURN holding the coin's Solana mint.
             1,604.5 vB, a 4 x 4 square. Its fee rate picks its colour.
  * lead   : (bands 1..20) a small stateful SHRINCS spend that takes the band's first cell,
             so every band's pixels sit at x = 1..84 like the bottom band (the coinbase
             takes that cell there).
  * fillers: small stateful SHRINCS spends that fill the band's 1-unit side columns.
  * child  : the last small spend. Fillers and child pay the "lift" that makes the whole
             chain one chunk at the row's rate R, so rows land in order.

Every transaction is signed with SHRINCS. Each row has its own key, derived from the
painter seed, the coin, the attempt and the row, and its 8 stateful leaves are used in a
fixed order for a fixed set of messages, so signing again produces the same bytes."""
import hashlib
import hmac
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "vendor"))

import fastshrincs  # noqa: E402

fastshrincs.enable()

from test_framework.crypto import p521  # noqa: E402
from test_framework.messages import COutPoint, CTransaction, CTxIn, CTxInWitness, CTxOut  # noqa: E402
from test_framework.p2mr import (  # noqa: E402
    KEY_TYPE_SHRINCS, LEAF_VERSION_ECC, LEAF_VERSION_PQC, ShrincsKey,
    p2mr_construct, p2mr_control_block, p2mr_sighash, pqc_shrincs_pubkey, sign_pqc_shrincs,
)
from test_framework.script import CScript, OP_CHECKSIG, OP_RETURN, SIGHASH_ALL  # noqa: E402
from test_framework.segwit_addr import encode_segwit_address  # noqa: E402

HRP = "tb"
ROW_DEPTH = 3       # 2^3 = 8 stateful signatures: lead + 6 fillers + child
MAIN_DEPTH = 1      # the coin's main wallet only signs statelessly
B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def b58decode(s):
    n = 0
    for ch in s:
        n = n * 58 + B58.index(ch)
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    pad = len(s) - len(s.lstrip("1"))
    return b"\0" * pad + raw


def mint_bytes(mint):
    b = b58decode(mint)
    if len(b) != 32:
        raise ValueError("not a Solana address")
    return b


class Wallet:
    """A P2MR output with a SHRINCS leaf and a P-521 leaf (two leaves: one leaf is non-standard)."""

    def __init__(self, seed, depth):
        self.shrincs = ShrincsKey(seed + b"/shrincs", balanced=True, depth=depth)
        self.p521_sec, self.p521_pub = p521.generate_key(seed + b"/p521")
        self.tree = p2mr_construct([
            ("pqc", CScript([pqc_shrincs_pubkey(self.shrincs), OP_CHECKSIG]), LEAF_VERSION_PQC),
            ("ecc", CScript([self.p521_pub, OP_CHECKSIG]), LEAF_VERSION_ECC),
        ])
        self.spk = bytes(self.tree.scriptPubKey)
        self.address = encode_segwit_address(HRP, 2, self.tree.merkle_root)
        self.capacity = 1 << depth

    def sign(self, tx, i, spent, stateless):
        lf = self.tree.leaves["pqc"]
        if not stateless and self.shrincs.counter >= self.capacity:
            raise RuntimeError("row key is out of stateful signatures")
        msg = p2mr_sighash(tx, spent, SIGHASH_ALL, i, lf, key_version=KEY_TYPE_SHRINCS)
        sig = sign_pqc_shrincs(self.shrincs, msg, SIGHASH_ALL, stateless=stateless)
        while len(tx.wit.vtxinwit) < len(tx.vin):
            tx.wit.vtxinwit.append(CTxInWitness())
        tx.wit.vtxinwit[i].scriptWitness.stack = [sig, bytes(lf.script), p2mr_control_block(lf)]
        return tx


def derive(seed, label):
    return hmac.new(seed, label.encode(), hashlib.sha256).digest()


def main_wallet(seed, mint):
    return Wallet(derive(seed, f"mined/main/{mint}"), MAIN_DEPTH)


def row_wallet(seed, mint, attempt, row):
    return Wallet(derive(seed, f"mined/row/{mint}/{attempt}/{row}"), ROW_DEPTH)


def new_tx(inputs, outputs):
    tx = CTransaction()
    tx.version = 2
    tx.vin = [CTxIn(COutPoint(int(t, 16), n), nSequence=0xfffffffd) for t, n in inputs]
    tx.vout = [CTxOut(v, s) for v, s in outputs]
    return tx


def op_return(data):
    return bytes(CScript([OP_RETURN, data]))


def vsize(tx):
    return tx.get_weight() / 4


def sign_fund(seed, mint, utxos, outs, fee_rate):
    """Spend the main wallet's coins into the row outputs, change back to the main wallet.
    utxos: [{txid, vout, value}], outs: [[value, spk_hex]]. Returns (txid, hex, fee, change)."""
    w = main_wallet(seed, mint)
    outs = [(int(v), bytes.fromhex(s)) for v, s in outs]
    need = sum(v for v, _ in outs)
    have = sum(int(u["value"]) for u in utxos)
    ins = [(u["txid"], int(u["vout"])) for u in utxos]
    spent = [CTxOut(int(u["value"]), w.spk) for u in utxos]
    # sign once to learn the size, then again with the final fee (stateless: no state to spend)
    fee = 0
    for _ in range(2):
        change = have - need - fee
        if change < 1000:
            raise RuntimeError(f"main wallet holds {have} sats, needs {need + fee + 1000}")
        tx = new_tx(ins, outs + [(change, w.spk)])
        for i in range(len(ins)):
            w.sign(tx, i, spent, stateless=True)
        fee = math.ceil(vsize(tx) * fee_rate)
    change = have - need - fee
    tx = new_tx(ins, outs + [(change, w.spk)])
    for i in range(len(ins)):
        w.sign(tx, i, spent, stateless=True)
    return tx.txid_hex, tx.serialize().hex(), fee, change


def sign_row(seed, mint, attempt, row, funding, txs, home_spk):
    """Sign one row's chain. funding = [txid, vout, value]; txs = [[kind, vsize, fee], ...] in
    chain order (kinds: lead, pixel, filler, child). The child pays to home_spk. Returns
    [[txid, hex], ...] and checks every size against the plan."""
    w = row_wallet(seed, mint, attempt, row)
    data = mint_bytes(mint)
    home = bytes.fromhex(home_spk)
    prev_txid, prev_n, value = funding[0], int(funding[1]), int(funding[2])
    out = []
    for kind, v_plan, fee in txs:
        fee = int(fee)
        new_value = value - fee
        if new_value < 330:
            raise RuntimeError(f"row {row}: output would be dust ({new_value})")
        if kind == "pixel":
            outputs = [(new_value, w.spk), (0, op_return(data))]
        elif kind == "child":
            outputs = [(new_value, home)]
        else:
            outputs = [(new_value, w.spk)]
        tx = new_tx([(prev_txid, prev_n)], outputs)
        w.sign(tx, 0, [CTxOut(value, w.spk)], stateless=(kind == "pixel"))
        if abs(vsize(tx) - float(v_plan)) > 0.01:
            raise RuntimeError(f"row {row} {kind}: vsize {vsize(tx)} differs from the plan's {v_plan}")
        out.append([tx.txid_hex, tx.serialize().hex()])
        prev_txid, prev_n, value = tx.txid_hex, 0, new_value
    return out


def sizes():
    """The vsize of each kind of transaction, measured by signing dummies (keys from a fixed seed)."""
    seed = b"mined size probe"
    mint = "11111111111111111111111111111111"
    w = row_wallet(seed, mint, 0, 0)
    data = bytes(32)
    px = new_tx([("00" * 32, 0)], [(10_000, w.spk), (0, op_return(data))])
    w.sign(px, 0, [CTxOut(20_000, w.spk)], stateless=True)
    sm = new_tx([("00" * 32, 0)], [(10_000, w.spk)])
    w.sign(sm, 0, [CTxOut(20_000, w.spk)], stateless=False)
    return {"pixel": vsize(px), "small": vsize(sm), "spk_len": len(w.spk)}


def addresses(seed, mint, attempt=0, rows=21):
    m = main_wallet(seed, mint)
    rws = [row_wallet(seed, mint, attempt, r) for r in range(rows)]
    return {"main": {"address": m.address, "spk": m.spk.hex()},
            "rows": [{"address": r.address, "spk": r.spk.hex()} for r in rws]}
