import { DEFAULT_SETTINGS, saveSettings, state } from "../store";
import type { NotaTheme, Order, Settings } from "../types";
import { icons } from "../ui/icons";
import { confirmModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc } from "../utils/format";
import {
  generateNotaPNG,
  resolveNotaAccounts,
  resolveNotaSocials,
} from "../utils/nota-png";

const SAMPLE_POOL = [
  { sepatu: "Nike Air Force 1 Putih", layanan: "Deep Clean", harga: 50000 },
  { sepatu: "Vans Old Skool Hitam", layanan: "Unyellowing", harga: 75000 },
  { sepatu: "New Balance 550", layanan: "Fast Clean", harga: 35000 },
  { sepatu: "Adidas Samba OG", layanan: "Deep Clean", harga: 50000 },
  { sepatu: "Converse Chuck 70", layanan: "Reglue", harga: 60000 },
  { sepatu: "Asics Gel-Kayano", layanan: "Repaint", harga: 150000 },
];

function buildSampleOrder(count: number): Order {
  const n = Math.max(1, Math.min(30, Math.round(count) || 2));
  const items = Array.from({ length: n }, (_, i) => {
    const base = SAMPLE_POOL[i % SAMPLE_POOL.length];
    return i < SAMPLE_POOL.length
      ? base
      : { ...base, sepatu: `${base.sepatu} #${i + 1}` };
  });
  const total = items.reduce((sum, x) => sum + x.harga, 0);
  return {
    id: "preview",
    kode: "CS-2026-001",
    nama: "Budi Santoso",
    wa: "081234567890",
    alamat: "Jl. Merdeka No. 12, Malang",
    items,
    sepatu: n > 1 ? `${items[0].sepatu} (+${n - 1})` : items[0].sepatu,
    layanan: items[0].layanan,
    harga: total,
    cat: "",
    status: "Masuk",
    masuk: "2026-12-25",
    keluar: null,
    payments: [{ tgl: "2026-12-25", jml: Math.min(50000, total), met: "Transfer" }],
  };
}

let draft: Settings | null = null;
let previewCount = 2;
let previewTimer: number | null = null;

function getDraft(): Settings {
  if (!draft) {
    draft = {
      ...DEFAULT_SETTINGS,
      ...state.settings,
      nota_accounts: resolveNotaAccounts(state.settings),
      nota_socials: resolveNotaSocials(state.settings),
    };
  }
  return draft;
}

export function resetNotaDraft(): void {
  draft = null;
}

async function compressImageFile(file: File, maxDim = 360): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Format gambar tidak didukung"));
    i.src = rawUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, w, h);

  const isPng = file.type === "image/png" || file.type === "image/webp";
  const out = isPng ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
  if (out.length > 190000) {
    return c.toDataURL("image/jpeg", 0.72);
  }
  return out;
}

async function refreshPreview(): Promise<void> {
  const desktopBox = document.getElementById("nota-live-preview");
  const mobileBox = document.getElementById("nota-mobile-preview");
  const statusEl = document.getElementById("nota-preview-status");
  const mobStatusEl = document.getElementById("nota-mob-preview-status");
  if (!desktopBox && !mobileBox) return;
  if (statusEl) statusEl.textContent = "Memperbarui preview...";
  if (mobStatusEl) mobStatusEl.textContent = "Memperbarui preview...";
  try {
    const sample = buildSampleOrder(previewCount);
    const { url } = await generateNotaPNG(sample, getDraft(), state.services);
    const imgHtml = `<img src="${url}" alt="Preview Nota" style="width:100%;height:auto;border-radius:12px;display:block;border:1px solid var(--border)">`;
    if (desktopBox) desktopBox.innerHTML = imgHtml;
    if (mobileBox) mobileBox.innerHTML = imgHtml;
    const label = `Preview langsung (${previewCount} sepatu)`;
    if (statusEl) statusEl.textContent = label;
    if (mobStatusEl) mobStatusEl.textContent = label;
  } catch {
    if (statusEl) statusEl.textContent = "Gagal merender preview nota";
    if (mobStatusEl) mobStatusEl.textContent = "Gagal merender preview nota";
  }
}

function schedulePreview(): void {
  if (previewTimer !== null) window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(() => {
    void refreshPreview();
  }, 150);
}

function splitAccount(raw: string): { bank: string; owner: string } {
  const idx = raw.indexOf(" a.n. ");
  if (idx === -1) return { bank: raw.trim(), owner: "" };
  return {
    bank: raw.slice(0, idx).trim(),
    owner: raw.slice(idx + 6).trim(),
  };
}

function joinAccount(bank: string, owner: string): string {
  const b = bank.trim();
  const o = owner.trim();
  if (!b && !o) return "";
  return o ? `${b} a.n. ${o}` : b;
}

function renderAccountRows(accounts: string[]): string {
  if (accounts.length === 0) {
    return `<p class="muted" style="margin:4px 0;font-size:12px">Belum ada rekening (Via Transfer disembunyikan).</p>`;
  }
  return accounts
    .map((val, idx) => {
      const { bank, owner } = splitAccount(val);
      return `
      <div class="extra-item-box" style="margin-bottom:6px;padding:8px">
        <div class="row" style="gap:6px">
          <div>
            <label style="font-size:11px;margin-bottom:2px">Bank &amp; No. Rekening</label>
            <input data-acc-bank="${idx}" value="${esc(bank)}" placeholder="BCA 1801552582" style="padding:7px 10px;font-size:13px">
          </div>
          <div>
            <label style="font-size:11px;margin-bottom:2px">Atas Nama</label>
            <input data-acc-owner="${idx}" value="${esc(owner)}" placeholder="Sahrul Ihza" style="padding:7px 10px;font-size:13px">
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:4px">
          <button class="btn danger sm" data-del-acc="${idx}" type="button" style="padding:4px 10px;font-size:11px">Hapus</button>
        </div>
      </div>`;
    })
    .join("");
}

function renderListRows(
  items: string[],
  attr: string,
  placeholder: string,
  emptyText: string
): string {
  if (items.length === 0) {
    return `<p class="muted" style="margin:4px 0;font-size:12px">${emptyText}</p>`;
  }
  return items
    .map(
      (val, idx) => `
      <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">
        <input ${attr}="${idx}" value="${esc(val)}" placeholder="${esc(placeholder)}" style="flex:1;padding:7px 10px;font-size:13px">
        <button class="btn danger sm" data-del-${attr}="${idx}" type="button" style="padding:5px 10px;font-size:11px" title="Hapus">Hapus</button>
      </div>`
    )
    .join("");
}

export function renderNotaEditor(): string {
  const d = getDraft();
  const accounts = d.nota_accounts || [];
  const socials = d.nota_socials || [];
  const theme = d.nota_theme || "teal";
  const showCustomColors = theme === "custom";

  return `
    <div class="bento-2" style="align-items:start">
      <div class="card" style="margin-bottom:0;padding:16px">
        <h3 style="margin:0 0 10px;font-size:14px">1. Header &amp; Identitas</h3>
        <div class="row" style="gap:8px">
          <div>
            <label for="ne-title" style="font-size:11px;margin-bottom:3px">Judul Nota</label>
            <input id="ne-title" value="${esc(d.nota_title || "SERVICE RECEIPT")}" placeholder="SERVICE RECEIPT" style="padding:7px 10px;font-size:13px">
          </div>
          <div>
            <label for="ne-greeting" style="font-size:11px;margin-bottom:3px">Sapaan Pelanggan</label>
            <input id="ne-greeting" value="${esc(d.nota_greeting || "Yth.")}" placeholder="Yth." style="padding:7px 10px;font-size:13px">
          </div>
        </div>

        <label style="display:flex;align-items:center;gap:8px;margin:8px 0;cursor:pointer;text-transform:none;font-size:12px">
          <input id="ne-show-kode" type="checkbox" ${d.nota_show_kode ? "checked" : ""} style="width:auto;margin:0">
          <span>Tampilkan No. Order di gambar nota PNG</span>
        </label>

        <div style="margin-bottom:14px">
          <label style="font-size:11px;margin-bottom:4px">Logo Toko (Opsional — kosong = logo bawaan)</label>
          <input id="ne-logo-file" type="file" accept="image/*" style="display:none">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
            ${d.nota_logo ? `<img src="${d.nota_logo}" alt="Logo" style="height:32px;width:auto;border-radius:6px;border:1px solid var(--border);background:#10191b;padding:2px">` : ""}
            <button class="btn sec sm" id="ne-logo-pick" type="button">${d.nota_logo ? "Upload Ulang Logo" : "Pilih Logo"}</button>
            ${d.nota_logo ? `<button class="btn danger sm" id="ne-logo-reset" type="button">Reset Logo</button>` : ""}
          </div>
        </div>

        <h3 style="margin:14px 0 8px;font-size:14px">2. Rekening &amp; QRIS</h3>
        <div style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <label style="margin:0;font-size:11px">Daftar Rekening Transfer (${accounts.length})</label>
            <button class="btn sec sm" id="ne-add-acc" type="button" style="padding:4px 10px;font-size:11px">+ Tambah Rekening</button>
          </div>
          ${renderAccountRows(accounts)}
        </div>

        <div>
          <label for="ne-qris-label" style="font-size:11px;margin-bottom:3px">Teks Ajakan QRIS</label>
          <input id="ne-qris-label" value="${esc(d.nota_qris_label || "")}" placeholder="SCAN QRIS — ASK US FOR THE QR" style="padding:7px 10px;font-size:13px">
        </div>

        <div style="margin-top:8px;margin-bottom:14px">
          <label style="font-size:11px;margin-bottom:4px">Gambar QRIS (Opsional — tampil di nota)</label>
          <input id="ne-qris-file" type="file" accept="image/*" style="display:none">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
            ${d.nota_qris_img ? `<img src="${d.nota_qris_img}" alt="QRIS" style="height:40px;width:40px;object-fit:contain;border-radius:6px;border:1px solid var(--border);background:#fff;padding:2px">` : ""}
            <button class="btn sec sm" id="ne-qris-pick" type="button">${d.nota_qris_img ? "Upload Ulang QRIS" : "Upload Gambar QRIS"}</button>
            ${d.nota_qris_img ? `<button class="btn danger sm" id="ne-qris-reset" type="button">Hapus QRIS</button>` : ""}
          </div>
        </div>

        <div style="margin-top:8px">
          <label for="ne-wa-admin" style="font-size:11px;margin-bottom:3px">No. WhatsApp Admin (Tujuan Booking Customer)</label>
          <input id="ne-wa-admin" inputmode="tel" value="${esc(d.wa_admin || "")}" placeholder="Contoh: 081234567890 atau 6281234567890" style="padding:7px 10px;font-size:13px">
        </div>

        <h3 style="margin:14px 0 8px;font-size:14px">3. Footer, Tagline &amp; Medsos</h3>
        <div class="row" style="gap:8px">
          <div>
            <label for="ne-ft-title" style="font-size:11px;margin-bottom:3px">Ucapan Terima Kasih</label>
            <input id="ne-ft-title" value="${esc(d.nota_footer_title || "THANKS FOR THE TRUST.")}" style="padding:7px 10px;font-size:13px">
          </div>
          <div>
            <label for="ne-ft-sub" style="font-size:11px;margin-bottom:3px">Sub-Tagline</label>
            <input id="ne-ft-sub" value="${esc(d.nota_footer_sub || "Your Kicks Deserve The Best Care")}" style="padding:7px 10px;font-size:13px">
          </div>
        </div>

        <div style="margin-top:6px">
          <label for="ne-tagline" style="font-size:11px;margin-bottom:3px">Slogan Bawah</label>
          <input id="ne-tagline" value="${esc(d.nota_tagline || "‘At Least. Keep It Clean’")}" style="padding:7px 10px;font-size:13px">
        </div>

        <div style="margin-top:10px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <label style="margin:0;font-size:11px">Medsos (${socials.length})</label>
            <button class="btn sec sm" id="ne-add-soc" type="button" style="padding:4px 10px;font-size:11px">+ Tambah Medsos</button>
          </div>
          ${renderListRows(
            socials,
            "data-soc-idx",
            "Contoh: IG @cungking.shoescleaning / TikTok @cungking",
            "Belum ada medsos ditampilkan."
          )}
        </div>

        <div>
          <label for="ne-note" style="font-size:11px;margin-bottom:3px">Catatan / S&amp;K Singkat (Opsional)</label>
          <input id="ne-note" value="${esc(d.nota_note || "")}" placeholder="Contoh: Barang tidak diambil > 30 hari di luar tanggung jawab kami" style="padding:7px 10px;font-size:13px">
        </div>

        <h3 style="margin:14px 0 8px;font-size:14px">4. Tema Warna Nota</h3>
        <div>
          <label for="ne-theme" style="font-size:11px;margin-bottom:3px">Preset Warna Background</label>
          <select id="ne-theme" style="padding:7px 10px;font-size:13px">
            <option value="teal" ${theme === "teal" ? "selected" : ""}>Dark Teal v1 (Bawaan)</option>
            <option value="mono" ${theme === "mono" ? "selected" : ""}>Monokrom Gelap</option>
            <option value="light" ${theme === "light" ? "selected" : ""}>Terang Minimalis</option>
            <option value="custom" ${theme === "custom" ? "selected" : ""}>Kustom Gradien</option>
          </select>
        </div>

        <div id="ne-custom-colors" class="row" style="margin-top:8px;gap:8px;${showCustomColors ? "" : "display:none"}">
          <div>
            <label for="ne-bg1" style="font-size:11px;margin-bottom:2px">Warna Atas</label>
            <input id="ne-bg1" type="color" value="${esc(d.nota_bg_1 || "#0b1113")}" style="height:36px;padding:3px">
          </div>
          <div>
            <label for="ne-bg2" style="font-size:11px;margin-bottom:2px">Warna Tengah</label>
            <input id="ne-bg2" type="color" value="${esc(d.nota_bg_2 || "#243234")}" style="height:36px;padding:3px">
          </div>
          <div>
            <label for="ne-bg3" style="font-size:11px;margin-bottom:2px">Warna Bawah</label>
            <input id="ne-bg3" type="color" value="${esc(d.nota_bg_3 || "#4a6566")}" style="height:36px;padding:3px">
          </div>
        </div>

        <div class="acts" style="margin-top:16px">
          <button class="btn" id="btn-save-nota" type="button">SIMPAN PENGATURAN NOTA</button>
          <button class="btn sec" id="btn-reset-nota" type="button">RESET DEFAULT</button>
        </div>
      </div>

      <div class="card nota-preview-desktop-card" style="position:sticky;top:84px;margin-bottom:0">
        <div class="sec-head" style="margin-bottom:10px;gap:8px;flex-wrap:wrap">
          <div>
            <h3 style="margin:0;font-size:15px">Live Preview Nota</h3>
            <span class="muted" id="nota-preview-status" style="font-size:12px">Memuat preview...</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <input id="ne-prev-count" class="mono" type="text" inputmode="numeric" maxlength="2" value="${previewCount}" style="width:68px;padding:6px 10px;text-align:center" title="Jumlah sepatu contoh">
            <button class="btn sec sm" id="ne-prev-apply" type="button">Uji Sepatu</button>
          </div>
        </div>
        <div id="nota-live-preview" style="min-height:220px;max-height:72vh;overflow-y:auto;display:flex;align-items:flex-start;justify-content:center">
          <span class="muted">Merender gambar nota...</span>
        </div>
      </div>
    </div>

    <!-- Mobile Floating Preview Nota Button & Blurred Overlay (mirrors Aksi Cepat) -->
    <button
      class="fab-summary nota-mob-fab"
      id="btn-fab-nota-preview"
      type="button"
      aria-label="Buka Preview Nota"
    >
      ${icons.summary()}
      <span>Preview Nota</span>
    </button>

    <div class="summary-overlay" id="nota-preview-overlay" role="dialog" aria-modal="true" aria-label="Preview Nota">
      <div class="summary-sheet nota-mob-sheet">
        <div class="dp-head">
          <div>
            <h3 style="margin:0">Live Preview Nota</h3>
            <span id="nota-mob-preview-status" style="font-size:12px;color:#9ca3af">Memuat preview...</span>
          </div>
          <button class="dp-circle-btn" id="nota-preview-close" type="button" aria-label="Tutup preview nota">
            ${icons.close()}
          </button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
          <input id="ne-mob-prev-count" class="mono" type="text" inputmode="numeric" maxlength="2" value="${previewCount}" style="width:74px;padding:8px 10px;text-align:center;background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.28);border-radius:10px;font-size:14px" title="Jumlah sepatu contoh">
          <button class="btn sm" id="ne-mob-prev-apply" type="button" style="flex:1;background:var(--lime);color:#111315;border:0;font-weight:700">Uji Sepatu</button>
        </div>
        <div id="nota-mobile-preview" style="max-height:60vh;overflow-y:auto;border-radius:12px">
          <span style="color:#9ca3af;font-size:13px">Merender gambar nota...</span>
        </div>
      </div>
    </div>
  `;
}

export function bindNotaEditor(rerender: () => void): void {
  const d = getDraft();
  if (!Array.isArray(d.nota_accounts)) d.nota_accounts = resolveNotaAccounts(d);
  if (!Array.isArray(d.nota_socials)) d.nota_socials = resolveNotaSocials(d);

  const textBindings: Array<[string, keyof Settings]> = [
    ["ne-title", "nota_title"],
    ["ne-greeting", "nota_greeting"],
    ["ne-qris-label", "nota_qris_label"],
    ["ne-wa-admin", "wa_admin"],
    ["ne-ft-title", "nota_footer_title"],
    ["ne-ft-sub", "nota_footer_sub"],
    ["ne-tagline", "nota_tagline"],
    ["ne-note", "nota_note"],
  ];

  textBindings.forEach(([id, key]) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.oninput = () => {
      (d as unknown as Record<string, unknown>)[key] = el.value;
      schedulePreview();
    };
  });

  // Dynamic Rekening list (Bank & Atas Nama separated)
  const syncAcc = (idx: number) => {
    const bEl = document.querySelector<HTMLInputElement>(`[data-acc-bank="${idx}"]`);
    const oEl = document.querySelector<HTMLInputElement>(`[data-acc-owner="${idx}"]`);
    d.nota_accounts![idx] = joinAccount(bEl?.value || "", oEl?.value || "");
    schedulePreview();
  };
  document.querySelectorAll<HTMLInputElement>("[data-acc-bank]").forEach((inp) => {
    const idx = Number(inp.dataset.accBank);
    inp.oninput = () => syncAcc(idx);
  });
  document.querySelectorAll<HTMLInputElement>("[data-acc-owner]").forEach((inp) => {
    const idx = Number(inp.dataset.accOwner);
    inp.oninput = () => syncAcc(idx);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-del-acc]").forEach((btn) => {
    const idx = Number(btn.dataset.delAcc);
    btn.onclick = () => {
      d.nota_accounts!.splice(idx, 1);
      rerender();
    };
  });
  const addAccBtn = document.getElementById("ne-add-acc");
  if (addAccBtn) {
    addAccBtn.onclick = () => {
      d.nota_accounts!.push("");
      rerender();
    };
  }

  // Dynamic Medsos list
  document.querySelectorAll<HTMLInputElement>("[data-soc-idx]").forEach((inp) => {
    const idx = Number(inp.dataset.socIdx);
    inp.oninput = () => {
      d.nota_socials![idx] = inp.value;
      schedulePreview();
    };
  });
  document.querySelectorAll<HTMLButtonElement>("[data-del-data-soc-idx]").forEach((btn) => {
    const idx = Number(btn.dataset.delDataSocIdx);
    btn.onclick = () => {
      d.nota_socials!.splice(idx, 1);
      rerender();
    };
  });
  const addSocBtn = document.getElementById("ne-add-soc");
  if (addSocBtn) {
    addSocBtn.onclick = () => {
      d.nota_socials!.push("");
      rerender();
    };
  }

  const showKodeEl = document.getElementById("ne-show-kode") as HTMLInputElement | null;
  if (showKodeEl) {
    showKodeEl.onchange = () => {
      d.nota_show_kode = showKodeEl.checked;
      schedulePreview();
    };
  }

  const themeEl = document.getElementById("ne-theme") as HTMLSelectElement | null;
  const customWrap = document.getElementById("ne-custom-colors");
  if (themeEl) {
    themeEl.onchange = () => {
      d.nota_theme = themeEl.value as NotaTheme;
      if (customWrap) {
        customWrap.style.display = d.nota_theme === "custom" ? "" : "none";
      }
      schedulePreview();
    };
  }

  (["ne-bg1", "ne-bg2", "ne-bg3"] as const).forEach((id, idx) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.oninput = () => {
      if (idx === 0) d.nota_bg_1 = el.value;
      if (idx === 1) d.nota_bg_2 = el.value;
      if (idx === 2) d.nota_bg_3 = el.value;
      schedulePreview();
    };
  });

  // Logo upload / re-upload
  const logoInput = document.getElementById("ne-logo-file") as HTMLInputElement | null;
  const logoPick = document.getElementById("ne-logo-pick");
  if (logoPick && logoInput) {
    logoPick.onclick = () => {
      logoInput.value = "";
      logoInput.click();
    };
  }
  if (logoInput) {
    logoInput.onchange = async () => {
      const f = logoInput.files?.[0];
      if (!f) return;
      try {
        d.nota_logo = await compressImageFile(f, 380);
        toast("Logo kustom dimuat ke preview");
        rerender();
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal memuat logo");
      }
    };
  }

  const logoReset = document.getElementById("ne-logo-reset");
  if (logoReset) {
    logoReset.onclick = () => {
      d.nota_logo = "";
      toast("Logo dikembalikan ke bawaan");
      rerender();
    };
  }

  // QRIS upload / re-upload
  const qrisInput = document.getElementById("ne-qris-file") as HTMLInputElement | null;
  const qrisPick = document.getElementById("ne-qris-pick");
  if (qrisPick && qrisInput) {
    qrisPick.onclick = () => {
      qrisInput.value = "";
      qrisInput.click();
    };
  }
  if (qrisInput) {
    qrisInput.onchange = async () => {
      const f = qrisInput.files?.[0];
      if (!f) return;
      try {
        d.nota_qris_img = await compressImageFile(f, 340);
        toast("Gambar QRIS dimuat ke preview");
        rerender();
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal memuat gambar QRIS");
      }
    };
  }

  const qrisReset = document.getElementById("ne-qris-reset");
  if (qrisReset) {
    qrisReset.onclick = () => {
      d.nota_qris_img = "";
      toast("Gambar QRIS dihapus dari nota");
      rerender();
    };
  }

  const saveBtn = document.getElementById("btn-save-nota") as HTMLButtonElement | null;
  if (saveBtn) {
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      try {
        const cleanAccounts = (d.nota_accounts || []).map((x) => x.trim()).filter(Boolean);
        const cleanSocials = (d.nota_socials || []).map((x) => x.trim()).filter(Boolean);
        d.nota_accounts = cleanAccounts;
        d.nota_socials = cleanSocials;
        await saveSettings({
          ...state.settings,
          ...d,
          id: "global",
          rekening_bca: cleanAccounts[0] || "",
          rekening_seabank: cleanAccounts[1] || "",
          nota_ig: cleanSocials[0] || "",
        });
        toast("Pengaturan nota tersimpan");
        rerender();
      } catch {
        toast("Gagal menyimpan pengaturan nota");
      } finally {
        saveBtn.disabled = false;
      }
    };
  }

  const resetBtn = document.getElementById("btn-reset-nota");
  if (resetBtn) {
    resetBtn.onclick = async () => {
      const ok = await confirmModal({
        title: "Reset Tampilan Nota?",
        message: "Semua teks, rekening, medsos, warna, logo, dan QRIS nota akan dikembalikan ke pengaturan awal.",
        confirmText: "Reset Default",
        danger: true,
      });
      if (!ok) return;
      draft = {
        ...state.settings,
        rekening_bca: DEFAULT_SETTINGS.rekening_bca,
        rekening_seabank: DEFAULT_SETTINGS.rekening_seabank,
        nota_title: DEFAULT_SETTINGS.nota_title,
        nota_greeting: DEFAULT_SETTINGS.nota_greeting,
        nota_qris_label: DEFAULT_SETTINGS.nota_qris_label,
        nota_footer_title: DEFAULT_SETTINGS.nota_footer_title,
        nota_footer_sub: DEFAULT_SETTINGS.nota_footer_sub,
        nota_tagline: DEFAULT_SETTINGS.nota_tagline,
        nota_ig: DEFAULT_SETTINGS.nota_ig,
        nota_accounts: [...(DEFAULT_SETTINGS.nota_accounts || [])],
        nota_socials: [...(DEFAULT_SETTINGS.nota_socials || [])],
        nota_note: DEFAULT_SETTINGS.nota_note,
        nota_show_kode: DEFAULT_SETTINGS.nota_show_kode,
        nota_theme: DEFAULT_SETTINGS.nota_theme,
        nota_bg_1: DEFAULT_SETTINGS.nota_bg_1,
        nota_bg_2: DEFAULT_SETTINGS.nota_bg_2,
        nota_bg_3: DEFAULT_SETTINGS.nota_bg_3,
        nota_logo: "",
        nota_qris_img: "",
      };
      await saveSettings({ ...draft, id: "global" });
      toast("Pengaturan nota dikembalikan ke default");
      rerender();
    };
  }

  const pCount = document.getElementById("ne-prev-count") as HTMLInputElement | null;
  const pApply = document.getElementById("ne-prev-apply");
  const mobCount = document.getElementById("ne-mob-prev-count") as HTMLInputElement | null;
  const mobApply = document.getElementById("ne-mob-prev-apply");

  const applyPreviewCount = (raw?: string) => {
    const v = Math.max(1, Math.min(30, Math.round(Number(raw) || 2)));
    previewCount = v;
    if (pCount) pCount.value = String(v);
    if (mobCount) mobCount.value = String(v);
    void refreshPreview();
  };

  const sanitizeCountInput = (el: HTMLInputElement | null) => {
    if (!el) return;
    el.addEventListener("keydown", (e) => {
      if (el.dataset.autoOne === "1" && /^[0-9]$/.test(e.key)) {
        el.value = "";
        delete el.dataset.autoOne;
      }
    });
    el.oninput = () => {
      const digits = el.value.replace(/\D/g, "").slice(0, 2);
      if (digits === "") {
        el.value = "1";
        el.dataset.autoOne = "1";
      } else {
        el.value = digits;
        delete el.dataset.autoOne;
      }
    };
  };
  sanitizeCountInput(pCount);
  sanitizeCountInput(mobCount);

  if (pApply) pApply.onclick = () => applyPreviewCount(pCount?.value);
  if (mobApply) mobApply.onclick = () => applyPreviewCount(mobCount?.value);
  if (pCount) {
    pCount.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyPreviewCount(pCount.value);
      }
    };
  }
  if (mobCount) {
    mobCount.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyPreviewCount(mobCount.value);
      }
    };
  }

  // Mobile floating Preview Nota overlay (mirrors Aksi Cepat)
  const fabPreview = document.getElementById("btn-fab-nota-preview");
  const prevOverlay = document.getElementById("nota-preview-overlay");
  const prevClose = document.getElementById("nota-preview-close");
  if (fabPreview && prevOverlay) {
    fabPreview.onclick = () => {
      void refreshPreview();
      prevOverlay.classList.add("open");
    };
  }
  if (prevClose && prevOverlay) {
    prevClose.onclick = () => prevOverlay.classList.remove("open");
  }
  if (prevOverlay) {
    prevOverlay.onclick = (e) => {
      if (e.target === prevOverlay) prevOverlay.classList.remove("open");
    };
  }

  void refreshPreview();
}
