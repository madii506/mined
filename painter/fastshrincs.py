"""Speed-ups for the reference SHRINCS signer (vendor/test_framework/crypto/shrincs.py).

The reference code builds every hash input byte by byte (`replicate` runs a Python
generator per byte) and hashes the same 64-byte first block (pk_seed || 48 zero bytes)
millions of times. Here the first block is hashed once per key and its SHA-256 state is
copied, and the byte helpers use built-ins. The outputs are byte-identical: `selftest()`
signs with both versions and compares."""
import hashlib
import struct

from test_framework.crypto import shrincs as S

_ref = {k: getattr(S, k) for k in ("replicate", "zeros", "xor", "F", "H", "T_sl", "T_sf", "T_k", "H_grind", "PRF", "wots_tw_chain_iter")}
_ref_pack = S.Address.pack
_mid = {}


def _state(pk_seed):
    m = _mid.get(pk_seed)
    if m is None:
        if len(_mid) > 64:
            _mid.clear()
        m = _mid[pk_seed] = hashlib.sha256(bytes(pk_seed) + bytes(48))
    return m


def _th(pk_seed, adrs, msg):
    h = _state(pk_seed).copy()
    h.update(adrs.to_bytes() + msg)
    return h.digest()[:16]


def replicate(b, n):
    return bytes((b,)) * n


def zeros(n):
    return bytes(n)


def xor(s1, s2):
    assert len(s1) == len(s2)
    n = len(s1)
    return (int.from_bytes(s1, "big") ^ int.from_bytes(s2, "big")).to_bytes(n, "big")


def F(pk_seed, ADRS, M_1):
    return _th(pk_seed, ADRS, M_1)


H = T_sl = T_sf = T_k = F


def H_grind(pk_seed, ADRS, digest, counter):
    h = _state(pk_seed).copy()
    h.update(ADRS.to_bytes()[:10] + digest + bytes(8) + counter.to_bytes(2, "big"))
    return h.digest()[:16]


_PACK = struct.Struct(">BQBIII").pack
_PRE = struct.Struct(">BQBII").pack
_J = [j.to_bytes(4, "big") for j in range(1 << 16)]


def wots_tw_chain_iter(node, start, stop, pk_seed, layer, tree_address, keypair_index, chain_index):
    assert start <= stop <= 2**S.WOTS_TW_CHAIN_BITS - 1
    if start == stop:
        return node
    copy = _state(pk_seed).copy
    pre = _PRE(layer, tree_address, S.SL_WOTS_TW_HASH, keypair_index, chain_index)
    for j in range(start, stop):
        h = copy()
        h.update(pre + _J[j] + node)
        node = h.digest()[:16]
    return node


def PRF(pk_seed, sk_seed, ADRS):
    h = _state(pk_seed).copy()
    h.update(ADRS.to_bytes() + sk_seed)
    return h.digest()[:16]


def pack(self, address_type, word1=0, word2=0, word3=0):
    return _PACK(self.height, self.index, address_type, word1, word2, word3)


def enable():
    for k, v in (("replicate", replicate), ("zeros", zeros), ("xor", xor), ("F", F), ("H", H),
                 ("T_sl", T_sl), ("T_sf", T_sf), ("T_k", T_k), ("H_grind", H_grind)):
        setattr(S, k, v)
    S.Address.pack = pack
    S.wots_tw_chain_iter = wots_tw_chain_iter
    S.PRF = PRF


def disable():
    for k, v in _ref.items():
        setattr(S, k, v)
    S.Address.pack = _ref_pack


def selftest():
    """Sign the same messages with the reference and the fast code; they must match."""
    from test_framework.p2mr import ShrincsKey
    out = []
    for fast in (False, True):
        (enable if fast else disable)()
        k = ShrincsKey(b"mined selftest", balanced=True, depth=2)
        out.append((k.pubkey, k.sign(b"\x07" * 32, stateless=True), k.sign(b"\x09" * 32)))
    enable()
    assert out[0] == out[1], "fast SHRINCS differs from the reference"
    return True
