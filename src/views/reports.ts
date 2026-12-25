import { state, togglePayrollDone } from "../store";
import { icons } from "../ui/icons";
import { confirmModal } from "../ui/modal";
import { toast } from "../ui/toast";
import {
  buildPeriods,
  calcPeriodReport,
  type PeriodRange,
  type PeriodReport,
} from "../utils/calc";
import { dmy, esc, rp, ymd } from "../utils/format";
import {
  buildReportCSV,
  buildReportPDF,
  triggerDownload,
} from "../utils/report-pdf";

export type ReportTab = "harian" | "per" | null;

let lapMode: ReportTab = null;
let lapDate = ymd(new Date());
let perIdx = 0;
let custRange = { a: "", b: "" };
let lastReport: PeriodReport | null = null;

export function getReportTab(): ReportTab {
  return lapMode;
}

export function setReportTab(tab: ReportTab): void {
  lapMode = tab;
}

function tableCard(headers: string[], rowsHtml: string): string {
  return `
    <div class="card scroll">
      <table>
        <thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rowsHtml ||
    `<tr><td colspan="${headers.length}" class="muted">Tidak ada data</td></tr>`
    }</tbody>
      </table>
    </div>
  `;
}

function renderHarian(): string {
  const active = state.orders.filter((o) => o.status !== "Dibatalkan");
  const onDate = (iso: string | null | undefined) =>
    Boolean(iso && ymd(new Date(iso)) === lapDate);

  const masuk = active.filter((o) => onDate(o.masuk));
  const keluar = active.filter((o) => onDate(o.keluar));
  const pay = active
    .flatMap((o) => (o.payments || []).map((p) => ({ ...p, o })))
    .filter((p) => onDate(p.tgl));
  const expDay = state.expenses.filter((e) => e.tanggal === lapDate);

  const totPay = pay.reduce((a, p) => a + p.jml, 0);
  const totExp = expDay.reduce((a, e) => a + e.jumlah, 0);

  return `
    <h2 class="sec-title">Laporan Harian</h2>
    <input type="date" id="lap-date" value="${lapDate}" style="max-width:240px">

    <h2 class="sec-title">Pembayaran Masuk — ${rp(totPay)}</h2>
    ${tableCard(
    ["Kode", "Nama", "Metode", "Jumlah"],
    pay
      .map(
        (p) =>
          `<tr><td class="mono">${esc(p.o.kode)}</td><td>${esc(
            p.o.nama
          )}</td><td>${esc(p.met)}</td><td class="mono">${rp(p.jml)}</td></tr>`
      )
      .join("")
  )}

    <h2 class="sec-title">Pengeluaran Hari Ini — ${rp(totExp)}</h2>
    ${tableCard(
    ["Kategori", "Keterangan", "Nominal"],
    expDay
      .map(
        (e) =>
          `<tr><td>${esc(e.kategori)}</td><td>${esc(
            e.keterangan
          )}</td><td class="mono">${rp(e.jumlah)}</td></tr>`
      )
      .join("")
  )}

    <h2 class="sec-title">Cucian Masuk (${masuk.length})</h2>
    ${tableCard(
    ["Kode", "Nama", "Sepatu", "Layanan"],
    masuk
      .map(
        (o) =>
          `<tr><td class="mono">${esc(o.kode)}</td><td>${esc(
            o.nama
          )}</td><td>${esc(o.sepatu)}</td><td>${esc(o.layanan)}</td></tr>`
      )
      .join("")
  )}

    <h2 class="sec-title">Cucian Keluar / Diambil (${keluar.length})</h2>
    ${tableCard(
    ["Kode", "Nama", "Sepatu", "Total"],
    keluar
      .map(
        (o) =>
          `<tr><td class="mono">${esc(o.kode)}</td><td>${esc(
            o.nama
          )}</td><td>${esc(o.sepatu)}</td><td class="mono">${rp(
            o.harga
          )}</td></tr>`
      )
      .join("")
  )}
  `;
}

function renderPeriode(): string {
  const s = state.settings;
  const list = buildPeriods(state.orders, s.per_sd, s.per_ed);
  if (perIdx >= list.length) perIdx = 0;

  const P: PeriodRange =
    custRange.a && custRange.b
      ? {
        a: new Date(`${custRange.a}T00:00:00`),
        b: new Date(`${custRange.b}T23:59:59.999`),
        key: `${custRange.a}_${custRange.b}`,
      }
      : list[perIdx];

  const D = calcPeriodReport(
    state.orders,
    state.expenses,
    s,
    state.payroll,
    P,
    state.employees
  );
  lastReport = D;

  const pc = (n: number) =>
    n.toLocaleString("id-ID", { maximumFractionDigits: 2 });

  const overlapNote =
    s.per_ed >= s.per_sd
      ? `<p class="muted" style="margin-top:8px">Catatan: tanggal ${s.per_sd}–${s.per_ed} masuk ke dua periode berurutan. Anda dapat mengubahnya di menu Master & Import.</p>`
      : "";

  const doneBtn = (who: string, isDone: boolean) =>
    `<button class="btn sm ${isDone ? "" : "sec"
    }" data-done="${who}|${P.key}" type="button">${isDone ? "DONE" : "Belum"
    }</button>`;

  const tkLabel = D.usingCustomEmployees
    ? `Tenaga kerja (Custom ${D.empSalaries.length} karyawan)`
    : `Tenaga kerja (${pc(s.bagi_tk)}%)`;

  return `
    <h2 class="sec-title">Periode Laporan</h2>
    <div class="card">
      <label for="per-sel">Pilih Periode Payroll (Tgl ${s.per_sd} – ${s.per_ed})</label>
      <select id="per-sel">
        ${list
      .map(
        (p, i) =>
          `<option value="${i}" ${i === perIdx ? "selected" : ""}>${dmy(
            p.a
          )} – ${dmy(p.b)}${i === 0 ? " (berjalan)" : ""}</option>`
      )
      .join("")}
      </select>
      <div class="row" style="margin-top:8px">
        <div>
          <label for="cust-a">Rentang Kustom: Dari</label>
          <input type="date" id="cust-a" value="${custRange.a}">
        </div>
        <div>
          <label for="cust-b">Sampai</label>
          <input type="date" id="cust-b" value="${custRange.b}">
        </div>
      </div>
      ${overlapNote}
    </div>

    <h2 class="sec-title">Ringkasan</h2>
    <div class="stat-grid">
      <div class="card stat"><span>Pemasukan Diterima</span><b class="mono">${rp(D.tot)}</b></div>
      <div class="card stat"><span>Nilai Order Masuk</span><b class="mono">${rp(D.nilai)}</b></div>
      <div class="card stat"><span>Belum Dibayar</span><b class="mono">${rp(D.piut)}</b></div>
      <div class="card stat"><span>Cucian Masuk (Pasang)</span><b class="mono">${D.pasang}</b></div>
      <div class="card stat"><span>Order Keluar</span><b class="mono">${D.nok}</b></div>
      <div class="card stat"><span>Pengeluaran Riil</span><b class="mono">${rp(D.expTot)}</b></div>
    </div>

    <h2 class="sec-title">Perhitungan Laba (${s.expense_mode === "replace_bahan"
      ? "Mode: Pengeluaran Riil Menggantikan Bahan %"
      : "Mode: Pengeluaran Riil Setelah HPP %"
    })</h2>
    <div class="card scroll">
      <table>
        <tbody>
          <tr><td>Omzet (${s.bagi_basis === "nilai" ? "Nilai Order" : "Pemasukan Diterima"})</td><td class="mono">${rp(D.om)}</td></tr>
          ${s.expense_mode === "replace_bahan"
      ? `
            <tr><td>${tkLabel}</td><td class="mono">${rp(D.tk)}</td></tr>
            <tr><td>Pengeluaran operasional riil</td><td class="mono">${rp(D.expTot)}</td></tr>
          `
      : `
            <tr><td>HPP operasional${D.usingCustomEmployees ? " (Bahan + Custom TK)" : ` (${pc(s.bagi_bahan + s.bagi_tk)}%)`}</td><td class="mono">${rp(D.hpp)}</td></tr>
            <tr><td class="muted">1. Bahan & operasional (${pc(s.bagi_bahan)}%)</td><td class="mono">${rp(D.bb)}</td></tr>
            <tr><td class="muted">2. ${tkLabel}</td><td class="mono">${rp(D.tk)}</td></tr>
            <tr><td>Laba sebelum biaya lain</td><td class="mono">${rp(D.lb)}</td></tr>
            <tr><td>Pengeluaran operasional riil</td><td class="mono">${rp(D.expTot)}</td></tr>
          `
    }
          <tr><td><strong>Laba Final</strong></td><td class="mono"><strong>${rp(D.fin)}</strong></td></tr>
        </tbody>
      </table>
    </div>

    <h2 class="sec-title">Pembagian Profit CSC · ${dmy(P.a)} – ${dmy(P.b)}</h2>
    <div class="card scroll">
      <table>
        <thead><tr><th>Keterangan</th><th>Fajrin</th><th>Ayong</th></tr></thead>
        <tbody>
          <tr><td>Margin usaha bersih (${rp(D.fin)})</td><td></td><td></td></tr>
          <tr><td>Bagian ${pc(s.bagi_f)}%</td><td class="mono">${rp(D.fj)}</td><td></td></tr>
          <tr><td>Bagian ${pc(100 - s.bagi_f)}%</td><td></td><td class="mono">${rp(D.ay)}</td></tr>
          <tr><td><strong>Grand Total</strong></td><td class="mono"><strong>${rp(D.fj)}</strong></td><td class="mono"><strong>${rp(D.ay)}</strong></td></tr>
          <tr><td>Status Pencairan</td><td>${doneBtn("f", D.dn.f)}</td><td>${doneBtn("a", D.dn.a)}</td></tr>
        </tbody>
      </table>
    </div>

    ${D.empSalaries.length
      ? `
    <h2 class="sec-title">Gaji Karyawan (${D.empSalaries.length})</h2>
    <div class="card scroll">
      <table>
        <thead><tr><th>Nama</th><th>Posisi</th><th>Gaji</th><th>Status</th></tr></thead>
        <tbody>
          ${D.empSalaries
        .map(
          (item) => `
            <tr>
              <td><strong>${esc(item.emp.nama)}</strong></td>
              <td>${esc(item.emp.posisi || "-")}</td>
              <td class="mono">${rp(item.total)}</td>
              <td>${doneBtn(item.emp.id, item.done)}</td>
            </tr>
          `
        )
        .join("")}
        </tbody>
      </table>
    </div>
    `
      : ""
    }

    <h2 class="sec-title">Pemasukan per Metode</h2>
    ${tableCard(
      ["Metode", "Jumlah"],
      Object.keys(D.met)
        .map((k) => `<tr><td>${esc(k)}</td><td class="mono">${rp(D.met[k])}</td></tr>`)
        .join("")
    )}

    <h2 class="sec-title">Rekap per Layanan</h2>
    ${tableCard(
      ["Layanan", "Pasang", "Nilai"],
      Object.keys(D.lay)
        .map(
          (k) =>
            `<tr><td>${esc(k)}</td><td class="mono">${D.lay[k].n}</td><td class="mono">${rp(
              D.lay[k].t
            )}</td></tr>`
        )
        .join("")
    )}

    <div class="acts" style="margin-top:16px">
      <button class="btn" id="btn-per-pdf" type="button">UNDUH PDF</button>
      <button class="btn sec" id="btn-per-csv" type="button">UNDUH CSV</button>
    </div>
  `;
}

function renderReportHub(): string {
  return `
    <div class="page-medium">
      <div class="sec-head">
        <div>
          <h2 class="sec-title">Laporan Keuangan</h2>
          <p class="muted" style="margin:4px 0 0">Pilih jenis laporan yang ingin dibuka terlebih dahulu.</p>
        </div>
      </div>

      <div class="bento-2" style="margin-top:16px">
        <div class="bento-card lime-card lead-card" data-lap-mode="harian" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip dark-ink">Harian</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Laporan Harian</div>
            <div class="task-sub" style="margin-top:6px">
              Lihat pembayaran masuk, pengeluaran operasional, cucian masuk, dan cucian keluar pada tanggal tertentu.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Buka Harian</span>
            <span class="circle-action-dark">${icons.calendar()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-lap-mode="per" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">Payroll</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Laporan Periode Gaji</div>
            <div class="task-sub" style="margin-top:6px">
              Rekap omzet, HPP &amp; pengeluaran riil, pembagian profit Fajrin &amp; Ayong, status DONE, dan ekspor PDF/CSV.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Buka Periode</span>
            <span class="circle-action-dark">${icons.lap()}</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderReports(): string {
  if (!lapMode) {
    return renderReportHub();
  }

  return `
    <div class="page-medium">
      <div class="sec-head">
        <h2 class="sec-title">${lapMode === "per" ? "Laporan Periode Gaji" : "Laporan Harian"}</h2>
      </div>
      ${lapMode === "per" ? renderPeriode() : renderHarian()}
    </div>
  `;
}

export function bindReports(rerender: () => void): void {
  document.querySelectorAll<HTMLElement>("[data-lap-mode]").forEach((b) => {
    b.onclick = () => {
      lapMode = b.dataset.lapMode as ReportTab;
      rerender();
    };
  });

  if (!lapMode) return;

  const ld = document.getElementById("lap-date") as HTMLInputElement | null;
  if (ld) {
    ld.onchange = () => {
      lapDate = ld.value || ymd(new Date());
      rerender();
    };
  }

  const ps = document.getElementById("per-sel") as HTMLSelectElement | null;
  if (ps) {
    ps.onchange = () => {
      perIdx = Number(ps.value) || 0;
      custRange = { a: "", b: "" };
      rerender();
    };
  }

  ["cust-a", "cust-b"].forEach((id) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) {
      el.onchange = () => {
        custRange[id === "cust-a" ? "a" : "b"] = el.value;
        rerender();
      };
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-done]").forEach((b) => {
    b.onclick = async () => {
      const [who, key] = b.dataset.done!.split("|");
      const currentlyDone = b.textContent?.trim() === "DONE";
      if (currentlyDone) {
        const ok = await confirmModal({
          title: "Batalkan Status DONE?",
          message: "Status pencairan akan dikembalikan ke Belum.",
          confirmText: "Ya, Ubah ke Belum",
        });
        if (!ok) return;
      }
      await togglePayrollDone(key, who);
      toast(currentlyDone ? "Status diubah ke Belum" : "Status pencairan ditandai DONE");
    };
  });

  const pdfBtn = document.getElementById("btn-per-pdf") as HTMLButtonElement | null;
  if (pdfBtn) {
    pdfBtn.onclick = async () => {
      if (!lastReport) return;
      pdfBtn.disabled = true;
      toast("Membuat PDF...");
      try {
        const res = await buildReportPDF(lastReport, state.settings);
        triggerDownload(res.blob, res.fn);
        toast("PDF diunduh");
      } catch {
        toast("Gagal membuat PDF");
      } finally {
        pdfBtn.disabled = false;
      }
    };
  }

  const csvBtn = document.getElementById("btn-per-csv");
  if (csvBtn) {
    csvBtn.onclick = () => {
      if (!lastReport) return;
      const res = buildReportCSV(lastReport);
      triggerDownload(res.blob, res.fn);
      toast("CSV diunduh");
    };
  }
}
