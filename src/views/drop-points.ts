import { deleteDropPoint, saveDropPoint, state } from "../store";
import type { DropPoint } from "../types";
import { focusInvalidField } from "../ui/form-validate";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { esc } from "../utils/format";
import { compressImageToWebP } from "../utils/image-webp";

function normalizeMapsInput(raw: string): string {
  const val = raw.trim();
  if (!val) return "";
  if (/^https?:\/\//i.test(val)) return val;
  const coordMatch = val.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return `https://www.google.com/maps?q=${coordMatch[1]},${coordMatch[2]}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(val)}`;
}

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
            <th>Gambar</th>
            <th>Nama Titik Drop</th>
            <th>Alamat &amp; Maps</th>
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
                <td>${
                  dp.gambar
                    ? `<img src="${dp.gambar}" alt="${esc(dp.nama)}" style="width:44px;height:32px;object-fit:cover;border-radius:6px;border:1px solid var(--border-subtle)">`
                    : `<span class="muted" style="font-size:11px">-</span>`
                }</td>
                <td><strong>${esc(dp.nama)}</strong></td>
                <td class="muted">
                  ${esc(dp.alamat || "-")}
                  ${
                    dp.maps_url
                      ? `<div><a href="${esc(dp.maps_url)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;font-weight:600;color:var(--ink)">Buka Maps ↗</a></div>`
                      : ""
                  }
                </td>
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
              : `<tr><td colspan="6" class="muted">Belum ada titik drop.</td></tr>`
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

  let imgDataUrl = existing?.gambar || "";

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
    <label for="dp-maps">Link Google Maps / Koordinat (Opsional)</label>
    <input id="dp-maps" value="${esc(existing?.maps_url || "")}" placeholder="mis. https://maps.app.goo.gl/... atau -8.2192, 114.3691">

    <label>Gambar Titik Drop (Otomatis WebP)</label>
    <input id="dp-img-file" type="file" accept="image/*" style="display:none">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
      <button class="btn sec sm" id="dp-img-pick" type="button">${
        imgDataUrl ? "Ganti Gambar" : "Upload Gambar"
      }</button>
      <button class="btn danger sm" id="dp-img-clear" type="button" style="${
        imgDataUrl ? "" : "display:none"
      }">Hapus Gambar</button>
    </div>
    <div id="dp-img-preview" style="margin-top:8px">
      ${
        imgDataUrl
          ? `<img src="${imgDataUrl}" alt="Preview Drop" style="width:100%;max-height:150px;object-fit:cover;border-radius:10px;border:1px solid var(--border-subtle)">`
          : ""
      }
    </div>

    <label class="check-row" style="margin-top:12px">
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

  const imgInput = document.getElementById("dp-img-file") as HTMLInputElement;
  const imgPick = document.getElementById("dp-img-pick") as HTMLButtonElement;
  const imgClear = document.getElementById("dp-img-clear") as HTMLButtonElement;
  const imgPreview = document.getElementById("dp-img-preview")!;

  const syncImgPreview = () => {
    imgPreview.innerHTML = imgDataUrl
      ? `<img src="${imgDataUrl}" alt="Preview Drop" style="width:100%;max-height:150px;object-fit:cover;border-radius:10px;border:1px solid var(--border-subtle)">`
      : "";
    imgPick.textContent = imgDataUrl ? "Ganti Gambar" : "Upload Gambar";
    imgClear.style.display = imgDataUrl ? "" : "none";
  };

  imgPick.onclick = () => {
    imgInput.value = "";
    imgInput.click();
  };
  imgClear.onclick = () => {
    imgDataUrl = "";
    syncImgPreview();
  };
  imgInput.onchange = async () => {
    const file = imgInput.files?.[0];
    if (!file) return;
    try {
      imgDataUrl = await compressImageToWebP(file, 900, 0.78);
      syncImgPreview();
      toast("Gambar dikonversi ke WebP");
    } catch {
      toast("Gagal memproses gambar");
    }
  };

  const saveBtn = document.getElementById("dp-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const namaEl = document.getElementById("dp-nama") as HTMLInputElement | null;
    const nama = namaEl?.value.trim() || "";
    if (!nama) {
      focusInvalidField(namaEl, "Nama titik drop wajib diisi");
      return;
    }
    const alamat = (document.getElementById("dp-alamat") as HTMLInputElement).value.trim();
    const maps_url = normalizeMapsInput(
      (document.getElementById("dp-maps") as HTMLInputElement).value
    );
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
        ...(imgDataUrl ? { gambar: imgDataUrl } : {}),
        ...(maps_url ? { maps_url } : {}),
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
