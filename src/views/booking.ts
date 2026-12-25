import { getPublicCatalog } from "../store";
import { icons } from "../ui/icons";
import { closeModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import {
  encodeBookingPrefill,
  normalizeWaNumber,
  type BookingPrefill,
} from "../utils/booking-prefill";
import { addDaysYmd, orderEstimasiHari } from "../utils/calc";
import { esc, rp, tglShort, ymd } from "../utils/format";

let presetService = "";
let presetDrop = "";

export function setBookingPreset(opts: { service?: string; drop?: string }): void {
  presetService = opts.service || "";
  presetDrop = opts.drop || "";
}

function createPublicShoeRow(idx: number): string {
  const cat = getPublicCatalog();
  const svcs = cat.services;
  return `
    <div class="shoe-row" data-pub-row="${idx}">
      <div class="shoe-row-top">
        <span class="shoe-num">Sepatu #${idx + 1}</span>
        ${
          idx > 0
            ? `<button class="btn danger sm" data-pub-del="${idx}" type="button">Hapus</button>`
            : ""
        }
      </div>
      <label>Merk / Jenis Sepatu *</label>
      <input class="pub-xs" placeholder="mis. Nike Air Force 1 Putih">
      <div class="row" style="margin-top:8px">
        <div>
          <label>Layanan *</label>
          <select class="pub-xl">
            ${svcs
              .map(
                (s) =>
                  `<option value="${s.harga}" data-est="${s.estimasi_hari}">${esc(
                    s.nama
                  )} (${s.estimasi_hari}h)</option>`
              )
              .join("")}
          </select>
        </div>
        <div>
          <label>Perkiraan Biaya</label>
          <input class="mono pub-xh" value="${
            svcs[0] && svcs[0].harga > 0 ? rp(svcs[0].harga) : "Konsultasi Admin"
          }" readonly>
        </div>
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
          <img class="brand-ic" src="/icons/logo-icon.png" alt="Cungking.Shoescleaning">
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
          <div class="page-nav-bar" style="margin-bottom:14px">
            <button class="btn sec sm" id="btn-back-welcome" type="button">← Kembali ke Beranda</button>
          </div>

          <div class="welcome-sec-head" style="margin-bottom:18px">
            <div>
              <div class="welcome-eyebrow">PESAN LEWAT WHATSAPP</div>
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

              <div class="shoe-card" style="margin-top:14px">
                <div class="shoe-card-head">
                  <strong>Sepatu &amp; Layanan</strong>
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
                <div class="pill-tabs" style="width:fit-content">
                  <button type="button" class="pill-tab active" id="w-pay-later">Nanti Setelah Konfirmasi</button>
                  <button type="button" class="pill-tab" id="w-pay-now">Bayar Sekarang</button>
                </div>
                <div id="w-pay-info" class="extra-item-box" style="display:none;margin-top:10px">
                  <strong>Rekening / QRIS Toko:</strong>
                  <div style="margin-top:6px;font-size:13px;line-height:1.6">
                    ${
                      cat.rekening_accounts.length
                        ? cat.rekening_accounts.map((a) => `<div>• ${esc(a)}</div>`).join("")
                        : "<div>Tanyakan nomor rekening ke admin lewat WhatsApp.</div>"
                    }
                  </div>
                  ${
                    cat.qris_img
                      ? `<div style="margin-top:8px"><img src="${cat.qris_img}" alt="QRIS" style="width:130px;height:130px;object-fit:contain;background:#fff;padding:4px;border-radius:8px;border:1px solid var(--border)"></div>`
                      : ""
                  }
                  <p class="muted" style="margin:8px 0 0;font-size:12px">
                    Setelah menekan tombol kirim, langsung <strong>lampirkan foto bukti transfer</strong> di chat WhatsApp.
                  </p>
                </div>
              </div>

              <div style="margin-top:10px">
                <label for="w-cat">Catatan Tambahan (Opsional)</label>
                <input id="w-cat" placeholder="mis. noda kopi di bagian depan / minta jemput sore">
              </div>

              <div class="acts" style="margin-top:16px;justify-content:flex-end">
                <button class="btn" id="w-submit" type="button">Kirim Booking via WhatsApp</button>
              </div>
            </div>

            <div class="card ws-booking-note-card" style="margin-bottom:0">
              <span class="soft-chip dark-ink">CARA PESAN</span>
              <h3 style="margin:10px 0 8px;font-size:17px">Tinggal Isi, Kirim ke WA</h3>
              <p class="muted" style="margin:0 0 12px;font-size:13px;line-height:1.55">
                Isi form di samping lalu kirim ke WhatsApp kami. Admin langsung balas untuk konfirmasi jemput atau jadwal antar ke titik drop.
              </p>
              <div class="extra-item-box" style="margin:0;font-size:12.5px;line-height:1.6">
                <div><strong>1.</strong> Pilih alamat jemput atau titik drop mitra.</div>
                <div><strong>2.</strong> Masukkan merk sepatu dan layanan cuci.</div>
                <div><strong>3.</strong> Pilih bayar nanti atau langsung kirim bukti transfer di WA.</div>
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
  onToggleTheme: (el?: HTMLElement) => void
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

  const updateSummary = () => {
    let total = 0;
    let hasConsult = false;
    const chosen: Array<{ sepatu: string; layanan: string; harga: number }> = [];
    rowsWrap.querySelectorAll(".shoe-row").forEach((r) => {
      const sel = r.querySelector(".pub-xl") as HTMLSelectElement;
      const harga = Number(sel.value) || 0;
      const layananFull = sel.selectedOptions[0]?.text || "";
      const layanan = layananFull.split(" (")[0] || layananFull;
      if (harga <= 0) hasConsult = true;
      total += harga;
      chosen.push({ sepatu: "", layanan, harga });
    });

    const totEl = document.getElementById("w-total-lbl");
    if (totEl) {
      totEl.textContent =
        total > 0 ? (hasConsult ? `${rp(total)}+` : rp(total)) : "Konsultasi";
    }
    const dlEl = document.getElementById("w-dl-lbl");
    if (dlEl) {
      const svcLike = cat.services.map((s) => ({ ...s, aktif: true, urutan: 1 }));
      const days = orderEstimasiHari(chosen, svcLike);
      dlEl.textContent = `${tglShort(addDaysYmd(ymd(new Date()), days))} (${days}h)`;
    }
  };

  const renumber = () => {
    rowsWrap.querySelectorAll(".shoe-row").forEach((r, i) => {
      const lbl = r.querySelector(".shoe-num");
      if (lbl) lbl.textContent = `Sepatu #${i + 1}`;
    });
  };

  const bindRow = (row: Element) => {
    const sel = row.querySelector(".pub-xl") as HTMLSelectElement;
    const estEl = row.querySelector(".pub-xh") as HTMLInputElement;
    sel.onchange = () => {
      const h = Number(sel.value) || 0;
      estEl.value = h > 0 ? rp(h) : "Konsultasi Admin";
      updateSummary();
    };
    const delBtn = row.querySelector<HTMLButtonElement>("[data-pub-del]");
    if (delBtn) {
      delBtn.onclick = () => {
        row.remove();
        renumber();
        updateSummary();
      };
    }
  };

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
        firstSel.value = opt.value;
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
    };
  }

  let isDropMode = false;
  const mAlamat = document.getElementById("w-mode-alamat");
  const mDrop = document.getElementById("w-mode-drop");
  const alamatEl = document.getElementById("w-alamat") as HTMLInputElement | null;
  const dropEl = document.getElementById("w-drop") as HTMLSelectElement | null;

  const setLocMode = (drop: boolean) => {
    isDropMode = drop;
    if (mAlamat) mAlamat.classList.toggle("active", !drop);
    if (mDrop) mDrop.classList.toggle("active", drop);
    if (alamatEl) alamatEl.style.display = drop ? "none" : "";
    if (dropEl) dropEl.style.display = drop ? "" : "none";
  };
  if (mAlamat) mAlamat.onclick = () => setLocMode(false);
  if (mDrop) mDrop.onclick = () => setLocMode(true);

  if (presetDrop) {
    const dpTarget = presetDrop;
    presetDrop = "";
    setLocMode(true);
    if (dropEl) dropEl.value = dpTarget;
  }

  let payNow = false;
  const pLater = document.getElementById("w-pay-later");
  const pNow = document.getElementById("w-pay-now");
  const pInfo = document.getElementById("w-pay-info");
  const setPayMode = (now: boolean) => {
    payNow = now;
    if (pLater) pLater.classList.toggle("active", !now);
    if (pNow) pNow.classList.toggle("active", now);
    if (pInfo) pInfo.style.display = now ? "" : "none";
  };
  if (pLater) pLater.onclick = () => setPayMode(false);
  if (pNow) pNow.onclick = () => setPayMode(true);

  const submitBtn = document.getElementById("w-submit");
  if (submitBtn) {
    submitBtn.onclick = () => {
      const nama = (document.getElementById("w-nama") as HTMLInputElement).value.trim();
      const wa = (document.getElementById("w-wa") as HTMLInputElement).value.trim();
      const selectedDrop = dropEl?.value.trim() || "";
      const alamat = isDropMode
        ? selectedDrop
          ? `Drop: ${selectedDrop}`
          : ""
        : (alamatEl?.value.trim() || "");
      const catatan = (document.getElementById("w-cat") as HTMLInputElement).value.trim();

      if (!nama) return toast("Nama wajib diisi");
      if (!wa) return toast("No. WhatsApp aktif wajib diisi");
      if (isDropMode && !selectedDrop) return toast("Pilih titik drop mitra dahulu");
      if (!alamat) return toast("Alamat wajib diisi");

      const items: Array<{ sepatu: string; layanan: string; harga: number }> = [];
      let missingShoe = false;
      rowsWrap.querySelectorAll(".shoe-row").forEach((r) => {
        const sepatu = (r.querySelector(".pub-xs") as HTMLInputElement).value.trim();
        const sel = r.querySelector(".pub-xl") as HTMLSelectElement;
        const harga = Number(sel.value) || 0;
        const layanan = (sel.selectedOptions[0]?.text || "").split(" (")[0];
        if (!sepatu) missingShoe = true;
        items.push({ sepatu, layanan, harga });
      });

      if (missingShoe || !items.length) {
        return toast("Merk / jenis sepatu wajib diisi");
      }

      const prefill: BookingPrefill = {
        nama,
        wa,
        alamat,
        ...(isDropMode ? { drop_point: selectedDrop } : {}),
        items,
        ...(catatan ? { cat: catatan } : {}),
        payNow,
      };
      const token = encodeBookingPrefill(prefill);
      const adminLink = `${window.location.origin}/admin/order-baru?b=${token}`;
      const total = items.reduce((a, x) => a + x.harga, 0);

      const lines = [
        "*BOOKING CUCI SEPATU*",
        "*Cungking.ShoesCleaning*",
        "",
        `Nama : ${nama}`,
        `No. WA : ${wa}`,
        `Lokasi : ${alamat}`,
        "",
        ...items.map(
          (x, i) =>
            `${i + 1}. ${x.sepatu} — ${x.layanan} (${
              x.harga > 0 ? rp(x.harga) : "Konsultasi"
            })`
        ),
        "",
        `Estimasi Total : ${total > 0 ? rp(total) : "Konsultasi Admin"}`,
        `Pembayaran : ${
          payNow
            ? "Saya ingin bayar / lunas sekarang (bukti TF menyusul di chat ini)"
            : "Tunggu konfirmasi admin"
        }`,
        ...(catatan ? [`Catatan : ${catatan}`] : []),
        "",
        "---",
        `Link Input Cepat Admin:\n${adminLink}`,
      ].join("\n");

      const adminWa = normalizeWaNumber(cat.wa_admin || "");
      if (adminWa) {
        const waUrl = `https://wa.me/${adminWa}?text=${encodeURIComponent(lines)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
        toast("Mengarahkan ke WhatsApp Admin...");
      } else {
        openModal(`
          <h3>PESAN BOOKING SIAP DIKIRIM</h3>
          <p class="muted" style="font-size:13px">Nomor WhatsApp Admin belum diatur di Master. Salin pesan di bawah ini atau atur No. WA Admin di Master → Edit Nota.</p>
          <textarea id="w-msg-copy" rows="8" style="width:100%;font-size:12px">${esc(lines)}</textarea>
          <div class="acts" style="margin-top:12px">
            <button class="btn sm" id="w-copy-btn" type="button">Salin Pesan</button>
            <button class="btn sec sm" id="w-close-btn" type="button">Tutup</button>
          </div>
        `);
        document.getElementById("w-close-btn")!.onclick = closeModal;
        document.getElementById("w-copy-btn")!.onclick = async () => {
          await navigator.clipboard?.writeText(lines).catch(() => {});
          toast("Pesan booking disalin");
        };
      }
    };
  }
}
