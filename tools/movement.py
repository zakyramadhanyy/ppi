"""Build the movement as layered geometry with turning parts, guided by the photo of the watch back.

Bridges and rotor keep the photo as their texture. Wheels, balance and springs are real geometry in
plain metal, so their reflections stay still while they turn, as they do on a real wheel.
All positions are read from the photo at double size (PX), 1728 x 1716 pixels.
"""
import cv2
import mapbox_earcut as earcut
import numpy as np
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
from skimage.measure import find_contours

W, H = 1728, 1716
SX, SY = .336, .3384                    # texture width and height per cm
TAU = 2 * np.pi

# Depth of each layer in cm; more negative is closer to the caseback.
ROTOR, BRIDGE, UPPER, MIDDLE, LOWER, PLATE, DEEP, FLOOR = -.446, -.402, -.352, -.326, -.300, -.272, -.256, -.236

# Wheel centres (px), teeth and pitch radius (px).
HUB = (1229, 848)
MODULE = 2 * 304 / (75 + 40)            # px per tooth, from the distance between the two axes
WHEELS = {
    # name            centre        teeth radius             depth   spokes metal    rate
    'gear_rotor':    (HUB,          75, 75 * MODULE / 2, UPPER,  3, 'mesin_baja_gelap', ('rotor', 1.)),
    'gear_reverser': ((1293, 551),  40, 40 * MODULE / 2, UPPER,  0, 'mesin_baja', ('rotor', -75 / 40)),
    'gear_reverser2': ((1165, 1145), 40, 40 * MODULE / 2, UPPER, 0, 'mesin_baja', ('rotor', -75 / 40)),
    'gear_winding':  ((1141, 373),  49, 49 * MODULE / 2, UPPER,  0, 'mesin_baja', ('rotor', 75 / 49)),
    'gear_barrel':   ((535, 575),   96, 298., UPPER,  5, 'mesin_baja_gelap', ('train', 1 / 14)),
    'gear_centre':   ((617, 908),   80, 183., MIDDLE, 5, 'mesin_baja', ('train', -1 / 5)),
    'gear_third':    ((973, 438),   66, 152., MIDDLE, 5, 'mesin_baja', ('train', 1 / 4)),
    'gear_fourth':   ((508, 1085),  60, 141., LOWER,  5, 'mesin_baja', ('train', 1 / 2)),
    'gear_seconds':  ((462, 1230),  60, 140., MIDDLE, 4, 'mesin_baja', ('train', -1.)),
    'gear_brass':    ((878, 878),   60, 143., DEEP,   4, 'mesin_kuningan', ('train', -1 / 3)),
}
BALANCE = ((884, 1402), 216.)
ROTOR_R = 393.
SPAN = 1.4                              # cm covered by the texture coordinates of a wheel

METALS = {
    'mesin_baja': ((.62, .605, .58), .34), 'mesin_baja_gelap': ((.36, .345, .325), .36),
    'mesin_poles': ((.80, .785, .76), .16), 'mesin_kuningan': ((.62, .47, .24), .34), # Values must differ from the others, or compression merges the materials and the names are lost
    'mesin_pegas': ((.30, .29, .275), .38), 'mesin_balans': ((.82, .80, .77), .18),
    'mesin_dasar': ((.05, .048, .045), .5), 'mesin_baja_terang': ((.70, .685, .66), .27), 'mesin_rubi': ((.26, .012, .03), .1),
}


# ---- photo -----------------------------------------------------------------------------------

def disc(c, r):
    yy, xx = np.mgrid[0:H, 0:W]
    return (xx - c[0]) ** 2 + (yy - c[1]) ** 2 <= r * r


def separate(photo):
    """Masks at double size: the brushed bridges, and the white studio seen through the watch."""
    im = photo.astype(np.int16)
    grey, cool = im.mean(2), im[..., 2] - im[..., 0]
    empty = cv2.morphologyEx(((cool >= 1) & (cool < 40) & (grey > 196)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9)))
    g = grey.astype(np.float32)
    spread = np.sqrt(np.maximum(cv2.blur(g * g, (13, 5)) - cv2.blur(g, (13, 5)) ** 2, 0))
    flat = ((cv2.blur(g, (9, 3)) > 132) & (spread < 13) & (empty == 0)).astype(np.uint8)
    flat = cv2.morphologyEx(flat, cv2.MORPH_OPEN, np.ones((7, 7)))
    # Bright spots that belong to wheels, plates and the rotor
    for c, r in ((HUB, 405), ((695, 1145), 75), ((1045, 350), 45), ((1240, 355), 40), ((765, 640), 0), ((830, 1520), 60)):
        flat[disc(c, r)] = 0
    flat[545:705, 726:800] = 0
    flat[470:735, 1500:] = 0
    flat[735:985, 1590:] = 0
    n, label, stats, _ = cv2.connectedComponentsWithStats(flat, connectivity=4)
    bridge = np.isin(label, [i for i in range(1, n) if stats[i, 4] > 2500]).astype(np.uint8)
    bridge = cv2.dilate(bridge, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    # Screws and jewels sit in the bridges
    for x, y, r in ((607, 226, 46), (936, 177, 46), (1396, 399, 46), (181, 772, 46), (328, 1043, 46), (252, 1198, 46), (565, 1506, 46),
                    (1244, 1413, 46), (799, 361, 56), (1069, 197, 40), (1141, 373, 44), (973, 438, 40), (535, 575, 44), (617, 908, 58),
                    (304, 880, 24), (158, 1006, 30), (508, 1085, 42), (462, 1230, 42), (586, 1309, 66), (884, 1402, 62), (1168, 1337, 26),
                    (1387, 1311, 26), (1162, 1486, 26)):
        bridge[disc((x, y), r)] = 1
    empty = cv2.dilate(empty, np.ones((19, 19))) * (1 - bridge)
    return bridge, cv2.morphologyEx(empty, cv2.MORPH_OPEN, np.ones((15, 15)))


def graining(seed=2):
    """Dark plate covered with overlapping circular brush marks."""
    rng = np.random.default_rng(seed)
    out = np.full((H, W), 88., np.float32)
    step, r = 46, 36
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    q, a = np.hypot(xx, yy), np.arctan2(yy, xx)
    for j, y in enumerate(range(r, H - r, step)):
        for x in range(r + (j % 2) * step // 2, W - r, step):
            mark = 88 + 13 * np.cos(2 * (a + .6)) + 3 * np.sin(q * 1.1) + rng.normal(0, 2)
            part = out[y - r:y + r + 1, x - r:x + r + 1]
            part[q <= r] = mark[q <= r]
    return cv2.GaussianBlur(out, (0, 0), 1.)[..., None] * np.array([1.02, 1., .965], np.float32)


def sinks():
    """Round recesses turned into the plate, one under each wheel of the going train."""
    names = ('gear_barrel', 'gear_centre', 'gear_third', 'gear_fourth', 'gear_seconds')
    return unary_union([Point(WHEELS[n][0]).buffer((338 if n == 'gear_barrel' else WHEELS[n][2]) + 20, 96) for n in names])


def rotor_shape():
    a, b = np.array([935, 1127]), np.array([1557, 607])
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]])          # towards the weight
    far = Polygon([a - d * 900, b + d * 900, b + d * 900 + n * 1500, a - d * 900 + n * 1500])
    return unary_union([Point(HUB).buffer(ROTOR_R, 128).intersection(far), Point(HUB).buffer(93, 48)])


def plate_photo(photo, bridge):
    """The photo without everything that now exists as geometry above it."""
    base = photo.astype(np.float32)
    mask = np.zeros((H, W), np.uint8)
    cv2.fillPoly(mask, [np.array(rotor_shape().buffer(8).exterior.coords).round().astype(np.int32)], 1)
    # Under the weight: the visible half of the recess, turned by half a turn
    m = cv2.getRotationMatrix2D(HUB, 180, 1)
    turned = cv2.warpAffine(base, m, (W, H))
    under = (mask > 0) & disc(HUB, 412)
    base[under] = turned[under] * .8
    grain = graining()
    hide = bridge.astype(bool)
    for c, _, r, *_ in WHEELS.values():
        if c != WHEELS['gear_brass'][0]:
            hide |= disc(c, r + MODULE + 1)
    hide |= disc(WHEELS['gear_barrel'][0], 342)
    # Once the bridges are off, scraps of photo between them would read as damage: keep only the
    # winding recess, the balance and the wheels between them.
    hide |= ~(disc(HUB, 416) | disc(BALANCE[0], 258) | disc((790, 1136), 135))
    keep = cv2.GaussianBlur(1 - hide.astype(np.float32), (0, 0), 1.2)[..., None]
    base = base * keep + grain * (1 - keep)
    # A turned edge where a wheel sinks into the detail that stays
    for n in ('gear_rotor', 'gear_reverser', 'gear_reverser2'):
        ring = np.zeros((H, W), np.float32)
        cv2.circle(ring, WHEELS[n][0], int(WHEELS[n][2] + MODULE + 2), 1., 5, cv2.LINE_AA)
        base = base * (1 - .75 * ring[..., None]) + 176 * .75 * ring[..., None]
    # Balance: take out the ring and its arms, keep what lies underneath a little darker
    c, r = BALANCE
    ring = (disc(c, r + 8) & ~disc(c, r - 26)).astype(np.uint8)
    for x, y, q in ((868, 1235, 42), (700, 1395, 40), (725, 1348, 42), (897, 1583, 32), (1065, 1385, 34)):
        ring |= disc((x, y), q).astype(np.uint8)
    base = np.where((ring > 0)[..., None], grain, base)
    dim = cv2.GaussianBlur((disc(c, r)).astype(np.float32), (0, 0), 5)[..., None]
    base *= 1 - .2 * dim
    # Contact shade next to the bridges
    shade = cv2.GaussianBlur(bridge.astype(np.float32), (0, 0), 14)[..., None]
    return np.clip(base * (1 - .22 * shade), 0, 255).astype(np.uint8)


# ---- shapes ----------------------------------------------------------------------------------

def polygons(mask, smooth=1.8, least=150):
    """Smooth outlines of a mask, with holes."""
    field = cv2.GaussianBlur(np.pad(mask.astype(np.float32), 2), (0, 0), smooth)
    rings = [Polygon(c[:, ::-1] - 2) for c in find_contours(field, .5) if len(c) > 8]
    rings = sorted((p.buffer(0) for p in rings if p.area > least), key=lambda p: -p.area)
    out = Polygon()
    for p in rings:
        out = out.symmetric_difference(p)
    return out.simplify(.45)


def pieces(shape):
    return [p for p in (shape.geoms if isinstance(shape, MultiPolygon) or hasattr(shape, 'geoms') else [shape])
            if p.geom_type == 'Polygon' and p.area > 40]


def world(p):
    p = np.asarray(p, float)
    return np.c_[(.5 - p[:, 0] / W) / SX, (.5 - p[:, 1] / H) / SY]


class Mesh:
    def __init__(self, photo=False):
        self.photo = photo
        self.v, self.n, self.u, self.f, self.k = [], [], [], [], 0

    def add(self, px, z, normal, tris):
        """px: points in photo pixels; normals are given in world axes; winding follows the normal."""
        xy = world(px)
        v = np.c_[xy, np.broadcast_to(z, len(xy))]
        t = np.asarray(tris).reshape(-1, 3)
        flat = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        wrong = (flat * normal[t].mean(1)).sum(1) < 0
        t = np.where(wrong[:, None], t[:, ::-1], t)
        self.v.append(v); self.n.append(normal); self.f.append(t + self.k)
        self.u.append(np.c_[px[:, 0] / W, px[:, 1] / H])
        self.k += len(v)

    def data(self, pivot=None, flip=False):
        v, n, u, f = map(np.vstack, (self.v, self.n, self.u, self.f))
        if pivot:
            v[:, :2] -= world([pivot])[0]
        if pivot and not self.photo:
            u = .5 + v[:, :2] / SPAN             # distance to the axis, read by the brushed finish of the site
        if flip:                                 # turn the relief towards the dial
            v, n, f = v * [1, 1, -1], n * [1, 1, -1], f[:, ::-1]
        return v, n, u, np.ones((len(v), 3)), f


def slab(face, edge, shape, top, thick, bevel=3., crease=.5):
    """A plate with a polished bevel around every opening. `top` is the side seen from the back."""
    for p in pieces(shape):
        rings = [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
        inner, normals = [], []
        for i, r in enumerate(rings):
            area = np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1])
            if (area > 0) != (i == 0):
                r = r[::-1]
            rings[i] = r
            d = np.roll(r, -1, 0) - r
            d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
            e = np.c_[d[:, 1], -d[:, 0]]                         # outward, away from the material
            m = e + np.roll(e, 1, 0)
            m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), .35)
            reach = np.minimum(1 / np.maximum((m * e).sum(1), .5), 1.6)
            inner.append(r - m * (bevel * reach)[:, None])
            normals.append(e)
        pts = np.vstack(inner)
        tris = earcut.triangulate_float64(pts, np.cumsum([len(r) for r in inner]).astype(np.uint32))
        face.add(pts, top, np.tile([0, 0, -1.], (len(pts), 1)), tris)
        cm = bevel / (W * SX)
        for r, q, e in zip(rings, inner, normals):
            k, nxt = len(r), np.roll(np.arange(len(r)), -1)
            prev = np.roll(e, 1, 0)
            soft = (e * prev).sum(1) > crease                     # share normals along curves, split at corners
            joint = e + prev
            joint /= np.maximum(np.linalg.norm(joint, axis=1, keepdims=True), 1e-9)
            n0 = np.where(soft[:, None], joint, e)
            n1 = np.where(soft[nxt][:, None], joint[nxt], e)
            side = lambda n, tilt: np.c_[-n * np.sqrt(1 - tilt ** 2), np.full(len(n), -tilt)]
            quad = np.r_[np.c_[np.arange(k), np.arange(k) + k, np.arange(k) + 2 * k], np.c_[np.arange(k), np.arange(k) + 2 * k, np.arange(k) + 3 * k]]
            edge.add(np.vstack([q, q[nxt], r[nxt], r]), np.repeat([top, top, top + cm, top + cm], k),
                     np.vstack([side(n0, .72), side(n1, .72), side(n1, .72), side(n0, .72)]), quad)
            edge.add(np.vstack([r, r[nxt], r[nxt], r]), np.repeat([top + cm, top + cm, top + thick, top + thick], k),
                     np.vstack([side(n0, 0), side(n1, 0), side(n1, 0), side(n0, 0)]), quad)


def circle(c, r, n=64):
    a = np.arange(n) * TAU / n
    return Polygon(np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)])


def toothed(c, teeth, radius, phase=0.):
    """Rounded watch teeth around the pitch radius. One tooth is centred on `phase`."""
    add, sub = MODULE * .52, MODULE * .62
    prof = [(-.5, -sub), (-.33, -sub), (-.25, -sub * .2), (-.19, add * .55), (-.07, add), (.07, add), (.19, add * .55), (.25, -sub * .2), (.33, -sub)]
    a = np.array([(i + t) * TAU / teeth for i in range(teeth) for t, _ in prof]) + phase
    r = np.array([radius + h for _ in range(teeth) for _, h in prof])
    return Polygon(np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)])


def windows(c, r0, r1, count, arm, turn=.3):
    """Openings between the arms of a wheel."""
    gap = circle(c, r1, 96).difference(circle(c, r0, 64))
    bars = [Polygon([(c[0] + x * np.cos(a) - y * np.sin(a), c[1] + x * np.sin(a) + y * np.cos(a)) for x, y in ((0, -arm / 2), (r1 * 1.2, -arm / 2), (r1 * 1.2, arm / 2), (0, arm / 2))])
            for a in turn + np.arange(count) * TAU / count]
    return gap.difference(unary_union(bars)).buffer(-5).buffer(5, 6)


def spiral(c, r0, r1, turns, width, steps=40):
    t = np.linspace(0, 1, int(turns * steps))
    a, r = t * turns * TAU, r0 + (r1 - r0) * t
    q = np.c_[np.cos(a), np.sin(a)]
    return Polygon(np.r_[c + q * (r - width / 2)[:, None], (c + q * (r + width / 2)[:, None])[::-1]])


def next_phase(ca, na, pa, cb, nb):
    """Phase of wheel b so that its gaps meet the teeth of wheel a."""
    line = np.arctan2(cb[1] - ca[1], cb[0] - ca[0])
    p = ((line - pa) * na / TAU) % 1
    return line + np.pi - TAU / nb * (.5 - p)


# ---- assembly --------------------------------------------------------------------------------

def wheel(name, phase):
    c, teeth, r, z, arms, metal, _ = WHEELS[name]
    body, edge, trim, ruby, spring = Mesh(), Mesh(), Mesh(), Mesh(), Mesh()
    shape = toothed(c, teeth, r, phase)
    root = r - MODULE * .62
    if name == 'gear_barrel':
        slab(body, edge, circle(c, 338, 120).difference(circle(c, root - 10, 120)), z + .012, .02, 3)
        shape = shape.difference(windows(c, 62, 205, arms, 40))
        slab(spring, edge, spiral(np.array(c), 62, 208, 13, 6.5), z + .012, .012, 1.)
    elif name == 'gear_rotor':
        shape = shape.difference(windows(c, 116, 164, arms, 60))
        slab(trim, edge, circle(c, 106, 72).difference(circle(c, 60, 48)), z - .006, .01, 3)
    elif arms:
        shape = shape.difference(windows(c, r * .24, r * .80, arms, max(12., r * .10)))
    slab(body, edge, shape, z, .016, 1.6)
    if name.startswith('gear_reverser') or name == 'gear_winding':
        slab(trim, edge, circle(c, 58, 64).difference(circle(c, 32, 40)), z - .007, .01, 3)
        slab(trim, edge, circle(c, 26, 40), z - .014, .016, 5)
    elif name != 'gear_rotor':
        slab(trim, edge, circle(c, r * .19, 48).difference(circle(c, 12, 32)), z - .006, .01, 3)
        slab(ruby, edge, circle(c, 11, 32), z - .003, .01, 2)
    return [(metal, body), ('mesin_poles', edge), ('mesin_poles', trim), ('mesin_rubi', ruby), ('mesin_pegas', spring)]


def balance():
    c, r = BALANCE
    ring, edge, spring = Mesh(), Mesh(), Mesh()
    z = -.368
    shape = circle(c, r, 160).difference(windows(c, 34, r - 17, 4, 20, .5))
    slab(ring, edge, shape, z, .02, 2.5)
    for a in .5 + np.pi / 8 + np.arange(8) * TAU / 8:            # timing weights on the inside of the ring
        q = (c[0] + (r - 27) * np.cos(a), c[1] + (r - 27) * np.sin(a))
        slab(ring, edge, circle(q, 13, 28).difference(box(q[0] - 2, q[1], q[0] + 2, q[1] + 20)), z - .004, .02, 2.5)
    slab(ring, edge, circle(c, 30, 40), z - .006, .012, 4)
    slab(spring, edge, spiral(np.array(c), 40, 120, 9, 3.2, 48), z + .026, .008, .6)
    return [('mesin_balans', ring), ('mesin_poles', edge), ('mesin_pegas', spring)]


def build(photo, outline):
    """photo: RGB texture of the back; outline: movement edge in cm.

    Returns the still layers, the turning parts and the two pictures they use."""
    big = cv2.resize(photo, (W, H), interpolation=cv2.INTER_CUBIC)
    bridge, empty = separate(big)
    edge_px = Polygon(np.c_[(.5 - outline[:, 0] * SX) * W, (.5 - outline[:, 1] * SY) * H]).buffer(-2)
    top, side, wall, plate, floor = Mesh(), Mesh(), Mesh(), Mesh(), Mesh(True)
    # Crumbs cut off by the edge would float in the air once the layer lifts
    whole = [p for p in pieces(polygons(bridge).intersection(edge_px)) if p.area > 6000]
    slab(top, side, MultiPolygon(whole), BRIDGE, .036, 3.)

    warm = big.astype(np.int16)
    gold = ((warm[..., 0] - warm[..., 2] > 20) & disc((915, 885), 150)).astype(np.uint8)
    gold[disc((878, 878), 34)] = 0
    gold = cv2.morphologyEx(cv2.morphologyEx(gold, cv2.MORPH_CLOSE, np.ones((13, 13))), cv2.MORPH_OPEN, np.ones((9, 9)))
    winding = Point(HUB).buffer(416, 96)
    open_ = unary_union([polygons(gold, 2.5, 500), sinks().difference(winding.buffer(6))]).buffer(-4).buffer(4, 8)
    slab(plate, wall, edge_px.difference(open_), PLATE, .03, 3.)
    # Every axis of the train runs in a jewel
    collar, ruby = Mesh(), Mesh()
    for n in ('gear_barrel', 'gear_centre', 'gear_third', 'gear_fourth', 'gear_seconds'):
        c = Point(WHEELS[n][0])
        slab(collar, wall, c.buffer(44, 40).difference(c.buffer(17, 28)), FLOOR - .012, .012, 3.)
        slab(ruby, wall, c.buffer(16, 28), FLOOR - .008, .008, 2.)
    # Dark plate at the bottom, so no opening looks through to the flat back of the dial
    slab(floor, wall, edge_px.buffer(-4), FLOOR, .008, 1.)

    parts = {'movement': (None, [('mesin_poles', wall), ('pelat', plate), ('dasar_muka', floor), ('mesin_baja_terang', collar), ('mesin_rubi', ruby)], None),
             'bridge': (None, [('foto', top), ('mesin_poles', side)], None)}       # lifts off as one layer
    phase = dict.fromkeys(WHEELS, 0.)
    for a, b in (('gear_rotor', 'gear_reverser'), ('gear_rotor', 'gear_reverser2'), ('gear_reverser', 'gear_winding')):
        phase[b] = next_phase(WHEELS[a][0], WHEELS[a][1], phase[a], WHEELS[b][0], WHEELS[b][1])
    for name, (c, *_, rate) in WHEELS.items():
        parts[name] = (c, wheel(name, phase[name]), dict(drive=rate[0], rate=rate[1]))
    parts['balance'] = (BALANCE[0], balance(), dict(drive='balance', rate=1.))
    face, edge = Mesh(True), Mesh()
    slab(face, edge, rotor_shape().simplify(.3), ROTOR, .042, 4.)
    parts['rotor'] = (HUB, [('foto', face), ('mesin_poles', edge)], dict(drive='rotor', rate=1.))
    small = lambda q: cv2.resize(q, (photo.shape[1], photo.shape[0]), interpolation=cv2.INTER_AREA)
    import movement_front
    front, pictures = movement_front.build(edge_px)
    return parts, front, small(plate_photo(big, bridge)), pictures
