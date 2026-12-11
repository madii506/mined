// MINED API: launches (pump.fun via PumpPortal, signed in the creator's wallet), the coin registry,
// coin metadata and images, a SHRINCSnet proxy, and the painter that mines every coin's logo into
// its own SHRINCSnet block. Keys live only in api/sign.py, derived from MINED_SEED.
const crypto = require('crypto');
const P = require('../assets/js/plan.js');
const { encode: pngEncode } = require('./_png.js');

const ESPLORA = 'https://mempool.shrincsnet.com/api';
const EXPLORER = 'https://mempool.shrincsnet.com';
const FAUCET = 'https://faucet.shrincsnet.com';
const PUMPPORTAL = 'https://pumpportal.fun/api/trade-local';
const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PptOZzu2HlWT8T6Ycp'];
const RPCS = [process.env.SOLANA_RPC, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'].filter(Boolean);
const PFX = 'mined/';
const BLOCK_SECONDS = Number(process.env.MINED_BLOCK_SECONDS) || 150;
const FAUCET_SATS = 100000000;      // 1 sBTC, the faucet's largest request
const FAUCET_GAP = 16 * 60 * 1000;  // one request every 15 minutes per IP and per address
const FUND_RATE = 2;                // sat/vB for the funding transaction
const UA = { 'user-agent': 'mined-painter/1.0 (+https://github.com/madii506/mined)' };

const SEED = process.env.MINED_SEED && process.env.MINED_SEED.length >= 16 ? crypto.createHash('sha256').update(process.env.MINED_SEED).digest() : null;
const AUTH = SEED ? crypto.createHmac('sha256', SEED).update('mined/sign-api').digest('hex') : null;

// ---------------------------------------------------------------- small helpers
function out(res, code, obj, cache) {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', cache || 'no-store');
  res.end(JSON.stringify(obj));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fj(url, opt = {}, ms = 9000) {
  const r = await fetch(url, { ...opt, headers: { ...UA, ...(opt.headers || {}) }, signal: AbortSignal.timeout(ms) });
  const t = await r.text();
  if (!r.ok) { const e = new Error(`${r.status} ${t.slice(0, 240)}`); e.status = r.status; e.body = t; throw e; }
  try { return JSON.parse(t); } catch (e) { return t; }
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(s) {
  if (typeof s !== 'string' || !s || s.length > 64) return null;
  let n = 0n; for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) return null; n = n * 58n + BigInt(i); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const lead = s.length - s.replace(/^1+/, '').length;
  return Buffer.concat([Buffer.alloc(lead), n ? Buffer.from(hex, 'hex') : Buffer.alloc(0)]);
}
const isPubkey = s => { const b = b58decode(s); return !!b && b.length === 32; };
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function okUrl(u, hosts) {
  if (!u) return '';
  try { const x = new URL(String(u).trim()); if (x.protocol !== 'https:') return ''; if (hosts && !hosts.some(h => x.hostname === h || x.hostname.endsWith('.' + h))) return ''; return x.toString().slice(0, 200); } catch (e) { return ''; }
}
function hostOf(req) { return String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim(); }
async function body(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 900000) throw new Error('request too large'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}
const memo = {};
async function cached(key, ms, fn) {
  const m = memo[key]; if (m && m.v !== undefined && Date.now() - m.t < ms) return m.v;
  if (m && m.p) return m.p;
  const p = fn().then(v => { memo[key] = { t: Date.now(), v }; return v; }).finally(() => { if (memo[key]) delete memo[key].p; });
  memo[key] = { ...(m || { t: 0 }), p };
  try { return await p; } catch (e) { if (m && m.v !== undefined) return m.v; throw e; }
}
const hits = {};
function limited(req, key, max, ms) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'ip';
  const k = key + ':' + ip, now = Date.now(), h = (hits[k] || []).filter(t => now - t < ms);
  h.push(now); hits[k] = h; return h.length > max;
}

// ---------------------------------------------------------------- storage (Vercel Blob)
const blob = () => require('@vercel/blob');
const hasStore = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const blobBase = () => { const id = (process.env.BLOB_STORE_ID || '').replace(/^store_/, '') || String(process.env.BLOB_READ_WRITE_TOKEN || '').split('_')[3] || ''; return id ? `https://${id.toLowerCase()}.public.blob.vercel-storage.com/` : null; };
async function put(path, obj, maxAge = 60) {
  if (!hasStore()) throw new Error('storage is not switched on yet');
  return blob().put(PFX + path, JSON.stringify(obj), { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: maxAge });
}
async function putFile(path, buf, type) {
  if (!hasStore()) throw new Error('storage is not switched on yet');
  return blob().put(PFX + path, buf, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: type, cacheControlMaxAge: 31536000 });
}
async function read(path, fallback, fresh) {
  const b = blobBase(); if (!b || !hasStore()) return fallback;
  const v = fresh ? Date.now() + '' + Math.random().toString(36).slice(2, 6) : Math.floor(Date.now() / 10000);
  try { const r = await fetch(b + PFX + path + '?v=' + v, { signal: AbortSignal.timeout(7000), cache: 'no-store' }); if (!r.ok) return fallback; return await r.json(); } catch (e) { return fallback; }
}
async function listCoins() {
  if (!hasStore()) return [];
  const all = []; let cursor;
  do { const r = await blob().list({ prefix: PFX + 'coins/', limit: 1000, cursor }); all.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor);
  return all.map(b => b.pathname.slice((PFX + 'coins/').length).replace(/\.json$/, '')).filter(isPubkey);
}
const getIndex = () => cached('index', 8000, () => read('index.json', { coins: [], updated: 0 }));

// ---------------------------------------------------------------- SHRINCSnet
const chain = {
  tip: () => fj(`${ESPLORA}/blocks/tip/height`).then(Number),
  blocks: () => fj(`${ESPLORA}/v1/blocks`),
  utxos: a => fj(`${ESPLORA}/address/${a}/utxo`),
  status: t => fj(`${ESPLORA}/tx/${t}/status`),
  summary: h => fj(`${ESPLORA}/v1/block/${h}/summary`, {}, 20000),
  mempoolBlocks: () => fj(`${ESPLORA}/v1/fees/mempool-blocks`),
  broadcast: async hex => {
    const r = await fetch(`${ESPLORA}/tx`, { method: 'POST', body: hex, headers: { ...UA, 'content-type': 'text/plain' }, signal: AbortSignal.timeout(15000) });
    const t = (await r.text()).trim();
    if (!r.ok) { const e = new Error(t.slice(0, 300)); e.status = r.status; throw e; }
    return t;
  },
};
async function lastBlock() {
  const b = await chain.blocks(); const t = b[0];
  return { height: t.height, ts: t.timestamp, next: t.timestamp + BLOCK_SECONDS };
}
async function mempoolTop() {
  const mb = await chain.mempoolBlocks().catch(() => []);
  let top = 0, vsize = 0;
  for (const b of mb || []) { vsize += b.blockVSize || 0; for (const f of b.feeRange || []) top = Math.max(top, f); }
  return { top, vsize };
}
async function waitForBlock(after, deadline) {
  while (Date.now() < deadline) {
    const h = await chain.tip().catch(() => after);
    if (h > after) return h;
    await sleep(2000);
  }
  return null;
}
async function faucetClaim(address) {
  const ch = await fj(`${FAUCET}/api/challenge`);
  const challenge = String(ch.challenge), bits = Number(ch.bits);
  if (!challenge || !(bits > 0 && bits < 40)) throw new Error('faucet challenge looks wrong');
  let n = 0; const t0 = Date.now();
  for (;;) {
    const h = crypto.createHash('sha256').update(`${challenge}:${n}`).digest();
    let z = 0; for (const byte of h) { if (byte === 0) { z += 8; continue; } z += Math.clz32(byte) - 24; break; }
    if (z >= bits) break;
    n++; if (Date.now() - t0 > 60000) throw new Error('faucet proof of work took too long');
  }
  return fj(`${FAUCET}/api/claim`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address, sats: FAUCET_SATS, challenge, nonce: String(n) }) }, 20000);
}

// ---------------------------------------------------------------- Solana
async function rpc(method, params) {
  let last;
  for (const u of RPCS) {
    try {
      const j = await fj(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }, 12000);
      if (j.error) { last = new Error(j.error.message || 'rpc error'); if (/blockhash|signature|invalid|simulat/i.test(last.message)) throw last; continue; }
      return j.result;
    } catch (e) { last = e; if (/blockhash|invalid|simulat/i.test(e.message || '')) throw e; }
  }
  throw last || new Error('no Solana RPC answered');
}

// ---------------------------------------------------------------- signer (api/sign.py)
async function signer(host, payload, ms = 280000) {
  if (!AUTH) throw new Error('MINED_SEED is not set');
  const r = await fetch(`https://${host}/api/sign`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-mined-auth': AUTH }, body: JSON.stringify(payload), signal: AbortSignal.timeout(ms) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { throw new Error(`signer ${r.status}: ${t.slice(0, 200)}`); }
  if (!r.ok) throw new Error(`signer: ${j.error || r.status}`);
  return j;
}

// ---------------------------------------------------------------- coin records
const STATUS_TEXT = {
  queued: 'In the queue', funding: 'Waiting for test coins', funded: 'Funded, signing', broadcast: 'In the mempool',
  mined: 'Mined', failed: 'Stopped',
};
function publicCoin(c, full) {
  if (!c) return null;
  const j = c.job || {};
  const o = {
    mint: c.mint, name: c.name, symbol: c.symbol, description: full ? c.description : undefined,
    twitter: c.twitter || '', website: c.website || '', telegram: c.telegram || '',
    creator: c.creator, sig: c.sig, image: c.image || null, mode: c.mode || 'tones',
    status: c.status || 'queued', statusText: STATUS_TEXT[c.status] || c.status,
    launchedAt: c.launchedAt || null, queuedAt: c.queuedAt || null, minedAt: j.mined ? j.mined.at : null,
    height: j.mined ? j.mined.height : null, block: j.mined ? j.mined.hash : null, clean: j.mined ? j.mined.clean : null,
    cost: j.plan ? j.plan.totalSats : null,
  };
  if (full) {
    o.levels = c.levels;
    o.job = {
      status: j.status || 'queued', attempt: j.attempt || 0, note: j.note || '', plan: j.plan || null,
      claim: j.claim || null, fund: j.fund || null, broadcast: j.broadcast || null, mined: j.mined || null,
      rows: j.rows || null, log: (j.log || []).slice(-40), error: j.error || null,
    };
  }
  return o;
}
function summary(c) { const p = publicCoin(c); delete p.description; return p; }
function logTo(job, msg) { (job.log = job.log || []).push({ at: Date.now(), msg }); if (job.log.length > 80) job.log.splice(0, job.log.length - 80); }

function validLevels(lv) {
  if (!Array.isArray(lv) || lv.length !== P.ROWS) return null;
  const outRows = [];
  for (const row of lv) {
    if (!Array.isArray(row) || row.length !== P.COLS) return null;
    const r = row.map(Number); if (r.some(v => !Number.isInteger(v) || v < 0 || v > P.MAX_LEVEL)) return null;
    outRows.push(r);
  }
  return outRows;
}

function renderPicture(levels, size) {
  const n = P.COLS, cell = Math.max(1, Math.floor(size / n)), pad = cell >= 8 ? Math.max(1, Math.round(cell / 10)) : 0, W = n * cell;
  const px = Buffer.alloc(W * W * 3);
  for (let i = 0; i < W * W; i++) { px[i * 3] = 17; px[i * 3 + 1] = 19; px[i * 3 + 2] = 31; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = P.RGB[levels[y][x]];
    for (let yy = y * cell + pad; yy < (y + 1) * cell - pad; yy++) for (let xx = x * cell + pad; xx < (x + 1) * cell - pad; xx++) { const i = (yy * W + xx) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; }
  }
  return pngEncode(W, W, px, 3);
}

// ---------------------------------------------------------------- launch: prepare + submit
async function prepare(req, res) {
  if (limited(req, 'prep', 12, 600000)) return out(res, 429, { error: 'Too many launches from here. Try again in a few minutes.' });
  if (!hasStore()) return out(res, 503, { error: 'Launching opens once the site storage is switched on.' });
  const b = await body(req);
  const creator = String(b.creator || ''), mint = String(b.mint || '');
  if (!isPubkey(creator) || !isPubkey(mint)) return out(res, 400, { error: 'Wallet or mint address is not valid.' });
  const name = clean(b.name, 32), symbol = clean(b.symbol, 10).replace(/[^A-Za-z0-9$]/g, '').toUpperCase();
  if (!name || !symbol) return out(res, 400, { error: 'Give the coin a name and a ticker.' });
  const levels = validLevels(b.levels); if (!levels) return out(res, 400, { error: 'The 21 x 21 picture is missing.' });
  const buy = Math.max(0, Math.min(25, Number(b.buy) || 0));
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.logo || ''));
  if (!m) return out(res, 400, { error: 'Add a logo image.' });
  const logoBuf = Buffer.from(m[2], 'base64');
  if (logoBuf.length > 400000) return out(res, 400, { error: 'The logo is too large (400 KB at most).' });
  const exists = await read(`coins/${mint}.json`, null, true);
  if (exists) return out(res, 409, { error: 'That mint is already registered.' });
  const host = hostOf(req);
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const up = await putFile(`logos/${mint}.${ext}`, logoBuf, 'image/' + m[1]);
  const draft = {
    mint, creator, name, symbol, description: clean(b.description, 600),
    twitter: okUrl(b.twitter, ['x.com', 'twitter.com']), website: okUrl(b.website), telegram: okUrl(b.telegram, ['t.me', 'telegram.me']),
    levels, mode: b.mode === 'exact' ? 'exact' : 'tones', image: up.url, host, createdAt: Date.now(), buy,
  };
  await put(`drafts/${mint}.json`, draft, 60);
  const uri = `https://${host}/api/meta/${mint}`;
  const pp = {
    publicKey: creator, action: 'create', tokenMetadata: { name, symbol, uri }, mint,
    denominatedInSol: 'true', amount: buy, slippage: Math.max(1, Math.min(50, Number(b.slippage) || 10)),
    priorityFee: Math.max(0.00001, Math.min(0.01, Number(b.prio) || 0.0005)), pool: 'pump',
  };
  const r = await fetch(PUMPPORTAL, { method: 'POST', headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify(pp), signal: AbortSignal.timeout(15000) });
  if (!r.ok) {
    const t = (await r.text()).slice(0, 200);
    const hint = r.status === 400 ? ' Check that the wallet holds enough SOL for the launch, the dev buy and fees.' : '';
    return out(res, 502, { error: `pump.fun did not build the launch (${r.status}).${hint}`, detail: t });
  }
  const tx = Buffer.from(await r.arrayBuffer());
  return out(res, 200, { tx: tx.toString('base64'), uri, image: up.url });
}

async function submit(req, res) {
  if (limited(req, 'submit', 40, 600000)) return out(res, 429, { error: 'Slow down a little.' });
  const b = await body(req);
  const mint = String(b.mint || ''), sig = String(b.sig || '');
  if (!isPubkey(mint) || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) return out(res, 400, { error: 'Bad mint or signature.' });
  const have = await read(`coins/${mint}.json`, null, true);
  if (have) return out(res, 200, { coin: publicCoin(have, true) });
  const draft = await read(`drafts/${mint}.json`, null, true);
  if (!draft) return out(res, 404, { error: 'No launch was prepared for this mint.' });
  const tx = await rpc('getTransaction', [sig, { encoding: 'json', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]).catch(() => null);
  if (!tx) return out(res, 202, { pending: true });
  if (tx.meta && tx.meta.err) return out(res, 400, { error: 'The launch transaction failed on Solana.', detail: JSON.stringify(tx.meta.err).slice(0, 200) });
  const keys = [...(tx.transaction.message.accountKeys || []), ...((tx.meta && tx.meta.loadedAddresses && tx.meta.loadedAddresses.writable) || []), ...((tx.meta && tx.meta.loadedAddresses && tx.meta.loadedAddresses.readonly) || [])];
  if (keys[0] !== draft.creator) return out(res, 400, { error: 'That transaction was not paid by the launching wallet.' });
  if (!keys.includes(mint) || !keys.includes(PUMP_PROGRAM)) return out(res, 400, { error: 'That transaction did not create this coin on pump.fun.' });
  const acct = await rpc('getAccountInfo', [mint, { encoding: 'base64', commitment: 'confirmed' }]).catch(() => null);
  if (!acct || !acct.value || !TOKEN_PROGRAMS.includes(acct.value.owner)) return out(res, 202, { pending: true });
  const coin = { ...draft, sig, launchedAt: (tx.blockTime || Math.floor(Date.now() / 1000)) * 1000, queuedAt: Date.now(), status: 'queued', job: { status: 'queued', attempt: 0, log: [] } };
  logTo(coin.job, 'Launched on pump.fun and queued for mining');
  await put(`coins/${mint}.json`, coin, 60);
  return out(res, 200, { coin: publicCoin(coin, true) });
}

// ---------------------------------------------------------------- the painter
async function takeLock(ms) {
  const me = crypto.randomBytes(8).toString('hex');
  const cur = await read('lock.json', null, true);
  if (cur && cur.until > Date.now() && cur.id) return null;
  await put('lock.json', { id: me, until: Date.now() + ms }, 60);
  await sleep(1200);
  const again = await read('lock.json', null, true);
  return again && again.id === me ? me : null;
}
async function dropLock(me) { const cur = await read('lock.json', null, true); if (cur && cur.id === me) await put('lock.json', { id: null, until: 0 }, 60); }

async function homeInfo(host, painter) {
  if (!painter.home) { const h = await signer(host, { op: 'home' }, 60000); painter.home = h.home; }
  const us = await chain.utxos(painter.home.address);
  const conf = us.filter(u => u.status && u.status.confirmed);
  painter.balance = conf.reduce((s, u) => s + u.value, 0);
  painter.pending = us.filter(u => !(u.status && u.status.confirmed)).reduce((s, u) => s + u.value, 0);
  painter.utxos = conf.length;
  return conf.sort((a, b) => b.value - a.value);
}

// queued -> funded: plan, make sure the painter wallet holds enough, fund the 21 row wallets
async function stepFund(coin, painter, host) {
  const job = coin.job;
  const mp = await mempoolTop();
  const plan = P.makePlan(coin.levels, { mempoolTop: mp.top });
  job.top = mp.top;
  job.plan = { base: +plan.base.toFixed(2), totalSats: plan.totalSats, txCount: plan.txCount, vsize: Math.round(plan.vsize) };
  const conf = await homeInfo(host, painter);
  const need = plan.totalSats + 40000;
  if (painter.balance < need) {
    const last = painter.lastClaim && painter.lastClaim.at || 0;
    coin.status = job.status = 'funding';
    if (Date.now() - last < FAUCET_GAP) { job.note = 'Waiting for test coins from the faucet'; return 'wait'; }
    try {
      const c = await faucetClaim(painter.home.address);
      painter.lastClaim = { at: Date.now(), txid: c.txid || null, ok: true };
      job.claim = { txid: c.txid || null, at: Date.now() };
      job.note = 'Claimed 1 test BTC from the SHRINCSnet faucet; it confirms with the next block';
      logTo(job, `Faucet sent 1 sBTC to the painter (${String(c.txid || '').slice(0, 12)}…)`);
    } catch (e) {
      painter.lastClaim = { at: Date.now(), ok: false, error: String(e.message).slice(0, 160) };
      job.note = 'The faucet said no for now: ' + String(e.message).slice(0, 120);
      logTo(job, job.note);
    }
    return 'wait';
  }
  const addrs = await signer(host, { op: 'addresses', mint: coin.mint, attempt: job.attempt || 0 }, 60000);
  const picked = []; let sum = 0;
  for (const u of conf) { if (sum >= need) break; picked.push({ txid: u.txid, vout: u.vout, value: u.value }); sum += u.value; if (picked.length >= 6) break; }
  if (sum < need) { job.note = 'The painter wallet is split into too many small coins'; return 'wait'; }
  const outs = plan.chains.map((c, k) => [c.fund, addrs.rows[k].spk]);
  const f = await signer(host, { op: 'fund', utxos: picked, outs, fee_rate: FUND_RATE }, 120000);
  const txid = await chain.broadcast(f.hex);
  if (txid !== f.txid) throw new Error('funding broadcast returned an unexpected txid');
  const lb = await lastBlock().catch(() => ({ height: null }));
  job.fund = { txid, fee: f.fee, at: Date.now(), height: lb.height };
  job.rowAddresses = addrs.rows.map(r => r.address);
  coin.status = job.status = 'funded';
  job.note = 'Row wallets funded; the chains go out right after the funding confirms';
  logTo(job, `Funded 21 row wallets in ${txid.slice(0, 12)}… (${(plan.totalSats / 1e8).toFixed(4)} sBTC)`);
  return 'next';
}

// funded -> broadcast: sign every row (in parallel), then send them all right after a block.
// A warm instance keeps the signed rows, so a tick that has to wait does not sign twice.
const SIGNED = { key: null, rows: null };
async function stepPaint(coin, painter, host, deadline) {
  const job = coin.job;
  const st = await chain.status(job.fund.txid).catch(() => null);
  if (!st || !st.confirmed) { job.note = 'Waiting for the funding transaction to confirm'; return 'wait'; }
  if (deadline - Date.now() < 200000) { job.note = 'Signing starts on the next tick'; return 'wait'; }
  const plan = P.makePlan(coin.levels, { mempoolTop: job.top });
  const t0 = Date.now();
  const key = coin.mint + ':' + (job.attempt || 0) + ':' + job.fund.txid;
  const signOne = async k => {
    const c = plan.chains[k];
    for (let a = 0; a < 2; a++) {
      try { return await signer(host, { op: 'row', mint: coin.mint, attempt: job.attempt || 0, row: k, funding: [job.fund.txid, k, c.fund], txs: c.txs }, 240000); }
      catch (e) { if (a) throw e; await sleep(1500); }
    }
  };
  let rows = SIGNED.key === key ? SIGNED.rows : null;
  if (!rows) {
    rows = await Promise.all(plan.chains.map((c, k) => signOne(k)));
    SIGNED.key = key; SIGNED.rows = rows;
    logTo(job, `Signed ${rows.reduce((s, r) => s + r.txs.length, 0)} SHRINCS transactions in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  // send right after a block, with no other painting waiting in the mempool
  const room = Math.min(25, BLOCK_SECONDS / 4);
  for (let tries = 0; ; tries++) {
    const lb = await lastBlock();
    const mp = await mempoolTop();
    const secs = lb.next - Date.now() / 1000;
    const busy = !(mp.top < plan.base - 0.5 && mp.vsize < 120000);
    if (!busy && secs > room) break;
    if (Date.now() + Math.max(secs, 0) * 1000 + 30000 > deadline || tries > 3) {
      job.note = busy ? 'Another painting is waiting in the mempool; ours goes after the next block' : 'Waiting for a fresh block to send the painting';
      return 'wait';
    }
    await waitForBlock(lb.height, Math.min(deadline - 20000, Date.now() + (Math.max(secs, 0) + 60) * 1000));
    await sleep(1500);
  }
  const after = await chain.tip();
  const sendTx = async (txid, hex) => {
    for (let i = 0; i < 40; i++) {
      try { const got = await chain.broadcast(hex); if (got !== txid) throw new Error('unexpected txid ' + got); return; }
      catch (e) { const m = e.message || ''; if (/-27|already|txn-already/i.test(m)) return; if (/-25|missing|inputs/i.test(m)) { await sleep(400); continue; } throw e; }
    }
    throw new Error('parent never arrived for ' + txid);
  };
  const sent = await Promise.allSettled(rows.map(async r => { for (const [txid, hex] of r.txs) await sendTx(txid, hex); return r.txs.length; }));
  const bad = sent.filter(s => s.status === 'rejected');
  job.rows = rows.map(r => r.txs.map(t => t[0]));
  job.broadcast = { at: Date.now(), after, sent: sent.filter(s => s.status === 'fulfilled').reduce((s, x) => s + x.value, 0) };
  if (bad.length) { job.error = String(bad[0].reason && bad[0].reason.message || bad[0].reason).slice(0, 300); logTo(job, `${bad.length} rows were refused: ${job.error}`); }
  coin.status = job.status = 'broadcast';
  job.note = `All ${job.broadcast.sent} transactions are in the mempool for block ${after + 1}`;
  logTo(job, `Broadcast ${job.broadcast.sent} transactions after block ${after}`);
  return 'next';
}

// broadcast -> mined: find the block and check the picture landed in order
async function stepVerify(coin) {
  const job = coin.job;
  const first = job.rows[0][0];
  const st = await chain.status(first).catch(() => null);
  if (!st || !st.confirmed) {
    const tip = await chain.tip().catch(() => 0);
    if (tip > job.broadcast.after + 6) { coin.status = job.status = 'failed'; job.note = 'The painting did not confirm'; logTo(job, job.note); return 'done'; }
    job.note = `In the mempool for block ${job.broadcast.after + 1}`; return 'wait';
  }
  const sum = await chain.summary(st.block_hash);
  const pos = new Map(sum.map((t, i) => [t.txid, i]));
  const ours = job.rows.flat();
  const idx = ours.map(t => pos.has(t) ? pos.get(t) : -1);
  const missing = idx.filter(i => i < 0).length;
  const found = idx.filter(i => i >= 0);
  const start = found.length ? Math.min(...found) : -1;
  const inOrder = !missing && idx.every((v, i) => v === start + i);
  const foreignBefore = start > 1 ? start - 1 : 0;
  job.mined = { at: Date.now(), height: st.block_height, hash: st.block_hash, clean: inOrder && start === 1, start, missing, foreignBefore, txs: sum.length };
  coin.status = job.status = 'mined';
  job.note = job.mined.clean ? `Mined in block ${st.block_height}, every square in place` : `Mined in block ${st.block_height}; ${missing ? missing + ' transactions landed elsewhere' : foreignBefore + ' other transactions came first'}`;
  logTo(job, job.note);
  return 'done';
}

async function tick(host, budgetMs) {
  if (!SEED) return { ran: false, note: 'MINED_SEED is not set' };
  if (!hasStore()) return { ran: false, note: 'storage is not switched on' };
  const deadline = Date.now() + budgetMs;
  const idx0 = await read('index.json', { coins: [], updated: 0 }, true);
  const known = new Map((idx0.coins || []).map(c => [c.mint, c]));
  let found = 0;
  for (const m of await listCoins()) if (!known.has(m)) { const c = await read(`coins/${m}.json`, null, true); if (c) { known.set(m, summary(c)); found++; } }
  const active = [...known.values()].filter(c => !['mined', 'failed'].includes(c.status)).sort((a, b) => (a.queuedAt || 0) - (b.queuedAt || 0));
  if (!active.length) {
    if (found) await put('index.json', { coins: [...known.values()].sort((a, b) => (b.queuedAt || 0) - (a.queuedAt || 0)), updated: Date.now() }, 60);
    return { ran: false, note: 'nothing to paint' };
  }
  const me = await takeLock(budgetMs + 15000);
  if (!me) return { ran: false, note: 'another tick is running' };
  const report = [];
  try {
    const painter = await read('painter.json', {}, true);
    // the oldest coin moves first; while it waits in the mempool the next one may get funded
    let firstWaiting = false;
    for (let i = 0; i < Math.min(2, active.length) && Date.now() < deadline - 15000; i++) {
      if (i === 1 && !firstWaiting) break;
      const coin = await read(`coins/${active[i].mint}.json`, null, true); if (!coin) continue;
      coin.job = coin.job || { status: 'queued', attempt: 0, log: [] };
      const onlyFund = i === 1;
      if (onlyFund && !['queued', 'funding'].includes(coin.job.status)) break;
      for (let s = 0; s < 4 && Date.now() < deadline - 15000; s++) {
        let r;
        try {
          const js = coin.job.status;
          if (js === 'queued' || js === 'funding') r = await stepFund(coin, painter, host);
          else if (js === 'funded') r = await stepPaint(coin, painter, host, deadline);
          else if (js === 'broadcast') r = await stepVerify(coin);
          else r = 'done';
          if (coin.job.errors) coin.job.errors = 0;
        } catch (e) {
          coin.job.error = String(e.message || e).slice(0, 300); logTo(coin.job, 'Error: ' + coin.job.error);
          coin.job.errors = (coin.job.errors || 0) + 1;
          if (coin.job.errors >= 8) { coin.status = coin.job.status = 'failed'; coin.job.note = 'Stopped after repeated errors'; }
          r = 'wait';
        }
        report.push([coin.symbol, coin.job.status, r]);
        if (r !== 'next' || onlyFund) break;
      }
      await put(`coins/${coin.mint}.json`, coin, 60);
      known.set(coin.mint, summary(coin));
      if (i === 0) firstWaiting = coin.job.status === 'broadcast';
    }
    painter.updated = Date.now();
    await put('painter.json', painter, 60);
    const coins = [...known.values()].sort((a, b) => (b.queuedAt || 0) - (a.queuedAt || 0));
    await put('index.json', { coins, updated: Date.now() }, 60);
    return { ran: true, report };
  } finally { await dropLock(me).catch(() => {}); }
}

// ---------------------------------------------------------------- read routes
async function stats() {
  const [idx, painter, lb] = await Promise.all([
    getIndex(), cached('painter', 15000, () => read('painter.json', {})), cached('lb', 8000, () => lastBlock()).catch(() => null),
  ]);
  const coins = idx.coins || [];
  return {
    tip: lb, painter: painter && painter.home ? { address: painter.home.address, balance: painter.balance ?? null, pending: painter.pending ?? null, updated: painter.updated || null, lastClaim: painter.lastClaim ? { at: painter.lastClaim.at, ok: painter.lastClaim.ok } : null } : null,
    on: { seed: !!SEED, store: hasStore() },
    coins: { total: coins.length, mined: coins.filter(c => c.status === 'mined').length, queue: coins.filter(c => !['mined', 'failed'].includes(c.status)).length },
    explorer: EXPLORER,
  };
}
const CHAIN_OK = [/^blocks\/tip\/height$/, /^v1\/blocks(\/\d+)?$/, /^v1\/block\/[0-9a-f]{64}\/summary$/, /^v1\/fees\/mempool-blocks$/, /^mempool$/, /^tx\/[0-9a-f]{64}(\/status)?$/, /^block-height\/\d+$/, /^address\/tb1[a-z0-9]{20,90}$/];

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x'); const q = url.searchParams; const a = q.get('a') || '';
  try {
    if (a === 'stats') return out(res, 200, await stats(), 'public, max-age=5, s-maxage=5');
    if (a === 'coins') { const idx = await getIndex(); return out(res, 200, { coins: idx.coins || [], updated: idx.updated || 0 }, 'public, max-age=5, s-maxage=8'); }
    if (a === 'coin') {
      const m = q.get('m') || ''; if (!isPubkey(m)) return out(res, 400, { error: 'bad mint' });
      const c = await read(`coins/${m}.json`, null, true);
      if (!c) { const d = await read(`drafts/${m}.json`, null); return out(res, d ? 202 : 404, d ? { draft: true, coin: { mint: m, name: d.name, symbol: d.symbol, image: d.image, levels: d.levels, status: 'launching' } } : { error: 'No MINED coin with that mint.' }); }
      return out(res, 200, { coin: publicCoin(c, true), explorer: EXPLORER }, 'public, max-age=3, s-maxage=3');
    }
    if (a === 'meta') {
      const m = q.get('m') || url.pathname.split('/').pop(); if (!isPubkey(m)) return out(res, 400, { error: 'bad mint' });
      const c = await read(`coins/${m}.json`, null) || await read(`drafts/${m}.json`, null);
      if (!c) return out(res, 404, { error: 'unknown coin' });
      const host = c.host || hostOf(req);
      const meta = {
        name: c.name, symbol: c.symbol,
        description: (c.description ? c.description + '\n\n' : '') + `Mined into Bitcoin by MINED: https://${host}/coin/${m}`,
        image: c.image, showName: true, createdOn: `https://${host}`,
      };
      if (c.twitter) meta.twitter = c.twitter; if (c.website) meta.website = c.website; if (c.telegram) meta.telegram = c.telegram;
      return out(res, 200, meta, 'public, max-age=300, s-maxage=3600');
    }
    if (a === 'img') {
      const m = (q.get('m') || '').replace(/\.png$/, ''); if (!isPubkey(m)) return out(res, 400, { error: 'bad mint' });
      const c = await read(`coins/${m}.json`, null) || await read(`drafts/${m}.json`, null);
      if (!c || !validLevels(c.levels)) return out(res, 404, { error: 'unknown coin' });
      const size = Math.max(21, Math.min(1050, Number(q.get('s')) || 420));
      res.statusCode = 200; res.setHeader('content-type', 'image/png'); res.setHeader('cache-control', 'public, max-age=86400, s-maxage=604800');
      return res.end(renderPicture(c.levels, size));
    }
    if (a === 'chain') {
      const p = String(q.get('p') || '').replace(/^\/+/, '');
      if (!CHAIN_OK.some(r => r.test(p))) return out(res, 400, { error: 'path not allowed' });
      const ttl = /summary|block-height/.test(p) ? 3600000 : 4000;
      const j = await cached('c:' + p, ttl, () => fj(`${ESPLORA}/${p}`, {}, 15000));
      return out(res, 200, j, /summary/.test(p) ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=4, s-maxage=4');
    }
    if (a === 'prepare' && req.method === 'POST') return await prepare(req, res);
    if (a === 'submit' && req.method === 'POST') return await submit(req, res);
    if (a === 'send' && req.method === 'POST') {
      if (limited(req, 'send', 30, 600000)) return out(res, 429, { error: 'Slow down a little.' });
      const b = await body(req); const tx = String(b.tx || '');
      if (!/^[A-Za-z0-9+/=]{100,3000}$/.test(tx)) return out(res, 400, { error: 'bad transaction' });
      const sig = await rpc('sendTransaction', [tx, { encoding: 'base64', skipPreflight: false, maxRetries: 3, preflightCommitment: 'confirmed' }]);
      return out(res, 200, { sig });
    }
    if (a === 'bal') {
      const w = q.get('w') || ''; if (!isPubkey(w)) return out(res, 400, { error: 'bad wallet' });
      const r = await rpc('getBalance', [w, { commitment: 'confirmed' }]);
      return out(res, 200, { sol: (r && r.value != null ? r.value : 0) / 1e9 }, 'no-store');
    }
    if (a === 'status' && req.method === 'POST') {
      const b = await body(req); const sig = String(b.sig || '');
      if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) return out(res, 400, { error: 'bad signature' });
      const r = await rpc('getSignatureStatuses', [[sig], { searchTransactionHistory: false }]);
      return out(res, 200, { status: r && r.value && r.value[0] || null });
    }
    if (a === 'tick' || a === 'run') {
      const secret = process.env.CRON_SECRET, auth = req.headers.authorization || '';
      const cron = /vercel-cron/i.test(req.headers['user-agent'] || '');
      const inner = AUTH && req.headers['x-mined-auth'] === AUTH;
      if (!(inner || (secret ? auth === 'Bearer ' + secret : cron))) return out(res, 200, { ran: false, note: 'the painter runs on its own schedule' });
      return out(res, 200, await tick(hostOf(req), Number(process.env.MINED_TICK_MS) || 250000));
    }
    if (a === 'selftest') {
      const secret = process.env.CRON_SECRET, auth = req.headers.authorization || '';
      if (!(secret && auth === 'Bearer ' + secret)) return out(res, 401, { error: 'not allowed' });
      return out(res, 200, await signer(hostOf(req), { op: 'selftest' }, 120000));
    }
    return out(res, 404, { error: 'unknown route' });
  } catch (e) {
    return out(res, e.status === 429 ? 429 : 500, { error: String(e.message || e).slice(0, 300) });
  }
};
module.exports._test = { b58decode, isPubkey, validLevels, renderPicture, publicCoin, faucetClaim, P };
