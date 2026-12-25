import type { Order, OrderStatus, Payment } from "../types";

const VALID_STATUS: OrderStatus[] = [
  "Masuk",
  "Dicuci",
  "Selesai",
  "Diambil",
  "Dibatalkan",
];

export interface ImportPreview {
  valid: Order[];
  duplicates: number;
  skipped: number;
}

function parseCSVLine(line: string): string[] {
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
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseImportFile(
  content: string,
  filename: string,
  existingCodes: Set<string>
): ImportPreview {
  const valid: Order[] = [];
  let duplicates = 0;
  let skipped = 0;
  const seen = new Set<string>(existingCodes);

  if (filename.toLowerCase().endsWith(".json")) {
    const raw = JSON.parse(content) as unknown;
    const list = Array.isArray(raw) ? raw : [];
    for (const item of list) {
      if (!item || typeof item !== "object") {
        skipped++;
        continue;
      }
      const r = item as Record<string, unknown>;
      const nama = String(r.nama || "").trim();
      const kode = String(r.kode || "").trim();
      const harga = Number(r.harga) || 0;
      if (!nama || !kode || harga < 0) {
        skipped++;
        continue;
      }
      if (seen.has(kode)) {
        duplicates++;
        continue;
      }
      seen.add(kode);

      const status = VALID_STATUS.includes(r.status as OrderStatus)
        ? (r.status as OrderStatus)
        : "Masuk";
      const items = Array.isArray(r.items) && r.items.length > 0
        ? (r.items as Order["items"])
        : [
            {
              sepatu: String(r.sepatu || "-"),
              layanan: String(r.layanan || "-"),
              harga,
            },
          ];
      const payments = Array.isArray(r.payments)
        ? (r.payments as Payment[])
        : [];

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
    return { valid, duplicates, skipped };
  }

  // CSV format dari v1: Kode,Tgl Masuk,Nama,Sepatu,Layanan,Total,Dibayar,Sisa,Status,Tgl Keluar
  const lines = content
    .replace(/^\ufeff/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return { valid, duplicates, skipped };

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < 9) {
      skipped++;
      continue;
    }
    const [kode, tglMasuk, nama, sepatu, layanan, totalStr, dibayarStr, , statusRaw, tglKeluar] =
      cols;
    if (!kode.trim() || !nama.trim()) {
      skipped++;
      continue;
    }
    if (seen.has(kode.trim())) {
      duplicates++;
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
    const keluarIso = tglKeluar
      ? new Date(`${tglKeluar}T17:00:00`).toISOString()
      : null;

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
      payments:
        dibayar > 0 ? [{ tgl: masukIso, jml: dibayar, met: "Tunai" }] : [],
    });
  }

  return { valid, duplicates, skipped };
}
