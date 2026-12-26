import { importOrdersBatch, importSpreadsheetRealData, saveSettings, state } from "../store";
import type { ExpenseMode, OmzetBasis, Settings } from "../types";
import { icons } from "../ui/icons";
import { confirmModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc, parseDec, rp, tglShort } from "../utils/format";
import { buildOrderSignature, parseImportFile, type ImportPreview } from "../utils/import-data";
import { bindDropPoints, renderDropPoints } from "./drop-points";
import { bindEmployees, renderEmployees } from "./employees";
import { bindNotaEditor, renderNotaEditor, resetNotaDraft } from "./nota-editor";
import { bindServices, renderServices } from "./services";

export type MasterTab = "payroll" | "services" | "employees" | "drops" | "nota" | "import" | null;

let activeMasterTab: MasterTab = null;
let pendingImport: ImportPreview | null = null;

export function getMasterTab(): MasterTab {
  return activeMasterTab;
}

export function setMasterTab(tab: MasterTab): void {
  activeMasterTab = tab;
}

function renderMasterHub(): string {
  return `
    <div class="page-medium">
      <div class="sec-head">
        <div>
          <h2 class="sec-title">Master Data &amp; Pengaturan</h2>
          <p class="muted" style="margin:4px 0 0">Pilih sub-fitur yang ingin dikelola terlebih dahulu.</p>
        </div>
      </div>

      <div class="bento-2" style="margin-top:16px">
        <div class="bento-card lime-card lead-card" data-master-tab="payroll" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip dark-ink">Konfigurasi</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Payroll &amp; Rumus Laba</div>
            <div class="task-sub" style="margin-top:6px">
              Atur tanggal payroll, persentase HPP &amp; bagi hasil, mode pengeluaran riil, dan info rekening.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Buka Pengaturan</span>
            <span class="circle-action-dark">${icons.settings()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-master-tab="services" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Katalog (${state.services.length})</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Tipe Cuci &amp; Harga</div>
            <div class="task-sub" style="margin-top:6px">
              Tambah, ubah tarif, aktifkan/nonaktifkan, atau hapus jenis treatment cuci sepatu.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Kelola Treatment</span>
            <span class="circle-action-dark">${icons.services()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-master-tab="employees" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Tim (${state.employees.length})</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Karyawan &amp; Gaji</div>
            <div class="task-sub" style="margin-top:6px">
              Kelola data karyawan dan patok nominal gaji tetap per periode payroll.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Kelola Tim</span>
            <span class="circle-action-dark">${icons.baru()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-master-tab="drops" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Mitra (${state.dropPoints.length})</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Drop Sepatu</div>
            <div class="task-sub" style="margin-top:6px">
              Tambah, ubah nama, atau hapus titik drop mitra kerja sama (Gym, Barbershop, Coffee Shop, dll.).
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Kelola Drop</span>
            <span class="circle-action-dark">${icons.list()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-master-tab="nota" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Tampilan</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Edit Nota</div>
            <div class="task-sub" style="margin-top:6px">
              Atur judul, rekening, QRIS, logo, ucapan footer, catatan, dan tema warna nota dengan live preview.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Kustomisasi Nota</span>
            <span class="circle-action-dark">${icons.summary()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-master-tab="import" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Migrasi</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Import Data Sheet</div>
            <div class="task-sub" style="margin-top:6px">
              Impor riwayat order dari file Excel (.xlsx), CSV Google Sheets, atau JSON dengan preview otomatis.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Unggah File</span>
            <span class="circle-action-dark">${icons.list()}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderPayrollTab(): string {
  const s = state.settings;
  return `
    <div class="card">
      <div class="row">
        <div>
          <label for="st-sd">Tanggal Mulai Payroll (1–28)</label>
          <input id="st-sd" class="mono" type="number" min="1" max="28" value="${s.per_sd}">
        </div>
        <div>
          <label for="st-ed">Tanggal Berakhir Payroll (Bulan Berikutnya, 1–28)</label>
          <input id="st-ed" class="mono" type="number" min="1" max="28" value="${s.per_ed}">
        </div>
      </div>

      <div class="row">
        <div>
          <label for="st-bahan">HPP Bahan &amp; Operasional (%)</label>
          <input id="st-bahan" class="mono" inputmode="decimal" value="${s.bagi_bahan}">
        </div>
        <div>
          <label for="st-tk">Tenaga Kerja (%)</label>
          <input id="st-tk" class="mono" inputmode="decimal" value="${s.bagi_tk}">
        </div>
      </div>

      <div class="row">
        <div>
          <label for="st-f">Bagian Profit Fajrin (%)</label>
          <input id="st-f" class="mono" inputmode="decimal" value="${s.bagi_f}">
        </div>
        <div>
          <label for="st-kas">Sisihkan Kas CSC (% dari Laba)</label>
          <input id="st-kas" class="mono" inputmode="decimal" value="${s.bagi_kas ?? 0}">
        </div>
      </div>

      <label for="st-basis">Dasar Perhitungan Omzet</label>
      <select id="st-basis">
        <option value="terima" ${s.bagi_basis === "terima" ? "selected" : ""}>Pemasukan diterima</option>
        <option value="nilai" ${s.bagi_basis === "nilai" ? "selected" : ""}>Nilai order masuk</option>
      </select>

      <label for="st-expmode">Posisi Pengeluaran Riil dalam Rumus Laba</label>
      <select id="st-expmode">
        <option value="after_hpp" ${s.expense_mode === "after_hpp" ? "selected" : ""
    }>Mengurangi laba setelah HPP persentase (Bahan + TK)</option>
        <option value="replace_bahan" ${s.expense_mode === "replace_bahan" ? "selected" : ""
    }>Menggantikan persentase Bahan &amp; Operasional (hanya potong TK % + Pengeluaran Riil)</option>
      </select>

      <div class="row">
        <div>
          <label for="st-bca">Rekening BCA (Tampil di Nota)</label>
          <input id="st-bca" value="${esc(s.rekening_bca)}">
        </div>
        <div>
          <label for="st-sea">Rekening SeaBank (Tampil di Nota)</label>
          <input id="st-sea" value="${esc(s.rekening_seabank)}">
        </div>
      </div>

      <div class="acts" style="margin-top:18px;justify-content:flex-end">
        <button class="btn" id="btn-save-settings" type="button">Simpan Pengaturan</button>
      </div>
    </div>
  `;
}

function renderImportPreviewBox(preview: ImportPreview): string {
  const validRows = preview.valid
    .map(
      (o, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:8px 10px;border-bottom:1px solid var(--border);font-size:12.5px">
        <div style="min-width:0;flex:1">
          <div style="font-weight:700;word-break:break-word">${idx + 1}. ${esc(o.nama)}</div>
          <div class="muted" style="font-size:12px;word-break:break-word">${esc(o.sepatu)} · ${esc(o.layanan)}</div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div class="mono" style="font-weight:700">${rp(o.harga)}</div>
          <div class="muted" style="font-size:11.5px">${tglShort(o.masuk)}</div>
        </div>
      </div>`
    )
    .join("");

  const failRows = preview.failures
    .map(
      (f) => `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 10px;border-bottom:1px solid var(--border);font-size:12.5px">
        <div style="min-width:0;flex:1">
          <div style="font-weight:700;word-break:break-word">Baris ${f.row}: ${esc(f.label)}</div>
          <div style="font-size:12px;color:${f.kind === "duplicate" ? "#b45309" : "var(--coral-ink)"}">${esc(f.reason)}</div>
        </div>
        <span style="flex-shrink:0;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:${f.kind === "duplicate" ? "rgba(245,158,11,.14)" : "rgba(239,68,68,.12)"};color:${f.kind === "duplicate" ? "#b45309" : "var(--coral-ink)"}">
          ${f.kind === "duplicate" ? "Duplikat" : "Gagal"}
        </span>
      </div>`
    )
    .join("");

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:12px">
      <div class="extra-item-box" style="margin:0;padding:10px 12px">
        <div class="muted" style="font-size:11.5px">Total Terbaca</div>
        <div class="mono" style="font-size:18px;font-weight:800">${preview.totalRows}</div>
      </div>
      <div class="extra-item-box" style="margin:0;padding:10px 12px;border-color:rgba(21,128,61,.28)">
        <div class="muted" style="font-size:11.5px">Bisa Diimpor</div>
        <div class="mono" style="font-size:18px;font-weight:800;color:#15803d">${preview.valid.length}</div>
      </div>
      <div class="extra-item-box" style="margin:0;padding:10px 12px;border-color:${preview.failures.length ? "rgba(239,68,68,.3)" : "var(--border)"}">
        <div class="muted" style="font-size:11.5px">Gagal / Duplikat</div>
        <div class="mono" style="font-size:18px;font-weight:800;color:${preview.failures.length ? "var(--coral-ink)" : "var(--muted)"}">${preview.failures.length}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
      <div class="extra-item-box" style="margin:0;padding:0;overflow:hidden">
        <div style="padding:9px 12px;border-bottom:1px solid var(--border);font-weight:700;font-size:12.5px;display:flex;justify-content:space-between">
          <span>Siap Diimpor</span>
          <span class="mono" style="color:#15803d">${preview.valid.length}</span>
        </div>
        <div style="max-height:220px;overflow-y:auto">
          ${validRows || `<div class="muted" style="padding:12px;font-size:12.5px">Tidak ada baris baru yang siap diimpor.</div>`}
        </div>
      </div>

      <div class="extra-item-box" style="margin:0;padding:0;overflow:hidden">
        <div style="padding:9px 12px;border-bottom:1px solid var(--border);font-weight:700;font-size:12.5px;display:flex;justify-content:space-between">
          <span>Gagal / Dilewati</span>
          <span class="mono" style="color:${preview.failures.length ? "var(--coral-ink)" : "var(--muted)"}">${preview.failures.length}</span>
        </div>
        <div style="max-height:220px;overflow-y:auto">
          ${failRows || `<div class="muted" style="padding:12px;font-size:12.5px">Semua baris valid, tidak ada yang gagal.</div>`}
        </div>
      </div>
    </div>

    ${
      preview.valid.length > 0
        ? `<div class="acts" style="margin-top:12px;justify-content:flex-end">
            <button class="btn sm" id="btn-run-import" type="button">
              ${preview.failures.length > 0 ? `Tetap Impor ${preview.valid.length} Order` : `Impor ${preview.valid.length} Order`}
            </button>
          </div>`
        : `<div class="muted" style="margin-top:10px;font-size:12.5px">Tidak ada order baru yang dapat diimpor dari file ini.</div>`
    }
  `;
}

function renderImportTab(): string {
  return `
    <div class="card">
      <p class="muted" style="margin:0 0 12px;line-height:1.55">
        Unggah file <b>Excel (.xlsx)</b> atau <b>CSV (.csv)</b> hasil unduhan dari Google Sheets untuk menambahkan data order secara massal. Data yang sudah ada otomatis dilewati agar tidak ganda.
      </p>

      <div class="extra-item-box" style="margin:0 0 14px;padding:10px 12px;font-size:12.5px;line-height:1.5">
        <div style="font-weight:700;margin-bottom:4px">Urutan Kolom Spreadsheet</div>
        <div class="muted">No · Nama/Jenis barang · Nama Pemilik · Treatment · Tanggal masuk · Tanggal selesai · Harga · Jenis pembayaran · Status · Catatan</div>
        <div class="muted" style="margin-top:4px;font-size:12px">Mendukung juga file cadangan <code>.json</code>.</div>
      </div>

      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
        <label for="imp-year" style="margin:0;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:var(--muted)">
          Tahun Data
          <input id="imp-year" class="mono" type="number" min="2020" max="2035" value="2026" style="width:84px;padding:7px 10px">
        </label>
        <input id="imp-file" type="file" accept=".xlsx,.xls,.csv,.tsv,.json" style="flex:1;min-width:200px;max-width:100%">
      </div>

      <div id="imp-preview" style="margin-top:12px">
        ${pendingImport ? renderImportPreviewBox(pendingImport) : ""}
      </div>

      <div style="border-top:1px solid var(--border);margin-top:16px;padding-top:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <span class="muted" style="font-size:12px">Sinkronkan ulang data awal spreadsheet CSC (order, pengeluaran, cicilan, investasi &amp; HPP).</span>
        <button class="btn sec sm" id="btn-load-spreadsheet" type="button">Muat Data Asli Spreadsheet</button>
      </div>
    </div>
  `;
}

export function renderSettings(): string {
  if (!activeMasterTab) {
    return renderMasterHub();
  }

  const titles: Record<Exclude<MasterTab, null>, string> = {
    payroll: "Payroll & Rumus Laba",
    services: "Tipe Cuci & Harga",
    employees: "Karyawan & Custom Gaji",
    drops: "Titik Drop Sepatu",
    nota: "Edit Tampilan Nota",
    import: "Import Data Sheet",
  };

  const wrapClass =
    activeMasterTab === "services" ||
    activeMasterTab === "employees" ||
    activeMasterTab === "drops" ||
    activeMasterTab === "nota" ||
    activeMasterTab === "import"
      ? "page-medium"
      : "page-narrow";
  let body = "";
  if (activeMasterTab === "payroll") body = renderPayrollTab();
  else if (activeMasterTab === "services") body = renderServices();
  else if (activeMasterTab === "employees") body = renderEmployees();
  else if (activeMasterTab === "drops") body = renderDropPoints();
  else if (activeMasterTab === "nota") body = renderNotaEditor();
  else body = renderImportTab();

  return `
    <div class="${wrapClass}">
      <div class="sec-head">
        <h2 class="sec-title">${titles[activeMasterTab]}</h2>
      </div>
      ${body}
    </div>
  `;
}

export function bindSettings(rerender: () => void): void {
  document.querySelectorAll<HTMLElement>("[data-master-tab]").forEach((el) => {
    el.onclick = () => {
      activeMasterTab = el.dataset.masterTab as MasterTab;
      if (activeMasterTab === "nota") resetNotaDraft();
      rerender();
    };
  });

  if (!activeMasterTab) return;

  if (activeMasterTab === "services") {
    bindServices();
    return;
  }

  if (activeMasterTab === "employees") {
    bindEmployees();
    return;
  }

  if (activeMasterTab === "drops") {
    bindDropPoints();
    return;
  }

  if (activeMasterTab === "nota") {
    bindNotaEditor(rerender);
    return;
  }

  if (activeMasterTab === "payroll") {
    const saveBtn = document.getElementById("btn-save-settings") as HTMLButtonElement | null;
    if (saveBtn) {
      saveBtn.onclick = async () => {
        const per_sd = Math.min(
          28,
          Math.max(1, Number((document.getElementById("st-sd") as HTMLInputElement).value) || 12)
        );
        const per_ed = Math.min(
          28,
          Math.max(1, Number((document.getElementById("st-ed") as HTMLInputElement).value) || 13)
        );
        const bagi_bahan = Math.min(
          100,
          Math.max(0, parseDec((document.getElementById("st-bahan") as HTMLInputElement).value))
        );
        const bagi_tk = Math.min(
          100,
          Math.max(0, parseDec((document.getElementById("st-tk") as HTMLInputElement).value))
        );
        const bagi_f = Math.min(
          100,
          Math.max(0, parseDec((document.getElementById("st-f") as HTMLInputElement).value))
        );
        const bagi_kas = Math.min(
          100,
          Math.max(0, parseDec((document.getElementById("st-kas") as HTMLInputElement).value))
        );
        const bagi_basis = (document.getElementById("st-basis") as HTMLSelectElement)
          .value as OmzetBasis;
        const expense_mode = (document.getElementById("st-expmode") as HTMLSelectElement)
          .value as ExpenseMode;
        const rekening_bca = (document.getElementById("st-bca") as HTMLInputElement).value.trim();
        const rekening_seabank = (document.getElementById("st-sea") as HTMLInputElement).value.trim();

        if (bagi_bahan + bagi_tk > 100) {
          return toast("Total persentase Bahan + Tenaga Kerja tidak boleh melebihi 100%");
        }

        const next: Settings = {
          ...state.settings,
          id: "global",
          per_sd,
          per_ed,
          bagi_bahan,
          bagi_tk,
          bagi_f,
          bagi_kas,
          bagi_basis,
          expense_mode,
          rekening_bca,
          rekening_seabank,
        };

        saveBtn.disabled = true;
        try {
          await saveSettings(next);
          toast(
            per_ed >= per_sd
              ? "Tersimpan (Catatan: tanggal periode overlap dengan bulan berikutnya)"
              : "Master pengaturan tersimpan"
          );
        } catch {
          toast("Gagal menyimpan pengaturan");
        } finally {
          saveBtn.disabled = false;
        }
      };
    }
    return;
  }

  const loadSpreadsheetBtn = document.getElementById("btn-load-spreadsheet") as HTMLButtonElement | null;
  if (loadSpreadsheetBtn) {
    loadSpreadsheetBtn.onclick = async () => {
      loadSpreadsheetBtn.disabled = true;
      loadSpreadsheetBtn.textContent = "Memuat...";
      try {
        const res = await importSpreadsheetRealData();
        toast(
          `Data asli dimuat: ${res.orders} order, ${res.payroll} tutup buku, ${res.expenses} pengeluaran, ${res.installments} cicilan, ${res.investments} investasi/wishlist, ${res.servicesUpdated} HPP layanan`
        );
        rerender();
      } catch {
        toast("Gagal memuat data asli spreadsheet");
      } finally {
        loadSpreadsheetBtn.disabled = false;
        loadSpreadsheetBtn.textContent = "Muat Data Asli Spreadsheet";
      }
    };
  }

  const fileInput = document.getElementById("imp-file") as HTMLInputElement | null;
  if (fileInput) {
    fileInput.onchange = async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        const yearInput = document.getElementById("imp-year") as HTMLInputElement | null;
        const year = Math.max(2020, Math.min(2035, Number(yearInput?.value) || 2026));
        const existingCodes = new Set(state.orders.map((o) => o.kode));
        const existingSignatures = new Set(state.orders.map((o) => buildOrderSignature(o)));
        const lower = f.name.toLowerCase();
        const content =
          lower.endsWith(".xlsx") || lower.endsWith(".xls")
            ? await f.arrayBuffer()
            : await f.text();
        pendingImport = parseImportFile(content, f.name, existingCodes, {
          year,
          existingSignatures,
        });
        rerender();
      } catch {
        toast("Format file tidak valid");
      }
    };
  }

  const runBtn = document.getElementById("btn-run-import") as HTMLButtonElement | null;
  if (runBtn && pendingImport) {
    runBtn.onclick = async () => {
      if (!pendingImport || !pendingImport.valid.length) return;
      const hasFailures = pendingImport.failures.length > 0;
      const ok = await confirmModal({
        title: hasFailures ? "Sebagian Data Gagal / Dilewati" : "Konfirmasi Import Data",
        message: hasFailures
          ? `Dari total ${pendingImport.totalRows} baris pada file, hanya ${pendingImport.valid.length} order yang bisa diimpor dan ${pendingImport.failures.length} sisanya gagal/dilewati. Jika memaksa import, hanya ${pendingImport.valid.length} order yang akan masuk ke database. Apakah tetap dilanjut?`
          : `Impor ${pendingImport.valid.length} order ke database sekarang?`,
        confirmText: hasFailures ? "Ya, Tetap Lanjut Impor" : "Ya, Jalankan Import",
      });
      if (!ok) return;
      runBtn.disabled = true;
      runBtn.textContent = "Mengimpor...";
      try {
        const count = await importOrdersBatch(pendingImport.valid);
        pendingImport = null;
        toast(`${count} order berhasil diimpor`);
        rerender();
      } catch {
        toast("Gagal mengimpor data");
        runBtn.disabled = false;
        runBtn.textContent = "Jalankan Import";
      }
    };
  }
}
