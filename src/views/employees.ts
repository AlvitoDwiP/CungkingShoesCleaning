import { deleteEmployee, saveEmployee, state } from "../store";
import type { Employee } from "../types";
import { focusInvalidField } from "../ui/form-validate";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc, fmtRupiahInput, parseNum, rp } from "../utils/format";

export function renderEmployees(): string {
  return `
    <div class="sec-head">
      <div>
        <h2 class="sec-title">Karyawan &amp; Gaji</h2>
        <p class="muted" style="margin:2px 0 0">
          Gaji setiap karyawan dipatok langsung per periode payroll dan otomatis masuk ke pos Tenaga Kerja di Laporan.
        </p>
      </div>
      <button class="btn sm" id="btn-add-emp" type="button">+ Tambah Karyawan</button>
    </div>

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Nama</th>
            <th>Posisi</th>
            <th>Gaji / Periode</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.employees.length
              ? state.employees
                  .map(
                    (e) => `
              <tr>
                <td><strong>${esc(e.nama)}</strong></td>
                <td>${esc(e.posisi || "-")}</td>
                <td class="mono">${rp(e.gaji_tetap)}</td>
                <td><span class="status-badge ${e.aktif ? "" : "badge-cancel"}">${
                      e.aktif ? "Aktif" : "Nonaktif"
                    }</span></td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-emp="${e.id}" type="button">Edit</button>
                    <button class="btn sec xs" data-del-emp="${e.id}" type="button">Hapus</button>
                  </div>
                </td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="5" class="muted">Belum ada karyawan. Laporan masih memakai persentase Tenaga Kerja dari Pengaturan.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function showEmployeeModal(existing?: Employee): void {
  openModal(`
    <h3>${existing ? "Edit Karyawan" : "Tambah Karyawan"}</h3>
    <div class="row">
      <div>
        <label for="em-nama">Nama Karyawan *</label>
        <input id="em-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Andi">
      </div>
      <div>
        <label for="em-pos">Posisi</label>
        <input id="em-pos" value="${esc(existing?.posisi || "")}" placeholder="mis. Teknisi Cuci">
      </div>
    </div>

    <label for="em-tetap">Gaji per Periode (IDR) *</label>
    <input id="em-tetap" class="mono" inputmode="numeric" value="${rp(
      existing?.gaji_tetap ?? 1000000
    )}">

    <label class="check-row">
      <input id="em-aktif" type="checkbox" ${
        existing ? (existing.aktif ? "checked" : "") : "checked"
      }>
      <span>Karyawan aktif (masuk perhitungan payroll)</span>
    </label>

    <div class="acts" style="margin-top:16px">
      <button class="btn" id="em-save" type="button">Simpan</button>
      <button class="btn sec" id="em-cancel" type="button">Batal</button>
    </div>
  `);

  const tetapEl = document.getElementById("em-tetap") as HTMLInputElement;
  tetapEl.oninput = () => fmtRupiahInput(tetapEl);
  document.getElementById("em-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("em-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const namaEl = document.getElementById("em-nama") as HTMLInputElement | null;
    const nama = namaEl?.value.trim() || "";
    const posisi = (document.getElementById("em-pos") as HTMLInputElement).value.trim();
    const gaji_tetap = parseNum(tetapEl.value);
    const aktif = (document.getElementById("em-aktif") as HTMLInputElement).checked;

    if (!nama) {
      focusInvalidField(namaEl, "Nama karyawan wajib diisi");
      return;
    }
    if (gaji_tetap <= 0) {
      focusInvalidField(tetapEl, "Isi nominal gaji lebih dari Rp0");
      return;
    }

    saveBtn.disabled = true;
    try {
      await saveEmployee({
        id: existing?.id || `emp_${Date.now()}`,
        nama,
        posisi,
        tipe_gaji: "tetap",
        gaji_tetap,
        gaji_persen: 0,
        aktif,
      });
      closeModal();
      toast("Data karyawan tersimpan");
    } catch {
      toast("Gagal menyimpan karyawan");
      saveBtn.disabled = false;
    }
  };
}

export function bindEmployees(): void {
  const addBtn = document.getElementById("btn-add-emp");
  if (addBtn) addBtn.onclick = () => showEmployeeModal();

  document.querySelectorAll<HTMLButtonElement>("[data-edit-emp]").forEach((btn) => {
    btn.onclick = () => {
      const emp = state.employees.find((e) => e.id === btn.dataset.editEmp);
      if (emp) showEmployeeModal(emp);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-emp]").forEach((btn) => {
    btn.onclick = async () => {
      const emp = state.employees.find((e) => e.id === btn.dataset.delEmp);
      if (!emp) return;
      const ok = await confirmModal({
        title: "Hapus Karyawan",
        message: `Hapus data karyawan "${esc(emp.nama)}"?`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteEmployee(emp.id);
      toast("Karyawan dihapus");
    };
  });
}
