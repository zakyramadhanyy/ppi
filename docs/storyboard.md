# Storyboard (Tahap 2)

Status: **disetujui dan sudah dibangun** (22 Desember 2026). Gambar di bawah diambil dari website yang berjalan.

![Semua adegan](storyboard/overview.webp)

## Gaya moodboard (23 Desember 2026)

Berlaku menggantikan warna, font, dan copy di bagian bawah dokumen ini. Kamera, gerak, dan waktu scroll tidak berubah.

| # | Latar | Judul | Letak judul |
|---|---|---|---|
| 1 | Espresso, cahaya bronze di belakang jam | Made to *outlast the moment.* | Kiri atas ke kanan bawah |
| 2 | Espresso polos | Every hour, *in its place.* | Mengapit jam |
| 3 | Ivory ke sand | Shaped by *restraint.* | Kiri atas |
| 4 | Espresso, hampir hitam | Beauty, *beneath the surface.* | Panel kiri |
| 5 | Bronze ke umber | At ease *on the wrist.* | Kiri atas |
| 6 | Ivory ke sand | Yours, *in time.* | Kiri atas |

## Yang dipelajari dari referensi

**oryzo.ai** (diukur di 1440 x 810)

- Tinggi halaman 51.375 px, sekitar 63 layar. Canvas utama tetap, teks HTML di depannya.
- Three.js dengan shader sendiri, Rive, dan canvas 2D untuk garis. Pustaka ScrollTrigger dan Lenis tidak ditemukan di kode utamanya: scroll dan pegasnya buatan sendiri.
- Gerak kamera dan produk disimpan sebagai animasi yang dimajukan oleh scroll.
- Garis: tebal 1 px, putus-putus 3/3 px, tumbuh dari sudut menjadi bingkai.
- Teks dipecah per huruf, muncul dari buram ke tajam. Satu judul raksasa lewat di belakang produk.
- Latar gelap hangat dengan satu cahaya di sudut. Navigasi kecil di atas, penanda scroll di kanan.

**patek.com**

- Judul Open Sans Light 32-40 px huruf besar, isi Lora 16 px, aksen cokelat `#8c7a66`.
- Banyak ruang kosong, satu gambar besar dan satu gagasan per layar, tombol pil bergaris tipis.

## Urutan gerak, mengikuti Oryzo

Panjang halaman 39 layar (rencana awal 14), supaya setiap gerak punya jeda seperti di Oryzo (sekitar 63 layar).
Kode, gambar, dan teks dibuat sendiri. Diagram teknisnya memakai garis jam sendiri, bukan lingkaran Bezier oranye.

| Layar | Oryzo | Website jam |
|---|---|---|
| 0-1 | Meja terang menjadi gelap, nama besar mengecil ke menu | Kertas terang dengan garis konstruksi menjadi gelap, nama mengecil ke menu |
| 1-4,8 | Produk berguling di antara dua teks | "Time," jam berguling satu putaran "composed." |
| 4,8-9 | Judul muncul per huruf, tepi layar menyala | "Read in silence.", tepi rose gold, kamera turun ke dial, jarum berhenti di waktu lokal |
| 9-12 | (tambahan sendiri) | Kamera turun ke kalender: tanggal, hari, dan bulan berjalan sebulan penuh lalu berhenti di hari ini; keterangan tanggal dan fase bulan ikut berubah |
| 12-16 | Bingkai putus-putus tumbuh, kata raksasa lewat di belakang produk dan menyala | "to the tenth." di belakang jam yang berputar 360 derajat, kaca buram, garis ukur |
| 16-19 | Bingkai menjadi jendela galeri | Enam foto dekat yang dirender dari model |
| 19-24 | Jendela melebar penuh, panel kaca di kiri | "The part no one sees.", jam terurai, kamera memutar ke mesin, rotor berputar satu kali dan menggerakkan rodanya |
| 24-28 | (tambahan sendiri) | Mesin terurai lagi: rotor, jembatan, balance, roda gigi, pelat dasar, masing-masing berlabel, lalu menyatu |
| 28-29,5 | Benda menjadi gambar cetak biru | Logam berubah menjadi garis, part menyatu kembali |
| 29,5-31,5 | Kulit kayu terbelah, kata raksasa menyala | Kain strap terbelah di jahitannya, "wrist." menyala |
| 31,5-36 | Layar berbalik terang | Kertas terang, strap terbentang lalu melingkar, ujungnya masuk ke gesper, palang menutup |
| 36-39 | Pilih versi produk | "Yours to wind.", putar jam, pilih sudut, tombol Enquire |

Efek pelangi, glitch, video, dan humor Oryzo tidak dipakai.

## Pilihan teknis

- Satu canvas transparan di antara lapisan teks, sehingga kata raksasa benar-benar lewat di belakang jam.
- Cahaya mengikuti kursor di semua adegan 3D: kilau jatuh tepat di bawah kursor, pantulan bergeser, dan bayangan jarum menjauh. Di HP cahaya mengikuti kemiringan. Tanpa keduanya cahaya tetap seperti koreografi.
- Bloom dari `postprocessing` tidak dipakai: cahaya pada huruf dibuat dengan CSS, lebih ringan dan canvas tetap transparan.
- Tone mapping dimatikan, karena tekstur jam dikalibrasi terhadap cahaya studio tanpa kurva warna.
- Garis cetak biru memakai `LineSegments2`. Garis bingkai, ukuran, dan label memakai SVG yang mengikuti posisi jam.

## Belum diputuskan

1. Nama merek dan model. Sementara `BRAND` dan `MODEL` di `src/content/watch.ts`.
2. Spesifikasi untuk garis ukur dan adegan penutup: `TODO(spec)`, belum ditampilkan.
3. Tujuan tombol Enquire. Sekarang hanya menampilkan "Preview only".
4. Foto pergelangan tangan, jika ingin mengganti adegan strap.
