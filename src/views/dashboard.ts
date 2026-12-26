import { approveBooking, state } from "../store";
import type { RouteId } from "../types";
import { icons } from "../ui/icons";
import { openModal, closeModal } from "../ui/modal";
import {
  bookingNeedsAdminConfirmInput,
  getBagCategoryOptions,
  promptRejectBookingModal,
  showAdminNotificationsModal,
  showApprovedNotaAndWaModal,
  showPriceConfirmModal,
} from "../ui/notifications";
import { toast } from "../ui/toast";
import {
  bindOrderCardActions,
  openOrderListWithFilter,
  openPriorityOrderList,
  renderOrderCard,
} from "./order-list";
import {
  bindCharts,
  renderServicePieChart,
  renderTrendChart,
  type TrendRange,
} from "../utils/charts";
import { buildPeriods, calcPeriodReport, ORDER_FLOW, orderDibayar, orderSisa, orderUrgency } from "../utils/calc";
import { dmy, esc, fmtRupiahInput, parseNum, rp, tglShort, ymd } from "../utils/format";
import { setExpenseTab } from "./expenses";
import { setReportTab } from "./reports";

let dashFilter = "Masuk";
let trendRange: TrendRange = "7d";
let mobileChartTab: "trend" | "pie" = "trend";
let dashPeriodIdx = 0;

export function renderDashboard(): string {
  const today = ymd(new Date());
  const thisMonth = today.slice(0, 7);
  const active = state.orders.filter((o) => o.status !== "Dibatalkan");

  const masuk = active.filter(
    (o) => o.masuk.slice(0, 10) === today || ymd(new Date(o.masuk)) === today
  ).length;
  const proses = active.filter(
    (o) => o.status === "Masuk" || o.status === "Dicuci"
  ).length;
  const siap = active.filter((o) => o.status === "Selesai").length;
  const keluar = active.filter(
    (o) => o.keluar && ymd(new Date(o.keluar)) === today
  ).length;

  const uangHariIni = active
    .flatMap((o) => o.payments || [])
    .filter((p) => ymd(new Date(p.tgl)) === today)
    .reduce((a, p) => a + p.jml, 0);

  const periods = buildPeriods(active, state.settings.per_sd, state.settings.per_ed);
  const safePeriodIdx = Math.min(Math.max(0, dashPeriodIdx), Math.max(0, periods.length - 1));
  const p0 = periods[safePeriodIdx];
  const D = p0
    ? calcPeriodReport(
        state.orders,
        state.expenses,
        state.settings,
        state.payroll,
        p0,
        state.employees,
        state.services
      )
    : null;
  const uangPeriode = D ? D.tot : 0;
  const labaBersihPeriode = D ? D.fin : 0;
  const expPaidInPeriod = D
    ? D.expList
        .filter((e) => e.reimburse_status !== "Belum Diganti")
        .reduce((a, e) => a + e.jumlah, 0)
    : 0;
  const gajiProfitPaid = D
    ? D.empSalaries.filter((x) => x.done).reduce((a, x) => a + x.total, 0) +
      (D.dn.f ? D.fj : 0) +
      (D.dn.a ? D.ay : 0)
    : 0;
  const cashIn = D
    ? Object.entries(D.met).reduce(
        (a, [k, v]) => (k.toLowerCase() === "tunai" ? a + v : a),
        0
      )
    : 0;
  const nonCashIn = D ? Math.max(0, D.tot - cashIn) : 0;
  const uangCash = cashIn - expPaidInPeriod - gajiProfitPaid;
  const pendingReimburse = state.expenses
    .filter((e) => e.reimburse_status === "Belum Diganti")
    .reduce((a, e) => a + e.jumlah, 0);
  const activeCicCount = state.installments.filter(
    (c) => c.aktif && c.terbayar_bulan < c.total_bulan
  ).length;

  const piutangOrders = active.filter((o) => orderSisa(o) > 0);
  const piutang = piutangOrders.reduce((a, o) => a + Math.max(0, orderSisa(o)), 0);

  const expMonth = state.expenses
    .filter((e) => e.tanggal.startsWith(thisMonth))
    .reduce((a, e) => a + e.jumlah, 0);

  const pendingBookings = state.bookings.filter((b) => b.status === "Menunggu");
  const urgentOrders = active.filter((o) => {
    const lv = orderUrgency(o, state.services).level;
    return lv === "overdue" || lv === "danger" || lv === "warn";
  });
  const lateCount = active.filter(
    (o) => orderUrgency(o, state.services).level === "overdue"
  ).length;

  type PreviewEntry =
    | { kind: "booking"; created: string; bk: (typeof pendingBookings)[number] }
    | { kind: "order"; created: string; ord: (typeof active)[number] };

  let previewEntries: PreviewEntry[] = [];
  if (dashFilter === "Telat") {
    previewEntries = active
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
      })
      .map((ord) => ({ kind: "order", created: ord.masuk, ord }));
  } else if (dashFilter === "Masuk") {
    const bkEntries: PreviewEntry[] = pendingBookings.map((bk) => ({
      kind: "booking",
      created: bk.created_at,
      bk,
    }));
    const ordEntries: PreviewEntry[] = active
      .filter((o) => o.status === "Masuk")
      .map((ord) => ({ kind: "order", created: ord.masuk, ord }));
    previewEntries = [...bkEntries, ...ordEntries].sort((a, b) =>
      b.created.localeCompare(a.created)
    );
  } else if (dashFilter === "Semua") {
    const bkEntries: PreviewEntry[] = pendingBookings.map((bk) => ({
      kind: "booking",
      created: bk.created_at,
      bk,
    }));
    const ordEntries: PreviewEntry[] = active.map((ord) => ({
      kind: "order",
      created: ord.masuk,
      ord,
    }));
    previewEntries = [...bkEntries, ...ordEntries].sort((a, b) =>
      b.created.localeCompare(a.created)
    );
  } else {
    previewEntries = active
      .filter((o) => o.status === dashFilter)
      .sort((a, b) => b.masuk.localeCompare(a.masuk))
      .map((ord) => ({ kind: "order", created: ord.masuk, ord }));
  }
  const topOrders = previewEntries.slice(0, 4);

  // Semakin ke kanan semakin gelap: Masuk -> Dicuci -> Selesai -> Diambil
  const dotColors = ["#ddfd96", "#a3e635", "#4d7c0f", "#111315"];

  return `
    <div class="dash-header-row">
      <div class="dash-title-group">
        <button class="pill-btn dark" data-route="baru" type="button">+ Order Baru</button>
      </div>
      <div class="dash-kpis">
        <div class="kpi-inline">
          <span class="kpi-num">${active.length}</span>
          <div class="kpi-meta">
            <span class="kpi-badge lime">↑ ${masuk}</span>
            <small>Total Order</small>
          </div>
        </div>
        <div class="kpi-inline">
          <span class="kpi-num">${siap}</span>
          <div class="kpi-meta">
            <span class="kpi-badge lime">↑ ${keluar}</span>
            <small>Siap Diambil</small>
          </div>
        </div>
        <div class="kpi-inline">
          <span class="kpi-num">${piutangOrders.length}</span>
          <div class="kpi-meta">
            <span class="kpi-badge coral">↓ ${proses}</span>
            <small>Blm Lunas</small>
          </div>
        </div>
      </div>
    </div>

    <div class="dash-layout">
      <div class="dash-main">
        ${
          D &&
          !(D.dn.f && D.dn.a && D.empSalaries.every((x) => x.done)) &&
          new Date().getDate() === state.settings.per_ed
            ? `
          <div class="dash-live-alert is-warn" id="dash-alert-tutup-buku" role="button" tabindex="0">
            <div class="dla-left">
              <span class="live-pulse-dot" aria-hidden="true"></span>
              <span class="dla-text">Hari ini tgl ${state.settings.per_ed}: waktunya <b>Tutup Buku</b> (gaji &amp; bagi hasil)</span>
            </div>
            <div class="dla-actions">
              <button class="btn sm" id="dla-open-tb" type="button">Tutup Buku</button>
            </div>
          </div>`
            : ""
        }
        ${
          pendingBookings.length > 0
            ? `
          <div class="dash-live-alert is-warn" id="dash-alert-booking" role="button" tabindex="0">
            <div class="dla-left">
              <span class="live-pulse-dot" aria-hidden="true"></span>
              <span class="dla-text"><b>${pendingBookings.length}</b> pesanan perlu konfirmasi</span>
            </div>
            <div class="dla-actions">
              <button class="btn sm" id="dla-open-notif" type="button">Konfirmasi (${pendingBookings.length})</button>
            </div>
          </div>`
            : ""
        }
        ${
          urgentOrders.length > 0
            ? `
          <div class="dash-live-alert ${lateCount > 0 ? "is-critical" : "is-warn"}" id="dash-alert-urgent" role="button" tabindex="0">
            <div class="dla-left">
              <span class="live-pulse-dot" aria-hidden="true"></span>
              <span class="dla-text">${
                lateCount > 0
                  ? `<b>${lateCount}</b> order telat deadline`
                  : `<b>${urgentOrders.length}</b> order mendekati deadline`
              }</span>
            </div>
            <div class="dla-actions">
              <button class="btn sec sm" id="dla-show-prio" type="button">Daftar Order (${urgentOrders.length})</button>
            </div>
          </div>`
            : ""
        }
        <div class="section-bar sec-orders">
          <div class="section-title-group">
            <h2>Cucian Terbaru</h2>
            <span class="count-underline">${previewEntries.length} Order</span>
          </div>
          <div class="pill-tabs">
            ${[
              ["Masuk", pendingBookings.length ? `Masuk (${pendingBookings.length} Baru)` : "Masuk"],
              ["Telat", urgentOrders.length ? `Telat (${urgentOrders.length})` : "Telat"],
              ["Dicuci", "Dicuci"],
              ["Selesai", "Selesai"],
              ["Semua", "Semua"],
            ]
      .map(
        ([f, lbl]) =>
          `<button type="button" class="pill-tab ${dashFilter === f ? "active" : ""
          }" data-dash-flt="${f}">${lbl}</button>`
      )
      .join("")}
          </div>
        </div>

        <div class="bento-4 grid-orders">
          ${topOrders.length
      ? topOrders
        .map((entry) => {
          if (entry.kind === "booking") {
            const b = entry.bk;
            const shoeText =
              b.items.length > 1
                ? `${b.items[0].sepatu} (+${b.items.length - 1})`
                : b.items[0]?.sepatu || "-";
            const payLbl =
              b.pay_choice === "later"
                ? "Bayar Nanti"
                : b.pay_choice === "dp"
                ? `DP ${rp(b.dp_amount)}`
                : "Lunas (Cek Bukti)";
            return `
                      <div class="bento-card lead-card ${b.pay_choice === "later" ? "" : "card-unconfirmed"}" data-booking-sheet="${esc(b.id)}" role="button" tabindex="0">
                        <div class="lead-top">
                          <img class="avatar-img" src="/icons/avatar-default.webp" alt="${esc(b.nama)}">
                          <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
                        </div>
                        <div class="lead-name">${esc(b.nama)}</div>
                        <div class="lead-sub">${esc(shoeText)}</div>
                        <div class="lead-foot">
                          <div class="lead-tags">
                            <span class="status-badge badge-unconfirmed">Belum Konfirmasi</span>
                            <span class="pay-badge ${b.pay_choice === "full" ? "paid" : b.pay_choice === "dp" ? "dp" : "unpaid"}">${payLbl}</span>
                          </div>
                          <div class="status-dots" title="Menunggu Konfirmasi Admin">
                            <i style="background:#f59e0b"></i>
                            <i style="background:#e5e7eb"></i>
                            <i style="background:#e5e7eb"></i>
                            <i style="background:#e5e7eb"></i>
                          </div>
                        </div>
                      </div>
                    `;
          }

          const o = entry.ord;
          const s = orderSisa(o);
          const b = orderDibayar(o);
          const stepIdx = Math.max(
            0,
            ORDER_FLOW.indexOf(o.status as (typeof ORDER_FLOW)[number])
          );
          const stClass = `st-${o.status.toLowerCase()}`;
          const stText = o.status;
          const payClass = s <= 0 ? "paid" : b > 0 ? "dp" : "unpaid";
          const payLabel =
            s <= 0
              ? "Lunas"
              : b > 0
                ? `DP · Sisa ${rp(s)}`
                : `Belum Bayar`;

          const itemsList = o.items && o.items.length ? o.items : null;
          const shoeText =
            itemsList && itemsList.length > 1
              ? `${itemsList[0].sepatu} (+${itemsList.length - 1})`
              : o.sepatu;

          const urg = orderUrgency(o, state.services);
          const urgCardCls =
            urg.level === "overdue" || urg.level === "danger" || urg.level === "warn"
              ? `card-urgent-${urg.level}`
              : "";

          return `
                      <div class="bento-card lead-card ${urgCardCls}" data-order-sheet="${esc(o.id)}" role="button" tabindex="0">
                        <div class="lead-top">
                          <img class="avatar-img" src="/icons/avatar-default.webp" alt="${esc(o.nama)}">
                          <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
                        </div>
                        <div class="lead-name">${esc(o.nama)}</div>
                        <div class="lead-sub">${esc(shoeText)}</div>
                        <div class="lead-foot">
                          <div class="lead-tags">
                            <span class="status-badge ${stClass}">${esc(stText)}</span>
                            <span class="pay-badge ${payClass}">${payLabel}</span>
                            ${urg.label ? `<span class="dl-badge dl-${urg.level}">${esc(urg.label)}</span>` : ""}
                          </div>
                          <div class="status-dots" title="Progres ${esc(o.status)}">
                            ${ORDER_FLOW.map(
            (_, i) =>
              `<i style="background:${i <= stepIdx ? dotColors[i] : "#e5e7eb"
              }"></i>`
          ).join("")}
                          </div>
                        </div>
                      </div>
                    `;
        })
        .join("")
      : `<div class="bento-card empty-bento">
                  <span class="muted">Belum ada cucian di filter "${esc(dashFilter)}".</span>
                  <button class="btn sm" data-route="baru" type="button">+ Order Baru</button>
                </div>`
    }
        </div>

        <div class="section-bar sec-finance" style="margin-top:14px">
          <div class="section-title-group">
            <h2>Ringkasan Keuangan</h2>
            ${
              periods.length > 1
                ? `<select id="dash-period-select" aria-label="Pilih periode ringkasan keuangan" style="width:auto;min-width:0;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--border);background:var(--surface);color:var(--ink)">
                    ${periods
                      .map(
                        (p, idx) =>
                          `<option value="${idx}"${idx === safePeriodIdx ? " selected" : ""}>${idx === 0 ? "Berjalan: " : ""}${dmy(p.a)} – ${dmy(p.b)}</option>`
                      )
                      .join("")}
                  </select>`
                : `<span class="count-underline">${p0 ? `1 Bulan · ${dmy(p0.a)} – ${dmy(p0.b)}` : "Periode 1 Bulan"}</span>`
            }
          </div>
          <div class="pill-tabs">
            <button class="pill-tab active" data-route="lap" type="button">Buka Laporan</button>
            <button class="pill-tab" data-route="expenses" type="button">Pengeluaran</button>
          </div>
        </div>

        <div class="bento-3 grid-finance">
          <div class="bento-card lime-card">
            <div class="task-head">
              <span class="soft-chip dark-ink">Omzet Periode</span>
              <button class="circle-icon-sm" data-route="lap" type="button" aria-label="Buka laporan">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(uangPeriode)}</div>
            <div class="task-sub">Laba Bersih: <b class="mono">${rp(labaBersihPeriode)}</b></div>
            <div class="task-foot">
              <span class="pill-status-tag">Blm Dibayar: ${rp(D ? D.piut : 0)}</span>
              <button class="circle-action-dark" data-route="lap" type="button" aria-label="Lihat detail">${icons.lap()}</button>
            </div>
          </div>

          <div class="bento-card">
            <div class="task-head">
              <span class="soft-chip">Uang Cash</span>
              <button class="circle-icon-sm" id="btn-cek-cash" data-uang-cash="${uangCash}" type="button" title="Cek fisik uang cash di laci" aria-label="Cek fisik uang cash">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(uangCash)}</div>
            <div class="task-sub">Masuk Tunai: <b class="mono">${rp(cashIn)}</b></div>
            <div class="task-foot">
              <span class="pill-status-tag">TF & QRIS: ${rp(nonCashIn)}</span>
              <button class="btn sec xs" id="btn-cek-cash-pill" data-uang-cash="${uangCash}" type="button">Cek Fisik</button>
            </div>
          </div>

          <div class="bento-card">
            <div class="task-head">
              <span class="soft-chip">Pengeluaran</span>
              <button class="circle-icon-sm" data-route="expenses" type="button" aria-label="Kelola pengeluaran">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(D ? D.expTot : expMonth)}</div>
            <div class="task-sub">${
              pendingReimburse > 0
                ? `Belum Diganti: <b class="mono">${rp(pendingReimburse)}</b>`
                : "Semua talangan diganti"
            }</div>
            <div class="task-foot">
              <span class="pill-status-tag">Catat Biaya</span>
              <button class="circle-action-dark" data-route="expenses" type="button" aria-label="Tambah pengeluaran">${icons.expenses()}</button>
            </div>
          </div>
        </div>

        <div class="section-bar sec-analytics" style="margin-top:14px">
          <div class="section-title-group">
            <h2>Analitik &amp; Tren</h2>
            <span class="count-underline">Real-time</span>
          </div>
          <div class="pill-tabs mobile-chart-toggle">
            <button type="button" class="pill-tab ${mobileChartTab === "trend" ? "active" : ""
    }" data-mchart="trend">Line Chart</button>
            <button type="button" class="pill-tab ${mobileChartTab === "pie" ? "active" : ""
    }" data-mchart="pie">Pie Chart</button>
          </div>
        </div>

        <div class="bento-2 grid-analytics" data-mchart-active="${mobileChartTab}">
          ${renderTrendChart(state.orders, trendRange)}
          ${renderServicePieChart(state.orders)}
        </div>
      </div>

      <aside class="dash-dark-panel">
        <div class="dp-head">
          <h3>Aksi Cepat</h3>
          <button class="dp-circle-btn" data-route="settings" type="button" aria-label="Pengaturan Master">${icons.settings()}</button>
        </div>

        <div class="dp-block">
          <div class="dp-label">Aktivitas Hari Ini (${tglShort(new Date().toISOString())})</div>
          <div class="dp-row"><span>Cucian Masuk</span><b class="mono">${masuk}</b></div>
          <div class="dp-row"><span>Sedang Dicuci</span><b class="mono">${proses}</b></div>
          <div class="dp-row"><span>Siap Diambil</span><b class="mono">${siap}</b></div>
          <div class="dp-row"><span>Omzet Hari Ini</span><b class="mono">${rp(uangHariIni)}</b></div>
        </div>

        <div class="dp-block">
          <div class="dp-label">Keuangan Cepat</div>
          <div class="dp-row"><span>Talangan Blm Diganti</span><b class="mono">${rp(pendingReimburse)}</b></div>
          <div class="dp-row"><span>Cicilan Aktif</span><b class="mono">${activeCicCount}</b></div>
          <div class="dp-row"><span>Kas CSC</span><b class="mono">${state.settings.bagi_kas ?? 0}%</b></div>
        </div>

        <div class="dp-block">
          <div class="dp-label">Akses Cepat</div>
          <div class="dp-actions">
            <button class="dp-pill-btn lime" data-route="baru" type="button">+ Order Baru</button>
            <button class="dp-pill-btn" id="dp-go-exp" type="button">Catat Pengeluaran</button>
            <button class="dp-pill-btn" id="dp-go-per" type="button">Laporan Periode</button>
            <button class="dp-pill-btn" id="dp-go-hpp" type="button">HPP Treatment</button>
          </div>
        </div>
      </aside>
    </div>
  `;
}

export function bindDashboard(
  go: (r: RouteId, keepSubTab?: boolean) => void,
  rerender: () => void
): void {
  document.querySelectorAll<HTMLElement>("#view-root [data-route]").forEach((el) => {
    el.onclick = () => go(el.dataset.route as RouteId);
  });

  const alertBooking = document.getElementById("dash-alert-booking");
  const alertTutupBuku = document.getElementById("dash-alert-tutup-buku");
  if (alertTutupBuku) {
    alertTutupBuku.onclick = () => {
      setReportTab("per");
      go("lap", true);
    };
  }
  if (alertBooking) {
    alertBooking.onclick = (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      showAdminNotificationsModal(go);
    };
    alertBooking.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        showAdminNotificationsModal(go);
      }
    };
  }

  const alertUrgent = document.getElementById("dash-alert-urgent");
  if (alertUrgent) {
    const goPrio = () => {
      openPriorityOrderList();
      go("list");
    };
    alertUrgent.onclick = (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      goPrio();
    };
    alertUrgent.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        goPrio();
      }
    };
  }

  const openNotifBtn = document.getElementById("dla-open-notif");
  if (openNotifBtn) {
    openNotifBtn.onclick = (e) => {
      e.stopPropagation();
      showAdminNotificationsModal(go);
    };
  }

  const showPrioBtn = document.getElementById("dla-show-prio");
  if (showPrioBtn) {
    showPrioBtn.onclick = (e) => {
      e.stopPropagation();
      openPriorityOrderList();
      go("list");
    };
  }

  const openBookingFloatingSheet = (bookingId: string) => {
    const bk = state.bookings.find((x) => x.id === bookingId);
    if (!bk) return;
    const existing = document.getElementById("dash-order-overlay");
    if (existing) existing.remove();

    const payCls =
      bk.pay_choice === "full" ? "paid" : bk.pay_choice === "dp" ? "dp" : "unpaid";
    const payLbl =
      bk.pay_choice === "later"
        ? "Bayar Nanti"
        : bk.pay_choice === "dp"
        ? `DP ${rp(bk.dp_amount)}`
        : `Lunas ${rp(bk.harga)}`;

    const ov = document.createElement("div");
    ov.id = "dash-order-overlay";
    ov.className = "dash-order-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.innerHTML = `
      <div class="dash-order-card-wrap">
        <div style="display:flex;justify-content:flex-end;margin-bottom:8px">
          <button class="dp-circle-btn" id="dbs-close" type="button" aria-label="Tutup detail pesanan" style="background:var(--dark-card);color:#fff">
            ${icons.close()}
          </button>
        </div>
        <div class="card order-card ${bk.pay_choice === "later" ? "" : "card-unconfirmed"}">
          <div class="order-top">
            <div>
              <div class="order-title">
                <strong>${esc(bk.nama)}</strong>
                <span class="mono tag-code">${esc(bk.kode)}</span>
                ${bk.drop_point ? `<span class="dl-badge dl-new">Drop: ${esc(bk.drop_point)}</span>` : ""}
              </div>
              <div class="muted" style="font-size:12.5px;margin-top:2px">WA: ${esc(bk.wa)} · ${esc(bk.alamat)}</div>
              ${bk.cat ? `<div class="muted">Catatan: ${esc(bk.cat)}</div>` : ""}
            </div>
            <span class="status-badge badge-unconfirmed">Belum Konfirmasi</span>
          </div>

          <div style="margin:10px 0;padding:8px 10px;border-radius:10px;background:var(--bg-soft, rgba(0,0,0,0.03));font-size:12.5px">
            ${(() => {
              const bagOpts = getBagCategoryOptions();
              const defBag = bagOpts[1] || bagOpts[0];
              return bk.items
                .map((it, idx) => {
                  const isBag = it.layanan.toLowerCase().includes("cuci tas");
                  const initH = isBag && it.harga <= 0 ? defBag.harga : it.harga;
                  return `
              <div style="padding:4px 0">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <span>${idx + 1}. <strong>${esc(it.sepatu)}</strong> · ${esc(it.layanan)}</span>
                  <span class="mono" id="dbs-item-price-${idx}">${
                    initH > 0
                      ? rp(initH)
                      : it.layanan.toLowerCase().includes("unyellow") ||
                        it.layanan.toLowerCase().includes("reglue")
                      ? "Harga Khusus"
                      : "Konsultasi"
                  }</span>
                </div>
                ${
                  isBag
                    ? `<div style="margin-top:6px">
                        <label for="dbs-bag-${idx}" style="margin:0 0 3px;font-size:11px">Pilih Kategori Tas (M / L / XL) *</label>
                        <select id="dbs-bag-${idx}" data-dbs-bag="${idx}">
                          ${bagOpts
                            .map(
                              (b, bi) =>
                                `<option value="${esc(b.nama)}|${b.harga}" ${
                                  bi === 1 ? "selected" : ""
                                }>${esc(b.nama)} (${rp(b.harga)})</option>`
                            )
                            .join("")}
                        </select>
                      </div>`
                    : ""
                }
              </div>`;
                })
                .join("");
            })()}
          </div>

          ${
            bk.bukti_tf || bk.foto_sepatu
              ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">
                  ${
                    bk.bukti_tf
                      ? `<div><div class="muted" style="font-size:10.5px;margin-bottom:3px">Bukti TF</div><img src="${bk.bukti_tf}" alt="Bukti TF ${esc(bk.kode)}" class="dbs-zoom-img" style="max-height:140px;width:auto;border-radius:8px;border:1px solid var(--border-subtle);cursor:pointer" title="Klik untuk perbesar"></div>`
                      : ""
                  }
                  ${
                    bk.foto_sepatu
                      ? `<div><div class="muted" style="font-size:10.5px;margin-bottom:3px">Foto Barang</div><img src="${bk.foto_sepatu}" alt="Foto Barang ${esc(bk.kode)}" class="dbs-zoom-img" style="max-height:140px;width:auto;border-radius:8px;border:1px solid var(--border-subtle);cursor:pointer" title="Klik untuk perbesar"></div>`
                      : ""
                  }
                </div>`
              : ""
          }

          <div class="order-meta">
            Masuk ${tglShort(bk.created_at)} · Total <span class="mono" id="dbs-total-lbl">${rp(bk.harga)}</span> ·
            <span class="pay-badge ${payCls}">${payLbl}</span>
          </div>

          <div class="acts">
            <button class="btn sm" id="dbs-acc" type="button">Terima &amp; Buat Order</button>
            <button class="btn danger sm" id="dbs-rej" type="button">Tolak</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add("open"));

    const closeSheet = () => {
      ov.classList.remove("open");
      window.setTimeout(() => ov.remove(), 200);
    };

    document.getElementById("dbs-close")!.onclick = closeSheet;
    ov.onclick = (e) => {
      if (e.target === ov) closeSheet();
    };

    ov.querySelectorAll<HTMLImageElement>(".dbs-zoom-img").forEach((img) => {
      img.onclick = () => {
        openModal(
          `
          <h3>Lampiran · ${esc(bk.kode)}</h3>
          <img src="${img.src}" alt="${esc(img.alt)}" style="width:100%;max-height:70vh;object-fit:contain;border-radius:10px">
          <div class="acts" style="margin-top:12px;justify-content:flex-end">
            <button class="btn sec sm" id="dbs-zm-close" type="button">Tutup</button>
          </div>
        `,
          "540px"
        );
        document.getElementById("dbs-zm-close")!.onclick = closeModal;
      };
    });

    const computeSheetItems = () =>
      bk.items.map((it, idx) => {
        const bagSel = ov.querySelector<HTMLSelectElement>(`#dbs-bag-${idx}`);
        if (bagSel) {
          const [lay, pStr] = bagSel.value.split("|");
          return { ...it, layanan: lay || it.layanan, harga: Number(pStr) || 0 };
        }
        return it;
      });

    const syncSheetTotals = () => {
      const nextItems = computeSheetItems();
      nextItems.forEach((it, idx) => {
        const pEl = ov.querySelector(`#dbs-item-price-${idx}`);
        if (pEl && it.harga > 0) pEl.textContent = rp(it.harga);
      });
      const totEl = ov.querySelector("#dbs-total-lbl");
      if (totEl) totEl.textContent = rp(nextItems.reduce((a, x) => a + x.harga, 0));
    };

    ov.querySelectorAll<HTMLSelectElement>("[data-dbs-bag]").forEach((sel) => {
      sel.onchange = syncSheetTotals;
    });
    syncSheetTotals();

    document.getElementById("dbs-acc")!.onclick = async () => {
      const btn = document.getElementById("dbs-acc") as HTMLButtonElement;
      const finalItems = computeSheetItems();
      const hasOtherUnpriced = finalItems.some((it) => {
        const low = it.layanan.toLowerCase();
        const isSpecialDeferred = low.includes("unyellow") || low.includes("reglue");
        return !isSpecialDeferred && it.harga <= 0;
      });
      if (hasOtherUnpriced && bookingNeedsAdminConfirmInput(bk)) {
        closeSheet();
        showPriceConfirmModal(bk, go);
        return;
      }
      btn.disabled = true;
      btn.textContent = "Memproses...";
      try {
        const hasBagOverride = ov.querySelector("[data-dbs-bag]") !== null;
        const createdOrder = await approveBooking(
          bk.id,
          hasBagOverride ? finalItems : undefined
        );
        closeSheet();
        toast(`Pesanan ${createdOrder.kode} diterima & masuk Dicuci`);
        await showApprovedNotaAndWaModal(createdOrder);
      } catch (err) {
        toast(err instanceof Error ? err.message : "Gagal menerima pesanan");
        btn.disabled = false;
        btn.textContent = "Terima & Buat Order";
      }
    };

    document.getElementById("dbs-rej")!.onclick = () => {
      closeSheet();
      promptRejectBookingModal(bk.id, bk.nama, bk.kode);
    };
  };

  document.querySelectorAll<HTMLElement>("[data-booking-sheet]").forEach((el) => {
    const openIt = () => openBookingFloatingSheet(el.dataset.bookingSheet || "");
    el.onclick = openIt;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openIt();
      }
    };
  });

  const openOrderFloatingSheet = (orderId: string) => {
    const o = state.orders.find((x) => x.id === orderId);
    if (!o) return;
    const existing = document.getElementById("dash-order-overlay");
    if (existing) existing.remove();

    const ov = document.createElement("div");
    ov.id = "dash-order-overlay";
    ov.className = "dash-order-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.innerHTML = `
      <div class="dash-order-card-wrap">
        <div style="display:flex;justify-content:flex-end;margin-bottom:8px">
          <button class="dp-circle-btn" id="dos-close" type="button" aria-label="Tutup detail order" style="background:var(--dark-card);color:#fff">
            ${icons.close()}
          </button>
        </div>
        ${renderOrderCard(o)}
        <div style="display:flex;justify-content:center;margin-top:12px">
          <button class="btn" id="dos-open-filtered" type="button" style="background:var(--lime);color:#111315;border:1.5px solid #111315;font-weight:700">
            Buka Daftar ${esc(dashFilter)} →
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add("open"));

    const closeSheet = () => {
      ov.classList.remove("open");
      window.setTimeout(() => ov.remove(), 200);
    };

    document.getElementById("dos-close")!.onclick = closeSheet;
    ov.onclick = (e) => {
      if (e.target === ov) closeSheet();
    };
    document.getElementById("dos-open-filtered")!.onclick = () => {
      closeSheet();
      openOrderListWithFilter(dashFilter);
      go("list");
    };
    bindOrderCardActions(ov, closeSheet);
  };

  document.querySelectorAll<HTMLElement>("[data-order-sheet]").forEach((el) => {
    const openIt = () => openOrderFloatingSheet(el.dataset.orderSheet || "");
    el.onclick = openIt;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openIt();
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-dash-flt]").forEach((btn) => {
    btn.onclick = () => {
      dashFilter = btn.dataset.dashFlt || "Masuk";
      rerender();
    };
  });

  document.getElementById("dp-go-exp")?.addEventListener("click", () => {
    setExpenseTab("harian");
    go("expenses");
  });

  document.getElementById("dp-go-per")?.addEventListener("click", () => {
    setReportTab("per");
    go("lap", true);
  });

  document.getElementById("dp-go-hpp")?.addEventListener("click", () => {
    setExpenseTab("hpp");
    go("expenses");
  });

  const openCashCheckModal = (expectedCash: number) => {
    openModal(
      `
      <h3>CEK FISIK UANG CASH</h3>
      <p class="muted" style="font-size:12.5px;margin:4px 0 12px">
        Cocokkan uang tunai fisik di laci kasir dengan catatan sistem periode ini.
      </p>
      <div class="extra-item-box" style="margin:0 0 12px;padding:10px 12px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="muted">Uang Cash (Sistem)</span>
          <strong class="mono">${rp(expectedCash)}</strong>
        </div>
      </div>
      <label for="cc-fisik">Uang Tunai Fisik di Tangan (IDR)</label>
      <input id="cc-fisik" class="mono" inputmode="numeric" value="${rp(Math.max(0, expectedCash))}">
      <div id="cc-res" style="margin-top:10px;font-size:13px;font-weight:700"></div>
      <div class="acts" style="margin-top:16px">
        <button class="btn sec" id="cc-close" type="button">TUTUP</button>
      </div>
    `,
      "440px"
    );
    const inp = document.getElementById("cc-fisik") as HTMLInputElement;
    const res = document.getElementById("cc-res")!;
    const sync = () => {
      const fisik = parseNum(inp.value);
      const diff = fisik - expectedCash;
      if (diff === 0) {
        res.style.color = "#15803d";
        res.textContent = "Cocok ✓ (Selisih Rp0)";
      } else if (diff > 0) {
        res.style.color = "#b45309";
        res.textContent = `Lebih ${rp(diff)} dibanding catatan sistem`;
      } else {
        res.style.color = "var(--coral-ink)";
        res.textContent = `Kurang ${rp(Math.abs(diff))} dibanding catatan sistem`;
      }
    };
    inp.oninput = () => {
      fmtRupiahInput(inp);
      sync();
    };
    inp.onfocus = () => inp.select();
    sync();
    document.getElementById("cc-close")!.onclick = closeModal;
  };

  ["btn-cek-cash", "btn-cek-cash-pill"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.onclick = () => openCashCheckModal(Number(el.dataset.uangCash) || 0);
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-mchart]").forEach((btn) => {
    btn.onclick = () => {
      mobileChartTab = btn.dataset.mchart as "trend" | "pie";
      rerender();
    };
  });

  const dashPeriodSelect = document.getElementById("dash-period-select") as HTMLSelectElement | null;
  if (dashPeriodSelect) {
    dashPeriodSelect.onchange = () => {
      dashPeriodIdx = Number(dashPeriodSelect.value) || 0;
      rerender();
    };
  }

  bindCharts((nextRange) => {
    trendRange = nextRange;
    rerender();
  });
}
