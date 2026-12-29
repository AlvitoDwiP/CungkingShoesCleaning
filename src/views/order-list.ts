import {
  addOrderPayment,
  advanceOrderStatus,
  cancelOrder,
  deleteOrder,
  markNotaDownloaded,
  refundOrderPayment,
  saveOrder,
  state,
} from "../store";
import type { Order, OrderItem, OrderStatus, PaymentMethod } from "../types";
import { icons } from "../ui/icons";
import { focusInvalidField } from "../ui/form-validate";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { showStageTransition } from "../ui/stage-loader";
import { toast } from "../ui/toast";
import { buildPeriods, ORDER_FLOW, orderDibayar, orderItems, orderSisa, orderUrgency } from "../utils/calc";
import { dmy, esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import { generateNotaPNG } from "../utils/nota-png";
import { triggerDownload } from "../utils/report-pdf";
import {
  buildOrderWaText,
  buildWaUrl,
  getOrderLocationInfo,
  prepareNotaPngForWa,
} from "../utils/wa-templates";

let currentFilter = "Aktif";
let dropFilter = "all";
let periodFilter = "0";
let searchQuery = "";
let currentPage = 1;
let pageSize = 10;

export function resetListFilter(): void {
  currentFilter = "Aktif";
  dropFilter = "all";
  periodFilter = "0";
  searchQuery = "";
  currentPage = 1;
}

export function focusOrderInList(kode: string): void {
  currentFilter = "Aktif";
  dropFilter = "all";
  periodFilter = "all";
  searchQuery = kode.trim();
  currentPage = 1;
}

export function openPriorityOrderList(): void {
  currentFilter = "Telat";
  dropFilter = "all";
  periodFilter = "all";
  searchQuery = "";
  currentPage = 1;
}

export function openOrderListWithFilter(filter: string): void {
  currentFilter = filter || "Aktif";
  dropFilter = "all";
  periodFilter = "0";
  searchQuery = "";
  currentPage = 1;
}

export function renderOrderCard(o: Order): string {
  const s = orderSisa(o);
  const dibayar = orderDibayar(o);
  const idx = ORDER_FLOW.indexOf(o.status as (typeof ORDER_FLOW)[number]);
  const next = idx >= 0 ? ORDER_FLOW[idx + 1] : undefined;
  const isCancelled = o.status === "Dibatalkan";
  const stClass = `st-${o.status.toLowerCase()}`;
  const payClass = isCancelled
    ? dibayar > 0
      ? "unpaid"
      : "paid"
    : s < 0
    ? "dp"
    : s === 0
    ? "paid"
    : dibayar > 0
    ? "dp"
    : "unpaid";
  const payText = isCancelled
    ? dibayar > 0
      ? `Dibatalkan (Refund ${rp(dibayar)})`
      : "Dibatalkan"
    : s < 0
    ? `Lebih Bayar ${rp(Math.abs(s))}`
    : s === 0
    ? "LUNAS"
    : dibayar > 0
    ? `DP ${rp(dibayar)} · Sisa ${rp(s)}`
    : `Belum Bayar · ${rp(s)}`;

  const urg = orderUrgency(o, state.services);
  const readyStaleDays =
    o.status === "Selesai"
      ? Math.floor(
          (Date.now() - new Date(o.deadline || o.masuk).getTime()) / 86400000
        )
      : 0;
  const urgCardCls =
    !isCancelled && (urg.level === "overdue" || urg.level === "danger" || urg.level === "warn")
      ? `card-urgent-${urg.level}`
      : "";

  return `
    <div class="card order-card ${isCancelled ? "order-cancelled" : ""} ${urgCardCls}">
      <div class="order-top">
        <div>
          <div class="order-title">
            <strong>${esc(o.nama)}</strong>
            <span class="mono tag-code">${esc(o.kode)}</span>
            ${o.drop_point ? `<span class="dl-badge dl-new">Drop: ${esc(o.drop_point)}</span>` : ""}
            ${!isCancelled && urg.label ? `<span class="dl-badge dl-${urg.level}">${esc(urg.label)}</span>` : ""}
            ${readyStaleDays > 3 ? `<span class="dl-badge dl-warn">Siap &gt; ${readyStaleDays}h</span>` : ""}
          </div>
          <div class="muted">${esc(o.sepatu)} · ${esc(o.layanan)}</div>
          ${o.cat ? `<div class="muted">Catatan: ${esc(o.cat)}</div>` : ""}
        </div>
        <span class="status-badge ${stClass} ${isCancelled ? "badge-cancel" : ""}">${esc(o.status)}</span>
      </div>

      ${
        !isCancelled
          ? `<div class="progress-bar">${ORDER_FLOW.map(
              (_, k) => `<i class="${k <= idx ? `filled step-${k}` : ""}"></i>`
            ).join("")}</div>`
          : ""
      }

      <div class="order-meta">
        Masuk ${tglShort(o.masuk)}${!isCancelled ? ` · DL ${tglShort(urg.deadline)}` : ""}${o.keluar ? ` · Keluar ${tglShort(o.keluar)}` : ""} · Total <span class="mono">${rp(o.harga)}</span> ·
        <span class="pay-badge ${payClass}">
          ${payText}
        </span>
      </div>

      <div class="acts">
        ${
          next && !isCancelled
            ? `<button class="btn sm" data-adv="${o.id}" type="button">Ke Tahap Selanjutnya (${next})</button>`
            : ""
        }
        ${
          s > 0 && !isCancelled
            ? `<button class="btn sec sm" data-pay="${o.id}" type="button">+ BAYAR</button>`
            : s < 0 && !isCancelled
            ? `<button class="btn sec sm" data-refund="${o.id}" type="button">Refund</button>`
            : ""
        }
        <button class="btn sec sm" data-nota="${o.id}" type="button">
          FOLLOW UP
        </button>
        ${
          readyStaleDays > 3
            ? `<button class="btn sec sm" data-remind="${o.id}" type="button">Pengingat WA</button>`
            : ""
        }
        <button class="btn sec sm icon-only-sm" data-menu="${o.id}" type="button" aria-label="Menu Edit atau Batal Order ${esc(o.kode)}">
          ${icons.more()}
        </button>
      </div>
    </div>
  `;
}

export function renderOrderList(): string {
  const periods = buildPeriods(
    state.orders.filter((o) => o.status !== "Dibatalkan"),
    state.settings.per_sd,
    state.settings.per_ed
  );
  const safePeriodIdx =
    periodFilter === "all"
      ? -1
      : Math.min(Math.max(0, Number(periodFilter) || 0), Math.max(0, periods.length - 1));
  const selectedPeriod = safePeriodIdx >= 0 ? periods[safePeriodIdx] : null;

  let list = state.orders.slice();

  if (selectedPeriod) {
    const startYmd = ymd(selectedPeriod.a);
    const endYmd = ymd(selectedPeriod.b);
    list = list.filter((o) => {
      const d = ymd(new Date(o.masuk));
      return d >= startYmd && d <= endYmd;
    });
  }

  if (currentFilter === "Telat") {
    list = list
      .filter((o) => {
        const lv = orderUrgency(o, state.services).level;
        return lv === "overdue" || lv === "danger" || lv === "warn";
      })
      .sort((a, b) => {
        const ua = orderUrgency(a, state.services);
        const ub = orderUrgency(b, state.services);
        if (ua.priority !== ub.priority) return ua.priority - ub.priority;
        if (ua.sisaHari !== ub.sisaHari) return ua.sisaHari - ub.sisaHari;
        return b.masuk.localeCompare(a.masuk);
      });
  } else {
    if (currentFilter === "Aktif") {
      list = list.filter((o) => o.status !== "Diambil" && o.status !== "Dibatalkan");
    } else if (currentFilter !== "Semua") {
      list = list.filter((o) => o.status === currentFilter);
    }
    list.sort((a, b) => b.masuk.localeCompare(a.masuk));
  }

  if (dropFilter === "alamat") {
    list = list.filter((o) => !o.drop_point && !o.alamat.startsWith("Drop:"));
  } else if (dropFilter === "any_drop") {
    list = list.filter((o) => Boolean(o.drop_point) || o.alamat.startsWith("Drop:"));
  } else if (dropFilter !== "all") {
    list = list.filter(
      (o) =>
        (o.drop_point || "").toLowerCase() === dropFilter.toLowerCase() ||
        o.alamat.toLowerCase().includes(`drop: ${dropFilter.toLowerCase()}`)
    );
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    list = list.filter((o) =>
      `${o.nama} ${o.kode} ${o.sepatu}`.toLowerCase().includes(q)
    );
  }

  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIdx = (currentPage - 1) * pageSize;
  const pagedList = list.slice(startIdx, startIdx + pageSize);
  const showStart = totalItems ? startIdx + 1 : 0;
  const showEnd = Math.min(startIdx + pageSize, totalItems);

  const pageNums: Array<number | "..."> = [];
  for (let p = 1; p <= totalPages; p++) {
    if (
      p === 1 ||
      p === totalPages ||
      (p >= currentPage - 1 && p <= currentPage + 1)
    ) {
      pageNums.push(p);
    } else if (pageNums[pageNums.length - 1] !== "...") {
      pageNums.push("...");
    }
  }

  const paginationHtml =
    totalItems > 0
      ? `
    <div class="pagination-bar">
      <div class="pg-info">
        <span class="muted">Menampilkan <b class="mono">${showStart}–${showEnd}</b> dari <b class="mono">${totalItems}</b> order</span>
        <label class="pg-size-wrap">
          <span class="muted">Per halaman</span>
          <select id="pg-size" aria-label="Jumlah per halaman">
            ${[10, 20, 50, 100]
              .map(
                (n) =>
                  `<option value="${n}" ${n === pageSize ? "selected" : ""}>${n}</option>`
              )
              .join("")}
          </select>
        </label>
      </div>
      <div class="pg-controls">
        <button class="pill-tab" data-page="${currentPage - 1}" ${
          currentPage <= 1 ? "disabled" : ""
        } type="button">←</button>
        ${pageNums
          .map((p) =>
            p === "..."
              ? `<span class="pg-dots">…</span>`
              : `<button class="pill-tab ${
                  p === currentPage ? "active" : ""
                }" data-page="${p}" type="button">${p}</button>`
          )
          .join("")}
        <button class="pill-tab" data-page="${currentPage + 1}" ${
          currentPage >= totalPages ? "disabled" : ""
        } type="button">→</button>
      </div>
    </div>
  `
      : "";

  const filterOpts = ["Aktif", "Telat", ...ORDER_FLOW, "Dibatalkan", "Semua"];

  return `
    <div class="page-medium">
      <div class="sec-head">
        <h2 class="sec-title">Daftar Order</h2>
        <span class="count-underline">${totalItems} Order</span>
      </div>
      <div class="filter-bar-2row">
        <div class="period-filter-box">
          <span class="period-filter-ic" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="3"/>
              <path d="M16 2v4M8 2v4M3 10h18"/>
            </svg>
          </span>
          <select id="f-period-flt" aria-label="Filter periode order">
            ${
              periods.length > 0
                ? `<option value="0" ${periodFilter === "0" ? "selected" : ""}>Periode Berjalan: ${dmy(periods[0].a)} – ${dmy(periods[0].b)}</option>`
                : ""
            }
            <option value="all" ${periodFilter === "all" ? "selected" : ""}>Semua Periode</option>
            ${periods
              .slice(1)
              .map(
                (p, idx) =>
                  `<option value="${idx + 1}" ${
                    periodFilter === String(idx + 1) ? "selected" : ""
                  }>Periode: ${dmy(p.a)} – ${dmy(p.b)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="filter-selects-row">
          <select id="flt" aria-label="Filter status order">
            ${filterOpts
              .map((s) => `<option ${s === currentFilter ? "selected" : ""}>${s}</option>`)
              .join("")}
          </select>
          <select id="f-drop-flt" aria-label="Filter titik drop atau alamat">
            <option value="all" ${dropFilter === "all" ? "selected" : ""}>Semua Lokasi</option>
            <option value="alamat" ${dropFilter === "alamat" ? "selected" : ""}>Alamat Pelanggan</option>
            <option value="any_drop" ${dropFilter === "any_drop" ? "selected" : ""}>Semua Drop Sepatu</option>
            ${state.dropPoints
              .map(
                (d) =>
                  `<option value="${esc(d.nama)}" ${
                    dropFilter === d.nama ? "selected" : ""
                  }>Drop: ${esc(d.nama)}</option>`
              )
              .join("")}
          </select>
        </div>
        <input id="q" placeholder="Cari nama / kode / sepatu..." value="${esc(searchQuery)}">
      </div>
      <div class="stack" style="margin-top:14px">
        ${
          pagedList.length
            ? pagedList.map(renderOrderCard).join("")
            : `<div class="card muted">Belum ada order pada filter ini.</div>`
        }
      </div>
      ${paginationHtml}
    </div>
  `;
}

function showPayModal(id: string): void {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  const s = orderSisa(o);
  openModal(`
    <h3>PEMBAYARAN ${esc(o.kode)}</h3>
    <p class="muted">${esc(o.nama)} · Sisa <span class="mono">${rp(s)}</span></p>
    <label for="p-j">Jumlah (IDR)</label>
    <input id="p-j" class="mono" inputmode="numeric" value="${rp(s)}">
    <div class="row">
      <div>
        <label for="p-m">Metode</label>
        <select id="p-m">
          <option value="Tunai">Tunai</option>
          <option value="Transfer">Transfer</option>
          <option value="QRIS">QRIS</option>
        </select>
      </div>
      <div>
        <label for="p-pem">Pemegang Dana</label>
        <select id="p-pem">
          <option value="Kas CSC">Kas CSC</option>
          <option value="Fajrin">Fajrin</option>
          <option value="Ayong">Ayong</option>
        </select>
      </div>
    </div>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="p-ok" type="button">SIMPAN</button>
      <button class="btn sec" id="p-x" type="button">BATAL</button>
    </div>
  `);

  const pj = document.getElementById("p-j") as HTMLInputElement;
  pj.oninput = () => fmtRupiahInput(pj);
  pj.onfocus = () => pj.select();
  document.getElementById("p-x")!.onclick = closeModal;

  const ok = document.getElementById("p-ok") as HTMLButtonElement;
  ok.onclick = async () => {
    const jml = parseNum(pj.value);
    const met = (document.getElementById("p-m") as HTMLSelectElement).value as PaymentMethod;
    const pemegang = (document.getElementById("p-pem") as HTMLSelectElement)?.value || "Kas CSC";
    ok.disabled = true;
    try {
      await addOrderPayment(id, { tgl: new Date().toISOString(), jml, met, pemegang });
      closeModal();
      toast("Pembayaran dicatat");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal mencatat pembayaran");
      ok.disabled = false;
    }
  };
}

function showRefundModal(id: string): void {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  const overpaid = Math.max(0, -orderSisa(o));
  if (overpaid <= 0) return;
  openModal(`
    <h3>PENGEMBALIAN DANA · ${esc(o.kode)}</h3>
    <p class="muted">${esc(o.nama)} · Kelebihan Bayar <span class="mono">${rp(overpaid)}</span></p>
    <label for="rf-j">Jumlah Dikembalikan (IDR)</label>
    <input id="rf-j" class="mono" inputmode="numeric" value="${rp(overpaid)}">
    <div class="row">
      <div>
        <label for="rf-m">Metode Pengembalian</label>
        <select id="rf-m">
          <option value="Tunai">Tunai</option>
          <option value="Transfer">Transfer</option>
        </select>
      </div>
      <div>
        <label for="rf-pem">Dari Kas / Pemegang</label>
        <select id="rf-pem">
          <option value="Kas CSC">Kas CSC</option>
          <option value="Fajrin">Fajrin</option>
          <option value="Ayong">Ayong</option>
        </select>
      </div>
    </div>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="rf-ok" type="button">CATAT REFUND</button>
      <button class="btn sec" id="rf-x" type="button">BATAL</button>
    </div>
  `);

  const rfj = document.getElementById("rf-j") as HTMLInputElement;
  rfj.oninput = () => fmtRupiahInput(rfj);
  rfj.onfocus = () => rfj.select();
  document.getElementById("rf-x")!.onclick = closeModal;

  const ok = document.getElementById("rf-ok") as HTMLButtonElement;
  ok.onclick = async () => {
    const jml = parseNum(rfj.value);
    const met = (document.getElementById("rf-m") as HTMLSelectElement).value as PaymentMethod;
    const pemegang = (document.getElementById("rf-pem") as HTMLSelectElement)?.value || "Kas CSC";
    ok.disabled = true;
    try {
      await refundOrderPayment(id, { tgl: new Date().toISOString(), jml, met, pemegang });
      closeModal();
      toast("Pengembalian dana dicatat");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal mencatat pengembalian");
      ok.disabled = false;
    }
  };
}

export async function showNotaModal(id: string): Promise<void> {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  openModal(
    `
    <h3>FOLLOW UP · ${esc(o.kode)}</h3>
    <p class="muted" id="n-st">Membuat gambar nota...</p>
    <div id="n-im" style="margin:12px 0;max-height:65vh;overflow-y:auto;border-radius:10px"></div>
    <div class="acts" id="n-ac">
      <button class="btn sec" id="n-x" type="button">TUTUP</button>
    </div>
  `,
    "560px"
  );
  document.getElementById("n-x")!.onclick = closeModal;

  try {
    const png = await generateNotaPNG(o, state.settings, state.services);
    const fn = `${o.kode}.png`;
    const waText = buildOrderWaText(
      o,
      state.settings,
      state.services,
      state.dropPoints
    );
    const waUrl = buildWaUrl(o.wa, waText);
    document.getElementById("n-st")!.textContent = "Nota siap dalam bentuk gambar PNG";
    document.getElementById("n-im")!.innerHTML = `<img src="${png.url}" alt="Nota ${esc(
      o.kode
    )}" style="width:100%;height:auto;border:2px solid var(--ink)">`;
    document.getElementById("n-ac")!.innerHTML = `
      ${
        waUrl
          ? `<a class="btn" id="n-s" href="${waUrl}" target="_blank" rel="noopener noreferrer">KONFIRMASI</a>`
          : `<button class="btn" id="n-s" type="button">KONFIRMASI</button>`
      }
      <button class="btn sec" id="n-d" type="button">SIMPAN PNG</button>
      <button class="btn sec" id="n-x2" type="button">TUTUP</button>
    `;
    document.getElementById("n-x2")!.onclick = closeModal;
    document.getElementById("n-d")!.onclick = async () => {
      triggerDownload(png.blob, fn);
      await markNotaDownloaded(id);
      toast("Nota PNG diunduh");
    };
    document.getElementById("n-s")!.onclick = () => {
      if (!waUrl) {
        toast("Nomor WA customer tidak valid");
        return;
      }
      prepareNotaPngForWa(png.blob, fn);
      void markNotaDownloaded(id);
      toast("Nota PNG disiapkan — tinggal tempel (Paste) atau lampirkan di WA");
    };
  } catch {
    document.getElementById("n-st")!.textContent = "Gagal membuat gambar nota";
  }
}

function showFinalPriceForSelesaiModal(
  ord: Order,
  onAfterAction?: () => void
): void {
  const items = orderItems(ord);
  openModal(
    `
    <h3>INPUT HARGA AKHIR · ${esc(ord.kode)}</h3>
    <p class="muted" style="margin:4px 0 12px;font-size:13px">
      Order <strong>${esc(ord.nama)}</strong> memiliki treatment <strong>Harga Khusus</strong>. Masukkan harga final sebelum dikirim tagihan / masuk tahap <strong>Selesai</strong>.
    </p>
    <div style="display:flex;flex-direction:column;gap:10px;max-height:50vh;overflow-y:auto">
      ${items
        .map(
          (it, idx) => `
        <div class="extra-item-box" style="margin:0;padding:10px 12px">
          <div style="font-size:13px;margin-bottom:6px">
            <strong>${idx + 1}. ${esc(it.sepatu)}</strong> · <span class="muted">${esc(it.layanan)}</span>
          </div>
          <label for="fp-inp-${idx}" style="font-size:11px;margin-bottom:3px">Harga Final (IDR) *</label>
          <input id="fp-inp-${idx}" data-fp-idx="${idx}" class="mono" inputmode="numeric" value="${rp(it.harga)}">
        </div>`
        )
        .join("")}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle)">
      <span class="muted">Total Tagihan:</span>
      <strong class="mono" id="fp-total" style="font-size:17px">${rp(ord.harga)}</strong>
    </div>
    <div class="acts" style="margin-top:14px;justify-content:flex-end;gap:8px">
      <button class="btn sec sm" id="fp-cancel" type="button">Batal</button>
      <button class="btn sm" id="fp-save" type="button">Simpan Harga &amp; Lanjut</button>
    </div>
  `,
    "500px"
  );

  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("[data-fp-idx]"));
  const totEl = document.getElementById("fp-total");
  const syncTot = () => {
    const sum = inputs.reduce((a, inp) => a + parseNum(inp.value), 0);
    if (totEl) totEl.textContent = rp(sum);
  };
  inputs.forEach((inp) => {
    inp.oninput = () => {
      fmtRupiahInput(inp);
      syncTot();
    };
    inp.onfocus = () => inp.select();
  });

  document.getElementById("fp-cancel")!.onclick = closeModal;
  const saveBtn = document.getElementById("fp-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const newItems: OrderItem[] = items.map((it, idx) => ({
      ...it,
      harga: parseNum(inputs[idx]?.value || "0"),
    }));
    const invalidIdx = newItems.findIndex((x) => x.harga <= 0);
    if (invalidIdx >= 0) {
      focusInvalidField(inputs[invalidIdx] || null, "Semua item wajib diisi harga lebih dari Rp0");
      return;
    }
    const newTotal = newItems.reduce((a, x) => a + x.harga, 0);
    saveBtn.disabled = true;
    try {
      const updated: Order = {
        ...ord,
        items: newItems,
        sepatu: newItems.map((x) => x.sepatu).join(", "),
        layanan: newItems.map((x) => x.layanan).join(", "),
        harga: newTotal,
      };
      await saveOrder(updated);
      closeModal();
      onAfterAction?.();
      toast("Harga final disimpan");
      if (orderSisa(updated) > 0) {
        showNeedPaymentForSelesaiModal(updated);
      }
    } catch {
      toast("Gagal menyimpan harga final");
      saveBtn.disabled = false;
    }
  };
}

function showNeedPaymentForSelesaiModal(ord: Order, isServiceChange = false): void {
  const sisa = orderSisa(ord);
  const waText = buildOrderWaText(
    ord,
    state.settings,
    state.services,
    state.dropPoints,
    isServiceChange ? "underpay" : "payment"
  );
  const waUrl = buildWaUrl(ord.wa, waText);
  openModal(
    `
    <h3>BELUM LUNAS · ${esc(ord.kode)}</h3>
    <p class="muted" style="margin:6px 0 12px;font-size:13px">
      Order <strong>${esc(ord.nama)}</strong> masih memiliki sisa pembayaran <strong class="mono">${rp(sisa)}</strong>.
      Lunasi pembayaran terlebih dahulu sebelum status dinaikkan ke <strong>Selesai</strong>.
    </p>
    <div class="acts" style="flex-wrap:wrap">
      ${
        waUrl
          ? `<a class="btn" id="nps-wa" href="${waUrl}" target="_blank" rel="noopener noreferrer">Kirim Tagihan ke WA</a>`
          : `<button class="btn" id="nps-wa" type="button">Kirim Tagihan ke WA</button>`
      }
      <button class="btn sec" id="nps-pay" type="button">Catat Pelunasan</button>
      <button class="btn sec" id="nps-close" type="button">Tutup</button>
    </div>
  `,
    "500px"
  );
  document.getElementById("nps-close")!.onclick = closeModal;
  document.getElementById("nps-pay")!.onclick = () => {
    closeModal();
    showPayModal(ord.id);
  };
  document.getElementById("nps-wa")!.onclick = () => {
    if (!waUrl) {
      toast("Nomor WA customer tidak valid");
    } else {
      toast("Membuka WhatsApp customer dengan template tagihan");
    }
  };
}

function showNeedRefundForSelesaiModal(ord: Order): void {
  const lebih = Math.abs(orderSisa(ord));
  const waText = buildOrderWaText(
    ord,
    state.settings,
    state.services,
    state.dropPoints,
    "refund"
  );
  const waUrl = buildWaUrl(ord.wa, waText);
  openModal(
    `
    <h3>LEBIH BAYAR · ${esc(ord.kode)}</h3>
    <p class="muted" style="margin:6px 0 12px;font-size:13px">
      Order <strong>${esc(ord.nama)}</strong> memiliki kelebihan pembayaran <strong class="mono">${rp(lebih)}</strong> akibat perubahan layanan.
      Konfirmasi ke customer dan catat pengembaliannya sebelum status menjadi <strong>Selesai</strong>.
    </p>
    <div class="acts" style="flex-wrap:wrap">
      ${
        waUrl
          ? `<a class="btn" id="nrf-wa" href="${waUrl}" target="_blank" rel="noopener noreferrer">Kirim Info Refund ke WA</a>`
          : `<button class="btn" id="nrf-wa" type="button">Kirim Info Refund ke WA</button>`
      }
      <button class="btn sec" id="nrf-pay" type="button">Catat Pengembalian</button>
      <button class="btn sec" id="nrf-close" type="button">Tutup</button>
    </div>
  `,
    "500px"
  );
  document.getElementById("nrf-close")!.onclick = closeModal;
  document.getElementById("nrf-pay")!.onclick = () => {
    closeModal();
    showRefundModal(ord.id);
  };
  document.getElementById("nrf-wa")!.onclick = () => {
    if (!waUrl) {
      toast("Nomor WA customer tidak valid");
    } else {
      toast("Membuka WhatsApp customer dengan template pengembalian dana");
    }
  };
}

function showSelesaiWaModal(ord: Order): void {
  const { isDrop, detail } = getOrderLocationInfo(ord, state.dropPoints);
  const waText = buildOrderWaText(
    ord,
    state.settings,
    state.services,
    state.dropPoints,
    "ready"
  );
  const waUrl = buildWaUrl(ord.wa, waText);
  openModal(
    `
    <h3>PESANAN SELESAI · ${esc(ord.kode)}</h3>
    <p class="muted" style="margin:6px 0 12px;font-size:13px">
      Order <strong>${esc(ord.nama)}</strong> sudah <strong>LUNAS</strong> dan berstatus <strong>Selesai</strong>.<br>
      ${
        isDrop
          ? `Siap diambil di titik drop: <strong>${esc(detail)}</strong>.`
          : `Siap diantar ke alamat: <strong>${esc(detail)}</strong>.`
      }
    </p>
    <div class="acts" style="flex-wrap:wrap">
      ${
        waUrl
          ? `<a class="btn" id="sel-wa" href="${waUrl}" target="_blank" rel="noopener noreferrer">Kirim Info Selesai ke WA</a>`
          : `<button class="btn" id="sel-wa" type="button">Kirim Info Selesai ke WA</button>`
      }
      <button class="btn sec" id="sel-nota" type="button">Follow Up & Nota</button>
      <button class="btn sec" id="sel-close" type="button">Tutup</button>
    </div>
  `,
    "500px"
  );
  document.getElementById("sel-close")!.onclick = closeModal;
  document.getElementById("sel-nota")!.onclick = () => {
    void showNotaModal(ord.id);
  };
  document.getElementById("sel-wa")!.onclick = () => {
    if (!waUrl) {
      toast("Nomor WA customer tidak valid");
    } else {
      toast("Membuka WhatsApp customer");
    }
  };
}

function showActionModal(id: string): void {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  const items = orderItems(o);
  const activeServices = state.services.filter((s) => s.aktif);

  const buildItemServiceOpts = (selectedName: string, currentPrice: number) => {
    const matched = activeServices.some((s) => s.nama === selectedName);
    const opts = activeServices
      .map(
        (s) =>
          `<option value="${s.harga}" ${
            s.nama === selectedName ? "selected" : ""
          }>${esc(s.nama)}</option>`
      )
      .join("");
    return matched
      ? opts
      : `${opts}<option value="${currentPrice}" selected>${esc(selectedName)}</option>`;
  };

  openModal(
    `
    <h3>KELOLA ORDER ${esc(o.kode)}</h3>
    <label for="e-nama">Nama Pelanggan</label>
    <input id="e-nama" value="${esc(o.nama)}">
    <div class="row">
      <div>
        <label for="e-wa">No. WhatsApp</label>
        <input id="e-wa" value="${esc(o.wa)}">
      </div>
      <div>
        <label for="e-alamat">Alamat</label>
        <input id="e-alamat" value="${esc(o.alamat)}">
      </div>
    </div>
    <label for="e-cat">Catatan</label>
    <input id="e-cat" value="${esc(o.cat)}">

    <label>Rincian Sepatu &amp; Treatment</label>
    <div id="e-items">
      ${items
        .map(
          (it, idx) => `
        <div class="extra-item-box e-row" data-idx="${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
            <strong class="e-row-title" style="font-size:12.5px">Treatment #${idx + 1}</strong>
            <button class="btn danger sm e-rm-row" type="button" style="${items.length > 1 ? "" : "display:none"}">Batalkan Treatment</button>
          </div>
          <input class="e-sep" value="${esc(it.sepatu)}" placeholder="Merk / jenis sepatu">
          <div class="row">
            <select class="e-lay">${buildItemServiceOpts(it.layanan, it.harga)}</select>
            <input class="e-hrg mono" inputmode="numeric" value="${rp(it.harga)}">
          </div>
        </div>
      `
        )
        .join("")}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px">
      <span class="muted">Total Harga</span>
      <strong class="mono" id="e-total-lbl">${rp(items.reduce((a, x) => a + x.harga, 0))}</strong>
    </div>

    <div class="acts" style="margin-top:16px">
      <button class="btn" id="e-save" type="button">SIMPAN PERUBAHAN</button>
      ${
        o.status !== "Dibatalkan"
          ? `<button class="btn sec" id="e-cancel" type="button">BATALKAN ORDER</button>`
          : ""
      }
      <button class="btn sec" id="e-del" type="button">HAPUS PERMANEN</button>
      <button class="btn sec" id="e-close" type="button">TUTUP</button>
    </div>
  `,
    "540px"
  );

  const syncEditRows = () => {
    const rows = document.querySelectorAll("#e-items .e-row");
    let sum = 0;
    rows.forEach((row, idx) => {
      const title = row.querySelector(".e-row-title");
      if (title) title.textContent = `Treatment #${idx + 1}`;
      const rmBtn = row.querySelector(".e-rm-row") as HTMLButtonElement | null;
      if (rmBtn) rmBtn.style.display = rows.length > 1 ? "" : "none";
      const hrg = row.querySelector(".e-hrg") as HTMLInputElement | null;
      if (hrg) sum += parseNum(hrg.value);
    });
    const totEl = document.getElementById("e-total-lbl");
    if (totEl) totEl.textContent = rp(sum);
  };

  document.querySelectorAll("#e-items .e-row").forEach((row) => {
    const sel = row.querySelector(".e-lay") as HTMLSelectElement;
    const hrg = row.querySelector(".e-hrg") as HTMLInputElement;
    const rmBtn = row.querySelector(".e-rm-row") as HTMLButtonElement | null;
    hrg.oninput = () => {
      fmtRupiahInput(hrg);
      syncEditRows();
    };
    sel.onchange = () => {
      hrg.value = rp(Number(sel.value) || 0);
      syncEditRows();
    };
    if (rmBtn) {
      rmBtn.onclick = () => {
        if (document.querySelectorAll("#e-items .e-row").length <= 1) {
          toast("Minimal 1 layanan harus tersisa");
          return;
        }
        row.remove();
        syncEditRows();
        toast("Treatment dibatalkan dari daftar — klik Simpan Perubahan untuk menerapkan");
      };
    }
  });
  document.getElementById("e-close")!.onclick = closeModal;

  const saveBtn = document.getElementById("e-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const namaEl = document.getElementById("e-nama") as HTMLInputElement | null;
    const nama = namaEl?.value.trim() || "";
    if (!nama) {
      focusInvalidField(namaEl, "Nama pelanggan wajib diisi");
      return;
    }
    const newItems: OrderItem[] = [];
    document.querySelectorAll("#e-items .e-row").forEach((row) => {
      const sepatu = (row.querySelector(".e-sep") as HTMLInputElement).value.trim();
      const lay = row.querySelector(".e-lay") as HTMLSelectElement;
      const harga = parseNum((row.querySelector(".e-hrg") as HTMLInputElement).value);
      if (sepatu) {
        newItems.push({
          sepatu,
          layanan: lay.selectedOptions[0]?.text || "-",
          harga,
        });
      }
    });
    if (!newItems.length) {
      const firstSep = document.querySelector("#e-items .e-sep") as HTMLElement | null;
      focusInvalidField(firstSep, "Minimal 1 sepatu harus diisi");
      return;
    }
    const total = newItems.reduce((a, x) => a + x.harga, 0);
    if (total < orderDibayar(o)) {
      const firstHrg = document.querySelector("#e-items .e-hrg") as HTMLElement | null;
      focusInvalidField(firstHrg, "Total harga baru tidak boleh lebih kecil dari jumlah yang sudah dibayar");
      return;
    }
    saveBtn.disabled = true;
    try {
      const updatedOrder: Order = {
        ...o,
        nama,
        wa: (document.getElementById("e-wa") as HTMLInputElement).value.trim(),
        alamat: (document.getElementById("e-alamat") as HTMLInputElement).value.trim(),
        cat: (document.getElementById("e-cat") as HTMLInputElement).value.trim(),
        items: newItems,
        sepatu: newItems.map((x) => x.sepatu).join(", "),
        layanan: newItems.map((x) => x.layanan).join(", "),
        harga: total,
      };
      await saveOrder(updatedOrder);
      closeModal();
      toast("Order diperbarui");
      if (orderSisa(updatedOrder) < 0) {
        showNeedRefundForSelesaiModal(updatedOrder);
      } else if (orderSisa(updatedOrder) > 0 && orderDibayar(updatedOrder) > 0) {
        showNeedPaymentForSelesaiModal(updatedOrder, true);
      }
    } catch {
      toast("Gagal memperbarui order");
      saveBtn.disabled = false;
    }
  };

  const cancelBtn = document.getElementById("e-cancel");
  if (cancelBtn) {
    cancelBtn.onclick = async () => {
      const ok = await confirmModal({
        title: `Batalkan Order ${esc(o.kode)}?`,
        message:
          "Order akan ditandai Dibatalkan dan pembayaran/DP yang masuk tidak dihitung ke omzet laporan.",
        confirmText: "Ya, Batalkan Order",
        danger: true,
      });
      if (!ok) return;
      await cancelOrder(o.id);
      toast(`Order ${o.kode} ditandai Dibatalkan`);
    };
  }

  document.getElementById("e-del")!.onclick = async () => {
    const ok = await confirmModal({
      title: `Hapus Permanen ${esc(o.kode)}?`,
      message:
        "Data order ini akan dihapus permanen dari database dan tidak dapat dikembalikan.",
      confirmText: "Ya, Hapus Permanen",
      danger: true,
    });
    if (!ok) return;
    await deleteOrder(o.id);
    toast(`Order ${o.kode} dihapus`);
  };
}

export function bindOrderList(rerender: () => void): void {
  const flt = document.getElementById("flt") as HTMLSelectElement | null;
  if (flt) {
    flt.onchange = () => {
      currentFilter = flt.value;
      currentPage = 1;
      rerender();
    };
  }

  const pflt = document.getElementById("f-period-flt") as HTMLSelectElement | null;
  if (pflt) {
    pflt.onchange = () => {
      periodFilter = pflt.value;
      currentPage = 1;
      rerender();
    };
  }

  const dflt = document.getElementById("f-drop-flt") as HTMLSelectElement | null;
  if (dflt) {
    dflt.onchange = () => {
      dropFilter = dflt.value;
      currentPage = 1;
      rerender();
    };
  }

  const q = document.getElementById("q") as HTMLInputElement | null;
  if (q) {
    q.oninput = () => {
      searchQuery = q.value;
      currentPage = 1;
      rerender();
      const q2 = document.getElementById("q") as HTMLInputElement | null;
      if (q2) {
        q2.focus();
        q2.setSelectionRange(q2.value.length, q2.value.length);
      }
    };
  }

  const pgSize = document.getElementById("pg-size") as HTMLSelectElement | null;
  if (pgSize) {
    pgSize.onchange = () => {
      pageSize = Math.max(1, Number(pgSize.value) || 10);
      currentPage = 1;
      rerender();
    };
  }

  document.querySelectorAll<HTMLButtonElement>("[data-page]").forEach((btn) => {
    btn.onclick = () => {
      const target = Number(btn.dataset.page);
      if (Number.isFinite(target) && target >= 1) {
        currentPage = target;
        rerender();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
  });

  bindOrderCardActions(document, rerender);
}

export function bindOrderCardActions(
  scope: ParentNode,
  onAfterAction?: () => void
): void {
  scope.querySelectorAll<HTMLButtonElement>("[data-adv]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.adv!;
      const ord = state.orders.find((x) => x.id === id);
      if (!ord) return;
      if (ord.status === "Dicuci" && orderItems(ord).some((x) => x.harga <= 0)) {
        showFinalPriceForSelesaiModal(ord, onAfterAction);
        return;
      }
      if (ord.status === "Dicuci" && orderSisa(ord) > 0) {
        showNeedPaymentForSelesaiModal(ord);
        return;
      }
      if (ord.status === "Dicuci" && orderSisa(ord) < 0) {
        showNeedRefundForSelesaiModal(ord);
        return;
      }
      if (ord.status === "Selesai" && orderSisa(ord) <= 0) {
        const ok = await confirmModal({
          title: `Konfirmasi Pengambilan`,
          message: `Tandai order ${esc(ord.kode)} (${esc(ord.nama)}) sudah diambil pelanggan?`,
          confirmText: "Ya, Sudah Diambil",
        });
        if (!ok) return;
      }
      const prevStatus = ord.status;
      btn.disabled = true;
      try {
        const next = await advanceOrderStatus(id);
        onAfterAction?.();
        await showStageTransition(prevStatus, next, ord.kode, ord.nama, 2500);
        toast(`Status: ${next}`);
        if (next === "Dicuci") {
          void showNotaModal(id);
        } else if (next === "Selesai") {
          const fresh = state.orders.find((x) => x.id === id) || { ...ord, status: "Selesai" };
          showSelesaiWaModal(fresh);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal mengubah status";
        toast(msg);
        btn.disabled = false;
      }
    };
  });

  scope.querySelectorAll<HTMLButtonElement>("[data-pay]").forEach((btn) => {
    btn.onclick = () => {
      onAfterAction?.();
      showPayModal(btn.dataset.pay!);
    };
  });

  scope.querySelectorAll<HTMLButtonElement>("[data-refund]").forEach((btn) => {
    btn.onclick = () => {
      onAfterAction?.();
      showRefundModal(btn.dataset.refund!);
    };
  });

  scope.querySelectorAll<HTMLButtonElement>("[data-nota]").forEach((btn) => {
    btn.onclick = () => {
      onAfterAction?.();
      void showNotaModal(btn.dataset.nota!);
    };
  });

  scope.querySelectorAll<HTMLButtonElement>("[data-remind]").forEach((btn) => {
    btn.onclick = () => {
      const ord = state.orders.find((x) => x.id === btn.dataset.remind);
      if (!ord) return;
      const text = buildOrderWaText(
        ord,
        state.settings,
        state.services,
        state.dropPoints,
        "pickup_reminder"
      );
      const url = buildWaUrl(ord.wa, text);
      if (!url) {
        toast("Nomor WA customer tidak valid");
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
      toast("Membuka WhatsApp pengingat pengambilan");
    };
  });

  scope.querySelectorAll<HTMLButtonElement>("[data-menu]").forEach((btn) => {
    btn.onclick = () => {
      onAfterAction?.();
      showActionModal(btn.dataset.menu!);
    };
  });
}
