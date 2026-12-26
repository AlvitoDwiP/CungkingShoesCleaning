import type { RouteId } from "./types";
import type { ReportTab } from "./views/reports";
import type { MasterTab } from "./views/settings";

export interface ParsedRoute {
  route: RouteId;
  reportTab: ReportTab;
  masterTab: MasterTab;
}

const ROUTE_PATHS: Record<RouteId, string> = {
  welcome: "/",
  booking: "/booking",
  pantau: "/pantau",
  login: "/admin/login",
  dash: "/admin/dashboard",
  baru: "/admin/order-baru",
  list: "/admin/daftar-order",
  services: "/admin/master/layanan",
  expenses: "/admin/pengeluaran",
  lap: "/admin/laporan",
  settings: "/admin/master",
  notfound: "/404",
};

export function parsePathname(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";

  if (clean === "/") {
    return { route: "welcome", reportTab: null, masterTab: null };
  }
  if (clean === "/booking") {
    return { route: "booking", reportTab: null, masterTab: null };
  }
  if (clean === "/pantau") {
    return { route: "pantau", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/login") {
    return { route: "login", reportTab: null, masterTab: null };
  }
  if (clean === "/admin" || clean === "/admin/dashboard") {
    return { route: "dash", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/order-baru") {
    return { route: "baru", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/daftar-order") {
    return { route: "list", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/pengeluaran") {
    return { route: "expenses", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/laporan") {
    return { route: "lap", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/laporan/harian") {
    return { route: "lap", reportTab: "harian", masterTab: null };
  }
  if (clean === "/admin/laporan/periode") {
    return { route: "lap", reportTab: "per", masterTab: null };
  }
  if (clean === "/admin/laporan/kas") {
    return { route: "lap", reportTab: "kas", masterTab: null };
  }
  if (clean === "/admin/master") {
    return { route: "settings", reportTab: null, masterTab: null };
  }
  if (clean === "/admin/master/payroll") {
    return { route: "settings", reportTab: null, masterTab: "payroll" };
  }
  if (clean === "/admin/master/layanan" || clean === "/admin/layanan") {
    return { route: "settings", reportTab: null, masterTab: "services" };
  }
  if (clean === "/admin/master/karyawan") {
    return { route: "settings", reportTab: null, masterTab: "employees" };
  }
  if (clean === "/admin/master/import") {
    return { route: "settings", reportTab: null, masterTab: "import" };
  }
  if (clean === "/admin/master/nota") {
    return { route: "settings", reportTab: null, masterTab: "nota" };
  }
  if (clean === "/admin/master/drop") {
    return { route: "settings", reportTab: null, masterTab: "drops" };
  }

  return { route: "notfound", reportTab: null, masterTab: null };
}

export function buildPath(
  route: RouteId,
  reportTab: ReportTab = null,
  masterTab: MasterTab = null
): string {
  if (route === "notfound") {
    return typeof window !== "undefined" ? window.location.pathname : "/404";
  }
  if (route === "lap") {
    if (reportTab === "harian") return "/admin/laporan/harian";
    if (reportTab === "per") return "/admin/laporan/periode";
    if (reportTab === "kas") return "/admin/laporan/kas";
    return "/admin/laporan";
  }
  if (route === "settings") {
    if (masterTab === "payroll") return "/admin/master/payroll";
    if (masterTab === "services") return "/admin/master/layanan";
    if (masterTab === "employees") return "/admin/master/karyawan";
    if (masterTab === "import") return "/admin/master/import";
    if (masterTab === "nota") return "/admin/master/nota";
    if (masterTab === "drops") return "/admin/master/drop";
    return "/admin/master";
  }
  return ROUTE_PATHS[route] || "/admin/dashboard";
}

export function pushUrl(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState(null, "", path);
  } else {
    window.history.pushState(null, "", path);
  }
}
