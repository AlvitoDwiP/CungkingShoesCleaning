import { deleteService, saveService, state } from "../store";
import type { Service } from "../types";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc, fmtRupiahInput, parseNum, rp } from "../utils/format";
import { serviceEstimasi } from "../utils/calc";

export function renderServices(): string {
  return `
    <div class="sec-head">
      <h2 class="sec-title">Daftar Layanan & Tarif</h2>
      <button class="btn sm" id="btn-add-svc" type="button">+ TAMBAH LAYANAN</button>
    </div>

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Urutan</th>
            <th>Nama Layanan</th>
            <th>Tarif</th>
            <th>Estimasi</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.services.length
              ? state.services
                  .map(
                    (s) => `
              <tr>
                <td class="mono">${s.urutan}</td>
                <td><strong>${esc(s.nama)}</strong></td>
                <td class="mono">${rp(s.harga)}</td>
                <td class="mono">${serviceEstimasi(s)} hari</td>
                <td><span class="status-badge ${s.aktif ? "" : "badge-cancel"}">${
                      s.aktif ? "Aktif" : "Nonaktif"
                    }</span></td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-svc="${s.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-svc="${s.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="6" class="muted">Belum ada layanan.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function showServiceModal(existing?: Service): void {
  const nextOrder = state.services.length
    ? Math.max(...state.services.map((s) => s.urutan)) + 1
    : 1;

  openModal(`
    <h3>${existing ? "EDIT LAYANAN" : "TAMBAH LAYANAN"}</h3>
    <label for="sv-nama">Nama Layanan *</label>
    <input id="sv-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Deep Clean">
    <div class="row">
      <div>
        <label for="sv-harga">Tarif (IDR)</label>
        <input id="sv-harga" class="mono" inputmode="numeric" value="${rp(
          existing?.harga ?? 0
        )}">
      </div>
      <div>
        <label for="sv-estimasi">Estimasi (Hari)</label>
        <input id="sv-estimasi" class="mono" type="number" min="1" max="60" value="${
          existing ? serviceEstimasi(existing) : 3
        }">
      </div>
      <div>
        <label for="sv-urutan">Urutan Tampil</label>
        <input id="sv-urutan" class="mono" type="number" min="1" value="${
          existing?.urutan ?? nextOrder
        }">
      </div>
    </div>
    <label class="check-row">
      <input id="sv-aktif" type="checkbox" ${
        existing ? (existing.aktif ? "checked" : "") : "checked"
      }>
      <span>Tampilkan di formulir Order Baru</span>
    </label>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="sv-save" type="button">SIMPAN</button>
      <button class="btn sec" id="sv-cancel" type="button">BATAL</button>
    </div>
  `);

  const hEl = document.getElementById("sv-harga") as HTMLInputElement;
  hEl.oninput = () => fmtRupiahInput(hEl);
  hEl.onfocus = () => hEl.select();
  document.getElementById("sv-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("sv-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const nama = (document.getElementById("sv-nama") as HTMLInputElement).value.trim();
    if (!nama) {
      toast("Nama layanan wajib diisi");
      return;
    }
    const harga = parseNum(hEl.value);
    const estimasi_hari = Math.max(
      1,
      Math.min(
        60,
        Math.round(
          Number((document.getElementById("sv-estimasi") as HTMLInputElement).value) || 3
        )
      )
    );
    const urutan = Math.max(
      1,
      Number((document.getElementById("sv-urutan") as HTMLInputElement).value) || 1
    );
    const aktif = (document.getElementById("sv-aktif") as HTMLInputElement).checked;
    const id = existing?.id || `svc_${Date.now()}`;

    saveBtn.disabled = true;
    try {
      await saveService({ id, nama, harga, estimasi_hari, aktif, urutan });
      closeModal();
      toast("Layanan tersimpan");
    } catch {
      toast("Gagal menyimpan layanan");
      saveBtn.disabled = false;
    }
  };
}

export function bindServices(): void {
  const addBtn = document.getElementById("btn-add-svc");
  if (addBtn) addBtn.onclick = () => showServiceModal();

  document.querySelectorAll<HTMLButtonElement>("[data-edit-svc]").forEach((btn) => {
    btn.onclick = () => {
      const svc = state.services.find((s) => s.id === btn.dataset.editSvc);
      if (svc) showServiceModal(svc);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-svc]").forEach((btn) => {
    btn.onclick = async () => {
      const svc = state.services.find((s) => s.id === btn.dataset.delSvc);
      if (!svc) return;
      const ok = await confirmModal({
        title: "Hapus Layanan",
        message: `Hapus layanan "${esc(svc.nama)}"? Order lama yang sudah tersimpan tidak akan terpengaruh.`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      await deleteService(svc.id);
      toast("Layanan dihapus");
    };
  });
}
