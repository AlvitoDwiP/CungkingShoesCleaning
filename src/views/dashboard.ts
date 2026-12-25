import { state } from "../store";
import type { RouteId } from "../types";
import { icons } from "../ui/icons";
import {
  bindCharts,
  renderServicePieChart,
  renderTrendChart,
  type TrendRange,
} from "../utils/charts";
import { buildPeriods, ORDER_FLOW, orderDibayar, orderSisa, orderUrgency } from "../utils/calc";
import { dmy, esc, rp, tglShort, ymd } from "../utils/format";
import { setReportTab } from "./reports";
import { setMasterTab } from "./settings";

let dashFilter = "Aktif";
let trendRange: TrendRange = "7d";
let mobileChartTab: "trend" | "pie" = "trend";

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

  const p0 = buildPeriods(active, state.settings.per_sd, state.settings.per_ed)[0];
  const uangPeriode = p0
    ? active
      .flatMap((o) => o.payments || [])
      .filter((p) => {
        const dt = new Date(p.tgl);
        return dt >= p0.a && dt <= p0.b;
      })
      .reduce((a, p) => a + p.jml, 0)
    : 0;

  const piutangOrders = active.filter((o) => orderSisa(o) > 0);
  const piutang = piutangOrders.reduce((a, o) => a + Math.max(0, orderSisa(o)), 0);

  const expMonth = state.expenses
    .filter((e) => e.tanggal.startsWith(thisMonth))
    .reduce((a, e) => a + e.jumlah, 0);

  const urgentOrders = active.filter((o) => {
    const lv = orderUrgency(o, state.services).level;
    return lv === "overdue" || lv === "danger" || lv === "warn";
  });

  let previewOrders = active.slice().sort((a, b) => {
    const pa = orderUrgency(a, state.services).priority;
    const pb = orderUrgency(b, state.services).priority;
    if (pa !== pb) return pa - pb;
    return b.masuk.localeCompare(a.masuk);
  });
  if (dashFilter === "Prioritas") {
    previewOrders = previewOrders.filter((o) => {
      const lv = orderUrgency(o, state.services).level;
      return lv === "overdue" || lv === "danger" || lv === "warn";
    });
  } else if (dashFilter === "Aktif") {
    previewOrders = previewOrders.filter((o) => o.status !== "Diambil");
  } else if (dashFilter !== "Semua") {
    previewOrders = previewOrders.filter((o) => o.status === dashFilter);
  }
  const topOrders = previewOrders.slice(0, 4);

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
        <div class="section-bar sec-orders">
          <div class="section-title-group">
            <h2>Cucian Terbaru</h2>
            <span class="count-underline">${previewOrders.length} Order</span>
          </div>
          <div class="pill-tabs">
            ${[
              ["Aktif", "Aktif"],
              ["Prioritas", urgentOrders.length ? `Prioritas (${urgentOrders.length})` : "Prioritas"],
              ["Masuk", "Masuk"],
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
        .map((o) => {
          const s = orderSisa(o);
          const b = orderDibayar(o);
          const stepIdx = Math.max(
            0,
            ORDER_FLOW.indexOf(o.status as (typeof ORDER_FLOW)[number])
          );
          const stClass = `st-${o.status.toLowerCase()}`;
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
                      <div class="bento-card lead-card ${urgCardCls}" data-route="list" role="button" tabindex="0">
                        <div class="lead-top">
                          <img class="avatar-img" src="/icons/avatar-default.png" alt="${esc(o.nama)}">
                          <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
                        </div>
                        <div class="lead-name">${esc(o.nama)}</div>
                        <div class="lead-sub">${esc(shoeText)}</div>
                        <div class="lead-foot">
                          <div class="lead-tags">
                            <span class="status-badge ${stClass}">${esc(o.status)}</span>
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
            <span class="count-underline">${p0 ? `${dmy(p0.a)} – ${dmy(p0.b)}` : "Periode"}</span>
          </div>
          <div class="pill-tabs">
            <button class="pill-tab active" data-route="lap" type="button">Buka Laporan</button>
            <button class="pill-tab" data-route="expenses" type="button">Pengeluaran</button>
          </div>
        </div>

        <div class="bento-3 grid-finance">
          <div class="bento-card lime-card">
            <div class="task-head">
              <span class="soft-chip dark-ink">Periode</span>
              <button class="circle-icon-sm" data-route="lap" type="button" aria-label="Buka laporan">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(uangPeriode)}</div>
            <div class="task-sub">Hari ini: <b class="mono">${rp(uangHariIni)}</b></div>
            <div class="task-foot">
              <span class="pill-status-tag">Omzet Diterima</span>
              <button class="circle-action-dark" data-route="lap" type="button" aria-label="Lihat detail">${icons.lap()}</button>
            </div>
          </div>

          <div class="bento-card">
            <div class="task-head">
              <span class="soft-chip">Blm Lunas</span>
              <button class="circle-icon-sm" data-route="list" type="button" aria-label="Lihat order belum lunas">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(piutang)}</div>
            <div class="task-sub">${piutangOrders.length} order</div>
            <div class="task-foot">
              <span class="pill-status-tag">${piutang > 0 ? "Perlu Tagih" : "Semua Lunas"}</span>
              <button class="circle-action-dark" data-route="list" type="button" aria-label="Buka daftar">${icons.list()}</button>
            </div>
          </div>

          <div class="bento-card">
            <div class="task-head">
              <span class="soft-chip">Pengeluaran</span>
              <button class="circle-icon-sm" data-route="expenses" type="button" aria-label="Kelola pengeluaran">${icons.arrowUpRight()}</button>
            </div>
            <div class="task-big mono">${rp(expMonth)}</div>
            <div class="task-sub">Total bulan ini</div>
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
          <div class="dp-row"><span>Sedang Dikerjakan</span><b class="mono">${proses}</b></div>
          <div class="dp-row"><span>Siap Diambil</span><b class="mono">${siap}</b></div>
          <div class="dp-row"><span>Diambil Hari Ini</span><b class="mono">${keluar}</b></div>
        </div>

        <div class="dp-block">
          <div class="dp-label">Pengaturan Aktif</div>
          <div class="dp-row"><span>Payroll</span><b class="mono">Tgl ${state.settings.per_sd}–${state.settings.per_ed}</b></div>
          <div class="dp-row"><span>Bagi Hasil</span><b class="mono">${state.settings.bagi_f}/${100 - state.settings.bagi_f}%</b></div>
        </div>

        <div class="dp-block">
          <div class="dp-label">Akses Cepat</div>
          <div class="dp-actions">
            <button class="dp-pill-btn lime" data-route="baru" type="button">+ Order Baru</button>
            <button class="dp-pill-btn" id="dp-go-services" type="button">Tipe Cuci &amp; Harga</button>
            <button class="dp-pill-btn" id="dp-go-harian" type="button">Laporan Harian</button>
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

  document.querySelectorAll<HTMLButtonElement>("[data-dash-flt]").forEach((btn) => {
    btn.onclick = () => {
      dashFilter = btn.dataset.dashFlt || "Aktif";
      rerender();
    };
  });

  const goSvc = document.getElementById("dp-go-services");
  if (goSvc) {
    goSvc.onclick = () => {
      setMasterTab("services");
      go("settings", true);
    };
  }

  const goHarian = document.getElementById("dp-go-harian");
  if (goHarian) {
    goHarian.onclick = () => {
      setReportTab("harian");
      go("lap", true);
    };
  }

  document.querySelectorAll<HTMLButtonElement>("[data-mchart]").forEach((btn) => {
    btn.onclick = () => {
      mobileChartTab = btn.dataset.mchart as "trend" | "pie";
      rerender();
    };
  });

  bindCharts((nextRange) => {
    trendRange = nextRange;
    rerender();
  });
}
