import { deleteApp, getApp, initializeApp } from "firebase/app";
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  signOut,
  updatePassword,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { app, auth, db, isFirebaseConfigured } from "../firebase";
import { closeModal, openModal } from "../ui/modal";
import { toast } from "../ui/toast";
import { setActorLabelMap } from "./activity-log";
import { esc } from "./format";

export const DEFAULT_OWNER_EMAIL = "owner@example.id";
const DEFAULT_OWNER_PASS = "Owner#2026";
const LS_ACCOUNTS_KEY = "csc-v2-admin-accounts";

interface LocalAccountRecord {
  email: string;
  label?: string;
  passHash: string;
  created_at: string;
}

async function hashPassword(raw: string): Promise<string> {
  const salted = `csc-kasir-v2:${raw}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(salted)
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Simple fallback for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv:${(h >>> 0).toString(16)}`;
}

async function ensureLocalAccounts(): Promise<LocalAccountRecord[]> {
  let list: LocalAccountRecord[] = [];
  try {
    const raw = localStorage.getItem(LS_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalAccountRecord[];
      if (Array.isArray(parsed)) list = parsed;
    }
  } catch {
    // Ignore parse error
  }

  const defaults: Array<[email: string, pass: string, label: string]> = [
    [DEFAULT_OWNER_EMAIL, DEFAULT_OWNER_PASS, "Owner Utama"],
    ["fajrin@owner.csc", "cscFajrin#2026", "Owner Fajrin"],
    ["ayong@owner.csc", "cscAyong#2026", "Owner Ayong"],
  ];

  let changed = false;
  for (const [email, pass, label] of defaults) {
    if (!list.some((a) => a.email.toLowerCase() === email.toLowerCase())) {
      list.push({
        email,
        label,
        passHash: await hashPassword(pass),
        created_at: new Date().toISOString(),
      });
      changed = true;
    }
  }

  if (changed) {
    try {
      localStorage.setItem(LS_ACCOUNTS_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage error
    }
  }
  return list;
}

function saveLocalAccounts(list: LocalAccountRecord[]): void {
  localStorage.setItem(LS_ACCOUNTS_KEY, JSON.stringify(list));
}

export async function verifyLocalLogin(
  email: string,
  password: string
): Promise<string | null> {
  const norm = email.trim().toLowerCase();
  if (!norm || !password) return null;
  const list = await ensureLocalAccounts();
  const h = await hashPassword(password);
  const found = list.find(
    (a) => a.email.toLowerCase() === norm && a.passHash === h
  );
  return found ? found.email : null;
}

export async function changeAdminPassword(
  currentEmail: string,
  oldPass: string,
  newPass: string
): Promise<void> {
  if (newPass.length < 6) {
    throw new Error("Kata sandi baru minimal 6 karakter");
  }
  if (isFirebaseConfigured && auth?.currentUser) {
    const user = auth.currentUser;
    if (!user.email) throw new Error("Akun tidak memiliki email");
    const cred = EmailAuthProvider.credential(user.email, oldPass);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPass);
    return;
  }

  const list = await ensureLocalAccounts();
  const norm = (currentEmail || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
  const oldHash = await hashPassword(oldPass);
  const idx = list.findIndex((a) => a.email.toLowerCase() === norm);
  if (idx < 0 || list[idx].passHash !== oldHash) {
    throw new Error("Kata sandi lama salah");
  }
  list[idx] = { ...list[idx], passHash: await hashPassword(newPass) };
  saveLocalAccounts(list);
}

export async function createAdminAccount(
  newEmail: string,
  newPass: string,
  label = ""
): Promise<void> {
  const norm = newEmail.trim().toLowerCase();
  if (!norm || !norm.includes("@")) {
    throw new Error("Format email tidak valid");
  }
  if (newPass.length < 6) {
    throw new Error("Kata sandi minimal 6 karakter");
  }

  if (isFirebaseConfigured && app && db) {
    const secName = `SecondaryAdmin_${Date.now()}`;
    const secApp = initializeApp(getApp().options, secName);
    try {
      const secAuth = getAuth(secApp);
      await createUserWithEmailAndPassword(secAuth, norm, newPass);
      await signOut(secAuth).catch(() => {});
      await setDoc(doc(db, "admin_users", norm), {
        email: norm,
        ...(label.trim() ? { label: label.trim().slice(0, 60) } : {}),
        created_at: new Date().toISOString(),
      });
    } finally {
      await deleteApp(secApp).catch(() => {});
    }
    return;
  }

  const list = await ensureLocalAccounts();
  if (list.some((a) => a.email.toLowerCase() === norm)) {
    throw new Error("Email akun sudah terdaftar");
  }
  list.push({
    email: norm,
    ...(label.trim() ? { label: label.trim().slice(0, 60) } : {}),
    passHash: await hashPassword(newPass),
    created_at: new Date().toISOString(),
  });
  saveLocalAccounts(list);
}

export async function listAdminAccounts(): Promise<
  Array<{ email: string; label?: string }>
> {
  if (isFirebaseConfigured && db) {
    const snap = await getDocs(collection(db, "admin_users"));
    const items = snap.docs.map((d) => {
      const data = d.data() as { email?: string; label?: string };
      return { email: data.email || d.id, label: data.label };
    });
    setActorLabelMap(items);
    return items;
  }
  const list = await ensureLocalAccounts();
  const items = list.map((a) => ({ email: a.email, label: a.label }));
  setActorLabelMap(items);
  return items;
}

export async function removeAdminAccount(email: string): Promise<void> {
  const norm = email.trim().toLowerCase();
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, "admin_users", norm));
    return;
  }
  const list = await ensureLocalAccounts();
  if (list.length <= 1) {
    throw new Error("Minimal 1 akun admin harus tersisa");
  }
  saveLocalAccounts(list.filter((a) => a.email.toLowerCase() !== norm));
}

export function showChangePasswordModal(currentEmail: string): void {
  openModal(
    `
    <h3>GANTI KATA SANDI</h3>
    <p class="muted" style="font-size:12.5px;margin:4px 0 12px">
      Akun aktif: <strong class="mono">${esc(currentEmail)}</strong>
    </p>
    <form id="cp-form">
      <label for="cp-old">Kata Sandi Lama *</label>
      <input id="cp-old" type="password" autocomplete="current-password" required placeholder="Masukkan kata sandi saat ini">
      <label for="cp-new">Kata Sandi Baru *</label>
      <input id="cp-new" type="password" autocomplete="new-password" required placeholder="Minimal 6 karakter">
      <label for="cp-conf">Ulangi Kata Sandi Baru *</label>
      <input id="cp-conf" type="password" autocomplete="new-password" required placeholder="Ketik ulang kata sandi baru">
      <div class="acts" style="margin-top:16px">
        <button class="btn" id="cp-save" type="submit">SIMPAN PASSWORD</button>
        <button class="btn sec" id="cp-cancel" type="button">BATAL</button>
      </div>
    </form>
  `,
    "460px"
  );

  document.getElementById("cp-cancel")!.onclick = closeModal;
  const form = document.getElementById("cp-form") as HTMLFormElement;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const oldP = (document.getElementById("cp-old") as HTMLInputElement).value;
    const newP = (document.getElementById("cp-new") as HTMLInputElement).value;
    const confP = (document.getElementById("cp-conf") as HTMLInputElement).value;
    if (newP !== confP) {
      toast("Konfirmasi kata sandi baru tidak cocok");
      return;
    }
    const btn = document.getElementById("cp-save") as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = "MENYIMPAN...";
    try {
      await changeAdminPassword(currentEmail, oldP, newP);
      closeModal();
      toast("Kata sandi berhasil diperbarui");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Gagal mengganti kata sandi"
      );
      btn.disabled = false;
      btn.textContent = "SIMPAN PASSWORD";
    }
  };
}

export function showManageAccountsModal(currentEmail: string): void {
  openModal(
    `
    <h3>KELOLA &amp; TAMBAH AKUN ADMIN</h3>
    <p class="muted" style="font-size:12.5px;margin:4px 0 12px">
      Tambahkan akun baru untuk partner atau kasir agar bisa masuk dengan email &amp; kata sandi sendiri.
    </p>
    <form id="aa-form" class="extra-item-box" style="margin:0 0 14px;padding:12px">
      <div class="row">
        <div>
          <label for="aa-email">Email Akun Baru *</label>
          <input id="aa-email" type="email" required placeholder="mis. kasir@cungking.id">
        </div>
        <div>
          <label for="aa-label">Nama / Peran (Opsional)</label>
          <input id="aa-label" placeholder="mis. Kasir Shift Sore">
        </div>
      </div>
      <label for="aa-pass">Kata Sandi *</label>
      <input id="aa-pass" type="password" required placeholder="Minimal 6 karakter">
      <div class="acts" style="margin-top:12px">
        <button class="btn sm" id="aa-add" type="submit">+ TAMBAH AKUN</button>
      </div>
    </form>
    <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:6px">DAFTAR AKUN TERDAFTAR</div>
    <div id="aa-list" style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto">
      <span class="muted" style="font-size:12.5px">Memuat daftar akun...</span>
    </div>
    <div class="acts" style="margin-top:14px">
      <button class="btn sec" id="aa-close" type="button">TUTUP</button>
    </div>
  `,
    "520px"
  );

  document.getElementById("aa-close")!.onclick = closeModal;

  const renderList = async () => {
    const box = document.getElementById("aa-list");
    if (!box) return;
    try {
      const accounts = await listAdminAccounts();
      if (!accounts.length) {
        box.innerHTML = `<span class="muted" style="font-size:12.5px">Belum ada akun tambahan di daftar ini.</span>`;
        return;
      }
      box.innerHTML = accounts
        .map((a) => {
          const isSelf = a.email.toLowerCase() === currentEmail.toLowerCase();
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--surface)">
              <div>
                <strong class="mono" style="font-size:12.5px">${esc(a.email)}</strong>
                ${a.label ? `<div class="muted" style="font-size:11px">${esc(a.label)}</div>` : ""}
              </div>
              ${
                isSelf
                  ? `<span class="status-badge">Aktif</span>`
                  : `<button class="btn danger xs" data-rm-acc="${esc(a.email)}" type="button">Hapus</button>`
              }
            </div>
          `;
        })
        .join("");

      box.querySelectorAll<HTMLButtonElement>("[data-rm-acc]").forEach((btn) => {
        btn.onclick = async () => {
          const target = btn.dataset.rmAcc!;
          btn.disabled = true;
          try {
            await removeAdminAccount(target);
            toast("Akun dihapus");
            await renderList();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Gagal menghapus akun");
            btn.disabled = false;
          }
        };
      });
    } catch {
      box.innerHTML = `<span class="muted" style="font-size:12.5px">Gagal memuat daftar akun.</span>`;
    }
  };

  void renderList();

  const form = document.getElementById("aa-form") as HTMLFormElement;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = (document.getElementById("aa-email") as HTMLInputElement).value.trim();
    const label = (document.getElementById("aa-label") as HTMLInputElement).value.trim();
    const pass = (document.getElementById("aa-pass") as HTMLInputElement).value;
    const btn = document.getElementById("aa-add") as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = "MENAMBAHKAN...";
    try {
      await createAdminAccount(email, pass, label);
      toast(`Akun ${email} berhasil ditambahkan`);
      form.reset();
      await renderList();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gagal menambahkan akun");
    } finally {
      btn.disabled = false;
      btn.textContent = "+ TAMBAH AKUN";
    }
  };
}
