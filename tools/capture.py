"""Render the still pictures of the site from the running dev server (npm run dev).

  .venv/bin/python tools/capture.py  -> public/stills/*.webp
"""
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / 'public'
BASE = dict(tx=0, ty=0, tz=0, az=0, el=0, ox=0, oy=0, low=0, fit=0, yaw=0, tumble=0, pivot=0, lean=0, apart=0, behind=0, strap=0, drawn=0, wrap=1, layers=0, alone=0, slide=1, clasp=1, roll=0,
            turns=0, days=0, cover=0, part=0, shadow=0, watch=1, fov=24, env=.7, key=.8, sweep=.1)
STILLS = {
    'opening': dict(dist=17), 'dial': dict(dist=6.6, az=14, el=-24), 'case': dict(dist=17, az=-64, el=5, tz=-2.4),
    'movement': dict(dist=16.5, az=-38, el=11.4, strap=1, apart=1), 'wrist': dict(dist=17, az=196, el=3, tz=-3, ty=-.5),
    'closing': dict(dist=17, az=-32, el=8, tz=-1.5),
}
kind, jobs, size, scale = 'stills', STILLS, (1440, 810), 1
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    h = b.new_page(viewport=dict(width=size[0], height=size[1]), device_scale_factor=scale)
    h.goto('http://127.0.0.1:4321/')
    h.wait_for_function('document.documentElement.dataset.ready', timeout=30000)
    h.wait_for_timeout(1800)
    h.add_style_tag(content='body>:not(canvas,.ground,main){display:none!important}main{opacity:0!important}'
                            'body::after{content:"";display:block;height:4000vh}.ground{background:radial-gradient(55% 75% at 50% 42%,rgb(110 160 230/.42),transparent),linear-gradient(160deg,#20457f,#0a1730)!important}.ground i{display:none!important}')
    # The blue room, whole screen, past the first screen where the watch sways.
    h.evaluate('() => { const s = __showcase; s.tl.time = () => s.tl; s.scroll.tick = () => {}; s.scroll.value = 22 / 46 }')
    (ROOT / kind).mkdir(exist_ok=True)
    for name, pose in jobs.items():
        h.evaluate('p => Object.assign(__showcase.rig, p)', {**BASE, **pose})
        h.wait_for_timeout(250)
        Image.open(io.BytesIO(h.screenshot())).convert('RGB').save(ROOT / kind / f'{name}.webp', quality=84)
        print(name, (ROOT / kind / f'{name}.webp').stat().st_size // 1024, 'KB')
    b.close()
