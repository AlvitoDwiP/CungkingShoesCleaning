import type { Order } from "../types";
import { orderItems } from "./calc";
import { esc, rp, ymd } from "./format";

export type TrendRange = "7d" | "1m" | "1y";

const PIE_COLORS = [
  "#c6ff5e",
  "#111315",
  "#60a5fa",
  "#f59e0b",
  "#f87171",
  "#a78bfa",
  "#34d399",
  "#9ca3af",
];

interface TrendBucket {
  label: string;
  fullLabel: string;
  showLabel: boolean;
  omzet: number;
  count: number;
}

function buildTrendBuckets(orders: Order[], range: TrendRange): TrendBucket[] {
  const active = orders.filter((o) => o.status !== "Dibatalkan");
  const buckets: TrendBucket[] = [];

  if (range === "7d" || range === "1m") {
    const totalDays = range === "7d" ? 7 : 30;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = ymd(d);
      const label =
        range === "7d"
          ? d.toLocaleDateString("id-ID", { weekday: "short" })
          : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
      const fullLabel = d.toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const dayOrders = active.filter(
        (o) => o.masuk.slice(0, 10) === key || ymd(new Date(o.masuk)) === key
      );
      const omzet = active
        .flatMap((o) => o.payments || [])
        .filter((p) => ymd(new Date(p.tgl)) === key)
        .reduce((a, p) => a + p.jml, 0);

      const idxFromStart = totalDays - 1 - i;
      const showLabel =
        range === "7d" || idxFromStart % 5 === 0 || i === 0;
      buckets.push({
        label,
        fullLabel,
        showLabel,
        omzet,
        count: dayOrders.length,
      });
    }
    return buckets;
  }

  // 1 Tahun (12 bulan terakhir, dikelompokkan per YYYY-MM)
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("id-ID", { month: "short" });
    const fullLabel = d.toLocaleDateString("id-ID", {
      month: "long",
      year: "numeric",
    });

    const mOrders = active.filter((o) => ymd(new Date(o.masuk)).startsWith(ym));
    const omzet = active
      .flatMap((o) => o.payments || [])
      .filter((p) => ymd(new Date(p.tgl)).startsWith(ym))
      .reduce((a, p) => a + p.jml, 0);

    buckets.push({
      label,
      fullLabel,
      showLabel: true,
      omzet,
      count: mOrders.length,
    });
  }
  return buckets;
}

export function renderTrendChart(
  orders: Order[],
  range: TrendRange = "7d"
): string {
  const buckets = buildTrendBuckets(orders, range);
  const maxOmzet = Math.max(...buckets.map((d) => d.omzet), 1);

  const W = 580;
  const H = 165;
  const padL = 26;
  const padR = 26;
  const padT = 24;
  const padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const baseY = padT + chartH;

  const pts = buckets.map((d, i) => {
    const x =
      buckets.length > 1
        ? padL + (i / (buckets.length - 1)) * chartW
        : padL + chartW / 2;
    const y = baseY - (d.omzet / maxOmzet) * chartH;
    return { x, y, ...d, isLast: i === buckets.length - 1 };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(
    1
  )} ${baseY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1]
    .map((f) => {
      const gy = (padT + f * chartH).toFixed(1);
      return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="var(--border-subtle)" stroke-dasharray="3 3" />`;
    })
    .join("");

  const nodes = pts
    .map((p, i) => {
      const valText =
        p.omzet >= 1000000
          ? `${(p.omzet / 1000000).toFixed(1).replace(".0", "")}jt`
          : p.omzet >= 1000
          ? `${Math.round(p.omzet / 1000)}rb`
          : p.omzet > 0
          ? String(p.omzet)
          : "";

      const r = range === "1m" ? (p.isLast ? "4.5" : "2.8") : p.isLast ? "5.5" : "4";

      return `
        <g class="trend-pt" data-t-idx="${i}" data-label="${esc(p.fullLabel)}" data-omzet="${rp(
        p.omzet
      )}" data-count="${p.count}">
          <line class="trend-guide" x1="${p.x.toFixed(1)}" y1="${padT}" x2="${p.x.toFixed(
        1
      )}" y2="${baseY}" />
          ${
            valText && p.showLabel
              ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 9).toFixed(
                  1
                )}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--ink-muted)">${valText}</text>`
              : ""
          }
          <circle class="trend-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(
        1
      )}" r="${r}" fill="${
        p.isLast ? "var(--lime)" : "var(--surface)"
      }" stroke="var(--ink)" stroke-width="2" />
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(
        1
      )}" r="14" fill="transparent" class="trend-hit" />
          ${
            p.showLabel
              ? `<text x="${p.x.toFixed(1)}" y="${
                  H - 6
                }" text-anchor="middle" font-size="10.5" font-weight="${
                  p.isLast ? "700" : "500"
                }" fill="var(--ink-muted)">${esc(p.label)}</text>`
              : ""
          }
        </g>
      `;
    })
    .join("");

  const totalRange = buckets.reduce((a, d) => a + d.omzet, 0);
  const titleSub =
    range === "7d"
      ? "Total 7 hari"
      : range === "1m"
      ? "Total 30 hari"
      : "Total 12 bulan";

  const rangeTabs: Array<[TrendRange, string]> = [
    ["7d", "7H"],
    ["1m", "1B"],
    ["1y", "1T"],
  ];

  return `
    <div class="bento-card chart-card" id="trend-card">
      <div class="chart-head">
        <div>
          <h3>Tren Pemasukan</h3>
          <span class="muted">${titleSub}: <b class="mono">${rp(totalRange)}</b></span>
        </div>
        <div class="trend-head-right">
          <span class="soft-chip" id="trend-live-pill">Arahkan ke titik</span>
          <div class="pill-tabs mini-tabs">
            ${rangeTabs
              .map(
                ([id, lbl]) =>
                  `<button type="button" class="pill-tab ${
                    range === id ? "active" : ""
                  }" data-trend-range="${id}">${lbl}</button>`
              )
              .join("")}
          </div>
        </div>
      </div>
      <div class="svg-wrap">
        <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="Grafik garis tren pemasukan">
          <defs>
            <linearGradient id="limeArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#c6ff5e" stop-opacity="0.48"/>
              <stop offset="100%" stop-color="#c6ff5e" stop-opacity="0.02"/>
            </linearGradient>
          </defs>
          ${gridLines}
          <path class="trend-area" d="${areaPath}" fill="url(#limeArea)" />
          <path class="trend-line" pathLength="100" d="${linePath}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
          ${nodes}
        </svg>
      </div>
    </div>
  `;
}

export function renderServicePieChart(orders: Order[]): string {
  const active = orders.filter((o) => o.status !== "Dibatalkan");
  const counts: Record<string, number> = {};

  active.forEach((o) => {
    orderItems(o).forEach((it) => {
      const name = (it.layanan || "Lainnya").trim();
      counts[name] = (counts[name] || 0) + 1;
    });
  });

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const total = sorted.reduce((a, [, v]) => a + v, 0);

  if (total === 0) {
    return `
      <div class="bento-card chart-card">
        <div class="chart-head">
          <div>
            <h3>Distribusi Tipe Cuci</h3>
            <span class="muted">Proporsi layanan dipesan</span>
          </div>
          <span class="soft-chip">Pie Chart</span>
        </div>
        <div class="pie-empty">
          <svg width="110" height="110" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="44" fill="none" stroke="var(--surface-alt)" stroke-width="18" />
          </svg>
          <span class="muted">Belum ada data pesanan layanan.</span>
        </div>
      </div>
    `;
  }

  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((a, [, v]) => a + v, 0);
  if (rest > 0) top.push(["Lainnya", rest]);

  const R = 50;
  const CX = 75;
  const CY = 75;
  const CIRC = 2 * Math.PI * R;
  let offset = 0;

  const slices = top
    .map(([label, val], idx) => {
      const frac = val / total;
      const len = frac * CIRC;
      const pct = Math.round(frac * 100);
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      const seg = `<circle class="pie-seg" data-pie-idx="${idx}" data-pie-label="${esc(
        label
      )}" data-pie-val="${val}" data-pie-pct="${pct}" cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${color}" stroke-dasharray="${len.toFixed(
        2
      )} ${(CIRC - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(
        2
      )}" transform="rotate(-90 ${CX} ${CY})" />`;
      offset += len;
      return seg;
    })
    .join("");

  const legend = top
    .map(([label, val], idx) => {
      const pct = Math.round((val / total) * 100);
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      return `
        <div class="pie-leg-row" data-pie-idx="${idx}" data-pie-label="${esc(
        label
      )}" data-pie-val="${val}" data-pie-pct="${pct}">
          <span class="pie-dot" style="background:${color}"></span>
          <span class="pie-lbl">${esc(label)}</span>
          <b class="mono">${val} (${pct}%)</b>
        </div>
      `;
    })
    .join("");

  return `
    <div class="bento-card chart-card" id="pie-card" data-pie-total="${total}">
      <div class="chart-head">
        <div>
          <h3>Distribusi Tipe Cuci</h3>
          <span class="muted">Total <b class="mono">${total}</b> pasang</span>
        </div>
        <span class="soft-chip" id="pie-live-pill">Pie Chart</span>
      </div>
      <div class="pie-body">
        <svg viewBox="0 0 150 150" class="pie-svg" role="img" aria-label="Pie chart distribusi tipe cuci sepatu">
          ${slices}
          <text id="pie-center-num" x="${CX}" y="${CY + 3}" text-anchor="middle" font-size="22" font-weight="700" fill="var(--ink)">${total}</text>
          <text id="pie-center-sub" x="${CX}" y="${CY + 18}" text-anchor="middle" font-size="9" font-weight="600" fill="var(--ink-muted)">PASANG</text>
        </svg>
        <div class="pie-legend">${legend}</div>
      </div>
    </div>
  `;
}

export function bindCharts(onRangeChange?: (r: TrendRange) => void): void {
  document.querySelectorAll<HTMLButtonElement>("[data-trend-range]").forEach((btn) => {
    btn.onclick = () => {
      if (onRangeChange) onRangeChange(btn.dataset.trendRange as TrendRange);
    };
  });

  // Interactive Line Chart
  const trendPill = document.getElementById("trend-live-pill");
  const trendPts = document.querySelectorAll<SVGGElement>(".trend-pt");
  trendPts.forEach((pt) => {
    const activate = () => {
      trendPts.forEach((x) => x.classList.remove("active"));
      pt.classList.add("active");
      if (trendPill) {
        trendPill.textContent = `${pt.dataset.label} · ${pt.dataset.omzet} (${pt.dataset.count} order)`;
        trendPill.classList.add("lime-pill");
      }
    };
    const reset = () => {
      pt.classList.remove("active");
      if (trendPill) {
        trendPill.textContent = "Arahkan ke titik";
        trendPill.classList.remove("lime-pill");
      }
    };
    pt.addEventListener("mouseenter", activate);
    pt.addEventListener("click", activate);
    pt.addEventListener("mouseleave", reset);
  });

  // Interactive Pie Chart
  const pieCard = document.getElementById("pie-card");
  if (!pieCard) return;
  const total = pieCard.dataset.pieTotal || "0";
  const cNum = document.getElementById("pie-center-num");
  const cSub = document.getElementById("pie-center-sub");
  const piePill = document.getElementById("pie-live-pill");
  const segs = pieCard.querySelectorAll<SVGCircleElement>(".pie-seg");
  const legs = pieCard.querySelectorAll<HTMLElement>(".pie-leg-row");

  const highlightPie = (idx: string, label: string, val: string, pct: string) => {
    pieCard.classList.add("has-focus");
    segs.forEach((s) => s.classList.toggle("active", s.dataset.pieIdx === idx));
    legs.forEach((l) => l.classList.toggle("active", l.dataset.pieIdx === idx));
    if (cNum) cNum.textContent = val;
    if (cSub) cSub.textContent = `${pct}%`;
    if (piePill) {
      piePill.textContent = label;
      piePill.classList.add("lime-pill");
    }
  };

  const resetPie = () => {
    pieCard.classList.remove("has-focus");
    segs.forEach((s) => s.classList.remove("active"));
    legs.forEach((l) => l.classList.remove("active"));
    if (cNum) cNum.textContent = total;
    if (cSub) cSub.textContent = "PASANG";
    if (piePill) {
      piePill.textContent = "Pie Chart";
      piePill.classList.remove("lime-pill");
    }
  };

  [...segs, ...legs].forEach((el) => {
    const idx = el.dataset.pieIdx || "";
    const label = el.dataset.pieLabel || "";
    const val = el.dataset.pieVal || "";
    const pct = el.dataset.piePct || "";
    el.addEventListener("mouseenter", () => highlightPie(idx, label, val, pct));
    el.addEventListener("click", () => highlightPie(idx, label, val, pct));
    el.addEventListener("mouseleave", resetPie);
  });
}
