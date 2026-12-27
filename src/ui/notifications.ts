import { approveBooking, rejectBooking, state } from "../store";
import type { CustomerBooking, Order, OrderItem, RouteId } from "../types";
import { focusOrderInList } from "../views/order-list";
import { orderDibayar, orderItems, orderSisa, orderUrgency } from "../utils/calc";
import { esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import { bindDatePicker, renderDatePicker } from "./date-picker";
import { generateNotaPNG } from "../utils/nota-png";
import { triggerDownload } from "../utils/report-pdf";
import { buildOrderWaText, buildWaUrl, prepareNotaPngForWa } from "../utils/wa-templates";
import { closeModal, openModal } from "./modal";
import { toast } from "./toast";

export function getAdminNotificationCount(): number {
  const pendingBookings = state.bookings.filter((b) => b.status === "Menunggu").length;
  const urgentOrders = state.orders.filter((o) => {
    if (o.status !== "Masuk" && o.status !== "Dicuci") return false;
    const lv = orderUrgency(o, state.services).level;
    return lv === "overdue" || lv === "danger" || lv === "warn";
  }).length;
  return pendingBookings + urgentOrders;
}

export async function showApprovedNotaAndWaModal(
  order: Order,
  heading = "PESANAN DIKONFIRMASI"
): Promise<void> {
  openModal(
    `
    <h3>${esc(heading)} · ${esc(order.kode)}</h3>
    <p class="muted" id="app-nota-st">Menyiapkan Nota PNG &amp; pesan konfirmasi WhatsApp...</p>
    <div id="app-nota-img" style="margin:12px 0;max-height:52vh;overflow-y:auto;border-radius:10px"></div>
    <div class="acts" id="app-nota-acts" style="flex-wrap:wrap">
      <button class="btn sec" id="app-nota-close" type="button">TUTUP</button>
    </div>
  `,
    "580px"
  );
  document.getElementById("app-nota-close")!.onclick = closeModal;

  try {
    const png = await generateNotaPNG(order, state.settings, state.services);
    const fn = `${order.kode}.png`;
    const file = new File([png.blob], fn, { type: "image/png" });
    const waText = buildOrderWaText(
      order,
      state.settings,
      state.services,
      state.dropPoints,
      "confirm"
    );
    const waUrl = buildWaUrl(order.wa, waText);

    const stEl = document.getElementById("app-nota-st");
    if (stEl) {
      stEl.textContent = "Nota PNG siap. Kirim konfirmasi ke WhatsApp customer & lampirkan notanya.";
    }
    const imgEl = document.getElementById("app-nota-img");
    if (imgEl) {
      imgEl.innerHTML = `<img src="${png.url}" alt="Nota ${esc(order.kode)}" style="width:100%;height:auto;border-radius:10px;border:1px solid var(--border-subtle)">`;
    }
    const actsEl = document.getElementById("app-nota-acts");
    if (actsEl) {
      actsEl.innerHTML = `
        ${
          waUrl
            ? `<a class="btn" id="app-wa-go" href="${waUrl}" target="_blank" rel="noopener noreferrer">Kirim Konfirmasi ke WA (${esc(order.wa)})</a>`
            : `<button class="btn" id="app-wa-go" type="button">Kirim Konfirmasi ke WA Customer</button>`
        }
        <button class="btn sec" id="app-png-save" type="button">Simpan / Bagikan Nota PNG</button>
        <button class="btn sec" id="app-nota-close2" type="button">Tutup</button>
      `;
      document.getElementById("app-nota-close2")!.onclick = closeModal;
      document.getElementById("app-png-save")!.onclick = async () => {
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: `Nota ${order.kode}`,
              text: `Nota Cungking.Shoescleaning - ${order.nama}`,
            });
            return;
          }
        } catch (e) {
          if (e instanceof Error && e.name === "AbortError") return;
        }
        triggerDownload(png.blob, fn);
        toast("Nota PNG diunduh");
      };
      if (!waUrl) {
        document.getElementById("app-wa-go")!.onclick = () => {
          toast("Nomor WA customer tidak valid");
        };
      } else {
        document.getElementById("app-wa-go")!.onclick = () => {
          prepareNotaPngForWa(png.blob, fn);
          toast("Nota PNG disiapkan — tinggal tempel (Paste) atau lampirkan di WA");
        };
      }
    }
  } catch {
    const stEl = document.getElementById("app-nota-st");
    if (stEl) stEl.textContent = "Order masuk berhasil, namun gagal merender Nota PNG.";
  }
}

export function bookingNeedsAdminConfirmInput(bk: CustomerBooking): boolean {
  return bk.items.some((it) => {
    const low = it.layanan.toLowerCase();
    if (low.includes("cuci tas")) return true;
    const isSpecialDeferred = low.includes("unyellow") || low.includes("reglue");
    return !isSpecialDeferred && it.harga <= 0;
  });
}

export function getBagCategoryOptions(): Array<{ nama: string; harga: number }> {
  const defaults: Array<{ nama: string; harga: number }> = [
    { nama: "M Bag Deep Clean", harga: 25000 },
    { nama: "L Bag Deep Clean", harga: 35000 },
    { nama: "XL Bag Deep Clean", harga: 45000 },
  ];
  return defaults.map((def) => {
    const found = state.services.find(
      (s) => s.nama.trim().toLowerCase() === def.nama.toLowerCase()
    );
    return found && found.harga > 0 ? { nama: found.nama, harga: found.harga } : def;
  });
}

export function showPriceConfirmModal(
  bk: CustomerBooking,
  onNavigate: (r: RouteId) => void,
  initialPlannedDate?: string
): void {
  const bagOpts = getBagCategoryOptions();
  const initDate = initialPlannedDate || bk.planned_date || ymd(new Date());

  openModal(
    `
    <h3>KONFIRMASI HARGA &amp; KATEGORI</h3>
    <p class="muted" style="margin:4px 0 12px;font-size:13px">
      Pesanan <strong>${esc(bk.nama)}</strong> (<span class="mono">${esc(bk.kode)}</span>) membutuhkan penentuan ukuran tas / harga sebelum konfirmasi ke customer.
    </p>
    <div style="margin-bottom:10px">
      <label for="prc-date-btn" style="font-size:11.5px;margin-bottom:4px">
        ${bk.drop_point || bk.alamat.startsWith("Drop:") ? "Jadwal Rencana Drop" : "Jadwal Penjemputan"} (Bisa disesuaikan Admin)
      </label>
      ${renderDatePicker({ id: "prc-date", value: initDate, minDate: ymd(new Date()) })}
    </div>
    ${
      bk.foto_sepatu
        ? `<div style="margin-bottom:10px"><div class="muted" style="font-size:11px;margin-bottom:4px">Foto Barang dari Customer:</div><img src="${bk.foto_sepatu}" alt="Foto Barang" style="max-height:140px;width:auto;border-radius:8px;border:1px solid var(--border-subtle)"></div>`
        : ""
    }
    <div id="prc-rows" style="display:flex;flex-direction:column;gap:10px;max-height:52vh;overflow-y:auto">
      ${bk.items
        .map((it, idx) => {
          const isBag = it.layanan.toLowerCase().includes("cuci tas");
          const defaultBag = bagOpts[1] || bagOpts[0];
          const initHarga = isBag && it.harga <= 0 ? defaultBag.harga : it.harga;
          return `
        <div class="extra-item-box" style="margin:0;padding:10px 12px">
          <div style="font-size:13px;margin-bottom:6px">
            <strong>${idx + 1}. ${esc(it.sepatu)}</strong> · <span class="muted">${esc(it.layanan)}</span>
            ${it.harga <= 0 ? `<span class="dl-badge dl-warn" style="margin-left:6px">${isBag ? "Pilih Ukuran Tas" : "Perlu Isi Harga"}</span>` : ""}
          </div>
          ${
            isBag
              ? `<label for="prc-bag-${idx}" style="font-size:11px;margin-bottom:3px">Kategori Tas *</label>
                 <select id="prc-bag-${idx}" data-prc-bag="${idx}" style="margin-bottom:8px">
                   ${bagOpts
                     .map(
                       (b, bi) =>
                         `<option value="${esc(b.nama)}|${b.harga}" ${
                           bi === 1 ? "selected" : ""
                         }>${esc(b.nama)} (${rp(b.harga)})</option>`
                     )
                     .join("")}
                 </select>`
              : ""
          }
          <label for="prc-inp-${idx}" style="font-size:11px;margin-bottom:3px">Harga (IDR) *</label>
          <input id="prc-inp-${idx}" data-prc-idx="${idx}" class="mono" inputmode="numeric" value="${rp(initHarga)}">
        </div>
      `;
        })
        .join("")}
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:10px;border-top:1px solid var(--border-subtle)">
      <span class="muted">Total Tagihan:</span>
      <strong class="mono" id="prc-total" style="font-size:17px">${rp(bk.harga)}</strong>
    </div>
    <div class="acts" style="margin-top:14px;justify-content:flex-end;gap:8px">
      <button class="btn sec sm" id="prc-back" type="button">← Kembali</button>
      <button class="btn sm" id="prc-save" type="button">Simpan Harga &amp; Konfirmasi</button>
    </div>
  `,
    "520px"
  );

  const inputs = Array.from(
    document.querySelectorAll<HTMLInputElement>("[data-prc-idx]")
  );
  const totalEl = document.getElementById("prc-total");
  const syncTotal = () => {
    const sum = inputs.reduce((acc, inp) => acc + parseNum(inp.value), 0);
    if (totalEl) totalEl.textContent = rp(sum);
  };
  inputs.forEach((inp) => {
    inp.oninput = () => {
      fmtRupiahInput(inp);
      syncTotal();
    };
    inp.onfocus = () => inp.select();
  });
  syncTotal();

  document.querySelectorAll<HTMLSelectElement>("[data-prc-bag]").forEach((sel) => {
    sel.onchange = () => {
      const idx = Number(sel.dataset.prcBag);
      const [, priceStr] = sel.value.split("|");
      const inp = document.getElementById(`prc-inp-${idx}`) as HTMLInputElement | null;
      if (inp) {
        inp.value = rp(Number(priceStr) || 0);
        syncTotal();
      }
    };
  });

  bindDatePicker({ id: "prc-date", minDate: ymd(new Date()) }, () => {});

  document.getElementById("prc-back")!.onclick = () =>
    showAdminNotificationsModal(onNavigate);

  const saveBtn = document.getElementById("prc-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const updatedItems: OrderItem[] = bk.items.map((it, idx) => {
      const bagSel = document.getElementById(`prc-bag-${idx}`) as HTMLSelectElement | null;
      const chosenLayanan = bagSel ? bagSel.value.split("|")[0] : it.layanan;
      return {
        ...it,
        layanan: chosenLayanan || it.layanan,
        harga: parseNum(inputs[idx]?.value || "0"),
      };
    });
    const invalidItem = updatedItems.find((x) => {
      const low = x.layanan.toLowerCase();
      const isSpecialDeferred = low.includes("unyellow") || low.includes("reglue");
      return !isSpecialDeferred && x.harga <= 0;
    });
    if (invalidItem) {
      toast("Item non-khusus wajib diisi harga lebih dari Rp0");
      return;
    }
    saveBtn.disabled = true;
    saveBtn.textContent = "Memproses...";
    try {
      const chosenDate =
        (document.getElementById("prc-date") as HTMLInputElement | null)?.value ||
        initDate;
      const createdOrder = await approveBooking(bk.id, updatedItems, chosenDate);
      toast(`Harga ditetapkan & pesanan ${createdOrder.kode} diterima`);
      await showApprovedNotaAndWaModal(createdOrder);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal mengonfirmasi pesanan");
      saveBtn.disabled = false;
      saveBtn.textContent = "Simpan Harga & Konfirmasi";
    }
  };
}

export function promptRejectBookingModal(
  bookingId: string,
  nama: string,
  kode: string,
  onDone?: () => void
): void {
  openModal(
    `
    <h3>Tolak Pesanan ${esc(kode)}?</h3>
    <p class="muted" style="margin:4px 0 12px;font-size:13px">
      Pesanan atas nama <strong>${esc(nama)}</strong> akan ditandai <strong>Ditolak</strong> dan keterangan ini tampil di halaman Pantau Pesanan customer.
    </p>
    <label for="rej-reason-inp">Pesan Penolakan (Opsional)</label>
    <textarea id="rej-reason-inp" rows="3" maxlength="500" placeholder="Opsional — mis. Slot cuci hari ini sedang penuh"></textarea>
    <p class="muted" style="margin:6px 0 0;font-size:12px">Jika dikosongkan, pesan otomatis: &ldquo;Maaf, pesanan Anda ditolak&rdquo;</p>
    <div class="acts" style="margin-top:14px;justify-content:flex-end">
      <button class="btn sec sm" id="rej-cancel" type="button">Batal</button>
      <button class="btn danger sm" id="rej-confirm" type="button">Ya, Tolak</button>
    </div>
  `,
    "460px"
  );
  document.getElementById("rej-cancel")!.onclick = closeModal;
  const confirmBtn = document.getElementById("rej-confirm") as HTMLButtonElement;
  confirmBtn.onclick = async () => {
    const reason = (document.getElementById("rej-reason-inp") as HTMLTextAreaElement)?.value || "";
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Memproses...";
    try {
      await rejectBooking(bookingId, reason);
      closeModal();
      toast("Pesanan ditolak");
      onDone?.();
    } catch {
      toast("Gagal menolak pesanan");
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Ya, Tolak";
    }
  };
}

export function showAdminNotificationsModal(onNavigate: (r: RouteId) => void): void {
  const pending = state.bookings.filter((b) => b.status === "Menunggu");
  const urgent = state.orders
    .filter((o) => {
      if (o.status !== "Masuk" && o.status !== "Dicuci") return false;
      const lv = orderUrgency(o, state.services).level;
      return lv === "overdue" || lv === "danger" || lv === "warn";
    })
    .sort((a, b) => {
      const ua = orderUrgency(a, state.services);
      const ub = orderUrgency(b, state.services);
      if (ua.priority !== ub.priority) return ua.priority - ub.priority;
      return ua.sisaHari - ub.sisaHari;
    });

  openModal(
    `
    <h3>Notifikasi Admin (${pending.length + urgent.length})</h3>
    <div style="max-height:70vh;overflow-y:auto;padding-right:2px">
      <div style="margin-bottom:14px">
        <div class="muted" style="font-size:12px;font-weight:700;margin-bottom:8px">
          PESANAN CUSTOMER PERLU KONFIRMASI (${pending.length})
        </div>
        ${
          pending.length
            ? pending
                .map(
                  (b) => `
            <div class="extra-item-box" style="margin:0 0 10px;padding:12px">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap">
                <div>
                  <strong>${esc(b.nama)}</strong>
                  <span class="mono tag-code">${esc(b.kode)}</span>
                  <div class="muted" style="font-size:12px;margin-top:2px">
                    WA: ${esc(b.wa)} · ${esc(b.alamat)}
                  </div>
                </div>
                <span class="status-badge dl-warn">${
                  b.pay_choice === "later"
                    ? "Bayar Nanti"
                    : b.pay_choice === "dp"
                    ? `DP ${rp(b.dp_amount)}`
                    : `Lunas ${rp(b.harga)}`
                }</span>
              </div>
              <div style="font-size:12.5px;margin:8px 0">
                ${b.items.map((x) => `${esc(x.sepatu)} (${esc(x.layanan)})`).join(", ")} · Total <b class="mono">${rp(b.harga)}</b>
              </div>
              ${
                b.bukti_tf || b.foto_sepatu
                  ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">
                      ${
                        b.bukti_tf
                          ? `<div><div class="muted" style="font-size:10.5px;margin-bottom:2px">Bukti TF</div><img src="${b.bukti_tf}" alt="Bukti TF ${esc(b.kode)}" style="max-height:140px;width:auto;border-radius:8px;border:1px solid var(--border-subtle);cursor:pointer" data-zoom-bukti="${b.id}" title="Klik untuk perbesar"></div>`
                          : ""
                      }
                      ${
                        b.foto_sepatu
                          ? `<div><div class="muted" style="font-size:10.5px;margin-bottom:2px">Foto Sepatu</div><img src="${b.foto_sepatu}" alt="Foto Sepatu ${esc(b.kode)}" style="max-height:140px;width:auto;border-radius:8px;border:1px solid var(--border-subtle);cursor:pointer" data-zoom-bukti="${b.id}" title="Klik untuk perbesar"></div>`
                          : ""
                      }
                    </div>`
                  : ""
              }
              <div style="margin-top:8px">
                <label style="font-size:11px;margin-bottom:3px">
                  ${b.drop_point || b.alamat.startsWith("Drop:") ? "Jadwal Rencana Drop" : "Jadwal Rencana Jemput"} (Bisa diubah admin)
                </label>
                <input type="date" data-bk-date="${b.id}" value="${esc(b.planned_date || ymd(new Date()))}" min="${ymd(new Date())}" style="padding:6px 10px;font-size:12.5px">
              </div>
              <div class="acts" style="gap:8px;margin-top:8px">
                <button class="btn sm" data-acc-bk="${b.id}" type="button">Terima &amp; Buat Order</button>
                <button class="btn danger sm" data-rej-bk="${b.id}" type="button">Tolak</button>
              </div>
            </div>
          `
                )
                .join("")
            : `<p class="muted" style="font-size:13px;margin:0">Tidak ada pesanan customer yang menunggu konfirmasi.</p>`
        }
      </div>

      <div>
        <div class="muted" style="font-size:12px;font-weight:700;margin-bottom:8px">
          DEADLINE PERLU PERHATIAN (${urgent.length})
        </div>
        ${
          urgent.length
            ? urgent
                .slice(0, 8)
                .map((o) => {
                  const u = orderUrgency(o, state.services);
                  return `
              <button type="button" class="ntf-order-row" data-ntf-kode="${esc(o.kode)}">
                <div style="text-align:left">
                  <strong>${esc(o.nama)}</strong> <span class="mono tag-code">${esc(o.kode)}</span>
                  <div class="muted" style="font-size:11.5px">${esc(o.status)} · DL ${tglShort(u.deadline)} · Ketuk untuk buka</div>
                </div>
                <span class="dl-badge dl-${u.level}">${esc(u.label)}</span>
              </button>
            `;
                })
                .join("") +
              `<div class="acts" style="margin-top:10px"><button class="btn sec sm" id="ntf-go-list" type="button">Buka Daftar Order</button></div>`
            : `<p class="muted" style="font-size:13px;margin:0">Semua order aktif aman dari deadline.</p>`
        }
      </div>
    </div>
    <div class="acts" style="margin-top:14px;justify-content:flex-end">
      <button class="btn sec sm" id="ntf-close" type="button">Tutup</button>
    </div>
  `,
    "580px"
  );

  document.getElementById("ntf-close")!.onclick = closeModal;

  const goListBtn = document.getElementById("ntf-go-list");
  if (goListBtn) {
    goListBtn.onclick = () => {
      closeModal();
      onNavigate("list");
    };
  }

  document.querySelectorAll<HTMLButtonElement>("[data-ntf-kode]").forEach((btn) => {
    btn.onclick = () => {
      const kode = btn.dataset.ntfKode || "";
      focusOrderInList(kode);
      closeModal();
      onNavigate("list");
    };
  });

  document.querySelectorAll<HTMLImageElement>("[data-zoom-bukti]").forEach((img) => {
    img.onclick = () => {
      openModal(
        `
        <h3>Bukti Transfer</h3>
        <img src="${img.src}" alt="Bukti Transfer" style="width:100%;max-height:70vh;object-fit:contain;border-radius:10px">
        <div class="acts" style="margin-top:12px;justify-content:flex-end">
          <button class="btn sec sm" id="zm-close" type="button">Tutup</button>
        </div>
      `,
        "540px"
      );
      document.getElementById("zm-close")!.onclick = closeModal;
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-acc-bk]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.accBk!;
      const bk = state.bookings.find((x) => x.id === id);
      const dateInp = document.querySelector<HTMLInputElement>(`[data-bk-date="${id}"]`);
      const chosenDate = dateInp?.value || bk?.planned_date || ymd(new Date());
      if (bk && bookingNeedsAdminConfirmInput(bk)) {
        showPriceConfirmModal(bk, onNavigate, chosenDate);
        return;
      }
      btn.disabled = true;
      btn.textContent = "Memproses...";
      try {
        const createdOrder = await approveBooking(id, undefined, chosenDate);
        toast(`Pesanan ${createdOrder.kode} diterima`);
        await showApprovedNotaAndWaModal(createdOrder);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal menerima pesanan");
        btn.disabled = false;
        btn.textContent = "Terima & Buat Order";
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-rej-bk]").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.rejBk!;
      const bk = state.bookings.find((x) => x.id === id);
      if (!bk) return;
      promptRejectBookingModal(bk.id, bk.nama, bk.kode, () => {
        showAdminNotificationsModal(onNavigate);
      });
    };
  });
}
