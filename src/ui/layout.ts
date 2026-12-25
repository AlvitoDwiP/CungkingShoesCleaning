import { state } from "../store";
import type { RouteId } from "../types";
import { rp, tglShort, ymd } from "../utils/format";
import { getReportTab } from "../views/reports";
import { getMasterTab } from "../views/settings";
import { icons } from "./icons";

export interface NavItem {
  id: RouteId;
  label: string;
  icon: () => string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "dash", label: "Beranda", icon: icons.dash },
  { id: "baru", label: "Order Baru", icon: icons.baru },
  { id: "list", label: "Daftar Order", icon: icons.list },
  { id: "expenses", label: "Pengeluaran", icon: icons.expenses },
  { id: "lap", label: "Laporan", icon: icons.lap },
  { id: "settings", label: "Master", icon: icons.settings },
];

export function renderShell(
  route: RouteId,
  _sidebarExpanded: boolean,
  _mobileOpen: boolean,
  userEmail: string,
  contentHtml: string
): string {
  const isDark = document.documentElement.dataset.theme === "dark";
  const today = ymd(new Date());
  const active = state.orders.filter((o) => o.status !== "Dibatalkan");
  const uangHariIni = active
    .flatMap((o) => o.payments || [])
    .filter((p) => ymd(new Date(p.tgl)) === today)
    .reduce((a, p) => a + p.jml, 0);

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

  return `
    <div class="shell">
      <header class="topbar">
        <div class="tb-left" data-route="dash" role="button" tabindex="0">
          <img class="brand-ic" src="/icons/logo-icon.png" alt="Cungking.Shoescleaning">
          <div class="brand-name">
            <strong>cungkingShoesCleaning</strong>
            <span>Dashboard</span>
          </div>
        </div>

        <nav class="top-navbar" aria-label="Navigasi Utama">
          ${NAV_ITEMS.map(
            (item) => `
            <button
              type="button"
              class="nav-pill ${route === item.id ? "active" : ""}"
              data-route="${item.id}"
              aria-current="${route === item.id ? "page" : "false"}"
            >
              <span class="nav-ic">${item.icon()}</span>
              <span>${item.label}</span>
            </button>
          `
          ).join("")}
        </nav>

        <div class="tb-right">
          <div class="tb-lime-chip" data-route="lap" role="button" tabindex="0" title="Omzet Hari Ini">
            <span>Hari Ini</span>
            <b class="mono">${rp(uangHariIni)}</b>
          </div>
          <button
            class="circle-btn"
            id="btn-theme-top"
            type="button"
            aria-label="${isDark ? "Mode Terang" : "Mode Gelap"}"
            title="${isDark ? "Mode Terang" : "Mode Gelap"}"
          >
            ${isDark ? icons.sun() : icons.moon()}
          </button>
          <div class="admin-menu-wrap">
            <button
              class="admin-avatar-btn"
              id="btn-admin-menu"
              type="button"
              aria-label="Menu Admin (${userEmail})"
              aria-expanded="false"
            >
              <img
                class="top-avatar"
                src="/icons/avatar-admin.png"
                alt="Admin (${userEmail})"
              >
            </button>
            <div class="admin-bubble" id="admin-bubble" role="menu">
              <div class="ab-user">${userEmail}</div>
              <button class="btn danger sm full" id="btn-logout-top" type="button" role="menuitem">
                ${icons.logout()}
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main class="content" id="view-root">
        ${
          route !== "dash"
            ? (() => {
                const mTab = getMasterTab();
                const isSubPage =
                  (route === "lap" && Boolean(getReportTab())) ||
                  (route === "settings" && Boolean(mTab));
                const navScope =
                  route === "baru" ||
                  route === "expenses" ||
                  (route === "settings" && (mTab === "payroll" || mTab === "import"))
                    ? "nav-narrow"
                    : route === "list" || route === "lap" || route === "settings"
                    ? "nav-medium"
                    : "";
                return `<div class="page-nav-bar ${navScope}">
                  ${
                    isSubPage
                      ? `<button class="btn sec sm" id="btn-nav-back" type="button">← Kembali</button>
                         <button class="btn sec sm" data-route="dash" type="button">${icons.dash()}<span>Dashboard</span></button>`
                      : `<button class="btn sec sm" data-route="dash" type="button">← Kembali ke Dashboard</button>`
                  }
                </div>`;
              })()
            : ""
        }
        ${contentHtml}
      </main>

      <!-- Floating Right-Thumb Stack: Scroll to Top + Ringkasan (Dashboard only) -->
      <div class="fab-stack">
        <button
          class="fab-scroll-top"
          id="btn-scroll-top"
          type="button"
          aria-label="Gulir ke atas"
          title="Kembali ke atas"
        >
          ${icons.arrowUp()}
        </button>
        ${
          route === "dash"
            ? `<button
                class="fab-summary"
                id="btn-fab-summary"
                type="button"
                aria-label="Buka Aksi Cepat"
              >
                ${icons.summary()}
                <span>Aksi Cepat</span>
              </button>`
            : ""
        }
      </div>

      <!-- Mobile Blurred Floating Aksi Cepat Overlay -->
      <div class="summary-overlay" id="summary-overlay" role="dialog" aria-modal="true" aria-label="Aksi Cepat">
        <div class="summary-sheet">
          <div class="dp-head">
            <h3>Aksi Cepat</h3>
            <button class="dp-circle-btn" id="summary-close" type="button" aria-label="Tutup aksi cepat">
              ${icons.close()}
            </button>
          </div>
          <div class="dp-block">
            <div class="dp-label">Aktivitas Hari Ini (${tglShort(new Date().toISOString())})</div>
            <div class="dp-row"><span>Cucian Masuk</span><b class="mono">${masuk}</b></div>
            <div class="dp-row"><span>Sedang Dikerjakan</span><b class="mono">${proses}</b></div>
            <div class="dp-row"><span>Siap Diambil</span><b class="mono">${siap}</b></div>
            <div class="dp-row"><span>Diambil Hari Ini</span><b class="mono">${keluar}</b></div>
            <div class="dp-row"><span>Omzet Hari Ini</span><b class="mono">${rp(uangHariIni)}</b></div>
          </div>
          <div class="dp-block">
            <div class="dp-label">Pengaturan Aktif</div>
            <div class="dp-row"><span>Payroll</span><b class="mono">Tgl ${state.settings.per_sd}–${state.settings.per_ed}</b></div>
            <div class="dp-row"><span>Bagi Hasil</span><b class="mono">${state.settings.bagi_f}/${100 - state.settings.bagi_f}%</b></div>
          </div>
          <div class="dp-block">
            <div class="dp-label">Akses Cepat</div>
            <div class="dp-actions">
              <button class="dp-pill-btn lime" data-summary-action="expenses" type="button">Pengeluaran Riil</button>
              <button class="dp-pill-btn" data-summary-action="services" type="button">Tipe Cuci &amp; Harga</button>
              <button class="dp-pill-btn" data-summary-action="harian" type="button">Laporan Harian</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Mobile Bottom Navigation Bar -->
      <nav class="mobile-bottom-nav" aria-label="Navigasi Mobile">
        <button type="button" class="mb-item ${route === "dash" ? "active" : ""}" data-route="dash" aria-label="Beranda">
          ${icons.dash()}
        </button>
        <button type="button" class="mb-item ${route === "list" ? "active" : ""}" data-route="list" aria-label="Daftar Order">
          ${icons.list()}
        </button>
        <button type="button" class="mb-center-order ${route === "baru" ? "active" : ""}" data-route="baru" aria-label="Order Baru">
          ${icons.plus()}
        </button>
        <button type="button" class="mb-item ${route === "lap" ? "active" : ""}" data-route="lap" aria-label="Laporan">
          ${icons.lap()}
        </button>
        <button type="button" class="mb-item ${route === "settings" ? "active" : ""}" data-route="settings" aria-label="Master">
          ${icons.settings()}
        </button>
      </nav>
    </div>
  `;
}
