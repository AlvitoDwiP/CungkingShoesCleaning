import { deleteService, saveService, state } from "../store";
import type { Service } from "../types";
import { focusInvalidField } from "../ui/form-validate";
import { closeModal, confirmModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { serviceEstimasi } from "../utils/calc";
import { esc, fmtRupiahInput, parseNum, rp } from "../utils/format";
import { compressImageToWebP } from "../utils/image-webp";

export function renderServices(): string {
  return `
    <div class="sec-head">
      <h2 class="sec-title">Daftar Treatment & Tarif</h2>
      <button class="btn sm" id="btn-add-svc" type="button">+ TAMBAH TREATMENT</button>
    </div>

    <div class="card scroll svc-desktop-table">
      <table>
        <thead>
          <tr>
            <th>Urutan</th>
            <th>Nama Treatment</th>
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
                <td>
                  <div style="display:flex;align-items:center;gap:10px">
                    <img src="${s.gambar || "/icons/welcome-showcase.webp"}" alt="${esc(s.nama)}" style="width:36px;height:36px;object-fit:contain;border-radius:8px;border:1px solid var(--border-subtle);background:#fff;flex:0 0 36px">
                    <strong>${esc(s.nama)}</strong>
                  </div>
                </td>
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

    <div class="svc-mobile-list">
      ${
        state.services.length
          ? state.services
              .map(
                (s) => `
          <div class="card svc-mob-card">
            <div class="svc-mob-top">
              <div style="display:flex;align-items:center;gap:10px;min-width:0">
                <img src="${s.gambar || "/icons/welcome-showcase.webp"}" alt="${esc(s.nama)}" class="svc-mob-img">
                <div style="min-width:0">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="mono muted" style="font-size:11px">#${s.urutan}</span>
                    <strong style="font-size:14px">${esc(s.nama)}</strong>
                  </div>
                  <div class="muted mono" style="font-size:12px;margin-top:2px">
                    ${rp(s.harga)} · ${serviceEstimasi(s)} hari
                  </div>
                </div>
              </div>
              <span class="status-badge ${s.aktif ? "" : "badge-cancel"}">${
                s.aktif ? "Aktif" : "Nonaktif"
              }</span>
            </div>
            <div class="acts" style="margin-top:10px;justify-content:flex-end;gap:8px">
              <button class="btn sec xs" data-edit-svc="${s.id}" type="button">EDIT</button>
              <button class="btn danger xs" data-del-svc="${s.id}" type="button">HAPUS</button>
            </div>
          </div>
        `
              )
              .join("")
          : `<div class="card muted">Belum ada layanan.</div>`
      }
    </div>
  `;
}

export function showServiceModal(existing?: Service): void {
  const nextOrder = state.services.length
    ? Math.max(...state.services.map((s) => s.urutan)) + 1
    : 1;
  let gambarDataUrl = existing?.gambar || "";

  openModal(`
    <h3>${existing ? "EDIT TREATMENT" : "TAMBAH TREATMENT"}</h3>
    <label for="sv-nama">Nama Treatment *</label>
    <input id="sv-nama" value="${esc(existing?.nama || "")}" placeholder="mis. Deep Clean">
    <div class="row">
      <div>
        <label for="sv-harga">Tarif Jual (IDR)</label>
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

    <div style="margin-top:10px">
      <label for="sv-desc">Caption / Deskripsi (Tampil di Halaman Klien — Opsional)</label>
      <textarea id="sv-desc" rows="2" maxlength="250" placeholder="mis. Bersih menyeluruh dari luar, dalam, tali, sampai insole.">${esc(
        existing?.deskripsi || ""
      )}</textarea>
    </div>

    <div style="margin-top:10px">
      <label>Gambar Treatment (Halaman Utama Customer — Opsional)</label>
      <input id="sv-img-file" type="file" accept="image/*" style="display:none">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
        <div id="sv-img-prev" style="width:52px;height:52px;border-radius:10px;border:1px solid var(--border-subtle);background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden">
          <img src="${gambarDataUrl || "/icons/welcome-showcase.webp"}" alt="Preview" style="width:100%;height:100%;object-fit:contain">
        </div>
        <button class="btn sec sm" id="sv-img-pick" type="button">${
          gambarDataUrl ? "Upload Ulang Gambar" : "Upload Gambar"
        }</button>
        <button class="btn danger sm" id="sv-img-clear" type="button" style="${
          gambarDataUrl ? "" : "display:none"
        }">Reset Default</button>
      </div>
    </div>

    <label class="check-row" style="margin-top:10px">
      <input id="sv-aktif" type="checkbox" ${
        existing ? (existing.aktif ? "checked" : "") : "checked"
      }>
      <span>Tampilkan di formulir Order Baru &amp; Halaman Utama</span>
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

  const imgInput = document.getElementById("sv-img-file") as HTMLInputElement;
  const imgPick = document.getElementById("sv-img-pick") as HTMLButtonElement;
  const imgClear = document.getElementById("sv-img-clear") as HTMLButtonElement;
  const imgPrev = document.getElementById("sv-img-prev") as HTMLElement;

  const syncImgUI = () => {
    imgPrev.innerHTML = `<img src="${
      gambarDataUrl || "/icons/welcome-showcase.webp"
    }" alt="Preview" style="width:100%;height:100%;object-fit:contain">`;
    imgPick.textContent = gambarDataUrl ? "Upload Ulang Gambar" : "Upload Gambar";
    imgClear.style.display = gambarDataUrl ? "" : "none";
  };

  imgPick.onclick = () => {
    imgInput.value = "";
    imgInput.click();
  };
  imgInput.onchange = async () => {
    const f = imgInput.files?.[0];
    if (!f) return;
    try {
      gambarDataUrl = await compressImageToWebP(f, 480, 0.82);
      syncImgUI();
      toast("Gambar layanan dimuat");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal memuat gambar");
    }
  };
  imgClear.onclick = () => {
    gambarDataUrl = "";
    syncImgUI();
  };

  const saveBtn = document.getElementById("sv-save") as HTMLButtonElement;
  saveBtn.onclick = async () => {
    const namaEl = document.getElementById("sv-nama") as HTMLInputElement | null;
    const nama = namaEl?.value.trim() || "";
    if (!nama) {
      focusInvalidField(namaEl, "Nama layanan wajib diisi");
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
    const deskripsi = (
      (document.getElementById("sv-desc") as HTMLTextAreaElement | null)?.value || ""
    )
      .trim()
      .slice(0, 250);
    const aktif = (document.getElementById("sv-aktif") as HTMLInputElement).checked;
    const id = existing?.id || `svc_${Date.now()}`;

    saveBtn.disabled = true;
    try {
      await saveService({
        id,
        nama,
        harga,
        ...(existing?.hpp && existing.hpp > 0 ? { hpp: existing.hpp } : {}),
        estimasi_hari,
        ...(gambarDataUrl ? { gambar: gambarDataUrl } : {}),
        ...(deskripsi ? { deskripsi } : {}),
        aktif,
        urutan,
      });
      closeModal();
      toast("Treatment tersimpan");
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
        title: "Hapus Treatment",
        message: `Hapus layanan "${esc(svc.nama)}"? Order lama yang sudah tersimpan tidak akan terpengaruh.`,
        confirmText: "Ya, Hapus",
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteService(svc.id);
        toast("Treatment dihapus");
      } catch {
        toast("Gagal menghapus layanan");
      }
    };
  });
}
