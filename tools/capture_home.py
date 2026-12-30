"""Pictures and clips for the first part of Home, taken from the 3D watch on the running dev server.

  .venv/bin/python tools/capture_home.py [name ...]   -> public/home/*.webp and *.webm

Tiles have no background, so the page can put any colour behind them. Run several names at once in separate calls.
"""
import io
import math
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

from capture_sections import BASE, CHROME, OUT, POSE, SHOW, film, ready, smooth, ten_past_ten

# name: size, pose
TILES = {
    'dial': ((1300, 560), dict(dist=9, el=-58, oy=-.17, sweep=.2)),
    'calendar': ((960, 470), dict(dist=7.6, az=-16, el=-48, ty=-.2, oy=-.22, sweep=.12)),
    'movement': ((960, 470), dict(apart=1, strap=1, dist=14.5, az=-42, el=12, oy=-.1, tz=.3, sweep=.16)),
    'case': ((960, 470), dict(dist=17, az=-58, el=12, oy=-.16, tz=-.5, sweep=.2, env=.9)),
    'strap': ((960, 470), dict(dist=20, az=118, el=8, oy=-.14, tz=-2.9, ty=-.3, env=.95, key=.4)),
    'moon': ((640, 470), dict(dist=4.1, az=0, el=-14, ty=-.62, oy=-.2)),
    'rotor': ((640, 470), dict(dist=12.5, az=-205, el=16, strap=1, oy=-.2, wind=.3)),
}
WIDE, HALF, PAIR = (1280, 720), (1080, 810), (960, 680)
BACK = dict(strap=1, alone=1, az=-207, el=10, tz=-.3, sweep=.16)
OPEN = dict(wrap=0, slide=0, clasp=0, roll=90, az=62, dist=46, fov=20, tz=-1, env=.95, key=.2)
# name: size, room, pose, and the only parts shown
ROOM = {
    'leap': (HALF, 'blue', dict(dist=3.5, az=16, el=-18, tx=.84, ty=.02, tz=.3, sweep=.12)),
    'hours': (HALF, 'blue', dict(dist=3.5, az=-16, el=-18, tx=-.84, ty=.02, tz=.3, sweep=.12)),
    'case-bezel': (WIDE, 'light', dict(strap=1, dist=6.4, az=-24, el=22, tx=-1.1, ty=1.3, tz=.2, sweep=.35)),
    'case-side': (WIDE, 'light', dict(strap=1, dist=11, az=-78, el=10, tz=-.1, sweep=.2, env=.85)),
    'case-lug': (WIDE, 'light', dict(dist=7.4, az=-32, el=34, ty=2.3, tz=-.4, sweep=.25, env=.85)),
    'case-back': (WIDE, 'light', dict(strap=1, dist=11.5, az=-206, el=12, tz=-.4, sweep=.16)),
    'case-crown': (HALF, 'light', dict(strap=1, dist=6.2, az=58, el=12, tx=1.9, tz=-.1, sweep=.2)),
    'strap-open': (WIDE, 'light', OPEN),
    'strap-round': (WIDE, 'light', dict(wrap=1, slide=0, clasp=0, az=116, el=6, dist=27, tz=-3.2, ty=-.4, env=.95, key=.3)),
    'strap-closed': (WIDE, 'light', dict(az=146, el=6, dist=17, tz=-3.4, ty=-.6, env=.95, key=.3)),
    'strap-weave': (HALF, 'light', dict(dist=8, az=-40, el=48, ty=3.0, tz=-2.6, sweep=.3, env=.9)),
    'part-rotor': (WIDE, 'dark', dict(**BACK, dist=4.8, tx=-.62, ty=0), ['rotor']),
    'part-bridge': (WIDE, 'dark', dict(**BACK, dist=7.6), ['bridge']),
    'part-train': (WIDE, 'dark', dict(**BACK, dist=6.8), ['gear_']),
    'part-balance': (WIDE, 'dark', dict(**BACK, dist=3.7, ty=-.92), ['balance']),
    'gears': (PAIR, 'none', dict(strap=1, alone=1, az=0, el=0, dist=5.2, env=.95), ['gear_minute', 'gear_motion', 'gear_hour']),
    'front': (PAIR, 'none', dict(strap=1, alone=1, az=-26, el=14, dist=8.8, sweep=.16)),
    'plate': (HALF, 'dark', dict(strap=1, alone=1, layers=1, az=-212, el=14, dist=8.8, tx=.5, tz=-.3, sweep=.16)),
    'drawing': (HALF, 'blue', dict(dist=15.5, az=-34, el=14, drawn=1)),
}


def moon(k):
    return dict(dist=3.4, az=-10 + 14 * smooth(k), el=-20, ty=-.62, tz=.3, days=29.53 * (1 - k), sweep=.1)


def relief(k):
    s = .5 - .5 * math.cos(2 * math.pi * k)
    return dict(dist=6.2, az=-26 + 40 * s, el=-24, ty=.1, tz=.2, sweep=.05 + .4 * s, key=1.1, env=.5)


def edge(k):
    s = .5 - .5 * math.cos(2 * math.pi * k)
    return dict(strap=1, dist=8.6, az=-30 + 14 * s, el=20, ty=.7, tz=.1, sweep=.05 + .9 * s, env=.72, key=.9)


def swing(k):
    s = .5 - .5 * math.cos(2 * math.pi * k)
    return dict(**{**BACK, 'az': -212 + 16 * s}, dist=8.4, wind=2 * k)


def intro(k):
    return dict(dist=11, yaw=360 * k, sweep=.2)


CLIPS = {'moon': (moon, 'blue', 47), 'relief': (relief, 'blue', 55), 'intro': (intro, 'blue', 40), 'edge': (edge, 'light', 53), 'swing': (swing, 'black', 48)}


def run(p, names):
    b = p.chromium.launch(**CHROME)
    (OUT / 'home').mkdir(exist_ok=True)
    hands = ten_past_ten()
    for name in names:
        if name in CLIPS:
            pose, room, crf = CLIPS[name]
            page = ready(b, *((192, 108) if name == 'intro' else WIDE), 1, room)
            film(page, 'home', name, lambda k: {'turns': hands, **pose(k)}, 4 if name == 'intro' else 6, crf)
            page.close()
            continue
        (w, h), room, pose, *only = (TILES[name[5:]][0], 'none', TILES[name[5:]][1]) if name.startswith('tile-') else ROOM[name]
        page = ready(b, w, h, 1, room)
        if only:
            page.evaluate(SHOW, [only[0], 1.5])
        if pose.get('drawn'):
            page.evaluate(SHOW, [['watch'], 1.2])
        page.evaluate(POSE, {**BASE, 'turns': hands, **pose})
        page.wait_for_timeout(400)
        file = OUT / 'home' / f'{name}.webp'
        Image.open(io.BytesIO(page.screenshot(omit_background=True))).save(file, quality=80)
        print(name, file.stat().st_size // 1024, 'KB', flush=True)
        page.close()
    b.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        run(p, sys.argv[1:] or [*(f'tile-{t}' for t in TILES), *ROOM, *CLIPS])
