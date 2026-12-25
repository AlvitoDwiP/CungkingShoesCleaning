import { deleteExpense, saveExpense, state } from "../store";
import type { Expense } from "../types";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { dmy, esc, fmtRupiahInput, parseNum, rp, ymd } from "../utils/format";

export function renderExpenses(): string {
  const thisMonth = ymd(new Date()).slice(0, 7);
  const monthTotal = state.expenses
    .filter((e) => e.tanggal.startsWith(thisMonth))
    .reduce((a, e) => a + e.jumlah, 0);

  return `
    <div class="page-medium">
      <div class="sec-head">
        <h2 class="sec-title">Pengeluaran Operasional Riil</h2>
        <button class="btn sm" id="btn-add-exp" type="button">+ Catat Pengeluaran</button>
      </div>

    <div class="stat-grid" style="margin-bottom:14px">
      <div class="card stat"><span>Total Bulan Ini</span><b class="mono">${rp(monthTotal)}</b></div>
      <div class="card stat"><span>Jumlah Transaksi</span><b class="mono">${state.expenses.length}</b></div>
    </div>

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Kategori</th>
            <th>Keterangan</th>
            <th>Nominal</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.expenses.length
              ? state.expenses
                  .map(
                    (e) => `
              <tr>
                <td class="mono">${dmy(new Date(`${e.tanggal}T00:00:00`))}</td>
                <td><span class="status-badge">${esc(e.kategori || "Operasional")}</span></td>
                <td>${esc(e.keterangan)}</td>
                <td class="mono">${rp(e.jumlah)}</td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-exp="${e.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-exp="${e.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="5" class="muted">Belum ada catatan pengeluaran.</td></tr>`
          }
        </tbody>
      </table>
    </div>
    </div>
  `;
}

function showExpenseModal(existing?: Expense): void {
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
          ${["Bahan Cuci", "Kemasan & Plastik", "Listrik & Air", "Peralatan", "Lainnya"]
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
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="ex-save" type="button">SIMPAN</button>
      <button class="btn sec" id="ex-cancel" type="button">BATAL</button>
    </div>
  `);

  const jEl = document.getElementById("ex-jml") as HTMLInputElement;
  jEl.oninput = () => fmtRupiahInput(jEl);
  jEl.onfocus = () => jEl.select();
  document.getElementById("ex-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("ex-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const tanggal = (document.getElementById("ex-tgl") as HTMLInputElement).value;
    const kategori = (document.getElementById("ex-kat") as HTMLSelectElement).value;
    const keterangan = (document.getElementById("ex-ket") as HTMLInputElement).value.trim();
    const jumlah = parseNum(jEl.value);

    if (!tanggal || !keterangan || jumlah <= 0) {
      toast("Isi tanggal, keterangan, dan nominal lebih dari Rp0");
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

export function bindExpenses(): void {
  const addBtn = document.getElementById("btn-add-exp");
  if (addBtn) addBtn.onclick = () => showExpenseModal();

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
}
