import { createOrder, state } from "../store";
import type { OrderItem, PaymentMethod, RouteId } from "../types";
import { toast } from "../ui/toast";
import { esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import type { BookingPrefill } from "../utils/booking-prefill";
import { addDaysYmd, orderEstimasiHari } from "../utils/calc";
import { showNotaModal } from "./order-list";

function serviceOptionsHtml(selectedName?: string): string {
  const active = state.services.filter((s) => s.aktif);
  if (!active.length) {
    return `<option value="0">Layanan Default</option>`;
  }
  return active
    .map(
      (s) =>
        `<option value="${s.harga}" ${
          selectedName && s.nama === selectedName ? "selected" : ""
        }>${esc(s.nama)}</option>`
    )
    .join("");
}

let pendingPrefill: BookingPrefill | null = null;

export function setPendingBookingPrefill(p: BookingPrefill | null): void {
  pendingPrefill = p;
}

function createShoeRowHtml(
  index: number,
  defaultServiceName?: string,
  defaultPrice?: number
): string {
  const active = state.services.filter((s) => s.aktif);
  const fallbackSvc = active[0];
  const svcName = defaultServiceName || fallbackSvc?.nama || "";
  const svcPrice =
    defaultPrice !== undefined ? defaultPrice : fallbackSvc?.harga ?? 0;

  return `
    <div class="shoe-row" data-idx="${index}">
      <div class="shoe-row-head">
        <span>Sepatu #${index + 1}</span>
        ${
          index > 0
            ? `<button type="button" class="btn sec xs btn-rm-shoe">Hapus</button>`
            : ""
        }
      </div>

      <label>Merk / Jenis Sepatu *</label>
      <input class="xs" placeholder="mis. Nike Air Force putih">

      <div class="row shoe-svc-row">
        <div>
          <label>Layanan *</label>
          <select class="xl">${serviceOptionsHtml(svcName)}</select>
        </div>
        <div>
          <div class="price-lbl-row">
            <label style="margin:0">Harga (IDR)</label>
            <label class="mini-switch" title="Normal (harga paten) / Khusus (harga kustom)">
              <input type="checkbox" class="sw-khusus">
              <span class="sw-txt sw-left">Normal</span>
              <span class="sw-track"><span class="sw-knob"></span></span>
              <span class="sw-txt sw-right">Khusus</span>
            </label>
          </div>
          <input class="xh mono" inputmode="numeric" value="${rp(svcPrice)}" readonly>
        </div>
      </div>
    </div>
  `;
}

export function renderOrderNew(): string {
  const firstSvc = state.services.find((s) => s.aktif);
  return `
    <div class="page-narrow">
      <div class="sec-head">
        <h2 class="sec-title">Order Sepatu Masuk</h2>
      </div>
      <div class="card">
        <label for="f-nama">Nama Pelanggan *</label>
        <input id="f-nama" placeholder="mis. Budi Santoso">

        <div class="row">
          <div>
            <label for="f-wa">No. WhatsApp *</label>
            <input id="f-wa" inputmode="tel" placeholder="08xxxxxxxxxx">
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px">
              <label for="f-alamat" style="margin:0">Lokasi / Alamat *</label>
              <div class="pill-tabs" style="padding:2px">
                <button type="button" class="pill-tab active" id="btn-mode-alamat" style="padding:3px 9px;font-size:11px">Alamat</button>
                <button type="button" class="pill-tab" id="btn-mode-drop" style="padding:3px 9px;font-size:11px">Drop Sepatu</button>
              </div>
            </div>
            <input id="f-alamat" placeholder="mis. Tanjung Wangi">
            <select id="f-drop" style="display:none" aria-label="Pilih titik drop sepatu">
              <option value="">-- Pilih Titik Drop --</option>
              ${state.dropPoints
                .filter((d) => d.aktif)
                .map((d) => `<option value="${esc(d.nama)}">${esc(d.nama)}</option>`)
                .join("")}
            </select>
          </div>
        </div>

        <!-- Card dalam card untuk Merk Sepatu & Layanan -->
        <div class="shoe-card">
          <div class="shoe-card-head">
            <strong>Sepatu &amp; Layanan</strong>
            <div class="muted" style="text-align:right">
              <span>Total: <b class="mono" id="f-total-lbl">${rp(firstSvc?.harga ?? 0)}</b></span>
              <span style="margin-left:10px">Est. Selesai: <b class="mono" id="f-dl-lbl">-</b></span>
            </div>
          </div>
          <div id="shoe-rows">
            ${createShoeRowHtml(0, firstSvc?.nama, firstSvc?.harga)}
          </div>
          <div class="acts" style="margin-top:12px">
            <button class="btn sec sm full" id="btn-add-item" type="button">+ Tambah Sepatu</button>
          </div>
        </div>

        <div class="pay-section">
          <div class="pay-sec-head">
            <label for="f-dp" style="margin:0">Pembayaran Sekarang (Bisa Rp0 / DP / Lunas)</label>
            <div class="pill-tabs">
              <button type="button" class="pill-tab" id="btn-pay-zero">Rp0 (Belum Bayar)</button>
              <button type="button" class="pill-tab" id="btn-pay-dp50">DP 50%</button>
              <button type="button" class="pill-tab" id="btn-pay-full">Lunas</button>
            </div>
          </div>
          <div class="row">
            <div>
              <input id="f-dp" class="mono" inputmode="numeric" value="Rp0">
            </div>
            <div>
              <select id="f-met" aria-label="Metode pembayaran">
                <option value="Tunai">Tunai</option>
                <option value="Transfer">Transfer</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>
          </div>
        </div>

        <label for="f-cat">Catatan (Kondisi Sepatu)</label>
        <input id="f-cat" placeholder="mis. sol lepas sedikit">

        <div class="acts" style="margin-top:18px;justify-content:flex-end">
          <button class="btn" id="btn-save-order" type="button">Simpan Order</button>
        </div>
      </div>
    </div>
  `;
}

export function bindOrderNew(onSaved: (r: RouteId) => void): void {
  const dpEl = document.getElementById("f-dp") as HTMLInputElement | null;
  const rowsContainer = document.getElementById("shoe-rows")!;
  const totalLbl = document.getElementById("f-total-lbl")!;

  const calcTotal = (): number => {
    let sum = 0;
    const chosenItems: OrderItem[] = [];
    rowsContainer.querySelectorAll(".shoe-row").forEach((r) => {
      const h = parseNum((r.querySelector(".xh") as HTMLInputElement).value);
      const l = r.querySelector(".xl") as HTMLSelectElement;
      sum += h;
      chosenItems.push({
        sepatu: "",
        layanan: l.selectedOptions[0]?.text || "",
        harga: h,
      });
    });
    totalLbl.textContent = rp(sum);
    const dlLbl = document.getElementById("f-dl-lbl");
    if (dlLbl) {
      const days = orderEstimasiHari(chosenItems, state.services);
      const dlYmd = addDaysYmd(ymd(new Date()), days);
      dlLbl.textContent = `${tglShort(dlYmd)} (${days}h)`;
    }
    return sum;
  };

  const renumberRows = () => {
    rowsContainer.querySelectorAll(".shoe-row").forEach((r, idx) => {
      const title = r.querySelector(".shoe-row-head > span");
      if (title) title.textContent = `Sepatu #${idx + 1}`;
    });
  };

  const bindRow = (row: Element) => {
    const sel = row.querySelector(".xl") as HTMLSelectElement;
    const hrg = row.querySelector(".xh") as HTMLInputElement;
    const swKhusus = row.querySelector(".sw-khusus") as HTMLInputElement;
    const rmBtn = row.querySelector(".btn-rm-shoe") as HTMLButtonElement | null;

    const applyNormalPrice = () => {
      hrg.value = rp(Number(sel.value) || 0);
      calcTotal();
    };

    sel.onchange = () => {
      if (!swKhusus.checked) {
        applyNormalPrice();
      }
    };

    hrg.oninput = () => {
      fmtRupiahInput(hrg);
      calcTotal();
    };

    swKhusus.onchange = () => {
      if (swKhusus.checked) {
        hrg.readOnly = false;
        hrg.focus();
        toast("Mode Harga Khusus aktif — silakan ubah nominal harga");
      } else {
        hrg.readOnly = true;
        applyNormalPrice();
      }
    };

    if (rmBtn) {
      rmBtn.onclick = () => {
        row.remove();
        renumberRows();
        calcTotal();
      };
    }
  };

  rowsContainer.querySelectorAll(".shoe-row").forEach(bindRow);

  if (dpEl) {
    dpEl.oninput = () => fmtRupiahInput(dpEl);
  }

  document.getElementById("btn-pay-zero")?.addEventListener("click", () => {
    if (dpEl) dpEl.value = "Rp0";
  });
  document.getElementById("btn-pay-dp50")?.addEventListener("click", () => {
    const tot = calcTotal();
    if (dpEl) dpEl.value = rp(Math.floor(tot / 2));
  });
  document.getElementById("btn-pay-full")?.addEventListener("click", () => {
    const tot = calcTotal();
    if (dpEl) dpEl.value = rp(tot);
  });

  const addBtn = document.getElementById("btn-add-item");
  if (addBtn) {
    addBtn.onclick = () => {
      const rows = rowsContainer.querySelectorAll(".shoe-row");
      const lastRow = rows[rows.length - 1];
      let prevSvcName: string | undefined;
      let prevSvcPrice: number | undefined;
      if (lastRow) {
        const lastSel = lastRow.querySelector(".xl") as HTMLSelectElement;
        prevSvcName = lastSel.selectedOptions[0]?.text;
        prevSvcPrice = Number(lastSel.value) || 0;
      }

      const wrap = document.createElement("div");
      wrap.innerHTML = createShoeRowHtml(rows.length, prevSvcName, prevSvcPrice);
      const newRow = wrap.firstElementChild!;
      rowsContainer.appendChild(newRow);
      bindRow(newRow);
      calcTotal();
    };
  }

  const btnModeAlamat = document.getElementById("btn-mode-alamat");
  const btnModeDrop = document.getElementById("btn-mode-drop");
  const alamatInput = document.getElementById("f-alamat") as HTMLInputElement | null;
  const dropSelect = document.getElementById("f-drop") as HTMLSelectElement | null;
  let isDropMode = false;

  const setLocMode = (drop: boolean) => {
    isDropMode = drop;
    if (btnModeAlamat) btnModeAlamat.classList.toggle("active", !drop);
    if (btnModeDrop) btnModeDrop.classList.toggle("active", drop);
    if (alamatInput) alamatInput.style.display = drop ? "none" : "";
    if (dropSelect) dropSelect.style.display = drop ? "" : "none";
  };
  if (btnModeAlamat) btnModeAlamat.onclick = () => setLocMode(false);
  if (btnModeDrop) btnModeDrop.onclick = () => setLocMode(true);

  if (pendingPrefill) {
    const pre = pendingPrefill;
    pendingPrefill = null;
    const namaEl = document.getElementById("f-nama") as HTMLInputElement | null;
    const waEl = document.getElementById("f-wa") as HTMLInputElement | null;
    const catEl = document.getElementById("f-cat") as HTMLInputElement | null;
    if (namaEl) namaEl.value = pre.nama;
    if (waEl) waEl.value = pre.wa;
    if (catEl && pre.cat) catEl.value = pre.cat;

    if (pre.drop_point && dropSelect) {
      setLocMode(true);
      dropSelect.value = pre.drop_point;
    } else if (alamatInput) {
      setLocMode(false);
      alamatInput.value = pre.alamat;
    }

    if (pre.items.length > 0) {
      rowsContainer.innerHTML = "";
      pre.items.forEach((it, idx) => {
        const wrap = document.createElement("div");
        wrap.innerHTML = createShoeRowHtml(idx, it.layanan, it.harga);
        const row = wrap.firstElementChild!;
        const xs = row.querySelector(".xs") as HTMLInputElement | null;
        if (xs) xs.value = it.sepatu;
        rowsContainer.appendChild(row);
        bindRow(row);
      });
    }
    calcTotal();
    if (pre.payNow && dpEl) {
      const full = calcTotal();
      dpEl.value = rp(full);
    }
    if (window.location.search.includes("b=")) {
      window.history.replaceState(null, "", "/admin/order-baru");
    }
    toast("Data booking customer otomatis terisi");
  }

  const saveBtn = document.getElementById("btn-save-order") as HTMLButtonElement | null;
  if (saveBtn) {
    saveBtn.onclick = async () => {
      const nama = (document.getElementById("f-nama") as HTMLInputElement).value.trim();
      const wa = (document.getElementById("f-wa") as HTMLInputElement).value.trim();
      const selectedDrop = dropSelect?.value.trim() || "";
      const alamat = isDropMode
        ? selectedDrop
          ? `Drop: ${selectedDrop}`
          : ""
        : (alamatInput?.value.trim() || "");
      const dp = dpEl ? parseNum(dpEl.value) : 0;

      if (!nama) return toast("Nama pelanggan wajib diisi");
      if (!wa) return toast("No. WhatsApp wajib diisi");
      if (isDropMode && !selectedDrop) return toast("Pilih titik drop sepatu dahulu");
      if (!alamat) return toast("Alamat wajib diisi");

      const items: OrderItem[] = [];
      let missingShoe = false;
      rowsContainer.querySelectorAll(".shoe-row").forEach((row) => {
        const s = (row.querySelector(".xs") as HTMLInputElement).value.trim();
        const l = row.querySelector(".xl") as HTMLSelectElement;
        const h = parseNum((row.querySelector(".xh") as HTMLInputElement).value);
        if (!s) missingShoe = true;
        items.push({
          sepatu: s,
          layanan: l.selectedOptions[0]?.text || "",
          harga: h,
        });
      });

      if (missingShoe || !items.length) {
        return toast("Merk / jenis sepatu wajib diisi");
      }
      if (items.some((x) => !x.layanan)) {
        return toast("Layanan wajib dipilih");
      }

      const total = items.reduce((a, x) => a + x.harga, 0);
      if (total <= 0) {
        return toast("Total harga harus lebih dari Rp0 (aktifkan Harga Khusus jika tarif masih Rp0)");
      }
      if (dp > total) {
        return toast("Pembayaran awal / DP melebihi total harga");
      }

      saveBtn.disabled = true;
      saveBtn.textContent = "Menyimpan...";
      try {
        const created = await createOrder({
          nama,
          wa,
          alamat,
          ...(isDropMode ? { drop_point: selectedDrop } : {}),
          items,
          cat: (document.getElementById("f-cat") as HTMLInputElement).value.trim(),
          dp,
          met: (document.getElementById("f-met") as HTMLSelectElement).value as PaymentMethod,
        });
        toast(`Order ${created.kode} tersimpan`);
        onSaved("list");
        showNotaModal(created.id);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal menyimpan order");
        saveBtn.disabled = false;
        saveBtn.textContent = "Simpan Order";
      }
    };
  }
}
