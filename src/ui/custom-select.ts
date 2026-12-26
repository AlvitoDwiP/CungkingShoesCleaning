let openMenuCleanup: (() => void) | null = null;
let observerStarted = false;

function closeOpenMenu(): void {
  if (openMenuCleanup) {
    openMenuCleanup();
    openMenuCleanup = null;
  }
}

function syncSelectState(select: HTMLSelectElement, wrap: HTMLElement): void {
  const trigger = wrap.querySelector<HTMLButtonElement>(".cs-trigger");
  const label = wrap.querySelector<HTMLElement>(".cs-label");
  if (!trigger || !label) return;

  // Mirror inline display (e.g., Alamat vs Drop Sepatu toggle)
  wrap.style.display = select.style.display === "none" ? "none" : "";
  trigger.disabled = select.disabled;

  const selected = select.selectedOptions[0] || select.options[0];
  label.textContent = selected ? selected.text : "";
}

function enhanceOneSelect(select: HTMLSelectElement): void {
  if (select.dataset.csEnhanced === "1" || select.dataset.native === "true") return;
  select.dataset.csEnhanced = "1";

  const wrap = document.createElement("div");
  wrap.className = "cs-wrap";
  if (select.classList.contains("sm")) wrap.classList.add("cs-sm");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "cs-trigger";
  if (select.getAttribute("aria-label")) {
    trigger.setAttribute("aria-label", select.getAttribute("aria-label")!);
  }

  const label = document.createElement("span");
  label.className = "cs-label";

  const chevron = document.createElement("span");
  chevron.className = "cs-chevron";
  chevron.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

  trigger.appendChild(label);
  trigger.appendChild(chevron);
  wrap.appendChild(trigger);

  select.classList.add("cs-native-hidden");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.parentNode?.insertBefore(wrap, select.nextSibling);

  select.addEventListener("mousedown", (e) => e.preventDefault());
  select.addEventListener("click", (e) => e.preventDefault());

  syncSelectState(select, wrap);

  // Keep trigger synced when native select changes programmatically
  select.addEventListener("change", () => syncSelectState(select, wrap));

  trigger.onclick = (e) => {
    e.stopPropagation();
    if (select.disabled) return;

    const alreadyOpen = wrap.classList.contains("open");
    closeOpenMenu();
    if (alreadyOpen) return;

    const menu = document.createElement("div");
    menu.className = "cs-menu";
    menu.setAttribute("role", "listbox");

    Array.from(select.options).forEach((opt, idx) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "cs-option";
      if (idx === select.selectedIndex) item.classList.add("active");
      if (opt.disabled) item.disabled = true;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(idx === select.selectedIndex));

      const txt = document.createElement("span");
      txt.textContent = opt.text;
      item.appendChild(txt);

      if (idx === select.selectedIndex) {
        const check = document.createElement("span");
        check.className = "cs-check";
        check.textContent = "✓";
        item.appendChild(check);
      }

      item.onclick = (ev) => {
        ev.stopPropagation();
        select.selectedIndex = idx;
        syncSelectState(select, wrap);
        closeOpenMenu();
        select.dispatchEvent(new Event("change", { bubbles: true }));
      };

      menu.appendChild(item);
    });

    document.body.appendChild(menu);
    wrap.classList.add("open");

    // Position menu cleanly using fixed coordinates so cards/modals never clip it
    const rect = trigger.getBoundingClientRect();
    const menuMaxH = Math.min(280, window.innerHeight * 0.45);
    menu.style.maxHeight = `${menuMaxH}px`;
    menu.style.width = `${Math.max(rect.width, 180)}px`;
    menu.style.left = `${Math.min(
      Math.max(8, rect.left),
      window.innerWidth - Math.max(rect.width, 180) - 8
    )}px`;

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    if (spaceBelow < 160 && spaceAbove > spaceBelow) {
      menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
      menu.style.top = "auto";
      menu.classList.add("drop-up");
    } else {
      menu.style.top = `${rect.bottom + 6}px`;
      menu.style.bottom = "auto";
    }

    // Scroll active item into view
    const activeOpt = menu.querySelector<HTMLElement>(".cs-option.active");
    if (activeOpt) {
      activeOpt.scrollIntoView({ block: "nearest" });
    }

    requestAnimationFrame(() => menu.classList.add("open"));

    const onDocClick = (ev: MouseEvent) => {
      if (!menu.contains(ev.target as Node) && !trigger.contains(ev.target as Node)) {
        closeOpenMenu();
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") closeOpenMenu();
    };
    const onScrollOrResize = (ev: Event) => {
      if (ev.target instanceof Node && menu.contains(ev.target)) return;
      closeOpenMenu();
    };

    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);

    openMenuCleanup = () => {
      wrap.classList.remove("open");
      menu.remove();
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  };
}

export function enhanceAllSelects(root: ParentNode = document): void {
  root.querySelectorAll<HTMLSelectElement>("select").forEach((sel) => {
    if (sel.dataset.csEnhanced === "1") {
      const next = sel.nextElementSibling as HTMLElement | null;
      if (next && next.classList.contains("cs-wrap")) {
        syncSelectState(sel, next);
      }
    } else {
      enhanceOneSelect(sel);
    }
  });
}

export function initCustomSelectObserver(): void {
  if (observerStarted) return;
  observerStarted = true;

  enhanceAllSelects(document);

  document.addEventListener("click", (e) => {
    const lbl = (e.target as HTMLElement | null)?.closest("label[for]") as HTMLLabelElement | null;
    if (!lbl || !lbl.htmlFor) return;
    const target = document.getElementById(lbl.htmlFor);
    if (target instanceof HTMLSelectElement && target.dataset.csEnhanced === "1") {
      e.preventDefault();
      const wrap = target.nextElementSibling;
      const trig = wrap?.querySelector<HTMLButtonElement>(".cs-trigger");
      trig?.focus();
    }
  });

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList") {
        m.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) {
            if (node.tagName === "SELECT") {
              enhanceOneSelect(node as HTMLSelectElement);
            } else {
              enhanceAllSelects(node);
            }
          }
        });
      } else if (m.type === "attributes" && m.target instanceof HTMLSelectElement) {
        const next = m.target.nextElementSibling as HTMLElement | null;
        if (next && next.classList.contains("cs-wrap")) {
          syncSelectState(m.target, next);
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "disabled"],
  });
}
