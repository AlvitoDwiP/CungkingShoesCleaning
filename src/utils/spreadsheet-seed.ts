import type { Expense, InstallmentItem, InvestmentItem, Order, PayrollStatus } from "../types";

export const SPREADSHEET_SERVICE_HPP: Record<string, number> = {
  "Deep Clean": 13028,
  "Unyellowing": 6650,
  "Unyellowing Deep Clean": 13028,
  "Slippers/Flat Shoes": 9675,
  "Suede Deep Clean": 13828,
  "Leather Deep Clean": 13250,
  "Big Shoes": 13250,
  "Cuci Topi": 13028,
  "M Bag Deep Clean": 14402,
  "L Bag Deep Clean": 9755,
  "XL Bag Deep Clean": 10693,
  "Reglue Minor": 9335,
  "Reglue": 16285,
  "Fast Clean": 13028,
};

export const SPREADSHEET_EXPENSES: Expense[] = [
  { id: "exp_ss_01", tanggal: "2026-11-07", kategori: "Kemasan & Plastik", keterangan: "Tissue", jumlah: 37000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-07T09:00:00.000Z" },
  { id: "exp_ss_02", tanggal: "2026-11-07", kategori: "Bahan Cuci", keterangan: "Sabun 5 L", jumlah: 269000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Sudah", created_at: "2026-11-07T09:05:00.000Z" },
  { id: "exp_ss_03", tanggal: "2026-11-07", kategori: "Kemasan & Plastik", keterangan: "Kresek", jumlah: 4000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-07T09:10:00.000Z" },
  { id: "exp_ss_04", tanggal: "2026-11-07", kategori: "Kemasan & Plastik", keterangan: "Silica Gel 1KG (2Gr)", jumlah: 20000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-07T09:15:00.000Z" },
  { id: "exp_ss_05", tanggal: "2026-11-15", kategori: "Cicilan", keterangan: "Cicilan Grinder 1x", jumlah: 106000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Sudah", created_at: "2026-11-15T09:00:00.000Z" },
  { id: "exp_ss_06", tanggal: "2026-11-15", kategori: "Cicilan", keterangan: "Cicilan Textile Gun 1x", jumlah: 111000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Sudah", created_at: "2026-11-15T09:05:00.000Z" },
  { id: "exp_ss_07", tanggal: "2026-11-15", kategori: "Peralatan", keterangan: "Mata Bor", jumlah: 34815, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Sudah", created_at: "2026-11-15T09:10:00.000Z" },
  { id: "exp_ss_08", tanggal: "2026-11-15", kategori: "Listrik & Air", keterangan: "Listrik air", jumlah: 30000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-15T09:15:00.000Z" },
  { id: "exp_ss_09", tanggal: "2026-11-15", kategori: "Kemasan & Plastik", keterangan: "Plastik uk L&XL", jumlah: 127000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-15T09:20:00.000Z" },
  { id: "exp_ss_10", tanggal: "2026-11-15", kategori: "Kemasan & Plastik", keterangan: "Silica gel", jumlah: 21000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-15T09:25:00.000Z" },
  { id: "exp_ss_11", tanggal: "2026-11-15", kategori: "Kemasan & Plastik", keterangan: "Tissue", jumlah: 37000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-15T09:30:00.000Z" },
  { id: "exp_ss_12", tanggal: "2026-11-15", kategori: "Lainnya", keterangan: "Sponsor event PES", jumlah: 30000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-15T09:35:00.000Z" },
  { id: "exp_ss_13", tanggal: "2026-11-17", kategori: "Bahan Cuci", keterangan: "Unyellowing", jumlah: 164000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-17T09:00:00.000Z" },
  { id: "exp_ss_14", tanggal: "2026-11-27", kategori: "Peralatan", keterangan: "Sol Vans", jumlah: 37000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-27T09:00:00.000Z" },
  { id: "exp_ss_15", tanggal: "2026-11-27", kategori: "Bahan Cuci", keterangan: "Parfume fama 1L", jumlah: 80000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-11-27T09:05:00.000Z" },
  { id: "exp_ss_16", tanggal: "2026-11-29", kategori: "Peralatan", keterangan: "Sol Yeezy", jumlah: 53000, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-29T09:00:00.000Z" },
  { id: "exp_ss_17", tanggal: "2026-11-30", kategori: "Peralatan", keterangan: "Heat Gun", jumlah: 51500, sumber_dana: "DANA CSC", reimburse_ke: "Ayong", reimburse_status: "Belum Diganti", created_at: "2026-11-30T09:00:00.000Z" },
  { id: "exp_ss_18", tanggal: "2026-12-01", kategori: "Bahan Cuci", keterangan: "Vanish 750ML+Tissue nice", jumlah: 80000, sumber_dana: "DANA CSC", reimburse_ke: "Fajrin", reimburse_status: "Belum Diganti", created_at: "2026-12-01T09:00:00.000Z" },
];

export const SPREADSHEET_INSTALLMENTS: InstallmentItem[] = [
  {
    id: "cic_ss_01",
    nama: "Textile Gun",
    jatuh_tempo: 20,
    nominal: 113000,
    total_bulan: 3,
    terbayar_bulan: 1,
    catatan: "Cicilan 3 bulan (Tgl 20)",
    aktif: true,
    created_at: "2026-11-01T09:00:00.000Z",
  },
  {
    id: "cic_ss_02",
    nama: "Gerinda Dong Cheng",
    jatuh_tempo: 20,
    nominal: 106000,
    total_bulan: 3,
    terbayar_bulan: 1,
    catatan: "Cicilan 3 bulan (Tgl 20)",
    aktif: true,
    created_at: "2026-11-01T09:05:00.000Z",
  },
];

export const SPREADSHEET_INVESTMENTS: InvestmentItem[] = [
  // Rekap Investasi Awal per Pihak (sesuai tabel Presentase Investment)
  { id: "inv_ss_01", jenis: "investasi", nama: "Modal Awal Bahan, Sikat & Perlengkapan (27 item)", pihak: "Fajrin", nominal: 689450, jumlah: 27, status: "Terealisasi", created_at: "2026-10-01T09:00:00.000Z" },
  { id: "inv_ss_02", jenis: "investasi", nama: "Modal Awal Rak, Tripod, Lem, Sabun & Dustbag (12 item)", pihak: "Ayong", nominal: 749952, jumlah: 12, status: "Terealisasi", created_at: "2026-10-01T09:05:00.000Z" },
  { id: "inv_ss_03", jenis: "investasi", nama: "Investasi Alat & Bahan Kas CSC (Textile Gun, Gerinda, Sabun 5L, dll)", pihak: "CSC", nominal: 1333785, jumlah: 11, status: "Terealisasi", created_at: "2026-11-01T09:00:00.000Z" },
  // Wishlist (Soon Yang Di Mau CSC)
  { id: "wish_ss_01", jenis: "wishlist", nama: "Foam Sprayer Pneumatic 1 L", pihak: "CSC", nominal: 0, range_harga: "50k - 60k", jumlah: 1, status: "Terealisasi", created_at: "2026-10-15T09:00:00.000Z" },
  { id: "wish_ss_02", jenis: "wishlist", nama: "Jet Cleaner Uap Bertekanan", pihak: "CSC", nominal: 0, range_harga: "17 JT", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:01:00.000Z" },
  { id: "wish_ss_03", jenis: "wishlist", nama: "Textile Gun", pihak: "CSC", nominal: 0, range_harga: "350k - 500k", jumlah: 1, status: "Terealisasi", created_at: "2026-10-15T09:02:00.000Z" },
  { id: "wish_ss_04", jenis: "wishlist", nama: "Gerinda Mini Dong Cheng + Tools Mata Bor Cleaning", pihak: "CSC", nominal: 0, range_harga: "350k - 500k", jumlah: 1, status: "Terealisasi", created_at: "2026-10-15T09:03:00.000Z" },
  { id: "wish_ss_05", jenis: "wishlist", nama: "Sewa Toko", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:04:00.000Z" },
  { id: "wish_ss_06", jenis: "wishlist", nama: "Body Bag Sablon", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:05:00.000Z" },
  { id: "wish_ss_07", jenis: "wishlist", nama: "Sistem Tracking By Web / Aplikasi", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Terealisasi", created_at: "2026-10-15T09:06:00.000Z" },
  { id: "wish_ss_08", jenis: "wishlist", nama: "Kipas Baling Besi", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:07:00.000Z" },
  { id: "wish_ss_09", jenis: "wishlist", nama: "Kontainer UV (Reglue, Unyellowing)", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:08:00.000Z" },
  { id: "wish_ss_10", jenis: "wishlist", nama: "Tag CSC & Sticker", pihak: "CSC", nominal: 0, range_harga: "-", jumlah: 1, status: "Rencana", created_at: "2026-10-15T09:09:00.000Z" },
];

export const SPREADSHEET_PAYROLL: Record<string, PayrollStatus> = {
  "2026-10-13_2026-11-12": { key: "2026-10-13_2026-11-12", f: true, a: true, emp: {}, updated_at: "2026-11-12T23:59:00.000Z" },
  "2026-11-13_2026-12-12": { key: "2026-11-13_2026-12-12", f: true, a: true, emp: {}, updated_at: "2026-12-12T23:59:00.000Z" },
};


export const SPREADSHEET_ORDERS: Order[] = [];
