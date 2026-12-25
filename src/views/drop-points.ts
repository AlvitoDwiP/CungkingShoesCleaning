import { deleteDropPoint, saveDropPoint, state } from "../store";
import type { DropPoint } from "../types";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc } from "../utils/format";

export function renderDropPoints(): string {
  return `
    <div class="sec-head">
      <h2 class="sec-title">Titik Drop Sepatu (Mitra)</h2>
      <button class="btn sm" id="btn-add-dp" type="button">+ TAMBAH TITIK DROP</button>
    </div>

    <div class="card scroll">
      <table>
        <thead>
          <tr>
            <th>Urutan</th>
            <th>Nama Titik Drop</th>
            <th>Alamat</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${
            state.dropPoints.length
              ? state.dropPoints
                  .map(
                    (dp) => `
              <tr>
                <td class="mono">${dp.urutan}</td>
                <td><strong>${esc(dp.nama)}</strong></td>
                <td class="muted">${esc(dp.alamat || "-")}</td>
                <td><span class="status-badge ${dp.aktif ? "" : "badge-cancel"}">${
                      dp.aktif ? "Aktif" : "Nonaktif"
                    }</span></td>
                <td>
                  <div class="acts">
                    <button class="btn sec xs" data-edit-dp="${dp.id}" type="button">EDIT</button>
                    <button class="btn sec xs" data-del-dp="${dp.id}" type="button">HAPUS</button>
                  </div>
                </td>
              </tr>
            `
                  )
                  .join("")
              : `<tr><td colspan="5" class="muted">Belum ada titik drop.</td></tr>`
          }
        </tbody>
      </table>
    </div>
  `;
}

function showDropPointModal(existing?: DropPoint): void {
  const nextOrder = state.dropPoints.length
    ? Math.max(...state.dropPoints.map((d) => d.urutan)) + 1
    : 1;

  openModal(`
    <h3>${existing ? "EDIT TITIK DROP" : "TAMBAH TITIK DROP"}</h3>
    <div class="row">
      <div>
        <label for="dp-nama">Nama Titik Drop *</label>
        <input id="dp-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Gym / Barbershop / Coffee Shop">
      </div>
      <div>
        <label for="dp-urutan">Urutan Tampil</label>
        <input id="dp-urutan" class="mono" type="number" min="1" value="${
          existing?.urutan ?? nextOrder
        }">
      </div>
    </div>
    <label for="dp-alamat">Alamat Lokasi</label>
    <input id="dp-alamat" value="${esc(existing?.alamat || "")}" placeholder="mis. Jl. Merdeka No. 12">
    <label class="check-row">
      <input id="dp-aktif" type="checkbox" ${
        existing ? (existing.aktif ? "checked" : "") : "checked"
      }>
      <span>Tampilkan di pilihan Drop Sepatu Order Baru</span>
    </label>
    <div class="acts" style="margin-top:16px">
      <button class="btn" id="dp-save" type="button">SIMPAN</button>
      <button class="btn sec" id="dp-cancel" type="button">BATAL</button>
    </div>
  `);

  document.getElementById("dp-cancel")!.onclick = closeModal;

  const saveBtn = document.getElementById("dp-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const nama = (document.getElementById("dp-nama") as HTMLInputElement).value.trim();
    if (!nama) {
      toast("Nama titik drop wajib diisi");
      return;
    }
    const alamat = (document.getElementById("dp-alamat") as HTMLInputElement).value.trim();
    const urutan = Math.max(
      1,
      Number((document.getElementById("dp-urutan") as HTMLInputElement).value) || 1
    );
    const aktif = (document.getElementById("dp-aktif") as HTMLInputElement).checked;
    const id = existing?.id || `dp_${Date.now()}`;

    saveBtn.disabled = true;
    try {
      await saveDropPoint({
        id,
        nama,
        ...(alamat ? { alamat } : {}),
        aktif,
        urutan,
      });
      closeModal();
      toast("Titik drop tersimpan");
    } catch {
      toast("Gagal menyimpan titik drop");
      saveBtn.disabled = false;
    }
  };
}

export function bindDropPoints(): void {
  const addBtn = document.getElementById("btn-add-dp");
  if (addBtn) addBtn.onclick = () => showDropPointModal();

  document.querySelectorAll<HTMLButtonElement>("[data-edit-dp]").forEach((btn) => {
    btn.onclick = () => {
      const dp = state.dropPoints.find((d) => d.id === btn.dataset.editDp);
      if (dp) showDropPointModal(dp);
    };
  });

  document.querySelectorAll<HTMLButtonElement>("[data-del-dp]").forEach((btn) => {
    btn.onclick = async () => {
      const dp = state.dropPoints.find((d) => d.id === btn.dataset.delDp);
      if (!dp) return;
      const ok = await confirmModal({
        title: "Hapus Titik Drop",
        message: `Hapus titik drop "${esc(dp.nama)}"? Order lama yang sudah tercatat tetap aman.`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteDropPoint(dp.id);
        toast("Titik drop dihapus");
      } catch {
        toast("Gagal menghapus titik drop");
      }
    };
  });
}
