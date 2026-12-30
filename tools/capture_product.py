"""Product photographs of the 3D watch, taken in a studio of its own on the running dev server.

  .venv/bin/python tools/capture_product.py [name ...]   -> public/product/*.webp

Rooms: `pale` for close views, `navy` and `dark` for whole ones. Run several names at once in separate calls.
"""
import io
import sys

from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

from capture_sections import BASE, CHROME, OUT, POSE, SHOW, ready, ten_past_ten

CARD, TILE, SMALL, WIDE = (640, 736), (1200, 600), (800, 600), (1920, 1080)
BACK = dict(strap=1, alone=1, az=-207, el=16, sweep=.16)
# name: size, room, pose, and the only parts shown
SHOTS = {
    'case': (CARD, 'pale', dict(dist=13.5, az=-38, el=20, tz=-.3, sweep=.22, env=.85)),
    'bezel': (CARD, 'pale', dict(dist=6.6, az=-26, el=26, tx=-1, ty=1.3, tz=.2, sweep=.35, env=.85)),
    'dial': (CARD, 'pale', dict(dist=6.2, az=-20, el=-30, roll=10, ty=.1, sweep=.12)),
    'hands': (CARD, 'pale', dict(dist=3.4, az=24, el=-26, ty=.35, tz=.3, sweep=.12)),
    'movement': (CARD, 'pale', dict(dist=8.2, az=-204, el=22, roll=-12, tz=-.4, sweep=.16)),
    'rotor': (CARD, 'dark', dict(**BACK, dist=4.5, tx=-.95, ty=-.12), ['rotor']),
    'bridge': (CARD, 'dark', dict(**BACK, dist=8.4), ['bridge']),
    'balance': (CARD, 'dark', dict(**BACK, dist=3.3, tx=-.2, ty=-.92), ['balance']),
    'train': (CARD, 'dark', dict(**BACK, dist=7.4, tx=-.15), ['gear_']),
    'caseback': (CARD, 'pale', dict(dist=14, az=-212, el=14, tz=-.4, sweep=.16)),
    'strap': (CARD, 'pale', dict(dist=9, az=-38, el=46, ty=3.1, tz=-2.4, sweep=.3, env=.9)),
    'buckle': (CARD, 'pale', dict(az=152, el=8, dist=15, tz=-4.2, ty=-.4, env=.95, key=.3)),
    'tile-dial': (TILE, 'navy', dict(dist=5.4, az=-18, el=-34, roll=8, ty=.35, sweep=.12)),
    'tile-movement': (TILE, 'dark', dict(apart=1, strap=1, dist=16.5, az=-42, el=12, oy=-.06, tz=.3, sweep=.16)),
    'tile-rotor': (SMALL, 'dark', dict(dist=7.6, az=-206, el=20, roll=-10, tz=-.4, oy=-.1, wind=.3, sweep=.16)),
    'studio': (WIDE, 'mirror', dict(dist=19, az=-24, el=4, ox=.17, oy=.08, sweep=.2)),
}
ROOMS = {'pale': ('#eef1f5', '#b9c3d0'), 'navy': ('#1d4180', '#0a1428'), 'dark': ('#33363d', '#0d0e11'), 'mirror': ('#17191e', '#000000')}


def room(kind, w, h):
    """A backdrop lit from the upper left."""
    light, dark = ROOMS[kind]
    glow = Image.radial_gradient('L').resize((round(w * 2), round(h * 2)), Image.BICUBIC)
    x, y = round(w * .6), round(h * .7)
    return Image.composite(Image.new('RGB', (w, h), dark), Image.new('RGB', (w, h), light), glow.crop((x, y, x + w, y + h)))


def compose(picture, kind):
    w, h = picture.size
    sheet = room(kind, w, h).convert('RGBA')
    shape = picture.getchannel('A')
    if kind == 'mirror':
        # A polished floor: the picture again, upside down, soft and fading.
        foot = picture.getbbox()[3]
        below = Image.new('RGBA', (w, h))
        below.paste(picture.transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(w / 500)), (0, 2 * foot - h))
        fade = Image.new('L', (w, h))
        draw = ImageDraw.Draw(fade)
        for y in range(foot, h):
            draw.line((0, y, w, y), fill=round(70 * max(0, 1 - (y - foot) / (h * .22))))
        sheet = Image.composite(Image.alpha_composite(sheet, below), sheet, fade)
    else:
        cast = Image.new('L', (w, h))
        cast.paste(shape, (round(w * .035), round(h * .05)))
        cast = cast.filter(ImageFilter.GaussianBlur(w / 22)).point(lambda v: round(v * .42))
        sheet.paste((14, 20, 32, 255), (0, 0), cast)
    sheet.alpha_composite(picture)
    return sheet.convert('RGB')


def run(p, names):
    b = p.chromium.launch(**CHROME)
    (OUT / 'product').mkdir(exist_ok=True)
    pages, hands = {}, ten_past_ten()
    for name in names:
        size, kind, pose, *only = SHOTS[name]
        page = pages.get(size) or pages.setdefault(size, ready(b, *size, 2, 'none'))
        page.evaluate(SHOW, [only[0] if only else ['watch'], 1.5])
        page.evaluate(POSE, {**BASE, 'turns': hands, **pose})
        page.wait_for_timeout(400)
        shot = Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
        file = OUT / 'product' / f'{name}.webp'
        compose(shot, kind).resize(size, Image.LANCZOS).save(file, quality=80, method=6)
        print(name, file.stat().st_size // 1024, 'KB', flush=True)
    b.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        run(p, sys.argv[1:] or SHOTS)
