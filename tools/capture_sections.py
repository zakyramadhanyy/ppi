"""Pictures for the sections below the film, taken from the 3D watch on the running dev server.

  .venv/bin/python tools/capture_sections.py drawings  -> public/parts/*.webp, public/cards/*.webp
  .venv/bin/python tools/capture_sections.py clips [name]  -> public/stories/*.webm and *.webp

Clips need the small ffmpeg that comes with Playwright (npx playwright install ffmpeg).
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
BASE = dict(tx=0, ty=0, tz=0, az=0, el=0, ox=0, oy=0, fit=0, roll=0, yaw=0, tumble=0, pivot=0, lean=0, apart=0, behind=0, strap=0, drawn=0,
            wrap=1, layers=0, slide=1, clasp=1, turns=0, days=0, wind=0, cover=0, part=0, shadow=0, watch=1, fov=24, env=.75, key=.9, sweep=.1)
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


def calendar(k):
    return dict(turns=ten_past_ten(), dist=5.1, az=-11 + 16 * smooth(k), el=-14, ty=-.35, tz=.3, days=30 * (1 - smooth(k / .86)), sweep=.1 + .06 * k)


def layers(k):
    s = .5 - .5 * math.cos(2 * math.pi * k)
    return dict(apart=1, behind=1, strap=1, layers=.12 + .88 * smooth(s), az=-226 - 9 * s, el=11, dist=9.6 + 2.2 * s, ty=.1, tz=-4.2 - 2.9 * s, wind=2 * k, sweep=.16)


def closing(k):
    s = min(k / .42, (1 - k) / .42)
    return dict(wrap=smooth(s / .7), slide=smooth((s - .62) / .28), clasp=smooth((s - .88) / .12), az=112 + 14 * k, el=4, tz=-3.4, ty=-.4, dist=22, env=.95, key=.3)


CLIPS = {'calendar': (calendar, 8), 'layers': (layers, 4), 'strap': (closing, 3.4)}


# Both sheets hide `main` by opacity: without its height the page believes the film is over, and rests the watch.
def ready(b, w, h, scale, at):
    page = b.new_page(viewport=dict(width=w, height=h), device_scale_factor=scale)
    page.goto('http://127.0.0.1:4321/?inspect')
    page.wait_for_function('document.documentElement.dataset.ready', timeout=40000)
    page.wait_for_timeout(1500)
    page.evaluate('at => { const s = __showcase; s.tl.time = () => s.tl; s.scroll.tick = () => {}; s.scroll.value = at / 39 }', at)
    return page


def square(picture, size, room=.9):
    """The drawing alone, centred, as large as fits."""
    picture = picture.crop(picture.getbbox())
    k = size * room / max(picture.size)
    picture = picture.resize((round(picture.width * k), round(picture.height * k)), Image.LANCZOS)
    sheet = Image.new('RGBA', (size, size))
    sheet.paste(picture, ((size - picture.width) // 2, (size - picture.height) // 2))
    return sheet


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    if sys.argv[1] == 'drawings':
        page = ready(b, 900, 900, 2, 3.4)
        page.add_style_tag(content='html,body{background:none!important}body>*:not(canvas,main){display:none!important}main{opacity:0!important}')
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
    else:
        (OUT / 'stories').mkdir(exist_ok=True)
        wanted = sys.argv[2:] or CLIPS
        for name, (pose, at) in ((n, CLIPS[n]) for n in wanted):
            page = ready(b, 1280, 720, 1, at)
            page.add_style_tag(content='body>:not(canvas,.ground,main){display:none!important}main{opacity:0!important}')
            file = OUT / 'stories' / f'{name}.webm'
            seconds, rate = 6, 25
            cmd = [str(FFMPEG[-1]), '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(rate), '-i', 'pipe:0',
                   '-c:v', 'libvpx-vp9', '-crf', '40', '-b:v', '0', '-deadline', 'good', '-cpu-used', '3', '-row-mt', '1', '-g', '150', '-pix_fmt', 'yuv420p', '-an', str(file)]
            with subprocess.Popen(cmd, stdin=subprocess.PIPE) as video:
                for i in range(seconds * rate):
                    page.evaluate(POSE, {**BASE, **pose(i / (seconds * rate))})
                    shot = page.screenshot(type='jpeg', quality=95)
                    if i == 0:
                        page.wait_for_timeout(300)
                        shot = page.screenshot(type='jpeg', quality=95)
                    if i == seconds * rate // 2:
                        Image.open(io.BytesIO(shot)).save(OUT / 'stories' / f'{name}.webp', quality=80)
                    video.stdin.write(shot)
                video.stdin.close()
            print(name, file.stat().st_size // 1024, 'KB', flush=True)
    b.close()
