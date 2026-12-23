"""Skor kemiripan foto dan render."""
import cv2
import numpy as np
from scipy.ndimage import binary_fill_holes
from skimage.color import deltaE_ciede2000, rgb2lab
from skimage.metrics import structural_similarity

# Baris foto yang dinilai. Foto samping memudar di ujung strap.
KOLOM = {'depan': (0, 750), 'kanan': (0, 790), 'kiri': (125, 924)}
BARIS = {'depan': (0, 740), 'kanan': (185, 1080), 'kiri': (185, 1080)}


def siluet_foto(f, sisi):
    a = f.astype(int)
    m = a.min(2) < 238
    if sisi == 'depan':     # buang bayangan lantai yang netral
        m[600:] &= (a[600:, :, 2] - a[600:, :, 0] > 12) | (a[600:].max(2) < 60)
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    return binary_fill_holes(lab == 1 + st[1:, 4].argmax())


def iou(a, b):
    return float((a & b).sum() / max((a | b).sum(), 1))


def nilai(f, r, mf, mr):
    """Skor dua gambar RGB sejajar dengan siluet masing-masing."""
    g = mf & mr
    if not g.any():
        return dict(siluet=0., struktur=0., warna=0., total=0.)
    ab = [cv2.cvtColor(x, cv2.COLOR_RGB2GRAY) for x in (f, r)]
    _, peta = structural_similarity(*ab, full=True, gaussian_weights=True, sigma=1.5, use_sample_covariance=False)
    dE = deltaE_ciede2000(rgb2lab(f), rgb2lab(r))[g].mean()
    s = dict(siluet=iou(mf, mr), struktur=float(np.clip(peta[g].mean(), 0, 1)), warna=float(1 - min(dE / 50, 1)))
    s['total'] = .4 * s['siluet'] + .3 * s['struktur'] + .3 * s['warna']
    return {k: round(v, 4) for k, v in s.items()}


def bandingkan(f, r, sisi):
    """Nilai render RGBA terhadap foto. Kamera render sudah sama dengan kamera foto, jadi tanpa penyejajaran."""
    y0, y1 = BARIS[sisi]
    x0, x1 = KOLOM[sisi]
    batas = np.zeros(f.shape[:2], bool)
    batas[y0:y1, x0:x1] = True
    mr = r[..., 3] > 128
    if sisi == 'depan':     # dari samping, lubang di tengah strap memang kosong
        mr = binary_fill_holes(mr)
    a = r[..., 3:] / 255.
    rgb = np.round(r[..., :3] * a + 255 * (1 - a)).astype(np.uint8)
    return nilai(f, rgb, siluet_foto(f, sisi) & batas, mr & batas)
