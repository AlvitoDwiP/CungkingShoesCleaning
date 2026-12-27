import { esc, tglLong, ymd } from "../utils/format";

const MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const WEEKDAYS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export interface DatePickerOptions {
  id: string;
  value: string; // YYYY-MM-DD or ""
  placeholder?: string;
  minDate?: string;
  maxDate?: string;
  getMinDate?: () => string;
  getDefaultViewDate?: () => string;
  allowClear?: boolean;
  presets?: Array<{ label: string; value: string }>;
}

function parseYmd(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function formatYmd(y: number, m0: number, d: number): string {
  return `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function renderDatePicker(opts: DatePickerOptions): string {
  const label = opts.value ? tglLong(opts.value) : opts.placeholder || "Pilih tanggal...";
  return `
    <div class="dp-wrap" id="${esc(opts.id)}-wrap" data-dp-id="${esc(opts.id)}">
      <input type="hidden" id="${esc(opts.id)}" value="${esc(opts.value)}">
      <button
        type="button"
        class="dp-trigger ${opts.value ? "" : "is-empty"}"
        id="${esc(opts.id)}-btn"
        aria-haspopup="dialog"
        aria-expanded="false"
      >
        <span class="dp-ic" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="3"/>
            <path d="M16 2v4M8 2v4M3 10h18"/>
          </svg>
        </span>
        <span class="dp-val" id="${esc(opts.id)}-val">${esc(label)}</span>
        <span class="dp-chev" aria-hidden="true">▾</span>
      </button>
      <div class="dp-popover" id="${esc(opts.id)}-pop" role="dialog" aria-label="Pilih tanggal"></div>
    </div>
  `;
}

export function bindDatePicker(
  opts: Omit<DatePickerOptions, "value">,
  onChange: (val: string) => void
): { setValue: (val: string, silent?: boolean) => void; getValue: () => string } {
  const hidden = document.getElementById(opts.id) as HTMLInputElement | null;
  const btn = document.getElementById(`${opts.id}-btn`) as HTMLButtonElement | null;
  const lbl = document.getElementById(`${opts.id}-val`);
  const pop = document.getElementById(`${opts.id}-pop`);
  const wrap = document.getElementById(`${opts.id}-wrap`);

  if (!hidden || !btn || !lbl || !pop || !wrap) {
    return { setValue: () => {}, getValue: () => "" };
  }

  const today = ymd(new Date());
  const initDate = parseYmd(hidden.value) || parseYmd(opts.minDate || "") || new Date();
  let viewYear = initDate.getFullYear();
  let viewMonth = initDate.getMonth();

  const syncLabel = (val: string) => {
    hidden.value = val;
    lbl.textContent = val ? tglLong(val) : opts.placeholder || "Pilih tanggal...";
    btn.classList.toggle("is-empty", !val);
  };

  const closePop = () => {
    pop.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  };

  const renderGrid = () => {
    const first = new Date(viewYear, viewMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: string[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(`<span class="dp-day empty"></span>`);
    }
    const activeMin = opts.getMinDate?.() || opts.minDate;
    for (let d = 1; d <= daysInMonth; d++) {
      const val = formatYmd(viewYear, viewMonth, d);
      const disabled =
        (activeMin && val < activeMin) ||
        (opts.maxDate && val > opts.maxDate);
      const isSel = hidden.value === val;
      const isToday = val === today;
      cells.push(`
        <button
          type="button"
          class="dp-day ${isSel ? "selected" : ""} ${isToday ? "today" : ""}"
          data-dp-val="${val}"
          ${disabled ? "disabled" : ""}
        >${d}</button>
      `);
    }

    const presetsHtml =
      opts.presets && opts.presets.length
        ? `<div class="dp-presets">
            ${opts.presets
              .map(
                (p) =>
                  `<button type="button" class="dp-preset-btn" data-dp-val="${esc(p.value)}">${esc(p.label)}</button>`
              )
              .join("")}
            ${
              opts.allowClear
                ? `<button type="button" class="dp-preset-btn clear" data-dp-val="">Kosongkan</button>`
                : ""
            }
          </div>`
        : opts.allowClear
        ? `<div class="dp-presets"><button type="button" class="dp-preset-btn clear" data-dp-val="">Kosongkan</button></div>`
        : "";

    pop.innerHTML = `
      <div class="dp-head">
        <button type="button" class="dp-nav" data-dp-nav="-1" aria-label="Bulan sebelumnya">‹</button>
        <strong>${MONTHS_ID[viewMonth]} ${viewYear}</strong>
        <button type="button" class="dp-nav" data-dp-nav="1" aria-label="Bulan berikutnya">›</button>
      </div>
      <div class="dp-weekdays">
        ${WEEKDAYS_ID.map((w) => `<span>${w}</span>`).join("")}
      </div>
      <div class="dp-grid">${cells.join("")}</div>
      ${presetsHtml}
    `;

    pop.querySelectorAll<HTMLButtonElement>("[data-dp-nav]").forEach((navBtn) => {
      navBtn.onclick = (e) => {
        e.stopPropagation();
        const delta = Number(navBtn.dataset.dpNav) || 0;
        const next = new Date(viewYear, viewMonth + delta, 1);
        viewYear = next.getFullYear();
        viewMonth = next.getMonth();
        renderGrid();
      };
    });

    pop.querySelectorAll<HTMLButtonElement>("[data-dp-val]").forEach((dayBtn) => {
      dayBtn.onclick = (e) => {
        e.stopPropagation();
        const val = dayBtn.dataset.dpVal || "";
        syncLabel(val);
        closePop();
        onChange(val);
      };
    });
  };

  btn.onclick = (e) => {
    e.stopPropagation();
    const isOpen = pop.classList.contains("open");
    document.querySelectorAll(".dp-popover.open").forEach((el) => el.classList.remove("open"));
    if (isOpen) {
      closePop();
      return;
    }
    const cur =
      parseYmd(hidden.value) ||
      parseYmd(opts.getDefaultViewDate?.() || "") ||
      parseYmd(opts.getMinDate?.() || opts.minDate || "") ||
      new Date();
    viewYear = cur.getFullYear();
    viewMonth = cur.getMonth();
    renderGrid();
    pop.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
  };

  const onDocClick = (e: MouseEvent) => {
    if (!wrap.contains(e.target as Node)) closePop();
  };
  document.addEventListener("click", onDocClick);

  return {
    setValue: (val: string, silent = false) => {
      syncLabel(val);
      const d = parseYmd(val);
      if (d) {
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
      }
      if (!silent) onChange(val);
    },
    getValue: () => hidden.value,
  };
}
