"""Calendar of the dial: small hands with their own axis, a turning moon disc under a cut-out, clean print below.

Every shape and position is read from the front photo. Only one moon is visible there and the opposite
side of the disc shows stars, so the disc carries one moon and turns once per lunation.
"""
import cv2
import numpy as np
from scipy import ndimage
from scipy.interpolate import splev, splprep
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import Delaunay
from shapely.geometry import Point, Polygon
from shapely import contains_xy

UNIT = 45 / 436 / 10            # builder unit -> cm
SCALE = 290.2                   # texture pixels per cm, on a 864 x 858 picture
HUB = 8.7                       # builder units
HUB_FIT = {(-72, 1): 1.19, (73, 1): 1.19, (.5, -69.5): .93}     # hub size in the photo / hub size in the source model
# hand: (axis, tip) in builder units, as they stand in the photo
HANDS = {
    'hand_day': ((-72, 1), (-98, 23)), 'hand_24h': ((-72, 1), (-63, -19)),
    'hand_month': ((73, 1), (101, 20)), 'hand_leap': ((73, 1), (65, -20)),
    'hand_date': ((.5, -69.5), (-23, -112)),
}
TAIL = (6.5, -58)               # counterweight of the date hand
MOON_DISC = 'moon_disc'
PARTS = (*HANDS, MOON_DISC)
FACE, FLOOR, SHADE = .355, .3435, .347      # heights in cm: print, moon disc (clear of the bars at .341), soft shadow on it


def cm(p):
    return np.array([p[0], p[1] - 2]) * UNIT


def pixel(p):
    return np.array([432 + cm(p)[0] * SCALE, 429 - cm(p)[1] * SCALE])


def to_cm(q):
    q = np.asarray(q, float)
    return np.c_[(q[:, 0] - 432) / SCALE, (429 - q[:, 1]) / SCALE]


AXIS = pixel(HANDS['hand_date'][0])
APERTURE = (AXIS[0] - .5, AXIS[1] + 1.8, 123.)
DISC = 128.
# Edge of the fixed cover, traced on the photo from the left horn round to the right one
TRACE = np.array([(440, 240), (440, 285), (405, 340), (370, 400), (340, 470), (318, 545), (308, 620), (306, 690), (315, 760), (332, 820),
                  (360, 880), (400, 935), (445, 975), (500, 998), (560, 1008), (640, 1012), (700, 1006), (760, 994), (825, 988), (890, 992),
                  (960, 1003), (1050, 1010), (1110, 1003), (1170, 980), (1225, 945), (1272, 895), (1305, 835), (1326, 770), (1335, 700),
                  (1337, 620), (1328, 545), (1310, 470), (1283, 400), (1245, 330), (1205, 270), (1205, 225)], float)
MOON = (np.array([388., 927.]), 288.)       # centre and radius in the same tracing
STARS = [(212, 640, 25), (1420, 640, 33), (1503, 752, 25), (1412, 860, 41), (1356, 922, 28), (1422, 1040, 41), (1349, 1076, 28),
         (1100, 1193, 41), (1232, 1207, 33), (1025, 1220, 31), (923, 1244, 33), (795, 1178, 40), (839, 1100, 32), (909, 1330, 36),
         (1322, 1287, 35), (1092, 1453, 34), (902, 1470, 28), (819, 1507, 35), (677, 1398, 35), (430, 1272, 35), (330, 1268, 28),
         (457, 1346, 27), (1026, 1046, 29), (712, 1152, 24), (655, 1245, 27)]


def traced(p):
    """Tracing coordinates -> texture pixels."""
    return (np.asarray(p, float) / 3 + [590, 1010]) / 2


def cover():
    curve, _ = splprep(traced(TRACE).T, s=6, k=3)
    edge = np.c_[splev(np.linspace(0, 1, 110), curve)]
    if edge.shape[0] == 2:
        edge = edge.T
    top = AXIS + [0, -160]
    return Polygon([*edge, [edge[-1][0], top[1]], [edge[0][0], top[1]]]).buffer(0)


def opening():
    x, y, r = APERTURE
    hole = Point(x, y).buffer(r, 48).difference(cover())
    # Round the horns, as in the photo
    return max(getattr(hole.buffer(-3.2, 12).buffer(3.2, 12), 'geoms', [hole.buffer(-3.2, 12).buffer(3.2, 12)]), key=lambda g: g.area)


# ---- print -----------------------------------------------------------------------------------

def capsule(shape, a, b, r):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]]
    a, d = np.asarray(a), np.asarray(b) - a
    t = np.clip(((xx - a[0]) * d[0] + (yy - a[1]) * d[1]) / (d @ d), 0, 1)
    return np.hypot(xx - a[0] - t * d[0], yy - a[1] - t * d[1]) < r


def draw(shape, lines=(), dots=(), width=3.7, stars=(), soft=.5):
    k = 8
    ink = np.zeros((shape[0] * k, shape[1] * k), np.uint8)
    at = lambda q: np.round((np.asarray(q, float) + .5) * k).astype(np.int32)
    for line in lines:
        cv2.polylines(ink, [at(line)], False, 255, int(width * k))
    for x, y, r in dots:
        cv2.circle(ink, tuple(int(v) for v in at((x, y))), int(r * k), 255, -1)
    for x, y, r, turn in stars:
        a = turn + np.arange(10) * np.pi / 5
        q = np.where(np.arange(10) % 2, r * .43, r)
        cv2.fillPoly(ink, [at(np.c_[x + q * np.sin(a), y - q * np.cos(a)])], 255)
    return cv2.GaussianBlur(cv2.resize(ink, shape[1::-1], interpolation=cv2.INTER_AREA), (0, 0), soft).astype(np.float32) / 255


def around(im, centre, reach, damaged, ink):
    """Tone of the print at every pixel, taken from sound pixels at the same distance from the axis."""
    n, rows = 1440, reach * 2
    a, r = np.meshgrid(np.arange(n) * 2 * np.pi / n, np.arange(rows) / 2)
    mx, my = (centre[0] + r * np.cos(a)).astype(np.float32), (centre[1] + r * np.sin(a)).astype(np.float32)
    polar = cv2.remap(im, mx, my, cv2.INTER_LINEAR)
    good = 1 - cv2.remap((damaged | ink).astype(np.float32), mx, my, cv2.INTER_LINEAR)
    good = np.where(good > .95, 1., 0.)
    field, have = np.zeros_like(polar), np.zeros(good.shape)
    for s in (24, 60, 150, 400):
        w = ndimage.gaussian_filter1d(good, s, axis=1, mode='wrap')
        v = ndimage.gaussian_filter1d(polar * good[..., None], s, axis=1, mode='wrap') / np.maximum(w, 1e-6)[..., None]
        k = np.clip(w / .3, 0, 1) * (1 - have)
        field += v * k[..., None]
        have += k
    field /= np.maximum(have, 1e-6)[..., None]
    first = np.argmax(have.mean(1) > .9)                 # nothing sound under the hub: go on with the nearest rows
    field[:first] = field[first:first + 10].mean(0)
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    pa = (np.arctan2(yy - centre[1], xx - centre[0]) % (2 * np.pi)) * n / (2 * np.pi)
    pr = np.clip(np.hypot(xx - centre[0], yy - centre[1]) * 2, 0, rows - 1)
    return cv2.remap(np.concatenate([field, field[:, :1]], 1).astype(np.float32), pa.astype(np.float32), pr.astype(np.float32), cv2.INTER_LINEAR)


def repair(im):
    """Take the old hands, their hubs and their smudges out of the print, then redraw what they covered."""
    out = im.astype(np.float32)
    shape = im.shape
    ink = cv2.dilate((im.min(2) > 88).astype(np.uint8), np.ones((5, 5))).astype(bool)
    grain = np.random.default_rng(5).normal(0, 2.2, shape[:2])[..., None]
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]]
    damaged = {}
    for hand, (axis, tip) in HANDS.items():
        a, b = pixel(axis), pixel(tip)
        reach = 5 if hand != 'hand_date' else 2
        b = b + (b - a) / np.linalg.norm(b - a) * reach
        damaged[axis] = damaged.get(axis, np.hypot(xx - a[0], yy - a[1]) < 31.5) | capsule(shape, a, b, 12.5 if hand != 'hand_date' else 15)
    old = im.astype(np.float32)
    for axis, zone in damaged.items():
        c = pixel(axis)
        if axis[1] < 0:
            continue
        tone = around(old, c, 128, zone, ink)
        if axis[0] > 0:                                  # the four fields of the leap years end at the hub
            for flat, along, upright in ((xx - c[0], yy - c[1], True), (yy - c[1], xx - c[0], False)):
                strip = (np.abs(flat) < 8) & (np.abs(along) < 36)
                far = np.where(along > 0, 42, -42)
                px, py = (xx, c[1] + far) if upright else (c[0] + far, yy)
                spoke = cv2.remap(old, px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR)
                tone = np.where(strip[..., None], spoke, tone)
        soft = cv2.GaussianBlur(zone.astype(np.float32), (0, 0), 1)[..., None]
        out = out * (1 - soft) + (tone + grain) * soft

    # Date ring, below the moon
    c, zone = AXIS, damaged[HANDS['hand_date'][0]]
    r = np.hypot(xx - APERTURE[0], yy - APERTURE[1])
    ring = zone & (r > APERTURE[2] - 6)
    beyond = np.hypot(xx - c[0], yy - c[1]) > 162
    tone = around(old, c, 175, zone | beyond, ink)
    soft = cv2.GaussianBlur(ring.astype(np.float32), (0, 0), 1)[..., None]
    out = out * (1 - soft) + (tone + grain) * soft

    # Fixed cover: flat lacquer, with the stars that were sound in the photo
    lid = cover().intersection(Point(*APERTURE[:2]).buffer(APERTURE[2] - 3))
    inside = contains_xy(lid.buffer(-5), xx, yy)
    smudge = capsule(shape, AXIS, pixel(TAIL) + [2, -6], 14) | (np.hypot(xx - c[0], yy - c[1]) < 38) | capsule(shape, (398, 607), (455, 607), 9)
    stars = ink & inside & ~smudge
    sound = (inside & ~ink & ~smudge).astype(np.float32)
    w = cv2.GaussianBlur(sound, (0, 0), 22)[..., None] + 1e-4
    field = (cv2.GaussianBlur(old * sound[..., None], (0, 0), 22) + 1e-4 * old[sound > 0].mean(0)) / w
    fresh = field + grain * .6
    keep = cv2.GaussianBlur(stars.astype(np.float32), (0, 0), .8)[..., None]
    fresh = fresh * (1 - keep) + old * keep
    x, y = traced((668, 942))
    s = draw(shape, stars=[(x, y, 7.4, .1)], soft=.4)[..., None]
    fresh = fresh * (1 - s) + np.array([250, 251, 253]) * s
    whole = contains_xy(opening().buffer(9).union(lid.buffer(-5)), xx, yy) & (r < APERTURE[2] - 2)
    side = cv2.GaussianBlur(whole.astype(np.float32), (0, 0), 1)[..., None]
    out = out * (1 - side) + fresh * side

    # Letters and figures the hands had covered
    a18 = 18 * 2 * np.pi / 31
    lines = ([(158.4, 373.8), (128, 357.8), (146.9, 385.6)], [(146.6, 367.6), (139.6, 374.6)],                          # A of SAT
             [(237.4, 489.4), (218.2, 489.4), (231.6, 470), (232.4, 496.2)],                                            # 4 of 24
             [(683.8, 386.4), (684, 406)], [(738.8, 357.6), (717.3, 381.6)],                                            # 1, M of MAR
             [(718.8, 388.2), (753, 379.4), (727.7, 403.8)], [(730.5, 385.4), (735.8, 396)],                            # A of MAR
             [(612, 454.6), (619, 454.6), (623.2, 456.4), (624.6, 460), (624, 464.6), (620.4, 467.8), (614.5, 467.8)],
             [(620.4, 467.8), (624.8, 470.6), (626.2, 475), (625.3, 479.6), (621.4, 482.4), (612, 482.4)])              # 3
    letters = draw(shape, lines, [(c[0] + 144.8 * np.sin(a18), c[1] - 144.8 * np.cos(a18), 4.2)])
    where = np.zeros(shape[:2], bool)
    for z in damaged.values():
        where |= z
    where = cv2.GaussianBlur(cv2.dilate(where.astype(np.uint8), np.ones((3, 3))).astype(np.float32), (0, 0), .7)
    k = (letters * where)[..., None]
    dark = cv2.GaussianBlur(letters * where, (0, 0), 2.2)[..., None] * .35       # the print has a dark halo in the photo
    out = out * (1 - dark) + np.array([14, 32, 66]) * dark
    out = out * (1 - k) + np.array([250, 251, 253]) * k
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def sky(im, size=512):
    """Picture of the moon disc, with the moon where the photo shows it. Its covered part is filled from the sound side."""
    k = size / 2 / DISC
    here = lambda p: (np.asarray(p) - AXIS) * k + size / 2
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    out = np.empty((size, size, 3), np.float32)
    out[:] = (25, 49, 84)
    out += np.random.default_rng(2).normal(0, 1.5, (size, size))[..., None]
    m, mr = here(traced(MOON[0])), MOON[1] / 6 * k
    sound = [(*here(traced((x, y))), r / 6 * k, (i * .37) % .6 - .3) for i, (x, y, r) in enumerate(STARS)]
    lid = cover().buffer(-2)
    filled = list(sound)
    for x, y, r, a in sound:                              # the covered half repeats the visible one
        q = size - np.array([x, y])
        px = (q - size / 2) / k + AXIS
        if contains_xy(lid, *px) and all(np.hypot(*(q - s[:2])) > r + s[2] + 6 for s in filled):
            filled.append((*q, r, a))
    filled = [s for s in filled if np.hypot(s[0] - m[0], s[1] - m[1]) > mr + s[2]]
    s = draw((size, size), stars=filled, soft=.7)[..., None]
    out = out * (1 - s) + np.array([176, 188, 214]) * s

    pick = lambda x, y, source=im: cv2.remap(source, ((x - size / 2) / k + AXIS[0]).astype(np.float32), ((y - size / 2) / k + AXIS[1]).astype(np.float32), cv2.INTER_CUBIC).astype(np.float32)
    hand = capsule(im.shape, pixel(HANDS['hand_date'][0]), pixel(HANDS['hand_date'][1]), 17)
    bad = contains_xy(cover().buffer(5), *np.meshgrid(np.arange(im.shape[1]), np.arange(im.shape[0]))) | hand
    lost = pick(xx, yy, bad.astype(np.float32))
    lost = cv2.GaussianBlur(cv2.dilate(lost, np.ones((5, 5))), (0, 0), 3)[..., None]
    moon, other = pick(xx, yy), pick(2 * m[0] - xx, 2 * m[1] - yy)
    # Even out the falling light, so the turned half meets the photo without a step
    disc = np.hypot(xx - m[0], yy - m[1])
    ok = ((lost[..., 0] < .02) & (disc < mr - 6)).astype(np.float32)
    level = lambda p, w: cv2.GaussianBlur(p * w[..., None], (0, 0), 22) / np.maximum(cv2.GaussianBlur(w, (0, 0), 22), 1e-4)[..., None]
    mean = moon[ok > 0].mean(0)
    ok2 = cv2.remap(ok, (2 * m[0] - xx).astype(np.float32), (2 * m[1] - yy).astype(np.float32), cv2.INTER_LINEAR)
    moon = mean + (moon - level(moon, ok)) + (level(moon, ok) - mean) * .55
    # Fine detail comes from the turned photo; the large dark plains are placed anew, or the copy would show
    seas = sum(d * np.exp(-(((xx - m[0]) / mr - a) ** 2 + ((yy - m[1]) / mr - b) ** 2) / w ** 2)
               for a, b, w, d in ((.12, -.55, .24, 34), (.42, -.28, .2, 30), (.6, .06, .15, 24), (.3, -.02, .12, 14)))
    other = mean + 7 + (other - level(other, ok2)) - seas[..., None]
    none = (np.minimum(lost[..., 0], cv2.dilate(1 - ok2, np.ones((3, 3)))) > .3) & (disc < mr - 5)
    face = np.clip(moon * (1 - lost) + other * lost, 0, 255).astype(np.uint8)
    face = cv2.inpaint(face, none.astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA).astype(np.float32)
    face += (none * cv2.GaussianBlur(np.random.default_rng(8).normal(0, 22, none.shape), (0, 0), 1.3))[..., None]
    limb = np.sqrt(np.clip(1 - (disc / mr) ** 2, 0, 1))[..., None]
    face *= .74 + .3 * limb
    edge = np.clip(mr - disc + .5, 0, 1)[..., None]
    out = out * (1 - np.exp(-np.clip(disc - mr, 0, None) / 4)[..., None] * .45)
    out = out * (1 - edge) + face * edge
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


# ---- geometry --------------------------------------------------------------------------------

def turn(part, centre, angle):
    """Move the axis to the origin and turn anticlockwise, so that every hand starts at twelve."""
    c, s = np.cos(angle), np.sin(angle)
    m = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return ((part[0] - [*cm(centre), 0]) @ m.T, part[1] @ m.T) + tuple(part[2:])


def bearing(axis, tip):
    """Clockwise angle from twelve."""
    return np.arctan2(tip[0] - axis[0], tip[1] - axis[1])


def hands(part, subset):
    """Sort the small hands: [(group, part)]. Hubs stay with the dial."""
    v, f = part[0], part[4]
    _, same = np.unique(np.round(v, 5), axis=0, return_inverse=True)
    same = same.reshape(-1)
    g = same[f]
    n = same.max() + 1
    _, label = connected_components(coo_matrix((np.ones(len(g) * 2), (g[:, [0, 1]].ravel(), g[:, [1, 2]].ravel())), (n, n)), directed=False)
    kind = label[g[:, 0]]
    out, axes = [], sorted({a for a, _ in HANDS.values()})
    for k in np.unique(kind):
        rows = kind == k
        p = v[np.unique(f[rows])][:, :2]
        axis = min(axes, key=lambda a: np.hypot(*(p.mean(0) - cm(a))))
        far = p[np.argmax(np.hypot(*(p - cm(axis)).T))] - cm(axis)
        if np.hypot(*far) < HUB * UNIT:
            hub = subset(part, rows)
            grow = (hub[0] - [*cm(axis), 0]) * [HUB_FIT[axis], HUB_FIT[axis], 1] + [*cm(axis), 0]
            centre = pixel(axis) / [864, 858]            # stay clear of the dark rim in the photo
            out.append(('dial', (grow, hub[1], centre + (hub[2] - centre) * .86, *hub[3:])))
            continue
        name = min((h for h, (a, _) in HANDS.items() if a == axis),
                   key=lambda h: 0 if h == 'hand_date' else abs((np.arctan2(*far) - bearing(*HANDS[h]) + np.pi) % (2 * np.pi) - np.pi))
        rod = subset(part, rows)
        clean = np.tile(pixel((HANDS['hand_month'][0][0] + 6, 1)) / [864, 858], (len(rod[2]), 1))     # plain white: the photo has shadows here
        out.append((name, turn((rod[0], rod[1], clean, *rod[3:]), axis, bearing(*HANDS[name]))))
    return out


def fill(shape, extra=()):
    """Triangles of a polygon with holes."""
    rings = [np.array(r.coords)[:-1] for r in (shape.exterior, *shape.interiors)]
    p = np.vstack([*rings, *extra]) if len(extra) else np.vstack(rings)
    p = np.unique(np.round(p, 4), axis=0)
    t = Delaunay(p).simplices
    mid = p[t].mean(1)
    return p, t[contains_xy(shape.buffer(1e-3), mid[:, 0], mid[:, 1])]


def upwards(p, t):
    q = to_cm(p)[t]
    area = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    return np.where((area < 0)[:, None], t[:, ::-1], t)


def plate(p, t, z, colour=None):
    n = np.tile([0., 0., 1.], (len(p), 1))
    return np.c_[to_cm(p), np.full(len(p), z)], n, np.c_[(p[:, 0] ) / 864, p[:, 1] / 858], np.ones((len(p), 3)) if colour is None else colour, upwards(p, t)


def dense(ring, step=1.5):
    ring = np.asarray(ring.coords)
    out = [a + (b - a) * np.arange(n)[:, None] / n for a, b in zip(ring, ring[1:]) for n in [max(1, int(np.hypot(*(b - a)) / step))]]
    return np.vstack(out)


def date_face():
    """The printed face with a real opening, and the wall of that opening."""
    axis = HANDS['hand_date'][0]
    hole = opening().simplify(.06)
    rim = Point(*AXIS).buffer((55 - .5) * UNIT * SCALE, 32)
    ring = np.array(hole.exterior.coords)[:-1]
    if hole.exterior.is_ccw:
        ring = ring[::-1]
    d = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    inward = np.c_[-d[:, 1], d[:, 0]]
    if not contains_xy(hole, *(ring[0] + inward[0])):
        inward = -inward
    q, n = to_cm(ring), len(ring)
    out = ring - inward * 3                              # colour of the wall: the lacquer just beside it
    v = np.vstack([np.c_[q, np.full(n, FACE)], np.c_[q, np.full(n, FLOOR)]])
    nor = np.tile(np.c_[inward[:, 0], -inward[:, 1], np.zeros(n)], (2, 1))
    i, j = np.arange(n), (np.arange(n) + 1) % n
    f = np.vstack([np.c_[i, j, j + n], np.c_[i, j + n, i + n]])
    flat = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f = np.where(((flat * nor[f].mean(1)).sum(1) < 0)[:, None], f[:, ::-1], f)
    wall = (v, nor, np.tile(np.c_[out[:, 0] / 864, out[:, 1] / 858], (2, 1)), np.full((2 * n, 3), .55), f)
    return [plate(*fill(rim.difference(hole)), FACE), wall]


def shade():
    """Soft shadow the cover throws on the disc: vertex alpha only, so it needs no picture."""
    hole = opening()
    rings = [dense(hole.exterior.simplify(.1), 7)]
    for d in (2.5, 7, 15, 28):
        q = hole.buffer(-d)
        rings += [dense(g.exterior.simplify(.1), 9) for g in getattr(q, 'geoms', [q]) if not g.is_empty]
    p, t = fill(hole, rings)
    lid = cover()
    a = np.empty(len(p))
    for i, (x, y) in enumerate(p):
        q = Point(x, y)
        a[i] = .62 * np.exp(-q.distance(lid) / 9) + .4 * np.exp(-hole.exterior.distance(q) / 3.5)
    colour = np.c_[np.ones((len(p), 3)), np.clip(a, 0, .85)]
    return plate(p, t, SHADE, colour)


def moon_disc():
    n = 96
    a = np.arange(n) * 2 * np.pi / n
    p = np.vstack([[0, 0], np.c_[np.cos(a), np.sin(a)]])
    v = np.c_[p * DISC / SCALE, np.full(n + 1, FLOOR)]
    f = np.c_[np.zeros(n, int), np.arange(n) + 1, (np.arange(n) + 1) % n + 1]
    at = traced(MOON[0]) - AXIS
    part = (v, np.tile([0., 0., 1.], (n + 1, 1)), np.c_[.5 + p[:, 0] / 2, .5 - p[:, 1] / 2], np.ones((n + 1, 3)), f)
    m = np.arctan2(at[0], -at[1])
    c, s = np.cos(m), np.sin(m)
    r = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return (part[0] @ r.T, part[1]) + part[2:]


def pivots():
    return {name: ([*cm(axis).tolist(), 0.], {}) for name, (axis, _) in HANDS.items()} | {
        MOON_DISC: ([(AXIS[0] - 432) / SCALE, (429 - AXIS[1]) / SCALE, 0.], {})}
