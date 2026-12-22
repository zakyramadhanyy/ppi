"""Turn assets-src/watch.glb into the web model described in CLAUDE.md section 6.

Regroups the parts, separates and re-pivots the hands, scales to centimetres and removes
every brand mark. The source file is never modified.

Usage: .venv/bin/python tools/build_web_model.py assets-src/watch.glb build/watch-raw.glb
"""
import io
import json
import re
import struct
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

import movement
import movement_front
import perpetual
import strap

UNIT = 45 / 436 / 10            # builder unit -> cm
CENTRE = np.array([0, 2 * UNIT, 0])
DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

RULES = [
    ('crystal', r'kaca_depan'), ('bezel', r'(bezel|bingkai_kaca|gasket|berlian)'),
    ('hands', r'jarum_(utama|lume|poros)'), ('indices', r'indeks'),
    ('dial', r'(muka|subdial|bilah_dial|papan|jarum)'), ('movement', r'mesin'),
    ('caseback', r'(tutup_belakang|kaca_belakang)'), ('crown', r'crown'),
    ('buckle', r'gesper'), ('strap', r'(pin_strap|strap|ekor|cincin|lubang|jahitan|alur_sekrup)'),
    ('case', r''),
]
LATHED = ('mesin_baja', 'mesin_baja_gelap', 'mesin_kuningan', 'mesin_pegas')    # read their axis from the texture coordinates
DROP = r'(gesper_teks|salib_kulit|lambang_crown|papan_nama)'


def read(path):
    raw = path.read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]
    return json.loads(raw[20:20 + n]), raw[28 + n:]


def accessor(doc, blob, i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    assert 'byteStride' not in v
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    w = WIDTH[a['type']]
    out = np.frombuffer(blob, DTYPE[a['componentType']], a['count'] * w, start).reshape(-1, w)
    return out / 255 if a.get('normalized') else out


def image(doc, blob, i):
    if 'pixels' in doc['images'][i]:
        return doc['images'][i]['pixels']
    v = doc['bufferViews'][doc['images'][i]['bufferView']]
    return Image.open(io.BytesIO(blob[v.get('byteOffset', 0):][:v['byteLength']]))


# ---- brand marks -----------------------------------------------------------------------------

def inpaint(im, box, bright=None, pad=3, radius=5, grain=0.):
    """Fill box (x0, y0, x1, y1). With `bright` only strokes that differ from the local tone are filled."""
    x0, y0, x1, y1 = box
    mask = np.zeros(im.shape[:2], np.uint8)
    if bright is None:
        mask[y0:y1, x0:x1] = 255
    else:
        g = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(np.float32)[y0:y1, x0:x1]
        d = np.abs(g - cv2.medianBlur(g.astype(np.uint8), 31))
        mask[y0:y1, x0:x1] = cv2.dilate((d > bright).astype(np.uint8) * 255, np.ones((pad, pad)))
    out = cv2.inpaint(im, mask, radius, cv2.INPAINT_TELEA)
    if grain:
        noise = np.random.default_rng(1).normal(0, grain, im.shape[:2])[..., None]
        out = np.where(mask[..., None] > 0, np.clip(out + noise, 0, 255), out).astype(np.uint8)
    return out


def clone(im, box, shift, feather=9):
    """Cover box with the patch found at box + shift, with soft edges."""
    x0, y0, x1, y1 = box
    dx, dy = shift
    m = np.zeros((y1 - y0, x1 - x0), np.float32)
    m[feather:-feather, feather:-feather] = 1
    m = cv2.GaussianBlur(m, (0, 0), feather / 2.5)[..., None]
    src, dst = im[y0 + dy:y1 + dy, x0 + dx:x1 + dx].astype(np.float32), im[y0:y1, x0:x1].astype(np.float32)
    out = im.copy()
    out[y0:y1, x0:x1] = (src * m + dst * (1 - m)).astype(np.uint8)
    return out


def clean_dial(im):
    x0, y0, x1, y1 = 290, 205, 575, 305
    out = im.copy().astype(np.float32)
    t = np.linspace(0, 1, x1 - x0)[None, :, None]
    left, right = im[y0:y1, x0 - 12:x0].mean(1, keepdims=True), im[y0:y1, x1:x1 + 12].mean(1, keepdims=True)
    out[y0:y1, x0:x1] = cv2.GaussianBlur(left, (1, 9), 0).reshape(left.shape) * (1 - t) + right * t
    return out.astype(np.uint8)


def brushed(im, box, seed=1):
    """Fill box with horizontally brushed metal that continues the tone on its left."""
    x0, y0, x1, y1 = box
    side = lambda q: cv2.GaussianBlur(q.astype(np.float32).mean(1, keepdims=True), (1, 5), 0).reshape(-1, 1, 3)
    tone = np.median(side(im[y0:y1, x0 - 5:x0]), axis=0, keepdims=True)
    grain = cv2.GaussianBlur(np.random.default_rng(seed).normal(0, 1, (y1 - y0, x1 - x0)).astype(np.float32), (61, 1), 9, sigmaY=.01)
    fill = tone + (grain / grain.std() * 4.5)[..., None]
    out = im.copy()
    m = np.zeros((y1 - y0, x1 - x0), np.float32)
    m[2:-2, 2:-2] = 1
    m = cv2.GaussianBlur(m, (0, 0), 1)[..., None]
    out[y0:y1, x0:x1] = np.clip(fill * m + im[y0:y1, x0:x1] * (1 - m), 0, 255).astype(np.uint8)
    return out


def clean_bars(im):
    """Old index and hand outlines on the brushed bars: take the tone of the same row next to them."""
    im = clean_dial(im)
    row = np.dstack([ndimage.median_filter(im[..., k], size=(1, 121), mode='nearest') for k in range(3)]).astype(np.float32)
    away = np.abs(im.astype(np.float32) - row).max(2)
    warm = im[..., 0].astype(int) > im[..., 2].astype(int) * .75
    mask = cv2.dilate(((away > 20) | warm).astype(np.uint8), np.ones((5, 7)))
    grain = np.random.default_rng(3).normal(0, 3, im.shape[:2])[..., None]
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1)[..., None]
    return np.clip((row + grain) * soft + im * (1 - soft), 0, 255).astype(np.uint8)


def clean_subdials(im):
    """Remove the word next to the moon, and the edge of the old hour hand over the day ring."""
    im = inpaint(im, (405, 604, 462, 632), bright=14, pad=5)
    cx, cy = 216, 431
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    r, a = np.hypot(xx - cx, yy - cy), np.degrees(np.arctan2(cy - yy, xx - cx))
    zone = (r > 90) & (r < 132) & (a > 12) & (a < 88)
    below = yy - (325.8 + .663 * (xx - 240))      # distance under the straight edge the hand left
    brown = zone & (below < 8) & (im[..., 0].astype(int) > im[..., 2].astype(int) - 12) & (im.min(2) < 165)
    hand = np.maximum(cv2.dilate(brown.astype(np.uint8), np.ones((3, 3))), zone & (below < 2.5))
    out = im.copy()
    for k in range(88, 133):
        clean = im[(np.abs(r - k) < .8) & (a > 95) & (a < 170)]
        tone = np.median(clean[clean[:, 0] < 60], axis=0) if (clean[:, 0] < 60).any() else np.array([24, 47, 88])
        out[(hand > 0) & (np.abs(r - k) <= .5)] = tone
    # The hand also covered the tops of N, M and O: carry their strokes on to the height of the other letters.
    u, v = np.array([.829, -.559]), np.array([.559, .829])
    cap = [np.array([cx, cy]) + u * (105 + 9 * np.sin(t)) - v * 7.5 * np.cos(t) for t in np.linspace(0, np.pi, 15)]
    strokes = ([(229, 351), (236.1, 318.6), (241.7, 355.8), (251.2, 322.4)],
               [(260.8, 365), (278.5, 335.5), (269.2, 370.8), (295.9, 349.9), (275.8, 376.7)],
               [(280.8, 380.8), *cap, (290.8, 390)])
    k = 8
    ink = np.zeros((im.shape[0] * k, im.shape[1] * k), np.uint8)
    for line in strokes:
        cv2.polylines(ink, [np.round((np.array(line) + .5) * k).astype(np.int32)], False, 255, int(3.6 * k))
    cv2.circle(ink, (int(260.5 * k), int(344.6 * k)), int(4 * k), 255, -1)
    ink = cv2.GaussianBlur(cv2.resize(ink, im.shape[1::-1], interpolation=cv2.INTER_AREA), (0, 0), .5) / 255.
    ink = (ink * (hand > 0))[..., None]
    return np.round(out * (1 - ink) + np.array([250, 251, 253]) * ink).astype(np.uint8)


def clean_movement(im):
    for i, box in enumerate(((112, 391, 340, 415), (146, 476, 240, 498), (652, 679, 709, 740))):
        im = brushed(im, box, i)
    return inpaint(im, (658, 778, 727, 800), bright=8, pad=5, radius=3)


def clean_rotor(im):
    """Fill the emblem and its halo by joining the stripes that run underneath it."""
    g = im.astype(int)
    navy = ((g[..., 2] - g[..., 0] > 22) & (g[..., 0] < 110)).astype(np.uint8)
    window = np.zeros_like(navy)
    window[448:570, 630:745] = 1
    mask = cv2.dilate(navy * window, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((25, 25))).astype(bool)
    d = np.array([np.cos(np.radians(39)), -np.sin(np.radians(39))])
    ys, xs = np.nonzero(mask)
    ends = []
    for sign in (1, -1):
        px, py, dist = xs.astype(float), ys.astype(float), np.zeros(len(xs))
        for _ in range(260):
            inside = mask[np.round(py).astype(int), np.round(px).astype(int)]
            px, py, dist = px + inside * d[0] * sign, py + inside * d[1] * sign, dist + inside
        tone = np.stack([im[np.round(py + k * d[1] * sign).astype(int), np.round(px + k * d[0] * sign).astype(int)] for k in range(1, 7)])
        ends.append((tone.astype(float).mean(0), dist))
    (a, da), (b, db) = ends
    fill = im.astype(np.float32)
    fill[ys, xs] = (a * db[:, None] + b * da[:, None]) / (da + db)[:, None]
    soft = cv2.GaussianBlur(cv2.erode(mask.astype(np.float32), np.ones((3, 3))), (0, 0), 1)[..., None]
    return np.clip(fill * soft + im * (1 - soft), 0, 255).astype(np.uint8)


def clean_crown(im):
    """Replace the embossed cap with a plain domed one: tone depends on height only."""
    cx, cy, r = 163, 110, 62
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]]
    q = np.hypot(xx - cx, yy - cy)
    edge = im[(q > r - 3) & (q < r + 2)]
    ey = yy[(q > r - 3) & (q < r + 2)]
    coef = [np.polyfit(ey, edge[:, c], 2) for c in range(3)]
    fill = np.dstack([np.clip(np.polyval(k, yy), 90, 235) for k in coef])
    soft = np.clip((r - q) / 6, 0, 1)[..., None]
    return (fill * soft + im * (1 - soft)).astype(np.uint8)


def clean_caseback(im):
    im = clone(im, (805, 446, 900, 490), (0, 30))
    im = clone(im, (1398, 447, 1444, 493), (-62, 4))
    for box in ((1378, 1534, 1476, 1588), (828, 1538, 876, 1588)):
        im = inpaint(im, box, radius=7, grain=7.)
    return im


CLEAN = {'lit_bilah_biru': clean_bars, 'lit_mesin_belakang_roda': lambda im: clean_rotor(clean_movement(im)),
         'lit_crown_kanan_polished': clean_crown, 'lit_logam_belakang_brushed': clean_caseback,
         'lit_subdial_gambar': lambda im: perpetual.repair(clean_subdials(im))}


# ---- geometry --------------------------------------------------------------------------------

def primitives(doc, blob):
    for node in doc['nodes']:
        if 'mesh' not in node or re.match(DROP, node['name']):
            continue
        group = next(g for g, rule in RULES if re.match(rule, node['name']))
        for p in doc['meshes'][node['mesh']]['primitives']:
            a = p['attributes']
            v = accessor(doc, blob, a['POSITION']).astype(np.float64) * 100 - CENTRE
            colour = accessor(doc, blob, a['COLOR_0'])[:, :3] if 'COLOR_0' in a else np.ones((len(v), 3))
            yield group, node['name'], p['material'], (v, accessor(doc, blob, a['NORMAL']).astype(np.float64),
                                                       accessor(doc, blob, a['TEXCOORD_0']), colour,
                                                       accessor(doc, blob, p['indices']).reshape(-1, 3))


def subset(part, keep):
    v, n, u, c, f = part
    f = f[keep]
    used, f2 = np.unique(f, return_inverse=True)
    return v[used], n[used], u[used], c[used], f2.reshape(-1, 3)


def spin(part, angle):
    c, s = np.cos(angle), np.sin(angle)
    m = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return (part[0] @ m.T, part[1] @ m.T) + part[2:]


def rim(part, z0, z1):
    """Side wall for the movement, which is only a flat picture in the source."""
    v, _, _, _, f = part
    edges = {}
    for t in f:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            a, b = tuple(np.round(v[a, :2], 4)), tuple(np.round(v[b, :2], 4))
            edges[a, b] = 1
    V, N, F = [], [], []
    for a, b in [e for e in edges if e[::-1] not in edges]:
        a, b = np.array(a), np.array(b)
        n = np.array([b[1] - a[1], a[0] - b[0]])
        n = n / np.linalg.norm(n)
        if n @ (a + b) < 0:
            n = -n
        k = len(V)
        V += [[*a, z0], [*b, z0], [*b, z1], [*a, z1]]
        N += [[*n, 0]] * 4
        q = np.array(V[k:k + 3])
        ok = np.cross(q[1] - q[0], q[2] - q[0]) @ [*n, 0] > 0
        F += [[k, k + 1, k + 2], [k, k + 2, k + 3]] if ok else [[k, k + 2, k + 1], [k, k + 3, k + 2]]
    return np.array(V), np.array(N, float), np.zeros((len(V), 2)), np.full((len(V), 3), .75), np.array(F)


def mechanism(doc, blob, parts, mat, picture):
    """Replace the picture of the movement by layers and wheels. Returns pivot and drive of each turning part."""
    m = doc['materials'][mat]
    photo = CLEAN[m['name']](np.array(image(doc, blob, doc['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']).convert('RGB')))
    v = picture[0][:, :2]
    outline = np.array(movement.Polygon(v).convex_hull.exterior.coords)[:-1]
    built, front, plate, (face, floor) = movement.build(photo, outline)

    def add(value):
        doc['materials'].append(value)
        return len(doc['materials']) - 1

    # Half the baked light of the old flat picture: bevels and wheels now bring their own
    m['emissiveFactor'] = [.45] * 3
    index = {'foto': mat}
    doc['images'].append(dict(pixels=Image.fromarray(plate)))
    doc['textures'].append(dict(source=len(doc['images']) - 1))
    below = json.loads(json.dumps(m))
    below['name'] = 'mesin_pelat'
    for holder, key in ((below['pbrMetallicRoughness'], 'baseColorTexture'), (below, 'emissiveTexture')):
        if key in holder:
            holder[key]['index'] = len(doc['textures']) - 1
    index['pelat'] = add(below)
    for name, (colour, rough) in movement.METALS.items():
        index[name] = add(dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*colour, 1.], metallicFactor=1., roughnessFactor=rough)))
    for name, picture, metal, rough in (('muka', face, 1., .36), ('dasar_muka', floor, 1., .45)):
        doc['images'].append(dict(pixels=Image.fromarray(picture)))
        doc['textures'].append(dict(source=len(doc['images']) - 1))
        index[name] = add(dict(name=f'mesin_{name}', pbrMetallicRoughness=dict(
            baseColorTexture=dict(index=len(doc['textures']) - 1), metallicFactor=metal, roughnessFactor=rough)))
    turning = {}
    for part, (centre, meshes, drive), flip in [(*q, False) for q in built.items()] + [(*q, True) for q in front.items()]:
        for material, mesh in meshes:
            if mesh.k:
                parts.setdefault(part, {}).setdefault(index[material], []).append(mesh.data(centre, flip))
        if centre:
            turning[part] = ([*movement.world([centre])[0].tolist(), 0.], drive)
    return turning


def calendar(doc, blob, parts, face):
    """Add the moon disc and the shadow on it. Returns the pivot of each turning part of the dial."""
    m = json.loads(json.dumps(doc['materials'][face]))
    table = m['pbrMetallicRoughness']['baseColorTexture']
    photo = clean_subdials(np.array(image(doc, blob, doc['textures'][table['index']]['source']).convert('RGB')))
    doc['images'].append(dict(pixels=Image.fromarray(perpetual.sky(photo))))
    doc['textures'].append(dict(source=len(doc['images']) - 1))
    m['name'] = 'bulan'
    table['index'] = len(doc['textures']) - 1
    dark = dict(name='bayangan_bulan', alphaMode='BLEND', pbrMetallicRoughness=dict(baseColorFactor=[.004, .01, .025, 1.], metallicFactor=0., roughnessFactor=1.))
    doc['materials'] += [m, dark]
    n = len(doc['materials'])
    parts[perpetual.MOON_DISC] = {n - 2: [perpetual.moon_disc()]}
    parts['dial'][n - 1] = [perpetual.shade()]
    return perpetual.pivots()


def regroup(doc, blob):
    parts, names = {}, [m['name'] for m in doc['materials']]
    layer = {name: p for _, name, _, p in primitives(doc, blob) if name in ('strap_luar', 'strap_dalam')}
    track = strap.Track(np.vstack([layer['strap_luar'][0], layer['strap_dalam'][0]]))
    for group, name, mat, p in primitives(doc, blob):
        z = p[0][p[4]].mean(1)[:, 2]
        y = p[0][p[4]].mean(1)[:, 1]
        if name == 'tutup_belakang_belakang':
            # The photo on the inner slope of the caseback shows the movement; make it plain metal
            c = p[0][p[4]]
            slope = (np.abs(c[:, :, :2]).max((1, 2)) < 1.45) & (p[1][p[4]].mean(1)[:, 2] > -.97)
            parts.setdefault(group, {}).setdefault(names.index('polished'), []).append(subset(p, slope))
            p = subset(p, ~slope)
            y = y[~slope]
        if group == 'hands':
            if 'poros' in name:
                pieces = [('hand_minute', p)]
            else:
                hour = (z < 40.9 * UNIT) | (p[0][p[4]].mean(1)[:, 0] < -.15)
                pieces = [('hand_hour', spin(subset(p, hour), -np.arctan2(66, 46.5))),
                          ('hand_minute', spin(subset(p, ~hour), np.arctan2(92, 80)))]
        elif name.startswith('jarum'):
            pieces = perpetual.hands(p, subset)
        elif name == 'muka_0_depan':
            pieces, face = [('dial', q) for q in perpetual.date_face()], mat
        elif name == 'subdial_depan':
            # The body under the date ring is open, so the moon disc can lie inside it
            c, a = p[0][p[4]].mean(1)[:, :2], perpetual.cm(perpetual.HANDS['hand_date'][0])
            pieces = [(group, subset(p, ~((np.hypot(*(c - a).T) < 50 * UNIT) & (p[1][p[4]].mean(1)[:, 2] > .9))))]
        elif group == 'strap':
            top = strap.upper(track, name, p)
            pieces = [('strap_top', subset(p, top)), ('strap_bottom', subset(p, ~top))]
            if name in ('strap_luar', 'strap_dalam'):
                pieces[1] = ('strap_bottom', strap.taper(track, pieces[1][1]))
            if name == 'strap_dalam':
                pieces += zip(('strap_top', 'strap_bottom'), strap.caps(track, layer['strap_luar'], p, p))
        elif group == 'buckle':
            pieces = [('buckle_bar' if name in strap.SWINGING else 'buckle', p)]
        else:
            pieces = [(group, p)]
        for g, q in pieces:
            if len(q[4]):
                parts.setdefault(g, {}).setdefault(mat, []).append(q)
        if name.startswith('mesin_foto'):
            del parts['movement'][mat]          # the flat picture gives way to real layers
            back = (mat, p)
        if name.startswith('mesin_dari_depan'):
            del parts['movement'][mat]
            parts.setdefault('movement', {}).setdefault(names.index('bingkai'), []).append(rim(p, .012, -.384))
    turning = mechanism(doc, blob, parts, *back) | calendar(doc, blob, parts, face)
    merged = {}
    for g, mats in parts.items():
        for mat, daftar in mats.items():
            k, faces = 0, []
            for q in daftar:
                faces.append(q[4] + k)
                k += len(q[0])
            merged.setdefault(g, []).append((mat, *[np.vstack([q[i] for q in daftar]) for i in range(4)], np.vstack(faces)))
    return merged, turning, dict(strap=track.extras())


# ---- writing ---------------------------------------------------------------------------------

def write(doc, blob, groups, turning, extras, path):
    out = dict(extensionsUsed=['KHR_materials_specular'], asset=dict(version='2.0', generator='build_web_model'), scene=0, scenes=[dict(nodes=[0])],
               nodes=[dict(name='watch', children=[], extras=extras)], meshes=[], materials=[], textures=[], images=[],
               samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)], accessors=[], bufferViews=[])
    data, mats, pics = bytearray(), {}, {}

    def view(b, target=None):
        while len(data) % 4:
            data.append(0)
        v = dict(buffer=0, byteOffset=len(data), byteLength=len(b))
        if target:
            v['target'] = target
        data.extend(b)
        out['bufferViews'].append(v)
        return len(out['bufferViews']) - 1

    def push(a, kind, comp, target, normalized=False):
        d = dict(bufferView=view(a.tobytes(), target), componentType=comp, count=len(a), type=kind)
        if normalized:
            d['normalized'] = True
        if kind == 'VEC3':
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        out['accessors'].append(d)
        return len(out['accessors']) - 1

    fixes = {}
    for m in doc['materials']:
        t = m['pbrMetallicRoughness'].get('baseColorTexture')
        if m['name'] in CLEAN and t:
            fixes[image(doc, blob, doc['textures'][t['index']]['source']).tobytes()] = CLEAN[m['name']]

    def texture(i):
        im = image(doc, blob, doc['textures'][i]['source'])
        key = im.tobytes()
        if key not in pics:
            if key in fixes:
                im = Image.fromarray(fixes[key](np.array(im.convert('RGB'))))
            b = io.BytesIO()
            im.save(b, 'PNG', compress_level=3)
            out['images'].append(dict(mimeType='image/png', bufferView=view(b.getvalue())))
            out['textures'].append(dict(source=len(out['images']) - 1, sampler=0))
            pics[key] = len(out['textures']) - 1
        return pics[key]

    def material(i):
        if i not in mats:
            m = json.loads(json.dumps(doc['materials'][i]))
            p = m['pbrMetallicRoughness']
            for holder, k in ((p, 'baseColorTexture'), (p, 'metallicRoughnessTexture'), (m, 'normalTexture'), (m, 'emissiveTexture')):
                if k in holder:
                    holder[k]['index'] = texture(holder[k]['index'])
            if m['name'] == 'kulit':
                p.update(metallicFactor=0., roughnessFactor=.9, baseColorFactor=[.6, .6, .6, 1.])
                m['extensions'] = dict(KHR_materials_specular=dict(specularFactor=.12))
            out['materials'].append(m)
            mats[i] = len(out['materials']) - 1
        return mats[i]

    for g, prims in sorted(groups.items()):
        mesh = dict(name=g, primitives=[])
        for mat, v, n, u, c, f in prims:
            n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            c = np.round(np.clip(c, 0, 1) * 255)
            c4 = (c if c.shape[1] == 4 else np.c_[c, np.full(len(c), 255)]).astype(np.uint8)
            attributes = dict(POSITION=push(v.astype(np.float32), 'VEC3', 5126, 34962), NORMAL=push(n.astype(np.float32), 'VEC3', 5126, 34962))
            textured = 'baseColorTexture' in doc['materials'][mat]['pbrMetallicRoughness']
            if textured or doc['materials'][mat]['name'] in LATHED:
                attributes['TEXCOORD_0'] = push(u.astype(np.float32), 'VEC2', 5126, 34962)
            if c4.min() < 255:
                attributes['COLOR_0'] = push(c4, 'VEC4', 5121, 34962, True)
            mesh['primitives'].append(dict(material=material(mat), indices=push(f.astype(np.uint32).reshape(-1, 1), 'SCALAR', 5125, 34963), attributes=attributes))
        out['meshes'].append(mesh)
        node = dict(name=g, mesh=len(out['meshes']) - 1)
        if g in turning or g.startswith('hand_'):
            # Compression writes its own offset into the node that holds the mesh, which would move
            # the pivot. A turning part therefore keeps its axis in a parent node of its own.
            out['nodes'].append(dict(name=f'{g}_mesh', mesh=node.pop('mesh')))
            node['children'] = [len(out['nodes']) - 1]
        if g in turning:
            node.update(translation=turning[g][0], extras=turning[g][1])
        out['nodes'].append(node)
        if g not in turning:
            out['nodes'][0]['children'].append(len(out['nodes']) - 1)
    node = {n['name']: n for n in out['nodes']}
    for name in movement_front.SHARED:          # the same wheel, seen from the dial side
        front = name.replace('gear_', 'gear_front_')
        out['nodes'].append(dict(name=f'{front}_mesh', mesh=node[f'{name}_mesh']['mesh'], scale=[1., 1., -1.], translation=[0., 0., -movement_front.SHIFT]))
        out['nodes'].append(dict(name=front, children=[len(out['nodes']) - 1], translation=turning[name][0], extras=turning[name][1]))
        turning[front] = turning[name]
    owner = node['movement']
    owner['children'] = [i for i, n in enumerate(out['nodes']) if (n['name'] in turning and n['name'] not in perpetual.PARTS) or n['name'] == 'bridge']
    node['dial']['children'] = [i for i, n in enumerate(out['nodes']) if n['name'] in perpetual.PARTS]
    out['nodes'][0]['children'].remove(next(i for i, n in enumerate(out['nodes']) if n['name'] == 'bridge'))
    while len(data) % 4:
        data.append(0)
    out['buffers'] = [dict(byteLength=len(data))]
    js = json.dumps(out).encode()
    js += b' ' * (-len(js) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(data)) + struct.pack('<I4s', len(js), b'JSON') + js
                     + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data))
    return out


if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:3])
    doc, blob = read(src)
    groups, turning, extras = regroup(doc, blob)
    out = write(doc, blob, groups, turning, extras, dst)
    print(f'{dst}: {dst.stat().st_size / 1e6:.1f} MB, {len(out["materials"])} materials, {len(out["images"])} images')
    for g, prims in sorted(groups.items()):
        v = np.vstack([p[1] for p in prims])
        print(f'  {g:13s} {sum(len(p[5]) for p in prims):6d} tris {len(prims):2d} prims  min {v.min(0).round(2)} max {v.max(0).round(2)}')
    if len(sys.argv) > 3:                       # dump cleaned textures for inspection
        d = Path(sys.argv[3])
        d.mkdir(parents=True, exist_ok=True)
        o2, b2 = read(dst)
        for i in range(len(o2['images'])):
            image(o2, b2, i).save(d / f'{i:02d}.png')
