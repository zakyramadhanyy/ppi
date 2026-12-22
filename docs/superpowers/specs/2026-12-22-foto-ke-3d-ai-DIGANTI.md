# Spesifikasi: Foto Produk ke Model 3D

Tanggal: 22 Desember 2026
Status: DIGANTI oleh 2026-12-22-jam-3d-python-design.md

## 1. Tujuan

Script Python yang mengubah 4 foto satu produk (depan, belakang, kiri, kanan) menjadi file GLB, lengkap dengan preview dan skor kemiripan terhadap foto asli.

**Target:** skor rata-rata 4 sisi minimal 98%. Ini target, bukan jaminan. Skor selalu dilaporkan apa adanya.

**Di luar cakupan versi 1:** antarmuka web, pemrosesan banyak produk sekaligus, input satu foto, foto atas dan bawah, material transparan atau reflektif yang realistis.

## 2. Cara pakai

```
python buat3d.py foto/sepatu/
```

| Opsi | Bawaan | Fungsi |
|---|---|---|
| `--output` | `output/<nama folder>` | Lokasi hasil |
| `--kandidat` | 2 | Jumlah variasi bentuk yang dicoba |
| `--mesin` | `auto` | `auto`, `hunyuan`, atau `trellis` |

Token Hugging Face dibaca dari variabel lingkungan `HF_TOKEN`. Token tidak pernah ditulis ke log atau laporan. Tanpa token, script tetap berjalan dengan kuota lebih kecil.

### Input

Folder berisi `depan`, `belakang`, `kiri`, dan `kanan` (`.jpg`, `.jpeg`, atau `.png`). Semuanya wajib ada.

- `kiri` dan `kanan` ditentukan dari posisi orang yang berdiri menghadap sisi depan produk. `kiri` difoto dari sebelah kiri orang itu.
- Sisi terpendek foto minimal 512 px. Di bawah 1024 px muncul peringatan.
- Foto yang disarankan: kamera setinggi tengah produk, jarak sama untuk semua sisi, cahaya merata, produk tidak terpotong.

### Output

| File | Isi |
|---|---|
| `produk.glb` | Model 3D dengan tekstur tertanam |
| `preview.png` | Foto asli dan render 3D berdampingan untuk 4 sisi, beserta skornya |
| `preview.html` | Model yang bisa diputar dan di-zoom. Satu file mandiri, bisa dibuka tanpa internet |
| `laporan.json` | Skor per sisi, skor rata-rata, mesin, seed, dan peringatan |

## 3. Fakta yang mendasari desain

Dicek pada 22 Desember 2026. Belum ada model yang dibuat dalam pengecekan ini.

- Space `tencent/Hunyuan3D-2mv` dan `trellis-community/TRELLIS` aktif dan punya API yang menerima multi-foto.
- Hunyuan3D-2mv memakai 4 foto untuk bentuk, tetapi **hanya foto depan untuk tekstur**. Tanpa langkah tambahan, warna sisi lain adalah tebakan AI.
- Kuota GPU gratis per hari: 2 menit tanpa akun, 5 menit dengan akun gratis.
- Durasi GPU maksimum yang dipesan Space Hunyuan: 40 detik untuk bentuk saja, 90 detik untuk bentuk dan tekstur.
- Mac target memakai Python 3.9.6, sedangkan versi terbaru pustaka yang dibutuhkan meminta Python 3.12. Proyek memakai lingkungan Python 3.12 terpisah lewat `uv`, tanpa mengubah Python bawaan macOS.

## 4. Alur

1. **Validasi.** Periksa kelengkapan dan resolusi foto sebelum memakai kuota.
2. **Persiapan.** Hapus background secara lokal dengan `rembg`, potong ke tepi produk, samakan tinggi produk di 4 foto, dan letakkan di kanvas persegi transparan.
3. **Kandidat bentuk.** Panggil `/shape_generation` untuk tiap seed. Pilih bentuk yang siluetnya paling cocok dengan 4 foto.
4. **Bentuk dan tekstur dasar.** Panggil `/generation_all` dengan seed terpilih.
5. **Tempel foto asli.** Proyeksikan 4 foto ke permukaan model. Tekstur AI dipertahankan di area yang tidak terlihat foto, misalnya bagian atas, bawah, dan lekukan.
6. **Penilaian.** Render 4 sisi dan bandingkan dengan foto.
7. **Ekspor.** Tulis keempat file output.

Dengan 2 kandidat, durasi yang dipesan paling banyak 2 × 40 + 90 = 170 detik. Itu masih di dalam kuota akun gratis, tetapi melebihi kuota tanpa akun. Tanpa token, script otomatis memakai 1 seed dan langsung ke langkah 4.

### Penempelan foto

- Tiap foto diselaraskan ke siluet model dengan menyesuaikan skala dan posisi.
- Hanya permukaan yang benar-benar terlihat dari kamera yang diwarnai, berdasarkan uji kedalaman.
- Jika satu titik terlihat dari dua foto, foto yang menghadap lebih tegak lurus mendapat bobot lebih besar. Batas antarfoto dihaluskan.
- Versi sebelum dan sesudah penempelan sama-sama dinilai. Yang skornya lebih tinggi dipakai.

### Mesin cadangan

TRELLIS dipakai jika Hunyuan gagal setelah percobaan ulang. TRELLIS tidak mengenal label sisi, jadi hasilnya diuji pada putaran 0, 90, 180, dan 270 derajat. Orientasi dengan siluet dan warna paling cocok dipakai, lalu alur berlanjut ke langkah 5.

## 5. Skor kemiripan

Dihitung per sisi pada gambar 1024 × 1024 setelah penyelarasan:

| Komponen | Bobot | Ukuran |
|---|---|---|
| Siluet | 40% | IoU antara bentuk produk di foto dan di render |
| Struktur | 30% | SSIM di area produk |
| Warna | 30% | `1 - min(rata-rata ΔE2000 / 50, 1)` |

Skor akhir adalah rata-rata 4 sisi. Skor sisi terendah juga ditampilkan agar satu sisi buruk tidak tersembunyi.

**Batas makna skor:** foto yang dinilai juga ditempelkan ke model. Karena itu, skor hanya menunjukkan kemiripan dari 4 arah foto. Sudut di antaranya, bagian atas, dan bagian bawah harus diperiksa sendiri lewat `preview.html`.

## 6. Struktur kode

| File | Tanggung jawab |
|---|---|
| `buat3d.py` | Membaca argumen, menjalankan alur, menampilkan progres |
| `foto3d/foto.py` | Validasi, hapus background, normalisasi |
| `foto3d/mesin.py` | Klien Hunyuan dan TRELLIS, percobaan ulang, perpindahan mesin |
| `foto3d/render.py` | Render warna, siluet, dan kedalaman dari satu arah |
| `foto3d/tekstur.py` | Penyelarasan dan penempelan foto |
| `foto3d/skor.py` | Perhitungan skor |
| `foto3d/ekspor.py` | Menulis GLB, preview, dan laporan |
| `tests/` | Pengujian |

Pustaka utama: `gradio_client`, `rembg`, `trimesh`, `moderngl`, `scikit-image`, `numpy`, `pillow`. Versinya dikunci. Halaman preview memakai `<model-viewer>` yang disertakan di dalam file.

Kemampuan `moderngl` me-render tanpa jendela di Mac M1 diuji pada langkah pertama implementasi. Jika gagal, render memakai Chrome yang sudah terpasang.

## 7. Penanganan kesalahan

| Kondisi | Tindakan |
|---|---|
| Foto kurang atau terlalu kecil | Berhenti sebelum memakai kuota dan sebutkan foto yang bermasalah |
| Background gagal dihapus (area produk di bawah 2% atau di atas 98% gambar) | Berhenti dan sebutkan fotonya |
| Gangguan jaringan atau server sibuk | Coba ulang 3 kali dengan jeda 10, 30, dan 60 detik |
| Kuota habis | Tidak dicoba ulang dan tidak pindah mesin, karena kuota berlaku per akun. Tampilkan pesan server |
| API Space berubah | Pindah ke mesin cadangan dan catat di laporan |
| Kedua mesin gagal | Berhenti dengan pesan yang jelas, tanpa GLB palsu |
| Skor di bawah 98% | Output tetap dibuat, status di laporan "target belum tercapai" |

Hasil tiap langkah disimpan di `output/<nama>/.cache`, dengan kunci dari isi foto dan pengaturan. Jika proses terputus, perintah yang sama melanjutkan tanpa mengulang panggilan GPU yang sudah berhasil.

## 8. Pengujian

- **Otomatis, tanpa internet:** validasi foto, rumus skor, arah kamera, penempelan foto, perpindahan mesin, dan kelanjutan dari cache. Mesin AI diganti tiruan.
- **Uji arah:** kubus dengan warna berbeda di tiap sisi memastikan depan, belakang, kiri, dan kanan tidak tertukar.
- **Uji skor:** gambar identik harus menghasilkan 100%, dan gambar berbeda harus jauh lebih rendah.
- **Uji nyata:** satu produk asli dari pengguna, dijalankan sampai selesai, lalu hasilnya diperiksa secara visual. Uji ini juga memastikan arah kiri dan kanan sesuai dengan yang dipakai Hunyuan.

## 9. Kriteria selesai

1. Semua pengujian otomatis lolos.
2. Uji nyata menghasilkan keempat file output.
3. GLB terbuka dengan benar di `preview.html`.
4. Laporan memuat skor sebenarnya, tercapai atau tidak target 98%.

## 10. Privasi dan lisensi

- Foto diunggah ke Space publik di Hugging Face. Jangan memakai foto produk rahasia.
- Lisensi Hunyuan3D 2.0 tidak berlaku di Uni Eropa, Inggris, dan Korea Selatan, dan melarang pemakaian serta penayangan hasilnya di sana. Hal ini perlu dipertimbangkan jika model akan tampil di situs yang diakses dari wilayah tersebut.
- Tencent tidak mengklaim hak atas hasil. Layanan dengan lebih dari 1 juta pengguna aktif bulanan perlu lisensi terpisah.
