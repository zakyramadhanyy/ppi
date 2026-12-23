"""Outlines of the two printed lines on the dial, measured on the front photo.

  .venv/bin/python tools/signature.py   -> src/scripts/gl/signature-outline.ts

Every letter is a set of straight strokes in photo pixels. They are joined, their corners rounded
as the paint rounds them, and written in cm around the centre of the dial.
"""
from pathlib import Path

import numpy as np
from shapely.affinity import scale as stretch
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
CM = 0.8618 / 258.5             # one pixel of the photo
MIDDLE = (961.2, 1133.0)        # middle of the first line in the photo
HEIGHT = 0.6533                 # and on the dial, above the axis of the hands


def stroke(x0, y0, x1, y1, w):
    return LineString([(x0, y0), (x1, y1)]).buffer(w / 2, cap_style='flat')


def letter_p(left, stem, right, top, bottom, low, bar=4.4):
    mid, r = (top + low) / 2, (low - top) / 2
    outer = unary_union([box(left, top, right - r, low), Point(right - r, mid).buffer(r, 32)])
    hole = unary_union([box(stem, top + bar, right - r, low - bar), Point(right - r, mid).buffer(r - bar, 32)]).intersection(box(stem, top, right, low))
    return unary_union([outer.difference(hole), box(left, top, stem, bottom)])


def letter_e(left, stem, top, bottom, mid, ends, bar):
    a, b, c = ends
    return unary_union([
        box(left, top, stem, bottom), box(left, mid - bar / 2, b, mid + bar / 2),
        Polygon([(left, top), (a, top), (a - bar * .45, top + bar), (left, top + bar)]),
        Polygon([(left, bottom), (c, bottom), (c - bar * .45, bottom - bar), (left, bottom - bar)]),
    ])


T, B = 1118.7, 1147.2
band = box(700, T, 1200, B)
name = [
    letter_p(832.2, 837.6, 852.3, T, B, 1135.8),
    unary_union([Polygon([(847.7, B), (857.8, T), (864.3, T), (874.5, B), (869.3, B), (861.05, 1125.4), (852.9, B)]), box(853.6, 1136, 868.4, 1140.5)]),
    unary_union([box(868.8, T, 890.7, 1123.4), box(876.9, T, 882.3, B)]),
    letter_e(892.7, 898, T, B, 1132.5, (910.1, 907.9, 910.2), 4.5),
    unary_union([box(911.2, T, 916.7, B), stroke(909.6, 1139.2, 934, 1114.8, 4.9), stroke(920.2, 1129.9, 933.9, 1152.4, 5)]).intersection(box(911.2, T, 940, B)),
    letter_p(943.1, 948.5, 963.2, T, B, 1135.8),
    unary_union([box(965.2, T, 970.3, B), box(981.7, T, 987, B), box(966, 1130.4, 986, 1134.9)]),
    box(991.2, T, 996.4, B),
    unary_union([box(1000.6, T, 1005.8, B), box(1000.6, 1142.8, 1018.2, B)]),
    box(1019.3, T, 1024.6, B),
    letter_p(1029, 1034.2, 1049.3, T, B, 1135.8),
    letter_p(1051, 1056.2, 1071.5, T, B, 1135.8),
    letter_e(1073.1, 1078.5, T, B, 1132.6, (1090.7, 1088.4, 1090.8), 4.5),
]

t, b = 1165.7, 1187.4
ring = stretch(Point(923, 1176.4).buffer(1, 48), 9.9, 11.3).difference(stretch(Point(923, 1176.4).buffer(1, 48), 5.9, 7.5))
mouth = Polygon([(923.5, 1176), (929.5, 1168.2), (937, 1172.5), (937, 1182), (928, 1182), (927, 1176)])
letter_g = unary_union([ring.difference(mouth), box(920.9, 1175.3, 931, 1178.9), box(927.2, 1175.3, 931, 1184.2)])
town = [
    letter_g,
    letter_e(933.6, 937.7, t, b, 1176.4, (946.8, 944.8, 946.7), 3.5),
    unary_union([box(948, t, 951.9, b), box(960, t, 963.9, b), Polygon([(948, t), (952.8, t), (963.9, b), (959.2, b)])]),
    letter_e(966.6, 970.7, t, b, 1176.4, (979, 978, 979.7), 3.5),
    Polygon([(976.6, t), (981.3, t), (986.7, 1180.6), (992, t), (996.4, t), (988.9, b), (984.4, b)]),
    letter_e(996.7, 1000.8, t, b, 1176.4, (1009.6, 1008.2, 1009.5), 3.5),
]


def soften(shape, r):
    shape = shape.buffer(-r, 12).buffer(r, 12)          # outer corners
    return shape.buffer(r * .35, 12).buffer(-r * .35, 12).simplify(.06)


letters = [soften(l, 1.25) for l in name] + [soften(l, 1.05) for l in town]


def to_cm(ring_):
    pts = np.array(ring_.coords)[:-1]
    return np.round(np.column_stack([(pts[:, 0] - MIDDLE[0]) * CM, HEIGHT - (pts[:, 1] - MIDDLE[1]) * CM]) * 1e4).astype(int).ravel().tolist()


if __name__ == '__main__':
    rows = []
    for shape in letters:
        for part in getattr(shape, 'geoms', [shape]):
            rows.append([to_cm(part.exterior), *[to_cm(h) for h in part.interiors]])
    body = ',\n'.join('  [' + ', '.join('[' + ','.join(map(str, r)) + ']' for r in row) + ']' for row in rows)
    out = ROOT / 'src/scripts/gl/signature-outline.ts'
    out.write_text('// Written by tools/signature.py. One row per letter: its outline, then its holes; x, y in 1/10000 cm.\n'
                   f'export const OUTLINE: readonly (readonly (readonly number[])[])[] = [\n{body},\n];\n')
    print(len(rows), 'letters', out.stat().st_size, 'bytes')
