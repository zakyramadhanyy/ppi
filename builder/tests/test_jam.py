"""Jalankan: python -m unittest discover -s builder/tests"""
import sys
import unittest
from pathlib import Path

import numpy as np
import trimesh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import buat_jam as B
from jam import cahaya as C
from jam import foto as F
from jam import geometri as G
from jam import skor


class Bentuk(unittest.TestCase):
    def test_mesh_tertutup(self):
        for m in (G.balok(G.persegi(0, 0, 10, 5), 0, 3, .5), G.cincin(B.BEZEL, [(0, 0), (0, 9), (9, 9), (9, 0)]),
                  B.roda(0, 0, 30, 40, 0)):
            self.assertTrue(m.is_watertight)
            self.assertGreater(m.volume, 0)

    def test_volume_balok(self):
        self.assertAlmostEqual(G.balok(G.persegi(0, 0, 10, 5), 0, 3).volume, 150)


class Skor(unittest.TestCase):
    def setUp(self):
        self.a = np.random.default_rng(0).integers(0, 255, (80, 80, 3), np.uint8)
        self.m = np.zeros((80, 80), bool)
        self.m[20:60, 20:60] = True

    def test_identik(self):
        self.assertEqual(skor.nilai(self.a, self.a, self.m, self.m)['total'], 1)

    def test_berbeda_jauh_lebih_rendah(self):
        self.assertLess(skor.nilai(self.a, 255 - self.a, self.m, np.roll(self.m, 20, 0))['total'], .6)


class SkorKamera(unittest.TestCase):
    def test_foto_terhadap_dirinya(self):
        from PIL import Image
        f = np.array(Image.open(B.AKAR / 'foto/jam/kanan.png').convert('RGB'))
        r = np.dstack([f, np.where(skor.siluet_foto(f, 'kanan'), 255, 0).astype(np.uint8)])
        self.assertGreater(skor.bandingkan(f, r, 'kanan')['total'], .99)
        self.assertLess(skor.bandingkan(f, np.roll(r, 40, 1), 'kanan')['total'], .8)


class Cahaya(unittest.TestCase):
    def test_warna_bolak_balik(self):
        a = np.arange(256)
        self.assertTrue(np.allclose(C.srgb(C.linear(a)), a, atol=.01))

    def test_lampu_ditemukan_dari_pantulan(self):
        # Lampu terang di atas, gelap di bawah: hasil taksiran harus menunjukkan arah yang sama
        d, _ = C._arah(24)
        d = d[d[:, 2] > 0]
        e = C.taksir([(d, np.full(len(d), .3), np.where(d[:, 1] > .3, 2., .3))])
        n = e.shape[0]
        muka = slice(int(n * 1.3), int(n * 1.7))        # arah +Z
        self.assertGreater(e[int(n * .2), muka].mean(), 4 * e[int(n * .75), muka].mean())
        self.assertGreaterEqual(e.min(), 0)


class Foto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = B.ekspor(B.rakit('foto'))
        cls.s = trimesh.load(trimesh.util.wrap_as_stream(cls.b), file_type='glb')

    def test_material_unlit_hanya_untuk_foto(self):
        import json
        n = int.from_bytes(self.b[12:16], 'little')
        for m in json.loads(self.b[20:20 + n])['materials']:
            self.assertEqual('KHR_materials_unlit' in m.get('extensions', {}), m['name'].startswith('foto_'), m['name'])

    def test_crown_hanya_foto_kanan(self):
        self.assertIn('crown_kanan', self.s.geometry)
        self.assertEqual(self.s.geometry['crown_kanan'].visual.material.name, 'foto_crown_kanan')

    def test_proyeksi_sesuai_foto(self):
        p = F.px_depan(np.array([[0, 182, 47.], [208, 0, 47.]]))
        self.assertTrue(np.allclose(p, [[376, 155], [584, 337]], atol=1))
        k, l = F.px_samping(np.array([[0, 182., 0]]), True), F.px_samping(np.array([[0, 182., 0]]), False)
        self.assertTrue(abs(k[0, 1] - 335) < 1 and abs(l[0, 1] - 335) < 1)


class Model(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = B.ekspor(B.rakit())
        cls.s = trimesh.load(trimesh.util.wrap_as_stream(cls.b), file_type='glb')

    def bagian(self, *nama):
        return [self.s.geometry[n] for n in nama if n in self.s.geometry]

    def test_glb_terbaca_dengan_ukuran_benar(self):
        b = np.vstack([g.bounds for g in self.bagian('case', 'case_depan', 'case_kanan', 'case_kiri')])
        self.assertAlmostEqual(np.ptp(b[:, 0]) * 1000, B.DIAGONAL_MM * 416 / 436, delta=.3)

    def test_crown_di_kanan_pin_di_kiri(self):
        self.assertGreater(self.s.geometry['crown_kanan'].bounds[0, 0], 0)
        self.assertLess(self.s.geometry['pin_kiri_kiri'].bounds[1, 0], 0)

    def test_dial_di_depan_mesin(self):
        self.assertGreater(self.s.geometry['bilah_dial_depan'].bounds[0, 2], self.s.geometry['mesin_foto'].bounds[1, 2])

    def test_jam_utuh(self):
        for n in ('strap_luar', 'strap_dalam', 'gesper', 'gesper_palang', 'gesper_teks', 'ekor_luar', 'cincin_strap', 'lubang', 'jarum_poros_depan', 'jahitan', 'berlian', 'crown_kanan'):
            self.assertIn(n, self.s.geometry)
        g = self.s.geometry['strap_luar']
        g = trimesh.Trimesh(g.vertices, g.faces, process=True)
        self.assertEqual(g.body_count, 1)       # satu strap menyambung, tidak terpotong
        y = g.bounds[:, 1] * 1000
        self.assertLess(y[0], -20)
        self.assertGreater(y[1], 20)

    def test_foto_samping_sejajar(self):
        p = F.px_samping(np.array([[208, 0, -19.], [208, 182, 0]]), True)
        self.assertAlmostEqual(p[0, 0], 484, delta=2)       # pusat crown di foto
        self.assertAlmostEqual(p[1, 1], 335, delta=2)       # tepi atas bezel

    def test_semua_bagian_bereaksi_cahaya(self):
        import json
        n = int.from_bytes(self.b[12:16], 'little')
        m = json.loads(self.b[20:20 + n])['materials']
        self.assertTrue(any(x['name'].startswith('lit_logam') for x in m))
        self.assertFalse([x['name'] for x in m if 'KHR_materials_unlit' in x.get('extensions', {})])

    def test_satu_kain_untuk_seluruh_strap(self):
        t = [np.array(self.s.geometry[n].visual.material.baseColorTexture) for n in ('strap_luar', 'ekor_luar', 'cincin_strap')]
        self.assertTrue(all(np.array_equal(t[0], q) for q in t[1:]))
        a = t[0].astype(float).mean(2)          # ubin mulus: beda di sambungan setara beda di dalam
        for q in (a, a.T):
            dalam = np.abs(np.diff(q, axis=0)).mean(1)
            self.assertLess(np.abs(q[0] - q[-1]).mean(), dalam.max() * 1.1)

    def test_tanpa_nilai_rusak(self):
        for n, g in self.s.geometry.items():
            self.assertTrue(np.isfinite(g.vertices).all() and np.isfinite(g.vertex_normals).all(), n)


if __name__ == '__main__':
    unittest.main()
