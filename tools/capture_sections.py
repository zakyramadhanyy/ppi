"""Pictures for the sections below the film, taken from the 3D watch on the running dev server.

  .venv/bin/python tools/capture_sections.py  -> public/parts/*.webp, public/cards/*.webp

`film` records the clips of capture_home.py. Clips need the small ffmpeg that comes with Playwright (npx playwright install ffmpeg).
"""
import io
import math
import subprocess
import sys
from datetime import datetime
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / 'public'
FFMPEG = sorted(Path.home().glob('Library/Caches/ms-playwright/ffmpeg-*/ffmpeg-mac*'))
BASE = dict(tx=0, ty=0, tz=0, az=0, el=0, ox=0, oy=0, low=0, fit=0, roll=0, yaw=0, tumble=0, pivot=0, lean=0, apart=0, behind=0, strap=0, drawn=0,
            wrap=1, layers=0, alone=0, slide=1, clasp=1, turns=0, days=0, wind=0, cover=0, part=0, shadow=0, watch=1, fov=24, env=.75, key=.9, sweep=.1)
FRONT, BACK = dict(az=-34, el=18, dist=14), dict(az=-214, el=18, dist=11)
# Nodes shown in each picture; `gear_` stands for every wheel. The crystal has no edges to draw.
PARTS = {
    'bezel': (['bezel'], FRONT), 'hands': (['hand_hour', 'hand_minute'], FRONT), 'dial': (['dial', 'indices'], FRONT),
    'movement': (['movement'], BACK), 'case': (['case', 'crown'], FRONT), 'caseback': (['caseback'], BACK), 'rotor': (['rotor'], BACK),
    'bridge': (['bridge'], BACK), 'balance': (['balance'], BACK), 'train': (['gear_'], BACK),
    'strap': (['strap_top', 'strap_bottom'], dict(az=-52, el=16, dist=30, tz=-3)), 'buckle': (['buckle', 'buckle_bar'], dict(az=150, el=14, dist=22, tz=-4)),
}
CARDS = {
    'dial': (['dial', 'indices', 'hand_hour', 'hand_minute'], FRONT), 'case': (['case', 'crown', 'bezel'], dict(az=-40, el=16, dist=16)),
    'movement': (['movement'], BACK), 'strap': (['strap_top', 'strap_bottom', 'buckle', 'buckle_bar'], dict(az=-52, el=16, dist=30, tz=-3)),
}
SHOW = '''([names, line]) => {
  const { stage } = __showcase;
  stage.watch.root.traverse(o => {
    const chain = []; for (let p = o; p; p = p.parent) chain.push(p.name);
    const has = n => n === "gear_" ? chain.some(c => c.startsWith("gear_")) : chain.includes(n);
    if (o.isMesh) o.layers.set(names.some(has) ? 0 : 7);
  });
  const m = stage.watch.lineMaterial; m.color.set("#ffffff"); m.opacity = 0.9; m.linewidth = line;
}'''
POSE = 'p => { Object.assign(__showcase.rig, p); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))) }'


def smooth(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def ten_past_ten():
    """Hours to turn the hands back, so they leave the calendar free."""
    now = datetime.now()
    return now.hour + now.minute / 60 + now.second / 3600 - 10 - 1 / 6


# Both sheets hide `main` by opacity: without its height the page believes the film is over, and rests the watch.
ROOMS = {
    'none': 'html,body,.ground{background:none!important}.ground{display:none!important}',
    'blue': '.ground{background:radial-gradient(55% 75% at 50% 42%,rgb(110 160 230/.42),transparent),linear-gradient(160deg,#20457f,#0a1730)!important}.ground i{display:none!important}',
    'light': '.ground{background:linear-gradient(115deg,#fff 8%,#f1f2f4 52%,#dfe1e6 92%)!important}.ground i{display:none!important}',
    'dark': '.ground{background:radial-gradient(60% 80% at 50% 45%,#2a2c31,#0c0c0e)!important}.ground i{display:none!important}',
    'black': '.ground{background:#000!important}.ground i{display:none!important}',
}


def ready(b, w, h, scale=1, room='blue', at=22):
    page = b.new_page(viewport=dict(width=w, height=h), device_scale_factor=scale)
    page.goto('http://127.0.0.1:4321/?inspect')
    page.wait_for_function('document.documentElement.dataset.ready', timeout=40000)
    page.wait_for_timeout(1500)
    page.evaluate('at => { const s = __showcase; s.tl.time = () => s.tl; s.scroll.tick = () => {}; s.scroll.value = at / 46 }', at)
    page.add_style_tag(content='body>:not(canvas,.ground,main){display:none!important}main{opacity:0!important}' + ROOMS[room])
    return page


def square(picture, size, room=.9):
    """The drawing alone, centred, as large as fits."""
    picture = picture.crop(picture.getbbox())
    k = size * room / max(picture.size)
    picture = picture.resize((round(picture.width * k), round(picture.height * k)), Image.LANCZOS)
    sheet = Image.new('RGBA', (size, size))
    sheet.paste(picture, ((size - picture.width) // 2, (size - picture.height) // 2))
    return sheet


def film(page, folder, name, pose, seconds=6, crf=40, rate=25):
    """A clip and the still picture from its middle."""
    file = OUT / folder / f'{name}.webm'
    cmd = [str(FFMPEG[-1]), '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(rate), '-i', 'pipe:0',
           '-c:v', 'libvpx-vp9', '-crf', str(crf), '-b:v', '0', '-deadline', 'good', '-cpu-used', '3', '-row-mt', '1', '-g', '150', '-pix_fmt', 'yuv420p', '-an', str(file)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as video:
        for i in range(seconds * rate):
            page.evaluate(POSE, {**BASE, **pose(i / (seconds * rate))})
            shot = page.screenshot(type='jpeg', quality=95)
            if i == 0:
                page.wait_for_timeout(300)
                shot = page.screenshot(type='jpeg', quality=95)
            if i == seconds * rate // 2:
                Image.open(io.BytesIO(shot)).save(OUT / folder / f'{name}.webp', quality=80)
            video.stdin.write(shot)
        video.stdin.close()
    print(name, file.stat().st_size // 1024, 'KB', flush=True)

CHROME = dict(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])


def drawings(p):
    b = p.chromium.launch(**CHROME)
    page = ready(b, 900, 900, 2, 'none')
    for folder, jobs, size in (('parts', PARTS, 360), ('cards', CARDS, 560)):
        (OUT / folder).mkdir(exist_ok=True)
        for name, (nodes, pose) in jobs.items():
            page.evaluate(SHOW, [nodes, 1.5 if folder == 'cards' else 2])
            for kind in ('line', 'metal') if folder == 'cards' else ('line',):
                page.evaluate(POSE, {**BASE, **pose, 'drawn': int(kind == 'line')})
                page.wait_for_timeout(120)
                shot = Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
                file = OUT / folder / (f'{name}.webp' if folder == 'parts' else f'{name}-{kind}.webp')
                square(shot, size).save(file, quality=70)
                print(file.relative_to(OUT), file.stat().st_size // 1024, 'KB')
    b.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        drawings(p)
