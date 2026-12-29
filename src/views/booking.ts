import { getPublicCatalog, submitCustomerBooking } from "../store";
import type { BookingPayChoice, CustomerBooking } from "../types";
import { bindDatePicker, renderDatePicker } from "../ui/date-picker";
import { focusInvalidField } from "../ui/form-validate";
import { icons } from "../ui/icons";
import { showSendingBookingTransition } from "../ui/stage-loader";
import { toast } from "../ui/toast";
import { calcDeadlineFromStart, orderEstimasiHari } from "../utils/calc";
import { clearDraft, loadDraft, saveDraft } from "../utils/draft";
import { esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import { validateIndonesianWa } from "../utils/booking-prefill";
import { compressImageToWebP } from "../utils/image-webp";

const BOOKING_DRAFT_KEY = "csc-draft-booking";

interface BookingDraft {
  nama: string;
  wa: string;
  isDropMode: boolean;
  alamat: string;
  dropPoint: string;
  cat: string;
  payChoice: BookingPayChoice;
  dp: string;
  items: Array<{ sepatu: string; layanan: string }>;
}

let presetService = "";
let presetDrop = "";
let thankYouBooking: CustomerBooking | null = null;

export function setBookingPreset(opts: { service?: string; drop?: string }): void {
  presetService = opts.service || "";
  presetDrop = opts.drop || "";
  thankYouBooking = null;
}

export function resetBookingState(): void {
  thankYouBooking = null;
}

function isBagServiceName(name: string): boolean {
  const n = name.trim().toLowerCase();
  return (
    n.includes("bag deep clean") ||
    n.includes("cuci tas") ||
    (n.includes("tas") && (n.includes("ukuran") || n.includes("m ") || n.includes("l ") || n.includes("xl")))
  );
}

function getDeepCleanPrice(): number {
  const cat = getPublicCatalog();
  const deep = cat.services.find((s) => s.nama.trim().toLowerCase() === "deep clean");
  return deep && deep.harga > 0 ? deep.harga : 30000;
}

function buildPublicServiceOptionsHtml(): string {
  const cat = getPublicCatalog();
  let addedBag = false;
  const opts: string[] = [];
  cat.services.forEach((s) => {
    if (isBagServiceName(s.nama)) {
      if (!addedBag) {
        addedBag = true;
        opts.push(
          `<option value="0" data-bag-generic="1" data-est="3">Cuci Tas (Mulai Rp25.000 — Admin tentukan ukuran)</option>`
        );
      }
      return;
    }
    opts.push(
      `<option value="${s.harga}" data-est="${s.estimasi_hari}">${esc(
        s.nama
      )} (${s.estimasi_hari} hari)</option>`
    );
  });
  return opts.join("");
}

function createPublicShoeRow(idx: number): string {
  const cat = getPublicCatalog();
  const nonBagFirst = cat.services.find((s) => !isBagServiceName(s.nama));
  const firstPrice = nonBagFirst?.harga ?? 0;
  const deepPrice = getDeepCleanPrice();
  return `
    <div class="shoe-row" data-pub-row="${idx}">
      <div class="shoe-row-top">
        <span class="shoe-num">Item #${idx + 1}</span>
        ${
          idx > 0
            ? `<button class="btn danger sm" data-pub-del="${idx}" type="button">Hapus</button>`
            : ""
        }
      </div>
      <label>Merk / Jenis Barang (Sepatu / Tas / Topi) *</label>
      <input class="pub-xs" placeholder="mis. Nike Air Force 1 / Tas Ransel Eiger">
      <div class="row" style="margin-top:8px">
        <div>
          <label>Treatment *</label>
          <select class="pub-xl">
            ${buildPublicServiceOptionsHtml()}
          </select>
        </div>
        <div>
          <label>Perkiraan Biaya</label>
          <input class="mono pub-xh" value="${
            firstPrice > 0 ? rp(firstPrice) : "Konsultasi Admin"
          }" readonly>
        </div>
      </div>
      <div class="pub-bag-note extra-item-box" style="display:none;margin:8px 0 0;padding:10px 12px;font-size:12px;line-height:1.5">
        <strong>Info Kategori Ukuran Tas (Ditentukan Admin):</strong>
        <div>• <strong>Tas M</strong> (Rp25.000): Sling bag / tas selempang, tas kecil</div>
        <div>• <strong>Tas L</strong> (Rp35.000): Backpack / tas ransel, tote bag</div>
        <div>• <strong>Tas XL</strong> (Rp45.000): Koper, tas gunung / carrier</div>
        <div class="muted" style="margin-top:4px">Kategori &amp; harga final akan dikonfirmasi admin saat pesanan dicek.</div>
      </div>
      <div class="pub-unyr-note extra-item-box" style="display:none;margin:8px 0 0;padding:10px 12px;font-size:12px;line-height:1.5">
        <div class="pub-unyr-desc"><strong>Harga Khusus:</strong> Treatment ini <strong>belum termasuk Deep Clean</strong> (harga disesuaikan admin).</div>
        <label class="check-row" style="margin:6px 0 0">
          <input type="checkbox" class="pub-add-deep">
          <span>Tambah Deep Clean (Kisaran Rp30.000+ · harga pasti diinfokan saat follow up pembayaran)</span>
        </label>
      </div>
    </div>
  `;
}

export function renderBooking(): string {
  const cat = getPublicCatalog();
  const darkNow =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark";

  return `
    <div class="shell booking-sheet-shell" id="booking-sheet-shell">
      <header class="topbar welcome-topbar welcome-topbar-clean">
        <div class="tb-left" id="btn-logo-admin" role="button" tabindex="0" title="Masuk Admin">
          <img class="brand-ic" src="/icons/logo-icon.webp" alt="Cungking.Shoescleaning">
          <div class="brand-name">
            <strong>cungkingShoesCleaning</strong>
            <span>Shoe Care Studio</span>
          </div>
        </div>
        <div class="tb-right">
          <button class="icon-circle" id="btn-theme-booking" type="button" aria-label="Ganti tema">
            ${darkNow ? icons.sun() : icons.moon()}
          </button>
        </div>
      </header>

      <main class="content booking-page-wrap" id="booking-page-wrap">
        <div class="welcome-container" style="padding-bottom:48px">
          <div class="page-nav-bar" style="margin-bottom:14px;${thankYouBooking ? "display:none" : ""}">
            <button class="btn sec sm" id="btn-back-welcome" type="button">← Kembali ke Beranda</button>
          </div>

          <div id="bk-step-form" style="${thankYouBooking ? "display:none" : ""}">
            <div class="welcome-sec-head" style="margin-bottom:18px">
              <div>
                <div class="welcome-eyebrow">KIRIM LANGSUNG KE ADMIN</div>
                <h1 class="welcome-sec-title">BOOKING SEKARANG</h1>
              </div>
            </div>

            <div class="welcome-booking-grid">
              <div class="card" style="margin-bottom:0">
                <div class="row">
                  <div>
                    <label for="w-nama">Nama Anda *</label>
                    <input id="w-nama" placeholder="mis. Budi Santoso">
                  </div>
                  <div>
                    <label for="w-wa">No. WhatsApp Aktif *</label>
                    <input id="w-wa" inputmode="tel" placeholder="08xxxxxxxxxx">
                  </div>
                </div>

                <div style="margin-top:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap">
                    <label for="w-alamat" style="margin:0">Lokasi / Penyerahan Sepatu *</label>
                    <div class="pill-tabs" style="padding:2px">
                      <button type="button" class="pill-tab active" id="w-mode-alamat" style="padding:3px 10px;font-size:11px">Alamat Saya</button>
                      <button type="button" class="pill-tab" id="w-mode-drop" style="padding:3px 10px;font-size:11px">Drop Sepatu (Mitra)</button>
                    </div>
                  </div>
                  <input id="w-alamat" placeholder="mis. Jl. Merdeka No. 12">
                  <select id="w-drop" style="display:none" aria-label="Pilih titik drop mitra">
                    <option value="">-- Pilih Titik Drop Mitra --</option>
                    ${cat.dropPoints
                      .map((d) => `<option value="${esc(d.nama)}">${esc(d.nama)}</option>`)
                      .join("")}
                  </select>
                </div>

                <div style="margin-top:10px">
                  <label for="w-planned-date-btn" id="w-planned-date-lbl">Tanggal Rencana Penjemputan *</label>
                  ${renderDatePicker({
                    id: "w-planned-date",
                    value: ymd(new Date()),
                    minDate: ymd(new Date()),
                    placeholder: "Pilih tanggal rencana...",
                  })}
                  <div class="muted" style="font-size:11.5px;margin-top:4px">
                    Admin dapat menyesuaikan tanggal apabila jadwal penuh, dan akan diinformasikan lewat WhatsApp konfirmasi.
                  </div>
                </div>

                <div class="shoe-card" style="margin-top:14px">
                  <div class="shoe-card-head">
                    <strong>Sepatu &amp; Treatment</strong>
                    <div class="muted" style="text-align:right">
                      <span>Estimasi: <b class="mono" id="w-total-lbl">${
                        cat.services[0] && cat.services[0].harga > 0
                          ? rp(cat.services[0].harga)
                          : "Konsultasi"
                      }</b></span>
                      <span style="margin-left:10px">Selesai: <b class="mono" id="w-dl-lbl">-</b></span>
                    </div>
                  </div>
                  <div id="w-shoe-rows">
                    ${createPublicShoeRow(0)}
                  </div>
                  <div class="acts" style="margin-top:10px">
                    <button class="btn sec sm full" id="w-add-item" type="button">+ Tambah Sepatu</button>
                  </div>
                </div>

                <div style="margin-top:12px">
                  <label>Mau Bayar Kapan?</label>
                  <div class="pill-tabs" style="width:fit-content;flex-wrap:wrap">
                    <button type="button" class="pill-tab active" id="w-pay-later">Setelah Dicuci</button>
                    <button type="button" class="pill-tab" id="w-pay-dp">Bayar DP</button>
                    <button type="button" class="pill-tab" id="w-pay-now">Bayar Lunas</button>
                  </div>
                  <div id="w-dp-box" style="display:none;margin-top:10px">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                      <label for="w-dp-input" style="margin:0">Nominal DP *</label>
                      <button type="button" class="pill-tab" id="w-dp-50" style="padding:3px 10px;font-size:11px">Isi 50%</button>
                    </div>
                    <input id="w-dp-input" class="mono" inputmode="numeric" value="Rp0">
                  </div>
                  <p id="w-consult-note" class="muted" style="display:none;margin:6px 0 0;font-size:12px">
                    Ada layanan <strong>Konsultasi Admin</strong> — harga akan ditentukan admin saat konfirmasi, pembayaran dilakukan setelah dicuci.
                  </p>
                </div>

                <div style="margin-top:10px">
                  <label for="w-cat">Catatan Tambahan (Opsional)</label>
                  <input id="w-cat" placeholder="mis. noda kopi di bagian depan / minta jemput sore">
                </div>

                <div class="acts" style="margin-top:16px;justify-content:flex-end">
                  <button class="btn" id="w-submit" type="button">Selanjutnya →</button>
                </div>
              </div>

              <div class="card ws-booking-note-card" style="margin-bottom:0">
                <span class="soft-chip dark-ink">CARA PESAN</span>
                <h3 style="margin:10px 0 8px;font-size:17px">Tinggal Isi, Kirim ke Admin</h3>
                <p class="muted" style="margin:0 0 12px;font-size:13px;line-height:1.55">
                  Isi form di samping lalu kirim pesanan. Admin akan mengonfirmasi lewat WhatsApp yang Anda isi, dan Anda bisa memantau proses sepatu lewat kode pesanan.
                </p>
                <div class="extra-item-box" style="margin:0;font-size:12.5px;line-height:1.65">
                  <div><strong>1.</strong> Pilih alamat jemput atau titik drop mitra.</div>
                  <div><strong>2.</strong> Masukkan merk sepatu dan layanan cuci.</div>
                  <div><strong>3.</strong> Jika bayar DP atau lunas, unggah bukti transfer di langkah berikutnya.</div>
                </div>
              </div>
            </div>
          </div>

          <div id="bk-step-proof" style="display:none;max-width:560px;margin:0 auto">
            <div class="welcome-sec-head" style="margin-bottom:14px">
              <div>
                <div class="welcome-eyebrow" id="w-proof-eyebrow">KONFIRMASI PESANAN</div>
                <h1 class="welcome-sec-title" id="w-proof-title">PEMBAYARAN &amp; FOTO SEPATU</h1>
              </div>
            </div>

            <div class="card" style="padding:18px">
              <div id="w-tf-section">
                <div class="extra-item-box" style="margin-top:0">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                    <span class="muted">Nominal yang ditransfer:</span>
                    <strong class="mono" id="w-proof-amount" style="font-size:18px">Rp0</strong>
                  </div>
                  <div style="margin-top:10px;font-size:13px;line-height:1.6">
                    <strong>Rekening / QRIS Toko:</strong>
                    ${
                      cat.rekening_accounts.length
                        ? cat.rekening_accounts.map((a) => `<div>• ${esc(a)}</div>`).join("")
                        : "<div>Hubungi admin jika butuh nomor rekening.</div>"
                    }
                  </div>
                  ${
                    cat.qris_img
                      ? `<div style="margin-top:10px"><img src="${cat.qris_img}" alt="QRIS" style="width:140px;height:140px;object-fit:contain;background:#fff;padding:4px;border-radius:8px;border:1px solid var(--border-subtle)"></div>`
                      : ""
                  }
                </div>

                <div class="upload-dropzone" style="margin-top:14px">
                  <div class="ud-title">Foto Bukti Transfer <span style="color:var(--coral-ink)">*Wajib</span></div>
                  <div class="ud-sub">Unggah screenshot / foto bukti transfer Anda (otomatis WebP).</div>
                  <input id="w-bukti-file" type="file" accept="image/*" style="display:none">
                  <div class="ud-actions">
                    <button class="btn sec sm" id="w-bukti-pick" type="button">Pilih / Upload Bukti TF</button>
                    <button class="btn danger sm" id="w-bukti-clear" type="button" style="display:none">Ganti / Hapus</button>
                  </div>
                  <div id="w-bukti-preview" class="ud-preview"></div>
                </div>
              </div>

              <div class="upload-dropzone" style="margin-top:14px">
                <div class="ud-title">Foto Sepatu / Barang <span class="muted">(Opsional)</span></div>
                <div class="ud-sub">Bantu admin cek kondisi awal barang sebelum dicuci (otomatis dikompres ke WebP).</div>
                <input id="w-shoe-file" type="file" accept="image/*" style="display:none">
                <div class="ud-actions">
                  <button class="btn sec sm" id="w-shoe-pick" type="button">Upload Foto Sepatu</button>
                  <button class="btn danger sm" id="w-shoe-clear" type="button" style="display:none">Hapus Foto</button>
                </div>
                <div id="w-shoe-preview" class="ud-preview"></div>
              </div>

              <div class="acts" style="margin-top:18px;justify-content:space-between">
                <button class="btn sec" id="w-proof-back" type="button">← Kembali</button>
                <button class="btn" id="w-proof-send" type="button">Kirim Pesanan</button>
              </div>
            </div>
          </div>

          <div id="bk-step-thanks" style="${thankYouBooking ? "" : "display:none"};max-width:620px;margin:0 auto">
            <div class="card" style="text-align:center;padding:28px 22px">
              <span class="soft-chip dark-ink">PESANAN TERKIRIM</span>
              <h1 style="margin:12px 0 8px;font-size:26px">Terima Kasih!</h1>
              <p class="muted" style="margin:0 0 18px;font-size:14px;line-height:1.6">
                Harap tunggu pesanan dikonfirmasi oleh admin secepatnya di WhatsApp yang sudah Anda input.
              </p>

              <div class="extra-item-box" style="padding:16px;margin:0 auto 18px">
                <div class="muted" style="font-size:12px">Kode Nomor Pesanan Anda</div>
                <div class="mono" id="w-thanks-kode" style="font-size:24px;font-weight:800;margin:6px 0 10px;letter-spacing:0.04em">${esc(thankYouBooking?.kode || "-")}</div>
                <button class="btn sec sm" id="w-copy-kode" type="button">Salin Kode</button>
              </div>

              <div class="acts" style="justify-content:center;gap:10px;flex-wrap:wrap">
                <button class="btn" id="w-thanks-track" type="button">Pantau Pesanan Ini</button>
                <button class="btn sec" id="w-thanks-home" type="button">← Kembali ke Beranda</button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  `;
}

export function bindBooking(
  onBackWelcome: () => void,
  onOpenAdminLogin: () => void,
  onToggleTheme: (el?: HTMLElement) => void,
  onGoPantau: (kode: string) => void
): void {
  const backBtn = document.getElementById("btn-back-welcome");
  if (backBtn) backBtn.onclick = onBackWelcome;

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

  const themeBtn = document.getElementById("btn-theme-booking");
  if (themeBtn) themeBtn.onclick = () => onToggleTheme(themeBtn);

  const cat = getPublicCatalog();
  const rowsWrap = document.getElementById("w-shoe-rows");
  if (!rowsWrap) return;

  const svcLike = cat.services.map((s) => ({ ...s, aktif: true, urutan: 1 }));
  let currentTotal = 0;
  let currentDeadline = ymd(new Date());

  let payChoice: BookingPayChoice = "later";
  const pLater = document.getElementById("w-pay-later");
  const pDp = document.getElementById("w-pay-dp") as HTMLButtonElement | null;
  const pNow = document.getElementById("w-pay-now") as HTMLButtonElement | null;
  const consultNote = document.getElementById("w-consult-note");
  const dpBox = document.getElementById("w-dp-box");
  const dpInput = document.getElementById("w-dp-input") as HTMLInputElement | null;
  const dp50Btn = document.getElementById("w-dp-50");
  const submitBtn = document.getElementById("w-submit") as HTMLButtonElement | null;

  const setPayChoice = (next: BookingPayChoice) => {
    payChoice = next;
    if (pLater) pLater.classList.toggle("active", next === "later");
    if (pDp) pDp.classList.toggle("active", next === "dp");
    if (pNow) pNow.classList.toggle("active", next === "full");
    if (dpBox) dpBox.style.display = next === "dp" ? "" : "none";
    if (submitBtn) {
      submitBtn.textContent = "Selanjutnya →";
    }
  };

  const getRowTreatmentInfo = (row: Element) => {
    const sel = row.querySelector(".pub-xl") as HTMLSelectElement;
    const addDeep = row.querySelector(".pub-add-deep") as HTMLInputElement | null;
    const opt = sel.selectedOptions[0];
    const rawName = (opt?.text || "").split(" (")[0];
    const isBag = opt?.dataset.bagGeneric === "1" || isBagServiceName(rawName);
    const low = rawName.toLowerCase();
    const isUnyrOrReglue = low.includes("unyellow") || low.includes("reglue");
    const withDeep = isUnyrOrReglue && Boolean(addDeep?.checked);
    const baseHarga = Number(sel.value) || 0;
    const harga = isBag || isUnyrOrReglue ? 0 : baseHarga;
    const layanan = isBag
      ? "Cuci Tas"
      : withDeep
      ? `${rawName} + Deep Clean`
      : rawName;
    return { isBag, isUnyrOrReglue, withDeep, harga, layanan, rawName };
  };

  const syncRowNotesAndPrice = (row: Element) => {
    const estEl = row.querySelector(".pub-xh") as HTMLInputElement;
    const bagNote = row.querySelector<HTMLElement>(".pub-bag-note");
    const unyrNote = row.querySelector<HTMLElement>(".pub-unyr-note");
    const unyrDesc = row.querySelector<HTMLElement>(".pub-unyr-desc");
    const addDeep = row.querySelector(".pub-add-deep") as HTMLInputElement | null;
    const info = getRowTreatmentInfo(row);
    if (bagNote) bagNote.style.display = info.isBag ? "" : "none";
    if (unyrNote) unyrNote.style.display = info.isUnyrOrReglue ? "" : "none";
    if (!info.isUnyrOrReglue && addDeep) addDeep.checked = false;
    if (unyrDesc) {
      unyrDesc.innerHTML = info.withDeep
        ? `<strong>Kisaran Rp30.000+ (Include Deep Clean):</strong> Harga pastinya akan diinfokan saat di-follow up admin waktu pembayaran.`
        : `<strong>Harga Khusus:</strong> Treatment ini <strong>belum termasuk Deep Clean</strong> (harga disesuaikan admin &amp; diinfokan saat pembayaran).`;
    }
    if (estEl) {
      if (info.isBag) {
        estEl.value = "Rp25rb–45rb";
      } else if (info.isUnyrOrReglue) {
        estEl.value = info.withDeep ? "Rp30.000+" : "Harga Khusus";
      } else if (info.harga <= 0) {
        estEl.value = "Harga Khusus";
      } else {
        estEl.value = rp(info.harga);
      }
    }
  };

  const updateSummary = () => {
    let total = 0;
    let hasConsult = false;
    let hasWithDeep30 = false;
    const chosen: Array<{ sepatu: string; layanan: string; harga: number }> = [];
    rowsWrap.querySelectorAll(".shoe-row").forEach((r) => {
      syncRowNotesAndPrice(r);
      const info = getRowTreatmentInfo(r);
      if (info.harga <= 0 || info.isBag || info.isUnyrOrReglue) hasConsult = true;
      if (info.withDeep) hasWithDeep30 = true;
      total += info.harga;
      chosen.push({ sepatu: "", layanan: info.layanan, harga: info.harga });
    });

    currentTotal = total;
    const totEl = document.getElementById("w-total-lbl");
    if (totEl) {
      if (total > 0) {
        totEl.textContent = hasConsult ? `${rp(total)}+` : rp(total);
      } else if (hasWithDeep30) {
        totEl.textContent = "Rp30.000+";
      } else {
        totEl.textContent = "Harga Khusus (Admin)";
      }
    }
    const dlEl = document.getElementById("w-dl-lbl");
    const days = orderEstimasiHari(chosen, svcLike);
    const startYmd =
      (document.getElementById("w-planned-date") as HTMLInputElement | null)?.value ||
      ymd(new Date());
    currentDeadline = calcDeadlineFromStart(startYmd, days);
    if (dlEl) {
      dlEl.textContent = `${tglShort(currentDeadline)} (${days} hari)`;
    }

    if (pDp) {
      pDp.disabled = hasConsult;
      pDp.style.display = hasConsult ? "none" : "";
    }
    if (pNow) {
      pNow.disabled = hasConsult;
      pNow.style.display = hasConsult ? "none" : "";
    }
    if (consultNote) consultNote.style.display = hasConsult ? "" : "none";
    if (hasConsult && payChoice !== "later") {
      setPayChoice("later");
    }
  };

  const renumber = () => {
    rowsWrap.querySelectorAll(".shoe-row").forEach((r, i) => {
      const lbl = r.querySelector(".shoe-num");
      if (lbl) lbl.textContent = `Item #${i + 1}`;
    });
  };

  const bindRow = (row: Element) => {
    const xs = row.querySelector(".pub-xs") as HTMLInputElement;
    const sel = row.querySelector(".pub-xl") as HTMLSelectElement;
    const addDeep = row.querySelector(".pub-add-deep") as HTMLInputElement | null;
    xs.oninput = () => persistBookingDraft();
    sel.onchange = () => {
      updateSummary();
      persistBookingDraft();
    };
    if (addDeep) {
      addDeep.onchange = () => {
        updateSummary();
        persistBookingDraft();
      };
    }
    const delBtn = row.querySelector<HTMLButtonElement>("[data-pub-del]");
    if (delBtn) {
      delBtn.onclick = () => {
        row.remove();
        renumber();
        updateSummary();
        persistBookingDraft();
      };
    }
  };

  let isDropMode = false;
  const namaInp = document.getElementById("w-nama") as HTMLInputElement | null;
  const waInp = document.getElementById("w-wa") as HTMLInputElement | null;
  const catInp = document.getElementById("w-cat") as HTMLInputElement | null;
  const mAlamat = document.getElementById("w-mode-alamat");
  const mDrop = document.getElementById("w-mode-drop");
  const alamatEl = document.getElementById("w-alamat") as HTMLInputElement | null;
  const dropEl = document.getElementById("w-drop") as HTMLSelectElement | null;

  const persistBookingDraft = () => {
    if (thankYouBooking) return;
    const items: Array<{ sepatu: string; layanan: string }> = [];
    rowsWrap.querySelectorAll(".shoe-row").forEach((r) => {
      const sepatu = (r.querySelector(".pub-xs") as HTMLInputElement)?.value || "";
      const sel = r.querySelector(".pub-xl") as HTMLSelectElement | null;
      const layanan = (sel?.selectedOptions[0]?.text || "").split(" (")[0];
      items.push({ sepatu, layanan });
    });
    saveDraft(BOOKING_DRAFT_KEY, {
      nama: namaInp?.value || "",
      wa: waInp?.value || "",
      isDropMode,
      alamat: alamatEl?.value || "",
      dropPoint: dropEl?.value || "",
      cat: catInp?.value || "",
      payChoice,
      dp: dpInput?.value || "Rp0",
      items,
    } satisfies BookingDraft);
  };

  const plannedLblEl = document.getElementById("w-planned-date-lbl");
  const todayStr = ymd(new Date());
  const tomDate = new Date();
  tomDate.setDate(tomDate.getDate() + 1);
  const tomorrowStr = ymd(tomDate);
  bindDatePicker(
    {
      id: "w-planned-date",
      minDate: todayStr,
      placeholder: "Pilih tanggal rencana...",
      presets: [
        { label: "Hari Ini", value: todayStr },
        { label: "Besok", value: tomorrowStr },
      ],
    },
    () => updateSummary()
  );

  const setLocMode = (drop: boolean) => {
    isDropMode = drop;
    if (mAlamat) mAlamat.classList.toggle("active", !drop);
    if (mDrop) mDrop.classList.toggle("active", drop);
    if (alamatEl) alamatEl.style.display = drop ? "none" : "";
    if (dropEl) dropEl.style.display = drop ? "" : "none";
    if (plannedLblEl) {
      plannedLblEl.textContent = drop
        ? "Tanggal Rencana Drop *"
        : "Tanggal Rencana Penjemputan *";
    }
  };
  if (mAlamat) mAlamat.onclick = () => { setLocMode(false); persistBookingDraft(); };
  if (mDrop) mDrop.onclick = () => { setLocMode(true); persistBookingDraft(); };

  const draft = !thankYouBooking ? loadDraft<BookingDraft>(BOOKING_DRAFT_KEY) : null;
  if (draft) {
    if (namaInp) namaInp.value = draft.nama || "";
    if (waInp) waInp.value = draft.wa || "";
    if (catInp) catInp.value = draft.cat || "";
    setLocMode(Boolean(draft.isDropMode));
    if (alamatEl) alamatEl.value = draft.alamat || "";
    if (dropEl && draft.dropPoint) dropEl.value = draft.dropPoint;
    if (Array.isArray(draft.items) && draft.items.length > 0) {
      rowsWrap.innerHTML = "";
      draft.items.forEach((it, idx) => {
        const wrap = document.createElement("div");
        wrap.innerHTML = createPublicShoeRow(idx);
        const node = wrap.firstElementChild!;
        const xs = node.querySelector(".pub-xs") as HTMLInputElement | null;
        const sel = node.querySelector(".pub-xl") as HTMLSelectElement | null;
        const estEl = node.querySelector(".pub-xh") as HTMLInputElement | null;
        if (xs) xs.value = it.sepatu || "";
        if (sel && it.layanan) {
          const opt = Array.from(sel.options).find((o) =>
            o.text.toLowerCase().startsWith(it.layanan.toLowerCase())
          );
          if (opt) sel.selectedIndex = opt.index;
          if (estEl) {
            const h = Number(sel.value) || 0;
            estEl.value = h > 0 ? rp(h) : "Konsultasi Admin";
          }
        }
        rowsWrap.appendChild(node);
      });
    }
    if (draft.payChoice) setPayChoice(draft.payChoice);
    if (dpInput && draft.dp) dpInput.value = draft.dp;
  }

  rowsWrap.querySelectorAll(".shoe-row").forEach(bindRow);

  if (presetService) {
    const svcTarget = presetService;
    presetService = "";
    const firstSel = rowsWrap.querySelector(".pub-xl") as HTMLSelectElement | null;
    if (firstSel) {
      const opt = Array.from(firstSel.options).find((o) =>
        o.text.toLowerCase().startsWith(svcTarget.toLowerCase())
      );
      if (opt) {
        firstSel.selectedIndex = opt.index;
        firstSel.dispatchEvent(new Event("change"));
      }
    }
  }

  updateSummary();

  const addBtn = document.getElementById("w-add-item");
  if (addBtn) {
    addBtn.onclick = () => {
      const idx = rowsWrap.querySelectorAll(".shoe-row").length;
      const wrap = document.createElement("div");
      wrap.innerHTML = createPublicShoeRow(idx);
      const node = wrap.firstElementChild!;
      rowsWrap.appendChild(node);
      bindRow(node);
      updateSummary();
      persistBookingDraft();
    };
  }

  if (presetDrop) {
    const dpTarget = presetDrop;
    presetDrop = "";
    setLocMode(true);
    if (dropEl) dropEl.value = dpTarget;
  }

  namaInp?.addEventListener("input", persistBookingDraft);
  waInp?.addEventListener("input", persistBookingDraft);
  alamatEl?.addEventListener("input", persistBookingDraft);
  dropEl?.addEventListener("change", persistBookingDraft);
  catInp?.addEventListener("input", persistBookingDraft);

  if (dpInput) {
    dpInput.oninput = () => {
      fmtRupiahInput(dpInput);
      persistBookingDraft();
    };
    dpInput.onfocus = () => dpInput.select();
  }
  if (dp50Btn && dpInput) {
    dp50Btn.onclick = () => {
      dpInput.value = rp(Math.round(currentTotal / 2));
      persistBookingDraft();
    };
  }

  if (pLater) pLater.onclick = () => { setPayChoice("later"); persistBookingDraft(); };
  if (pDp) pDp.onclick = () => { if (!pDp.disabled) { setPayChoice("dp"); persistBookingDraft(); } };
  if (pNow) pNow.onclick = () => { if (!pNow.disabled) { setPayChoice("full"); persistBookingDraft(); } };

  const stepForm = document.getElementById("bk-step-form")!;
  const stepProof = document.getElementById("bk-step-proof")!;
  const stepThanks = document.getElementById("bk-step-thanks")!;
  const topBackBar = document.getElementById("btn-back-welcome")?.parentElement;

  let buktiTfDataUrl = "";
  let fotoSepatuDataUrl = "";
  let createdBooking: CustomerBooking | null = thankYouBooking;

  const collectAndValidateForm = () => {
    const namaEl = document.getElementById("w-nama") as HTMLInputElement | null;
    const waEl = document.getElementById("w-wa") as HTMLInputElement | null;
    const catEl = document.getElementById("w-cat") as HTMLInputElement | null;
    const nama = namaEl?.value.trim() || "";
    const wa = waEl?.value.trim() || "";
    const selectedDrop = dropEl?.value.trim() || "";
    const alamat = isDropMode
      ? selectedDrop
        ? `Drop: ${selectedDrop}`
        : ""
      : (alamatEl?.value.trim() || "");
    const catatan = catEl?.value.trim() || "";

    if (!nama) return focusInvalidField(namaEl, "Nama Anda wajib diisi");
    const waErr = validateIndonesianWa(wa);
    if (waErr) return focusInvalidField(waEl, waErr);
    if (isDropMode && !selectedDrop) {
      return focusInvalidField(dropEl, "Pilih titik drop mitra dahulu");
    }
    if (!alamat) return focusInvalidField(alamatEl, "Alamat penjemputan wajib diisi");

    const items: Array<{ sepatu: string; layanan: string; harga: number }> = [];
    let invalidShoeEl: HTMLInputElement | null = null;
    let invalidShoeIdx = 0;
    rowsWrap.querySelectorAll(".shoe-row").forEach((r, idx) => {
      const shoeInput = r.querySelector(".pub-xs") as HTMLInputElement | null;
      const sepatu = shoeInput?.value.trim() || "";
      const info = getRowTreatmentInfo(r);
      if (!sepatu && !invalidShoeEl) {
        invalidShoeEl = shoeInput;
        invalidShoeIdx = idx + 1;
      }
      items.push({ sepatu, layanan: info.layanan, harga: info.harga });
    });

    if (invalidShoeEl || !items.length) {
      return focusInvalidField(
        invalidShoeEl,
        `Merk / jenis barang pada Item #${invalidShoeIdx || 1} wajib diisi`
      );
    }

    const total = items.reduce((a, x) => a + x.harga, 0);
    let dpAmount = 0;
    if (payChoice === "dp") {
      dpAmount = dpInput ? parseNum(dpInput.value) : 0;
      if (dpAmount <= 0) {
        return focusInvalidField(dpInput, "Masukkan nominal DP lebih dari Rp0");
      }
      if (total > 0 && dpAmount > total) {
        return focusInvalidField(dpInput, "Nominal DP melebihi total tagihan");
      }
    } else if (payChoice === "full") {
      dpAmount = total;
    }

    const plannedDate =
      (document.getElementById("w-planned-date") as HTMLInputElement | null)?.value ||
      todayStr;

    return {
      nama,
      wa,
      alamat,
      ...(isDropMode ? { drop_point: selectedDrop } : {}),
      items,
      deadline: currentDeadline,
      planned_date: plannedDate,
      cat: catatan,
      pay_choice: payChoice,
      dp_amount: dpAmount,
    };
  };

  const BOOKING_COOLDOWN_MS = 30_000;
  const BOOKING_LAST_KEY = "csc-booking-last-submit";

  const executeSendBooking = async (
    payload: NonNullable<ReturnType<typeof collectAndValidateForm>>,
    bukti?: string,
    fotoSepatu?: string
  ) => {
    try {
      const lastSubmit = Number(localStorage.getItem(BOOKING_LAST_KEY) || "0");
      const elapsed = Date.now() - lastSubmit;
      if (lastSubmit > 0 && elapsed < BOOKING_COOLDOWN_MS) {
        const waitSec = Math.ceil((BOOKING_COOLDOWN_MS - elapsed) / 1000);
        toast(`Tunggu ${waitSec} detik sebelum mengirim pesanan lagi`);
        return;
      }
    } catch {
      // Ignore storage error
    }

    try {
      const bk = await submitCustomerBooking({
        ...payload,
        ...(bukti ? { bukti_tf: bukti } : {}),
        ...(fotoSepatu ? { foto_sepatu: fotoSepatu } : {}),
      });
      try {
        localStorage.setItem(BOOKING_LAST_KEY, String(Date.now()));
      } catch {
        // Ignore storage error
      }
      createdBooking = bk;
      thankYouBooking = bk;
      clearDraft(BOOKING_DRAFT_KEY);
      await showSendingBookingTransition(bk.kode, bk.nama, 2500);
      // Query fresh DOM nodes in case store subscription re-rendered during submit
      const liveForm = document.getElementById("bk-step-form");
      const liveProof = document.getElementById("bk-step-proof");
      const liveThanks = document.getElementById("bk-step-thanks");
      const liveBackBar = document.getElementById("btn-back-welcome")?.parentElement;
      if (liveForm) liveForm.style.display = "none";
      if (liveProof) liveProof.style.display = "none";
      if (liveThanks) liveThanks.style.display = "";
      if (liveBackBar) liveBackBar.style.display = "none";
      const kodeEl = document.getElementById("w-thanks-kode");
      if (kodeEl) kodeEl.textContent = bk.kode;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      toast("Gagal mengirim pesanan, silakan coba lagi");
    }
  };

  if (submitBtn) {
    submitBtn.onclick = () => {
      const payload = collectAndValidateForm();
      if (!payload) return;

      const isLater = payChoice === "later";
      const tfSec = document.getElementById("w-tf-section");
      const proofTitle = document.getElementById("w-proof-title");
      const proofEyebrow = document.getElementById("w-proof-eyebrow");
      if (tfSec) tfSec.style.display = isLater ? "none" : "";
      if (proofEyebrow) {
        proofEyebrow.textContent = isLater ? "LANGKAH TERAKHIR" : "KONFIRMASI PEMBAYARAN";
      }
      if (proofTitle) {
        proofTitle.textContent = isLater
          ? "FOTO SEPATU (OPSIONAL)"
          : "PEMBAYARAN & FOTO SEPATU";
      }

      const amtEl = document.getElementById("w-proof-amount");
      if (amtEl) {
        amtEl.textContent =
          payload.dp_amount > 0 ? rp(payload.dp_amount) : "Sesuai Konfirmasi Admin";
      }
      stepForm.style.display = "none";
      stepProof.style.display = "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  }

  // Bukti TF & Foto Sepatu upload + WebP preview
  const buktiInput = document.getElementById("w-bukti-file") as HTMLInputElement | null;
  const buktiPick = document.getElementById("w-bukti-pick");
  const buktiClear = document.getElementById("w-bukti-clear");
  const buktiPreview = document.getElementById("w-bukti-preview");

  const shoeInput = document.getElementById("w-shoe-file") as HTMLInputElement | null;
  const shoePick = document.getElementById("w-shoe-pick");
  const shoeClear = document.getElementById("w-shoe-clear");
  const shoePreview = document.getElementById("w-shoe-preview");

  const syncBuktiPreview = () => {
    if (buktiPreview) {
      buktiPreview.innerHTML = buktiTfDataUrl
        ? `<img src="${buktiTfDataUrl}" alt="Preview Bukti Transfer" style="width:100%;max-height:300px;object-fit:contain;border-radius:12px;border:1px solid var(--border-subtle);background:#fff">`
        : "";
    }
    if (buktiClear) buktiClear.style.display = buktiTfDataUrl ? "" : "none";
    if (buktiPick) {
      buktiPick.textContent = buktiTfDataUrl ? "Upload Ulang Bukti TF" : "Pilih / Upload Bukti TF";
    }
  };

  const syncShoePreview = () => {
    if (shoePreview) {
      shoePreview.innerHTML = fotoSepatuDataUrl
        ? `<img src="${fotoSepatuDataUrl}" alt="Preview Foto Sepatu" style="width:100%;max-height:260px;object-fit:contain;border-radius:12px;border:1px solid var(--border-subtle);background:#fff">`
        : "";
    }
    if (shoeClear) shoeClear.style.display = fotoSepatuDataUrl ? "" : "none";
    if (shoePick) {
      shoePick.textContent = fotoSepatuDataUrl ? "Ganti Foto Sepatu" : "Upload Foto Sepatu";
    }
  };

  if (buktiPick && buktiInput) {
    buktiPick.onclick = () => {
      buktiInput.value = "";
      buktiInput.click();
    };
  }
  if (buktiInput) {
    buktiInput.onchange = async () => {
      const f = buktiInput.files?.[0];
      if (!f) return;
      try {
        buktiTfDataUrl = await compressImageToWebP(f, 900, 0.78);
        syncBuktiPreview();
        toast("Bukti transfer dimuat (WebP)");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal memuat gambar");
      }
    };
  }
  if (buktiClear) {
    buktiClear.onclick = () => {
      buktiTfDataUrl = "";
      syncBuktiPreview();
    };
  }

  if (shoePick && shoeInput) {
    shoePick.onclick = () => {
      shoeInput.value = "";
      shoeInput.click();
    };
  }
  if (shoeInput) {
    shoeInput.onchange = async () => {
      const f = shoeInput.files?.[0];
      if (!f) return;
      try {
        fotoSepatuDataUrl = await compressImageToWebP(f, 900, 0.76);
        syncShoePreview();
        toast("Foto sepatu dimuat (WebP)");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal memuat gambar");
      }
    };
  }
  if (shoeClear) {
    shoeClear.onclick = () => {
      fotoSepatuDataUrl = "";
      syncShoePreview();
    };
  }

  const proofBack = document.getElementById("w-proof-back");
  if (proofBack) {
    proofBack.onclick = () => {
      stepProof.style.display = "none";
      stepForm.style.display = "";
    };
  }

  const proofSend = document.getElementById("w-proof-send") as HTMLButtonElement | null;
  if (proofSend) {
    proofSend.onclick = async () => {
      if (payChoice !== "later" && !buktiTfDataUrl) {
        focusInvalidField(buktiPick, "Wajib mengunggah foto bukti transfer terlebih dahulu");
        return;
      }
      const payload = collectAndValidateForm();
      if (!payload) return;
      proofSend.disabled = true;
      await executeSendBooking(
        payload,
        payChoice !== "later" ? buktiTfDataUrl : undefined,
        fotoSepatuDataUrl || undefined
      );
      proofSend.disabled = false;
    };
  }

  const copyKodeBtn = document.getElementById("w-copy-kode");
  if (copyKodeBtn) {
    copyKodeBtn.onclick = async () => {
      const kode = (
        createdBooking?.kode ||
        thankYouBooking?.kode ||
        document.getElementById("w-thanks-kode")?.textContent ||
        ""
      ).trim();
      if (!kode || kode === "-") return;

      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(kode);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) {
        const ta = document.createElement("textarea");
        ta.value = kode;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, kode.length);
        try {
          copied = document.execCommand("copy");
        } catch {
          copied = false;
        }
        ta.remove();
      }

      if (copied) {
        const prev = copyKodeBtn.textContent;
        copyKodeBtn.textContent = "Tersalin ✓";
        setTimeout(() => {
          copyKodeBtn.textContent = prev || "Salin Kode";
        }, 1800);
        toast("Kode pesanan disalin");
      } else {
        toast("Gagal menyalin otomatis, silakan salin manual");
      }
    };
  }

  const trackBtn = document.getElementById("w-thanks-track");
  if (trackBtn) {
    trackBtn.onclick = () => {
      const bk = createdBooking || thankYouBooking;
      thankYouBooking = null;
      if (bk) onGoPantau(bk.kode);
    };
  }

  const homeBtn = document.getElementById("w-thanks-home");
  if (homeBtn) {
    homeBtn.onclick = () => {
      thankYouBooking = null;
      onBackWelcome();
    };
  }
}
