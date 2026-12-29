import { createOrder, state } from "../store";
import type { OrderItem, PaymentMethod, RouteId } from "../types";
import { bindDatePicker, renderDatePicker } from "../ui/date-picker";
import { focusInvalidField } from "../ui/form-validate";
import { toast } from "../ui/toast";
import { esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import { validateIndonesianWa, type BookingPrefill } from "../utils/booking-prefill";
import { buildPeriods, calcDeadlineFromStart, orderEstimasiHari } from "../utils/calc";
import { clearDraft, loadDraft, saveDraft } from "../utils/draft";
import { showApprovedNotaAndWaModal } from "../ui/notifications";

const ORDER_NEW_DRAFT_KEY = "csc-draft-order-new";

interface OrderNewDraft {
  nama: string;
  wa: string;
  isDropMode: boolean;
  alamat: string;
  dropPoint: string;
  cat: string;
  dp: string;
  met: PaymentMethod;
  items: Array<{ sepatu: string; layanan: string; harga: number; khusus: boolean }>;
}

function serviceOptionsHtml(selectedName?: string): string {
  const active = state.services.filter((s) => s.aktif);
  if (!active.length) {
    return `<option value="0">Treatment Default</option>`;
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
          <label>Treatment *</label>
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
  const todayStr = ymd(new Date());
  return `
    <div class="page-narrow">
      <div class="sec-head">
        <h2 class="sec-title">Order Sepatu Masuk</h2>
      </div>
      <div class="card">
        <div class="extra-item-box" style="margin:0 0 14px;padding:12px">
          <div class="row">
            <div>
              <label for="f-masuk-btn">Tanggal Masuk *</label>
              ${renderDatePicker({ id: "f-masuk", value: todayStr, placeholder: "Pilih tanggal masuk..." })}
            </div>
            <div>
              <label for="f-keluar-btn" id="f-keluar-lbl">Tanggal Keluar (Opsional)</label>
              ${renderDatePicker({ id: "f-keluar", value: "", placeholder: "Kosongkan jika belum diambil...", allowClear: true })}
            </div>
          </div>
          <div id="f-date-hint" class="muted" style="font-size:12px;margin-top:8px">
            Default Hari Ini (status <b>Dicuci</b>). Jika memilih periode lalu, Tanggal Keluar wajib diisi &amp; otomatis <b>Diambil (Lunas)</b>.
          </div>
        </div>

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
            <strong>Sepatu &amp; Treatment</strong>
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
            <label for="f-dp" style="margin:0">Pembayaran Sekarang (Bisa Bayar Nanti / DP / Lunas)</label>
            <div class="pill-tabs">
              <button type="button" class="pill-tab active" id="btn-pay-zero">Bayar Nanti</button>
              <button type="button" class="pill-tab" id="btn-pay-dp50">DP 50%</button>
              <button type="button" class="pill-tab" id="btn-pay-full">Lunas</button>
            </div>
          </div>
          <div class="row" id="f-pay-row" style="display:none">
            <div>
              <input id="f-dp" class="mono" inputmode="numeric" value="Rp0">
            </div>
            <div id="f-met-wrap" style="display:none">
              <div id="f-met-grid" style="display:grid;grid-template-columns:1fr;gap:8px">
                <select id="f-met" aria-label="Metode pembayaran">
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer">Transfer</option>
                  <option value="QRIS">QRIS</option>
                </select>
                <div id="f-pemegang-wrap" style="display:none">
                  <select id="f-pemegang" aria-label="Pemegang dana">
                    <option value="Kas CSC">Kas CSC</option>
                    <option value="Fajrin">Fajrin</option>
                    <option value="Ayong">Ayong</option>
                  </select>
                </div>
              </div>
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
      const startYmd =
        (document.getElementById("f-masuk") as HTMLInputElement | null)?.value ||
        ymd(new Date());
      const dlYmd = calcDeadlineFromStart(startYmd, days);
      dlLbl.textContent = `${tglShort(dlYmd)} (${days} hari)`;
    }
    return sum;
  };

  const renumberRows = () => {
    rowsContainer.querySelectorAll(".shoe-row").forEach((r, idx) => {
      const title = r.querySelector(".shoe-row-head > span");
      if (title) title.textContent = `Sepatu #${idx + 1}`;
    });
  };

  const metWrap = document.getElementById("f-met-wrap");
  const btnZero = document.getElementById("btn-pay-zero");
  const btnDp50 = document.getElementById("btn-pay-dp50");
  const btnFull = document.getElementById("btn-pay-full");
  const namaEl = document.getElementById("f-nama") as HTMLInputElement | null;
  const waEl = document.getElementById("f-wa") as HTMLInputElement | null;
  const catEl = document.getElementById("f-cat") as HTMLInputElement | null;
  const metEl = document.getElementById("f-met") as HTMLSelectElement | null;
  const btnModeAlamat = document.getElementById("btn-mode-alamat");
  const btnModeDrop = document.getElementById("btn-mode-drop");
  const alamatInput = document.getElementById("f-alamat") as HTMLInputElement | null;
  const dropSelect = document.getElementById("f-drop") as HTMLSelectElement | null;
  let isDropMode = false;

  const todayYmd = ymd(new Date());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterdayYmd = ymd(yestDate);
  const curPeriod = buildPeriods([], state.settings.per_sd, state.settings.per_ed)[0];
  const curStartYmd = curPeriod ? ymd(curPeriod.a) : todayYmd;

  const keluarLblEl = document.getElementById("f-keluar-lbl");
  const dateHintEl = document.getElementById("f-date-hint");
  const pemegangWrapEl = document.getElementById("f-pemegang-wrap");
  const metGridEl = document.getElementById("f-met-grid");

  const syncDateRules = (autoFillPaid = false) => {
    const masukVal =
      (document.getElementById("f-masuk") as HTMLInputElement | null)?.value || todayYmd;
    const keluarVal =
      (document.getElementById("f-keluar") as HTMLInputElement | null)?.value || "";
    const isPastPeriod = masukVal < curStartYmd;
    const showPemegang = isPastPeriod || Boolean(keluarVal);

    if (pemegangWrapEl) pemegangWrapEl.style.display = showPemegang ? "" : "none";
    if (metGridEl) metGridEl.style.gridTemplateColumns = showPemegang ? "1fr 1fr" : "1fr";

    if (keluarLblEl) {
      keluarLblEl.innerHTML = isPastPeriod
        ? `Tanggal Keluar * <span style="color:var(--coral-ink);font-weight:700">(Wajib periode lalu)</span>`
        : "Tanggal Keluar (Opsional)";
    }
    if (dateHintEl) {
      if (isPastPeriod) {
        dateHintEl.innerHTML = `<span style="color:var(--coral-ink);font-weight:600">Periode sebelumnya:</span> Tanggal Keluar wajib diisi agar tercatat sebagai pelunasan (<b>Diambil &amp; Lunas</b>).`;
      } else if (keluarVal) {
        dateHintEl.innerHTML = `Tanggal Keluar diisi → Status otomatis <b>Diambil</b> &amp; wajib <b>Lunas</b>.`;
      } else {
        dateHintEl.innerHTML = `Default Hari Ini (status <b>Dicuci</b>). Jika memilih periode lalu, Tanggal Keluar wajib diisi &amp; otomatis <b>Diambil (Lunas)</b>.`;
      }
    }
    if (autoFillPaid && (isPastPeriod || keluarVal) && btnFull) {
      btnFull.click();
    }
    calcTotal();
  };

  bindDatePicker(
    {
      id: "f-masuk",
      placeholder: "Pilih tanggal masuk...",
      presets: [
        { label: "Hari Ini", value: todayYmd },
        { label: "Kemarin", value: yesterdayYmd },
      ],
    },
    () => syncDateRules(true)
  );

  bindDatePicker(
    {
      id: "f-keluar",
      placeholder: "Kosongkan jika belum diambil...",
      allowClear: true,
      getDefaultViewDate: () =>
        (document.getElementById("f-masuk") as HTMLInputElement | null)?.value ||
        todayYmd,
      getMinDate: () =>
        (document.getElementById("f-masuk") as HTMLInputElement | null)?.value ||
        "",
    },
    () => syncDateRules(true)
  );

  const persistOrderDraft = () => {
    const items: OrderNewDraft["items"] = [];
    rowsContainer.querySelectorAll(".shoe-row").forEach((r) => {
      const xs = r.querySelector("input.xs") as HTMLInputElement | null;
      const xl = r.querySelector(".xl") as HTMLSelectElement | null;
      const xh = r.querySelector(".xh") as HTMLInputElement | null;
      const sw = r.querySelector(".sw-khusus") as HTMLInputElement | null;
      items.push({
        sepatu: xs?.value || "",
        layanan: xl?.selectedOptions[0]?.text || "",
        harga: parseNum(xh?.value || "0"),
        khusus: Boolean(sw?.checked),
      });
    });
    saveDraft(ORDER_NEW_DRAFT_KEY, {
      nama: namaEl?.value || "",
      wa: waEl?.value || "",
      isDropMode,
      alamat: alamatInput?.value || "",
      dropPoint: dropSelect?.value || "",
      cat: catEl?.value || "",
      dp: dpEl?.value || "Rp0",
      met: (metEl?.value as PaymentMethod) || "Tunai",
      items,
    } satisfies OrderNewDraft);
  };

  const bindRow = (row: Element) => {
    const xs = row.querySelector("input.xs") as HTMLInputElement;
    const sel = row.querySelector(".xl") as HTMLSelectElement;
    const hrg = row.querySelector(".xh") as HTMLInputElement;
    const swKhusus = row.querySelector(".sw-khusus") as HTMLInputElement;
    const rmBtn = row.querySelector(".btn-rm-shoe") as HTMLButtonElement | null;

    const applyNormalPrice = () => {
      hrg.value = rp(Number(sel.value) || 0);
      calcTotal();
    };

    xs.oninput = () => persistOrderDraft();

    sel.onchange = () => {
      if (!swKhusus.checked) {
        applyNormalPrice();
      }
      persistOrderDraft();
    };

    hrg.oninput = () => {
      fmtRupiahInput(hrg);
      calcTotal();
      persistOrderDraft();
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
      persistOrderDraft();
    };

    if (rmBtn) {
      rmBtn.onclick = () => {
        row.remove();
        renumberRows();
        calcTotal();
        persistOrderDraft();
      };
    }
  };

  rowsContainer.querySelectorAll(".shoe-row").forEach(bindRow);

  const payRow = document.getElementById("f-pay-row");
  const syncPayUi = () => {
    const dp = dpEl ? parseNum(dpEl.value) : 0;
    const tot = calcTotal();
    if (payRow) payRow.style.display = dp > 0 ? "" : "none";
    if (metWrap) metWrap.style.display = dp > 0 ? "" : "none";
    btnZero?.classList.toggle("active", dp <= 0);
    btnDp50?.classList.toggle("active", dp > 0 && dp < tot);
    btnFull?.classList.toggle("active", tot > 0 && dp >= tot);
  };

  if (dpEl) {
    dpEl.oninput = () => {
      fmtRupiahInput(dpEl);
      syncPayUi();
      persistOrderDraft();
    };
  }

  btnZero?.addEventListener("click", () => {
    if (dpEl) dpEl.value = "Rp0";
    syncPayUi();
    persistOrderDraft();
  });
  btnDp50?.addEventListener("click", () => {
    const tot = calcTotal();
    if (dpEl) dpEl.value = rp(Math.floor(tot / 2));
    syncPayUi();
    persistOrderDraft();
  });
  btnFull?.addEventListener("click", () => {
    const tot = calcTotal();
    if (dpEl) dpEl.value = rp(tot);
    syncPayUi();
    persistOrderDraft();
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
      persistOrderDraft();
    };
  }

  const setLocMode = (drop: boolean) => {
    isDropMode = drop;
    if (btnModeAlamat) btnModeAlamat.classList.toggle("active", !drop);
    if (btnModeDrop) btnModeDrop.classList.toggle("active", drop);
    if (alamatInput) alamatInput.style.display = drop ? "none" : "";
    if (dropSelect) dropSelect.style.display = drop ? "" : "none";
  };
  if (btnModeAlamat) btnModeAlamat.onclick = () => { setLocMode(false); persistOrderDraft(); };
  if (btnModeDrop) btnModeDrop.onclick = () => { setLocMode(true); persistOrderDraft(); };

  namaEl?.addEventListener("input", persistOrderDraft);
  waEl?.addEventListener("input", persistOrderDraft);
  alamatInput?.addEventListener("input", persistOrderDraft);
  dropSelect?.addEventListener("change", persistOrderDraft);
  catEl?.addEventListener("input", persistOrderDraft);
  metEl?.addEventListener("change", persistOrderDraft);

  if (pendingPrefill) {
    const pre = pendingPrefill;
    pendingPrefill = null;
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
        const xs = row.querySelector("input.xs") as HTMLInputElement | null;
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
    syncPayUi();
    if (window.location.search.includes("b=")) {
      window.history.replaceState(null, "", "/admin/order-baru");
    }
    toast("Data booking customer otomatis terisi");
  } else {
    const draft = loadDraft<OrderNewDraft>(ORDER_NEW_DRAFT_KEY);
    if (draft) {
      if (namaEl) namaEl.value = draft.nama || "";
      if (waEl) waEl.value = draft.wa || "";
      if (catEl) catEl.value = draft.cat || "";
      setLocMode(Boolean(draft.isDropMode));
      if (alamatInput) alamatInput.value = draft.alamat || "";
      if (dropSelect && draft.dropPoint) dropSelect.value = draft.dropPoint;
      if (metEl && draft.met) metEl.value = draft.met;
      if (Array.isArray(draft.items) && draft.items.length > 0) {
        rowsContainer.innerHTML = "";
        draft.items.forEach((it, idx) => {
          const wrap = document.createElement("div");
          wrap.innerHTML = createShoeRowHtml(idx, it.layanan, it.harga);
          const row = wrap.firstElementChild!;
          const xs = row.querySelector("input.xs") as HTMLInputElement | null;
          const sw = row.querySelector(".sw-khusus") as HTMLInputElement | null;
          const xh = row.querySelector(".xh") as HTMLInputElement | null;
          if (xs) xs.value = it.sepatu || "";
          if (sw && it.khusus) {
            sw.checked = true;
            if (xh) xh.readOnly = false;
          }
          rowsContainer.appendChild(row);
          bindRow(row);
        });
      }
      if (dpEl && draft.dp) dpEl.value = draft.dp;
      syncPayUi();
    }
  }

  const saveBtn = document.getElementById("btn-save-order") as HTMLButtonElement | null;
  if (saveBtn) {
    saveBtn.onclick = async () => {
      const nama = namaEl?.value.trim() || "";
      const wa = waEl?.value.trim() || "";
      const selectedDrop = dropSelect?.value.trim() || "";
      const alamat = isDropMode
        ? selectedDrop
          ? `Drop: ${selectedDrop}`
          : ""
        : (alamatInput?.value.trim() || "");
      const dp = dpEl ? parseNum(dpEl.value) : 0;
      const masukInput = document.getElementById("f-masuk") as HTMLInputElement | null;
      const keluarInput = document.getElementById("f-keluar") as HTMLInputElement | null;
      const masukDate = masukInput?.value || todayYmd;
      const keluarDate = keluarInput?.value || "";
      const isPastPeriod = masukDate < curStartYmd;

      if (isPastPeriod && !keluarDate) {
        focusInvalidField(
          keluarInput,
          "Order dari periode sebelumnya wajib mengisi Tanggal Keluar agar tercatat lunas"
        );
        return;
      }
      if (keluarDate && keluarDate < masukDate) {
        focusInvalidField(
          keluarInput,
          "Tanggal Keluar tidak boleh lebih awal dari Tanggal Masuk"
        );
        return;
      }

      if (!nama) {
        focusInvalidField(namaEl, "Nama pelanggan wajib diisi");
        return;
      }
      if (wa !== "-") {
        const waErr = validateIndonesianWa(wa);
        if (waErr) {
          focusInvalidField(waEl, waErr);
          return;
        }
      }
      if (isDropMode && !selectedDrop) {
        focusInvalidField(dropSelect, "Pilih titik drop sepatu dahulu");
        return;
      }
      if (!alamat) {
        focusInvalidField(alamatInput, "Alamat wajib diisi");
        return;
      }

      const items: OrderItem[] = [];
      let invalidShoeEl: HTMLInputElement | null = null;
      let invalidShoeIdx = 0;
      let invalidSvcEl: HTMLSelectElement | null = null;
      let invalidSvcIdx = 0;
      rowsContainer.querySelectorAll(".shoe-row").forEach((row, idx) => {
        const sEl = row.querySelector("input.xs") as HTMLInputElement | null;
        const l = row.querySelector(".xl") as HTMLSelectElement | null;
        const s = sEl?.value.trim() || "";
        const layanan = l?.selectedOptions[0]?.text || "";
        const h = parseNum((row.querySelector(".xh") as HTMLInputElement).value);
        if (!s && !invalidShoeEl) {
          invalidShoeEl = sEl;
          invalidShoeIdx = idx + 1;
        }
        if (!layanan && !invalidSvcEl) {
          invalidSvcEl = l;
          invalidSvcIdx = idx + 1;
        }
        items.push({
          sepatu: s,
          layanan,
          harga: h,
        });
      });

      if (invalidShoeEl || !items.length) {
        focusInvalidField(
          invalidShoeEl,
          `Merk / jenis Sepatu #${invalidShoeIdx || 1} wajib diisi`
        );
        return;
      }
      if (invalidSvcEl) {
        focusInvalidField(
          invalidSvcEl,
          `Treatment pada Sepatu #${invalidSvcIdx} wajib dipilih`
        );
        return;
      }

      const total = items.reduce((a, x) => a + x.harga, 0);
      if (total <= 0) {
        const firstPrice = rowsContainer.querySelector(".xh") as HTMLElement | null;
        focusInvalidField(
          firstPrice,
          "Total harga harus lebih dari Rp0 (aktifkan Harga Khusus jika tarif masih Rp0)"
        );
        return;
      }
      if (dp > total) {
        focusInvalidField(dpEl, "Pembayaran awal / DP melebihi total harga");
        return;
      }
      if (keluarDate && dp < total) {
        focusInvalidField(dpEl, "Order yang sudah memiliki Tanggal Keluar wajib Lunas");
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = "Menyimpan...";
      try {
        const showPemegang = isPastPeriod || Boolean(keluarDate);
        const created = await createOrder({
          nama,
          wa,
          alamat,
          ...(isDropMode ? { drop_point: selectedDrop } : {}),
          items,
          cat: (document.getElementById("f-cat") as HTMLInputElement).value.trim(),
          dp,
          met: (document.getElementById("f-met") as HTMLSelectElement).value as PaymentMethod,
          pemegang: showPemegang
            ? (document.getElementById("f-pemegang") as HTMLSelectElement)?.value || "Kas CSC"
            : "Kas CSC",
          masukDate,
          keluarDate: keluarDate || null,
        });
        clearDraft(ORDER_NEW_DRAFT_KEY);
        toast(
          keluarDate
            ? `Order ${created.kode} tercatat Diambil & Lunas`
            : `Order ${created.kode} masuk tahap Dicuci`
        );
        onSaved("list");
        await showApprovedNotaAndWaModal(created, "ORDER MASUK & DICUCI");
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal menyimpan order");
        saveBtn.disabled = false;
        saveBtn.textContent = "Simpan Order";
      }
    };
  }
}
