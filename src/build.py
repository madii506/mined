"""Build the MINED pages: one shared shell (head, nav, footer) around each page body in src/."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = '4'
SITE = 'https://mined-nine.vercel.app'
DESC = 'Launch a coin. Get it mined into Bitcoin. Your logo becomes 441 post-quantum transactions in its own SHRINCSnet block.'

def head(title, desc):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#0B0A09">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:url" content="{SITE}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{SITE}/og.png">
<link rel="preload" href="/assets/fonts/Geist.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/mined.css?v={V}">
</head>
<body>
<header class="nav">
  <div class="wrap">
    <a class="brand" href="/" aria-label="MINED home"><span data-mark></span><span class="wm">MINED</span></a>
    <nav class="links" aria-label="Main"><span class="ink" aria-hidden="true"></span><a href="/#how" data-sec="how">How it works</a><a href="/launch">Launch</a><a href="/coins">Coins</a><a href="/blocks">Blocks</a><a href="/painter">Painter</a><a href="/docs">Docs</a></nav>
    <div class="navr">
      <span class="chip" data-live-chip><span class="pulse off"></span>SHRINCSnet</span>
      <a class="ib" href="https://mempool.shrincsnet.com" target="_blank" rel="noopener" aria-label="SHRINCSnet explorer" data-tip="Explorer"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5" class="hot"/></svg></a>
      <a class="ib" href="https://github.com/madii506/mined" target="_blank" rel="noopener" aria-label="Source code on GitHub" data-tip="Code"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/></svg></a>
      <a class="btn pri sm" href="/launch"><span class="shine"></span>Launch a coin</a>
      <button class="burger" aria-label="Menu" aria-expanded="false"><i></i></button>
    </div>
  </div>
  <div class="ticktime" aria-hidden="true"><i></i></div>
</header>
<div class="sheet"><a href="/#how">How it works</a><a href="/launch">Launch <span class="or">→</span></a><a href="/coins">Coins</a><a href="/blocks">Blocks</a><a href="/painter">Painter</a><a href="/docs">Docs</a><div class="sheet-row"><a class="chip" href="https://mempool.shrincsnet.com" target="_blank" rel="noopener">Explorer ↗</a><a class="chip" href="https://github.com/madii506/mined" target="_blank" rel="noopener">Code ↗</a><a class="chip" href="https://faucet.shrincsnet.com" target="_blank" rel="noopener">Faucet ↗</a></div><span class="chip" data-live-chip><span class="pulse off"></span>SHRINCSnet</span><a class="btn pri" href="/launch">Launch a coin</a></div>
'''

FOOT = '''
<footer class="foot">
  <div class="wrap">
    <div><a class="brand" href="/" style="font-size:14px"><span data-mark style="width:22px;height:22px;display:block"></span>MINED</a><p style="margin:14px 0 0;max-width:52ch">SHRINCSnet is a test network: its coins have no value and it may be reset. Launched coins are real and risky. Nothing here is financial advice.</p></div>
    <nav><a href="/#how">How it works</a><a href="/launch">Launch</a><a href="/coins">Coins</a><a href="/blocks">Blocks</a><a href="/painter">Painter</a><a href="/docs">Docs</a><a href="https://mempool.shrincsnet.com" rel="noopener" target="_blank">Explorer ↗</a><a href="https://faucet.shrincsnet.com" rel="noopener" target="_blank">Faucet ↗</a><a href="https://github.com/madii506/mined" rel="noopener" target="_blank">Code ↗</a></nav>
  </div>
  <div class="wrap"><canvas class="footmark" aria-hidden="true"></canvas></div>
</footer>
'''

def scripts(names):
    names = names[:2] + ['fx'] + names[2:]
    return ''.join(f'<script src="/assets/js/{n}.js?v={V}"></script>\n' for n in names) + '</body>\n</html>\n'

PAGES = [
    ('index.html', 'home.html', 'MINED', DESC, ['plan', 'core', 'home']),
    ('launch.html', 'launch.html', 'MINED', 'Launch a coin and get its logo mined into its own SHRINCSnet block.', ['plan', 'core', 'nacl.min', 'wallet', 'launch']),
    ('coin.html', 'coin.html', 'MINED', 'A coin launched on MINED and the SHRINCSnet block its logo was mined into.', ['plan', 'core', 'coin']),
    ('coins.html', 'coins.html', 'MINED', 'Every coin launched on MINED and the block it was mined into.', ['plan', 'core', 'coins']),
    ('blocks.html', 'blocks.html', 'MINED', 'SHRINCSnet, live: every block drawn exactly like the explorer draws it.', ['plan', 'core', 'blocks']),
    ('painter.html', 'painter.html', 'MINED', 'The MINED painter: its SHRINCSnet wallet, its queue, and how anyone can fuel it with free test coins.', ['plan', 'core', 'painter']),
    ('docs.html', 'docs.html', 'MINED', 'How MINED paints a coin logo into a post-quantum Bitcoin block on SHRINCSnet.', ['plan', 'core', 'docs']),
    ('404.html', '404.html', 'MINED', 'This block does not exist.', ['plan', 'core', 'nf']),
]
for out, src, title, desc, js in PAGES:
    p = os.path.join(ROOT, 'src', src)
    if not os.path.exists(p):
        continue
    body = open(p).read()
    open(os.path.join(ROOT, out), 'w').write(head(title, desc) + '\n' + body + '\n' + FOOT + scripts(js))
    print('built', out)
