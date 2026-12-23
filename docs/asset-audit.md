# Audit asset (Tahap 1)

Diperiksa 22 Desember 2026. File: `output/aset/jam.glb`, dibuat oleh `builder/buat_jam.py`.

## Ringkasan

| Hal | Hasil | Batas | Status |
|---|---|---|---|
| Ukuran asli | 10,1 MB | - | - |
| Uji optimasi (meshopt, WebP 2048) | 2,9 MB, semua node tetap ada | 4 MB | Lolos |
| Segitiga | 236.280 | - | Uji di HP pada Tahap 7 |
| Mesh / material | 131 / 44 | - | Terlalu banyak, gabung per part kontrak |
| Tekstur | 43 gambar, 17 setelah duplikat dibuang | - | Perlu dirapikan |
| Skala | meter | 1 unit = 1 cm | Perlu dikali 100 |
| Orientasi | dial ke +Z, jam 12 ke +Y | sama | Lolos |
| Pusat putar jarum | pusat dial, sekitar (0; 0,2 mm) | tepat di pusat dial | Perlu digeser |
| KTX2 | `ktx` tidak terpasang | - | Pakai WebP, sesuai CLAUDE.md |

## Pemetaan ke kontrak

| Node kontrak | Asal | Catatan |
|---|---|---|
| `crystal` | `kaca_depan` | Siap |
| `bezel` | `bezel*`, `bingkai_kaca*`, `gasket*`, `berlian*` | Gabung |
| `hand_hour`, `hand_minute` | `jarum_utama`, `jarum_lume` | **Masih satu mesh, harus dipisah** |
| `hand_second` | tidak ada | Jam aslinya memang tanpa jarum detik. Tidak dibuat |
| `dial`, `indices` | `bilah_dial`, `subdial`, `muka_*`, `papan_nama`, `indeks*` | Gabung |
| `movement` | `mesin_foto`, `mesin_dari_depan` | **Dua bidang foto, bukan geometri** (file asli; di model web keduanya sudah diganti geometri) |
| `case`, `crown`, `caseback` | `case*`, `crown*`, `tutup_belakang*`, `kaca_belakang` | Gabung |
| `strap_top`, `strap_bottom` | `strap_luar`, `strap_dalam` | Satu lingkar, perlu dibelah |
| `buckle` | `gesper*` | Gabung |

## Status tiap adegan

| Adegan | Status | Alasan |
|---|---|---|
| 1 Pembuka | Bisa | |
| 2 Dial | Bisa dengan perbaikan | Pisahkan jarum jam dan menit. Tekstur tetap tajam di jarak makro |
| 3 Case | Bisa dengan perbaikan | Garis ukur ada, angkanya belum: `TODO(spec)` |
| 4 Mesin | Bisa dengan perbaikan | Mesin tajam dari belakang, buram dari depan. Puncak adegan dilihat dari belakang. Pembaruan: di model web, sisi belakang mesin kini geometri asli dan roda giginya berputar (`tools/movement.py`). Sisi depan juga geometri, tetapi bentuknya rekonstruksi (`tools/movement_front.py`) |
| 5 Di tangan | Cadangan | Tidak ada model tangan. Memakai makro strap dan buckle. Lapisan dalam strap tampak abu-abu di latar gelap, perlu digelapkan |
| 6 Penutup | Bisa dengan perbaikan | Hanya ada satu material asli. Pilihan lain belum tersedia |

## Logo dan lisensi

Atas keputusan pengguna, semua nama, lambang, nomor seri, dan cap dihapus dari model web oleh `tools/build_web_model.py`.
File asli di `assets-src/watch.glb` tidak diubah dan masih memuatnya.

Bentuk jam dan foto sumber teksturnya tetap milik Patek Philippe. Pemakaian publik atau komersial tetap memerlukan izin.

## Setelah diolah (Tahap 3)

`public/models/watch.glb`: 2,7 MB, 13 part sesuai kontrak kecuali `hand_second` (tidak ada di jam aslinya).
Bangun ulang: `tools/build_assets.sh`. Render ulang foto: `tools/capture.py details` dan `stills` saat `npm run dev` berjalan.
