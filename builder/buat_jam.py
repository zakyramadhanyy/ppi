"""Bangun model 3D jam: python builder/buat_jam.py"""
import argparse
import functools
import io
import tempfile
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial

from jam import tekstur as T
from jam.geometri import (balok, batang, ccw, cincin, gerigi, haluskan, ke_x,
                          lingkaran, loft, persegi, sisipkan)

AKAR = Path(__file__).resolve().parents[1]  # project root: foto/ and output/ live there
DIAGONAL_MM = 45.0              # data resmi 5840P: 45 mm diukur dari arah jam 10 ke jam 4
SKALA = DIAGONAL_MM / 436 / 1000   # satuan kerja -> meter; 436 = jarak yang sama di foto depan
gabung = trimesh.util.concatenate
potong = trimesh.boolean.difference


def cermin(m, sumbu):
    m = m.copy()
    m.vertices[:, sumbu] *= -1
    m.invert()
    return m


def empat(p):
    """Lengkapi titik kuadran kanan atas (dari atas ke kanan) jadi simetris."""
    p = np.array(p, float)
    a = np.vstack([p, p[::-1] * [1, -1], p * [-1, -1], p[::-1] * [-1, 1]])
    return ccw(a[np.linalg.norm(a - np.roll(a, 1, 0), axis=1) > 1e-6])


def material():
    w, mr = T.sikat(AKAR / 'foto/jam/depan.png')
    a, an = T.kain(AKAR / 'foto/resmi/gesper.png')
    f = lambda c: [int(255 * x) for x in c] + [255]
    P = PBRMaterial
    plat = (.80, .775, .735)
    return {
        'brushed': P(name='brushed', baseColorFactor=f(plat), baseColorTexture=w,
                     metallicRoughnessTexture=mr, metallicFactor=1., roughnessFactor=.50),
        'polished': P(name='polished', baseColorFactor=f((.86, .84, .805)), metallicFactor=1., roughnessFactor=.13),
        'bingkai': P(name='bingkai', baseColorFactor=f((.50, .485, .46)), metallicFactor=1., roughnessFactor=.24),
        'gelap': P(name='gelap', baseColorFactor=f((.12, .11, .10)), metallicFactor=1., roughnessFactor=.3),
        'hitam': P(name='hitam', baseColorFactor=f((.03, .03, .03)), metallicFactor=1., roughnessFactor=.5),
        'biru': P(name='biru', baseColorFactor=f((.016, .048, .145)), metallicFactor=.35, roughnessFactor=.34),
        'lume': P(name='lume', emissiveFactor=[.22, .22, .215], baseColorFactor=f((.90, .91, .90)), metallicFactor=0., roughnessFactor=.6),
        'putih': P(name='putih', emissiveFactor=[.2, .2, .2], baseColorFactor=f((.88, .89, .91)), metallicFactor=.1, roughnessFactor=.35),
        'roda': P(name='roda', baseColorFactor=f((.42, .405, .38)), metallicFactor=1., roughnessFactor=.32),
        'benang': P(name='benang', baseColorFactor=f((.83, .77, .68)), metallicFactor=0., roughnessFactor=.8),
        'anyaman': P(name='anyaman', baseColorTexture=a, normalTexture=an, metallicFactor=0., roughnessFactor=.85),
        'kulit': P(name='kulit', baseColorTexture=T.kulit(), metallicFactor=1., roughnessFactor=.65),
        'kulit_timbul': P(name='kulit_timbul', baseColorFactor=f((.045, .044, .042)), metallicFactor=1., roughnessFactor=.5),
        'berlian': P(name='berlian', baseColorFactor=f((.96, .97, .98)), metallicFactor=1., roughnessFactor=.04),
        'kaca': P(name='kaca', baseColorFactor=[255, 255, 255, 14], alphaMode='BLEND', metallicFactor=0., roughnessFactor=.02),
        'gambar': lambda im, met=.25, **k: P(name='gambar', baseColorTexture=im, metallicFactor=met, roughnessFactor=.4, **k),
    }


class Rakitan:
    def __init__(self):
        self.bagian = defaultdict(list)

    def tambah(self, nama, mat, *mesh):
        self.bagian[nama, mat] += mesh


OKTAGON = empat([(116, 182), (183, 115)])


def BEZEL(d):
    """Segi delapan yang disisipkan sejauh d; sudut luar sedikit melengkung, sudut dalam lurus."""
    a, b = sisipkan(OKTAGON, d)[np.argmax(OKTAGON @ [1, 3])], sisipkan(OKTAGON, d)[np.argmax(OKTAGON @ [3, 1])]
    t = np.linspace(0, 1, 9)[:, None]
    return empat(a * (1 - t) + b * t + max(0, 1 - d / 45) * 4.5 * np.sqrt(.5) * np.sin(np.pi * t))




# Lekukan engsel di sisi case, (y, z), dibaca dari foto kanan
LEKUK = np.array([(124, 23), (118, 22.8), (113.5, 17.5), (108.5, 11.5), (104, 5.5), (100.5, -1), (98, -8), (97, -14),
                  (97, -20), (98.5, -26), (101.5, -31), (106, -34), (112, -34.9), (124, -35)], float)


def case(r):
    r.tambah('bezel', 'brushed', cincin(BEZEL, [(13.8, 46.8), (45.5, 46.8), (45.5, 40), (13.8, 40)]))
    r.tambah('bezel_poles', 'polished', cincin(BEZEL, [
        (0, 13.7), (0, 35), (.8, 36.2), (13.0, 46.4), (13.8, 46.8), (14.5, 45), (45, 45), (45, 13.7)]))
    r.tambah('bingkai_kaca', 'bingkai', cincin(BEZEL, [
        (45.2, 14), (45.2, 46.6), (45.7, 48.6), (47.0, 48.6), (47.6, 45.0), (48.8, 44.8), (49, 38), (52.5, 31), (54, 31), (54, 14)]))
    r.tambah('gasket', 'hitam', cincin(BEZEL, [(6, 5), (6, 14.5), (54, 14.5), (54, 5)]))

    luar = empat([(122, 214), (123.5, 200), (128.5, 188), (139.5, 172), (152.5, 158), (171.5, 137.5), (182, 119)])
    badan = balok(luar, -36, 6, 1.6)
    yz = persegi(-213, -36, 213, 6, 20, 14)
    badan = trimesh.boolean.intersection([badan, ke_x(balok(yz, -230, 230))])
    lubang = sisipkan(BEZEL, 54)
    badan = potong([badan, balok(lubang, -60, 60)])

    telinga = empat([(150, 118), (181, 118), (190, 107.5), (198, 97.5), (205, 90), (208, 85)])
    telinga = telinga[telinga[:, 0] > 0]
    ear = balok(ccw(telinga), -35.8, 35.4, 1.4)
    ear = potong([ear, ke_x(balok(persegi(-71, -45, 71, 7.8), 198, 230)),
                  ke_x(balok(ccw(LEKUK), 140, 230)), ke_x(balok(ccw(LEKUK * [-1, 1]), 140, 230)),
                  ke_x(balok(persegi(-72, 13, 72, 14.4), 206.8, 230)),
                  balok(sisipkan(BEZEL, 1), 5, 60)])
    r.tambah('case', 'brushed', badan, ear, cermin(ear, 0))
    for s in (1, -1):
        x0, x1 = sorted((s * 190, s * 199))
        r.tambah('celah_bar', 'hitam', balok(persegi(x0, -70.9, x1, 70.9), -33, 7.7))
        x0, x1 = sorted((s * 190, s * 205))
        r.tambah('bar_samping', 'polished', balok(persegi(x0, -69.8, x1, 69.8), -.8, 6.2, .8))
        for z, q in ((-9.5, 7.6), (-25.5, 7.6)):
            b = balok(lingkaran(0, 0, q, 40), -70.4, 70.4, 1)
            b.vertices = np.c_[s * 199.5 + b.vertices[:, 0], b.vertices[:, 2], z + b.vertices[:, 1]]
            if b.volume < 0:
                b.invert()
            r.tambah('bar_samping', 'polished', b)
        # Pelat engsel poles berbentuk D dengan lubang bundar dan pin di dalamnya
        for sy in (1, -1):
            isi = balok(sisipkan(ccw(telinga), 4.5), -35, 22, .8)
            D = ke_x(balok(sisipkan(ccw(LEKUK * [sy, 1]), .7), 140, 230))
            lub = ke_x(balok(lingkaran(103 * sy, -16, 11.5, 64), 176, 230))
            pelat = potong([trimesh.boolean.intersection([isi, D]), lub])
            pin = balok(lingkaran(182, 16, 6.5, 40), 90, 117, .5)
            pin.vertices = np.c_[pin.vertices[:, 0], sy * pin.vertices[:, 2], -pin.vertices[:, 1]]
            if pin.volume < 0:
                pin.invert()
            alas = ke_x(balok(lingkaran(103 * sy, -16, 11.4, 48), 172, 176.4))
            for nama, mat, m in (('pelat_engsel', 'polished', pelat), ('pin_engsel', 'polished', pin), ('alas_engsel', 'hitam', alas)):
                r.tambah(nama, mat, m if s > 0 else cermin(m, 0))
    p = ke_x(cincin(lingkaran(0, -15.6, 9.5, 48), [(0, 200), (0, 208.6), (2, 209.2), (3, 208), (3, 200)]))
    q = ke_x(balok(lingkaran(0, -15.6, 5, 32), 200, 208.8, 1.2))
    r.tambah('pin_kiri', 'polished', cermin(gabung([p, q]), 0))

    # Sekrup lug, tegak lurus terhadap sisi lug
    for sx in (1, -1):
        for sy in (1, -1):
            for y, z, q in ((198, -20, 5.2), (143.5, -13, 8)):
                if y < 150 and sx > 0 > sy:
                    continue        # tidak ada di foto kanan
                x, n = (124.0, (.99, .14)) if y > 150 else (162.0, (.735, .678))
                s = gabung([cincin(lingkaran(0, 0, q, 40), [(0, -3), (0, .9), (.9, 1.3), (1.8, .6), (1.8, -3)]),
                            balok(lingkaran(0, 0, q * .62, 6), -3, .7, .4)])
                n = np.array([n[0], n[1], 0]) / np.hypot(*n)
                M = np.eye(4)
                M[:3, :3] = np.c_[np.cross([0, 0, 1.], n), [0, 0, 1.], n]
                if np.linalg.det(M[:3, :3]) < 0:
                    M[:3, 0] *= -1
                M[:3, 3] = [x, y, z]
                s.apply_transform(M)
                if sx < 0:
                    s = cermin(s, 0)
                if sy < 0:
                    s = cermin(s, 1)
                r.tambah('sekrup', 'polished', s)

    # Berlian baguette di sisi bawah bezel, arah jam 6
    def ke_y(m):
        m.vertices = np.c_[m.vertices[:, 0], -m.vertices[:, 2], m.vertices[:, 1]]
        if m.volume < 0:
            m.invert()
        return m
    r.tambah('berlian_bingkai', 'polished', ke_y(cincin(persegi(-11.5, 19.5, 11.5, 30.5, .8), [(0, 180), (0, 182.6), (1.8, 182.6), (1.8, 180)])))
    r.tambah('berlian_dasar', 'gelap', ke_y(balok(persegi(-9.8, 21.2, 9.8, 28.8), 180, 182.15)))
    r.tambah('berlian', 'berlian', ke_y(loft([np.c_[persegi(-9.6 + e, 21.4 + e, 9.6 - e, 28.6 - e, .01, 1), np.full(4, q)]
                                             for e, q in ((0, 182.1), (.9, 182.9), (1.9, 183.3))],
                                            (persegi(-9.6, 21.4, 9.6, 28.6, .01, 1), persegi(-7.7, 23.3, 7.7, 26.7, .01, 1)))))

    # Tutup belakang
    r.tambah('tutup_belakang', 'brushed', cincin(lambda d: BEZEL(19 + d), [
        (0, -34), (0, -41), (2.5, -43.5), (21, -43.5), (23, -49), (32, -49), (39, -40), (39, -34)]))

    # Crown: alas, badan berlekuk, kubah poles, dan salib fleur-de-lis
    r.tambah('crown_alas', 'gelap', ke_x(balok(lingkaran(0, -19, 29.5), 203.5, 206, .6)),
             ke_x(balok(lingkaran(0, -19, 15), 190, 203)))
    t = np.linspace(0, 2 * np.pi, 20 * 12, endpoint=False)
    c = (28.4 - 1.7 * np.abs(np.sin(10 * t)) ** 1.6)[:, None] * np.c_[np.cos(t), np.sin(t)]
    bulat = 26.2 * np.c_[np.cos(t), np.sin(t)]
    b, lv = [], []
    for u, q, x in ((0, .95, 206), (0, 1, 207.5), (0, 1, 215.5), (0, .975, 217), (.6, .965, 217.8), (1, .97, 218), (1, .93, 218.9),
                    (1, .8, 220.2), (1, .6, 221.3), (1, .35, 222), (1, .1, 222.3)):
        b.append((c * (1 - u) + bulat * u) * q + [0, -19])
        lv.append(x)
    r.tambah('crown', 'polished', ke_x(loft([np.c_[q, np.full(len(q), x)] for q, x in zip(b, lv)], (b[0], b[-1]))))
    r.tambah('lambang_crown', 'bingkai', *[ke_x(m) for m in salib(0, -19, 1.0, 219.5, 223.4)])


def salib(cx, cy, k, z0, z1):
    """Salib Calatrava dari helai-helai kelopak."""
    def helai(x, y, p, l, a):
        t = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        q = np.c_[p * np.cos(t), l * np.sin(t) * np.abs(np.sin(t)) ** .35]
        c, s = np.cos(a), np.sin(a)
        return q @ np.array([[c, s], [-s, c]]) + [x, y]
    m = []
    for i in range(4):
        a = i * np.pi / 2
        R = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
        bentuk = [helai(12.6, 0, 3.0, 1.5, 0), helai(9.4, 2.5, 2.5, 1.15, 2.2), helai(9.4, -2.5, 2.5, 1.15, -2.2),
                  helai(7.0, 1.5, 2.4, .8, .35), helai(7.0, -1.5, 2.4, .8, -.35), helai(5.4, 0, 6.2, .75, 0),
                  helai(6.1, 6.1, 3.2, 1.25, np.pi / 4)]
        for q in bentuk:
            m.append(balok(ccw((q @ R) * k + [cx, cy]), z0, z1, .35 * k, 2))
    return m


def kaca(r):
    r.tambah('kaca_depan', 'kaca', balok(sisipkan(BEZEL, 49.2), 45.5, 48.8, 1.2))
    r.tambah('kaca_belakang', 'kaca', balok(sisipkan(BEZEL, 51), -48.6, -45, 1.2))


def dial(r, M):
    from shapely.geometry import Polygon, box
    from shapely.ops import unary_union
    dalam = sisipkan(BEZEL, 51)
    pg = Polygon(dalam)
    pusat = [((-72, 1), 42, T.subdial_hari()), ((73, 1), 42, T.subdial_bulan()), ((.5, -69.5), 55, T.subdial_tanggal())]
    nama = []
    for k in range(-8, 9):
        y = -.3 - 14.6 * k
        b = pg.intersection(box(-140, y - 3.7, 140, y + 3.7))
        if k in (-5, -4, -3):       # menyatu dengan alas teks di bawah
            nama.append(b)
            continue
        r.tambah('bilah_dial', 'biru', balok(np.array(b.exterior.coords)[:-1], 29.5, 33, .5, 2))
    b = unary_union(nama + [box(-45.5, 60.5, 45, 71), box(-19.5, 46.5, 20, 57)])
    r.tambah('bilah_dial', 'biru', balok(np.array(b.exterior.coords)[:-1], 29.5, 33, .4, 2))
    r.tambah('papan_nama', M['gambar'](T.papan_nama(), .1, alphaMode='BLEND', emissiveFactor=[.3, .3, .3]), bidang(-45, 41, 45, 75, 33.25))
    for (x, y), q, im in pusat:
        r.tambah('subdial', 'biru', balok(lingkaran(x, y, q), 29.5, 34.3, .6))
        r.tambah('muka_%d' % x, M['gambar'](im, emissiveTexture=im, emissiveFactor=[.15] * 3), cakram(x, y, q - .5, 34.4))

    def indeks(p):
        p = ccw(np.array(p, float))
        r.tambah('indeks', 'bingkai', balok(p, 32, 37.5, 1.1, 2))
        r.tambah('indeks_lume', 'lume', balok(sisipkan(p, 3), 37, 37.9))
    q = lambda *a: [(x - 376, 337 - y) for x, y in a]
    for p in (q((298, 212), (311.5, 212), (333, 252), (320, 252)),
              q((252, 258), (291, 281), (291, 293.5), (252, 270.5)),
              q((252, 398), (291, 379), (291, 390.5), (252, 410)),
              q((299, 461), (312, 461), (326, 432), (317, 423)),
              q((251, 330.5), (260, 330.5), (260, 342), (251, 342))):
        indeks(p)
        indeks([(-x, y) for x, y in p])
    indeks(q((364, 212), (375.8, 212), (375.8, 252), (364, 252)))
    indeks(q((377, 212), (388.8, 212), (388.8, 252), (377, 252)))

    def jarum(ujung, z, lebar):
        p = np.array([0, 2.])
        d = (np.array(ujung) - p) / np.linalg.norm(np.array(ujung) - p)
        r.tambah('jarum_utama', 'bingkai', balok(ccw(batang(p, p + d * 24, 4.5)), z, z + 2.2, .5, 2),
                 balok(ccw(batang(p + d * 25, np.array(ujung) - d * lebar / 2, lebar)), z, z + 2.6, .9, 2))
        r.tambah('jarum_lume', 'lume',
                 balok(ccw(batang(p + d * 26, np.array(ujung) - d * lebar / 2, lebar - 4.6)), z + 1, z + 2.9))
    jarum((-66, 48.5), 38.3, 11)
    jarum((92, 82), 41.2, 10)
    r.tambah('jarum_poros', 'bingkai', balok(lingkaran(0, 2, 11.5), 38.2, 44.0, 1.6), balok(lingkaran(0, 2, 3.4, 32), 43, 44.8, .7))
    for (x, y), daftar in (((-72, 1), ((-98, 23), (-63, -19))), ((73, 1), ((101, 20), (65, -20))),
                           ((.5, -69.5), ((-23, -112), (6.5, -58)))):
        for i, u in enumerate(daftar):
            r.tambah('jarum_kecil', 'putih', balok(ccw(batang((x, y), u, 3.2, 1.8)), 35 + i, 35.9 + i))
        r.tambah('jarum_kecil', 'putih', balok(lingkaran(x, y, 8.6), 34.6, 37.5, .8))
        r.tambah('jarum', 'polished', balok(lingkaran(x, y, 2.7, 32), 37, 38.2, .5))


def cakram(x, y, r, z):
    p = lingkaran(x, y, r, 128)
    m = trimesh.Trimesh(np.c_[np.vstack([[x, y], p]), np.full(129, z)],
                        [[0, i + 1, (i + 1) % 128 + 1] for i in range(128)], process=False)
    m.metadata['kotak'] = (x - r, y - r, x + r, y + r)
    return m


def bidang(x0, y0, x1, y1, z, balik=False):
    m = trimesh.Trimesh([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2], [0, 2, 3]], process=False)
    m.metadata['kotak'] = (x0, y0, x1, y1)
    if balik:
        m.invert()
        m.metadata['kotak'] = (x1, y0, x0, y1)
    return m


def mesin(r, M):
    p = ccw(sisipkan(BEZEL, 54))
    for nama, arah, z in (('mesin_foto', -1, -37), ('mesin_dari_depan', 1, -20)):
        m = loft([np.c_[p, np.full(len(p), q)] for q in (z - .2, z)], (p, p))
        m.update_faces(m.face_normals[:, 2] * arah > .9)
        r.tambah(nama, 'roda', m)
    # Roda gigi untuk kedalaman di balik bilah (susunan perkiraan)
    for x, y, q, g, z in ((-60, 70, 34, 60, 6), (-20, 88, 20, 36, 12), (48, 66, 30, 54, 2), (92, 60, 17, 30, 10),
                          (-95, -48, 20, 36, 8), (-50, -82, 27, 48, 0), (62, -72, 30, 52, 6), (98, -45, 16, 28, 12),
                          (0, 8, 36, 64, -4)):
        r.tambah('roda_gigi', 'roda', roda(x, y, q, g, z))


def roda(x, y, q, g, z):
    c = balok(gerigi(x, y, q, g, 1.8), z, z + 2)
    lub = []
    for k in range(4):
        a = np.linspace(k * np.pi / 2 + .16, (k + 1) * np.pi / 2 - .16, 12)
        p = np.vstack([np.c_[np.cos(a), np.sin(a)] * (q - 6), np.c_[np.cos(a[::-1]), np.sin(a[::-1])] * q * .28])
        lub.append(balok(ccw(p + [x, y]), z - 2, z + 4))
    return potong([c] + lub)


def halus(p, n):
    """Interpolasi spline sepanjang panjang busur."""
    from scipy.interpolate import CubicSpline
    p = np.array(p, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    f = CubicSpline(s, p)
    t = np.linspace(0, s[-1], n)
    d = f(t, 1)
    return t, f(t), d / np.linalg.norm(d, axis=1)[:, None]


def gesper(r, s, p, nrm, hw, th, di, lembar):
    """Gesper lipat dan ujung strap bertumpuk, meniru gesper Cubitus.

    Koordinat lokal (x, t, n): t sepanjang strap dari palang ke arah ujung strap, n menjauhi pergelangan.
    """
    c0 = s[np.where(p[:, 1] < -400, np.abs(p[:, 0] + 105), 1e9).argmin()]
    alas = float(di(c0, th))                    # setengah tebal strap bawah
    TEBAL, UJUNG, RUNCING = 17., 392., 165.
    atas_strap = alas + TEBAL                   # permukaan ujung strap di dekat palang

    def naik(t):
        x = np.clip((np.asarray(t, float) + 95) / 75, 0, 1)
        return (alas + TEBAL / 2) * x * x * (3 - 2 * x)

    def tempat(q):
        """(x, t, n) -> koordinat jam."""
        a = c0 - q[:, 1]
        pp = np.c_[np.interp(a, s, p[:, 0]), np.interp(a, s, p[:, 1])]
        nn = np.c_[np.interp(a, s, nrm[:, 0]), np.interp(a, s, nrm[:, 1])]
        nn /= np.linalg.norm(nn, axis=1)[:, None]
        return np.c_[q[:, 0], pp + nn * q[:, 2:]]

    def pasang(nama, mat, m, lengkung=0., rapat=26, cembung=0.):
        """Haluskan jaring, lengkungkan mengikuti strap, lalu tambahkan."""
        v, f = trimesh.remesh.subdivide_to_size(m.vertices, m.faces, rapat, max_iter=20)
        v = v.copy()
        v[:, 2] += lengkung * (1 - (v[:, 0] / 112) ** 2)
        if cembung:
            v[:, 2] += np.where(v[:, 2] > n0 + 6, cembung * (1 - (v[:, 1] / 29) ** 2), 0)
        m = trimesh.Trimesh(tempat(v), f, process=True)
        if m.volume < 0:
            m.invert()
        r.tambah(nama, mat, m)

    def sumbu_x(poli, x0, x1, b=0.):
        """Ekstrusi poligon (t, n) sepanjang X."""
        m = balok(ccw(poli), x0, x1, b)
        m.vertices = m.vertices[:, [2, 0, 1]]
        return m

    # Ujung strap: menyatu dengan strap di bawah palang, lalu menumpuk di atasnya
    def lancip(t):
        """Lebar relatif ujung strap: lengkung yang bertemu di satu titik."""
        x = np.clip((UJUNG - np.asarray(t, float)) / RUNCING, 0, 1)
        return (1 - (1 - x) ** 2.1) ** .8
    t = np.r_[np.linspace(-110, UJUNG - RUNCING, 70), UJUNG - RUNCING * (1 - np.linspace(0, 1, 61)[1:]) ** 1.5][::-1]
    a = c0 - t
    pp, nn = np.c_[np.interp(a, s, p[:, 0]), np.interp(a, s, p[:, 1])], np.c_[np.interp(a, s, nrm[:, 0]), np.interp(a, s, nrm[:, 1])]
    sisa = UJUNG - t
    lembar('ekor', a, pp + nn * naik(t)[:, None], nn, np.maximum((np.interp(a, s, hw) - .6) * lancip(t), .4),
           np.minimum(np.interp(a, s, th), TEBAL / 2) * np.sqrt(np.clip(sisa / 5, 0, 1)))

    # Bingkai U: palang dengan bahu miring dan dua lengan
    n0 = atas_strap + .5
    kanan = [(74, -27), (102, -15), (113, 4), (113, 26), (94, 26)]
    pasang('gesper', 'polished', balok(ccw(kanan + [(-x, y) for x, y in kanan[::-1]]), n0, n0 + 7.5, 2.2), 6, 13)
    pasang('gesper_palang', 'polished', balok(persegi(-73, -29, 73, 29, 3), n0 + 1, n0 + 11, 3.5, 5), 7, 12, 4.5)
    lengan = [(8, n0 - 3), (8, n0 + 7), (40, n0 + 6), (75, n0), (104, n0 - 10), (124, n0 - 16), (131, n0 - 23), (128, n0 - 31),
              (116, n0 - 34), (100, n0 - 29), (70, n0 - 17), (40, n0 - 7)]
    for d in (1, -1):
        x = sorted((d * 94.5, d * 113))
        pasang('gesper', 'polished', sumbu_x(lengan, *x, 2.5))
        x = sorted((d * 111, d * 127))
        pasang('gesper_tombol', 'polished', sumbu_x(lingkaran(117, n0 - 23, 8.6, 40), *x, 1.6))
        x = sorted((d * 88, d * 96))
        pasang('gesper_tombol', 'polished', sumbu_x(lingkaran(117, n0 - 23, 9.5, 40), *x, 1))

    # Tulisan timbul-tenggelam di palang; bagian atas huruf menjauhi lengan, seperti aslinya
    X, Y = np.meshgrid(np.linspace(-64, 64, 40), np.linspace(-12, 12, 8))
    X, Y = X.ravel(), Y.ravel()
    q = np.c_[X, Y, n0 + 11.4 + 7 * (1 - (X / 112) ** 2) + 4.5 * (1 - (Y / 29) ** 2)]
    k = (np.arange(7)[:, None] * 40 + np.arange(39)).ravel()
    m = trimesh.Trimesh(tempat(q), np.vstack([np.c_[k, k + 1, k + 41], np.c_[k, k + 41, k + 40]]), process=False)
    if m.face_normals[0] @ np.r_[0, di(c0, nrm)] < 0:
        m.invert()
    m.metadata['uv'] = np.c_[(X + 64) / 128, .5 - Y / 24]
    r.tambah('gesper_teks', PBRMaterial(name='gesper_teks', baseColorTexture=T.teks_gesper(), metallicFactor=.6,
                                        roughnessFactor=.35, alphaMode='BLEND'), m)

    # Dua cincin kain pengikat
    CINCIN = (206., 262.)
    for c in CINCIN:
        w = float(di(c0 - c, hw)) + 4.5
        ring = persegi(-w, -alas - 4, w, atas_strap + 4.5, 9, 8)
        ring = np.vstack([[0, -alas - 4], ring, [0, -alas - 4]])     # sambungan di sisi pergelangan
        busur = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
        halus_n = np.linspace(0, busur[-1], 140)
        ring = np.c_[np.interp(halus_n, busur, ring[:, 0]), np.interp(halus_n, busur, ring[:, 1])]
        pusat = np.array([0, (atas_strap + .5) / 2])
        tt = np.r_[np.array([-21, -20.4, -19, -10, 0, 10, 19, 20.4, 21]), [21, -21]]
        ciut = np.r_[[2.2, .7, 0, 0, 0, 0, 0, .7, 2.2], [4, 4]]
        V, uv = [], []
        for y, e in zip(tt, ciut):
            arah = np.sign(ring - pusat) * np.minimum(1, np.abs(ring - pusat) / [w - 9, 8])
            g = ring - arah * e
            V.append(np.c_[g[:, 0], np.full(140, c + y), g[:, 1]])
            uv.append(T.uv_kain(halus_n, c + y - e))
        K, N = len(tt), 140
        f = np.vstack([np.vstack([np.c_[i * N + np.arange(N - 1), i * N + np.arange(1, N), (i + 1) % K * N + np.arange(1, N)],
                                  np.c_[i * N + np.arange(N - 1), (i + 1) % K * N + np.arange(1, N), (i + 1) % K * N + np.arange(N - 1)]])
                       for i in range(K)])
        m = trimesh.Trimesh(tempat(np.vstack(V)), f, process=False)
        if m.volume < 0:
            m.invert()
        m.metadata['uv'] = np.vstack(uv)
        r.tambah('cincin_strap', 'anyaman', m)

    # Lubang penyetel
    def muka(t):
        """Tinggi permukaan luar strap di posisi t."""
        return float(max(di(c0 - t, th), naik(t) + min(di(c0 - t, th), TEBAL / 2))) if t < UJUNG else float(di(c0 - t, th))
    for t0 in (-306, -226, -146, 72, 152):
        n = muka(t0)
        pasang('lubang', 'hitam', balok(lingkaran(0, t0, 8.6, 40), n - 2, n + .35))
        pasang('lubang_tepi', 'anyaman', cincin(lingkaran(0, t0, 10.6, 40), [(0, n - 2), (0, n + .15), (.9, n + .6), (2, n + .4), (2, n - 2)]))

    # Bilah lipat di sisi pergelangan
    b = -alas - 1
    pasang('gesper_bilah', 'brushed', balok(persegi(-47, -165, 47, 165, 10), b - 5, b, 1.4))
    pasang('gesper_bilah', 'brushed', balok(persegi(-36, -150, 36, 120, 8), b - 9.5, b - 4.6, 1.4))
    for t0 in (-163, 163):
        pasang('gesper_tombol', 'polished', sumbu_x(lingkaran(t0, b - 4, 5.5, 32), -50, 50, 1))

    # Jahitan: benang pilin dua, panjang 25 dengan jarak ulang 34
    def jahit(A, B):
        a, b_ = tempat(np.array([A, B], float))
        pj = np.linalg.norm(b_ - a)
        z, q = np.linspace(0, 1, 14), np.linspace(0, 2 * np.pi, 7)[:-1]
        ujung = np.sqrt(np.clip(1 - np.abs(2 * z - 1) ** 7, .08, 1))
        helai = []
        for k0 in (0, np.pi):
            fi = 2 * np.pi * 1.15 * z + k0
            x = (.75 * ujung * np.cos(fi))[:, None] + (1.75 * ujung)[:, None] * np.cos(q)
            y = (.75 * ujung * np.sin(fi))[:, None] + (1.75 * ujung)[:, None] * np.sin(q)
            helai.append(np.c_[x.ravel(), y.ravel(), np.repeat(z * pj, 6)])
        i, k = np.mgrid[0:13, 0:6].reshape(2, -1)
        k2 = (k + 1) % 6
        f = np.vstack([np.c_[i * 6 + k, i * 6 + k2, i * 6 + 6 + k2], np.c_[i * 6 + k, i * 6 + 6 + k2, i * 6 + 6 + k]])
        v = np.vstack(helai)
        m = trimesh.Trimesh(v, np.vstack([f, f + len(helai[0])]), process=False)
        m.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], b_ - a))
        m.apply_translation(a)
        m.metadata['uv'] = np.zeros((len(v), 2))
        r.tambah('jahitan', 'benang', m)
    ULANG, PANJANG, TEPI = 34., 29., 19.
    lebar = lambda t: float(di(c0 - t, hw))
    th_ = lambda t: float(di(c0 - t, th))
    for t0 in np.arange(c0 - s[-1] + 62, c0 - 80, ULANG):
        t1 = t0 + PANJANG
        for d in (1, -1):
            a, b_ = d * (lebar(t0) - TEPI - .9), d * (lebar(t1) - TEPI + .9)
            if t1 < -110 or t0 > UJUNG:                         # muka luar strap bawah
                jahit((a, t0, th_(t0) * .97), (b_, t1, th_(t1) * .97))
            if not -190 < t0 < 175:                             # muka dalam
                jahit((a, t0, -th_(t0) * .97), (b_, t1, -th_(t1) * .97))
    # Jahitan ujung strap mengikuti garis tepi yang meruncing
    tt = np.linspace(-120, UJUNG, 900)
    x = np.array([lebar(q) for q in tt]) * lancip(tt)
    gx, gt = np.gradient(x), np.gradient(tt)
    n_ = np.hypot(gx, gt)
    X, Y = x - TEPI * gt / n_, tt + TEPI * gx / n_
    X, Y = X[X > 0], Y[X > 0]
    b_ = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]
    for q in np.arange(4, b_[-1] - 9, ULANG):
        (x0, x1), (y0, y1) = (np.interp([q, min(q + PANJANG, b_[-1])], b_, w) for w in (X, Y))
        if -48 < y0 < 8 or any(abs((y0 + y1) / 2 - c) < 33 for c in CINCIN):
            continue
        for d in (1, -1):
            jahit((d * x0, y0, muka(y0) - .3), (d * x1, y1, muka(y1) - .3))

    # Salib timbul di kulit bagian dalam, dekat lug bawah
    t0 = c0 - s[-1] + 150
    for m in salib(0, 0, 2.1, 0, 1):
        m.vertices[:, 1] += t0
        m.vertices[:, 2] = -th_(t0) - .55 * m.vertices[:, 2] * -1 - .55
        m.vertices = tempat(m.vertices)
        if m.volume < 0:
            m.invert()
        r.tambah('salib_kulit', 'kulit_timbul', m)


def strap(r):
    """Strap utuh: dari lug atas melingkar ke belakang sampai lug bawah, bertemu di gesper."""
    jalur = [(203, -16), (219, -36), (244, -64), (263, -87), (283, -112), (298, -140), (305, -172), (306, -210), (301, -255),
             (287, -305), (261, -360), (222, -412), (170, -457), (105, -491), (35, -511), (-40, -521), (-115, -521),
             (-190, -512), (-256, -491), (-312, -459), (-355, -418), (-382, -370), (-392, -320), (-385, -274),
             (-364, -236), (-344, -204), (-322, -174), (-302, -144), (-283, -114), (-263, -89), (-244, -64), (-219, -36), (-203, -16)]
    s, p, d = halus(jalur, 260)
    L = s[-1]
    nrm = np.c_[d[:, 1], -d[:, 0]]
    nrm *= np.sign(nrm[5, 0])           # menjauhi pergelangan
    u = np.minimum(s, L - s)            # jarak ke lug terdekat
    p = p + nrm * np.interp(u, [0, 25, 160, 420, 700], [.5, .2, .2, 3, 3.5])[:, None]
    hw = np.where(s < L / 2, np.interp(u, [0, 30, 75, 130, 200, 420, 700], [120, 121, 118, 111, 104, 96, 90]),
                  np.interp(u, [0, 30, 75, 130, 200, 420, 700], [121, 122, 120, 115, 109, 97, 90]))
    th = np.interp(u, [0, 25, 160, 420, 700], [24, 37, 36, 24, 19]) / 2 * np.sqrt(np.clip(u / 5, 0, 1))
    def lembar(akhiran, s, p, nrm, hw, th, nx=40):
        """Satu lapis strap: anyaman di luar, pelapis hitam di dalam."""
        for nama, mat, t in (('luar', 'anyaman', np.linspace(np.pi + .3, -.3, nx)),
                             ('dalam', 'kulit', np.linspace(np.pi + .3, 2 * np.pi - .3, nx))):
            # Titik profil dibagi rata menurut panjang busur, bukan sudut
            tt = np.linspace(t[0], t[-1], 4000)
            px = np.sign(np.cos(tt)) * np.abs(np.cos(tt)) ** .18 * 108
            py = np.sign(np.sin(tt)) * np.abs(np.sin(tt)) ** .38 * 17
            bs = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]
            t = np.interp(np.linspace(0, bs[-1], nx), bs, tt)
            cx, cy = np.cos(t), np.sin(t)
            V, uv = [], []
            for i in range(len(s)):
                x = np.sign(cx) * np.abs(cx) ** .18 * hw[i]
                o = np.sign(cy) * np.abs(cy) ** .38 * th[i]
                V.append(np.c_[x, p[i] + np.outer(o, nrm[i])])
                w = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(o)))]
                uv.append(T.uv_kain(w - w[-1] / 2, s[i]))
            k = np.arange(nx - 1)
            f = np.vstack([np.vstack([np.c_[i * nx + k, i * nx + k + 1, (i + 1) * nx + k + 1],
                                      np.c_[i * nx + k, (i + 1) * nx + k + 1, (i + 1) * nx + k]]) for i in range(len(s) - 1)])
            m = trimesh.Trimesh(np.vstack(V), f, process=False)
            q = len(s) // 2
            if m.face_normals[q * 2 * (nx - 1) + nx // 2] @ np.r_[0, nrm[q]] * (1 if mat == 'anyaman' else -1) < 0:
                m.invert()
            m.metadata['uv'] = np.vstack(uv)
            r.tambah(f'{akhiran}_{nama}', mat, m)

    lembar('strap', s, p, nrm, hw, th)
    di = lambda a, q: np.interp(a, s, q) if q.ndim == 1 else np.array([np.interp(a, s, q[:, k]) for k in (0, 1)])
    gesper(r, s, p, nrm, hw, th, di, lembar)

    # Penghubung strap berpoles
    pr = np.array([(187, 7), (202, 4.6), (212, -.5), (220, -7.5), (227, -16), (232, -25), (234, -33),
                   (229, -37), (210, -30), (187, -22)], float)
    for sy in (1, -1):
        q = pr * [1, 1]
        if sy < 0:
            q[:, 0] = -(187 + (q[:, 0] - 187) * 1.12)
        t = balok(ccw(q), -60, 60, 5, 4)
        r.tambah('penghubung', 'polished', ke_x(t))
        # Pelat pengait di sisi belakang, dengan sekrup
        k = np.array([(193, -33), (195, -37.5), (207, -45.5), (223, -59), (227, -55), (210, -39)], float) * [sy, 1]
        r.tambah('pelat_belakang', 'brushed', ke_x(balok(ccw(k), -59, 59, .8)))
        n = np.array([0, -15 * sy, -19]) / np.hypot(15, 19)
        A = np.eye(4)
        A[:3, :3] = np.c_[[1, 0, 0], np.cross(n, [1, 0, 0]), n]
        A[:3, 3] = [0, 214 * sy, -51]
        r.tambah('sekrup', 'polished', balok(lingkaran(0, 0, 6, 32), -2, .9, .4).apply_transform(A))
        r.tambah('alur_sekrup', 'hitam', balok(persegi(-5.4, -.7, 5.4, .7), -1, 1.0).apply_transform(A))
        for sx in (1, -1):
            for y, z, q, x in ((222.5, -44, 4, 118), (198, -20, 2.6, 125.4)):
                a = ke_x(cincin(lingkaran(y * sy, z, q, 32), [(0, x - 9), (0, x + 1.2), (1, x + 1.6), (1.6, x + .8), (1.6, x - 9)]))
                b = ke_x(balok(lingkaran(y * sy, z, q * .55, 20), x - 9, x + 1))
                r.tambah('pin_strap', 'polished', a if sx > 0 else cermin(a, 0))
                r.tambah('alur_sekrup', 'hitam', b if sx > 0 else cermin(b, 0))


def uv_kotak(v, fn):
    """Proyeksi planar menurut arah muka; serat mengikuti sumbu Y."""
    a = np.abs(fn).argmax(1)
    u = np.where(a == 0, v[:, 2], v[:, 0])
    w = np.where(a == 1, v[:, 2], v[:, 1])
    return np.c_[u, w] / 170


KASAR = dict(brushed=.38, polished=.16, bingkai=.24, gelap=.35)


def bahan_foto(nama, im, asal):
    """Material untuk bagian berlapis foto. lit_* dan tajam_* memantulkan cahaya, foto_* tidak."""
    P = PBRMaterial
    if nama.startswith('foto_'):
        return P(name=nama, baseColorTexture=im, metallicFactor=0., roughnessFactor=1.)
    l = nama.split('_')[1]
    if l in ('logam', 'crown'):
        return P(name=f'{nama}_{asal.name}', baseColorTexture=im, metallicFactor=1., roughnessFactor=KASAR.get(asal.name, .4))
    met, kasar, nyala = dict(mesin=(1., .4, .8), bilah=(1., .35, 0), subdial=(1., .35, 0), muka=(1., .45, .2),
                             papan=(1., .5, .6)).get(l, (1., .3, .3))
    k = dict(alphaMode='BLEND') if im.mode == 'RGBA' else {}
    if nyala:
        k.update(emissiveTexture=im, emissiveFactor=[nyala] * 3)
    return P(name=f'{nama}_{asal.name}', baseColorTexture=im, metallicFactor=met, roughnessFactor=kasar, **k)


@functools.lru_cache(1)
def susun():
    """Geometri dan material asal: nama -> [material, titik, muka, normal titik, uv, normal muka]."""
    M, r = material(), Rakitan()
    case(r), kaca(r), dial(r, M), mesin(r, M), strap(r)
    data = {}
    for (nama, mat), daftar in r.bagian.items():
        if not daftar:
            continue
        if nama in data:
            raise ValueError(f'Nama bagian dipakai dua kali: {nama}')
        V, F, N, U, K, n = [], [], [], [], [], 0
        for m in daftar:
            if isinstance(m, tuple):
                _, v, f, nr, uv = m
                fn = nr[f].mean(1)
            elif 'uv' in m.metadata:
                v, f, nr, uv, fn = m.vertices, m.faces, m.vertex_normals, m.metadata['uv'], m.face_normals
            else:
                v, f, nr, fn = haluskan(m)
                if 'kotak' in m.metadata:
                    a, b, c, d = m.metadata['kotak']
                    uv = np.c_[(v[:, 0] - a) / (c - a), (v[:, 1] - b) / (d - b)]
                else:
                    uv = uv_kotak(v, fn)
                fn = fn[::3]
            V.append(v), F.append(f + n), N.append(nr), U.append(uv), K.append(fn)
            n += len(v)
        data[nama] = [M[mat] if isinstance(mat, str) else mat] + [np.vstack(q) for q in (V, F, N, U, K)]
    return data


def rakit(versi='pbr', cahaya=None):
    """versi 'pbr': bereaksi terhadap cahaya; cahaya = hasil jam.cahaya.ukur. versi 'foto': warna foto apa adanya."""
    from jam.foto import lapisi
    data = lapisi(susun(), AKAR / 'foto/resmi', bahan_foto, versi == 'pbr', cahaya and cahaya['warna'])
    adegan = trimesh.Scene()
    for nama, (mat, v, f, nr, uv, _) in data.items():
        # Gabungkan titik kembar agar file ringan
        q = np.c_[np.round(v, 4), np.round(nr, 3), np.round(uv, 6)][f.ravel()]
        _, i, balik = np.unique(q, axis=0, return_index=True, return_inverse=True)
        i = f.ravel()[i]
        g = trimesh.Trimesh(v[i] * SKALA, balik.reshape(-1, 3), vertex_normals=nr[i], process=False)
        g.visual = trimesh.visual.TextureVisuals(uv=uv[i], material=mat)
        b = cahaya and cahaya['bayang'].get(nama)
        if b is not None:
            assert len(b) == len(g.vertices), nama
            g.visual.vertex_attributes['color'] = np.c_[np.repeat(b[:, None], 3, 1), np.full(len(b), 255)].astype(np.uint8)
        adegan.add_geometry(g, node_name=nama, geom_name=nama)
    return adegan


def ekspor(adegan):
    """GLB dengan tekstur JPEG; material foto_* ditandai unlit supaya warnanya tidak berubah oleh cahaya."""
    jpeg = {}
    for g in adegan.geometry.values():
        m = g.visual.material
        for k in ('baseColorTexture', 'metallicRoughnessTexture', 'normalTexture', 'emissiveTexture'):
            im = getattr(m, k)
            if im is None or im.mode == 'RGBA' or im.format == 'JPEG':
                continue
            if id(im) not in jpeg:
                b = io.BytesIO()
                im.convert('RGB').save(b, 'JPEG', quality=90, subsampling=0)
                jpeg[id(im)] = (im, Image.open(b))
            setattr(m, k, jpeg[id(im)][1])

    def unlit(pohon):
        for m in pohon.get('materials', []):
            if m.get('name', '').startswith('foto_'):
                m.setdefault('extensions', {})['KHR_materials_unlit'] = {}
                pohon['extensionsUsed'] = sorted({*pohon.get('extensionsUsed', []), 'KHR_materials_unlit'})
    return trimesh.exchange.gltf.export_glb(adegan, include_normals=True, tree_postprocessor=unlit)


def _tulis(tugas):
    versi, berkas, cahaya = tugas
    t = time.time()
    s = rakit(versi, cahaya)
    berkas.write_bytes(ekspor(s))
    return f'{berkas}  {berkas.stat().st_size / 1e6:.1f} MB  {sum(len(g.faces) for g in s.geometry.values()):,} segitiga  {time.time() - t:.1f} dtk'


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--output', type=Path, default=AKAR / 'output/jam')
    ap.add_argument('--tanpa-preview', action='store_true')
    a = ap.parse_args()
    a.output.mkdir(parents=True, exist_ok=True)
    foto, pbr = a.output / 'produk_foto.glb', a.output / 'produk.glb'
    from jam import cahaya, pratinjau
    with ProcessPoolExecutor(2) as ex, tempfile.TemporaryDirectory() as td:
        mentah, html = Path(td) / 'mentah.glb', Path(td) / 'ukur.html'
        tugas = ex.submit(_tulis, ('pbr', mentah, None))
        tugas.result()
        html.write_text(pratinjau.halaman(mentah, mentah, SKALA))
        c = cahaya.ukur(html, AKAR / 'foto/resmi', pratinjau.SUDUT, pratinjau.kode_env)
        print(*ex.map(_tulis, (('foto', foto, c), ('pbr', pbr, c))), sep='\n')
    if not a.tanpa_preview:
        pratinjau.buat(foto, pbr, AKAR / 'foto/jam', a.output, SKALA, c['env'], c['bayang']['lantai'])
        pratinjau.aset(pbr, a.output / 'preview.html', a.output.parent / 'aset', c)


if __name__ == '__main__':
    main()
