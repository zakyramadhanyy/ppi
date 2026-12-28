"""Still pictures without a background, so the page can put any colour behind them (dev server on 4321).

  .venv/bin/python tools/capture_clear.py   -> public/stills/*.webp

The poses come from capture.py, so the watch stands exactly as before.
"""
import ast
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'public' / 'stills'
wanted = [n for n in ast.parse((HERE / 'capture.py').read_text()).body if isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') in ('BASE', 'STILLS')]
poses: dict = {}
exec(compile(ast.Module(wanted, []), 'capture.py', 'exec'), poses)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    h = b.new_page(viewport=dict(width=1440, height=810))
    h.goto('http://127.0.0.1:4321/')
    h.wait_for_function('document.documentElement.dataset.ready', timeout=30000)
    h.wait_for_timeout(1800)
    h.add_style_tag(content='html,body{background:none!important}body>*:not(canvas,main){display:none!important}main{opacity:0!important}body::after{content:"";display:block;height:4000vh}')
    # The blue room, whole screen, past the first screen where the watch sways.
    h.evaluate('() => { const s = __showcase; s.tl.time = () => s.tl; s.scroll.tick = () => {}; s.scroll.value = 3.4 / 39 }')
    for name, pose in poses['STILLS'].items():
        h.evaluate('p => Object.assign(__showcase.rig, p)', {**poses['BASE'], **pose})
        h.wait_for_timeout(250)
        Image.open(io.BytesIO(h.screenshot(omit_background=True))).save(OUT / f'{name}.webp', quality=84)
        print(name, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')
    b.close()
