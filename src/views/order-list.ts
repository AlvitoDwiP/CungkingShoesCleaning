import {
  addOrderPayment,
  advanceOrderStatus,
  cancelOrder,
  deleteOrder,
  markNotaDownloaded,
  saveOrder,
  state,
} from "../store";
import type { Order, OrderItem, OrderStatus, PaymentMethod } from "../types";
import { icons } from "../ui/icons";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { showStageTransition } from "../ui/stage-loader";
import { toast } from "../ui/toast";
import { ORDER_FLOW, orderDibayar, orderItems, orderSisa, orderUrgency } from "../utils/calc";
import { esc, fmtRupiahInput, parseNum, rp, tglShort } from "../utils/format";
import { generateNotaPNG } from "../utils/nota-png";
import { triggerDownload } from "../utils/report-pdf";

let currentFilter = "Aktif";
let dropFilter = "all";
let searchQuery = "";
let currentPage = 1;
let pageSize = 10;

export function resetListFilter(): void {
  currentFilter = "Aktif";
  searchQuery = "";
  currentPage = 1;
}

function renderCard(o: Order): string {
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
    : s <= 0
    ? "paid"
    : dibayar > 0
    ? "dp"
    : "unpaid";
  const payText = isCancelled
    ? dibayar > 0
      ? `Dibatalkan (Refund ${rp(dibayar)})`
      : "Dibatalkan"
    : s <= 0
    ? "LUNAS"
    : dibayar > 0
    ? `DP ${rp(dibayar)} · Sisa ${rp(s)}`
    : `Belum Bayar · ${rp(s)}`;

  const urg = orderUrgency(o, state.services);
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
            : ""
        }
        <button class="btn sec sm" data-nota="${o.id}" type="button">
          NOTA PNG
        </button>
        <button class="btn sec sm icon-only-sm" data-menu="${o.id}" type="button" aria-label="Menu Edit atau Batal Order ${esc(o.kode)}">
          ${icons.more()}
        </button>
      </div>
    </div>
  `;
}

export function renderOrderList(): string {
  let list = state.orders
    .slice()
    .sort((a, b) => {
      const pa = orderUrgency(a, state.services).priority;
      const pb = orderUrgency(b, state.services).priority;
      if (pa !== pb) return pa - pb;
      return b.masuk.localeCompare(a.masuk);
    });

  if (currentFilter === "Prioritas") {
    list = list.filter((o) => {
      const lv = orderUrgency(o, state.services).level;
      return lv === "overdue" || lv === "danger" || lv === "warn";
    });
  } else if (currentFilter === "Aktif") {
    list = list.filter((o) => o.status !== "Diambil" && o.status !== "Dibatalkan");
  } else if (currentFilter !== "Semua") {
    list = list.filter((o) => o.status === currentFilter);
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

  const filterOpts = ["Aktif", "Prioritas", ...ORDER_FLOW, "Dibatalkan", "Semua"];

  return `
    <div class="page-medium">
      <div class="sec-head">
        <h2 class="sec-title">Daftar Order</h2>
        <span class="count-underline">${totalItems} Order</span>
      </div>
      <div class="row filter-bar">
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
        <input id="q" placeholder="Cari nama / kode / sepatu..." value="${esc(searchQuery)}">
      </div>
      <div class="stack" style="margin-top:14px">
        ${
          pagedList.length
            ? pagedList.map(renderCard).join("")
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
    <label for="p-m">Metode</label>
    <select id="p-m">
      <option value="Tunai">Tunai</option>
      <option value="Transfer">Transfer</option>
      <option value="QRIS">QRIS</option>
    </select>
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
    ok.disabled = true;
    try {
      await addOrderPayment(id, { tgl: new Date().toISOString(), jml, met });
      closeModal();
      toast("Pembayaran dicatat");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal mencatat pembayaran");
      ok.disabled = false;
    }
  };
}

export async function showNotaModal(id: string): Promise<void> {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  openModal(
    `
    <h3>NOTA ${esc(o.kode)}</h3>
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
    const file = new File([png.blob], fn, { type: "image/png" });
    document.getElementById("n-st")!.textContent = "Nota siap dalam bentuk gambar PNG";
    document.getElementById("n-im")!.innerHTML = `<img src="${png.url}" alt="Nota ${esc(
      o.kode
    )}" style="width:100%;height:auto;border:2px solid var(--ink)">`;
    document.getElementById("n-ac")!.innerHTML = `
      <button class="btn" id="n-s" type="button">KIRIM PNG</button>
      <button class="btn sec" id="n-d" type="button">SIMPAN PNG</button>
      <button class="btn sec" id="n-x2" type="button">TUTUP</button>
    `;
    document.getElementById("n-x2")!.onclick = closeModal;
    document.getElementById("n-d")!.onclick = async () => {
      triggerDownload(png.blob, fn);
      await markNotaDownloaded(id);
      toast("Nota PNG diunduh — siap lanjut ke Dicuci");
    };
    document.getElementById("n-s")!.onclick = async () => {
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Nota ${o.kode}`,
            text: `Nota Cungking.Shoescleaning - ${o.nama}`,
          });
          await markNotaDownloaded(id);
          toast("Nota dibagikan — siap lanjut ke Dicuci");
          return;
        }
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
      toast("Berbagi langsung tidak tersedia. Gunakan Simpan PNG.");
    };
  } catch {
    document.getElementById("n-st")!.textContent = "Gagal membuat gambar nota";
  }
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

    <label>Rincian Sepatu & Harga</label>
    <div id="e-items">
      ${items
        .map(
          (it, idx) => `
        <div class="extra-item-box e-row" data-idx="${idx}">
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

  document.querySelectorAll("#e-items .e-row").forEach((row) => {
    const sel = row.querySelector(".e-lay") as HTMLSelectElement;
    const hrg = row.querySelector(".e-hrg") as HTMLInputElement;
    hrg.oninput = () => fmtRupiahInput(hrg);
    sel.onchange = () => {
      hrg.value = rp(Number(sel.value) || 0);
    };
  });
  document.getElementById("e-close")!.onclick = closeModal;

  const saveBtn = document.getElementById("e-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const nama = (document.getElementById("e-nama") as HTMLInputElement).value.trim();
    if (!nama) {
      toast("Nama pelanggan wajib diisi");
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
      toast("Minimal 1 sepatu harus diisi");
      return;
    }
    const total = newItems.reduce((a, x) => a + x.harga, 0);
    if (total < orderDibayar(o)) {
      toast("Total harga baru tidak boleh lebih kecil dari jumlah yang sudah dibayar");
      return;
    }
    saveBtn.disabled = true;
    try {
      await saveOrder({
        ...o,
        nama,
        wa: (document.getElementById("e-wa") as HTMLInputElement).value.trim(),
        alamat: (document.getElementById("e-alamat") as HTMLInputElement).value.trim(),
        cat: (document.getElementById("e-cat") as HTMLInputElement).value.trim(),
        items: newItems,
        sepatu: newItems.map((x) => x.sepatu).join(", "),
        layanan: newItems.map((x) => x.layanan).join(", "),
        harga: total,
      });
      closeModal();
      toast("Order diperbarui");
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

  document.querySelectorAll<HTMLButtonElement>("[data-adv]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.adv!;
      const ord = state.orders.find((x) => x.id === id);
      if (!ord) return;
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
        await showStageTransition(prevStatus, next, ord.kode, ord.nama, 2500);
        toast(`Status: ${next}`);
        if (next === "Dicuci") {
          void showNotaModal(id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal mengubah status";
        toast(msg);
        btn.disabled = false;
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-pay]").forEach((btn) => {
    btn.onclick = () => showPayModal(btn.dataset.pay!);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-nota]").forEach((btn) => {
    btn.onclick = () => showNotaModal(btn.dataset.nota!);
  });

  document.querySelectorAll<HTMLButtonElement>("[data-menu]").forEach((btn) => {
    btn.onclick = () => showActionModal(btn.dataset.menu!);
  });
}
