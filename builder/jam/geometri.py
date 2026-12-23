"""Pembentuk mesh dasar. Satuan: piksel foto depan."""
import mapbox_earcut as earcut
import numpy as np
import trimesh


def ccw(p):
    p = np.asarray(p, float)
    a = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    return p if a > 0 else p[::-1]


def sisipkan(p, d):
    """Geser semua tepi poligon CCW ke dalam sejauh d (mitre). `p` boleh berupa fungsi d -> titik."""
    if callable(p):
        return p(d)
    p = np.asarray(p, float)
    e1 = p - np.roll(p, 1, 0)
    e2 = np.roll(p, -1, 0) - p
    n1 = np.c_[-e1[:, 1], e1[:, 0]] / np.linalg.norm(e1, axis=1)[:, None]
    n2 = np.c_[-e2[:, 1], e2[:, 0]] / np.linalg.norm(e2, axis=1)[:, None]
    return p + d * (n1 + n2) / (1 + np.sum(n1 * n2, 1))[:, None]


def _tutup(p):
    return earcut.triangulate_float64(p, np.array([len(p)], np.uint32)).reshape(-1, 3)


def loft(cincin, tutup=None, melingkar=False):
    """Sambung cincin titik (K, N, 3). `tutup` = poligon 2D untuk kedua ujung."""
    c = np.asarray(cincin, float)
    k, n = c.shape[:2]
    f = []
    j = np.arange(n)
    j2 = (j + 1) % n
    for i in range(k if melingkar else k - 1):
        a, b = i * n, ((i + 1) % k) * n
        f += [np.c_[a + j, a + j2, b + j2], np.c_[a + j, b + j2, b + j]]
    if tutup is not None:
        t0, t1 = _tutup(tutup[0]), _tutup(tutup[1])
        f += [t0[:, ::-1], t1 + (k - 1) * n]
    m = trimesh.Trimesh(c.reshape(-1, 3), np.vstack(f), process=False)
    if m.volume < 0:
        m.invert()
    return m


def balok(poli, z0, z1, b=0.0, langkah=3):
    """Ekstrusi poligon sepanjang Z dengan tepi membulat berjari-jari b."""
    p = ccw(poli)
    if b <= 0:
        tingkat = [(0, z0), (0, z1)]
    else:
        t = np.linspace(0, np.pi / 2, langkah + 1)
        tingkat = [(b * (1 - np.sin(x)), z0 + b * (1 - np.cos(x))) for x in t]
        tingkat += [(b * (1 - np.cos(x)), z1 - b * (1 - np.sin(x))) for x in t]
    r = [sisipkan(p, d) for d, _ in tingkat]
    c = [np.c_[q, np.full(len(q), z)] for q, (_, z) in zip(r, tingkat)]
    return loft(c, (r[0], r[-1]))


def cincin(poli, profil):
    """Sapu profil tertutup [(sisipan, z)] mengelilingi poligon."""
    p = poli if callable(poli) else ccw(poli)
    c = [np.c_[q, np.full(len(q), z)] for q, z in ((sisipkan(p, d), z) for d, z in profil)]
    return loft(c, melingkar=True)


def lingkaran(cx, cy, r, n=96):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[cx + r * np.cos(t), cy + r * np.sin(t)]


def gerigi(cx, cy, r, gigi, tinggi):
    t = np.linspace(0, 2 * np.pi, gigi * 8, endpoint=False)
    rr = r - tinggi * (0.5 - 0.5 * np.tanh(3 * np.cos(gigi * t)))
    return np.c_[cx + rr * np.cos(t), cy + rr * np.sin(t)]


def persegi(x0, y0, x1, y1, r=0, n=6):
    if r <= 0:
        return np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)
    q = []
    for cx, cy, a in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0),
                      (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        t = np.radians(np.linspace(a, a + 90, n))
        q.append(np.c_[cx + r * np.cos(t), cy + r * np.sin(t)])
    return np.vstack(q)


def batang(p0, p1, w0, w1=None, bulat=6):
    """Poligon jarum dari p0 ke p1 dengan ujung membulat."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    w1 = w0 if w1 is None else w1
    a = np.arctan2(*(p1 - p0)[::-1])
    t = np.linspace(-np.pi / 2, np.pi / 2, bulat)
    u = p1 + w1 / 2 * np.c_[np.cos(a + t), np.sin(a + t)]
    v = p0 - w0 / 2 * np.c_[np.cos(a + t), np.sin(a + t)]
    return np.vstack([u, v])


def ke_x(m):
    """Petakan mesh (y, z, x) ke (x, y, z): ekstrusi jadi sepanjang X."""
    m = m.copy()
    m.vertices = m.vertices[:, [2, 0, 1]]
    return m


def haluskan(m, sudut=32):
    """Pecah segitiga dan hitung normal per sudut agar tepi tajam tetap tajam."""
    m = trimesh.Trimesh(m.vertices, m.faces, process=True)
    m.update_faces(m.nondegenerate_faces())
    fn, luas = m.face_normals, m.area_faces
    batas = np.cos(np.radians(sudut))
    sudut_f = m.faces.reshape(-1)
    fi = np.repeat(np.arange(len(m.faces)), 3)
    urut = np.argsort(sudut_f, kind='stable')
    awal = np.searchsorted(sudut_f[urut], np.arange(len(m.vertices) + 1))
    nor = np.empty((len(sudut_f), 3))
    for v in range(len(m.vertices)):
        s = urut[awal[v]:awal[v + 1]]
        g = fn[fi[s]]
        w = (g @ g.T > batas) * luas[fi[s]]
        nor[s] = w @ g
    nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-12)[:, None]
    return m.vertices[sudut_f], np.arange(len(sudut_f)).reshape(-1, 3), nor, np.repeat(fn, 3, 0)
