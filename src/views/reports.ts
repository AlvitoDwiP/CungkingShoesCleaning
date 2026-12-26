import {
  closePeriodBook,
  deleteExpense,
  saveExpense,
  state,
  togglePayrollDone,
} from "../store";
import { showExpenseModal } from "./expenses";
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

export type ReportTab = "harian" | "per" | "kas" | null;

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
    state.employees,
    state.services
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
    <div class="card filter-compact-card">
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
      <div class="row row-2-mobile" style="margin-top:6px">
        <div>
          <label for="cust-a">Dari Tanggal</label>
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

    <div class="card" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div>
        <div style="font-size:13px;font-weight:700">
          ${
            D.dn.f && D.dn.a && D.empSalaries.every((x) => x.done)
              ? `Tutup Buku Periode Ini: <span class="pay-badge paid">Selesai ✓</span>`
              : new Date().getDate() === s.per_ed || perIdx > 0
              ? `Waktunya Tutup Buku (Tgl ${s.per_ed}) <span class="pay-badge dp">Belum Selesai</span>`
              : `Status Tutup Buku <span class="pay-badge dp">Periode Berjalan</span>`
          }
        </div>
        <div class="muted" style="font-size:12px;margin-top:2px">
          Periode ${dmy(P.a)} – ${dmy(P.b)} · Tgl ${s.per_sd} otomatis buka periode baru.
        </div>
      </div>
      ${
        !(D.dn.f && D.dn.a && D.empSalaries.every((x) => x.done))
          ? `<button class="btn sm" id="btn-tutup-buku" type="button">Tutup Buku &amp; Cairkan Semua</button>`
          : ""
      }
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
          ${
            D.kas > 0
              ? `
            <tr><td>Sisihkan Kas CSC (${pc(s.bagi_kas || 0)}%)</td><td class="mono">${rp(D.kas)}</td></tr>
            <tr><td><strong>Laba Bersih Dibagi</strong></td><td class="mono"><strong>${rp(D.netDist)}</strong></td></tr>
          `
              : ""
          }
          ${
            D.hppReal > 0
              ? `<tr><td class="muted">Pembanding: HPP Riil per Treatment</td><td class="mono">${rp(D.hppReal)}</td></tr>`
              : ""
          }
        </tbody>
      </table>
    </div>

    <h2 class="sec-title">Pembagian Profit CSC · ${dmy(P.a)} – ${dmy(P.b)}</h2>
    <div class="card scroll">
      <table>
        <thead><tr><th>Keterangan</th><th>Fajrin</th><th>Ayong</th>${D.kas > 0 ? "<th>Kas CSC</th>" : ""}</tr></thead>
        <tbody>
          <tr><td>Margin usaha bersih (${rp(D.netDist)})</td><td></td><td></td>${D.kas > 0 ? `<td class="mono">${rp(D.kas)}</td>` : ""}</tr>
          <tr><td>Bagian ${pc(s.bagi_f)}%</td><td class="mono">${rp(D.fj)}</td><td></td>${D.kas > 0 ? "<td></td>" : ""}</tr>
          <tr><td>Bagian ${pc(100 - s.bagi_f)}%</td><td></td><td class="mono">${rp(D.ay)}</td>${D.kas > 0 ? "<td></td>" : ""}</tr>
          <tr><td><strong>Grand Total</strong></td><td class="mono"><strong>${rp(D.fj)}</strong></td><td class="mono"><strong>${rp(D.ay)}</strong></td>${D.kas > 0 ? `<td class="mono"><strong>${rp(D.kas)}</strong></td>` : ""}</tr>
          <tr><td>Status Pencairan</td><td>${doneBtn("f", D.dn.f)}</td><td>${doneBtn("a", D.dn.a)}</td>${D.kas > 0 ? "<td><span class=\"pay-badge paid\">Kas Usaha</span></td>" : ""}</tr>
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

    <h2 class="sec-title">Rekap Pemegang Dana Masuk</h2>
    ${tableCard(
      ["Pemegang Dana", "Total Diterima"],
      Object.keys(D.holders)
        .map((k) => `<tr><td><strong>${esc(k)}</strong></td><td class="mono">${rp(D.holders[k])}</td></tr>`)
        .join("")
    )}

    <h2 class="sec-title">Rekap per Treatment &amp; HPP</h2>
    ${tableCard(
      ["Treatment", "Pasang", "Nilai", "HPP Treatment", "Est. Margin"],
      Object.keys(D.lay)
        .map((k) => {
          const item = D.lay[k];
          const hasHpp = item.hpp > 0;
          return `<tr><td>${esc(k)}</td><td class="mono">${item.n}</td><td class="mono">${rp(item.t)}</td><td class="mono">${hasHpp ? rp(item.hpp) : "-"}</td><td class="mono">${hasHpp ? rp(item.t - item.hpp) : "-"}</td></tr>`;
        })
        .join("")
    )}

    <h2 class="sec-title">Pengeluaran &amp; Reimburse Periode (${D.expList.length})</h2>
    ${tableCard(
      ["Tanggal", "Pengeluaran", "Sumber / Ganti", "Status", "Nominal"],
      D.expList
        .map((e) => {
          const isTalangan = Boolean(
            e.reimburse_ke || (e.sumber_dana && e.sumber_dana !== "DANA CSC")
          );
          const isPend = isTalangan && e.reimburse_status === "Belum Diganti";
          const srcLabel =
            e.sumber_dana || (e.reimburse_ke ? `Talangan ${e.reimburse_ke}` : "DANA CSC");
          return `<tr>
            <td class="mono">${dmy(new Date(`${e.tanggal}T00:00:00`))}</td>
            <td>${esc(e.keterangan)}</td>
            <td>${esc(srcLabel)}</td>
            <td>${
              isTalangan
                ? `<span class="pay-badge ${isPend ? "unpaid" : "paid"}">${isPend ? "Belum Diganti" : "Sudah Diganti"}</span>`
                : `<span class="muted">Kas CSC</span>`
            }</td>
            <td class="mono">${rp(e.jumlah)}</td>
          </tr>`;
        })
        .join("")
    )}

    ${
      state.installments.length
        ? `
    <h2 class="sec-title">Cicilan Alat (${state.installments.length})</h2>
    ${tableCard(
      ["Barang", "Jatuh Tempo", "Nominal / Bln", "Tenor"],
      state.installments
        .map(
          (c) =>
            `<tr><td><strong>${esc(c.nama)}</strong></td><td class="mono">Tgl ${c.jatuh_tempo}</td><td class="mono">${rp(c.nominal)}</td><td class="mono">${c.terbayar_bulan}/${c.total_bulan} bln</td></tr>`
        )
        .join("")
    )}`
        : ""
    }

    ${
      state.investments.length
        ? `
    <h2 class="sec-title">Modal / Investasi &amp; Wishlist (${state.investments.length})</h2>
    ${tableCard(
      ["Jenis", "Item", "Pihak", "Nominal / Range"],
      state.investments
        .map(
          (x) =>
            `<tr><td>${x.jenis === "investasi" ? "Investasi" : "Wishlist"}</td><td><strong>${esc(x.nama)}</strong></td><td>${esc(x.pihak)}</td><td class="mono">${x.nominal > 0 ? rp(x.nominal) : esc(x.range_harga || "-")}</td></tr>`
        )
        .join("")
    )}`
        : ""
    }

    <div class="acts" style="margin-top:16px">
      <button class="btn" id="btn-per-pdf" type="button">UNDUH PDF</button>
      <button class="btn sec" id="btn-per-csv" type="button">UNDUH CSV</button>
    </div>
  `;
}

function renderKasReimburseReport(): string {
  const activeOrders = state.orders.filter((o) => o.status !== "Dibatalkan");
  const holders: Record<string, number> = {};
  activeOrders.forEach((o) => {
    (o.payments || []).forEach((p) => {
      const h = (p.pemegang || "Kas CSC").trim() || "Kas CSC";
      holders[h] = (holders[h] || 0) + p.jml;
    });
  });

  const pendingList = state.expenses.filter((e) => e.reimburse_status === "Belum Diganti");
  const pendingTotal = pendingList.reduce((a, e) => a + e.jumlah, 0);
  const byPartner: Record<string, number> = {};
  pendingList.forEach((e) => {
    const p = e.reimburse_ke || e.sumber_dana || "Partner";
    byPartner[p] = (byPartner[p] || 0) + e.jumlah;
  });

  return `
    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Total Belum Diganti</span><b class="mono">${rp(pendingTotal)}</b></div>
      ${Object.keys(byPartner)
        .map(
          (k) =>
            `<div class="card stat"><span>Ganti ${esc(k)}</span><b class="mono">${rp(byPartner[k])}</b></div>`
        )
        .join("")}
    </div>

    <h2 class="sec-title">Rekap Uang Masuk per Pemegang Dana</h2>
    ${tableCard(
      ["Pemegang Dana", "Total Uang Masuk"],
      Object.keys(holders)
        .map((k) => `<tr><td><strong>${esc(k)}</strong></td><td class="mono">${rp(holders[k])}</td></tr>`)
        .join("")
    )}

    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <h2 class="sec-title" style="margin:0">Pengeluaran &amp; Talangan (${state.expenses.length})</h2>
      <button class="btn sm" id="lap-add-exp" type="button">+ Catat Pengeluaran</button>
    </div>
    ${tableCard(
      ["Tanggal", "Pengeluaran", "Sumber / Ganti", "Status", "Nominal", "Aksi"],
      state.expenses
        .map((e) => {
          const isTalangan = Boolean(
            e.reimburse_ke || (e.sumber_dana && e.sumber_dana !== "DANA CSC")
          );
          const isPend = isTalangan && e.reimburse_status === "Belum Diganti";
          const srcLabel =
            e.sumber_dana || (e.reimburse_ke ? `Talangan ${e.reimburse_ke}` : "DANA CSC");
          return `<tr>
            <td class="mono">${dmy(new Date(`${e.tanggal}T00:00:00`))}</td>
            <td>${esc(e.keterangan)}</td>
            <td>${esc(srcLabel)}</td>
            <td>${
              isTalangan
                ? `<span class="pay-badge ${isPend ? "unpaid" : "paid"}">${isPend ? "Belum Diganti" : "Sudah Diganti"}</span>`
                : `<span class="muted">Kas CSC</span>`
            }</td>
            <td class="mono">${rp(e.jumlah)}</td>
            <td>
              <div class="acts">
                ${isPend ? `<button class="btn sm" data-lap-reim="${e.id}" type="button">Sudah Diganti</button>` : ""}
                <button class="btn sec xs" data-lap-edit-exp="${e.id}" type="button">EDIT</button>
                <button class="btn sec xs" data-lap-del-exp="${e.id}" type="button">HAPUS</button>
              </div>
            </td>
          </tr>`;
        })
        .join("")
    )}
  `;
}

function renderReportHub(): string {
  const pendingReim = state.expenses.filter((e) => e.reimburse_status === "Belum Diganti").length;

  return `
    <div class="page-medium">
      <div class="sec-head">
        <div>
          <h2 class="sec-title">Laporan Keuangan</h2>
          <p class="muted" style="margin:4px 0 0">Pilih jenis laporan yang ingin dibuka terlebih dahulu.</p>
        </div>
      </div>

      <div class="bento-2" style="margin-top:16px">
        <div class="bento-card lime-card lead-card" data-lap-mode="per" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip dark-ink">Payroll &amp; Tutup Buku</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Laporan Periode Gaji</div>
            <div class="task-sub" style="margin-top:6px">
              Rekap omzet, HPP, Kas CSC, pembagian profit Fajrin &amp; Ayong, gaji karyawan, tutup buku, dan ekspor PDF/CSV.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Buka Periode</span>
            <span class="circle-action-dark">${icons.lap()}</span>
          </div>
        </div>

        <div class="bento-card lead-card" data-lap-mode="kas" role="button" tabindex="0">
          <div class="task-head">
            <span class="soft-chip">${pendingReim ? `${pendingReim} Belum Diganti` : "Kas & Talangan"}</span>
            <span class="circle-icon-sm">${icons.arrowUpRight()}</span>
          </div>
          <div>
            <div class="lead-name" style="font-size:18px">Pemegang Dana &amp; Reimburse</div>
            <div class="task-sub" style="margin-top:6px">
              Rekap uang masuk per pemegang (Kas CSC, Fajrin, Ayong) serta daftar talangan pengeluaran yang perlu diganti.
            </div>
          </div>
          <div class="task-foot">
            <span class="pill-status-tag">Buka Reimburse</span>
            <span class="circle-action-dark">${icons.expenses()}</span>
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

  const titles: Record<Exclude<ReportTab, null>, string> = {
    harian: "Laporan Harian",
    per: "Laporan Periode Gaji",
    kas: "Pemegang Dana & Reimburse",
  };

  let body = "";
  if (lapMode === "kas") body = renderKasReimburseReport();
  else body = renderPeriode();

  return `
    <div class="page-medium">
      <div class="sec-head">
        <h2 class="sec-title">${titles[lapMode]}</h2>
      </div>
      ${body}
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

  document.getElementById("lap-add-exp")?.addEventListener("click", () => showExpenseModal());
  document.querySelectorAll<HTMLButtonElement>("[data-lap-edit-exp]").forEach((btn) => {
    btn.onclick = () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.lapEditExp);
      if (exp) showExpenseModal(exp);
    };
  });
  document.querySelectorAll<HTMLButtonElement>("[data-lap-del-exp]").forEach((btn) => {
    btn.onclick = async () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.lapDelExp);
      if (!exp) return;
      const ok = await confirmModal({
        title: "Hapus Pengeluaran",
        message: `Hapus catatan "${esc(exp.keterangan)}" senilai ${rp(exp.jumlah)}?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteExpense(exp.id);
      toast("Pengeluaran dihapus");
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-lap-reim]").forEach((btn) => {
    btn.onclick = async () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.lapReim);
      if (!exp) return;
      await saveExpense({ ...exp, reimburse_status: "Sudah" });
      toast("Reimburse ditandai Sudah Diganti");
    };
  });

  const tutupBukuBtn = document.getElementById("btn-tutup-buku");
  if (tutupBukuBtn) {
    tutupBukuBtn.onclick = async () => {
      if (!lastReport) return;
      const totEmp = lastReport.empSalaries.reduce((a, x) => a + x.total, 0);
      const ok = await confirmModal({
        title: "Tutup Buku Periode",
        message: `Tandai seluruh gaji karyawan (${rp(totEmp)}) serta bagi hasil Fajrin (${rp(lastReport.fj)}) dan Ayong (${rp(lastReport.ay)}) sebagai DONE?`,
        confirmText: "Ya, Tutup Buku",
      });
      if (!ok) return;
      await closePeriodBook(
        lastReport.P.key,
        lastReport.empSalaries.map((x) => x.emp.id)
      );
      toast("Tutup buku periode berhasil — semua pencairan ditandai DONE");
    };
  }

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
