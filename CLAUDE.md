# Website Showcase Jam 3D

Dokumen ini adalah target dan aturan kerja proyek. Baca seluruhnya sebelum menulis kode.
Balas pengguna dalam Bahasa Indonesia. Kode, nama file, dan commit dalam bahasa Inggris.

## 1. Target

Satu halaman web yang menampilkan **satu jam tangan** lewat 6 adegan 3D yang digerakkan scroll.

- **Kualitas gerak:** sekelas https://oryzo.ai/ (scroll halus, satu produk terus hadir, transisi tanpa potongan, garis teknis).
- **Rasa:** tenang, klasik, mewah, sangat sedikit kata. Referensi struktur: https://www.patek.com/en
- **Selesai berarti:** link preview online yang lolos semua kriteria di bagian 10.

### Bukan target

- Meniru desain, aset, kode, atau teks Oryzo dan Patek Philippe. Keduanya hanya referensi.
- Toko online, pembayaran, akun, CMS.
- Memodelkan jam atau tangan realistis dari nol.
- Tangan dengan jari yang bergerak.
- Rilis ke domain publik. Itu keputusan pengguna.

## 2. Cara kerja

1. Kerjakan tahap di bagian 9 **berurutan**. Jangan melompat.
2. Di setiap tanda **STOP**, tunjukkan hasil, lalu tunggu persetujuan pengguna.
3. Jangan mengarang spesifikasi jam, klaim, testimoni, atau angka. Jika data belum ada, tulis `TODO(spec)` dan tanyakan.
4. Jika permintaan bertentangan dengan dokumen ini, sampaikan konfliknya dulu.
5. Jangan deploy, push, atau membeli apa pun tanpa izin.
6. Setelah tiap tahap, perbarui bagian 12 (Status).

## 3. Keputusan yang masih terbuka

Tanyakan di awal. Selama belum dijawab, pakai nilai sementara.

| Keputusan | Nilai sementara |
|---|---|
| Nama merek dan jam | `BRAND` dan `MODEL`, disimpan di satu file konten |
| Bahasa copy | Inggris |
| Tombol akhir | "Enquire", tanpa backend |
| Tujuan: portfolio atau produk nyata | Portfolio |
| Spesifikasi jam (diameter, tebal, material, mesin) | `TODO(spec)`, tidak ditampilkan |
| Model tangan berlisensi | Belum ada, adegan 5 memakai cadangan |

## 4. Tech stack

Kombinasi ini sudah diuji: terinstal, `astro build` berhasil, `astro check` 0 error (22 Desember 2026).

| Lapisan | Paket | Versi |
|---|---|---|
| Fondasi | `astro` (output statis) | 7.5.3 |
| Bahasa | `typescript` (strict) | 6.0.3 |
| 3D | `three`, `@types/three` (WebGLRenderer) | 0.187.0 |
| Efek kamera | `postprocessing` | 6.39.6 |
| Animasi | `gsap` + ScrollTrigger, SplitText, DrawSVGPlugin | 3.15.1 |
| Scroll halus | `lenis` | 1.3.32 |
| Font | `@fontsource/marcellus`, `@fontsource-variable/hanken-grotesk` | 5.3.1 |
| Optimasi asset | `@gltf-transform/cli` | 4.5.1 |
| Olah model | Blender lewat Python (`bpy`) | 5.3.1 |
| Uji | `@playwright/test`, `@astrojs/check` | 1.66.1, 0.9.12 |

Node.js minimal 22.23.4.

```bash
npm i -E astro@7.5.3 three@0.187.0 gsap@3.15.1 lenis@1.3.32 postprocessing@6.39.6 @fontsource/marcellus@5.3.1 @fontsource-variable/hanken-grotesk@5.3.1
npm i -DE typescript@6.0.3 @types/three@0.187.0 @astrojs/check@0.9.12 @gltf-transform/cli@4.5.1 @playwright/test@1.66.1
```

**Jangan menaikkan versi berikut:**
- `three` ke 0.188: `postprocessing` 6.39.6 mensyaratkan `three < 0.188`.
- `typescript` ke 7: `@astrojs/check` 0.9.12 hanya mendukung versi 5 dan 6.

**Jangan menambahkan** React, React Three Fiber, Tailwind, Rive, Gaussian splat, atau WebGPU tanpa persetujuan.

## 5. Struktur proyek

```text
assets-src/            File asli dari pengguna. Jangan pernah diubah.
tools/                 Skrip Python Blender dan skrip optimasi
public/models/         GLB hasil optimasi
public/basis/          Transcoder KTX2, disalin dari three/examples/jsm/libs/basis
docs/asset-audit.md    Hasil tahap 1
docs/storyboard.md     Hasil tahap 2
src/content/watch.ts   Semua copy, spesifikasi, nama merek
src/styles/tokens.css  Warna, tipografi, jarak
src/pages/index.astro
src/components/        Satu komponen Astro per adegan
src/scripts/
  main.ts              Titik masuk
  scroll.ts            Lenis + ScrollTrigger
  quality.ts           Deteksi dan penyesuaian kualitas
  gl/stage.ts          Renderer, kamera, resize, render loop, dispose
  gl/watch.ts          Muat GLB, peta part, material
  gl/lighting.ts       Environment map dan lampu
  gl/lines.ts          Garis teknis 3D (Line2)
  scenes/              01-opening.ts sampai 06-closing.ts
tests/
```

## 6. Kontrak asset

Taruh file jam di `assets-src/`. Setelah diolah, node di GLB harus bernama:

```text
watch
  case, caseback, bezel, crystal, crown
  dial, indices
  hand_hour, hand_minute, hand_second
  movement  (anak opsional: gear_*, balance, rotor)
  strap_top, strap_bottom, buckle
```

- Skala: 1 unit = 1 cm. Pusat dial di `0,0,0`. Dial menghadap `+Z`, jam 12 ke `+Y`.
- Pivot ketiga jarum tepat di pusat dial.
- Material terpisah untuk logam, kaca, dial, jarum, dan strap.
- Jika nama asli berbeda, petakan di skrip `tools/`, jangan mengubah file asli.

**Jika file jam belum ada:** beri tahu pengguna. Boleh membuat jam placeholder dari geometri sederhana dengan nama node yang sama, agar layout dan scroll bisa dikerjakan. Placeholder tidak boleh lolos tahap 5.

**Jika modelnya memuat nama atau logo merek nyata:** berhenti dan tanyakan soal izin atau penggantian logo.

### Optimasi

Opsi default bisa menggabungkan node dan menyederhanakan mesh, sehingga part tidak bisa dianimasikan. Matikan:

```bash
npx gltf-transform inspect assets-src/watch.glb
npx gltf-transform optimize assets-src/watch.glb public/models/watch.glb \
  --compress meshopt --texture-compress ktx2 --texture-size 2048 \
  --join false --flatten false --instance false --palette false --simplify false
```

- Kompresi KTX2 membutuhkan KTX-Software terinstal. Jika tidak ada, pakai `--texture-compress webp`.
- Setelah optimasi, pastikan semua nama node masih ada.
- Pasang `MeshoptDecoder` dan `KTX2Loader` pada `GLTFLoader`.

## 7. Adegan

Satu canvas tetap di belakang halaman. Teks tetap berupa HTML asli di depannya. Total scroll sekitar 14 layar.

| # | Adegan | Copy (contoh) | Porsi scroll |
|---|---|---|---|
| 1 | Pembuka | Made to *outlast the moment.* | 0–12% |
| 2 | Dial | Every hour, *in its place.* | 12–28% |
| 3 | Case | Shaped by *restraint.* | 28–46% |
| 4 | Mesin | Beauty, *beneath the surface.* | 46–70% |
| 5 | Di tangan | At ease *on the wrist.* | 70–86% |
| 6 | Penutup | Yours, *in time.* | 86–100% |

**1. Pembuka.** Garis konstruksi menggambar lingkaran, sumbu, dan pembagian 12 jam. Jam asli muncul tepat dari garis itu, lalu garis memudar.

**2. Dial.** Kamera turun sampai jarak makro. Jarum berputar cepat mengikuti scroll, lalu berhenti di waktu lokal pengunjung dan terus berjalan secara nyata.

**3. Case.** Jam berputar 360 derajat pada sumbu vertikal. Cahaya menyapu bezel satu kali. Garis ukuran mengikuti posisi jam. Angka hanya dari spesifikasi asli.

**4. Mesin. Ini puncak showcase.** Jam terurai pada satu sumbu: kaca, bezel, jarum, dial, mesin, case. Beri jeda diam saat terurai penuh. Label tiap part dihubungkan garis tipis. Roda gigi berputar hanya jika memang dimodelkan.

**5. Di tangan.** Jam menyatu lagi dan terpasang di pergelangan. Tangan diam. Yang bergerak hanya jam, kamera, dan cahaya.
Cadangan tanpa model tangan: foto pergelangan yang disediakan pengguna, atau makro strap dan buckle. Jangan memakai tangan yang terlihat seperti plastik.

**6. Penutup.** Pengunjung memutar jam dengan drag dan memilih material yang tersedia. Tampilkan spesifikasi singkat dan satu tombol.

## 8. Arah desain

**Warna awal.** Sesuaikan dengan logam jam setelah audit.

```css
--espresso: #0e0d0b;  --umber: #1d1815;   --bronze: #492b20;
--copper: #c98f6b;    --sand: #d5c0a8;    --ivory: #faf0dc;
```

**Tipografi.** Judul: Bodoni Moda, satu bagian miring. Teks dan angka: Hanken Grotesk. Maksimal 4 ukuran teks.

**Copy.**
- Satu label dan satu kalimat pendek per adegan. Kalimat maksimal 6 kata.
- Tanpa tanda seru, superlatif, atau kata "luxury", "premium", "exclusive".

**Gerak.**
- Lambat dan pasti. Tanpa bounce, elastic, glitch, atau partikel.
- Satu gerak utama per adegan. Selalu ada jeda sebelum adegan berikutnya.

**Garis teknis.**
- Garis 2D: SVG dengan DrawSVG. Garis yang menempel pada jam di ruang 3D: `Line2`.
- DrawSVG menganimasikan `stroke-dasharray`, jadi untuk garis putus-putus animasikan mask, bukan garisnya.
- Tebal 1–1,5 px, warna rose gold atau grafit.
- Setiap garis punya makna: sumbu, ukuran, atau penunjuk part. Bukan hiasan.
- Jangan meniru lingkaran dengan titik kendali Bezier oranye milik Oryzo.

**Cahaya dan material.**
- `MeshPhysicalMaterial`, environment map studio, tone mapping AgX atau ACES. Pilih lewat perbandingan pada model asli.
- Logam terbentuk dari pantulan: gunakan softbox besar dan bidang gelap, bukan banyak lampu.
- Kaca: jangan langsung memakai `transmission`, karena berat. Coba bening dengan pantulan dulu.
- Bloom sangat tipis, hanya pada kilau.

## 9. Tahapan

### Tahap 1: Audit asset
Jalankan `inspect`, periksa node, segitiga, material, tekstur, UV, pivot, logo, dan lisensi.
**Hasil:** `docs/asset-audit.md` berisi status tiap adegan: bisa, bisa dengan perbaikan, atau tidak bisa.

### Tahap 2: Arah visual dan copy
**Hasil:** `docs/storyboard.md` berisi posisi kamera, gerak, copy, dan garis teknis per adegan; `tokens.css`; `watch.ts`.
**STOP: tunggu persetujuan.**

### Tahap 3: Optimasi model
**Hasil:** GLB sesuai kontrak asset dan tampil benar di browser. Bandingkan dengan file asli.

### Tahap 4: Layout responsif
**Hasil:** halaman lengkap dan terbaca **tanpa** 3D dan tanpa JavaScript, dari lebar 360 px sampai 1920 px.

### Tahap 5: Adegan 3D
Kerjakan **adegan 4 (Mesin) lebih dulu** sampai matang sebagai standar kualitas.
**STOP: tunggu persetujuan adegan 4.**
Lanjutkan lima adegan lain dengan standar yang sama.
**STOP: tunggu persetujuan semua adegan.**

### Tahap 6: Koreografi scroll
Sambungkan semua adegan. Uji scroll cepat, scroll mundur, reload di tengah halaman, dan resize.
**STOP: tunggu persetujuan rasa gerak.**

### Tahap 7: Performa
Penuhi bagian 10. Beri pengguna daftar uji untuk HP dan laptop asli.

### Tahap 8: Link preview
Siapkan deploy preview Vercel. **Minta izin sebelum deploy.**
**STOP: penilaian akhir oleh pengguna.**

## 10. Kriteria selesai

**Performa**
- [ ] Model jam maksimal 4 MB
- [ ] Total transfer halaman maksimal 10 MB
- [ ] JavaScript awal maksimal 350 KB gzip
- [ ] 60 fps di laptop, minimal 30 fps di HP menengah, diuji di perangkat asli
- [ ] LCP maksimal 2,5 detik, CLS maksimal 0,1
- [ ] Judul terbaca sebelum model selesai dimuat

**Perilaku**
- [ ] Scroll maju dan mundur menghasilkan keadaan yang sama
- [ ] Reload di tengah halaman menampilkan adegan yang benar
- [ ] Jarum menunjukkan waktu lokal yang tepat
- [ ] Render berhenti saat tab tidak aktif
- [ ] Tidak ada error di console

**Akses**
- [ ] `prefers-reduced-motion`: gambar diam per adegan, tanpa scroll halus
- [ ] Tanpa WebGL: gambar cadangan, semua teks tetap ada
- [ ] Bisa dipakai dengan keyboard, fokus terlihat, kontras WCAG AA
- [ ] Drag di adegan 6 tidak mengunci scroll di HP, dan ada tombol putar sebagai alternatif

**Kode**
- [ ] `astro check` dan `astro build` tanpa error
- [ ] Uji Playwright: desktop, HP, reduced motion, tanpa WebGL
- [ ] Tidak ada teks atau logo milik Patek Philippe dan Lusion (pengecualian atas permintaan pengguna, 30 Desember 2026: nama "Patek Philippe" di kartu brand dan foto produknya; pastikan ada izin sebelum publikasi)

## 11. Aturan teknis

- **Satu render loop.** Pakai `gsap.ticker` untuk Lenis, animasi, dan render. Jangan membuat `requestAnimationFrame` lain.
- **Satu master timeline.** Adegan hanya menambahkan bagiannya. Jangan ada dua animasi yang mengubah properti yang sama.
- **Scroll mengendalikan target, bukan nilai langsung.** Haluskan dengan damping berbasis delta time.
- Putaran 360 derajat dianimasikan pada group pembungkus, terpisah dari drag pengguna.
- Jangan membuat objek baru di dalam loop. Pakai ulang `Vector3`, `Quaternion`, dan sejenisnya.
- Batasi pixel ratio maksimal 2 di desktop dan 1,5 di HP.
- Kualitas adaptif: turunkan pixel ratio, lalu bloom, lalu bayangan. Jangan mengubah isi cerita.
- Muat Three.js dan model secara dinamis setelah teks tampil.
- Tangani gagal muat dan `webglcontextlost` dengan gambar cadangan.
- Panggil `dispose()` untuk geometri, material, dan tekstur yang tidak dipakai.
- Semua copy dan spesifikasi berasal dari `watch.ts`, tidak ditulis langsung di komponen.

Pola integrasi scroll:

```ts
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

const lenis = new Lenis({ autoRaf: false });
lenis.on("scroll", ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
```

## 12. Status

- [x] Tahap 1: Audit asset
- [x] Tahap 2: Arah visual dan copy
- [x] Tahap 3: Optimasi model
- [x] Tahap 4: Layout responsif
- [ ] Tahap 5: Adegan 3D (selesai dibuat, menunggu penilaian pengguna)
- [ ] Tahap 6: Koreografi scroll (selesai dibuat, menunggu penilaian pengguna)
- [ ] Tahap 7: Performa (lolos di laptop ini; alat uji HP siap, menunggu hasil dari HP asli)
- [ ] Tahap 8: Link preview (belum, perlu izin deploy)

**Catatan terakhir (22 Desember 2026):** atas persetujuan pengguna, tahap 3-6 dikerjakan tanpa berhenti di tengah, logo dihapus dari model web, dan gaya gerak mengikuti oryzo.ai. Panjang halaman 39 layar, bukan 14. Terbuka: nama merek, spesifikasi, tujuan tombol Enquire. Lihat `docs/storyboard.md`.

**Skill three.js terbaru (22 Desember 2026):** ditambahkan bayangan jarum (`gl/hand-shadow.ts`), kaca safir, serat brushed, dan kain (`gl/finish.ts`), serta peredam kilau (`gl/tone.ts`). ACES, AgX, dan Neutral sudah dibandingkan dan tidak dipakai karena mengubah warna dial atau meratakan logam.

**Mesin (22 Desember 2026):** dimodelkan berlapis di `tools/movement.py`: jembatan, 10 roda gigi, balance, dan rotor. Geraknya di `gl/mechanism.ts`: rotor mengikuti scroll, rasio gigi ikut di `extras` model. Poros part yang berputar harus tetap di node induk tersendiri, karena kompresi menggeser node yang memuat mesh. Satu roda (`gear_reverser2`) dan isi ceruk di bawah rotor adalah dugaan, tidak terlihat di foto.

**Mesin sisi depan (22 Desember 2026):** dimodelkan di `tools/movement_front.py`: pelat, jembatan, roda kalender, tuas, dan roda jarum. Bentuknya rekonstruksi, karena foto hanya memperlihatkannya lewat celah dial. `gear_minute`, `gear_motion`, dan `gear_hour` mengikuti jarum menit (1, -1/3, 1/12). Roda `gear_front_*` memakai mesh roda belakang agar model tetap di bawah 4 MB (kini 3,91 MB, hampir penuh). Roda kalender diam. Kecepatan rotor sudah disetujui pengguna.

**Uji HP (22 Desember 2026):** `python3 tools/phone/serve.py`, lalu buka `https://<IP laptop>:4324/uji` (tanpa uji kemiringan: `http://<IP laptop>:4323/uji`) di HP pada Wi-Fi yang sama. Laporan masuk ke `build/phone-reports/`. Laporan terkirim otomatis setelah uji otomatis dan sekali lagi bersama jawaban; bila gagal, disimpan di HP dan dikirim ulang saat alamat uji dibuka lagi. `visits.log` di folder yang sama mencatat HP mana yang membuka alamat uji. Alat ukur (`tools/phone/meter.js`) disisipkan oleh server itu, bukan bagian situs. Ukuran kanvas memakai piksel `innerHeight`, jangan `100vh`: di HP jam menjadi memanjang saat bilah alamat terlihat.

**Strap melingkar dan mengunci (22 Desember 2026):** adegan 5 membuka strap, melingkarkannya, memasukkan ujungnya ke gesper, lalu menutup palang. Lengkungnya dihitung di `gl/strap.ts` dan dijalankan di shader; keadaan tertutup sama persis dengan model. `tools/strap.py` membelah strap di gesper (`strap_top` membawa gesper, `strap_bottom` membawa ujung) dan menambah node `buckle_bar`. Nilai `wrap`, `slide`, dan `clasp` di `state.ts`: 0 terbuka, 1 tertutup. Panjang halaman diatur hanya oleh `SCREENS` di `watch.ts`.

**Mesin terurai per lapisan (22 Desember 2026):** nilai `layers` di `state.ts` memisahkan rotor, jembatan, balance, dan roda gigi dari pelat dasar. Jarak dan urutannya di `gl/mechanism.ts`; case, dial, dan tutup belakang disingkirkan dari layar di `gl/watch.ts`. Jembatan kini node sendiri (`bridge`). Permukaan pelat, ceruk roda, dan bantalan rubinya rekonstruksi, karena tertutup di foto. Model 3,96 MB: detail baru berikutnya harus diimbangi penghematan.

**Kalender dan fase bulan (22 Desember 2026):** `tools/perpetual.py` memberi poros sendiri pada `hand_day`, `hand_24h`, `hand_date`, `hand_month`, `hand_leap`, dan `moon_disc` (anak `dial`, semua menunjuk jam 12 pada rotasi 0), melubangi pelat bulan, dan memulihkan cetakan yang dulu tertutup jarum. Perhitungannya di `src/scripts/almanac.ts` (tanpa three.js), putarannya di `gl/calendar.ts`. Nilai `days` di `state.ts`: berapa hari sebelum hari ini; naik ke 30 saat dial membelakangi layar di adegan 1, lalu turun ke 0 di adegan 2. Piringan memuat satu bulan dan berputar sekali per siklus, karena di foto sisi seberangnya hanya bintang. Bagian bulan dan langit yang tertutup di foto adalah rekonstruksi. Model 3,99 MB: tidak ada sisa ruang untuk detail baru tanpa penghematan.

**Cahaya mengikuti kursor (22 Desember 2026):** `src/scripts/pointer.ts` membaca kursor (sentuhan jari diabaikan), `gl/lighting.ts` menaruh `lamp` di arah pantul permukaan jam supaya kilau jatuh di bawah kursor. `SWING`, `TILT`, `HEIGHT`, dan `BRIGHT` mengatur rasanya. Nilai `rig` tidak disentuh, jadi scroll tetap bisa dibalik. Lampu selalu ada di scene (intensitas 0 saat diam) agar shader tidak dikompilasi ulang.

**Cahaya mengikuti kemiringan HP (23 Desember 2026):** `src/scripts/tilt.ts` membaca arah gravitasi dari sensor dan mengisi `Pointer` yang sama dengan kursor; kilau lari ke sisi yang terangkat, seperti gelembung waterpas. Posisi netral mengikuti cara HP dipegang. Sensor hanya terbuka di halaman https. Tombol "Tilt for light" (`watch.tilt`) hanya muncul bila sensor diam dan browser menyediakan permintaan izin (iPhone). `tools/phone/serve.py` kini juga melayani https di port 4324 dengan sertifikat buatan sendiri di `build/phone-certificate/`.

**Restyle moodboard (23 Desember 2026, branch `moodboard-restyle`):** hanya latar, teks, dan UI; 3D dikunci. Warna dan font di brief (espresso, umber, bronze, copper, sand, ivory; Bodoni Moda + Hanken Grotesk) menggantikan bagian 8. Keenam adegan selesai; menunggu penilaian pengguna. Judul berada di ruang kosong di samping jam, tidak lagi raksasa di belakangnya. `view.light`, `glowX/Y`, dan `edge` di `state.ts` masih dianimasikan timeline, tetapi tidak lagi dipakai untuk latar. Latar dan teks kecil mengikuti scroll lewat `src/scripts/backdrop.ts`, bukan lewat timeline adegan. `public/stills` kini tanpa latar (`tools/capture_clear.py`). Pembuktian jam tidak berubah: `build/restyle/shoot.py` dan `compare.py`.

**Nama di dial, cahaya, dan bayangan (23 Desember 2026):** atas permintaan pengguna, kunci 3D pada restyle dibuka untuk pekerjaan ini. Tulisan PATEK PHILIPPE / GENEVE kini huruf 3D timbul di dial: bentuknya diukur dari foto resmi di `tools/signature.py`, dipasang oleh `gl/signature.ts`, model GLB tidak berubah. Nama itu merek terdaftar: sebelum situs dipublikasikan tanpa izin, ubah `signature` di `watch.ts` menjadi `false`, lalu buat ulang gambar (`tools/capture_clear.py` dan `tools/capture.py details`), karena gambar di `public/` ikut memuat nama itu. Lampu utama dan satu peta bayangan untuk seluruh jam ada di `gl/studio-shadow.ts` (menggantikan `hand-shadow.ts`); bayangannya juga meredupkan pantulan environment, karena logam nyaris tidak menampakkan bayangan lampu biasa. `DEPTH`, `PLACE`, dan `SOFT` mengatur rasanya. Arah lampu mengikuti kamera. Mesin hanya ikut menjatuhkan bayangan saat terlihat. Bayangan di dinding (`rig.shadow`) menyala di adegan 3 dan 6. Bila perangkat lambat, ukuran peta bayangan turun setelah pixel ratio.

**Pelat utama mesin (23 Desember 2026):** dibuat ulang di `main_plate()` pada `tools/movement.py` karena yang lama balok gelap bertempel sisa foto. Kini kerangka baja dengan lubang tembus sampai sisi depan (`through()`), ceruk roda lebih dalam, tiang sekrup, jembatan kecil di pusat, dan rumah balance. Motif poles melingkar dihitung di shader (`grained` di `gl/finish.ts`), bukan gambar. Letak lubang, tiang, dan rubi mengikuti foto; rusuk, ceruk di bawah rotor, dan bagian yang tertutup jembatan adalah rekonstruksi. Material mesin dua sisi, karena terlihat juga dari balik lubang. Model 3,99 MB.

**Tanpa suara (23 Desember 2026):** bunyi jarum dan detak sempat dibuat, lalu dihapus atas keputusan pengguna. Jangan menambahkan suara tanpa diminta.

**Tata letak mengikuti format-3.co (28 Desember 2026, branch `format-layout`):** atas permintaan pengguna, susunan, ukuran, dan gerak halaman utama mengikuti https://format-3.co/ sedekat mungkin, dengan kode sendiri. Logo, teks, foto, video, ikon, dan font mereka (Söhne) tidak disalin; jangan membuat ulasan, penghargaan, atau klien karangan. Ini menggantikan acuan Oryzo di bagian 1, warna dan font di bagian 8, serta gaya moodboard. Tetap Astro, halaman utama saja. Model, material, cahaya, dan bayangan jam tidak diubah.
- Warna: hitam, putih, aksen biru dial. Font: Mona Sans, lebar 125% untuk judul.
- Selesai, menunggu penilaian: header dengan panel lebar (`Header.astro`, `menu.ts`, `header.css`; isinya `menu` di `watch.ts`, tiap tautan menuju momen di timeline lewat `data-at`), hero (`HeroFoot.astro`, `scenes/01-opening.ts`), dan jendela 3D yang membesar (`WINDOW` di `backdrop.ts`, memotong latar dan canvas dengan tepi yang sama). Adegan 2-6 memakai gerak lama dengan warna baru.
- Selesai, menunggu penilaian: sembilan bagian di bawah film (`Kinds`, `Stories`, `Words`, `PartGrid`, `Closeups`, `Notes`, `Invite`, `Footer`; gaya di `sections.css`). Semua teksnya di `src/content/sections.ts`; angka di sana dihitung dari model atau kalender, bukan spesifikasi. `sections.ts` mengubah posisi scroll menjadi gerak; `reading.ts` memuat bagian yang tetap jalan tanpa 3D (detail, catatan, jam dunia).
- Gambar bagian itu dibuat dari model 3D: `tools/capture_sections.py` (`drawings` dan `clips`, perlu dev server). Klip digambar ke canvas oleh `clip.ts`: elemen video 25 fps di halaman membuat Chrome mengunci seluruh halaman ke 30 fps.
- Render 3D berhenti saat film tertutup bagian lain (`sections.covered`, dari tinggi `<main>`), jadi skrip gambar tidak boleh menyembunyikan `<main>` dengan `display: none`.
- Tautan jarak jauh memotong lewat layar hitam (`cut` di `experience.ts`). Header pergi saat scroll turun dan kembali saat naik.
- Total muatan 9,08 MB dari batas 10 MB, bila seluruh halaman dilihat.

**Company profile (28 Desember 2026, branch `format-layout`):** atas permintaan pengguna, situs ini menjadi company profile beberapa halaman. Ini menggantikan "satu halaman, satu jam" di bagian 1 dan "halaman utama saja" di paragraf atas. Menunggu penilaian.
- Sitemap: `/`, `/brands` (dropdown), `/brands/<slug>`, `/about`, `/services`, `/contact`, dan `sitemap.xml`. Header, footer, dan sitemap dibangun dari `pages` dan `brands` di `src/content/company.ts`.
- Semua isi perusahaan ada di `company.ts`. Nilai `null` tampil sebagai `TODO(...)` lewat `Fill.astro`; isi nilainya, tandanya hilang. Jangan mengarang profil, tim, alamat, atau layanan.
- Film 3D hanya di Home (`<main data-film>`, `main.ts`). Halaman lain memakai `page.ts` dan `motion.ts` (Lenis dan `Sections`) tanpa Three.js. Semua halaman memakai `src/layouts/Page.astro`; gayanya di `company.css`.
- Bagian tentang jam (`Kinds`, `Stories`, `Making`, `PartGrid`, `Closeups`, `Notes`, jam dunia) pindah ke `/brands/brand-1`. Tautan ke momen film memakai `moment()` di `sections.ts`: `/?at=<layar>#<adegan>`. Atribut `data-at` dan menu lama di `watch.ts` sudah tidak ada.
- Formulir kontak belum punya tujuan: tidak mengirim apa pun dan mengatakannya. `indexable: false` menahan mesin pencari sampai isinya asli. Domain untuk `sitemap.xml` dari `SITE_URL` atau dari Vercel.
- Nama perusahaan: PPC. Logo dari pengguna di `public/logo.png` (59 x 42 px, putih), dipakai sebagai mask `.logo` di `header.css` agar warnanya mengikuti teks; ikon tab `public/icon.png` dibuat darinya. Jangan tampilkan lebih tinggi dari 42 px sampai ada SVG.
- Ukuran jam pada tampilan utuh diatur `whole()` dan `ROOM` di `state.ts`; ukuran di HP tidak ikut berubah.

**Susunan mengikuti Insta360 X6 (29 Desember 2026, branch `x6-structure`):** atas permintaan pengguna, susunan, tata letak, dan gerak Home mengikuti https://www.insta360.com/product/insta360-x6 sedekat mungkin; gaya kita (warna, font, tombol, jam 3D) tetap. Teks, logo, foto, video, dan kode mereka tidak disalin. Ini menggantikan hero dan urutan format-3.co di Home. Tidak ada harga, tombol beli, atau klaim.
- Hero sampai Bab 5 sudah disetujui (`LaterChapters.astro`, memakai `Beat`, `Half`, `Tabs`, dan `WideFilm`). Bagian penutup selesai, menunggu penilaian: kartu part (`Parts.astro`, `partCards`), kartu brand, spesifikasi dengan menu samping (`Specs.astro`, `specGroups` di `watch.ts`; `null` tampil sebagai `TODO(spec)`), kontak, footer.
- Halaman Brand 1 kini pendek: kepala halaman, profil, empat kartu menuju film, brand lain, jam dunia. `Stories`, `Making`, `PartGrid`, `Closeups`, `Notes`, `Words`, serta `public/stories` dan `public/details` dihapus; masih ada di commit 082d3d1.
- Film kini 46 layar (`SCREENS`). `rig.alone` di `state.ts` menyembunyikan semua part selain mesin. Tab di `tabs.ts` berganti sendiri sampai pengunjung memilih.
- Film 3D kini terpotong oleh bagian biasa. `.cover` menutupi film dan memajukannya dari `data-from` ke `data-to` tanpa terlihat, `.reel` memuat teks di atas film. Tinggi `.reel` harus sama dengan panjang filmnya (dijaga uji "one screen of scroll"). Peta scroll di `scroll.ts` menggantikan ScrollTrigger; ubah layar film ke posisi halaman dengan `scroll.place()`.
- Gambar dan klip di `public/home` dibuat oleh `tools/capture_home.py` (perlu dev server). Gambar sisi depan mesin adalah rekonstruksi dan teksnya mengatakan itu.
- Dihapus dari Home atas permintaan pengguna (30 Desember 2026): kalimat kecil di hero, bar produk (`ProductBar.astro`), pil tanggal dan fase bulan, pil "Your time", bagian Services, bagian About us, bagian Crown ("The one part made to be touched."), bagian tab "Every wheel has a task.", serta "Everything stands on this." dan "Not filmed. Built.". Tanpa penutup itu, film 33-34 terlihat (`.turnover`) dan kain strap menutup mengikuti scroll (`rig.cover` di `05-wrist.ts`). Gambar garis part yang melayang di bab Layers juga dihapus, dan judulnya "Last on, first off." satu baris. Juga dihapus: tab "Open, round, closed." dan bagian "What it is made of."; jam kini berputar dari gesper ke pose penutup di layar tanpa teks (`06-closing.ts`). Jangan dikembalikan tanpa diminta. Halaman `/services` dan `/about` tetap ada.
- Foto suasana dari Unsplash di `public/photos` (30 Desember 2026): kartu brand (`card` di `company.ts`) dan empat kotak Highlights (`photo: true` di `sections.ts`: calendar, case, strap, moon). Bagian "The same moon as outside." memakai foto deretan fase bulan (`moon-phases.webp`) dan "Every edge has its shadow." video dari pengguna (`public/videos/relief.webm`, dari 50438.mp4: 720p, tanpa suara, ujung gelapnya dipotong), bukan klip 3D. Bagian Leap year dan Day and night memakai foto dari pengguna (`leap-year.webp`, `day-night.webp`). Tab Bezel, Side, dan Lug di "Look closer." memakai foto dari pengguna (`look-*.webp`); Caseback masih render model. Semua foto dan video dari pengguna ini materi Patek Philippe yang izinnya belum ada: minta izin atau ganti sebelum publikasi. Sumber dan lisensinya di `docs/image-credits.md`. Sejak 30 Desember 2026 kartu brand memakai foto produk dari patek.com (`brand-N-watch.webp`: 5327G, 5327R, 5249R), juga belum berizin. Jam di kartu tanpa latar, bagiannya putih (`.on-white`), dan kartu menyebut "Patek Philippe" serta modelnya (`shown` di `company.ts`); nama di menu dan halaman brand adalah nama karangan Aurelle, Norvane, Caldewell (alamat tetap `/brands/brand-1` dst.). Bagian bawah footer (catatan "Not connected with any watchmaker", "Back to top", nama PPC raksasa) juga dihapus di semua halaman. Deretan kartu part ("Twelve parts, one watch.") disembunyikan, bukan dihapus: `partCards.show` di `sections.ts`. Atas permintaan pengguna semua TODO diisi data dummy (`company.ts`, spesifikasi di `watch.ts` memakai angka karangan yang terlihat wajar, jadi mudah dikira asli): ganti dengan data asli sebelum publikasi; `indexable` tetap `false`.
- Foto produk di `public/product` (30 Desember 2026) dirender dari model kita oleh `tools/capture_product.py` (perlu dev server); halaman 5840P-001 di patek.com hanya acuan sudut dan cahaya, filenya tidak dipakai. Dipakai di kartu part, tiga kotak Highlights (`photo: "product"`), kartu dan kepala halaman Brand 1. Bila `signature` dimatikan, buat ulang juga gambar ini. `public/cards` dan `public/home/tile-*` tidak dipakai lagi.
- Header utama kini dipakai di seluruh Home: pergi saat scroll turun, kembali saat naik dengan alas buram (`.afloat`). Daftar bab (`chapters` di `watch.ts`) hanya tampil di footer.
- Banner pembuka Home (30 Desember 2026) kini video dial penuh layar (`public/videos/hero-dial.webm`, detik 20,1-24,3 dari video pengguna diputar maju-mundur, digambar ke canvas; `hero-dial.webp` bingkai pertamanya untuk reduced motion dan tanpa JS; materi patek.com yang belum berizin) dengan "5840P-001 / Perpetual calendar. Skeleton." di kiri bawah (`hero` di `sections.ts`). Judul "Made to outlast the moment." dan tombol Enquire serta Watch intro dihapus dari hero.
- Animasi teks Home (30 Desember 2026): judul dan kalimat di bagian biasa muncul per baris (`src/scripts/reveal.ts`, SplitText + ScrollTrigger), teks di atas film berurutan lewat `speak()` di `scenes/kit.ts`, nama di banner naik saat dibuka (`title.ts`). Lenis terhubung ke ScrollTrigger di `scroll.ts`; peta scroll film tetap buatan sendiri. Elemen baris berkelas `.rise`, jangan `.line` (sudah dipakai untuk judul raksasa).

Perintah: `npm run dev` (kembangkan), `npm run build`, `npm run preview`, `npm test`, `tools/build_assets.sh` (bangun ulang model).
