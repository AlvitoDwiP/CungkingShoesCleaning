export type OrderStatus = "Masuk" | "Dicuci" | "Selesai" | "Diambil" | "Dibatalkan";
export type PaymentMethod = "Tunai" | "Transfer" | "QRIS";
export type OmzetBasis = "terima" | "nilai";
export type ExpenseMode = "after_hpp" | "replace_bahan";
export type SalaryType = "tetap" | "persen" | "kombinasi";
export type NotaTheme = "teal" | "mono" | "light" | "custom";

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
  cancelled_at?: string | null;
  nota_downloaded?: boolean;
  payments: Payment[];
}

export interface Service {
  id: string;
  nama: string;
  harga: number;
  estimasi_hari?: number;
  aktif: boolean;
  urutan: number;
}

export interface Expense {
  id: string;
  tanggal: string;
  keterangan: string;
  kategori: string;
  jumlah: number;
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
  services: Array<{ id: string; nama: string; harga: number; estimasi_hari: number }>;
  dropPoints: Array<{ id: string; nama: string; alamat?: string }>;
  wa_admin: string;
  rekening_accounts: string[];
  qris_img: string;
  qris_label: string;
}

export type RouteId =
  | "welcome"
  | "booking"
  | "login"
  | "dash"
  | "baru"
  | "list"
  | "services"
  | "expenses"
  | "lap"
  | "settings";
