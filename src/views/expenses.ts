import {
  deleteExpense,
  deleteInstallment,
  deleteInvestment,
  saveExpense,
  saveInstallment,
  saveInvestment,
  saveService,
  state,
} from "../store";
import { focusInvalidField } from "../ui/form-validate";
import type {
  Expense,
  HppComponentItem,
  InstallmentItem,
  InvestmentItem,
  Service,
} from "../types";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { dmy, esc, fmtRupiahInput, parseNum, rp, ymd } from "../utils/format";
import { calcHppItemsTotal, getEffectiveHppItems } from "../utils/hpp-seed";

type ExpenseTab = "harian" | "cicilan" | "investasi" | "hpp";
let activeExpTab: ExpenseTab = "harian";
let selectedHppServiceId = "";

export function setExpenseTab(tab: ExpenseTab): void {
  activeExpTab = tab;
}

function addActionBar(label: string): string {
  return `<div style="display:flex;justify-content:flex-end;margin-bottom:12px"><button class="btn sm" id="btn-add-exp" type="button">${label}</button></div>`;
}

function renderHarianTab(): string {
  const thisMonth = ymd(new Date()).slice(0, 7);
  const monthTotal = state.expenses
    .filter((e) => e.tanggal.startsWith(thisMonth))
    .reduce((a, e) => a + e.jumlah, 0);
  const pendingReimburse = state.expenses
    .filter((e) => e.reimburse_status === "Belum Diganti")
    .reduce((a, e) => a + e.jumlah, 0);

  return `
    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Total Bulan Ini</span><b class="mono">${rp(monthTotal)}</b></div>
      <div class="card stat"><span>Jumlah Transaksi</span><b class="mono">${state.expenses.length}</b></div>
      <div class="card stat"><span>Belum Diganti (Reimburse)</span><b class="mono">${rp(pendingReimburse)}</b></div>
    </div>
    ${addActionBar("+ Catat Pengeluaran")}

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Kategori</th>
            <th>Keterangan</th>
            <th>Sumber &amp; Reimburse</th>
            <th>Nominal</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.expenses.length
              ? state.expenses
                  .map((e) => {
                    const isTalangan = Boolean(
                      e.reimburse_ke || (e.sumber_dana && e.sumber_dana !== "DANA CSC")
                    );
                    const isPend = isTalangan && e.reimburse_status === "Belum Diganti";
                    const srcLabel =
                      e.sumber_dana ||
                      (e.reimburse_ke ? `Talangan ${e.reimburse_ke}` : "DANA CSC");
                    return `
              <tr>
                <td class="mono">${dmy(new Date(`${e.tanggal}T00:00:00`))}</td>
                <td><span class="status-badge">${esc(e.kategori || "Operasional")}</span></td>
                <td>${esc(e.keterangan)}</td>
                <td>
                  <div style="font-size:12px">${esc(srcLabel)}</div>
                  ${
                    isTalangan
                      ? `<span class="pay-badge ${isPend ? "unpaid" : "paid"}" style="margin-top:3px;display:inline-block">${isPend ? "Belum Diganti" : "Sudah Diganti"}</span>`
                      : ""
                  }
                </td>
                <td class="mono">${rp(e.jumlah)}</td>
                <td>
                  <div class="acts">
                    ${
                      isPend
                        ? `<button class="btn sm" data-reim-done="${e.id}" type="button">Sudah Diganti</button>`
                        : ""
                    }
                    <button class="btn sec xs" data-edit-exp="${e.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-exp="${e.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>
            `;
                  })
                  .join("")
              : `<tr><td colspan="6" class="muted">Belum ada catatan pengeluaran.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function renderCicilanTab(): string {
  const active = state.installments.filter((c) => c.aktif && c.terbayar_bulan < c.total_bulan);
  const monthlyTotal = active.reduce((a, c) => a + c.nominal, 0);

  return `
    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Cicilan Aktif</span><b class="mono">${active.length}</b></div>
      <div class="card stat"><span>Beban / Bulan</span><b class="mono">${rp(monthlyTotal)}</b></div>
    </div>
    ${addActionBar("+ Tambah Cicilan")}

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Barang Cicilan</th>
            <th>Jatuh Tempo</th>
            <th>Nominal / Bln</th>
            <th>Progress</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.installments.length
              ? state.installments
                  .map((c) => {
                    const done = c.terbayar_bulan >= c.total_bulan;
                    return `
              <tr>
                <td>
                  <strong>${esc(c.nama)}</strong>
                  ${c.catatan ? `<div class="muted" style="font-size:12px">${esc(c.catatan)}</div>` : ""}
                </td>
                <td class="mono">Tgl ${c.jatuh_tempo}</td>
                <td class="mono">${rp(c.nominal)}</td>
                <td>
                  <span class="pay-badge ${done ? "paid" : "dp"}">${c.terbayar_bulan}/${c.total_bulan} Bulan</span>
                </td>
                <td>
                  <div class="acts">
                    ${
                      !done
                        ? `<button class="btn sm" data-cic-pay="${c.id}" type="button">+1 Bln</button>`
                        : ""
                    }
                    <button class="btn sec xs" data-edit-cic="${c.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-cic="${c.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>
            `;
                  })
                  .join("")
              : `<tr><td colspan="5" class="muted">Belum ada data barang cicilan.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function renderInvestasiTab(): string {
  const invList = state.investments.filter((x) => x.jenis === "investasi");
  const wishList = state.investments.filter((x) => x.jenis === "wishlist");
  const totalInv = invList.reduce((a, x) => a + x.nominal, 0);

  const byParty: Record<string, number> = {};
  invList.forEach((x) => {
    const p = (x.pihak || "CSC").trim();
    byParty[p] = (byParty[p] || 0) + x.nominal;
  });

  return `
    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Total Investasi (All-Time)</span><b class="mono">${rp(totalInv)}</b></div>
      ${Object.keys(byParty)
        .map((p) => {
          const pct = totalInv > 0 ? Math.round((byParty[p] / totalInv) * 100) : 0;
          return `<div class="card stat"><span>${esc(p)} (${pct}%)</span><b class="mono">${rp(byParty[p])}</b></div>`;
        })
        .join("")}
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 8px">
      <h3 style="margin:0;font-size:15px">Catatan Investasi / Pembelian Modal</h3>
      <button class="btn sm" id="btn-add-inv-modal" type="button">+ Tambah Modal</button>
    </div>
    <div class="card scroll" style="margin-bottom:16px">
      <table>
        <thead>
          <tr><th>Item / Produk</th><th>Pihak</th><th>Qty</th><th>Nominal</th><th>Aksi</th></tr>
        </thead>
        <tbody>
          ${
            invList.length
              ? invList
                  .map(
                    (x) => `
              <tr>
                <td><strong>${esc(x.nama)}</strong></td>
                <td>${esc(x.pihak)}</td>
                <td class="mono">${x.jumlah ?? 1}</td>
                <td class="mono">${rp(x.nominal)}</td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-inv="${x.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-inv="${x.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>`
                  )
                  .join("")
              : `<tr><td colspan="5" class="muted">Belum ada catatan investasi modal.</td></tr>`
          }
        </tbody>
      </table>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 8px">
      <h3 style="margin:0;font-size:15px">Wishlist Alat / Rencana Upgrade (Soon)</h3>
      <button class="btn sm" id="btn-add-inv-wish" type="button">+ Tambah Wishlist</button>
    </div>
    <div class="card scroll">
      <table>
        <thead>
          <tr><th>Rencana / Alat</th><th>Range Harga</th><th>Status</th><th>Aksi</th></tr>
        </thead>
        <tbody>
          ${
            wishList.length
              ? wishList
                  .map(
                    (x) => `
              <tr>
                <td><strong>${esc(x.nama)}</strong></td>
                <td class="mono">${esc(x.range_harga || (x.nominal > 0 ? rp(x.nominal) : "-"))}</td>
                <td><span class="pay-badge ${x.status === "Terealisasi" ? "paid" : "dp"}">${esc(x.status || "Rencana")}</span></td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-inv="${x.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-inv="${x.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>`
                  )
                  .join("")
              : `<tr><td colspan="4" class="muted">Belum ada wishlist alat.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function renderHppTab(): string {
  const activeOrders = state.orders.filter((o) => o.status !== "Dibatalkan");
  const usage: Record<string, { qty: number; omzet: number }> = {};
  activeOrders.forEach((o) => {
    (o.items && o.items.length
      ? o.items
      : [{ sepatu: o.sepatu, layanan: o.layanan, harga: o.harga }]
    ).forEach((it) => {
      const k = (it.layanan || "").trim();
      const u = usage[k] || (usage[k] = { qty: 0, omzet: 0 });
      u.qty++;
      u.omzet += it.harga;
    });
  });

  const rows = state.services.map((s) => {
    const u = usage[s.nama] || { qty: 0, omzet: 0 };
    const hppItems = getEffectiveHppItems(s);
    const hppUnit = s.hpp && s.hpp > 0 ? s.hpp : calcHppItemsTotal(hppItems);
    const marginUnit = s.harga > 0 && hppUnit > 0 ? s.harga - hppUnit : 0;
    const totHpp = hppUnit * u.qty;
    return { s, qty: u.qty, omzet: u.omzet, hppUnit, marginUnit, totHpp, hppItems };
  });

  const totalHppAll = rows.reduce((a, r) => a + r.totHpp, 0);
  const totalOmzetAll = rows.reduce((a, r) => a + r.omzet, 0);

  if (
    !selectedHppServiceId ||
    !state.services.some((s) => s.id === selectedHppServiceId)
  ) {
    const preferred =
      state.services.find((s) => getEffectiveHppItems(s).length > 0) ||
      state.services[0];
    selectedHppServiceId = preferred?.id || "";
  }

  const selRow = rows.find((r) => r.s.id === selectedHppServiceId) || rows[0];
  const selSvc = selRow?.s;
  const selItems = selRow?.hppItems || [];
  const selHppTotal = selRow?.hppUnit || 0;
  const selMargin = selSvc && selSvc.harga > 0 ? selSvc.harga - selHppTotal : 0;
  const marginPct =
    selSvc && selSvc.harga > 0 ? Math.round((selMargin / selSvc.harga) * 100) : 0;
  const marginBadge =
    !selSvc || selSvc.harga <= 0
      ? ""
      : selMargin < 0
      ? `<span class="dl-badge dl-overdue">Rugi (${rp(selMargin)})</span>`
      : marginPct < 20
      ? `<span class="dl-badge dl-warn">Margin Tipis (${marginPct}%)</span>`
      : `<span class="dl-badge dl-ok">Margin ${marginPct}%</span>`;

  // Estimasi Pemakaian Bahan Bulan Ini (30 hari terakhir)
  const monthStart = new Date();
  monthStart.setDate(monthStart.getDate() - 30);
  const monthStartYmd = ymd(monthStart);
  const materialTotals: Record<string, { qtyNum: number; unit: string; cost: number; count: number }> = {};
  state.orders
    .filter((o) => o.status !== "Dibatalkan" && o.masuk.slice(0, 10) >= monthStartYmd)
    .forEach((o) => {
      (o.items && o.items.length
        ? o.items
        : [{ sepatu: o.sepatu, layanan: o.layanan, harga: o.harga }]
      ).forEach((it) => {
        const svc = state.services.find(
          (s) => s.nama.toLowerCase() === (it.layanan || "").toLowerCase()
        );
        if (!svc) return;
        getEffectiveHppItems(svc).forEach((comp) => {
          const m = comp.qty.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
          if (!m) return;
          const qNum = parseFloat(m[1].replace(",", ".")) || 0;
          const unit = (m[2] || "unit").trim().toLowerCase();
          if (qNum <= 0) return;
          const key = `${comp.bahan.toLowerCase()}|${unit}`;
          const cur =
            materialTotals[key] ||
            (materialTotals[key] = { qtyNum: 0, unit: m[2]?.trim() || "unit", cost: 0, count: 0 });
          cur.qtyNum += qNum;
          cur.cost += comp.biaya || 0;
          cur.count += 1;
        });
      });
    });
  const materialList = Object.entries(materialTotals)
    .map(([k, v]) => ({
      nama: k.split("|")[0],
      ...v,
    }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 8);

  return `
    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Total Treatment</span><b class="mono">${state.services.length}</b></div>
      <div class="card stat"><span>Total Omzet Treatment</span><b class="mono">${rp(totalOmzetAll)}</b></div>
      <div class="card stat"><span>Total Modal HPP Tercatat</span><b class="mono">${rp(totalHppAll)}</b></div>
    </div>

    <div class="card filter-compact-card" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">
        <label for="hpp-svc-sel" style="margin:0">Pilih Treatment untuk Rincian HPP</label>
        ${selSvc ? marginBadge : ""}
      </div>
      <select id="hpp-svc-sel">
        ${state.services
          .map(
            (s) =>
              `<option value="${s.id}" ${s.id === selectedHppServiceId ? "selected" : ""}>${esc(s.nama)}</option>`
          )
          .join("")}
      </select>
    </div>

    ${
      selSvc
        ? `
      <div class="stat-grid" style="margin-bottom:10px">
        <div class="card stat"><span>Total HPP</span><b class="mono">${rp(selHppTotal)}</b></div>
        <div class="card stat"><span>Harga Jual</span><b class="mono">${selSvc.harga > 0 ? rp(selSvc.harga) : "Khusus"}</b></div>
        <div class="card stat"><span>Laba Bersih / Pasang</span><b class="mono" style="color:${selMargin < 0 ? "var(--coral-ink)" : "inherit"}">${
          selSvc.harga > 0 ? rp(selMargin) : "-"
        }</b></div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-bottom:12px">
        <button class="btn sec sm" id="btn-copy-hpp" type="button">Salin HPP</button>
        <button class="btn sm" id="btn-add-hpp-item" type="button">+ Komponen</button>
      </div>

      <div class="card scroll">
        <table>
          <thead>
            <tr>
              <th>Bahan / Komponen</th>
              <th>Harga Beli</th>
              <th>Qty</th>
              <th>Biaya / Pasang</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              selItems.length
                ? selItems
                    .map(
                      (it) => `
                <tr>
                  <td><strong>${esc(it.bahan)}</strong></td>
                  <td class="muted">${esc(it.harga_beli || "-")}</td>
                  <td class="mono">${esc(it.qty || "-")}</td>
                  <td class="mono">${rp(Math.round(it.biaya))}</td>
                  <td>
                    <div class="acts">
                      <button class="btn sec xs" data-edit-hpp-item="${it.id}" type="button">EDIT</button>
                      <button class="btn sec xs" data-del-hpp-item="${it.id}" type="button">HAPUS</button>
                    </div>
                  </td>
                </tr>`
                    )
                    .join("")
                : `<tr><td colspan="5" class="muted">Belum ada rincian bahan untuk treatment ini. Klik <strong>+ Tambah Komponen</strong> atau <strong>Salin dari Treatment Lain</strong>.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    `
        : ""
    }

    ${
      materialList.length
        ? `
      <div class="card" style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <strong style="font-size:13.5px">Estimasi Pemakaian Bahan (30 Hari Terakhir)</strong>
          <span class="muted" style="font-size:11.5px">Dihitung otomatis dari order masuk</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
          ${materialList
            .map(
              (m) => `
            <div class="extra-item-box" style="margin:0;padding:8px 10px">
              <div style="font-size:12px;font-weight:700;text-transform:capitalize">${esc(m.nama)}</div>
              <div class="mono" style="font-size:13px;margin-top:2px">${m.qtyNum.toLocaleString("id-ID")} ${esc(m.unit)}</div>
              <div class="muted" style="font-size:11px">Est. ${rp(Math.round(m.cost))} (${m.count} psg)</div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `
        : ""
    }
  `;
}

export function renderExpenses(): string {
  return `
    <div class="page-medium">
      <div class="sec-head" style="flex-wrap:wrap;gap:10px">
        <div>
          <h2 class="sec-title">Pengeluaran, Cicilan &amp; Modal</h2>
        </div>
      </div>

      <div class="pill-tabs" style="margin-bottom:14px;display:flex;flex-wrap:wrap;gap:6px">
        <button type="button" class="pill-tab ${activeExpTab === "harian" ? "active" : ""}" data-exp-tab="harian">Pengeluaran Harian</button>
        <button type="button" class="pill-tab ${activeExpTab === "cicilan" ? "active" : ""}" data-exp-tab="cicilan">Barang Cicilan</button>
        <button type="button" class="pill-tab ${activeExpTab === "investasi" ? "active" : ""}" data-exp-tab="investasi">Investasi &amp; Wishlist</button>
        <button type="button" class="pill-tab ${activeExpTab === "hpp" ? "active" : ""}" data-exp-tab="hpp">HPP Treatment</button>
      </div>

      ${
        activeExpTab === "harian"
          ? renderHarianTab()
          : activeExpTab === "cicilan"
          ? renderCicilanTab()
          : activeExpTab === "investasi"
          ? renderInvestasiTab()
          : renderHppTab()
      }
    </div>
  `;
}

export function showExpenseModal(existing?: Expense): void {
  const today = ymd(new Date());
  openModal(`
    <h3>${existing ? "EDIT PENGELUARAN" : "CATAT PENGELUARAN"}</h3>
    <div class="row">
      <div>
        <label for="ex-tgl">Tanggal *</label>
        <input id="ex-tgl" type="date" value="${existing?.tanggal || today}">
      </div>
      <div>
        <label for="ex-kat">Kategori</label>
        <select id="ex-kat">
          ${["Bahan Cuci", "Kemasan & Plastik", "Listrik & Air", "Peralatan", "Cicilan", "Lainnya"]
            .map(
              (k) =>
                `<option value="${k}" ${
                  existing?.kategori === k ? "selected" : ""
                }>${k}</option>`
            )
            .join("")}
        </select>
      </div>
    </div>
    <label for="ex-ket">Keterangan *</label>
    <input id="ex-ket" value="${esc(existing?.keterangan || "")}" placeholder="mis. Beli cleaner 1L & sikat">
    <label for="ex-jml">Nominal (IDR) *</label>
    <input id="ex-jml" class="mono" inputmode="numeric" value="${rp(
      existing?.jumlah ?? 0
    )}">
    <label for="ex-sumber">Sumber Dana</label>
    <select id="ex-sumber">
      ${["DANA CSC", "Talangan Fajrin", "Talangan Ayong"]
        .map((s) => {
          const curSumber =
            existing?.sumber_dana ||
            (existing?.reimburse_ke ? `Talangan ${existing.reimburse_ke}` : "DANA CSC");
          return `<option value="${s}" ${curSumber === s ? "selected" : ""}>${s}</option>`;
        })
        .join("")}
    </select>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="ex-save" type="button">SIMPAN</button>
      <button class="btn sec" id="ex-cancel" type="button">BATAL</button>
    </div>
  `);

  const jEl = document.getElementById("ex-jml") as HTMLInputElement;
  jEl.oninput = () => fmtRupiahInput(jEl);
  jEl.onfocus = () => jEl.select();
  document.getElementById("ex-cancel")!.onclick = closeModal;

  const sumberEl = document.getElementById("ex-sumber") as HTMLSelectElement;

  const saveBtn = document.getElementById("ex-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const tanggal = (document.getElementById("ex-tgl") as HTMLInputElement).value;
    const kategori = (document.getElementById("ex-kat") as HTMLSelectElement).value;
    const keterangan = (document.getElementById("ex-ket") as HTMLInputElement).value.trim();
    const jumlah = parseNum(jEl.value);
    const sumber_dana = sumberEl.value;
    const reimburse_ke =
      sumber_dana === "Talangan Fajrin"
        ? "Fajrin"
        : sumber_dana === "Talangan Ayong"
        ? "Ayong"
        : "";
    const reimburse_status: "Sudah" | "Belum Diganti" = !reimburse_ke
      ? "Sudah"
      : existing?.reimburse_ke === reimburse_ke && existing?.reimburse_status
      ? existing.reimburse_status
      : "Belum Diganti";

    if (!tanggal) {
      focusInvalidField(document.getElementById("ex-tgl"), "Tanggal pengeluaran wajib diisi");
      return;
    }
    if (!keterangan) {
      focusInvalidField(document.getElementById("ex-ket"), "Keterangan pengeluaran wajib diisi");
      return;
    }
    if (jumlah <= 0) {
      focusInvalidField(jEl, "Nominal pengeluaran harus lebih dari Rp0");
      return;
    }

    saveBtn.disabled = true;
    try {
      await saveExpense({
        id: existing?.id || `exp_${Date.now()}`,
        tanggal,
        kategori,
        keterangan,
        jumlah,
        sumber_dana,
        ...(reimburse_ke ? { reimburse_ke } : {}),
        reimburse_status,
        created_at: existing?.created_at || new Date().toISOString(),
      });
      closeModal();
      toast("Pengeluaran tersimpan");
    } catch {
      toast("Gagal menyimpan pengeluaran");
      saveBtn.disabled = false;
    }
  };
}

export function showInstallmentModal(existing?: InstallmentItem): void {
  openModal(`
    <h3>${existing ? "EDIT BARANG CICILAN" : "TAMBAH BARANG CICILAN"}</h3>
    <label for="cic-nama">Nama Barang *</label>
    <input id="cic-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Textile Gun / Gerinda">
    <div class="row">
      <div>
        <label for="cic-nom">Cicilan / Bulan (IDR) *</label>
        <input id="cic-nom" class="mono" inputmode="numeric" value="${rp(existing?.nominal ?? 0)}">
      </div>
      <div>
        <label for="cic-jt">Tanggal Jatuh Tempo (1–31)</label>
        <input id="cic-jt" class="mono" type="number" min="1" max="31" value="${existing?.jatuh_tempo ?? 20}">
      </div>
    </div>
    <div class="row">
      <div>
        <label for="cic-tot">Total Tenor (Bulan)</label>
        <input id="cic-tot" class="mono" type="number" min="1" max="600" value="${existing?.total_bulan ?? 3}">
      </div>
      <div>
        <label for="cic-paid">Sudah Dibayar (Bulan)</label>
        <input id="cic-paid" class="mono" type="number" min="0" max="600" value="${existing?.terbayar_bulan ?? 0}">
      </div>
    </div>
    <label for="cic-cat">Catatan (Opsional)</label>
    <input id="cic-cat" value="${esc(existing?.catatan || "")}" placeholder="mis. Cicilan via Shopee PayLater">
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="cic-save" type="button">SIMPAN</button>
      <button class="btn sec" id="cic-cancel" type="button">BATAL</button>
    </div>
  `);

  const nEl = document.getElementById("cic-nom") as HTMLInputElement;
  nEl.oninput = () => fmtRupiahInput(nEl);
  nEl.onfocus = () => nEl.select();
  document.getElementById("cic-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("cic-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const nama = (document.getElementById("cic-nama") as HTMLInputElement).value.trim();
    const nominal = parseNum(nEl.value);
    const jatuh_tempo = Math.min(31, Math.max(1, Math.round(Number((document.getElementById("cic-jt") as HTMLInputElement).value) || 20)));
    const total_bulan = Math.min(600, Math.max(1, Math.round(Number((document.getElementById("cic-tot") as HTMLInputElement).value) || 3)));
    const terbayar_bulan = Math.min(total_bulan, Math.max(0, Math.round(Number((document.getElementById("cic-paid") as HTMLInputElement).value) || 0)));
    const catatan = (document.getElementById("cic-cat") as HTMLInputElement).value.trim();
    if (!nama) {
      focusInvalidField(document.getElementById("cic-nama"), "Nama barang cicilan wajib diisi");
      return;
    }
    if (nominal <= 0) {
      focusInvalidField(nEl, "Nominal cicilan per bulan harus lebih dari Rp0");
      return;
    }
    saveBtn.disabled = true;
    try {
      await saveInstallment({
        id: existing?.id || `cic_${Date.now()}`,
        nama,
        jatuh_tempo,
        nominal,
        total_bulan,
        terbayar_bulan,
        ...(catatan ? { catatan } : {}),
        aktif: terbayar_bulan < total_bulan,
        created_at: existing?.created_at || new Date().toISOString(),
      });
      closeModal();
      toast("Cicilan tersimpan");
    } catch {
      toast("Gagal menyimpan cicilan");
      saveBtn.disabled = false;
    }
  };
}

export function showInvestmentModal(
  existing?: InvestmentItem,
  defaultJenis: "investasi" | "wishlist" = "investasi"
): void {
  const initJenis = existing?.jenis || defaultJenis;
  openModal(`
    <h3>${
      existing
        ? "EDIT MODAL / WISHLIST"
        : initJenis === "wishlist"
        ? "TAMBAH WISHLIST ALAT"
        : "TAMBAH MODAL / INVESTASI"
    }</h3>
    <label for="inv-jenis">Jenis Catatan</label>
    <select id="inv-jenis">
      <option value="investasi" ${initJenis === "investasi" ? "selected" : ""}>Investasi / Modal Awal</option>
      <option value="wishlist" ${initJenis === "wishlist" ? "selected" : ""}>Wishlist Alat (Soon Yang Di Mau)</option>
    </select>
    <label for="inv-nama">Nama Produk / Alat *</label>
    <input id="inv-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Jet Cleaner Uap / Fama Parfume 1L">
    <div class="row">
      <div>
        <label for="inv-pihak">Pihak / Pemodal</label>
        <select id="inv-pihak">
          ${["Fajrin", "Ayong", "CSC"]
            .map((p) => `<option value="${p}" ${(existing?.pihak || "CSC") === p ? "selected" : ""}>${p}</option>`)
            .join("")}
        </select>
      </div>
      <div>
        <label for="inv-qty">Jumlah</label>
        <input id="inv-qty" class="mono" type="number" min="1" value="${existing?.jumlah ?? 1}">
      </div>
    </div>
    <div class="row">
      <div>
        <label for="inv-nom">Nominal (IDR)</label>
        <input id="inv-nom" class="mono" inputmode="numeric" value="${rp(existing?.nominal ?? 0)}">
      </div>
      <div>
        <label for="inv-rng">Range Harga (Wishlist)</label>
        <input id="inv-rng" value="${esc(existing?.range_harga || "")}" placeholder="mis. 350k - 500k">
      </div>
    </div>
    <label for="inv-st">Status</label>
    <select id="inv-st">
      <option value="Terealisasi" ${(existing?.status || "Terealisasi") === "Terealisasi" ? "selected" : ""}>Terealisasi</option>
      <option value="Rencana" ${existing?.status === "Rencana" ? "selected" : ""}>Rencana (Soon)</option>
    </select>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="inv-save" type="button">SIMPAN</button>
      <button class="btn sec" id="inv-cancel" type="button">BATAL</button>
    </div>
  `);

  const nEl = document.getElementById("inv-nom") as HTMLInputElement;
  nEl.oninput = () => fmtRupiahInput(nEl);
  nEl.onfocus = () => nEl.select();
  document.getElementById("inv-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("inv-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const jenis = (document.getElementById("inv-jenis") as HTMLSelectElement).value as "investasi" | "wishlist";
    const nama = (document.getElementById("inv-nama") as HTMLInputElement).value.trim();
    const pihak = (document.getElementById("inv-pihak") as HTMLSelectElement).value;
    const jumlah = Math.max(0, Math.round(Number((document.getElementById("inv-qty") as HTMLInputElement).value) || 1));
    const nominal = parseNum(nEl.value);
    const range_harga = (document.getElementById("inv-rng") as HTMLInputElement).value.trim();
    const status = (document.getElementById("inv-st") as HTMLSelectElement).value;
    if (!nama) {
      focusInvalidField(document.getElementById("inv-nama"), "Nama produk / alat wajib diisi");
      return;
    }
    saveBtn.disabled = true;
    try {
      await saveInvestment({
        id: existing?.id || `inv_${Date.now()}`,
        jenis,
        nama,
        pihak,
        nominal,
        jumlah,
        ...(range_harga ? { range_harga } : {}),
        status,
        created_at: existing?.created_at || new Date().toISOString(),
      });
      closeModal();
      toast("Catatan tersimpan");
    } catch {
      toast("Gagal menyimpan catatan");
      saveBtn.disabled = false;
    }
  };
}

export function bindExpenses(rerender?: () => void): void {
  document.querySelectorAll<HTMLButtonElement>("[data-exp-tab]").forEach((btn) => {
    btn.onclick = () => {
      activeExpTab = (btn.dataset.expTab as ExpenseTab) || "harian";
      rerender?.();
    };
  });

  const addBtn = document.getElementById("btn-add-exp");
  if (addBtn) {
    addBtn.onclick = () => {
      if (activeExpTab === "harian") showExpenseModal();
      else if (activeExpTab === "cicilan") showInstallmentModal();
      else showInvestmentModal();
    };
  }
  document.getElementById("btn-add-inv-modal")?.addEventListener("click", () => {
    showInvestmentModal(undefined, "investasi");
  });
  document.getElementById("btn-add-inv-wish")?.addEventListener("click", () => {
    showInvestmentModal(undefined, "wishlist");
  });

  document.querySelectorAll<HTMLButtonElement>("[data-reim-done]").forEach((btn) => {
    btn.onclick = async () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.reimDone);
      if (!exp) return;
      await saveExpense({ ...exp, reimburse_status: "Sudah" });
      toast("Status reimburse ditandai Sudah Diganti");
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-edit-exp]").forEach((btn) => {
    btn.onclick = () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.editExp);
      if (exp) showExpenseModal(exp);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-exp]").forEach((btn) => {
    btn.onclick = async () => {
      const exp = state.expenses.find((e) => e.id === btn.dataset.delExp);
      if (!exp) return;
      const ok = await confirmModal({
        title: "Hapus Pengeluaran",
        message: `Hapus catatan pengeluaran "${esc(exp.keterangan)}" senilai ${rp(exp.jumlah)}?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteExpense(exp.id);
      toast("Pengeluaran dihapus");
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-cic-pay]").forEach((btn) => {
    btn.onclick = async () => {
      const c = state.installments.find((x) => x.id === btn.dataset.cicPay);
      if (!c) return;
      const nextPaid = Math.min(c.total_bulan, c.terbayar_bulan + 1);
      await saveInstallment({
        ...c,
        terbayar_bulan: nextPaid,
        aktif: nextPaid < c.total_bulan,
      });
      toast(`Cicilan ${c.nama} tercatat (${nextPaid}/${c.total_bulan})`);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-edit-cic]").forEach((btn) => {
    btn.onclick = () => {
      const c = state.installments.find((x) => x.id === btn.dataset.editCic);
      if (c) showInstallmentModal(c);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-cic]").forEach((btn) => {
    btn.onclick = async () => {
      const c = state.installments.find((x) => x.id === btn.dataset.delCic);
      if (!c) return;
      const ok = await confirmModal({
        title: "Hapus Cicilan",
        message: `Hapus data cicilan "${esc(c.nama)}"?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteInstallment(c.id);
      toast("Cicilan dihapus");
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-edit-inv]").forEach((btn) => {
    btn.onclick = () => {
      const x = state.investments.find((i) => i.id === btn.dataset.editInv);
      if (x) showInvestmentModal(x);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-inv]").forEach((btn) => {
    btn.onclick = async () => {
      const x = state.investments.find((i) => i.id === btn.dataset.delInv);
      if (!x) return;
      const ok = await confirmModal({
        title: "Hapus Catatan",
        message: `Hapus catatan "${esc(x.nama)}"?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteInvestment(x.id);
      toast("Catatan dihapus");
    };
  });

  function showHppItemModal(svc: Service, existing?: HppComponentItem): void {
    openModal(
      `
      <h3>${existing ? "EDIT KOMPONEN HPP" : "TAMBAH KOMPONEN HPP"} · ${esc(svc.nama)}</h3>
      <label for="hi-bahan">Nama Bahan / Komponen *</label>
      <input id="hi-bahan" value="${esc(existing?.bahan || "")}" placeholder="mis. Cleaner, Dust bag, Tenaga kerja">

      <div class="extra-item-box" style="margin:10px 0;padding:10px 12px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">KALKULATOR CEPAT (OPSIONAL)</div>
        <div class="row" style="gap:8px">
          <div>
            <label for="hi-c-harga" style="margin-top:0">Harga Beli Kemasan (Rp)</label>
            <input id="hi-c-harga" class="mono" inputmode="numeric" placeholder="mis. 70500">
          </div>
          <div>
            <label for="hi-c-isi" style="margin-top:0">Isi Kemasan</label>
            <input id="hi-c-isi" class="mono" inputmode="decimal" placeholder="mis. 1000">
          </div>
          <div>
            <label for="hi-c-pakai" style="margin-top:0">Takaran / Pasang</label>
            <input id="hi-c-pakai" class="mono" inputmode="decimal" placeholder="mis. 15">
          </div>
        </div>
      </div>

      <div class="row">
        <div>
          <label for="hi-hb">Keterangan Harga Beli</label>
          <input id="hi-hb" value="${esc(existing?.harga_beli || "-")}" placeholder="mis. Rp70.500 / 1.000 ml">
        </div>
        <div>
          <label for="hi-qty">Qty / Takaran</label>
          <input id="hi-qty" value="${esc(existing?.qty || "-")}" placeholder="mis. 15 ML">
        </div>
      </div>
      <label for="hi-biaya">Biaya / Pasang (IDR) *</label>
      <input id="hi-biaya" class="mono" inputmode="numeric" value="${rp(Math.round(existing?.biaya || 0))}">

      <div class="acts" style="margin-top:16px">
        <button class="btn" id="hi-save" type="button">SIMPAN</button>
        <button class="btn sec" id="hi-cancel" type="button">BATAL</button>
      </div>
    `,
      "520px"
    );

    const cHarga = document.getElementById("hi-c-harga") as HTMLInputElement;
    const cIsi = document.getElementById("hi-c-isi") as HTMLInputElement;
    const cPakai = document.getElementById("hi-c-pakai") as HTMLInputElement;
    const biayaEl = document.getElementById("hi-biaya") as HTMLInputElement;
    const hbEl = document.getElementById("hi-hb") as HTMLInputElement;
    const qtyEl = document.getElementById("hi-qty") as HTMLInputElement;

    biayaEl.oninput = () => fmtRupiahInput(biayaEl);
    cHarga.oninput = () => {
      fmtRupiahInput(cHarga);
      recalc();
    };
    cIsi.oninput = recalc;
    cPakai.oninput = recalc;

    function recalc() {
      const h = parseNum(cHarga.value);
      const isi = parseFloat(cIsi.value.replace(",", ".")) || 0;
      const pakai = parseFloat(cPakai.value.replace(",", ".")) || 0;
      if (h > 0 && isi > 0 && pakai > 0) {
        const res = Math.round((h / isi) * pakai);
        biayaEl.value = rp(res);
        hbEl.value = `${rp(h)} / ${isi}`;
        qtyEl.value = String(pakai);
      }
    }

    document.getElementById("hi-cancel")!.onclick = closeModal;
    const saveBtn = document.getElementById("hi-save") as HTMLButtonElement;
    saveBtn.onclick = async () => {
      const bahanEl = document.getElementById("hi-bahan") as HTMLInputElement | null;
      const bahan = bahanEl?.value.trim() || "";
      if (!bahan) {
        focusInvalidField(bahanEl, "Nama bahan wajib diisi");
        return;
      }
      const biaya = parseNum(biayaEl.value);
      const curList = getEffectiveHppItems(svc);
      const nextItem: HppComponentItem = {
        id: existing?.id || `hpp_${Date.now()}`,
        bahan,
        harga_beli: hbEl.value.trim() || "-",
        qty: qtyEl.value.trim() || "-",
        biaya,
      };
      const nextList = existing
        ? curList.map((x) => (x.id === existing.id ? nextItem : x))
        : [...curList, nextItem];
      saveBtn.disabled = true;
      try {
        await saveService({
          ...svc,
          hpp_items: nextList,
          hpp: calcHppItemsTotal(nextList),
        });
        closeModal();
        toast("Komponen HPP tersimpan");
      } catch {
        toast("Gagal menyimpan komponen HPP");
        saveBtn.disabled = false;
      }
    };
  }

  const hppSel = document.getElementById("hpp-svc-sel") as HTMLSelectElement | null;
  if (hppSel) {
    hppSel.onchange = () => {
      selectedHppServiceId = hppSel.value;
      rerender?.();
    };
  }

  const addHppItemBtn = document.getElementById("btn-add-hpp-item");
  if (addHppItemBtn) {
    addHppItemBtn.onclick = () => {
      const svc = state.services.find((s) => s.id === selectedHppServiceId);
      if (svc) showHppItemModal(svc);
    };
  }

  const copyHppBtn = document.getElementById("btn-copy-hpp");
  if (copyHppBtn) {
    copyHppBtn.onclick = () => {
      const targetSvc = state.services.find((s) => s.id === selectedHppServiceId);
      if (!targetSvc) return;
      const sources = state.services.filter(
        (s) => s.id !== targetSvc.id && getEffectiveHppItems(s).length > 0
      );
      if (!sources.length) {
        toast("Belum ada treatment lain yang memiliki rincian bahan");
        return;
      }
      openModal(
        `
        <h3>SALIN KOMPONEN HPP KE ${esc(targetSvc.nama)}</h3>
        <label for="cp-hpp-src">Pilih Treatment Sumber</label>
        <select id="cp-hpp-src">
          ${sources
            .map(
              (s) =>
                `<option value="${s.id}">${esc(s.nama)} (${getEffectiveHppItems(s).length} komponen)</option>`
            )
            .join("")}
        </select>
        <div class="acts" style="margin-top:16px">
          <button class="btn" id="cp-hpp-ok" type="button">SALIN</button>
          <button class="btn sec" id="cp-hpp-x" type="button">BATAL</button>
        </div>
      `,
        "440px"
      );
      document.getElementById("cp-hpp-x")!.onclick = closeModal;
      const okBtn = document.getElementById("cp-hpp-ok") as HTMLButtonElement;
      okBtn.onclick = async () => {
        const srcId = (document.getElementById("cp-hpp-src") as HTMLSelectElement).value;
        const src = state.services.find((s) => s.id === srcId);
        if (!src) return;
        const cloned = getEffectiveHppItems(src).map((it, i) => ({
          ...it,
          id: `hpp_${Date.now()}_${i}`,
        }));
        okBtn.disabled = true;
        try {
          await saveService({
            ...targetSvc,
            hpp_items: cloned,
            hpp: calcHppItemsTotal(cloned),
          });
          closeModal();
          toast(`Komponen HPP disalin dari ${src.nama}`);
        } catch {
          toast("Gagal menyalin komponen HPP");
          okBtn.disabled = false;
        }
      };
    };
  }

  document.querySelectorAll<HTMLButtonElement>("[data-edit-hpp-item]").forEach((btn) => {
    btn.onclick = () => {
      const svc = state.services.find((s) => s.id === selectedHppServiceId);
      if (!svc) return;
      const item = getEffectiveHppItems(svc).find(
        (x) => x.id === btn.dataset.editHppItem
      );
      if (item) showHppItemModal(svc, item);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-hpp-item]").forEach((btn) => {
    btn.onclick = async () => {
      const svc = state.services.find((s) => s.id === selectedHppServiceId);
      if (!svc) return;
      const curList = getEffectiveHppItems(svc);
      const target = curList.find((x) => x.id === btn.dataset.delHppItem);
      if (!target) return;
      const ok = await confirmModal({
        title: "Hapus Komponen HPP",
        message: `Hapus "${esc(target.bahan)}" dari rincian HPP ${esc(svc.nama)}?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      const nextList = curList.filter((x) => x.id !== target.id);
      await saveService({
        ...svc,
        hpp_items: nextList,
        hpp: calcHppItemsTotal(nextList),
      });
      toast("Komponen HPP dihapus");
    };
  });
}
