import type { Settings } from "../types";
import type { PeriodReport } from "./calc";
import { orderDibayar, orderSisa } from "./calc";
import { dmy, rp, ymd } from "./format";
import { loadImg } from "./nota-png";

interface PdfPage {
  jpg: Uint8Array;
  w: number;
  h: number;
}

function mkPDF(pg: PdfPage[]): Blob {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const off: number[] = [];
  let len = 0;
  const N = 2 + pg.length * 3;

  const add = (d: string | Uint8Array) => {
    const u = typeof d === "string" ? enc.encode(d) : d;
    parts.push(u.buffer as ArrayBuffer);
    len += u.length;
  };
  const obj = (n: number, b: string) => {
    off[n] = len;
    add(`${n} 0 obj\n${b}\nendobj\n`);
  };

  add("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(
    2,
    `<< /Type /Pages /Count ${pg.length} /Kids [${pg
      .map((_, i) => `${3 + i * 3} 0 R`)
      .join(" ")}] >>`
  );

  pg.forEach((p, i) => {
    const a = 3 + i * 3;
    const cs = "q 595 0 0 842 0 0 cm /Im0 Do Q";
    obj(
      a,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${
        a + 2
      } 0 R >> >> /Contents ${a + 1} 0 R >>`
    );
    obj(a + 1, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    off[a + 2] = len;
    add(
      `${a + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${
        p.h
      } /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${
        p.jpg.length
      } >>\nstream\n`
    );
    add(p.jpg);
    add("\nendstream\nendobj\n");
  });

  const xr = len;
  add(`xref\n0 ${N + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= N; n++) {
    add(String(off[n]).padStart(10, "0") + " 00000 n \n");
  }
  add(`trailer\n<< /Size ${N + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}

export async function buildReportPDF(
  D: PeriodReport,
  settings: Settings
): Promise<{ blob: Blob; fn: string }> {
  const P = D.P;
  const W = 1240;
  const H = 1754;
  const M = 90;
  const cv: HTMLCanvasElement[] = [];
  let c!: HTMLCanvasElement;
  let g!: CanvasRenderingContext2D;
  let y = M;

  const F = (wt: number, px: number) =>
    `${wt} ${px}px system-ui,Arial,sans-serif`;

  const newPage = () => {
    c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, H);
    cv.push(c);
    y = M;
  };

  const need = (h: number) => {
    if (y + h > H - M - 30) newPage();
  };

  const fitT = (
    t: string,
    x: number,
    yy: number,
    w: number,
    px: number,
    wt: number,
    al: CanvasTextAlign,
    col = "#000"
  ) => {
    let s = px;
    g.font = F(wt, s);
    while (g.measureText(t).width > w && s > 13) {
      s -= 1;
      g.font = F(wt, s);
    }
    g.fillStyle = col;
    g.textAlign = al;
    g.fillText(t, x, yy);
  };

  const h2 = (t: string) => {
    need(110);
    y += 34;
    fitT(t.toUpperCase(), M, y + 24, W - 2 * M, 24, 700, "left");
    y += 36;
    g.fillStyle = "#000";
    g.fillRect(M, y, W - 2 * M, 3);
    y += 10;
  };

  const table = (
    hd: string[] | null,
    rows: (string | number)[][],
    wd: number[],
    al: ("l" | "r")[],
    bold?: number[]
  ) => {
    const rh = 46;
    const dr = (r: (string | number)[], b: boolean) => {
      need(rh);
      let x = M;
      r.forEach((t, k) => {
        fitT(
          String(t),
          al[k] === "r" ? x + wd[k] - 12 : x + 12,
          y + 31,
          wd[k] - 24,
          24,
          b ? 700 : 400,
          al[k] === "r" ? "right" : "left"
        );
        x += wd[k];
      });
      g.fillStyle = "#ccc";
      g.fillRect(M, y + rh - 1, W - 2 * M, 1);
      y += rh;
    };
    if (hd) dr(hd, true);
    rows.forEach((r, i) => dr(r, Boolean(bold && bold.includes(i))));
    if (!rows.length) dr(["Tidak ada data"], false);
  };

  newPage();
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, 240);
  const lg = await loadImg("/icons/logo-full.webp");
  if (lg) {
    const lw = 300;
    g.drawImage(
      lg,
      M,
      (240 - (lg.height * lw) / lg.width) / 2,
      lw,
      (lg.height * lw) / lg.width
    );
  }
  g.fillStyle = "#fff";
  g.textAlign = "right";
  g.font = F(700, 46);
  g.fillText("LAPORAN PERIODE GAJI", W - M, 115);
  g.font = F(400, 28);
  g.fillText(`${dmy(P.a)} – ${dmy(P.b)}`, W - M, 165);

  y = 270;
  const pc = (n: number) =>
    n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  const lw2 = [700, 360];
  const R: ("l" | "r")[] = ["l", "r"];

  h2("Ringkasan");
  table(
    null,
    [
      ["Pemasukan diterima", rp(D.tot)],
      ["Nilai order masuk", rp(D.nilai)],
      ["Belum dibayar", rp(D.piut)],
      ["Cucian Masuk (pasang)", D.pasang],
      ["Order keluar", D.nok],
      ["Pengeluaran operasional riil", rp(D.expTot)],
    ],
    lw2,
    R
  );

  h2("Perhitungan laba");
  const labaRows =
    settings.expense_mode === "replace_bahan"
      ? [
          ["Omzet", rp(D.om)],
          [`Tenaga kerja (${pc(settings.bagi_tk)}%)`, rp(D.tk)],
          ["Pengeluaran operasional riil", rp(D.expTot)],
          ["Laba final", rp(D.fin)],
        ]
      : [
          ["Omzet", rp(D.om)],
          [
            `HPP operasional ${pc(settings.bagi_bahan + settings.bagi_tk)}%`,
            rp(D.hpp),
          ],
          [
            `    1. Bahan & operasional (${pc(settings.bagi_bahan)}%)`,
            rp(D.bb),
          ],
          [`    2. Tenaga kerja (${pc(settings.bagi_tk)}%)`, rp(D.tk)],
          ["Laba sebelum biaya lain", rp(D.lb)],
          ["Pengeluaran operasional riil", rp(D.expTot)],
          ["Laba final", rp(D.fin)],
        ];
  table(null, labaRows, lw2, R, [labaRows.length - 1]);

  h2("Pembagian profit CSC");
  table(
    ["Biaya", "Fajrin", "Ayong"],
    [
      [`Margin usaha bersih (${rp(D.fin)})`, "", ""],
      [`Bagian ${pc(settings.bagi_f)}%`, rp(D.fj), ""],
      [`Bagian ${pc(100 - settings.bagi_f)}%`, "", rp(D.ay)],
      ["Grand total", rp(D.fj), rp(D.ay)],
      ["Keterangan", D.dn.f ? "DONE" : "Belum", D.dn.a ? "DONE" : "Belum"],
    ],
    [600, 230, 230],
    ["l", "r", "r"],
    [3]
  );

  if (D.empSalaries.length > 0) {
    h2(`Gaji karyawan (${D.empSalaries.length})`);
    table(
      ["Nama", "Posisi", "Gaji", "Status"],
      D.empSalaries.map((item) => [
        item.emp.nama,
        item.emp.posisi || "-",
        rp(item.total),
        item.done ? "DONE" : "Belum",
      ]),
      [340, 260, 280, 180],
      ["l", "l", "r", "r"]
    );
  }

  h2("Pemasukan per metode");
  table(
    ["Metode", "Jumlah"],
    Object.keys(D.met).map((k) => [k, rp(D.met[k])]),
    lw2,
    R
  );

  h2("Rekap per layanan");
  table(
    ["Layanan", "Pasang", "Nilai"],
    Object.keys(D.lay).map((k) => [k, D.lay[k].n, rp(D.lay[k].t)]),
    [600, 160, 300],
    ["l", "r", "r"]
  );

  h2(`Daftar pembayaran (${D.pay.length})`);
  table(
    ["Tanggal", "Kode", "Nama", "Metode", "Jumlah"],
    D.pay.map((p) => [
      dmy(new Date(p.tgl)),
      p.o.kode,
      p.o.nama,
      p.met,
      rp(p.jml),
    ]),
    [190, 230, 300, 140, 200],
    ["l", "l", "l", "l", "r"]
  );

  const pg: PdfPage[] = [];
  for (let i = 0; i < cv.length; i++) {
    const k = cv[i];
    const q = k.getContext("2d")!;
    q.font = F(400, 20);
    q.fillStyle = "#555";
    q.textAlign = "center";
    q.fillText(
      `Cungking.Shoescleaning · Laporan ${dmy(P.a)} – ${dmy(P.b)} · Halaman ${
        i + 1
      }/${cv.length}`,
      W / 2,
      H - 50
    );
    const b = await new Promise<Blob | null>((resolve) =>
      k.toBlob(resolve, "image/jpeg", 0.92)
    );
    if (b) {
      pg.push({ jpg: new Uint8Array(await b.arrayBuffer()), w: W, h: H });
    }
  }

  return {
    blob: mkPDF(pg),
    fn: `laporan-periode-${ymd(P.a)}_sd_${ymd(P.b)}.pdf`,
  };
}

export function buildReportCSV(D: PeriodReport): { blob: Blob; fn: string } {
  const q = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const rows = [
    [
      "Kode",
      "Tgl Masuk",
      "Nama",
      "Sepatu",
      "Layanan",
      "Total",
      "Dibayar",
      "Sisa",
      "Status",
      "Tgl Keluar",
    ],
    ...D.oi.map((o) => [
      o.kode,
      ymd(new Date(o.masuk)),
      o.nama,
      o.sepatu,
      o.layanan,
      o.harga,
      orderDibayar(o),
      orderSisa(o),
      o.status,
      o.keluar ? ymd(new Date(o.keluar)) : "",
    ]),
  ];

  const blob = new Blob(
    ["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\n")],
    { type: "text/csv" }
  );
  return {
    blob,
    fn: `laporan-${ymd(D.P.a)}_sd_${ymd(D.P.b)}.csv`,
  };
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
