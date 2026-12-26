/**
 * Auto-enhances all `.card.scroll` table containers with a compact
 * swipe hint + left/right scroll buttons and edge fade indicators
 * whenever the table overflows horizontally.
 */

const BOUND_ATTR = "data-swipe-bound";

function bindScrollCard(card: HTMLElement): void {
  if (card.getAttribute(BOUND_ATTR) === "1") return;
  const parent = card.parentElement;
  if (!parent) return;

  card.setAttribute(BOUND_ATTR, "1");

  const wrap = document.createElement("div");
  wrap.className = "table-swipe-wrap";

  const nav = document.createElement("div");
  nav.className = "table-swipe-nav";
  nav.innerHTML = `
    <span class="tsn-hint">⇄ Geser tabel</span>
    <div class="tsn-btns">
      <button type="button" class="tsn-btn" data-dir="-1" aria-label="Geser tabel ke kiri">‹</button>
      <button type="button" class="tsn-btn" data-dir="1" aria-label="Geser tabel ke kanan">›</button>
    </div>
  `;

  parent.insertBefore(wrap, card);
  wrap.appendChild(nav);
  wrap.appendChild(card);

  const prevBtn = nav.querySelector<HTMLButtonElement>('[data-dir="-1"]')!;
  const nextBtn = nav.querySelector<HTMLButtonElement>('[data-dir="1"]')!;

  const update = () => {
    const maxScroll = card.scrollWidth - card.clientWidth;
    if (maxScroll <= 4) {
      wrap.classList.remove("is-scrollable", "can-left", "can-right");
      return;
    }
    wrap.classList.add("is-scrollable");
    const canLeft = card.scrollLeft > 4;
    const canRight = card.scrollLeft < maxScroll - 4;
    wrap.classList.toggle("can-left", canLeft);
    wrap.classList.toggle("can-right", canRight);
    prevBtn.disabled = !canLeft;
    nextBtn.disabled = !canRight;
  };

  const scrollStep = (dir: number) => {
    const step = Math.max(150, Math.round(card.clientWidth * 0.65));
    card.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  prevBtn.addEventListener("click", () => scrollStep(-1));
  nextBtn.addEventListener("click", () => scrollStep(1));
  card.addEventListener("scroll", update, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(update);
    ro.observe(card);
    const tbl = card.querySelector("table");
    if (tbl) ro.observe(tbl);
  }
  (card as HTMLElement & { _updateSwipe?: () => void })._updateSwipe = update;
  update();
}

export function enhanceScrollableTables(): void {
  const cards = document.querySelectorAll<HTMLElement>(".card.scroll");
  cards.forEach((card) => {
    if (card.getAttribute(BOUND_ATTR) !== "1") {
      bindScrollCard(card);
    } else {
      (card as HTMLElement & { _updateSwipe?: () => void })._updateSwipe?.();
    }
  });
}

let rafId = 0;
function scheduleEnhance(): void {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    enhanceScrollableTables();
  });
}

export function initTableScrollObserver(): void {
  window.addEventListener("resize", scheduleEnhance, { passive: true });
  const root = document.getElementById("app") || document.body;
  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes.length > 0) {
        scheduleEnhance();
        return;
      }
    }
  });
  mo.observe(root, { childList: true, subtree: true });
  scheduleEnhance();
}
