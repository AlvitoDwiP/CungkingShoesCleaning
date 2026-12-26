import { esc } from "../utils/format";

export function renderNotFound(isAuthed: boolean): string {
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  return `
    <div class="login-wrap">
      <div class="card login-card" style="text-align:center">
        <img class="login-logo" src="/icons/logo-full.webp" alt="Cungking.Shoescleaning" style="margin:0 auto 14px">
        <div class="soft-chip" style="display:inline-flex;margin-bottom:10px;font-weight:800">404 · HALAMAN TIDAK DITEMUKAN</div>
        <h1 style="margin:0 0 8px">Ups, Halaman Tidak Ada</h1>
        <p class="muted" style="margin:0 0 14px;line-height:1.55">
          Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.
        </p>
        ${
          path
            ? `<div class="extra-item-box mono" style="margin:0 0 16px;padding:8px 12px;font-size:12px;word-break:break-all;color:var(--muted)">${esc(path)}</div>`
            : ""
        }
        <div class="acts" style="flex-direction:column;gap:8px;margin-top:4px">
          <button class="btn full" id="nf-home" type="button">Kembali ke Beranda</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%">
            <button class="btn sec sm" id="nf-pantau" type="button">Pantau Pesanan</button>
            <button class="btn sec sm" id="nf-admin" type="button">${isAuthed ? "Dashboard Admin" : "Masuk Admin"}</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function bindNotFound(
  onHome: () => void,
  onPantau: () => void,
  onAdmin: () => void
): void {
  const homeBtn = document.getElementById("nf-home");
  if (homeBtn) homeBtn.onclick = onHome;
  const pantauBtn = document.getElementById("nf-pantau");
  if (pantauBtn) pantauBtn.onclick = onPantau;
  const adminBtn = document.getElementById("nf-admin");
  if (adminBtn) adminBtn.onclick = onAdmin;
}
