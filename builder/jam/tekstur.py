"""Tekstur: digambar ulang untuk dial, diambil dari foto untuk mesin."""
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter

FONT = '/System/Library/Fonts/HelveticaNeue.ttc'
BIRU = (27, 52, 98)


def _font(px, tebal=0):
    try:
        return ImageFont.truetype(FONT, int(px), index=tebal)
    except OSError:
        return ImageFont.load_default(int(px))


def _baca(foto, kotak):
    x0, y0, x1, y1 = kotak
    return cv2.cvtColor(cv2.imread(str(foto))[y0:y1, x0:x1, :3], cv2.COLOR_BGR2RGB).reshape(-1, 3).astype(float)


def sikat(foto, n=1024, seed=1):
    """Logam brushed; kontras goresan diukur dari bezel pada foto depan."""
    r = np.random.default_rng(seed)
    a = np.zeros((n, n))
    for panjang, bobot in ((2.5, 1.0), (9, .8), (40, .35)):
        f = np.fft.fft(r.normal(size=(n, n)), axis=0)
        k = np.abs(np.fft.fftfreq(n)) * n
        q = np.real(np.fft.ifft(f * np.exp(-(k / panjang) ** 2)[:, None], axis=0))
        a += bobot * q / q.std()
    a = gaussian_filter(a, (0, .7), mode='wrap')
    a /= a.std()
    p = _baca(foto, (290, 172, 460, 192)).mean(1).reshape(20, 170)
    kontras = float(np.clip((p - gaussian_filter(p, 6)).std() / p.mean(), .015, .06))
    w = np.clip(.93 + kontras * a, 0, 1)
    warna = (np.dstack([w] * 3) * 255).astype(np.uint8)
    kasar = np.clip(.80 + .09 * a, 0, 1)
    mr = np.dstack([np.zeros((n, n)), kasar, np.ones((n, n))]) * 255
    return Image.fromarray(warna), Image.fromarray(mr.astype(np.uint8))


BENANG, ULANG = 8.8, 16         # lebar satu benang (satuan kerja) dan jumlah benang per ubin


def uv_kain(x, s):
    """UV kain; benang miring 45 derajat terhadap strap. x melintang, s sepanjang strap."""
    k = 2 ** .5 * BENANG * ULANG
    return np.c_[(np.asarray(x) + s) / k, (np.asarray(x) - s) / k]


def kain(foto, px=64):
    """Ubin kain mulus dari ujung strap di foto gesper.

    Kisi benang dilacak dari fase dua gelombangnya, jadi perspektif foto ikut diluruskan.
    """
    a = cv2.cvtColor(cv2.imread(str(foto)), cv2.COLOR_BGR2RGB)[330:900, 1050:1720].astype(np.float32)
    h, w = a.shape[:2]
    g = a.mean(2)
    g = (g - cv2.GaussianBlur(g, (0, 0), 14))
    g /= np.sqrt(cv2.GaussianBlur(g * g, (0, 0), 20)) + 2
    g = np.clip(g, -2, 2)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    # Fase dicocokkan dengan bidang lengkung sederhana di sekitar tengah ujung strap (bebas lubang dan jahitan)
    pusat, kisi = np.array([395, 312.]), []
    p, q = (x - pusat[0]) / 200, (y - pusat[1]) / 200
    basis = np.stack([np.ones_like(p), p, q, p * p, p * q, q * q, p ** 3, p * p * q, p * q * q, q ** 3], -1)
    for fx, fy in ((.0474, -.0093), (.0054, .0464)):
        koef = np.zeros(10, np.float32)
        koef[1], koef[2] = fx * 200, fy * 200
        for lebar, jumlah in ((45, 3), (75, 3), (110, 6), (140, 10), (140, 10)):
            z = g * np.exp(-2j * np.pi * (basis @ koef))
            z = cv2.GaussianBlur(z.real, (0, 0), 12) + 1j * cv2.GaussianBlur(z.imag, (0, 0), 12)
            dekat = np.hypot(x - pusat[0], y - pusat[1]) < lebar
            b = np.abs(z)[dekat]
            acuan = np.angle(z[int(pusat[1]), int(pusat[0])])
            sisa = (np.angle(z[dekat] * np.exp(-1j * acuan)) + acuan) / (2 * np.pi)
            koef[:jumlah] += np.linalg.lstsq(basis[dekat][:, :jumlah] * b[:, None], sisa * b, rcond=None)[0].astype(np.float32)
        kisi.append(basis @ koef)
    U, V = kisi
    # Jahitan krem dan tepi strap tidak ikut
    bersih = ((a[..., 0] < 105) & (a[..., 2] - a[..., 0] > 12)).astype(np.uint8)
    bersih = cv2.erode(cv2.morphologyEx(bersih, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), np.ones((9, 9), np.uint8)).astype(np.float32)
    lembut = lambda z: cv2.GaussianBlur(z * bersih.reshape(h, w, *[1] * (z.ndim - 2)), (0, 0), 24)
    warna = a / (lembut(a) / np.maximum(cv2.GaussianBlur(bersih, (0, 0), 24), .02)[..., None] + 1)
    terang = warna.mean(2, keepdims=True)
    warna = np.dstack([(terang + .25 * (warna - terang)).astype(np.float32), bersih])

    def petak(cx, cy, n):
        """Ambil n x n benang di sekitar titik foto (cx, cy); awal benang bulat dan genap."""
        u0, v0 = round(float(U[cy, cx])) - n // 2, round(float(V[cy, cx])) - n // 2
        u0 += (u0 + v0) % 2
        gu, gv = np.meshgrid(u0 + (np.arange(n * px) + .5) / px, v0 + (np.arange(n * px) + .5) / px)
        X, Y = np.full(gu.shape, float(cx)), np.full(gu.shape, float(cy))
        for _ in range(8):
            q = [cv2.remap(k.astype(np.float32), X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LINEAR,
                           borderMode=cv2.BORDER_REPLICATE) for k in (U, V)]
            du, dv = gu - q[0], gv - q[1]
            X, Y = X + J[0, 0] * du + J[0, 1] * dv, Y + J[1, 0] * du + J[1, 1] * dv
        return cv2.remap(warna, X.astype(np.float32), Y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    n, m = 4, 1                     # 16 petak kecil, saling tindih satu benang
    N = ULANG * px
    # Kandidat: titik di antara dua baris jahitan yang seluruh petaknya bersih
    calon, J = [], np.linalg.inv([[.0474, -.0093], [.0054, .0464]])
    for a_ in range(-14, 15):
        for b_ in range(-14, 15):
            cx, cy = np.round(pusat + J @ [a_, b_]).astype(int)
            if 90 < cx < w - 90 and 90 < cy < h - 90:
                q = petak(cx, cy, n + m)[::8, ::8, 3]
                if q.min() > .99:
                    calon.append((cx, cy))
    calon = np.array(calon)
    if len(calon) < 8:
        raise ValueError('Foto gesper tidak punya cukup kain bersih')
    pilih = [int(np.hypot(*(calon - pusat).T).argmin())]       # sebar sejauh mungkin supaya tidak tampak berulang
    while len(pilih) < 16:
        jauh = np.min([np.hypot(*(calon - calon[k]).T) for k in pilih], axis=0)
        pilih.append(int(jauh.argmax()))
    jumlah, bobot = np.zeros((N, N, 3)), np.zeros((N, N, 1))
    r = np.clip((np.arange((n + m) * px) + .5) / (m * px), 0, 1)
    r = np.minimum(r, r[::-1])
    r = r * r * (3 - 2 * r)
    r = np.outer(r, r)[..., None]
    for k, i in enumerate(np.random.default_rng(4).permutation(pilih)):
        iy, ix = np.ogrid[:(n + m) * px, :(n + m) * px]
        iy, ix = (iy + (k // 4) * n * px) % N, (ix + (k % 4) * n * px) % N
        jumlah[iy, ix] += petak(*calon[i], n + m)[..., :3] * r
        bobot[iy, ix] += r
    c = jumlah / bobot
    besar = cv2.GaussianBlur(np.pad(c, ((N // 2,) * 2, (N // 2,) * 2, (0, 0)), 'wrap'), (0, 0), 1.6 * px)[N // 2:-N // 2, N // 2:-N // 2]
    c = c / besar
    c = np.clip(1 + (c - 1) * 1.15, .25, 1.9)
    im = Image.fromarray(np.clip(c * 120, 0, 255).astype(np.uint8))
    return im, relief(im, 5, 2.2, 20)


def kulit(n=256, seed=3):
    r = np.random.default_rng(seed)
    a = gaussian_filter(r.normal(size=(n, n)), 2, mode='wrap')
    c = np.clip(27 + 5 * a / a.std(), 0, 255)
    return Image.fromarray(np.dstack([c, c, c * 1.08]).clip(0, 255).astype(np.uint8))


class Kanvas:
    """Kanvas dial; koordinat relatif pusat subdial, Y ke atas."""

    def __init__(self, r, n=1024):
        self.n, self.s = n, n / (2 * r)
        self.im = Image.new('RGB', (n, n), BIRU)
        self.d = ImageDraw.Draw(self.im)

    def p(self, x, y):
        return self.n / 2 + x * self.s, self.n / 2 - y * self.s

    def cakram(self, x, y, r, isi=None, garis=None, tebal=1):
        a, b = self.p(x, y)
        q = r * self.s
        self.d.ellipse([a - q, b - q, a + q, b + q], fill=isi, outline=garis, width=tebal)

    def teks(self, t, x, y, tinggi, putar=0, warna=(238, 240, 244), rapat=.84):
        f = _font(tinggi * self.s * 1.38)
        l, a, r, b = f.getbbox(t)
        g = Image.new('L', (r - l + 8, b - a + 8))
        ImageDraw.Draw(g).text((4 - l, 4 - a), t, 255, font=f)
        g = g.resize((max(1, int(g.width * rapat)), g.height), Image.LANCZOS)
        g = g.rotate(putar, Image.BICUBIC, expand=True)
        px, py = self.p(x, y)
        self.im.paste(warna, (int(px - g.width / 2), int(py - g.height / 2)), g)

    def lengkung(self, t, sudut, r, tinggi, lebar=.80):
        """Teks melingkar; paruh bawah dibalik agar tetap terbaca."""
        balik = 90 < sudut % 360 < 270
        f = _font(tinggi * self.s * 1.38)
        w = [f.getlength(c) / self.s * lebar for c in t]
        pos = np.cumsum(w) - np.array(w) / 2 - sum(w) / 2
        for c, q in zip(t, pos):
            a = sudut + (-1 if balik else 1) * np.degrees(q / r)
            th = np.radians(a)
            self.teks(c, r * np.sin(th), r * np.cos(th), tinggi, -a + (180 if balik else 0), rapat=lebar * .95)

    def guilloche(self, r0, r1, langkah=0.55):
        for q in np.arange(r0, r1, langkah):
            self.cakram(0, 0, q, garis=tuple(int(c * 1.13) for c in BIRU), tebal=1)


def subdial_hari():
    k = Kanvas(42)
    k.guilloche(0, 41)
    for i, h in enumerate(('SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT')):
        k.lengkung(h, i * 360 / 7, 31.6, 12, .68)
        a = np.radians((i + .5) * 360 / 7)
        k.cakram(32 * np.sin(a), 32 * np.cos(a), 1.0, (238, 240, 244))
    k.cakram(0, 0, 23.5, garis=(16, 38, 80), tebal=5)
    for t, x, y in (('12', 0, 14.5), ('18', 16, -1), ('24', 0, -17), ('6', -15.5, -1)):
        k.teks(t, x, y, 10.2)
    return k.im


def subdial_bulan():
    k = Kanvas(42)
    k.guilloche(0, 41)
    for i, h in enumerate(('JAN', 'MAR', 'MAY', 'JUL', 'SEP', 'NOV')):
        k.lengkung(h, i * 60, 31.6, 12, .84)
        a = np.radians(i * 60 + 30)
        k.cakram(32 * np.sin(a), 32 * np.cos(a), 1.0, (238, 240, 244))
    k.cakram(0, 0, 23.5, garis=(16, 38, 80), tebal=5)
    a, b = k.p(-23, 0), k.p(23, 0)
    k.d.line([a, b], fill=(16, 38, 80), width=3)
    k.d.line([k.p(0, 23), k.p(0, -23)], fill=(16, 38, 80), width=3)
    for t, x, y in (('1', 11, 11), ('2', 10.5, -12), ('3', -11.5, -12), ('4', -12, 11)):
        k.teks(t, x, y, 10.2)
    return k.im


def subdial_tanggal():
    k = Kanvas(55, 1280)
    k.guilloche(39, 54)
    for t in range(1, 32):
        a = (t % 31) * 360 / 31
        th = np.radians(a)
        if t == 1:
            k.d.line([k.p(q * np.sin(th), q * np.cos(th)) for q in (41, 51)], fill=(196, 44, 44), width=16)
        elif t % 2:
            k.lengkung(str(t), a, 46.3, 12.2, .74)
        else:
            k.cakram(46.5 * np.sin(th), 46.5 * np.cos(th), 0.95, (238, 240, 244))
    r = np.random.default_rng(11)
    k.cakram(0, 0, 38, (19, 40, 80), (40, 66, 116), 4)

    def bintang(cx, cy, rad, n):
        sudah = []
        for _ in range(n * 6):
            q, a = rad * np.sqrt(r.uniform()), r.uniform(0, 2 * np.pi)
            s = r.choice([.7, 1.1, 2.0], p=[.35, .3, .35])
            x, y = cx + q * np.cos(a), cy + q * np.sin(a)
            if len(sudah) >= n or any(np.hypot(x - u, y - v) < 4.2 for u, v in sudah):
                continue
            sudah.append((x, y))
            t = np.arange(10) * np.pi / 5
            e = np.where(np.arange(10) % 2, s * .45, s)
            k.d.polygon([k.p(x + u * np.sin(v), y + u * np.cos(v)) for u, v in zip(e, t)], fill=(225, 230, 240))
    bintang(0, 0, 34, 55)
    n = int(2 * 14.5 * k.s)
    g = cv2.GaussianBlur(r.normal(size=(n, n)).astype(np.float32), (0, 0), n / 14)
    yy, xx = np.mgrid[0:n, 0:n] / n
    g = 180 + 22 * g / g.std() + 40 * (.5 - xx) + 25 * (yy - .5)
    for _ in range(26):
        a, b, q = r.uniform(.05, .95), r.uniform(.05, .95), r.uniform(.02, .07)
        w = np.hypot(xx - a, yy - b) / q
        g += 26 * np.exp(-((w - 1) / .25) ** 2) - 20 * np.exp(-(w / .8) ** 4)
    g = np.clip(g, 80, 238).astype(np.uint8)
    bulan = Image.fromarray(np.dstack([g, g, np.clip(g * 1.02, 0, 255).astype(np.uint8)]))
    m = Image.new('L', (n, n))
    ImageDraw.Draw(m).ellipse([0, 0, n - 1, n - 1], fill=255)
    x, y = k.p(-25, -6)
    k.im.paste(bulan, (int(x - n / 2), int(y - n / 2)), m)
    k.cakram(0, 14, 27.5, (28, 58, 110), (12, 28, 62), 4)
    bintang(0, 15, 24, 28)
    k.teks('SWISS', 0, 11, 3.0)
    return k.im


def teks_gesper():
    """Ukiran CUBITUS: huruf gelap dengan kilau tipis di tepi bawah."""
    W, H = 1504, 282
    m = Image.new('L', (W, H))
    try:
        f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Bodoni 72.ttc', 285)
    except OSError:
        f = _font(230)
    d = ImageDraw.Draw(m)
    lebar = [f.getlength(c) + 26 for c in 'CUBITUS']
    x = (W - sum(lebar)) / 2
    for c, w in zip('CUBITUS', lebar):
        d.text((x, H / 2), c, 255, font=f, anchor='lm')
        x += w
    a = np.array(m).astype(float) / 255
    dalam = gaussian_filter(a, 7)
    kilau = np.clip(np.roll(a, 7, 0) - a, 0, 1)
    tepi = np.clip(a - np.roll(a, 9, 0), 0, 1)
    c = 150 - 95 * tepi - 30 * (1 - dalam) * a
    c = np.where(kilau > .3, 250, c)
    alfa = np.clip(a * (.55 + .45 * tepi) + kilau * .9, 0, 1) * 255
    c = np.clip(c, 0, 255)
    return Image.fromarray(np.dstack([c, c * .98, c * .95, alfa]).astype(np.uint8))


def papan_nama():
    """Hanya huruf, latar transparan. Bidang 90 x 34 satuan."""
    s = 18
    m = Image.new('L', (90 * s, 34 * s))
    for t, y, lebar, tinggi in (('PATEK PHILIPPE', 9.7, 83.5, 9.2), ('GENEVE', 23.7, 31.5, 7.0)):
        f = _font(260)
        g = Image.new('L', f.getbbox(t)[2:])
        ImageDraw.Draw(g).text((0, 0), t, 255, font=f)
        g = g.crop(g.getbbox()).resize((int(lebar * s), int(tinggi * s)), Image.LANCZOS)
        m.paste(g, (45 * s - g.width // 2, int(y * s) - g.height // 2))
    im = Image.new('RGBA', m.size, (242, 244, 248, 0))
    im.putalpha(m)
    return im


def relief(im, kuat=2.2, halus=1.2, lebar=9):
    """Peta normal dari terang-gelap; ubin tetap mulus."""
    p = 64
    h = cv2.cvtColor(np.pad(np.array(im), ((p, p), (p, p), (0, 0)), 'wrap'), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    h = cv2.GaussianBlur(h, (0, 0), halus) - cv2.GaussianBlur(h, (0, 0), lebar)
    gx, gy = (cv2.Sobel(h, cv2.CV_32F, *d, ksize=3) * kuat for d in ((1, 0), (0, 1)))
    v = np.dstack([-gx, gy, np.ones_like(h)])[p:-p, p:-p]
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return Image.fromarray(((v * .5 + .5) * 255).astype(np.uint8))


def studio(n=256):
    """Pencahayaan studio equirect (float32 RGB) untuk pantulan logam."""
    v, u = np.mgrid[0:n, 0:2 * n]
    el = np.pi / 2 - (v + .5) / n * np.pi
    az = ((u + .5) / (2 * n) - .5) * 2 * np.pi
    d = np.dstack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)])

    def lampu(arah, kuat, lebar):
        a = np.degrees(np.arccos(np.clip(d @ (np.array(arah, float) / np.linalg.norm(arah)), -1, 1)))
        return kuat / (1 + np.exp((a - lebar) / 3.5))
    e = np.full((n, 2 * n), .34)
    for s in (1, -1):
        e += lampu((0, 0, s), .30, 24) + lampu((s, 0, 0), .36, 26)
        e += lampu((0, s, 0), .52 if s > 0 else .36, 24)
        e += lampu((-s, s, 0), .85, 17) - lampu((s, s, 0), .22, 17)
        e += lampu((0, .62, s), 1.5, 11) - lampu((0, -.55, s), .26, 13)
        e += lampu((s, .55, 0), .7, 10) - lampu((s, -.5, 0), .5, 9)
    e = np.clip(e, .05, None) * 1.55
    return np.dstack([e * 1.02, e, e * .97]).astype(np.float32)
