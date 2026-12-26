import { ORDER_FLOW } from "../utils/calc";
import { esc } from "../utils/format";

const TRAIN_SVG = `
<svg width="26" height="20" viewBox="0 0 28 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="2" y="4" width="22" height="12" rx="4" fill="#c7f24a" stroke="#111315"/>
  <path d="M18 4v12" stroke="#111315"/>
  <rect x="5" y="7" width="4" height="4" rx="1" fill="#111315" stroke="none"/>
  <rect x="11" y="7" width="4" height="4" rx="1" fill="#111315" stroke="none"/>
  <circle cx="7" cy="18" r="2" fill="#ffffff" stroke="#111315"/>
  <circle cx="19" cy="18" r="2" fill="#ffffff" stroke="#111315"/>
  <path d="M24 11h2" stroke="#c7f24a" stroke-width="2.5"/>
</svg>`;

export function showStageTransition(
  fromStatus: string,
  toStatus: string,
  kode: string,
  nama: string,
  durationMs = 2500
): Promise<void> {
  return new Promise((resolve) => {
    const existing = document.getElementById("stage-train-overlay");
    if (existing) existing.remove();

    const fromIdx = Math.max(
      0,
      ORDER_FLOW.indexOf(fromStatus as (typeof ORDER_FLOW)[number])
    );
    const toIdx = Math.max(
      fromIdx,
      ORDER_FLOW.indexOf(toStatus as (typeof ORDER_FLOW)[number])
    );

    const pctFrom = (fromIdx / (ORDER_FLOW.length - 1)) * 100;
    const pctTo = (toIdx / (ORDER_FLOW.length - 1)) * 100;

    const overlay = document.createElement("div");
    overlay.id = "stage-train-overlay";
    overlay.className = "stage-train-overlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");

    overlay.innerHTML = `
      <div class="stage-train-card">
        <div class="stage-train-meta">${esc(kode)} · ${esc(nama)}</div>
        <h3 class="stage-train-title" id="st-train-title">
          <span>${esc(fromStatus)}</span>
          <span class="st-arrow">→</span>
          <span class="st-target">${esc(toStatus)}</span>
        </h3>

        <div class="train-track-wrap">
          <div class="train-rail-bg"></div>
          <div class="train-rail-fill" id="st-rail-fill" style="width:${pctFrom}%"></div>
          <div class="train-shuttle" id="st-train-shuttle" style="left:${pctFrom}%">
            ${TRAIN_SVG}
          </div>
          <div class="train-stations">
            ${ORDER_FLOW.map((st, i) => {
              const cls =
                i < fromIdx
                  ? "done"
                  : i === fromIdx
                  ? "from"
                  : i === toIdx
                  ? "to"
                  : "";
              return `
                <div class="train-station ${cls}" data-st-idx="${i}">
                  <span class="train-dot"></span>
                  <span class="train-label">${st}</span>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="stage-train-sub" id="st-train-sub">Memproses perpindahan tahap...</div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Force layout then animate smoothly over 2.5s
    requestAnimationFrame(() => {
      overlay.classList.add("open");
      requestAnimationFrame(() => {
        const fill = document.getElementById("st-rail-fill");
        const shuttle = document.getElementById("st-train-shuttle");
        if (fill) fill.style.width = `${pctTo}%`;
        if (shuttle) shuttle.style.left = `${pctTo}%`;
      });
    });

    window.setTimeout(() => {
      const toStation = overlay.querySelector<HTMLElement>(
        `[data-st-idx="${toIdx}"]`
      );
      const sub = document.getElementById("st-train-sub");
      if (toStation) toStation.classList.add("arrived");
      if (sub) sub.textContent = `Berhasil dipindahkan ke tahap ${toStatus}`;
    }, durationMs - 450);

    window.setTimeout(() => {
      overlay.classList.remove("open");
      window.setTimeout(() => {
        overlay.remove();
        resolve();
      }, 240);
    }, durationMs);
  });
}

const LETTER_SVG = `
<svg width="28" height="22" viewBox="0 0 28 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="2" y="3" width="24" height="16" rx="3.5" fill="#c7f24a" stroke="#111315" stroke-width="2"/>
  <path d="M3 5l11 8 11-8" stroke="#111315" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export function showSendingBookingTransition(
  kode: string,
  nama: string,
  durationMs = 2500
): Promise<void> {
  return new Promise((resolve) => {
    const existing = document.getElementById("stage-train-overlay");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "stage-train-overlay";
    overlay.className = "stage-train-overlay";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");

    overlay.innerHTML = `
      <div class="stage-train-card">
        <div class="stage-train-meta">${esc(kode)} · ${esc(nama)}</div>
        <h3 class="stage-train-title">
          <span>Pesanan Anda</span>
          <span class="st-arrow">→</span>
          <span class="st-target">Admin</span>
        </h3>

        <div class="train-track-wrap">
          <div class="train-rail-bg"></div>
          <div class="train-rail-fill" id="st-rail-fill" style="width:0%"></div>
          <div class="train-shuttle" id="st-train-shuttle" style="left:0%">
            ${LETTER_SVG}
          </div>
          <div class="train-stations">
            <div class="train-station from">
              <span class="train-dot"></span>
              <span class="train-label">Dikirim</span>
            </div>
            <div class="train-station">
              <span class="train-dot"></span>
              <span class="train-label">Diproses</span>
            </div>
            <div class="train-station" id="st-letter-end">
              <span class="train-dot"></span>
              <span class="train-label">Diterima Admin</span>
            </div>
          </div>
        </div>

        <div class="stage-train-sub" id="st-train-sub">Mengirim pesanan ke admin...</div>
      </div>
    `;

    document.body.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.classList.add("open");
      requestAnimationFrame(() => {
        const fill = document.getElementById("st-rail-fill");
        const shuttle = document.getElementById("st-train-shuttle");
        if (fill) fill.style.width = "100%";
        if (shuttle) shuttle.style.left = "100%";
      });
    });

    window.setTimeout(() => {
      const endDot = document.getElementById("st-letter-end");
      const sub = document.getElementById("st-train-sub");
      if (endDot) endDot.classList.add("arrived");
      if (sub) sub.textContent = "Pesanan berhasil terkirim ke admin!";
    }, durationMs - 450);

    window.setTimeout(() => {
      overlay.classList.remove("open");
      window.setTimeout(() => {
        overlay.remove();
        resolve();
      }, 240);
    }, durationMs);
  });
}

let adminEntryTimer: number | null = null;

export function hideAdminEntryLoader(): void {
  if (adminEntryTimer !== null) {
    window.clearTimeout(adminEntryTimer);
    adminEntryTimer = null;
  }
  const overlay = document.getElementById("admin-entry-overlay");
  if (!overlay) return;
  overlay.classList.remove("open");
  window.setTimeout(() => overlay.remove(), 220);
}

export function showAdminEntryLoader(
  subtitle = "Menyiapkan Ruang Admin...",
  durationMs = 650
): Promise<void> {
  return new Promise((resolve) => {
    if (adminEntryTimer !== null) {
      window.clearTimeout(adminEntryTimer);
      adminEntryTimer = null;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      resolve();
      return;
    }

    let overlay = document.getElementById("admin-entry-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "admin-entry-overlay";
      overlay.className = "stage-train-overlay";
      overlay.setAttribute("role", "status");
      overlay.setAttribute("aria-live", "polite");
      overlay.innerHTML = `
        <div class="stage-train-card" style="max-width:360px">
          <div class="stage-train-meta">CUNGKING SHOES CLEANING</div>
          <h3 class="stage-train-title" style="margin-bottom:14px">
            <span class="st-target">Ruang Admin</span>
          </h3>
          <div class="admin-entry-track" aria-hidden="true">
            <div class="admin-entry-bar"></div>
          </div>
          <div class="stage-train-sub" id="admin-entry-sub" style="margin-top:12px">${esc(subtitle)}</div>
        </div>
      `;
      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay?.classList.add("open"));
    } else {
      const sub = document.getElementById("admin-entry-sub");
      if (sub) sub.textContent = subtitle;
    }

    if (durationMs <= 0) {
      resolve();
      return;
    }

    adminEntryTimer = window.setTimeout(() => {
      hideAdminEntryLoader();
      resolve();
    }, durationMs);
  });
}
