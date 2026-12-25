import "./styles/main.css";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth, isFirebaseConfigured } from "./firebase";
import { buildPath, parsePathname, pushUrl } from "./router";
import { animate } from "motion";
import { startSubscriptions, stopSubscriptions, subscribePublicCatalog } from "./store";
import type { RouteId } from "./types";
import { renderShell } from "./ui/layout";
import { initCustomSelectObserver } from "./ui/custom-select";
import { confirmModal } from "./ui/modal";
import { toast } from "./ui/toast";
import { bindDashboard, renderDashboard } from "./views/dashboard";
import { bindExpenses, renderExpenses } from "./views/expenses";
import { bindLogin, renderLogin } from "./views/login";
import {
  bindOrderList,
  renderOrderList,
  resetListFilter,
} from "./views/order-list";
import { bindOrderNew, renderOrderNew, setPendingBookingPrefill } from "./views/order-new";
import {
  bindReports,
  getReportTab,
  renderReports,
  setReportTab,
} from "./views/reports";
import { bindServices, renderServices } from "./views/services";
import {
  bindSettings,
  getMasterTab,
  renderSettings,
  setMasterTab,
} from "./views/settings";
import { bindBooking, renderBooking, setBookingPreset } from "./views/booking";
import { bindWelcome, renderWelcome } from "./views/welcome";
import { decodeBookingPrefill } from "./utils/booking-prefill";
import { destroyWelcomeAnimations } from "./utils/welcome-motion";

let currentUser: User | null = null;
let localAdminAuthed = (() => {
  try {
    return sessionStorage.getItem("csc-local-admin") === "1";
  } catch {
    return false;
  }
})();

function isAdminAuthed(): boolean {
  return isFirebaseConfigured ? Boolean(currentUser) : localAdminAuthed;
}

const initial = parsePathname(window.location.pathname);
let route: RouteId = initial.route;
setReportTab(initial.reportTab);
setMasterTab(initial.masterTab);
{
  const params = new URLSearchParams(window.location.search);
  const bToken = params.get("b");
  if (bToken) {
    const decoded = decodeBookingPrefill(bToken);
    if (decoded) setPendingBookingPrefill(decoded);
  }
}
if (!window.location.search) {
  pushUrl(buildPath(route, getReportTab(), getMasterTab()), true);
}

const routeHistory: string[] = [];
let sidebarExpanded = false;
let mobileOpen = false;

function initTheme(): void {
  try {
    const saved = localStorage.getItem("csc-theme");
    document.documentElement.dataset.theme = saved === "dark" ? "dark" : "light";
  } catch {
    document.documentElement.dataset.theme = "light";
  }
}

function toggleTheme(triggerEl?: HTMLElement): void {
  const root = document.documentElement;
  const darkNow =
    root.dataset.theme === "dark" ||
    (!root.dataset.theme &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  const next = darkNow ? "light" : "dark";

  const apply = () => {
    root.dataset.theme = next;
    try {
      localStorage.setItem("csc-theme", next);
    } catch {
      // Ignore storage error
    }
    render();
  };

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => void;
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (doc.startViewTransition && triggerEl && !reduced) {
    const rect = triggerEl.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const r = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );
    root.style.setProperty("--tx", `${x}px`);
    root.style.setProperty("--ty", `${y}px`);
    root.style.setProperty("--tr", `${r}px`);
    doc.startViewTransition(apply);
  } else {
    apply();
  }
}

function syncUrlFromState(replace = false): void {
  pushUrl(buildPath(route, getReportTab(), getMasterTab()), replace);
}

function navigate(next: RouteId, keepSubTab = false): void {
  const prevRoute = route;
  const prevPath = window.location.pathname;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Booking -> Welcome: pull booking sheet up while unblurring Welcome underlay
  if (prevRoute === "booking" && next === "welcome" && !reduced) {
    const sheet = document.getElementById("booking-sheet-layer");
    const underlay = document.getElementById("welcome-underlay");
    if (sheet && underlay) {
      route = next;
      mobileOpen = false;
      const nextPath = buildPath(route, getReportTab(), getMasterTab());
      if (nextPath !== prevPath) {
        routeHistory.push(prevPath);
        if (routeHistory.length > 30) routeHistory.shift();
        pushUrl(nextPath);
      }
      underlay.classList.remove("is-blurred");
      void animate(
        sheet,
        { y: ["0%", "-100%"] },
        { duration: 2.5, ease: [0.22, 1, 0.36, 1] }
      ).finished.then(() => {
        render();
      });
      return;
    }
  }

  route = next;
  mobileOpen = false;
  if (!keepSubTab) {
    if (next === "lap") setReportTab(null);
    if (next === "settings") setMasterTab(null);
  }
  const nextPath = buildPath(route, getReportTab(), getMasterTab());
  if (nextPath !== prevPath) {
    routeHistory.push(prevPath);
    if (routeHistory.length > 30) routeHistory.shift();
    pushUrl(nextPath);
  }

  render();
}

function goBack(): void {
  const prevPath = routeHistory.pop();
  if (prevPath) {
    const parsed = parsePathname(prevPath);
    route = parsed.route;
    setReportTab(parsed.reportTab);
    setMasterTab(parsed.masterTab);
    pushUrl(prevPath);
  } else {
    route = "dash";
    setReportTab(null);
    setMasterTab(null);
    pushUrl("/admin/dashboard");
  }
  mobileOpen = false;
  render();
}

function render(): void {
  const root = document.getElementById("app")!;

  if (route === "welcome") {
    root.innerHTML = renderWelcome();
    bindWelcome(
      () => navigate(isAdminAuthed() ? "dash" : "login"),
      toggleTheme,
      (preset) => {
        if (preset) setBookingPreset(preset);
        navigate("booking");
        window.scrollTo({ top: 0 });
      }
    );
    return;
  }

  destroyWelcomeAnimations();

  if (route === "booking") {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.innerHTML = `
      <div class="booking-transition-stage">
        <div class="welcome-underlay" id="welcome-underlay" aria-hidden="true">
          ${renderWelcome()}
        </div>
        <div class="booking-sheet-layer" id="booking-sheet-layer">
          ${renderBooking()}
        </div>
      </div>
    `;
    const sheet = document.getElementById("booking-sheet-layer");
    const underlay = document.getElementById("welcome-underlay");
    if (sheet && underlay && !reduced) {
      requestAnimationFrame(() => {
        underlay.classList.add("is-blurred");
      });
      animate(
        sheet,
        { y: ["-100%", "0%"] },
        { duration: 2.5, ease: [0.22, 1, 0.36, 1] }
      );
    } else if (underlay) {
      underlay.classList.add("is-blurred");
    }

    bindBooking(
      () => navigate("welcome"),
      () => navigate(isAdminAuthed() ? "dash" : "login"),
      toggleTheme
    );
    return;
  }

  if (!isAdminAuthed() || route === "login") {
    if (isAdminAuthed() && route === "login") {
      route = "dash";
      pushUrl("/admin/dashboard", true);
    } else {
      root.innerHTML = renderLogin();
      bindLogin(
        () => navigate("welcome"),
        () => {
          localAdminAuthed = true;
          try {
            sessionStorage.setItem("csc-local-admin", "1");
          } catch {
            // Ignore storage error
          }
          if (route === "login") route = "dash";
          pushUrl(buildPath(route, getReportTab(), getMasterTab()), true);
          render();
        }
      );
      return;
    }
  }

  let viewHtml = "";
  switch (route) {
    case "dash":
      viewHtml = renderDashboard();
      break;
    case "baru":
      viewHtml = renderOrderNew();
      break;
    case "list":
      viewHtml = renderOrderList();
      break;
    case "services":
      viewHtml = renderServices();
      break;
    case "expenses":
      viewHtml = renderExpenses();
      break;
    case "lap":
      viewHtml = renderReports();
      break;
    case "settings":
      viewHtml = renderSettings();
      break;
  }

  root.innerHTML = renderShell(
    route,
    sidebarExpanded,
    mobileOpen,
    currentUser?.email || "Owner (Lokal)",
    viewHtml
  );

  // Bind shell controls
  document.querySelectorAll<HTMLElement>("[data-route]").forEach((el) => {
    el.onclick = () => navigate(el.dataset.route as RouteId);
  });

  const sbToggle = document.getElementById("sb-toggle");
  if (sbToggle) {
    sbToggle.onclick = () => {
      if (window.innerWidth < 768) {
        mobileOpen = !mobileOpen;
      } else {
        sidebarExpanded = !sidebarExpanded;
      }
      render();
    };
  }

  const sbClose = document.getElementById("sb-close");
  if (sbClose) {
    sbClose.onclick = () => {
      mobileOpen = false;
      render();
    };
  }

  const sbBackdrop = document.getElementById("sb-backdrop");
  if (sbBackdrop) {
    sbBackdrop.onclick = () => {
      mobileOpen = false;
      render();
    };
  }

  // Admin avatar bubble menu
  const adminBtn = document.getElementById("btn-admin-menu");
  const adminBubble = document.getElementById("admin-bubble");
  if (adminBtn && adminBubble) {
    adminBtn.onclick = (e) => {
      e.stopPropagation();
      const open = adminBubble.classList.toggle("open");
      adminBtn.setAttribute("aria-expanded", String(open));
      if (open) {
        const closeBubble = (ev: MouseEvent) => {
          if (!adminBubble.contains(ev.target as Node) && ev.target !== adminBtn) {
            adminBubble.classList.remove("open");
            adminBtn.setAttribute("aria-expanded", "false");
            document.removeEventListener("click", closeBubble);
          }
        };
        document.addEventListener("click", closeBubble);
      }
    };
  }

  // Global Back button on every non-dashboard page
  const navBack = document.getElementById("btn-nav-back");
  if (navBack) navBack.onclick = goBack;

  ["btn-theme", "btn-theme-top"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => toggleTheme(el);
  });

  // Mobile floating summary overlay
  const fabSummary = document.getElementById("btn-fab-summary");
  const summaryOv = document.getElementById("summary-overlay");
  const summaryClose = document.getElementById("summary-close");
  if (fabSummary && summaryOv) {
    fabSummary.onclick = () => summaryOv.classList.add("open");
    summaryOv.onclick = (e) => {
      if (e.target === summaryOv) summaryOv.classList.remove("open");
    };
  }
  if (summaryClose && summaryOv) {
    summaryClose.onclick = () => summaryOv.classList.remove("open");
  }

  // Floating auto scroll-to-top button
  const scrollBtn = document.getElementById("btn-scroll-top");
  if (scrollBtn) {
    const syncScrollBtn = () => {
      scrollBtn.classList.toggle("visible", window.scrollY > 140);
    };
    window.onscroll = syncScrollBtn;
    syncScrollBtn();
    scrollBtn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.querySelectorAll<HTMLButtonElement>("[data-summary-action]").forEach((btn) => {
    btn.onclick = () => {
      summaryOv?.classList.remove("open");
      const act = btn.dataset.summaryAction;
      if (act === "expenses") navigate("expenses");
      else if (act === "services") {
        setMasterTab("services");
        navigate("settings", true);
      } else if (act === "harian") {
        setReportTab("harian");
        navigate("lap", true);
      }
    };
  });

  ["btn-logout", "btn-logout-top"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && auth) {
      const firebaseAuth = auth;
      el.onclick = async () => {
        const ok = await confirmModal({
          title: "Keluar Akun",
          message: "Yakin ingin keluar dari sesi kasir saat ini?",
          confirmText: "Ya, Keluar",
        });
        if (!ok) return;
        await signOut(firebaseAuth);
        navigate("welcome");
        toast("Berhasil keluar");
      };
    } else if (el && !auth) {
      el.onclick = async () => {
        const ok = await confirmModal({
          title: "Keluar Admin",
          message: "Kembali ke halaman Welcome Customer?",
          confirmText: "Ya, Keluar",
        });
        if (!ok) return;
        localAdminAuthed = false;
        try {
          sessionStorage.removeItem("csc-local-admin");
        } catch {
          // Ignore storage error
        }
        navigate("welcome");
        toast("Keluar ke halaman utama");
      };
    }
  });

  // Bind active view
  switch (route) {
    case "dash":
      bindDashboard(navigate, render);
      break;
    case "baru":
      bindOrderNew((next) => {
        resetListFilter();
        navigate(next);
      });
      break;
    case "list":
      bindOrderList(render);
      break;
    case "services":
      bindServices();
      break;
    case "expenses":
      bindExpenses();
      break;
    case "lap":
      bindReports(() => {
        syncUrlFromState();
        render();
      });
      break;
    case "settings":
      bindSettings(() => {
        syncUrlFromState();
        render();
      });
      break;
  }
}

window.addEventListener("popstate", () => {
  const parsed = parsePathname(window.location.pathname);
  route = parsed.route;
  setReportTab(parsed.reportTab);
  setMasterTab(parsed.masterTab);
  mobileOpen = false;
  render();
});

initTheme();
initCustomSelectObserver();

if (!isFirebaseConfigured || !auth) {
  startSubscriptions(render);
} else {
  subscribePublicCatalog(render);
  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
      startSubscriptions(render);
    } else {
      stopSubscriptions();
    }
    render();
  });
}
