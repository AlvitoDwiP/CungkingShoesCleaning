import * as XLSX from "xlsx";
import type { Order, OrderStatus, Payment, PaymentMethod } from "../types";

const VALID_STATUS: OrderStatus[] = [
  "Masuk",
  "Dicuci",
  "Selesai",
  "Diambil",
  "Dibatalkan",
];

const MONTH_MAP: Record<string, string> = {
  jan: "01", januari: "01", january: "01",
  feb: "02", februari: "02", february: "02",
  mar: "03", maret: "03", march: "03",
  apr: "04", april: "04",
  mei: "05", may: "05",
  jun: "06", juni: "06", june: "06",
  jul: "07", juli: "07", july: "07",
  agu: "08", ags: "08", agustus: "08", aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  okt: "10", oktober: "10", oct: "10", october: "10",
  nov: "11", november: "11",
  des: "12", desember: "12", dec: "12", december: "12",
};

export interface ImportFailure {
  row: number;
  label: string;
  reason: string;
  kind: "duplicate" | "invalid";
}

export interface ImportPreview {
  valid: Order[];
  duplicates: number;
  skipped: number;
  totalRows: number;
  failures: ImportFailure[];
}

export interface ImportOptions {
  year?: number;
  existingSignatures?: Set<string>;
}

export function buildOrderSignature(o: Pick<Order, "nama" | "sepatu" | "masuk" | "harga">): string {
  return `${o.nama.trim().toLowerCase()}|${o.sepatu.trim().toLowerCase()}|${o.masuk.slice(0, 10)}|${o.harga}`;
}

function parseCSVLine(line: string, delimiter = ","): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function cleanCell(v: unknown): string {
  return String(v ?? "")
    .replace(/\u200b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSheetDate(raw: string, year: number, fallback: string | null = null): string | null {
  const s = raw.trim();
  if (!s) return fallback;

  // ISO YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YY (SheetJS raw:false)
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    let y = slash[3] ? Number(slash[3]) : year;
    if (y < 100) y += 2000;
    // Assume DD/MM if first > 12, else DD/MM for ID locale
    const day = a > 12 ? a : b > 12 ? b : a;
    const mon = a > 12 ? b : b > 12 ? a : b;
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // "27 Oktober" or "2 Nov 2026" or "27-Oct-2026"
  const text = s.toLowerCase().replace(/[-,]/g, " ").replace(/\s+/g, " ").trim();
  const m = text.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{2,4}))?$/);
  if (m) {
    const day = Number(m[1]);
    const mon = MONTH_MAP[m[2]];
    let y = m[3] ? Number(m[3]) : year;
    if (y < 100) y += 2000;
    if (mon && day >= 1 && day <= 31) {
      return `${y}-${mon}-${String(day).padStart(2, "0")}`;
    }
  }

  return fallback;
}

function parsePrice(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function mapSheetPayment(raw: string, isDone: boolean): PaymentMethod | "" {
  const v = raw.toLowerCase();
  if (v.includes("qris")) return "QRIS";
  if (v.includes("tf") || v.includes("transfer")) return "Transfer";
  if (v.includes("cash") || v.includes("tunai") || isDone) return "Tunai";
  return "";
}

function mapSheetStatus(raw: string): OrderStatus {
  const v = raw.toUpperCase();
  if (v === "DONE" || v === "DIAMBIL") return "Diambil";
  if (v === "SELESAI") return "Selesai";
  if (v === "BATAL" || v === "DIBATALKAN") return "Dibatalkan";
  return "Dicuci";
}

function findCscHeaderRow(rows: string[][]): {
  rowIdx: number;
  cols: {
    no: number;
    barang: number;
    pemilik: number;
    treatment: number;
    masuk: number;
    selesai: number;
    harga: number;
    bayar: number;
    status: number;
    cat: number;
  };
} | null {
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const row = rows[i].map((c) => c.toLowerCase());
    const idxBarang = row.findIndex((c) => c.includes("nama/jenis barang") || c.includes("jenis barang"));
    const idxPemilik = row.findIndex((c) => c.includes("nama pemilik") || c === "pemilik");
    if (idxBarang >= 0 && idxPemilik >= 0) {
      const idxNo = row.findIndex((c) => c === "no" || c === "no.");
      const idxTreat = row.findIndex((c) => c.includes("treatment") || c.includes("layanan"));
      const idxMasuk = row.findIndex((c) => c.includes("tanggal masuk") || c.includes("tgl masuk"));
      const idxSelesai = row.findIndex((c) => c.includes("tanggal selesai") || c.includes("tgl selesai"));
      const idxHarga = row.findIndex((c) => c.includes("harga") || c.includes("total"));
      const idxBayar = row.findIndex((c) => c.includes("pembayaran") || c.includes("bayar"));
      const idxStatus = row.findIndex((c) => c === "status");
      const idxCat = row.findIndex((c) => c.includes("catatan"));
      return {
        rowIdx: i,
        cols: {
          no: idxNo >= 0 ? idxNo : 0,
          barang: idxBarang,
          pemilik: idxPemilik,
          treatment: idxTreat >= 0 ? idxTreat : idxPemilik + 1,
          masuk: idxMasuk >= 0 ? idxMasuk : idxPemilik + 2,
          selesai: idxSelesai >= 0 ? idxSelesai : idxPemilik + 3,
          harga: idxHarga >= 0 ? idxHarga : idxPemilik + 4,
          bayar: idxBayar >= 0 ? idxBayar : idxPemilik + 5,
          status: idxStatus >= 0 ? idxStatus : idxPemilik + 6,
          cat: idxCat >= 0 ? idxCat : idxPemilik + 7,
        },
      };
    }
  }
  return null;
}

function parseCscSheetRows(
  rows: string[][],
  seenCodes: Set<string>,
  seenSigs: Set<string>,
  year: number,
  seedCounter: { n: number }
): ImportPreview {
  const valid: Order[] = [];
  const failures: ImportFailure[] = [];
  let duplicates = 0;
  let skipped = 0;

  const header = findCscHeaderRow(rows);
  if (!header) {
    return {
      valid,
      duplicates,
      skipped: rows.length > 0 ? 1 : 0,
      totalRows: rows.length,
      failures: rows.length > 0
        ? [{ row: 1, label: "Header", reason: "Header kolom CSC tidak ditemukan", kind: "invalid" }]
        : [],
    };
  }

  let lastDate: string | null = null;
  const { cols } = header;

  for (let i = header.rowIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const noStr = cleanCell(r[cols.no]);
    const sepatu = cleanCell(r[cols.barang]);
    const nama = cleanCell(r[cols.pemilik]);

    // Skip footer/summary rows (TOTAL OMZET, HPP, LABA, or blank separator rows)
    if (!/^\d+$/.test(noStr)) continue;
    if (!sepatu && !nama) {
      skipped++;
      failures.push({
        row: i + 1,
        label: `No. ${noStr}`,
        reason: "Nama pemilik dan barang kosong",
        kind: "invalid",
      });
      continue;
    }

    const rowLabel = [nama || "-", sepatu || "-"].join(" · ");
    const layanan = cleanCell(r[cols.treatment]) || "Deep Clean";
    const masuk = parseSheetDate(cleanCell(r[cols.masuk]), year, lastDate);
    if (!masuk) {
      skipped++;
      failures.push({
        row: i + 1,
        label: rowLabel,
        reason: "Tanggal masuk kosong atau tidak dikenali",
        kind: "invalid",
      });
      continue;
    }
    lastDate = masuk;

    const selesai = parseSheetDate(cleanCell(r[cols.selesai]), year, null);
    const harga = parsePrice(cleanCell(r[cols.harga]));
    const status = mapSheetStatus(cleanCell(r[cols.status]));
    const isDone = status === "Diambil";
    const payMet = mapSheetPayment(cleanCell(r[cols.bayar]), isDone);
    const cat = cleanCell(r[cols.cat]);

    const sig = buildOrderSignature({ nama, sepatu, masuk, harga });
    if (seenSigs.has(sig)) {
      duplicates++;
      failures.push({
        row: i + 1,
        label: rowLabel,
        reason: "Sudah ada di database (duplikat)",
        kind: "duplicate",
      });
      continue;
    }
    seenSigs.add(sig);

    const yymmdd = masuk.replace(/-/g, "").slice(2);
    let kode = `CSC-${yymmdd}-IMP${noStr.padStart(2, "0")}`;
    while (seenCodes.has(kode)) {
      seedCounter.n++;
      kode = `CSC-${yymmdd}-IMP${String(seedCounter.n).padStart(3, "0")}`;
    }
    seenCodes.add(kode);

    valid.push({
      id: `imp_${Date.now()}_${seedCounter.n++}_${i}`,
      kode,
      nama: nama || "-",
      wa: "-",
      alamat: "-",
      items: [{ sepatu: sepatu || "-", layanan, harga }],
      sepatu: sepatu || "-",
      layanan,
      harga,
      cat,
      status,
      masuk,
      keluar: isDone ? selesai || masuk : null,
      deadline: selesai || masuk,
      payments: payMet ? [{ tgl: masuk, jml: harga, met: payMet, pemegang: "Kas CSC" }] : [],
    });
  }

  return {
    valid,
    duplicates,
    skipped,
    totalRows: valid.length + duplicates + skipped,
    failures,
  };
}

function parseJsonImport(content: string, seen: Set<string>): ImportPreview {
  const valid: Order[] = [];
  const failures: ImportFailure[] = [];
  let duplicates = 0;
  let skipped = 0;

  const raw = JSON.parse(content) as unknown;
  const list = Array.isArray(raw) ? raw : [];
  for (let idx = 0; idx < list.length; idx++) {
    const item = list[idx];
    if (!item || typeof item !== "object") {
      skipped++;
      failures.push({ row: idx + 1, label: `Item #${idx + 1}`, reason: "Format JSON bukan objek", kind: "invalid" });
      continue;
    }
    const r = item as Record<string, unknown>;
    const nama = String(r.nama || "").trim();
    const kode = String(r.kode || "").trim();
    const harga = Number(r.harga) || 0;
    if (!nama || !kode || harga < 0) {
      skipped++;
      failures.push({
        row: idx + 1,
        label: nama || kode || `Item #${idx + 1}`,
        reason: "Nama, kode, atau harga tidak valid",
        kind: "invalid",
      });
      continue;
    }
    if (seen.has(kode)) {
      duplicates++;
      failures.push({
        row: idx + 1,
        label: `${nama} (${kode})`,
        reason: "Kode order sudah ada (duplikat)",
        kind: "duplicate",
      });
      continue;
    }
    seen.add(kode);

    const status = VALID_STATUS.includes(r.status as OrderStatus)
      ? (r.status as OrderStatus)
      : "Masuk";
    const items =
      Array.isArray(r.items) && r.items.length > 0
        ? (r.items as Order["items"])
        : [{ sepatu: String(r.sepatu || "-"), layanan: String(r.layanan || "-"), harga }];
    const payments = Array.isArray(r.payments) ? (r.payments as Payment[]) : [];

    valid.push({
      id: String(r.id || `imp_${Date.now()}_${valid.length}`),
      kode,
      nama,
      wa: String(r.wa || ""),
      alamat: String(r.alamat || ""),
      items,
      sepatu: String(r.sepatu || items.map((x) => x.sepatu).join(", ")),
      layanan: String(r.layanan || items.map((x) => x.layanan).join(", ")),
      harga,
      cat: String(r.cat || ""),
      status,
      masuk: String(r.masuk || new Date().toISOString()),
      keluar: r.keluar ? String(r.keluar) : null,
      payments,
    });
  }
  return { valid, duplicates, skipped, totalRows: list.length, failures };
}

function parseLegacyCsvRows(rows: string[][], seen: Set<string>): ImportPreview {
  const valid: Order[] = [];
  const failures: ImportFailure[] = [];
  let duplicates = 0;
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (cols.length < 9) {
      skipped++;
      failures.push({ row: i + 1, label: cols[2] || cols[0] || `Baris ${i + 1}`, reason: "Kolom kurang dari 9", kind: "invalid" });
      continue;
    }
    const [kode, tglMasuk, nama, sepatu, layanan, totalStr, dibayarStr, , statusRaw, tglKeluar] =
      cols;
    if (!kode.trim() || !nama.trim()) {
      skipped++;
      failures.push({ row: i + 1, label: nama || kode || `Baris ${i + 1}`, reason: "Kode atau nama kosong", kind: "invalid" });
      continue;
    }
    if (seen.has(kode.trim())) {
      duplicates++;
      failures.push({ row: i + 1, label: `${nama.trim()} (${kode.trim()})`, reason: "Kode order sudah ada (duplikat)", kind: "duplicate" });
      continue;
    }
    seen.add(kode.trim());

    const harga = Math.max(0, Number(totalStr) || 0);
    const dibayar = Math.max(0, Number(dibayarStr) || 0);
    const status = VALID_STATUS.includes(statusRaw as OrderStatus)
      ? (statusRaw as OrderStatus)
      : "Masuk";
    const masukIso = tglMasuk
      ? new Date(`${tglMasuk}T09:00:00`).toISOString()
      : new Date().toISOString();
    const keluarIso = tglKeluar ? new Date(`${tglKeluar}T17:00:00`).toISOString() : null;

    valid.push({
      id: `imp_${Date.now()}_${i}`,
      kode: kode.trim(),
      nama: nama.trim(),
      wa: "",
      alamat: "",
      items: [{ sepatu: sepatu || "-", layanan: layanan || "-", harga }],
      sepatu: sepatu || "-",
      layanan: layanan || "-",
      harga,
      cat: "",
      status,
      masuk: masukIso,
      keluar: keluarIso,
      payments: dibayar > 0 ? [{ tgl: masukIso, jml: dibayar, met: "Tunai" }] : [],
    });
  }

  return { valid, duplicates, skipped, totalRows: Math.max(0, rows.length - 1), failures };
}

export function parseImportFile(
  content: string | ArrayBuffer,
  filename: string,
  existingCodes: Set<string>,
  options: ImportOptions = {}
): ImportPreview {
  const seen = new Set<string>(existingCodes);
  const seenSigs = new Set<string>(options.existingSignatures || []);
  const year = options.year || new Date().getFullYear();
  const lower = filename.toLowerCase();

  if (lower.endsWith(".json") && typeof content === "string") {
    return parseJsonImport(content, seen);
  }

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const buf =
      typeof content === "string"
        ? new TextEncoder().encode(content).buffer
        : content;
    const wb = XLSX.read(buf, { type: "array" });
    const out: ImportPreview = { valid: [], duplicates: 0, skipped: 0, totalRows: 0, failures: [] };
    const counter = { n: 1 };
    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: false,
        defval: "",
      });
      const rows = rawRows.map((r) => r.map(cleanCell));
      if (!rows.length) continue;
      const res = findCscHeaderRow(rows)
        ? parseCscSheetRows(rows, seen, seenSigs, year, counter)
        : parseLegacyCsvRows(rows, seen);
      out.valid.push(...res.valid);
      out.duplicates += res.duplicates;
      out.skipped += res.skipped;
      out.totalRows += res.totalRows;
      out.failures.push(...res.failures);
    }
    return out;
  }

  const text =
    typeof content === "string"
      ? content
      : new TextDecoder("utf-8").decode(new Uint8Array(content));
  const lines = text
    .replace(/^\ufeff/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return { valid: [], duplicates: 0, skipped: 0, totalRows: 0, failures: [] };

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const rows = lines.map((l) => parseCSVLine(l, delimiter).map(cleanCell));

  if (findCscHeaderRow(rows)) {
    return parseCscSheetRows(rows, seen, seenSigs, year, { n: 1 });
  }
  return parseLegacyCsvRows(rows, seen);
}
