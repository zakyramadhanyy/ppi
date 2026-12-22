"""Foto resmi dipecah per lapisan lalu dilapiskan ke geometri (depan, belakang, kanan, kiri)."""
import copy

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

# Kamera foto depan: jarak ke pusat jam (satuan kerja) dan bidang yang skalanya tepat 1 px
JARAK, Z_ACUAN = 8000., 47.
PUSAT_DEPAN = (376., 337.)
SKALA_SAMPING, PUSAT_KANAN, PUSAT_KIRI = 1.538, (455., 615.), (461., 615.)

SISI = ('depan', 'belakang', 'kanan', 'kiri')
UKURAN = dict(depan=(750, 757), belakang=(750, 757), kanan=(924, 1295), kiri=(924, 1295))
BESAR = dict(depan=3, belakang=3, kanan=2, kiri=2)      # perbesaran kanvas terhadap foto kerja
# Letak foto kerja di dalam foto resmi: (skala, geser x, geser y), dari pencocokan titik (galat 0,6 px)
RESMI = dict(depan=(3.0892, -200.35, 295.09), belakang=(3.0892, -201.5, 295.0),
             kanan=(1.9666, 51.31, 137.36), kiri=(1.9677, 50.79, 137.11))

BUANG = {'papan_nama', 'roda_gigi', 'lambang_crown'}
# Urutan lukis dari belakang ke depan
URUTAN = ['strap', 'mesin', 'bilah', 'subdial', 'indeks', 'jarum', 'logam']
_LAPIS = dict(mesin_dari_depan='mesin', bilah_dial='bilah', subdial='subdial', indeks='indeks', indeks_lume='indeks',
              jarum='jarum', jarum_utama='jarum', jarum_lume='jarum', jarum_kecil='jarum', jarum_poros='jarum',
              strap_luar='strap', mesin_foto='mesin_belakang')
ASLI = ('strap', 'jahitan', 'gesper', 'ekor', 'cincin_strap', 'lubang', 'kaca_', 'berlian', 'salib')  # tidak dilapisi foto
DI_BALIK = ('gasket', 'tutup_belakang', 'pelat_belakang')
KOTAK_DIAL = (232, 192, 520, 478)       # piksel foto kerja
KOTAK_SAMPING = (350, 160, 580, 1090)


def lapis(nama):
    if nama.startswith('muka_'):
        return 'subdial'
    return _LAPIS.get(nama, None if nama.startswith(ASLI) else 'logam')


def px_depan(v):
    s = (JARAK - Z_ACUAN) / (JARAK - v[..., 2])
    return np.stack([PUSAT_DEPAN[0] + v[..., 0] * s, PUSAT_DEPAN[1] - v[..., 1] * s], -1)


def px_belakang(v):
    return px_depan(v * [-1, 1, -1])


def px_samping(v, kanan):
    cx, cy = PUSAT_KANAN if kanan else PUSAT_KIRI
    return np.stack([cx + (-1 if kanan else 1) * v[..., 2] * SKALA_SAMPING, cy - v[..., 1] * SKALA_SAMPING], -1)


PX = dict(depan=px_depan, belakang=px_belakang, kanan=lambda v: px_samping(v, True), kiri=lambda v: px_samping(v, False))


def baca(folder, n, alfa=False):
    """Foto resmi pada kerangka foto kerja, diperbesar BESAR kali, di atas putih; alfa: kembalikan transparansinya."""
    a = cv2.imread(str(folder / f'{n}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
    al = a[..., 3:] / 255
    a = np.dstack([a[..., 3].astype(np.uint8)] * 3) if alfa else cv2.cvtColor(np.clip(a[..., :3] * al + 255 * (1 - al), 0, 255).astype(np.uint8), cv2.COLOR_BGR2RGB)
    k, (s, x, y), (w, h) = BESAR[n], RESMI[n], UKURAN[n]
    M = np.array([[s / k, 0, x + .5 * s / k - .5], [0, s / k, y + .5 * s / k - .5]])
    return cv2.warpAffine(a, M, (w * k, h * k), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderValue=(0 if alfa else 255,) * 3)


def _lukis(label, px, nilai):
    for t in np.round((px - .5) * 16).astype(np.int32):
        cv2.fillConvexPoly(label, t, nilai, cv2.LINE_8, 4)


def _sebar(a, sah):
    """Isi lubang dengan rata-rata sekitarnya, dari lingkar kecil ke besar."""
    a, m = a.astype(np.float32), sah.astype(np.float32)
    hasil, penuh = a * m[..., None], m.copy()
    for s in (1.2, 2.5, 5, 10, 20, 40):
        q = cv2.GaussianBlur(m, (0, 0), s)
        isi = cv2.GaussianBlur(a * m[..., None], (0, 0), s) / np.maximum(q, 1e-6)[..., None]
        k = np.clip(q / .25, 0, 1) * (1 - penuh)
        hasil += isi * k[..., None]
        penuh += k
    return np.clip(hasil / np.maximum(penuh, 1e-6)[..., None], 0, 255).astype(np.uint8)


def _isi(foto, topeng, halus=False):
    """Isi piksel di luar topeng dari sekitarnya."""
    if not topeng.any():
        return foto.copy()
    if halus:       # dihitung pada ukuran sepertiga supaya cepat, lalu piksel asli dikembalikan
        h, w = topeng.shape
        t = cv2.erode(topeng.astype(np.uint8), np.ones((3, 3), np.uint8))
        a = cv2.resize(foto, (w // 3, h // 3), interpolation=cv2.INTER_AREA)
        b = cv2.resize(t.astype(np.float32), (w // 3, h // 3), interpolation=cv2.INTER_AREA) < .99
        a = cv2.resize(_sebar(a, ~b), (w, h), interpolation=cv2.INTER_CUBIC)
        lunak = cv2.GaussianBlur(t.astype(np.float32), (0, 0), .8)[..., None] * t[..., None]
        return np.clip(foto * lunak + a * (1 - lunak), 0, 255).astype(np.uint8)
    i = distance_transform_edt(~topeng, return_distances=False, return_indices=True)
    return foto[i[0], i[1]]


def _erosi(m, k):
    return cv2.erode(m.astype(np.uint8), np.ones((k, k), np.uint8)) > 0


def lapisi(data, folder, bahan, lit=False, warna=None):
    """data: nama -> (mat, v, f, normal titik, uv, normal muka). Kembalikan bentuk yang sama.

    lit: pakai material yang bereaksi terhadap cahaya. warna: foto yang sudah dipisahkan dari cahayanya (jam/cahaya.py).
    """
    asli = {n: baca(folder, n) for n in SISI}
    pakai = asli if warna is None or not lit else warna
    data = {n: d for n, d in data.items() if n not in BUANG}

    # 1. Label lapisan: piksel foto mana milik bagian mana
    arah, label = {}, {n: np.zeros(asli[n].shape[:2], np.uint8) for n in SISI}
    for n, (mat, v, f, nr, uv, fn) in data.items():
        l = lapis(n)
        dial = l not in ('logam', 'strap', None, 'mesin_belakang') or n == 'bingkai_kaca'
        dp = fn[:, 2] > (.04 if dial else .3)
        bl = (fn[:, 2] < -.3) & (not dial)
        sp = (np.abs(fn[:, 0]) > .5) & (np.abs(fn[:, 2]) < .5) & (not dial)
        if n in ('pin_engsel', 'alas_engsel'):
            sp = np.abs(fn[:, 0]) > .05
        arah[n] = np.select([sp & (fn[:, 0] > 0), sp, dp, bl], [2, 3, 1, 4], 0)
    lukis = lambda n, d, sb, tanda, nilai: _lukis(label[n], PX[n](d[1][d[2][d[5][:, sb] * tanda > .05]]) * BESAR[n], nilai)
    for n in DI_BALIK:      # logam di belakang dial ditutup lapisan dial
        if n in data:
            lukis('depan', data[n], 2, 1, URUTAN.index('logam') + 1)
    for i, l in enumerate(URUTAN, 1):
        for n, d in data.items():
            if lapis(n) == l and n not in DI_BALIK:
                lukis('depan', d, 2, 1, i)
    for i, l in enumerate(('strap', 'logam', 'mesin_belakang'), 1):
        for n, d in data.items():
            if lapis(n) == l:
                lukis('belakang', d, 2, -1, i)
    # Bingkai jendela belakang menutupi tepi mesin
    lukis('belakang', data['tutup_belakang'], 2, -1, 2)
    for n, tanda in (('kanan', 1), ('kiri', -1)):
        for i, pilih in enumerate(('strap', 'logam', 'crown'), 1):
            for m, d in data.items():
                g = 'crown' if m in ('crown', 'crown_alas') else lapis(m)
                if g == pilih and (tanda > 0 or g != 'crown'):        # crown hanya ada di kanan
                    lukis(n, d, 0, tanda, i)

    # 2. Tekstur tiap lapisan; bagian yang tertutup lapisan lain diisi ulang
    gbr = {}

    def simpan(kunci, nama, n, topeng, halus=False, kotak=None):
        k, (w, h) = BESAR[n], UKURAN[n]
        x0, y0, x1, y1 = kotak or (0, 0, w, h)
        p = np.s_[y0 * k:y1 * k, x0 * k:x1 * k]
        gbr[kunci] = (nama, Image.fromarray(_isi(pakai[n][p], topeng[p], halus)), n, (x0, y0, x1, y1))
    padat = {n: _erosi(baca(folder, n, True)[..., 0] > 250, 5) for n in SISI}
    for i, l in enumerate(URUTAN, 1):
        if l == 'strap':
            continue
        t = _erosi(label['depan'] == i, 3)
        if l == 'logam':
            t &= padat['depan']
        if l == 'mesin':        # buang tepi biru bilah yang ikut terbawa
            t = cv2.erode(t.astype(np.uint8), np.ones((3, 1), np.uint8)) > 0
        simpan(('depan', l), l, 'depan', t, l != 'logam', None if l == 'logam' else KOTAK_DIAL)
    for n in ('belakang', 'kanan', 'kiri'):
        a, k = asli[n], BESAR[n]
        produk = padat[n]
        biru = cv2.GaussianBlur(a, (0, 0), 3 * k).astype(int)
        biru = biru[..., 2] - biru[..., 0] > 8
        kotak = None if n == 'belakang' else KOTAK_SAMPING
        simpan((n, 'logam'), 'logam_' + n, n, _erosi(label[n] == 2, 3) & produk & ~biru, kotak=kotak)
        if n == 'kanan':
            simpan((n, 'crown'), 'crown_kanan', n, _erosi(label[n] == 3, 3) & produk, kotak=(400, 560, 580, 670))
        if n == 'belakang':
            simpan((n, 'mesin_belakang'), 'mesin_belakang', n, _erosi(label[n] == 3, 3), kotak=KOTAK_DIAL)
    M = {}

    def ambil(kunci, asal, v):
        nama, im, n, (x0, y0, x1, y1) = gbr[kunci]
        q = kunci + ((asal.name,) if lit else ())
        if q not in M:
            M[q] = bahan(('lit_' if lit else 'foto_') + nama, im, asal)
        px = PX[n](v)
        return M[q], np.c_[(px[:, 0] - x0) / (x1 - x0), 1 - (px[:, 1] - y0) / (y1 - y0)]

    # 3. Bagi muka tiap bagian ke foto yang menghadapnya
    hasil = {}
    for n, (mat, v, f, nr, uv, fn) in data.items():
        l = lapis(n)
        if l in (None, 'strap'):
            hasil[n] = (mat, v, f, nr, uv, fn)
            continue
        if l == 'mesin_belakang':
            hasil[n] = ambil(('belakang', l), mat, v)[:1] + (v, f, nr, ambil(('belakang', l), mat, v)[1], fn)
            continue
        for kode, akhir in ((0, ''), (1, '_depan'), (2, '_kanan'), (3, '_kiri'), (4, '_belakang')):
            g = arah[n] == kode
            if l != 'logam':
                if kode > 1:
                    continue
                g = (arah[n] == 1) == (kode == 1)
            if not g.any():
                continue
            if kode == 0:
                m, u = mat, uv
            else:
                foto = akhir[1:]
                g2 = 'crown' if foto == 'kanan' and n in ('crown', 'crown_alas') else l
                m, u = ambil((foto, g2), mat, v)
            hasil[n + akhir] = (m, v, f[g], nr, u, fn[g])

    # 4. Seluruh strap memakai satu kain, warnanya dari strap di foto depan
    k = BESAR['depan']
    dasar = np.median((warna or asli)['depan'][610 * k:700 * k, 310 * k:440 * k].reshape(-1, 3), axis=0)
    if lit or warna:    # pantulan halus dan relief kain sedikit mencerahkan
        dasar = dasar * .88
    kain = None
    for n, d in hasil.items():
        if d[0].name == 'anyaman':
            if kain is None:
                a = np.array(d[0].baseColorTexture).astype(float)
                a *= dasar / np.median(a.reshape(-1, 3), axis=0)
                kain = copy.copy(d[0])
                kain.baseColorTexture = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
            hasil[n] = (kain,) + tuple(d[1:])
    return hasil
