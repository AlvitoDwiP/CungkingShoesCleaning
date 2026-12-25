# PRODUCT REQUIREMENTS DOCUMENT (PRD)

## Cungking.Shoescleaning — Aplikasi Kasir & Operasional (v2)

**STATUS: DRAFT SEMENTARA**

| | |
| --- | --- |
| **Nama Produk** | Cungking.Shoescleaning – Kasir v2 |
| **Versi Dokumen** | v0.1 |
| **Disusun oleh** | Tim Pengembang |
| **Untuk** | Fajrin & Ayong — Cungking.Shoescleaning (Klien) |
| **Tanggal** | 24 Desember 2026 |
| **Dokumen Terkait** | Prototipe v1 (`Cungking.Shoescleaning – Kasir.html`) & Diskusi Brainstorming v2 |

---

# 1. Ringkasan Produk (Overview)

Pada prototipe v1 (`Cungking.Shoescleaning – Kasir.html`), pencatatan order cuci sepatu sudah berjalan secara digital dalam satu berkas HTML, mencakup input multi-sepatu, pelacakan status cucian, pembuatan nota PNG, dan perhitungan bagi hasil. Namun, prototipe tersebut masih bergantung pada penyimpanan sementara (`window.claude.use("db")` / `localStorage`) sehingga data tidak tersinkronisasi secara andal antar-perangkat kasir di browser umum, belum memiliki sistem login/keamanan akses, serta belum mendukung pengelolaan harga layanan, edit/pembatalan order, dan pencatatan pengeluaran operasional riil.

Versi v2 akan dibangun sebagai aplikasi web progresif (PWA) berbasis **Vite (Vanilla TypeScript/JS + CSS murni)** dan **Firebase (Cloud Firestore & Authentication)** yang dapat di-hosting gratis di **Vercel** atau **Cloudflare Pages**. Antarmuka akan dirombak total mengusung gaya **Neo-Brutalism Monokrom** (hitam, putih, abu-abu, garis tepi tebal, bayangan keras tanpa blur) dengan navigasi **Hidden Sidebar (Drawer)** agar layar kerja tetap lega di perangkat mobile maupun desktop. Sistem ini mencakup siklus penuh operasional harian: pencatatan order masuk, pembayaran DP/cicilan/pelunasan, pembuatan nota gambar PNG, pengelolaan layanan dan pengeluaran riil, hingga laporan harian serta perhitungan bagi hasil periode gaji untuk Owner.

# 2. Tujuan & Sasaran (Goals)

- Memusatkan seluruh data order, pembayaran, pengeluaran, dan konfigurasi bagi hasil secara *real-time* di cloud agar sinkron di semua perangkat Owner.
- Mengamankan data bisnis dan data pelanggan melalui autentikasi serta pembatasan akses berbasis whitelist akun Owner.
- Menyediakan kendali penuh atas operasional harian (edit/pembatalan order, kelola tarif layanan, dan catat pengeluaran riil) tanpa perlu mengubah kode program.
- Memberikan antarmuka kasir yang cepat, tegas, dan bebas distraksi dengan desain Neo-Brutalism Monokrom serta navigasi *hidden sidebar*.
- Menyediakan laporan keuangan harian dan periode gaji yang transparan serta siap ekspor (PDF dan CSV) untuk keperluan tutup buku dan pembagian profit.

# 3. Pengguna & Peran (Users & Roles)

- **Owner / Admin (Fajrin & Ayong) :** Pemilik usaha dengan akses penuh terhadap seluruh modul aplikasi, mulai dari pencatatan order, pembaruan status cucian, penerimaan pembayaran, edit/pembatalan order, pengelolaan daftar layanan & harga, pencatatan pengeluaran operasional, pengaturan periode gaji & persentase bagi hasil, hingga akses laporan keuangan dan ekspor data.

# 4. Ruang Lingkup (Scope)

## 4.1 Termasuk (MVP)

- **Autentikasi & Keamanan Akses:** Login Owner via Firebase Authentication dan proteksi database dengan Firestore Security Rules (whitelist akun Owner).
- **Dashboard Beranda:** Ringkasan metrik hari ini (cucian masuk, keluar, pemasukan), pemasukan periode gaji berjalan, cucian sedang dikerjakan, siap diambil, dan total piutang belum dibayar.
- **Manajemen Order Penuh:** Buat order baru (multi-sepatu per transaksi), lihat/cari/filter daftar order, naikkan status (`Masuk → Dicuci → Selesai → Diambil`), edit detail order, serta batalkan/hapus order.
- **Pembayaran & Nota PNG:** Catat DP, cicilan, dan pelunasan (Tunai, Transfer, QRIS), validasi lunas sebelum status `Diambil`, generator Nota Gambar PNG (Canvas) beserta tombol *Share* / Simpan PNG.
- **Manajemen Layanan & Harga:** Tambah, ubah, dan nonaktifkan jenis layanan serta tarifnya langsung dari aplikasi (dengan snapshot harga pada order lama).
- **Pencatatan Pengeluaran Operasional:** Catat pengeluaran riil harian/periodik (sabun, parfum, plastik, dll.) agar tercatat dalam laporan.
- **Laporan Harian & Periode Gaji:** Rekap harian, laporan periode gaji, perhitungan omzet, HPP, pembagian profit Fajrin & Ayong, status pencairan (`DONE/Belum`), serta ekspor PDF dan CSV.
- **Master Pengaturan Sistem:** Pengaturan global yang tersinkron di cloud untuk kustomisasi tanggal periode payroll, pemilihan posisi pengeluaran riil dalam rumus laba, persentase HPP & bagi hasil, serta informasi rekening transfer pada nota.
- **UI/UX Neo-Brutalism Monokrom & Hidden Sidebar:** Rombak total tampilan dengan tema hitam-putih-abu, dukungan Dark/Light mode, dan menu navigasi berupa *hidden sidebar*.

## 4.2 Di Luar Lingkup Awal / Fase Lanjutan

Fitur terkait peran Pelanggan dan integrasi WhatsApp yang terhubung ke peran tersebut ditunda ke Fase Lanjutan (lihat Bab 11).

# 5. Asumsi & Batasan (Assumptions & Constraints)

- **Pilihan Teknologi Frontend (Kesepakatan):** Menggunakan **Vite** (Vanilla TypeScript/JS + CSS murni) dengan maksimal **2 dependensi inti** (`vite` dan `firebase` SDK), tanpa framework UI tambahan (React/Tailwind/dll.) untuk menghindari *over-engineering*.
- **Pilihan Backend & Hosting (Kesepakatan):** Menggunakan **Firebase Spark Plan (Gratis)** untuk Cloud Firestore dan Firebase Authentication, serta **Vercel** atau **Cloudflare Pages** (Free Tier) untuk hosting frontend.
- **Batas Kuota Free Tier (Asumsi Pengembang):** Penggunaan harian usaha cuci sepatu diasumsikan masih berada jauh di bawah batas gratis Firebase Spark Plan (50.000 *read*, 20.000 *write* per hari) dan batas bandwidth hosting gratis.
- **Generator Nota & PDF Client-Side (Asumsi Pengembang):** Pembuatan gambar Nota PNG dan laporan PDF tetap menggunakan HTML5 Canvas dan generator PDF biner ringan bawaan browser seperti pada v1 tanpa library eksternal.
- **Desain Mobile-First & Offline-Resilient (Asumsi Pengembang):** Aplikasi dioptimalkan untuk layar ponsel kasir dengan dukungan *persistent local cache* dari Firestore SDK agar tetap responsif saat sinyal tidak stabil.
- **Kirim Nota Manual di MVP:** Pada MVP, pengiriman nota PNG ke pelanggan dilakukan manual (Unduh/Share PNG dari galeri/menu bagikan HP), sedangkan integrasi tautan/notifikasi WhatsApp khusus pelanggan masuk Fase Lanjutan.

# 6. Kebutuhan Fungsional (Functional Requirements)

## 6.1 Owner/Admin — Autentikasi & Keamanan

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **AUTH-1** | Owner dapat masuk ke aplikasi menggunakan email dan kata sandi melalui Firebase Authentication. | **Wajib** |
| **AUTH-2** | Owner dapat keluar (*logout*) dari sesi aktif melalui menu pada *hidden sidebar*. | **Wajib** |
| **AUTH-3** | Sistem menolak seluruh permintaan baca/tulis database dari pengguna yang tidak login atau tidak termasuk dalam daftar whitelist akun Owner di Firestore Security Rules. | **Wajib** |

## 6.2 Owner/Admin — Navigasi & Antarmuka (Neo-Brutalism)

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **UI-1** | Sistem menampilkan antarmuka bergaya Neo-Brutalism dengan palet monokrom (hitam, putih, abu-abu), border tegas, dan bayangan keras tanpa gradasi warna dekoratif. | **Wajib** |
| **UI-2** | Owner dapat membuka dan menutup menu navigasi utama berupa *hidden sidebar* (drawer) melalui tombol menu di header. | **Wajib** |
| **UI-3** | Owner dapat beralih antara mode terang (*light*) dan mode gelap (*dark*) dengan preferensi tersimpan di perangkat. | **Penting** |
| **UI-4** | Sistem menampilkan indikator status sinkronisasi data (tersinkron online / menyimpan offline). | **Penting** |

## 6.3 Owner/Admin — Dashboard Beranda

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **DASH-1** | Sistem menampilkan ringkasan hari ini: jumlah cucian masuk, cucian keluar, dan total pemasukan yang diterima hari ini. | **Wajib** |
| **DASH-2** | Sistem menampilkan ringkasan status operasional saat ini: pemasukan periode gaji berjalan, jumlah cucian sedang dikerjakan (`Masuk` & `Dicuci`), siap diambil (`Selesai`), dan total nilai piutang belum dibayar. | **Wajib** |
| **DASH-3** | Owner dapat menekan tombol pintasan di Beranda untuk langsung membuka halaman tambah order baru. | **Penting** |

## 6.4 Owner/Admin — Manajemen Order

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **ORD-1** | Owner dapat membuat order baru dengan data pelanggan (nama, nomor HP/WA, alamat), satu atau lebih pasang sepatu beserta layanan dan harganya masing-masing, catatan kondisi sepatu, serta pembayaran awal/DP. | **Wajib** |
| **ORD-2** | Sistem membuat kode order unik berformat `CSC-YYMMDD-NNN` secara aman tanpa duplikasi meski diakses dari beberapa perangkat. | **Wajib** |
| **ORD-3** | Owner dapat melihat daftar order yang diurutkan dari terbaru, memfilter berdasarkan status (`Aktif`, `Masuk`, `Dicuci`, `Selesai`, `Diambil`, `Dibatalkan`, `Semua`), dan mencari berdasarkan nama pelanggan, kode order, atau jenis sepatu. | **Wajib** |
| **ORD-4** | Owner dapat memajukan status order secara bertahap (`Masuk` → `Dicuci` → `Selesai` → `Diambil`). | **Wajib** |
| **ORD-5** | Sistem memblokir perubahan status menjadi `Diambil` apabila order masih memiliki sisa tagihan (belum lunas). | **Wajib** |
| **ORD-6** | Owner dapat mengedit detail order yang sudah dibuat (data pelanggan, daftar item sepatu/layanan/harga, catatan kondisi). | **Wajib** |
| **ORD-7** | Owner dapat membatalkan order (termasuk order yang sudah memiliki DP) sehingga statusnya berubah menjadi `Dibatalkan` dan nilainya (serta pembayaran terkait) dikeluarkan dari perhitungan omzet aktif pada laporan, serta dapat menghapus order dengan konfirmasi eksplisit. | **Wajib** |

## 6.5 Owner/Admin — Pembayaran & Nota

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **PAY-1** | Owner dapat mencatat pembayaran tambahan (cicilan atau pelunasan) pada order yang belum lunas dengan pilihan metode `Tunai`, `Transfer`, atau `QRIS`. | **Wajib** |
| **PAY-2** | Sistem memvalidasi bahwa nominal pembayaran harus lebih dari `0` dan tidak melebihi sisa tagihan order. | **Wajib** |
| **PAY-3** | Sistem dapat menghasilkan gambar Nota PNG (`SERVICE RECEIPT`) yang memuat logo, data pelanggan, rincian sepatu & treatment, info rekening transfer, total, status pembayaran (`LUNAS` / `Sisa`), dan dapat dibagikan via Web Share API atau diunduh sebagai file PNG. | **Wajib** |

## 6.6 Owner/Admin — Manajemen Layanan & Harga

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **SVC-1** | Owner dapat melihat, menambah, mengubah nama/tarif, dan menonaktifkan daftar layanan cuci sepatu langsung dari halaman Pengaturan/Layanan. | **Wajib** |
| **SVC-2** | Sistem menyinkronkan daftar layanan ke Firestore agar langsung tersedia di formulir Order Baru pada semua perangkat Owner. | **Wajib** |
| **SVC-3** | Perubahan tarif pada master layanan hanya berlaku untuk order baru dan tidak mengubah harga pada order lama yang sudah tersimpan. | **Wajib** |

## 6.7 Owner/Admin — Pengeluaran Operasional

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **EXP-1** | Owner dapat mencatat pengeluaran operasional riil (tanggal, kategori/keterangan seperti sabun, parfum, plastik, dan nominal biaya). | **Wajib** |
| **EXP-2** | Owner dapat melihat daftar pengeluaran, mengedit, serta menghapus catatan pengeluaran yang salah input. | **Wajib** |
| **EXP-3** | Sistem merekap total pengeluaran operasional sesuai rentang tanggal pada laporan harian dan laporan periode gaji. | **Wajib** |

## 6.8 Owner/Admin — Laporan & Pembagian Profit

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **REP-1** | Owner dapat melihat Laporan Harian berdasarkan tanggal terpilih: daftar & total pembayaran masuk, daftar cucian masuk, daftar cucian keluar, dan pengeluaran hari tersebut. | **Wajib** |
| **REP-2** | Owner dapat melihat Laporan Periode Gaji dengan pilihan periode otomatis (berdasarkan tanggal mulai/akhir yang dikonfigurasi) atau rentang tanggal kustom. | **Wajib** |
| **REP-3** | Sistem menghitung dan menampilkan ringkasan periode: pemasukan diterima, nilai order masuk, piutang belum dibayar, jumlah pasang masuk, jumlah order keluar, rekap per metode pembayaran, dan rekap per jenis layanan. | **Wajib** |
| **REP-4** | Sistem menghitung HPP operasional, pengeluaran operasional riil (mengikuti mode rumus laba yang dipilih pada Master Pengaturan), laba bersih, serta pembagian profit antara Fajrin dan Ayong berdasarkan konfigurasi yang tersinkron di Firestore. | **Wajib** |
| **REP-5** | Owner dapat menandai status pencairan profit masing-masing pihak (`DONE` / `Belum`) per periode dan tersinkron di Firestore. | **Wajib** |
| **REP-6** | Owner dapat mengunduh Laporan Periode Gaji dalam format PDF dan CSV. | **Wajib** |

## 6.9 Owner/Admin — Master Pengaturan Sistem

| **ID** | **Kebutuhan Fungsional** | **Prioritas** |
| --- | --- | --- |
| **SET-1** | Owner dapat mengatur tanggal mulai dan tanggal akhir periode gaji (payroll) secara kustom (misal tgl `12` s/d `11` atau rentang lainnya) dan menyimpannya ke Firestore. | **Wajib** |
| **SET-2** | Owner dapat memilih mode posisi pengeluaran operasional riil dalam rumus laba: apakah **mengurangi laba sebagai biaya lain setelah HPP persentase** atau **menggantikan komponen persentase bahan & operasional**. | **Wajib** |
| **SET-3** | Owner dapat mengatur persentase HPP (bahan & tenaga kerja), persentase bagi hasil (Fajrin & Ayong), dasar perhitungan omzet (`Pemasukan diterima` / `Nilai order masuk`), serta informasi rekening transfer pada nota. | **Wajib** |

# 7. Alur Pengguna Utama (Key User Flows)

## 7.1 Pencatatan Order Baru hingga Pengambilan Sepatu (Happy Path)

1. Owner membuka aplikasi, login, lalu memilih menu **Order Baru** melalui tombol di Beranda atau *hidden sidebar*.
2. Owner mengisi nama pelanggan, nomor HP, alamat, memilih jenis sepatu serta layanan (bisa lebih dari satu pasang), mencatat kondisi sepatu, dan memasukkan nominal DP (jika ada) beserta metode bayar.
3. Owner menekan **Simpan Order**; sistem menyimpan data ke Firestore dengan status `"Masuk"`, membuat kode unik `CSC-YYMMDD-NNN`, dan mengarahkan ke **Daftar Order**.
4. Owner dapat menekan tombol **Nota PNG** untuk membuat gambar struk lalu mengunduh atau membagikannya ke pelanggan.
5. Seiring pengerjaan, Owner menaikkan status order dari `"Masuk"` → `"Dicuci"` → `"Selesai"`.
6. Saat pelanggan mengambil sepatu dan melunasi sisa tagihan melalui tombol **+ Bayar**, Owner mencatat pelunasan sehingga sisa tagihan menjadi `Rp0` (`LUNAS`).
7. Owner menaikkan status menjadi `"Diambil"`; sistem mencatat tanggal keluar (`keluar`) dan transaksi selesai.

## 7.2 Pengecualian — Pengambilan Sepatu Belum Lunas

1. Pelanggan datang mengambil sepatu yang berstatus `"Selesai"`, namun sisa tagihan masih lebih besar dari `Rp0`.
2. Owner menekan tombol ubah status ke `"Diambil"`.
3. Sistem menolak perubahan status dan menampilkan pesan peringatan agar pembayaran dilunasi terlebih dahulu.
4. Owner membuka modal **+ Bayar**, mencatat pelunasan, baru kemudian status dapat diubah menjadi `"Diambil"`.

## 7.3 Edit atau Pembatalan Order

1. Owner membuka kartu order pada **Daftar Order** dan memilih opsi **Edit / Batalkan** (dari menu aksi detail).
2. Jika ingin mengubah data (misal tambah sepatu, koreksi harga, atau ubah catatan), Owner memperbarui field lalu menyimpan perubahan ke Firestore.
3. Jika order dibatalkan pelanggan (baik yang belum bayar maupun yang sudah ber-DP), Owner memilih **Batalkan Order** dan mengonfirmasi tindakan tersebut.
4. Sistem mengubah status order menjadi `"Dibatalkan"` sehingga riwayat tetap tercatat, namun tidak lagi dihitung sebagai order aktif maupun omzet laporan.

## 7.4 Tutup Buku Periode Gaji & Pencairan Profit

1. Owner membuka menu **Laporan** melalui *hidden sidebar* dan memilih mode **Periode Gaji**.
2. Owner memilih periode berjalan atau rentang tanggal kustom, lalu memeriksa ringkasan pemasukan, pengeluaran operasional riil, HPP, dan kalkulasi pembagian profit Fajrin & Ayong.
3. Setelah dana dibagikan, Owner menekan tombol status pencairan menjadi `"DONE"` untuk masing-masing nama; status tersimpan ke Firestore.
4. Owner menekan **Unduh PDF** atau **Unduh CSV** sebagai arsip laporan periode tersebut.

# 8. Model Data (High-Level)

| **Entitas** | **Field Utama** | **Keterangan** |
| --- | --- | --- |
| **orders** | `id`, `kode`, `nama`, `wa`, `alamat`, `items`, `sepatu`, `layanan`, `harga`, `cat`, `status`, `masuk`, `keluar`, `payments`, `updated_at`, `[customer_token]` | Menyimpan data transaksi order cuci sepatu. `items` berisi array `{sepatu, layanan, harga}` sebagai snapshot harga. `payments` berisi array `{tgl, jml, met}`. |
| **services** | `id`, `nama`, `harga`, `aktif`, `urutan` | Master daftar jenis treatment dan tarif default yang dikelola dari aplikasi. |
| **expenses** | `id`, `tanggal`, `keterangan`, `kategori`, `jumlah`, `created_at` | Catatan pengeluaran operasional riil toko. |
| **payroll** | `key`, `f`, `a`, `updated_at` | Menyimpan status pencairan profit (`DONE`/`Belum`) per kunci periode tanggal (`YYYY-MM-DD_YYYY-MM-DD`). |
| **settings** | `id`, `per_sd`, `per_ed`, `bagi_bahan`, `bagi_tk`, `bagi_f`, `bagi_basis`, `expense_mode`, `rekening_info` | Pengaturan global periode payroll, mode posisi pengeluaran riil pada rumus laba, persentase bagi hasil, dan info rekening agar sinkron antar-perangkat Owner. |
| **customers** *(atau role)* | `[id, nama, wa, alamat, kode_order_terkait]` | Entitas akun/akses pelanggan untuk pengecekan status dan tautan WhatsApp otomatis. |

**Catatan:** field dalam `[tanda kurung siku]` merupakan bagian dari fitur usulan/Fase Lanjutan (Bab 11).

# 9. Kebutuhan Non-Fungsional (Non-Functional Requirements)

- **Desain & Responsivitas :** Mengusung gaya Neo-Brutalism Monokrom (hitam, putih, abu-abu) dengan *hidden sidebar*, ramah layar sentuh (target klik minimal 44×44px), tanpa scroll horizontal, dan mendukung mode terang/gelap.
- **Keamanan & Hak Akses :** Seluruh data di Cloud Firestore hanya dapat dibaca dan ditulis oleh akun Owner yang terautentikasi dan terdaftar pada whitelist Firestore Security Rules; seluruh input teks wajib disanitasi untuk mencegah XSS.
- **Ketahanan Koneksi (Offline-First) :** Memanfaatkan *persistent local cache* Firestore sehingga kasir tetap bisa mencatat order atau melihat daftar saat koneksi internet melambat, lalu otomatis tersinkronisasi saat online kembali.
- **Performa & Ringan :** Bundle frontend tetap minimal (hanya `vite` dan `firebase` SDK sebagai dependensi inti) agar waktu muat awal cepat di jaringan seluler toko.
- **Integritas Data :** Pencegahan duplikasi nomor urut order antar-perangkat dan proteksi agar perubahan harga master layanan tidak merusak nilai transaksi historis.

# 10. Integrasi Pihak Ketiga

| **Layanan** | **Fungsi** | **Catatan** |
| --- | --- | --- |
| **Firebase Authentication** | Autentikasi login akun Owner/Admin (email & password). | Termasuk dalam Firebase Spark Plan (Gratis). |
| **Cloud Firestore** | Penyimpanan database *real-time* untuk order, layanan, pengeluaran, payroll, dan pengaturan. | Termasuk dalam Firebase Spark Plan (Gratis). |
| **Vercel / Cloudflare Pages** | Hosting statis & CDN untuk aplikasi web PWA. | Free Tier. |
| **WhatsApp Link / API Gateway** | Pengiriman nota dan tautan cek status cucian otomatis ke pelanggan. | Fase Lanjutan (bersamaan dengan penambahan peran Pelanggan). |

# 11. Fitur Usulan / Fase Lanjutan

- **Peran Pelanggan & Halaman Cek Status Cucian.** Pelanggan dapat membuka tautan atau halaman khusus menggunakan kode order untuk memantau progres cucian (`Masuk`, `Dicuci`, `Selesai`, `Diambil`) serta melihat status pembayaran secara mandiri tanpa menghubungi kasir.
- **Integrasi Tautan & Notifikasi WhatsApp Terhubung Pelanggan.** Pengiriman pesan/tautan WhatsApp (baik untuk kirim nota maupun notifikasi otomatis beserta link halaman cek status saat cucian berstatus `Selesai`) yang ditunda hingga peran Pelanggan resmi ditambahkan.

# 12. Pertanyaan Terbuka / TBD

- **Tarif Layanan yang Masih Rp0 di v1:** Daftar tarif pasti untuk layanan `Big Shoes`, `Slippers/Flat Shoes`, `Leather Deep Clean`, `Cuci Topi`, `Suede Deep Clean`, `XL/L/M Bag Deep Clean`, dan `Unyellowing Deep Clean` (dapat langsung diisi lewat fitur Kelola Layanan saat v2 rilis).
- **Daftar Akun Owner (Whitelist):** Alamat email pasti milik Fajrin dan Ayong yang akan didaftarkan di Firebase Authentication dan di-whitelist pada Firestore Security Rules.

# 13. Glosarium

- **PWA (Progressive Web App) :** Aplikasi web yang dapat dipasang ke layar utama ponsel dan bekerja layaknya aplikasi native dengan dukungan cache offline.
- **Neo-Brutalism Monokrom :** Gaya desain antarmuka dengan kontras hitam-putih-abu, garis tepi tebal, sudut tajam, dan bayangan keras tanpa efek gradasi/blur.
- **Hidden Sidebar :** Menu navigasi samping yang tersembunyi secara default dan dibuka melalui tombol menu agar area kerja utama tetap luas.
- **HPP Operasional :** Harga Pokok Penjualan operasional (alokasi biaya bahan pembersih dan upah tenaga kerja).
- **DP (Down Payment) :** Uang muka yang dibayarkan pelanggan saat menyerahkan sepatu sebelum pelunasan.
- **Piutang :** Total sisa tagihan dari order yang belum dilunasi pelanggan.
- **Snapshot Harga :** Penyimpanan nilai harga layanan pada saat order dibuat agar perubahan tarif di masa depan tidak mengubah catatan transaksi lama.

---

*Dokumen ini merupakan draft sementara dan dapat berubah seiring pembahasan lebih lanjut dengan klien.*
