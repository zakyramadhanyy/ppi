"""The side of the movement that faces the dial.

The photo shows it only through the slots of the dial, so this half is a plausible reconstruction:
the wheels share their axes, sizes and speeds with the back, the wheels of the hands sit at the
centre, and a calendar mechanism lies under the three subdials. Shapes are drawn in the same
pixel space as the back and built facing away from the viewer; `flip` turns them round at the end.
"""
import cv2
import numpy as np
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

import movement as m

CM = m.W * m.SX                         # px per cm
# Depth, mirrored: -0.02 lies 0.02 cm in front of the centre plane.
FLOOR, SHIFT, PLATE, UNDER, WORKS, UPPER, LEVERS = .19, .432, -.02, -.045, -.07, -.095, -.12
BARS = [-1.2285 + .1509 * k for k in range(17)]             # heights of the dial bars
DAY, MONTH, DATE = (-.743, 0.), (.754, 0.), (0., -.738)     # subdial centres, cm
# Shared with the back; the brass wheel and the second reverser stay hidden there
SHARED = ('gear_rotor', 'gear_reverser', 'gear_winding', 'gear_barrel', 'gear_centre', 'gear_third', 'gear_fourth', 'gear_seconds')


def px(p):
    return ((.5 - p[0] * m.SX) * m.W, (.5 - p[1] * m.SY) * m.H)


def dot(p, r):
    return Point(px(p)).buffer(r * CM, 32)


def strip(points, width):
    return LineString([px(p) for p in points]).buffer(width * CM / 2, 12)


def curve(points, n=24):
    """Smooth line through the points (Catmull-Rom)."""
    p = np.array([points[0], *points, points[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return [*out, p[-1]]


def star(c, points, r0, r1, turn=0.):
    a = np.arange(points * 2) * np.pi / points + turn
    r = np.where(np.arange(points * 2) % 2, r0, r1) * CM
    x, y = px(c)
    return Polygon(np.c_[x + r * np.cos(a), y + r * np.sin(a)]).buffer(-2).buffer(2, 4)


def ratchet(c, teeth, r, depth=.028):
    a = np.repeat(np.arange(teeth) * m.TAU / teeth, 2)
    q = np.tile([r, r - depth], teeth) * CM
    x, y = px(c)
    return Polygon(np.c_[x + q * np.cos(a), y + q * np.sin(a)])


def small_wheel(c, teeth, radius):
    """Toothed wheel of a given pitch radius in cm, whatever its tooth size."""
    keep, m.MODULE = m.MODULE, 2 * radius * CM / teeth
    shape = m.toothed(px(c), teeth, radius * CM)
    m.MODULE = keep
    return shape


def main_plate(edge):
    frame = edge.difference(edge.buffer(-.10 * CM))
    x0, _, x1, _ = edge.bounds
    bars = unary_union([box(x0, px((0, y + .026))[1], x1, px((0, y - .026))[1]) for y in BARS])
    pivots = {n: m.WHEELS[n][0] for n in SHARED}
    at = lambda n: ((.5 - pivots[n][0] / m.W) / m.SX, (.5 - pivots[n][1] / m.H) / m.SY)
    bridges = [strip(curve(p), w) for p, w in (
        ([(-1.2, .98), at('gear_winding'), at('gear_third'), (.05, 1.2)], .15),
        ([(-1.25, .42), at('gear_reverser'), at('gear_rotor'), (-.72, -.45), (-1.2, -.62)], .15),
        ([(1.25, .82), at('gear_barrel'), at('gear_centre'), at('gear_fourth'), (.72, -.95), (.62, -1.25)], .17),
        ([at('gear_fourth'), at('gear_seconds'), (1.25, -.62)], .15),
        ([(-.6, -1.25), (-.42, -.92), (-.34, -.42), (0, 0)], .15))]
    bosses = [Point(c).buffer(.085 * CM, 32) for c in pivots.values()] + [dot((0, 0), .15)]
    windows = unary_union([dot((.14, .06), .46), dot((-.5, .55), .30), dot((.42, -.42), .24), dot(DATE, .34), dot((.62, .52), .40), dot((-.66, -.62), .2)])
    shape = unary_union([frame, bars.intersection(edge).difference(windows), *bridges, *bosses]).intersection(edge)
    # Round every opening and drop the slivers, which would break the triangulation next to them
    return edge.difference(edge.difference(shape).buffer(-9).buffer(9, 6)).buffer(-4).buffer(4, 6)


def screw(turn):
    """Head with a slot; returns the head and the dark bottom of the slot."""
    def at(p, r=.042):
        x, y = px(p)
        slot = rotate(box(x - r * CM * 1.2, y - 2.6, x + r * CM * 1.2, y + 2.6), turn(p), origin=(x, y))
        return Point(x, y).buffer(r * CM, 24).difference(slot)
    return at


def textures(top, edge):
    """Brushed plate, and a grained floor darkened under everything above it."""
    def fill(shape):
        q = np.zeros((m.H, m.W), np.uint8)
        for p in m.pieces(shape):
            cv2.fillPoly(q, [np.array(p.exterior.coords).round().astype(np.int32)], 1)
            cv2.fillPoly(q, [np.array(r.coords).round().astype(np.int32) for r in p.interiors], 0)
        return q.astype(np.float32)
    rng = np.random.default_rng(5)
    grain = cv2.GaussianBlur(rng.normal(0, 1, (m.H, m.W)).astype(np.float32), (0, 0), 16, sigmaY=.8)
    above = cv2.GaussianBlur(fill(top), (0, 0), 9)[..., None]
    plate = (196 + grain / grain.std() * 9)[..., None] * np.array([1., .985, .955], np.float32) * (1 - .42 * above)
    floor = m.graining(7)
    floor = 80 + (floor - floor.mean()) * .55
    small = lambda q, k: cv2.resize(np.clip(q, 0, 255).astype(np.uint8), (m.W // k, m.H // k), interpolation=cv2.INTER_AREA)
    return small(plate, 2), small(floor, 3)


def build(edge, holes):
    """edge: outline in px; holes: openings that go right through the movement. Returns parts like movement.build, plus the two pictures.

    The wheels in SHARED are not built again: the model shows the mesh of the back a second time, mirrored."""
    M = lambda: m.Mesh(True)
    plate, wall, floor, steel, dark, brass, ruby = (M() for _ in range(7))
    slab = lambda mesh, shape, z, thick, bevel=2.: m.slab(mesh, wall, shape, z, thick, bevel)
    slab(floor, edge.buffer(-4).difference(holes.buffer(3)).buffer(-4).buffer(4, 6).simplify(.35), FLOOR, .008, 1.)
    slab(plate, main_plate(edge), PLATE, .034, 3.)

    # Winding stem towards the crown
    slab(steel, box(px((1.30, 0))[0], px((0, .035))[1], px((.98, 0))[0], px((0, -.035))[1]), UNDER, .02, 6.)
    slab(dark, small_wheel((1.02, .0), 18, .085), WORKS, .02, 2.)

    # Calendar: day and hour on the left, date below, month and leap year on the right
    slab(brass, small_wheel(DAY, 48, .30).difference(m.windows(px(DAY), .10 * CM, .235 * CM, 4, 16)), UNDER, .014)
    slab(steel, star(DAY, 7, .115, .215, .2), WORKS, .016)
    slab(brass, ratchet(DATE, 31, .37).difference(m.windows(px(DATE), .11 * CM, .29 * CM, 5, 18)), UNDER, .014)
    slab(steel, ratchet(DATE, 31, .19, .02), WORKS, .016)
    slab(brass, small_wheel(MONTH, 48, .30).difference(m.windows(px(MONTH), .10 * CM, .235 * CM, 4, 16, .8)), UNDER, .014)
    slab(steel, star(MONTH, 12, .15, .205), WORKS, .016)
    for c in (DAY, DATE, MONTH):
        slab(dark, dot(c, .075).difference(dot(c, .03)), UPPER, .02, 3.)
        slab(ruby, dot(c, .028), UPPER + .004, .01, 1.5)

    # Levers and their springs
    levers = [strip(curve([(-.52, .20), (-.40, -.10), (-.42, -.42), (-.30, -.60)]), .062),
              strip(curve([(.53, .20), (.42, -.12), (.44, -.44), (.31, -.60)]), .062),
              strip(curve([(-.40, -.16), (-.12, -.27), (.18, -.27), (.42, -.18)]), .05)]
    levers += [dot((-.41, -.25), .062), dot((.43, -.27), .062)]
    slab(steel, unary_union(levers).buffer(4).buffer(-4), LEVERS, .018, 3.)
    for p in ([(-1.16, .33), (-1.10, .12), (-1.0, -.02), (-.97, -.14)], [(1.14, .36), (1.12, .16), (1.02, .06), (.97, -.10)],
              [(-.62, -1.12), (-.52, -.92), (-.42, -.84)], [(.62, -1.12), (.53, -.94), (.41, -.86)], [(-.30, .30), (-.42, .34), (-.55, .28), (-.60, .19)]):
        slab(steel, strip(curve(p), .017).union(dot(p[0], .04)), WORKS, .012, 1.2)

    head = screw(lambda p: 37 + 211 * p[0] + 97 * p[1])
    screws = [(-1.16, .33), (1.14, .36), (-.62, -1.12), (.62, -1.12), (-.30, .30), (-.41, -.25), (.43, -.27), (-1.02, 1.0), (1.02, 1.0),
              (-1.22, -.80), (1.22, -.80), (-.30, 1.19), (.38, 1.19), (-1.24, .62), (1.24, .62)]
    for p in screws:
        raised = LEVERS if abs(p[0]) < .45 and p[1] < 0 else WORKS if p in screws[:5] else PLATE
        slab(steel, head(p), raised - .012, .014, 2.5)
    for n in SHARED:
        x, y = m.WHEELS[n][0]
        slab(dark, Point(x, y).buffer(.055 * CM, 28).difference(Point(x, y).buffer(.024 * CM, 20)), PLATE - .006, .01, 2.5)
        slab(ruby, Point(x, y).buffer(.022 * CM, 20), PLATE - .003, .01, 1.5)

    parts = {'movement': (None, [('muka', plate), ('dasar_muka', floor), ('mesin_poles', wall), ('mesin_baja_terang', steel),
                                 ('mesin_baja_gelap', dark), ('mesin_kuningan', brass), ('mesin_rubi', ruby)], None)}

    # Wheels of the hands: 16 -> 48 and 14 -> 56 make exactly one turn in twelve
    o, side = (0., 0.), (.27, .312)
    gap = np.hypot(*side)
    for name, c, wheels, rate in (
            ('gear_minute', o, [(16, gap * 16 / 64, WORKS - .004)], 1.),
            ('gear_motion', side, [(48, gap * 48 / 64, WORKS), (14, gap * 14 / 70, UNDER)], -1 / 3),
            ('gear_hour', o, [(56, gap * 56 / 70, UNDER)], 1 / 12)):
        body, edges = m.Mesh(), m.Mesh()
        for teeth, r, z in wheels:
            shape = small_wheel(c, teeth, r)
            if teeth > 40:
                shape = shape.difference(m.windows(px(c), .3 * r * CM, .78 * r * CM, 4, 16))
            m.slab(body, edges, shape, z, .014, 1.4)
        m.slab(body, edges, dot(c, .045), WORKS - .012, .02, 2.5)
        parts[name] = (px(c), [('mesin_kuningan' if name == 'gear_hour' else 'mesin_baja', body), ('mesin_poles', edges)], dict(drive='minute', rate=rate))

    above = unary_union([*levers, dot(DAY, .2), dot(DATE, .33), dot(MONTH, .2), dot(o, .3), *[head(p) for p in screws]])
    return parts, textures(above, edge)
