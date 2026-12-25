# Software Design Document — Cungking.Shoescleaning Kasir v2

**Referensi PRD:** [PRD-Cungking-Shoescleaning-v2.md](./PRD-Cungking-Shoescleaning-v2.md)  
**Tanggal:** 24 Desember 2026  
**Status:** Siap Review

---

## 1. Tujuan & Pendekatan Arsitektur

Membangun aplikasi web kasir **v2** yang siap dipakai langsung secara *multi-device* dan *real-time* oleh Owner (**Fajrin & Ayong**), tanpa *over-engineering* dan dengan biaya operasional Rp0.

### Keputusan Arsitektur (Ringkas & Anti-Bloat)
- **Frontend:** **Vite + TypeScript + CSS murni** (hanya **2 dependensi inti**: `vite` sebagai devDependency dan `firebase` sebagai runtime dependency). Tanpa framework UI (React/Vue/Tailwind), tanpa router/state library eksternal.
- **Backend & Database:** **Firebase Spark Plan (Gratis)** — **Firebase Authentication** (Email/Password) + **Cloud Firestore** dengan `persistentLocalCache()` bawaan SDK v10+ untuk ketahanan offline.
- **Hosting:** **Cloudflare Pages** untuk tahap *staging/testing*, lalu **Vercel** untuk produksi (keduanya melayani *static build* `dist/` dari Vite secara gratis tanpa konfigurasi server).
- **Generator Nota & PDF:** Mempertahankan generator **HTML5 Canvas** (Nota PNG gaya v1) dan **generator PDF biner (`mkPDF`)** bawaan tanpa library eksternal.

### Non-Goals (Dibatasi Sengaja di v2)
- Tidak ada backend server terpisah (Rust/Node/Cloud Functions).
- Tidak ada peran Kasir non-owner atau halaman/tautan WhatsApp khusus Pelanggan (masuk Fase Lanjutan sesuai PRD Bab 11).

---

## 2. Struktur Proyek (Modular & Minimal)

```text
cungking-kasir-v2/
├── index.html                  # Shell HTML, font Oswald/Space Grotesk/JetBrains Mono, PWA meta
├── public/
│   ├── manifest.webmanifest    # Konfigurasi PWA (installable di HP)
│   └── icons/                  # Ikon aplikasi & logo Cungking
├── src/
│   ├── main.ts                 # Entry point, auth state listener, boot app
│   ├── firebase.ts             # Inisialisasi Firebase App, Auth, Firestore (persistentLocalCache)
│   ├── types.ts                # Interface TypeScript (Order, Service, Expense, Settings, Payroll)
│   ├── store.ts                # State lokal reaktif + listener onSnapshot Firestore
│   ├── router.ts               # Navigasi halaman berbasis hash/state + sidebar state
│   ├── utils/
│   │   ├── format.ts           # Format Rupiah (rp), tanggal (ymd, dmy, tgl), escape HTML (esc)
│   │   ├── calc.ts             # Kalkulasi sisa bayar, omzet, HPP, laba (2 mode), bagi hasil
│   │   ├── nota-png.ts         # Generator Nota PNG gaya v1 (Canvas) + Web Share / Download
│   │   ├── report-pdf.ts       # Generator Laporan PDF (mkPDF) & ekspor CSV
│   │   └── import-data.ts      # Validasi & batch import data JSON/CSV dari v1 ke Firestore
│   ├── ui/
│   │   ├── icons.ts            # Kumpulan inline SVG 1.5px/2px stroke (nol emoji)
│   │   ├── layout.ts           # Header + Hidden Sidebar (mobile drawer / desktop icon rail)
│   │   ├── modal.ts            # Modal reusable (Bayar, Detail/Edit Order, Konfirmasi Batal, Nota)
│   │   └── toast.ts            # Notifikasi singkat (toast)
│   ├── views/
│   │   ├── login.ts            # Halaman Login Owner
│   │   ├── dashboard.ts        # Beranda (metrik hari ini & status berjalan)
│   │   ├── order-new.ts        # Form Order Baru (multi-sepatu, snapshot harga layanan)
│   │   ├── order-list.ts       # Daftar Order, filter status (termasuk Dibatalkan), pencarian
│   │   ├── services.ts         # Kelola Daftar Layanan & Tarif
│   │   ├── expenses.ts         # Catat & Kelola Pengeluaran Operasional Riil
│   │   ├── reports.ts          # Laporan Harian & Periode Gaji + Bagi Hasil + Ekspor
│   │   └── settings.ts         # Master Pengaturan (payroll, mode pengeluaran, bagi hasil, import)
│   └── styles/
│       └── main.css            # Design tokens Neo-Brutalism Monokrom + responsive layout
├── firestore.rules             # Aturan keamanan database di sisi server Firebase
├── package.json
└── tsconfig.json
```

---

## 3. Sistem Desain UI/UX — Soft Bento Pill-UI (TaskOrbit / Helix Style)

### 3.1 Token Warna & Prinsip Visual
Mengadopsi desain **Soft Bento Pill-UI** modern yang bersih, lega, dan kontras: latar abu-abu lembut, kartu putih dengan sudut membulat besar (`22px`–`24px`) dan bayangan halus tanpa border tebal, dipadukan dengan aksen **Electric Lime (`#C6FF5E`)** dan **Charcoal (`#111315`)** untuk tombol kapsul (*pill*) serta kartu ringkasan gelap (`#141517`).

| Token CSS | Light Mode | Dark Mode | Penggunaan |
| --- | --- | --- | --- |
| `--bg` | `#F5F6F4` | `#0F1012` | Latar belakang kanvas utama |
| `--surface` | `#FFFFFF` | `#181A1D` | Kartu Bento, modal |
| `--surface-alt` | `#ECEEEB` | `#23262A` | Chip filter, tombol ikon bulat, input |
| `--ink` | `#111315` | `#F5F6F4` | Teks utama, tombol pill primer, ikon rail aktif |
| `--ink-muted` | `#71767C` | `#9CA3AF` | Label sekunder, subtitle |
| `--lime` | `#C6FF5E` | `#B8F24E` | Kartu highlight, pill status aktif di topbar, badge positif |
| `--dark-card` | `#141517` | `#1E2024` | Topbar status pill & panel ringkasan gelap |
| `--danger-bg` | `#FFE2E0` | `#3B1E20` | Badge piutang / status dibatalkan |

### 3.2 Tipografi
- **Heading & Angka KPI:** `'Plus Jakarta Sans', system-ui, sans-serif` (bobot ringan `400`–`500` untuk angka besar dan judul halaman, `600`–`700` untuk label tombol/badge).
- **Body & Form:** `'Plus Jakarta Sans', system-ui, sans-serif` (`14px`–`15px`, *line-height* `1.5`).
- **Kode Order & Nominal Tabel:** `'JetBrains Mono', ui-monospace, monospace` (angka *tabular*).

### 3.3 Navigasi: Top Pill Navbar (Full-Width)
- **Topbar:** Logo brand di kiri, **kapsul navbar gelap (`#141517`)** di tengah berisi seluruh 7 menu utama (item aktif disorot **Electric Lime `#C6FF5E`** dengan teks gelap), serta ringkasan omzet hari ini, tombol mode terang/gelap, dan tombol keluar di kanan.
- **Full-Screen Layout:** Konten utama mengisi lebar penuh layar (*full-width* & *full-height* pada desktop) tanpa sidebar samping, dan di perangkat mobile navbar kapsul otomatis menyesuaikan secara responsif.

---

## 4. Desain Data & Logika Bisnis (Firestore)

### 4.1 Koleksi Firestore
1. **`orders/{orderId}`**
   - `id`, `kode` (`CSC-YYMMDD-NNN`), `nama`, `wa`, `alamat`
   - `items`: `Array<{ sepatu: string, layanan: string, harga: number }>` *(snapshot harga saat transaksi)*
   - `sepatu`, `layanan`, `harga` *(total)*, `cat`
   - `status`: `"Masuk" | "Dicuci" | "Selesai" | "Diambil" | "Dibatalkan"`
   - `masuk` (ISO string), `keluar` (ISO string | null), `cancelled_at` (ISO string | null)
   - `payments`: `Array<{ tgl: string, jml: number, met: "Tunai" | "Transfer" | "QRIS" }>`
2. **`counters/orders_{YYMMDD}`**
   - `seq: number` — digunakan bersama `runTransaction` Firestore saat membuat order baru agar kode `CSC-YYMMDD-NNN` dijamin unik meski 2 HP menyimpan order di detik yang sama.
3. **`services/{serviceId}`**
   - `id`, `nama`, `harga`, `aktif` (`boolean`), `urutan` (`number`)
   - *Seed awal otomatis (jika koleksi kosong):* 14 layanan dari v1 beserta tarif defaultnya.
4. **`expenses/{expenseId}`**
   - `id`, `tanggal` (`YYYY-MM-DD`), `keterangan`, `kategori`, `jumlah` (`number`), `created_at`
5. **`payroll/{periodKey}`**
   - `key` (`YYYY-MM-DD_YYYY-MM-DD`), `f` (`boolean`), `a` (`boolean`), `updated_at`
6. **`settings/global`**
   - `per_sd` (default `12`), `per_ed` (default `13`), `bagi_bahan` (`16.66`), `bagi_tk` (`26.67`), `bagi_f` (`50`), `bagi_basis` (`"terima" | "nilai"`), `expense_mode` (`"after_hpp" | "replace_bahan"`), `rekening_info` (teks BCA/SeaBank untuk nota).

### 4.2 Rumus Laba & Aturan Pembatalan
- **Order `Dibatalkan`:** Seluruh order berstatus `"Dibatalkan"` dikecualikan dari:
  - Hitungan *Cucian Masuk*, *Sedang Dikerjakan*, *Siap Diambil*, dan *Piutang*.
  - Hitungan *Omzet*, *Pemasukan Diterima*, dan *Rekap Layanan* pada Laporan Harian & Periode Gaji.
  - Riwayat order dan catatan pembayaran DP tetap tersimpan di dokumen order dengan label visual `"DIBATALKAN"` untuk transparansi audit.
- **Posisi Pengeluaran Riil (`expense_mode` di `settings/global`):**
  - Mode **`after_hpp`** *(pengurang setelah HPP persentase)*:
    - `HPP = (bahan% + tk%) × Omzet`
    - `Laba Sebelum Biaya Lain = Omzet - HPP`
    - `Laba Final = Laba Sebelum Biaya Lain - Total Pengeluaran Riil`
  - Mode **`replace_bahan`** *(menggantikan persentase bahan & operasional)*:
    - `Tenaga Kerja = tk% × Omzet`
    - `Laba Final = Omzet - Tenaga Kerja - Total Pengeluaran Riil`
  - *Pembagian Profit:* `Fajrin = floor(Laba Final × bagi_f / 100)`, `Ayong = Laba Final - Fajrin`.

### 4.3 Fitur Import Data (v1 → v2)
- Tersedia di halaman **Master & Import**.
- Mendukung unggah file **JSON** (ekspor `localStorage` `csc-orders` dari v1) atau **CSV** dengan format kolom yang sama dengan ekspor CSV v1.
- Menampilkan *preview* jumlah baris valid & duplikat (berdasarkan `kode`) sebelum dieksekusi menggunakan `writeBatch` Firestore (maksimal 500 dokumen per batch).

---

## 5. Keamanan & Firestore Security Rules

- **Autentikasi:** Fitur *Sign-Up* publik dimatikan di Firebase Console. Hanya akun email milik Fajrin dan Ayong yang dibuatkan akses.
- **Firestore Security Rules (`firestore.rules`):**
  - Fungsi `isOwner()` memeriksa `request.auth != null && request.auth.token.email in ["email_fajrin", "email_ayong"]`.
  - Seluruh koleksi (`orders`, `counters`, `services`, `expenses`, `payroll`, `settings`) wajib lolos `isOwner()` untuk operasi `read` dan `write`.
  - Validasi tipe dasar di Rules: `harga >= 0`, `jumlah > 0`, dan `status in ['Masuk', 'Dicuci', 'Selesai', 'Diambil', 'Dibatalkan']`.
- **Sanitasi Klien:** Semua string input pengguna (nama, sepatu, catatan, nama layanan, keterangan pengeluaran) wajib melewati `esc()` saat dirender ke template HTML, atau dimasukkan melalui `textContent`. Tombol aksi simpan/bayar dikunci (`disabled`) selama transaksi asinkron berjalan untuk mencegah *double submit*.

---

## 6. Rencana Verifikasi Sebelum Rilis

1. **Uji Kalkulasi Unit (`calc.ts`):** Verifikasi perhitungan sisa bayar, blokir status `Diambil` jika `sisa > 0`, pengecualian order `Dibatalkan` dari omzet, serta kedua mode `expense_mode` (`after_hpp` dan `replace_bahan`).
2. **Uji Security Rules:** Pastikan permintaan tanpa login atau email di luar whitelist ditolak oleh Firestore.
3. **Uji Responsivitas & Nota PNG:** Cek *icon-only rail* + *hover bubble chat* di desktop, *hidden drawer* di mobile, mode gelap/terang, serta hasil render Nota PNG dan PDF.
4. **Deploy Uji Coba:** Build `npm run build` dan deploy ke **Cloudflare Pages** untuk pengujian lapangan di HP Owner sebelum dipindahkan ke **Vercel**.
