import { getPublicCatalog } from "../store";
import { icons } from "../ui/icons";
import { esc } from "../utils/format";

/**
 * Set to `true` (or set `VITE_MAINTENANCE_MODE=true` in Vercel / .env)
 * to put both Client Site and Admin Site into Under Maintenance mode.
 */
export const MAINTENANCE_MODE = true;

export function isMaintenanceActive(): boolean {
  const envVal = (import.meta.env as Record<string, string | undefined> | undefined)
    ?.VITE_MAINTENANCE_MODE;
  return MAINTENANCE_MODE || String(envVal || "").toLowerCase() === "true";
}

export function renderMaintenance(): string {
  const darkNow =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark";
  const wa = getPublicCatalog().wa_admin || "";
  const waClean = wa.replace(/\D/g, "");
  const waUrl = waClean
    ? `https://wa.me/${waClean.startsWith("0") ? `62${waClean.slice(1)}` : waClean}?text=${encodeURIComponent(
        "Halo admin Cungking Shoes Cleaning, saya ingin menanyakan layanan cuci sepatu."
      )}`
    : "";

  return `
    <div class="shell maint-shell">
      <div class="maint-bg-orbs" aria-hidden="true">
        <span class="maint-orb orb-1"></span>
        <span class="maint-orb orb-2"></span>
        <span class="maint-orb orb-3"></span>
      </div>

      <header class="topbar welcome-topbar welcome-topbar-clean">
        <div class="tb-left" style="cursor:default">
          <img class="brand-ic" src="/icons/logo-icon.webp" alt="Cungking.Shoescleaning">
          <div class="brand-name">
            <strong>cungkingShoesCleaning</strong>
            <span>Shoe Care Studio</span>
          </div>
        </div>
        <div class="tb-right">
          <button class="icon-circle" id="btn-theme-maint" type="button" aria-label="Ganti tema">
            ${darkNow ? icons.sun() : icons.moon()}
          </button>
        </div>
      </header>

      <main class="login-wrap maint-main">
        <div class="card login-card maint-card" id="maint-card">
          <div class="maint-spotlight" aria-hidden="true"></div>

          <div class="maint-badge-row">
            <span class="soft-chip maint-live-pill">
              <span class="maint-pulse-dot" aria-hidden="true"></span>
              UNDER MAINTENANCE
            </span>
          </div>

          <h1 class="maint-title">Sedang Dalam Perawatan</h1>
          <p class="muted maint-desc">
            Sistem kami sedang diperbarui biar layanan makin ngebut. Sambil menunggu, cobain klik sepatunya buat bersihin!
          </p>

          <div class="maint-stage" id="maint-stage" role="button" tabindex="0" aria-label="Klik sepatu untuk membersihkan">
            <div class="maint-bubbles" id="maint-bubbles" aria-hidden="true"></div>
            <div class="maint-shoe-wrap" id="maint-shoe-wrap">
              <svg class="maint-shoe-svg" width="118" height="74" viewBox="0 0 120 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M12 52c0-7 5-12 12-13l18-3c8-1 14-8 18-17l4-9c1.5-3 5.5-3.5 7.8-1 5 5.5 11 9 18 10.5l10 2.2c5.5 1.2 9.2 6 9.2 11.6V56c0 4.4-3.6 8-8 8H20c-4.4 0-8-3.6-8-8v-4Z" fill="var(--surface)" stroke="var(--ink)" stroke-width="3.2" stroke-linejoin="round"/>
                <path d="M12 54h97v4c0 3.3-2.7 6-6 6H18c-3.3 0-6-2.7-6-6v-4Z" fill="var(--lime)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>
                <path d="M46 28l11 4M42 35l11 4M38 42l11 4" stroke="var(--ink)" stroke-width="2.8" stroke-linecap="round"/>
                <circle cx="88" cy="40" r="4" fill="var(--lime)" stroke="var(--ink)" stroke-width="2.4"/>
              </svg>
              <span class="maint-tap-hint">Tap / Klik Sepatu!</span>
            </div>

            <div class="maint-clean-meter">
              <div class="maint-clean-head">
                <span id="maint-clean-label">Masih berdebu...</span>
                <b class="mono" id="maint-clean-pct">0%</b>
              </div>
              <div class="maint-clean-track">
                <div class="maint-clean-fill" id="maint-clean-fill" style="width:0%"></div>
              </div>
            </div>
          </div>

          <div class="acts" style="flex-direction:column;gap:8px;margin-top:16px">
            <button class="btn full" id="maint-reload" type="button">Muat Ulang Halaman</button>
            ${
              waUrl
                ? `<a class="btn sec full" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;justify-content:center">Hubungi Admin via WhatsApp</a>`
                : ""
            }
          </div>
        </div>
      </main>
    </div>
  `;
}

export function bindMaintenance(onToggleTheme: (triggerEl?: HTMLElement) => void): void {
  const themeBtn = document.getElementById("btn-theme-maint");
  if (themeBtn) themeBtn.onclick = () => onToggleTheme(themeBtn);
  const reloadBtn = document.getElementById("maint-reload");
  if (reloadBtn) reloadBtn.onclick = () => window.location.reload();

  const card = document.getElementById("maint-card");
  const stage = document.getElementById("maint-stage");
  const shoeWrap = document.getElementById("maint-shoe-wrap");
  const bubbles = document.getElementById("maint-bubbles");
  const fill = document.getElementById("maint-clean-fill");
  const pctEl = document.getElementById("maint-clean-pct");
  const lblEl = document.getElementById("maint-clean-label");

  if (card && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    card.onpointermove = (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      const rx = (0.5 - py) * 7;
      const ry = (px - 0.5) * 9;
      card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    };
    card.onpointerleave = () => {
      card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
    };
  }

  let cleanPct = 0;
  const spawnBubbles = (count: number, burstAll = false) => {
    if (!bubbles) return;
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("span");
      dot.className = burstAll ? "maint-bubble burst" : "maint-bubble";
      const size = 8 + Math.random() * 14;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${15 + Math.random() * 70}%`;
      dot.style.top = `${20 + Math.random() * 50}%`;
      dot.style.setProperty("--dx", `${(Math.random() - 0.5) * 90}px`);
      dot.style.setProperty("--dy", `${-35 - Math.random() * 65}px`);
      bubbles.appendChild(dot);
      window.setTimeout(() => dot.remove(), 850);
    }
  };

  const scrubShoe = () => {
    if (cleanPct >= 100) {
      cleanPct = 0;
    } else {
      cleanPct = Math.min(100, cleanPct + 20);
    }

    if (fill) fill.style.width = `${cleanPct}%`;
    if (pctEl) pctEl.textContent = `${cleanPct}%`;
    if (lblEl) {
      if (cleanPct === 0) lblEl.textContent = "Masih berdebu...";
      else if (cleanPct <= 40) lblEl.textContent = "Disikat pakai cleaner...";
      else if (cleanPct <= 80) lblEl.textContent = "Bilas busa wangi...";
      else lblEl.textContent = "Kinclong 100%! Siap melangkah ✨";
    }

    if (shoeWrap) {
      shoeWrap.classList.remove("scrubbing");
      void shoeWrap.offsetWidth;
      shoeWrap.classList.add("scrubbing");
    }

    spawnBubbles(cleanPct === 100 ? 14 : 6, cleanPct === 100);
  };

  if (stage) {
    stage.onclick = scrubShoe;
    stage.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        scrubShoe();
      }
    };
  }
}
