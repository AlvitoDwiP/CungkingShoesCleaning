export type OrderStatus = "Masuk" | "Dicuci" | "Selesai" | "Diambil" | "Dibatalkan";
export type PaymentMethod = "Tunai" | "Transfer" | "QRIS";
export type OmzetBasis = "terima" | "nilai";
export type ExpenseMode = "after_hpp" | "replace_bahan";
export type SalaryType = "tetap" | "persen" | "kombinasi";
export type NotaTheme = "teal" | "mono" | "light" | "custom";
export type BookingStatus = "Menunggu" | "Diterima" | "Ditolak";
export type BookingPayChoice = "later" | "dp" | "full";

export interface Employee {
  id: string;
  nama: string;
  posisi: string;
  tipe_gaji: SalaryType;
  gaji_tetap: number;
  gaji_persen: number;
  aktif: boolean;
}

export interface DropPoint {
  id: string;
  nama: string;
  alamat?: string;
  gambar?: string;
  maps_url?: string;
  aktif: boolean;
  urutan: number;
}

export interface OrderItem {
  sepatu: string;
  layanan: string;
  harga: number;
}

export interface Payment {
  tgl: string;
  jml: number;
  met: PaymentMethod;
  pemegang?: string;
}

export interface Order {
  id: string;
  kode: string;
  nama: string;
  wa: string;
  alamat: string;
  drop_point?: string;
  items: OrderItem[];
  sepatu: string;
  layanan: string;
  harga: number;
  cat: string;
  status: OrderStatus;
  masuk: string;
  keluar: string | null;
  deadline?: string;
  planned_date?: string;
  planned_date_original?: string;
  cancelled_at?: string | null;
  nota_downloaded?: boolean;
  payments: Payment[];
}

export interface HppComponentItem {
  id: string;
  bahan: string;
  harga_beli: string;
  qty: string;
  biaya: number;
}

export interface Service {
  id: string;
  nama: string;
  harga: number;
  hpp?: number;
  hpp_items?: HppComponentItem[];
  estimasi_hari?: number;
  gambar?: string;
  deskripsi?: string;
  aktif: boolean;
  urutan: number;
}

export interface Expense {
  id: string;
  tanggal: string;
  keterangan: string;
  kategori: string;
  jumlah: number;
  sumber_dana?: string;
  reimburse_ke?: string;
  reimburse_status?: "Sudah" | "Belum Diganti";
  created_at: string;
}

export interface InstallmentItem {
  id: string;
  nama: string;
  jatuh_tempo: number;
  nominal: number;
  total_bulan: number;
  terbayar_bulan: number;
  catatan?: string;
  aktif: boolean;
  created_at: string;
}

export interface InvestmentItem {
  id: string;
  jenis: "investasi" | "wishlist";
  nama: string;
  pihak: string;
  nominal: number;
  range_harga?: string;
  jumlah?: number;
  status?: string;
  created_at: string;
}

export interface PayrollStatus {
  key: string;
  f: boolean;
  a: boolean;
  emp?: Record<string, boolean>;
  updated_at?: string;
}

export interface Settings {
  id: string;
  per_sd: number;
  per_ed: number;
  bagi_bahan: number;
  bagi_tk: number;
  bagi_f: number;
  bagi_kas?: number;
  bagi_basis: OmzetBasis;
  expense_mode: ExpenseMode;
  rekening_bca: string;
  rekening_seabank: string;
  wa_admin?: string;
  nota_title?: string;
  nota_greeting?: string;
  nota_qris_label?: string;
  nota_footer_title?: string;
  nota_footer_sub?: string;
  nota_tagline?: string;
  nota_ig?: string;
  nota_accounts?: string[];
  nota_socials?: string[];
  nota_note?: string;
  nota_show_kode?: boolean;
  nota_theme?: NotaTheme;
  nota_bg_1?: string;
  nota_bg_2?: string;
  nota_bg_3?: string;
  nota_logo?: string;
  nota_qris_img?: string;
}

export interface PublicCatalog {
  services: Array<{
    id: string;
    nama: string;
    harga: number;
    estimasi_hari: number;
    gambar?: string;
    deskripsi?: string;
  }>;
  dropPoints: Array<{
    id: string;
    nama: string;
    alamat?: string;
    gambar?: string;
    maps_url?: string;
  }>;
  wa_admin: string;
  rekening_accounts: string[];
  qris_img: string;
  qris_label: string;
}

export interface CustomerBooking {
  id: string;
  kode: string;
  nama: string;
  wa: string;
  alamat: string;
  drop_point?: string;
  items: OrderItem[];
  harga: number;
  deadline: string;
  planned_date?: string;
  cat: string;
  pay_choice: BookingPayChoice;
  dp_amount: number;
  bukti_tf?: string;
  foto_sepatu?: string;
  status: BookingStatus;
  reject_reason?: string;
  created_at: string;
  order_id?: string;
}

export interface PublicTracking {
  kode: string;
  nama: string;
  wa_masked: string;
  alamat: string;
  drop_point?: string;
  items: OrderItem[];
  harga: number;
  dibayar: number;
  deadline: string;
  cat: string;
  pay_choice: BookingPayChoice;
  status: OrderStatus | BookingStatus;
  reject_reason?: string;
  confirmed: boolean;
  masuk: string;
  keluar: string | null;
  updated_at: string;
}

export type RouteId =
  | "welcome"
  | "booking"
  | "pantau"
  | "login"
  | "dash"
  | "baru"
  | "list"
  | "services"
  | "expenses"
  | "lap"
  | "settings"
  | "notfound";
