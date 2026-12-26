import type { NotaTheme, Order, Service, Settings } from "../types";
import { orderDeadline, orderDibayar, orderItems, orderSisa } from "./calc";
import { idrDot, rp, tglLong } from "./format";

export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function resolveNotaAccounts(settings: Settings): string[] {
  if (Array.isArray(settings.nota_accounts)) {
    return settings.nota_accounts.map((x) => x.trim()).filter(Boolean);
  }
  return [settings.rekening_bca, settings.rekening_seabank]
    .map((x) => (x || "").trim())
    .filter(Boolean);
}

export function resolveNotaSocials(settings: Settings): string[] {
  if (Array.isArray(settings.nota_socials)) {
    return settings.nota_socials.map((x) => x.trim()).filter(Boolean);
  }
  const ig = (settings.nota_ig || "@cungking.shoescleaning").trim();
  return ig ? [ig] : [];
}

function getNotaConfig(settings: Settings) {
  return {
    title: (settings.nota_title || "SERVICE RECEIPT").trim(),
    greeting: (settings.nota_greeting || "Yth.").trim(),
    qrisLabel: (settings.nota_qris_label || "SCAN QRIS — ASK US FOR THE QR").trim(),
    footerTitle: (settings.nota_footer_title || "THANKS FOR THE TRUST.").trim(),
    footerSub: (settings.nota_footer_sub || "Your Kicks Deserve The Best Care").trim(),
    tagline: (settings.nota_tagline || "‘At Least. Keep It Clean’").trim(),
    accounts: resolveNotaAccounts(settings),
    socials: resolveNotaSocials(settings),
    note: (settings.nota_note || "").trim(),
    showKode: Boolean(settings.nota_show_kode),
    theme: (settings.nota_theme || "teal") as NotaTheme,
    bg1: settings.nota_bg_1 || "#0b1113",
    bg2: settings.nota_bg_2 || "#243234",
    bg3: settings.nota_bg_3 || "#4a6566",
    logo: settings.nota_logo || "",
    qrisImg: settings.nota_qris_img || "",
  };
}

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0.2;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function getThemeColors(cfg: ReturnType<typeof getNotaConfig>) {
  if (cfg.theme === "light") {
    return {
      stops: ["#f6f8f6", "#e9efea", "#dbe5de"] as [string, string, string],
      ink: "#10191b",
      tableBorder: "rgba(16,25,27,.18)",
      thBg: "#10191b",
      thInk: "#ffffff",
      tdBg: "#ffffff",
      tdInk: "#10191b",
      boxBg: "#ffffff",
      boxBorder: "rgba(16,25,27,.15)",
    };
  }
  if (cfg.theme === "mono") {
    return {
      stops: ["#0a0a0a", "#1e1e1e", "#363636"] as [string, string, string],
      ink: "#ffffff",
      tableBorder: "rgba(255,255,255,.35)",
      thBg: "#8d9898",
      thInk: "#10191b",
      tdBg: "#141414",
      tdInk: "#ffffff",
      boxBg: "#ffffff",
      boxBorder: "transparent",
    };
  }
  if (cfg.theme === "custom") {
    const isLightBg = hexLuminance(cfg.bg2) > 0.62;
    return {
      stops: [cfg.bg1, cfg.bg2, cfg.bg3] as [string, string, string],
      ink: isLightBg ? "#10191b" : "#ffffff",
      tableBorder: isLightBg ? "rgba(16,25,27,.2)" : "rgba(255,255,255,.35)",
      thBg: isLightBg ? "#10191b" : "#8d9898",
      thInk: isLightBg ? "#ffffff" : "#10191b",
      tdBg: isLightBg ? "#ffffff" : "#10191b",
      tdInk: isLightBg ? "#10191b" : "#ffffff",
      boxBg: "#ffffff",
      boxBorder: isLightBg ? "rgba(16,25,27,.15)" : "transparent",
    };
  }
  return {
    stops: ["#0b1113", "#243234", "#4a6566"] as [string, string, string],
    ink: "#ffffff",
    tableBorder: "rgba(255,255,255,.35)",
    thBg: "#8d9898",
    thInk: "#10191b",
    tdBg: "#10191b",
    tdInk: "#ffffff",
    boxBg: "#ffffff",
    boxBorder: "transparent",
  };
}

function wrapTextLines(
  g: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (g.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function buildNotaText(
  o: Order,
  settings: Settings,
  services: Service[] = []
): string {
  const cfg = getNotaConfig(settings);
  const deadline = orderDeadline(o, services);
  const lines = orderItems(o)
    .map((x, i) => `${i + 1}. ${x.sepatu}\n    ${x.layanan} - ${rp(x.harga)}`)
    .join("\n");
  const s = orderSisa(o);
  const b = orderDibayar(o);

  return [
    `*${cfg.title}*`,
    "*Cungking.ShoesCleaning*",
    "_clean & care your fav shoes_",
    "",
    cfg.greeting,
    "Nama : " + o.nama,
    "Alamat : " + (o.alamat || "-"),
    "Nomor Hp : " + (o.wa || "-"),
    "Tanggal : " + tglLong(o.masuk),
    "Estimasi Selesai : " + tglLong(deadline),
    "No. Order : " + o.kode,
    "",
    lines,
    "",
    "*TOTAL : " + rp(o.harga) + "*",
    ...(b > 0 ? ["Dibayar : " + rp(b)] : []),
    s > 0 ? "*Sisa : " + rp(s) + "*" : "*LUNAS*",
    "",
    ...(cfg.accounts.length > 0 ? ["Via Transfer:", ...cfg.accounts] : []),
    ...(cfg.qrisLabel ? [cfg.qrisLabel] : []),
    ...(cfg.note ? ["", `Catatan: ${cfg.note}`] : []),
    "",
    `*${cfg.footerTitle}*`,
    cfg.footerSub,
    cfg.tagline,
    ...cfg.socials,
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n");
}

const ACCOUNT_COLORS = ["#0a3a8a", "#e8590c", "#0f766e", "#6d28d9", "#111827"];

export async function generateNotaPNG(
  o: Order,
  settings: Settings,
  services: Service[] = []
): Promise<{ blob: Blob; url: string }> {
  try {
    await document.fonts.load("600 40px Oswald");
  } catch {
    // Fallback to system font
  }

  const cfg = getNotaConfig(settings);
  const pal = getThemeColors(cfg);
  const hasNote = cfg.note.length > 0;
  const hasQrisImg = cfg.qrisImg.length > 0;

  const it = orderItems(o);
  const W = 1400;
  const X = 90;
  const RW = W - 2 * X;
  const Ty = 430;
  const rh = 70;
  const Te = Ty + rh + it.length * rh;
  const By = Te + 44;

  const F = (wt: number, px: number, fam?: string) =>
    `${wt} ${px}px ${fam || "system-ui,Arial,sans-serif"}`;
  const HF = 'Oswald,"Arial Narrow",Impact,sans-serif';

  // Measure left and right column heights first so nothing ever clips or overlaps
  const measureCanvas = document.createElement("canvas");
  const mg = measureCanvas.getContext("2d")!;
  mg.font = F(500, 24);
  const noteLines = hasNote ? wrapTextLines(mg, `Catatan: ${cfg.note}`, 640, 3) : [];

  const accRowH = 86;
  const accBoxH = cfg.accounts.length > 0 ? 22 + cfg.accounts.length * accRowH : 0;

  let leftEndY = By;
  if (cfg.accounts.length > 0) {
    leftEndY += 32 + accBoxH + 44;
  }
  if (cfg.qrisLabel) {
    leftEndY += 34;
  }
  if (hasQrisImg) {
    leftEndY += 238;
  }
  if (noteLines.length > 0) {
    leftEndY += 24 + noteLines.length * 32;
  }

  let rightEndY = By + 150 + 68 + 42 + 56 + 48;
  if (cfg.socials.length > 0) {
    rightEndY += cfg.socials.length * 46;
  }

  const H = Math.max(leftEndY, rightEndY) + 46;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, pal.stops[0]);
  bg.addColorStop(0.55, pal.stops[1]);
  bg.addColorStop(1, pal.stops[2]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const T = (
    t: string,
    x: number,
    y: number,
    font: string,
    col = pal.ink,
    al: CanvasTextAlign = "left"
  ) => {
    g.font = font;
    g.fillStyle = col;
    g.textAlign = al;
    g.fillText(t, x, y);
  };

  const fit = (
    t: string,
    x: number,
    y: number,
    w: number,
    px: number,
    wt: number,
    al: CanvasTextAlign = "left",
    col = pal.ink
  ) => {
    let s = px;
    g.font = F(wt, s);
    while (g.measureText(t).width > w && s > 14) {
      s -= 2;
      g.font = F(wt, s);
    }
    g.fillStyle = col;
    g.textAlign = al;
    g.fillText(t, x, y);
  };

  // Header title (bounded to 850px so it never collides with logo on the right)
  let titlePx = 104;
  g.font = F(700, titlePx, HF);
  while (g.measureText(cfg.title).width > 850 && titlePx > 42) {
    titlePx -= 4;
    g.font = F(700, titlePx, HF);
  }
  g.lineWidth = 3;
  g.strokeStyle = pal.ink;
  g.textAlign = "left";
  g.strokeText(cfg.title, X, 175);

  const lg = await loadImg(cfg.logo || "/icons/logo-full.webp");
  if (lg) {
    const maxW = 330;
    const maxH = 175;
    const scale = Math.min(maxW / lg.width, maxH / lg.height);
    const drawW = lg.width * scale;
    const drawH = lg.height * scale;
    g.drawImage(lg, W - X - drawW, 50, drawW, drawH);
  }

  T(cfg.greeting, X, 240, F(700, 36));
  [
    ["Nama", o.nama],
    ["Alamat", o.alamat || "-"],
    ["Nomor Hp", o.wa || "-"],
  ].forEach((r, i) => {
    const y = 300 + i * 46;
    T(r[0], X, y, F(700, 32));
    T(":", X + 210, y, F(400, 32));
    fit(r[1], X + 240, y, 500, 32, 400);
  });

  const deadline = orderDeadline(o, services);
  // Right-aligned metadata bounded to 430px so it never touches customer fields
  if (cfg.showKode) {
    fit("No. Order : " + o.kode, W - X, 304, 430, 26, 600, "right", pal.ink);
  }
  fit("Tanggal : " + tglLong(o.masuk), W - X, 348, 430, 30, 700, "right", pal.ink);
  fit("Estimasi Selesai : " + tglLong(deadline), W - X, 392, 430, 28, 700, "right", pal.ink);

  // Items table
  const cx = [X, X + 100, X + 630, X + 980, X + RW];
  g.fillStyle = pal.tableBorder;
  g.fillRect(X - 6, Ty - 6, RW + 12, rh + it.length * rh + 12);

  ["No", "Jenis Sepatu", "Treatment", "Harga"].forEach((h, k) => {
    g.fillStyle = pal.thBg;
    g.fillRect(cx[k] + 4, Ty, cx[k + 1] - cx[k] - 8, rh - 6);
    T(h, (cx[k] + cx[k + 1]) / 2, Ty + 45, F(600, 30), pal.thInk, "center");
  });

  it.forEach((x, i) => {
    const y = Ty + rh + i * rh;
    const v = [String(i + 1), x.sepatu, x.layanan, idrDot(x.harga)];
    for (let k = 0; k < 4; k++) {
      g.fillStyle = pal.tdBg;
      g.fillRect(cx[k] + 4, y, cx[k + 1] - cx[k] - 8, rh - 6);
      fit(
        v[k],
        (cx[k] + cx[k + 1]) / 2,
        y + 44,
        cx[k + 1] - cx[k] - 36,
        30,
        400,
        "center",
        pal.tdInk
      );
    }
  });

  // Left Column (x = 90..730, max width = 640px)
  let ly = By;
  if (cfg.accounts.length > 0) {
    T("Via Transfer :", X, ly + 10, F(700, 34));
    g.fillStyle = pal.boxBg;
    g.fillRect(X, ly + 30, 640, accBoxH);
    if (pal.boxBorder !== "transparent") {
      g.strokeStyle = pal.boxBorder;
      g.lineWidth = 2;
      g.strokeRect(X, ly + 30, 640, accBoxH);
    }

    cfg.accounts.forEach((acc, idx) => {
      const parts = acc.split(" a.n. ");
      const col = ACCOUNT_COLORS[idx % ACCOUNT_COLORS.length];
      const baseY = ly + 30 + 52 + idx * accRowH;
      fit(parts[0] || acc, X + 22, baseY, 596, 36, 700, "left", col);
      if (parts[1]) {
        fit("a.n. " + parts[1], X + 22, baseY + 32, 596, 24, 600, "left", "#222");
      }
    });

    ly += 30 + accBoxH + 44;
  }

  if (cfg.qrisLabel) {
    fit(cfg.qrisLabel, X, ly, 640, 30, 700, "left", pal.ink);
    ly += 22;
  }

  if (hasQrisImg) {
    const qImg = await loadImg(cfg.qrisImg);
    if (qImg) {
      const qSize = 200;
      g.fillStyle = "#ffffff";
      g.fillRect(X, ly, qSize + 16, qSize + 16);
      if (pal.boxBorder !== "transparent") {
        g.strokeStyle = pal.boxBorder;
        g.lineWidth = 2;
        g.strokeRect(X, ly, qSize + 16, qSize + 16);
      }
      g.drawImage(qImg, X + 8, ly + 8, qSize, qSize);
      ly += qSize + 32;
    }
  }

  if (noteLines.length > 0) {
    ly += 14;
    noteLines.forEach((line, idx) => {
      T(line, X, ly + idx * 32, F(500, 24), pal.ink, "left");
    });
  }

  // Right Column (x = 770..1310, max width = 540px — 40px gutter from Left Column)
  T("TOTAL :", 890, By + 82, F(700, 36), pal.ink, "right");
  g.fillStyle = pal.boxBg;
  g.fillRect(910, By + 25, W - X - 910, 84);
  if (pal.boxBorder !== "transparent") {
    g.strokeStyle = pal.boxBorder;
    g.lineWidth = 2;
    g.strokeRect(910, By + 25, W - X - 910, 84);
  }
  fit(
    "Rp " + Math.round(o.harga).toLocaleString("id-ID"),
    1110,
    By + 82,
    370,
    40,
    500,
    "center",
    "#111"
  );

  const s = orderSisa(o);
  const b = orderDibayar(o);
  const statusText =
    o.status === "Dibatalkan"
      ? "DIBATALKAN"
      : s > 0
      ? b > 0
        ? `Dibayar ${idrDot(b)}  ·  Sisa ${idrDot(s)}`
        : "Belum dibayar"
      : "LUNAS";

  let ry = By + 150;
  fit(statusText, W - X, ry, 540, 30, 700, "right", pal.ink);
  ry += 72;
  fit(cfg.footerTitle, W - X, ry, 540, 44, 700, "right", pal.ink);
  ry += 42;
  fit(cfg.footerSub, W - X, ry, 540, 28, 400, "right", pal.ink);
  ry += 62;
  fit(cfg.tagline, W - X, ry, 540, 28, 700, "right", pal.ink);
  ry += 52;

  cfg.socials.forEach((soc) => {
    fit(soc, W - X, ry, 540, 34, 700, "right", pal.ink);
    ry += 46;
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    c.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("Gagal membuat gambar nota");
  return { blob, url: c.toDataURL("image/png") };
}
