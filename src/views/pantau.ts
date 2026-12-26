import { fetchTrackingByKode, getPublicCatalog } from "../store";
import type { Order, PublicTracking } from "../types";
import { icons } from "../ui/icons";
import { toast } from "../ui/toast";
import { ORDER_FLOW } from "../utils/calc";
import { esc, rp, tglLong, tglShort } from "../utils/format";
import { generateNotaPNG } from "../utils/nota-png";
import { triggerDownload } from "../utils/report-pdf";

let presetPantauKode = "";

export function setPantauKode(kode: string): void {
  presetPantauKode = kode.trim().toUpperCase();
}

function trackingToOrderForNota(t: PublicTracking): Order {
  return {
    id: t.kode,
    kode: t.kode,
    nama: t.nama,
    wa: t.wa_masked,
    alamat: t.alamat,
    ...(t.drop_point ? { drop_point: t.drop_point } : {}),
    items: t.items,
    sepatu: t.items.map((x) => x.sepatu).join(", "),
    layanan: t.items.map((x) => x.layanan).join(", "),
    harga: t.harga,
    cat: t.cat || "",
    status:
      t.status === "Menunggu"
        ? "Masuk"
        : t.status === "Diterima"
        ? "Dicuci"
        : t.status === "Ditolak"
        ? "Dibatalkan"
        : t.status,
    masuk: t.masuk,
    keluar: t.keluar,
    deadline: t.deadline,
    payments:
      t.dibayar > 0
        ? [{ tgl: t.masuk, jml: t.dibayar, met: "Transfer" }]
        : [],
  };
}

export function renderPantau(): string {
  const darkNow =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark";

  return `
    <div class="shell welcome-shell">
      <header class="topbar welcome-topbar welcome-topbar-clean">
        <div class="tb-left" id="btn-logo-admin" role="button" tabindex="0" title="Masuk Admin">
          <img class="brand-ic" src="/icons/logo-icon.webp" alt="Cungking.Shoescleaning">
          <div class="brand-name">
            <strong>cungkingShoesCleaning</strong>
            <span>Shoe Care Studio</span>
          </div>
        </div>
        <div class="tb-right">
          <button class="icon-circle" id="btn-theme-pantau" type="button" aria-label="Ganti tema">
            ${darkNow ? icons.sun() : icons.moon()}
          </button>
        </div>
      </header>

      <main class="content">
        <div class="welcome-container" style="max-width:860px;padding-bottom:56px">
          <div class="page-nav-bar" style="margin-bottom:14px">
            <button class="btn sec sm" id="btn-pantau-home" type="button">← Kembali ke Beranda</button>
          </div>

          <div class="welcome-sec-head" style="margin-bottom:16px">
            <div>
              <div class="welcome-eyebrow">LACAK PROSES PESANAN</div>
              <h1 class="welcome-sec-title">PANTAU PESANAN</h1>
            </div>
          </div>

          <div class="card">
            <label for="pt-kode">Masukkan Kode Pesanan *</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <input id="pt-kode" class="mono" value="${esc(presetPantauKode)}" placeholder="Contoh: CSC-251225-B123" style="flex:1;min-width:200px;text-transform:uppercase">
              <button class="btn" id="pt-cari" type="button">Pantau</button>
            </div>
          </div>

          <div id="pt-result" style="margin-top:16px"></div>
        </div>
      </main>
    </div>
  `;
}

export function bindPantau(
  onBackWelcome: () => void,
  onOpenAdminLogin: () => void,
  onToggleTheme: (el?: HTMLElement) => void
): void {
  const homeBtn = document.getElementById("btn-pantau-home");
  if (homeBtn) homeBtn.onclick = onBackWelcome;

  const logoBtn = document.getElementById("btn-logo-admin");
  if (logoBtn) {
    logoBtn.onclick = onOpenAdminLogin;
    logoBtn.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpenAdminLogin();
      }
    };
  }

  const themeBtn = document.getElementById("btn-theme-pantau");
  if (themeBtn) themeBtn.onclick = () => onToggleTheme(themeBtn);

  const kodeInp = document.getElementById("pt-kode") as HTMLInputElement | null;
  const cariBtn = document.getElementById("pt-cari") as HTMLButtonElement | null;
  const resEl = document.getElementById("pt-result");
  if (!kodeInp || !cariBtn || !resEl) return;

  const runSearch = async (raw: string) => {
    const k = raw.trim().toUpperCase();
    if (!k) {
      resEl.innerHTML = "";
      return;
    }
    presetPantauKode = k;
    cariBtn.disabled = true;
    cariBtn.textContent = "Mencari...";
    resEl.innerHTML = `<div class="card muted">Memeriksa data pesanan <b class="mono">${esc(k)}</b>...</div>`;

    const data = await fetchTrackingByKode(k);
    cariBtn.disabled = false;
    cariBtn.textContent = "Pantau";

    if (!data) {
      resEl.innerHTML = `
        <div class="card">
          <strong>Kode pesanan tidak ditemukan</strong>
          <p class="muted" style="margin:6px 0 0">Pastikan kode nomor yang dimasukkan sudah benar (contoh: <span class="mono">CSC-251225-B123</span>).</p>
        </div>
      `;
      return;
    }

    const isPending = data.status === "Menunggu" && !data.confirmed;
    const isRejected = data.status === "Ditolak" || data.status === "Dibatalkan";
    const sisa = Math.max(0, data.harga - data.dibayar);
    const stepIdx = ORDER_FLOW.indexOf(data.status as (typeof ORDER_FLOW)[number]);

    const statusDesc = isPending
      ? "Masuk — Menunggu Konfirmasi Admin (belum masuk tahap dicuci)"
      : data.status === "Ditolak"
      ? data.reject_reason || "Maaf, pesanan Anda ditolak"
      : isRejected
      ? "Pesanan Dibatalkan Admin"
      : `Tahap saat ini: ${data.status}`;

    const badgeText = isPending ? "Masuk" : data.status;

    const badgeCls = isPending
      ? "dl-warn"
      : isRejected
      ? "badge-cancel"
      : "st-selesai";

    resEl.innerHTML = `
      <div class="card">
        <div class="order-top" style="margin-bottom:12px">
          <div>
            <div class="order-title">
              <strong style="font-size:17px">${esc(data.nama)}</strong>
              <span class="mono tag-code">${esc(data.kode)}</span>
            </div>
            <div class="muted" style="font-size:12.5px;margin-top:4px">
              WA: ${esc(data.wa_masked)} · Lokasi: ${esc(data.alamat)}
            </div>
          </div>
          <span class="status-badge ${badgeCls}">${esc(badgeText)}</span>
        </div>

        <div class="extra-item-box" style="margin:0 0 14px;${
          isRejected
            ? "border-color:rgba(220,38,38,0.35);background:rgba(220,38,38,0.06);color:#991b1b"
            : ""
        }">
          <strong>${data.status === "Ditolak" ? "Pesanan Ditolak:" : "Status Pesanan:"}</strong> ${esc(statusDesc)}
        </div>

        ${
          !isPending && !isRejected
            ? `<div class="pt-stepper" aria-label="Tahap Proses">
                ${ORDER_FLOW.map((st, i) => {
                  const stateCls =
                    i < stepIdx ? "is-done" : i === stepIdx ? "is-active" : "";
                  return `
                    <div class="pt-step ${stateCls}">
                      <div class="pt-dot">${i < stepIdx ? "✓" : i + 1}</div>
                      <span class="pt-lbl">${st}</span>
                    </div>
                  `;
                }).join("")}
              </div>`
            : ""
        }

        <div style="margin-bottom:14px">
          <div class="muted" style="font-size:12px;margin-bottom:6px">Rincian Sepatu &amp; Treatment</div>
          ${data.items
            .map(
              (it, i) => `
            <div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border-subtle);font-size:13px">
              <span><strong>${i + 1}. ${esc(it.sepatu)}</strong> · ${esc(it.layanan)}</span>
              <span class="mono">${it.harga > 0 ? rp(it.harga) : "Khusus"}</span>
            </div>`
            )
            .join("")}
        </div>

        <div class="order-meta" style="margin-bottom:14px">
          Masuk: <b>${tglShort(data.masuk)}</b> ·
          Estimasi Selesai: <b>${tglLong(data.deadline)}</b> ·
          Total: <b class="mono">${rp(data.harga)}</b> ·
          ${
            sisa <= 0 && data.harga > 0
              ? `<span class="pay-badge paid">LUNAS</span>`
              : data.dibayar > 0
              ? `<span class="pay-badge dp">DP ${rp(data.dibayar)} · Sisa ${rp(sisa)}</span>`
              : `<span class="pay-badge unpaid">Belum Bayar</span>`
          }
        </div>

        ${data.cat ? `<p class="muted" style="margin:0 0 14px;font-size:13px">Catatan: ${esc(data.cat)}</p>` : ""}

        ${
          !isPending && !isRejected
            ? `
        <div class="sec-head" style="margin-top:14px;margin-bottom:10px">
          <strong style="font-size:14px">Nota PNG</strong>
          <button class="btn sec sm" id="pt-dl-nota" type="button" disabled>Unduh Nota PNG</button>
        </div>
        <div id="pt-nota-box" style="min-height:120px">
          <span class="muted" style="font-size:13px">Membuat gambar nota...</span>
        </div>`
            : isPending
            ? `<p class="muted" style="margin:12px 0 0;font-size:12.5px">Nota PNG akan muncul setelah pesanan dikonfirmasi oleh admin.</p>`
            : ""
        }
      </div>
    `;

    if (isPending || isRejected) return;

    try {
      const cat = getPublicCatalog();
      const pseudoOrder = trackingToOrderForNota(data);
      const settingsForNota = {
        id: "global",
        per_sd: 12,
        per_ed: 11,
        bagi_bahan: 16.66,
        bagi_tk: 26.67,
        bagi_f: 50,
        bagi_basis: "terima" as const,
        expense_mode: "after_hpp" as const,
        rekening_bca: cat.rekening_accounts[0] || "",
        rekening_seabank: cat.rekening_accounts[1] || "",
        nota_accounts: cat.rekening_accounts,
        nota_qris_img: cat.qris_img,
        nota_qris_label: cat.qris_label,
      };
      const png = await generateNotaPNG(pseudoOrder, settingsForNota);
      const box = document.getElementById("pt-nota-box");
      if (box) {
        box.innerHTML = `<img src="${png.url}" alt="Nota ${esc(data.kode)}" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--border-subtle)">`;
      }
      const dlBtn = document.getElementById("pt-dl-nota") as HTMLButtonElement | null;
      if (dlBtn) {
        dlBtn.disabled = false;
        dlBtn.onclick = () => {
          triggerDownload(png.blob, `${data.kode}.png`);
          toast("Nota PNG diunduh");
        };
      }
    } catch {
      const box = document.getElementById("pt-nota-box");
      if (box) box.innerHTML = `<span class="muted">Gagal memuat gambar nota.</span>`;
    }
  };

  cariBtn.onclick = () => void runSearch(kodeInp.value);
  kodeInp.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void runSearch(kodeInp.value);
    }
  };

  if (presetPantauKode) {
    void runSearch(presetPantauKode);
  }
}
