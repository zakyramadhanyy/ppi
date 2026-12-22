"""Cahaya untuk versi 3D: lingkungan studio ditaksir dari foto, warna bahan dipisahkan dari cahaya, bayangan lembut dipanggang."""
import base64
import io
import time

import cv2
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from scipy.optimize import lsq_linear
from scipy.sparse import csr_matrix, eye, vstack

from . import foto as F
from .tekstur import studio

ARAH = {'depan': (0, 0, 1), 'belakang': (0, 0, -1), 'kanan': (1, 0, 0), 'kiri': (-1, 0, 0)}
PLATINUM = np.array([.80, .775, .735])      # warna dasar logam (linear)
TERBUKA = .5                                # pencahayaan render ukur, supaya sorotan tidak terpotong
# Bagian yang diberi bayangan panggang. Muka lebar dengan sedikit titik tidak ikut karena hasilnya belang.
BERBAYANG = ('strap_', 'ekor_', 'cincin_', 'jahitan', 'gesper', 'lubang')


def linear(a):
    a = np.asarray(a, float) / 255
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055) * 255


def _gambar(u):
    return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1])))


def _arah(n):
    v, u = np.mgrid[0:n, 0:2 * n]
    el, az = np.pi / 2 - (v + .5) / n * np.pi, ((u + .5) / (2 * n) - .5) * 2 * np.pi
    return np.dstack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)]).reshape(-1, 3), np.cos(el).ravel()


def taksir(contoh, n=16):
    """Cari lingkungan (n x 2n) yang pantulannya pada logam menyerupai foto.

    contoh: daftar (arah pantul, kekasaran, terang foto). Arah tanpa data kembali ke lampu studio bawaan.
    """
    R, k, y = (np.concatenate(q) for q in zip(*contoh))
    # Rata-ratakan contoh yang arah dan kekasarannya sama supaya bidang lebar tidak mendominasi
    kunci = np.c_[np.round(R * 10), np.round(k * 20)]
    _, idx, jml = np.unique(kunci, axis=0, return_inverse=True, return_counts=True)
    idx = idx.ravel()
    rata = lambda q: np.bincount(idx, q) / jml
    R = np.stack([rata(R[:, i]) for i in range(3)], 1)
    R /= np.linalg.norm(R, axis=1)[:, None]
    k, y = rata(k), rata(y)
    d, luas = _arah(n)
    H = R[:, None] + d[None]
    H /= np.linalg.norm(H, axis=2, keepdims=True) + 1e-9
    a2 = (np.maximum(k, .2) ** 4)[:, None]
    nh = np.clip((H * R[:, None]).sum(2), 0, 1)
    w = a2 / (nh ** 2 * (a2 - 1) + 1) ** 2 * np.clip(R @ d.T, 0, None) * luas
    w /= w.sum(1, keepdims=True)
    bobot = np.sqrt(np.minimum(jml, 200) / 200)[:, None]
    awal = cv2.resize(studio()[..., 1], (2 * n, n), interpolation=cv2.INTER_AREA).ravel().astype(float)
    # Halus terhadap tetangga dan dekat dengan awal
    i = np.arange(2 * n * n).reshape(n, 2 * n)
    beda = [csr_matrix((np.r_[np.ones(p.size), -np.ones(p.size)], (np.r_[:p.size, :p.size], np.r_[p.ravel(), q.ravel()])),
                       (p.size, i.size)) for p, q in ((i, np.roll(i, -1, 1)), (i[:-1], i[1:]))]
    Q = vstack([.10 * beda[0], .10 * beda[1], .05 * eye(i.size)]).toarray()
    A = np.vstack([w * bobot, Q])
    b = np.r_[(y - w @ awal) * bobot[:, 0], np.zeros(len(Q))]
    e = awal + lsq_linear(A, b, bounds=(.03 - awal, np.full(i.size, 12.)), max_iter=40, tol=1e-4).x
    sisa = lambda e: float(np.sqrt(np.average((w @ e - y) ** 2, weights=bobot[:, 0])))
    print(f'cahaya: {len(y)} arah, galat pantulan {sisa(awal):.3f} -> {sisa(e):.3f}')
    # Naikkan resolusi; tepi lampu tajam dari studio dipertahankan
    N = 256
    s = studio(N)[..., 1]
    besar = lambda q: cv2.resize(np.pad(q.reshape(n, 2 * n), ((0, 0), (2, 2)), 'wrap').astype(np.float32), None, fx=N / n, fy=N / n,
                                 interpolation=cv2.INTER_LINEAR)[:, round(2 * N / n):round(2 * N / n) + 2 * N]
    e = np.clip(s + besar(e) - besar(awal), .02, None)
    return np.dstack([e * 1.02, e, e * .97]).astype(np.float32)


def ukur(html, folder, SUDUT, siapkan_env):
    """Render model netral di kamera foto, lalu hitung lingkungan, warna bahan tanpa cahaya, dan bayangan panggang."""
    t0 = time.time()
    catat = lambda s: print(f'  [{time.time() - t0:.1f} dtk] {s}')
    asli = {n: F.baca(folder, n) for n in ARAH}
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        try:
            h = b.new_page()
            h.add_init_script('window.SENYAP=true')
            h.goto(html.resolve().as_uri())
            h.wait_for_function('window.siap', timeout=45000)
            foto = lambda n, **o: np.array(_gambar(h.evaluate('([v,o])=>potret(v,o)', ['pbr', dict(SUDUT[n], ss=F.BESAR[n], **o)])).convert('RGBA'))
            contoh = []
            for n, V in ARAH.items():
                j = np.s_[1::F.BESAR[n], 1::F.BESAR[n]]
                kecil = asli[n][j]
                nr, kl = foto(n, mode='normal')[j], foto(n, mode='kelas')[j]
                logam = (kl[..., 1] > 250) & (kl[..., 3] > 250)
                logam = cv2.erode(logam.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
                terang = linear(cv2.GaussianBlur(asli[n], (0, 0), 2)[j])
                logam &= (np.ptp(kecil.astype(int), axis=2) < 30)
                N = nr[..., :3][logam] / 127.5 - 1.
                N /= np.linalg.norm(N, axis=1)[:, None]
                V = np.array(V, float)
                contoh.append((2 * (N @ V)[:, None] * N - V, kl[..., 0][logam] / 255., (terang[logam] / PLATINUM).mean(1) / .72))
            catat('peta arah')
            env = taksir(contoh)
            catat('taksir')
            h.evaluate('e=>pasangEnv(e)', siapkan_env(env))
            bayang = h.evaluate('a=>panggang(a)', list(BERBAYANG))
            alb = {}
            catat('cahaya dan bayangan')
            for n in ARAH:
                foto_lin = linear(asli[n])
                q = [foto(n, mode='netral', nilai=x, terbuka=TERBUKA) for x in (.2, .8)]
                isi = q[0][..., 3] / 255.
                r = [linear(x[..., :3]) / TERBUKA for x in q]
                m = (r[1] - r[0]) / .6
                c = r[0] - .2 * m
                kena = (isi > .6) & (m.min(2) > .02)
                a = (foto_lin - c) / np.maximum(m, .02)
                umum = np.median((a[kena] / np.maximum(foto_lin[kena], .01))[::7], axis=0)
                a = np.where(kena[..., None], a, foto_lin * umum)
                print(f'  {n}: warna bahan terpotong {float((a[kena] > 1).any(1).mean()):.1%}')
                alb[n] = srgb(np.clip(a, .002, 1)).astype(np.uint8)
        finally:
            b.close()
    bayang = {n: np.frombuffer(base64.b64decode(x), np.uint8) for n, x in bayang.items()}
    return dict(env=env, warna=alb, bayang=bayang)
