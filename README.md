# MINED

Launch a coin. Get it mined into Bitcoin.

MINED is a pump.fun launchpad where every coin's logo is painted into its own block on
[SHRINCSnet](https://mempool.shrincsnet.com), a public Bitcoin test network that runs the SHRINCS
post-quantum signature proposal and P2MR outputs. A logo becomes 21 × 21 = 441 pixel transactions,
each signed with a stateless SHRINCS signature, plus 167 small frame transactions.

- `index.html`, `launch.html`, `coin.html`, `coins.html`, `blocks.html`, `docs.html`: the site (built from `src/` by `src/build.py`).
- `assets/js/plan.js`: the explorer's layout rules and the painting plan, shared by browser and server.
- `api/mined.js`: launches (PumpPortal, signed in the creator's wallet), the coin registry (Vercel Blob), metadata, and the painter (a Vercel cron every minute).
- `api/sign.py` + `painter/`: the only place painter keys exist. Keys are derived from `MINED_SEED`.

## Settings (Vercel project)

- `MINED_SEED`: any long random secret (40+ characters). Without it the painter stays off.
- A Vercel Blob store connected to the project (sets `BLOB_READ_WRITE_TOKEN`).
- Optional: `CRON_SECRET`, `SOLANA_RPC`.

SHRINCSnet coins have no value and the network may be reset. pump.fun coins are real and risky.

## Credits

SHRINCS by Jonas Nick and Mikhail Kudinov (Blockstream Research). The SHRINCS, P-521 and P2MR
test code in `painter/vendor` comes from shrincsnet/bitcoin-dev (Bitcoin Core's test framework, MIT)
by way of the MIT-licensed SPHINCS painter (github.com/dodo1653/sphinx). tweetnacl is public domain.
