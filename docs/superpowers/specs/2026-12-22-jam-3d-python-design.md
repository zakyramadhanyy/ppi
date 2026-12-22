# Spesifikasi: Model 3D Jam dengan Python

Tanggal: 22 Desember 2026
Status: pendekatan disetujui

## Tujuan
`python buat_jam.py` membangun model 3D jam dari ukuran yang diambil dari foto di `foto/jam/`, tanpa AI, token, atau unggahan foto.

## Output di `output/jam/`
- `produk.glb`: model dengan material PBR dan tekstur tertanam
- `preview.png`: foto dan render berdampingan
- `preview.html`: penampil 3D mandiri, bisa dibuka tanpa internet
- `laporan.json`: skor apa adanya

## Ukuran
- Satuan kerja: piksel foto depan. Titik nol di pusat jam, X ke kanan, Y ke atas, Z ke arah dial.
- Skala foto samping terhadap foto depan: 560 / 364 = 1,538.
- Skala nyata memakai ukuran resmi 45 mm, diukur diagonal dari arah jam 10 ke jam 4 (`DIAGONAL_MM`). Lebar case menjadi sekitar 43 mm.

## Bagian
- Geometri: bezel, case, lug, crown, kaca, bilah dial, indeks, jarum, subdial, roda gigi, strap.
- Digambar ulang tajam: teks dan angka dial, karena dial di foto depan hanya sekitar 262 px.
- Dari foto: mesin belakang yang sudah diluruskan.
- Perkiraan: susunan bagian dalam mesin, dan ujung strap yang tidak terlihat di foto.

## Skor
Siluet (IoU) 40%, struktur (SSIM) 30%, warna (deltaE2000) 30%, untuk sisi depan, kanan, dan kiri. Foto belakang miring dan berperspektif, jadi hanya dibandingkan secara visual. Bagian strap yang memudar di foto samping tidak dinilai. Target 98%, tidak dijamin.

## Pengujian
Rumus skor, arah kiri dan kanan, mesh tertutup, dan GLB dapat dibuka kembali dengan ukuran yang benar.

## Pembaruan: dua versi dan three.js
- `produk_foto.glb`: foto depan dan samping dipecah per lapisan (`jam/foto.py`) lalu dilapiskan ke geometri dengan material unlit. Bagian yang tertutup lapisan lain diisi ulang.
- `produk.glb`: material PBR berlapis foto yang sudah dipisahkan dari cahayanya, pantulan hidup, teks dial digambar ulang.
- `preview.html`: penampil three.js 0.170 (`jam/penampil.html`) dengan tombol versi dan sudut. Modulnya ditanam, jadi jalan tanpa internet.
- Penilaian: three.js me-render dengan kamera yang disamakan dengan kamera foto, tanpa penyejajaran otomatis. Skor sebelum perubahan ini memakai cara ukur lain, jadi tidak bisa dibandingkan langsung.
- Skor versi foto bersifat melingkar: foto yang dilapiskan sama dengan foto pembanding. Skor hanya berlaku dari depan, kanan, dan kiri.

## Pembaruan: gesper dan belakang strap

- Tidak ada foto gesper di `foto/jam/`. Bentuknya meniru foto publik gesper Cubitus 5822P, jadi ukurannya perkiraan: https://watchesbysjx.com/2024/10/patek-philippe-cubitus.html
- Bagian: bingkai U dengan palang berukir CUBITUS, dua tombol, bilah lipat, ujung strap bertumpuk, dua cincin kain, lubang penyetel, dan jahitan.
- Anyaman strap berupa silang diagonal. Fotonya sendiri tidak dimasukkan ke model.
- Gesper dan belakang strap tidak ikut dinilai karena tidak ada foto pembanding.

## Pembaruan: cahaya dan bayangan versi 3D

- `jam/cahaya.py` menaksir lingkungan studio dari pantulan logam di foto depan, kanan, dan kiri. Arah yang tidak terlihat memakai lampu studio bawaan.
- Warna bahan = foto dibagi cahaya di kamera foto. Hasilnya dipakai sebagai tekstur, jadi pantulan tetap berubah saat jam diputar.
- Bayangan lembut dihitung dari 160 arah: disimpan sebagai warna titik di GLB (strap dalam, ujung strap, gesper) dan sebagai gambar untuk lantai penampil.
- Skor versi 3D sekarang juga bersifat melingkar, karena teksturnya berasal dari foto pembanding.
- Penampil GLB lain memakai lampunya sendiri, jadi terang-gelapnya bisa berbeda dari `preview.html`.

## Pembaruan: foto resmi dan strap menerus

- Tekstur kini dari foto resmi 5840P-001 (`foto/resmi/`, sumber di `SUMBER.txt`), sejajar dengan foto kerja (galat 0,6 px). Skor tetap dibandingkan dengan `foto/jam/`.
- Strap tidak lagi ditempeli foto. `kain()` meluruskan anyaman dari foto gesper resmi menjadi ubin mulus (benang 8,8 satuan, miring 45 derajat) untuk strap, ujung strap, dan cincin. Karena benangnya tidak jatuh di piksel yang sama dengan foto, skor struktur strap turun.
- Ditambahkan: tampak belakang dari foto, ujung strap meruncing, jahitan pilin, salib timbul di kulit, berlian baguette di arah jam 6.
- Teks dial diambil dari foto, tidak digambar ulang lagi.
- `output/aset/` berisi berkas untuk website.
