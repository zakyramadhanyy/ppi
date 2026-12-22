"""Penampil three.js, render lewat Chrome, dan skor kemiripan."""
import base64
import io
import json
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

from . import foto as F
from . import skor
from .tekstur import FONT, studio

ASET = Path(__file__).parent / 'aset'
SS = 2          # supersampling render


def kode_env(env):
    env = np.dstack([env, np.ones(env.shape[:2])])[::-1].astype(np.float16)     # three.js: baris pertama di bawah
    return base64.b64encode(env.tobytes()).decode()


def peta_lantai(v, kuat=.62):
    """Bayangan lantai (keterbukaan langit 0-255) jadi PNG; memudar ke tepi supaya tidak ada garis batas."""
    n = int(len(v) ** .5)
    a = 1 - v.reshape(n, n) / 255.
    a = cv2.resize(cv2.GaussianBlur(a, (0, 0), 2.2), (512, 512), interpolation=cv2.INTER_CUBIC)
    y, x = np.mgrid[-1:1:512j, -1:1:512j]
    a = np.clip(a, 0, 1) * np.clip((1 - np.hypot(x, y)) / .45, 0, 1) ** 1.5 * kuat
    b = io.BytesIO()
    Image.fromarray((a * 255).astype(np.uint8)).save(b, 'PNG')
    return base64.b64encode(b.getvalue()).decode()


def halaman(glb_foto, glb_pbr, skala, env=None, lantai=None):
    b = lambda x: base64.b64encode(x if isinstance(x, bytes) else x.encode()).decode()
    js = lambda n: (ASET / n).read_text()
    env = studio() if env is None else env
    isi = dict(THREE=b(js('three.module.min.js')), UTIL=b(js('BufferGeometryUtils.js')),
               GLTF=b(js('GLTFLoader.js').replace("'../utils/BufferGeometryUtils.js'", "'util'")), ORBIT=b(js('OrbitControls.js')),
               FOTO=b(Path(glb_foto).read_bytes()), PBR=b(Path(glb_pbr).read_bytes()), ENV=kode_env(env), LANTAI='' if lantai is None else peta_lantai(lantai), ENVN=str(env.shape[0]),
               SKALA=repr(skala), JARAK=repr(F.JARAK), ZACUAN=repr(F.Z_ACUAN), LATAR='#eceef1')
    h = (Path(__file__).parent / 'penampil.html').read_text()
    for k, v in isi.items():
        h = h.replace(f'/*{k}*/', v)
    return h


SUDUT = {
    'depan': dict(jenis='depan', w=750, h=757, cx=F.PUSAT_DEPAN[0], cy=F.PUSAT_DEPAN[1]),
    'kanan': dict(jenis='samping', kanan=True, w=924, h=1295, cx=F.PUSAT_KANAN[0], cy=F.PUSAT_KANAN[1], s=F.SKALA_SAMPING),
    'kiri': dict(jenis='samping', kanan=False, w=924, h=1295, cx=F.PUSAT_KIRI[0], cy=F.PUSAT_KIRI[1], s=F.SKALA_SAMPING),
    'belakang': dict(jenis='belakang', w=750, h=757, cx=F.PUSAT_DEPAN[0], cy=F.PUSAT_DEPAN[1]),
    'mesin': dict(jenis='bebas', mesin=True, w=550, h=550),
    'perspektif': dict(jenis='bebas', az=30, el=70, w=550, h=550),
    'gesper': dict(jenis='bebas', az=205, el=72, w=800, h=800)}


def render(html):
    """Render RGBA setiap versi dan sudut memakai Chrome yang terpasang."""
    hasil, galat = {}, []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        h = b.new_page()
        h.on('pageerror', lambda e: galat.append(str(e)))
        h.add_init_script('window.SENYAP=true')
        h.goto(Path(html).resolve().as_uri())
        try:
            h.wait_for_function('window.siap', timeout=45000)
            for v in ('foto', 'pbr'):
                for n, o in SUDUT.items():
                    if n == 'belakang':
                        continue
                    u = h.evaluate('([v,o])=>potret(v,o)', [v, dict(o, ss=SS)])
                    im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBa')
                    if o['jenis'] != 'bebas':
                        im = im.resize((o['w'], o['h']), Image.BOX)
                    hasil[v, n] = np.array(im.convert('RGBA'))
        except Exception as e:
            raise RuntimeError(f'Model gagal dirender di Chrome: {galat or e}')
        finally:
            b.close()
    if galat:
        raise RuntimeError(f'Galat di halaman preview: {galat}')
    return hasil


def _muat(im, w, h):
    im = im.copy()
    im.thumbnail((w, h), Image.LANCZOS)
    k = Image.new('RGB', (w, h), 'white')
    k.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return k


def _putih(a):
    return Image.alpha_composite(Image.new('RGBA', a.shape[1::-1], 'white'), Image.fromarray(a)).convert('RGB')


def buat(glb_foto, glb_pbr, foto, keluar, skala, env=None, lantai=None):
    html = keluar / 'preview.html'
    html.write_text(halaman(glb_foto, glb_pbr, skala, env, lantai))
    r = render(html)
    asli = {n: Image.open(foto / f'{b}.png').convert('RGB') for n, b in
            dict(depan='depan', kanan='kanan', kiri='kiri', mesin='belakang', perspektif='detail_depan').items()}
    lap = dict(target=.98, versi={})
    for v in ('foto', 'pbr'):
        s = {n: skor.bandingkan(np.array(asli[n]), r[v, n], n) for n in ('depan', 'kanan', 'kiri')}
        rata = float(np.mean([q['total'] for q in s.values()]))
        lap['versi'][v] = dict(rata_rata=round(rata, 4), status='target tercapai' if rata >= .98 else 'target belum tercapai', per_sisi=s)
    lap['catatan'] = ('Versi foto dilapisi foto yang sama dengan foto pembandingnya, jadi skornya hanya berlaku dari depan, kanan, '
                      'dan kiri. Belakang dan perspektif tidak dinilai.')
    (keluar / 'laporan.json').write_text(json.dumps(lap, indent=2, ensure_ascii=False))
    W, H = 520, 640
    k = Image.new('RGB', (W * 5, H * 3 + 60), 'white')
    d, ft = ImageDraw.Draw(k), ImageFont.truetype(FONT, 24)
    for i, n in enumerate(asli):
        q = lap['versi']
        t = f'{n}: foto {q["foto"]["per_sisi"][n]["total"]:.1%} / 3D {q["pbr"]["per_sisi"][n]["total"]:.1%}' if n in SUDUT and i < 3 else f'{n}: tidak dinilai'
        d.text((i * W + 20, 16), t, '#23262b', font=ft)
        for j, im in enumerate((asli[n], _putih(r['foto', n]), _putih(r['pbr', n]))):
            k.paste(_muat(im, W, H), (i * W, 60 + j * H))
    k.save(keluar / 'preview.png')
    (keluar / 'render').mkdir(exist_ok=True)
    for (v, n), a in r.items():
        _putih(a).save(keluar / 'render' / f'{v}_{n}.png')
    for v, q in lap['versi'].items():
        print(v, f'{q["rata_rata"]:.1%}', {n: list(x.values()) for n, x in q['per_sisi'].items()})


GAMBAR = dict(depan=(0, 90), perspektif=(32, 72), kanan=(90, 90), kiri=(-90, 90), belakang=(180, 90), gesper=(205, 68), strap=(25, 45))


def aset(glb, html, keluar, cahaya):
    """Berkas siap pakai untuk website: model, cahaya studio, bayangan lantai, dan gambar transparan."""
    (keluar / 'gambar').mkdir(parents=True, exist_ok=True)
    shutil.copyfile(glb, keluar / 'jam.glb')
    cv2.imwrite(str(keluar / 'studio.hdr'), cahaya['env'][..., ::-1].astype(np.float32))
    (keluar / 'bayangan-lantai.png').write_bytes(base64.b64decode(peta_lantai(cahaya['bayang']['lantai'])))
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
        try:
            h = b.new_page()
            h.add_init_script('window.SENYAP=true')
            h.goto(html.resolve().as_uri())
            h.wait_for_function('window.siap', timeout=45000)
            for n, (az, el) in GAMBAR.items():
                u = h.evaluate("o=>potret('pbr',o)", dict(jenis='bebas', az=az, el=el, w=1600, h=1600, ss=2))
                im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBa').resize((1600, 1600), Image.BOX)
                im.convert('RGBA').save(keluar / 'gambar' / f'{n}.webp', quality=92, method=4)
        finally:
            b.close()
    (keluar / 'BACA.md').write_text(BACA)


BACA = """# Aset jam 3D

- `jam.glb`: model utama (meter, Y ke atas, dial menghadap +Z).
- `studio.hdr`: cahaya studio. Pakai sebagai `scene.environment` supaya logamnya terlihat seperti di preview.
- `bayangan-lantai.png`: bayangan lembut untuk bidang lantai di bawah jam (pakai sebagai `alphaMap`).
- `gambar/*.webp`: render 1600 x 1600 berlatar transparan.

Three.js: `renderer.toneMapping = THREE.NoToneMapping`, tanpa lampu tambahan.

Tekstur berasal dari foto resmi Patek Philippe. Foto, nama, dan logo adalah milik Patek Philippe;
minta izin sebelum dipakai di website publik atau komersial.
"""
