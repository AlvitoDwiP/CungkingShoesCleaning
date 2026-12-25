import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, isFirebaseConfigured } from "../firebase";
import { toast } from "../ui/toast";

export function renderLogin(): string {
  if (!isFirebaseConfigured) {
    return `
      <div class="login-wrap">
        <div class="card login-card">
          <img class="login-logo" src="/icons/logo-full.png" alt="Cungking.Shoescleaning">
          <h1>MASUK ADMIN</h1>
          <p class="muted">Mode Lokal aktif — masuk ke dashboard kasir Cungking.Shoescleaning.</p>
          <div class="acts" style="margin-top:18px;flex-direction:column;gap:8px">
            <button class="btn full" id="l-local-enter" type="button">MASUK KE DASHBOARD</button>
            <button class="btn sec full" id="l-back-welcome" type="button">← Kembali ke Halaman Utama</button>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="login-wrap">
      <form class="card login-card" id="login-form">
        <img class="login-logo" src="/icons/logo-full.png" alt="Cungking.Shoescleaning">
        <h1>MASUK OWNER</h1>
        <p class="muted">Akses khusus admin Cungking.Shoescleaning</p>
        <label for="l-email">Email</label>
        <input id="l-email" type="email" autocomplete="email" required placeholder="email@contoh.com">
        <label for="l-pass">Kata Sandi</label>
        <input id="l-pass" type="password" autocomplete="current-password" required placeholder="••••••••">
        <div class="acts" style="margin-top:18px;flex-direction:column;gap:8px">
          <button class="btn full" id="l-submit" type="submit">MASUK</button>
          <button class="btn sec full" id="l-back-welcome" type="button">← Kembali ke Halaman Utama</button>
        </div>
      </form>
    </div>
  `;
}

export function bindLogin(
  onBackWelcome?: () => void,
  onLocalEnter?: () => void
): void {
  const backBtn = document.getElementById("l-back-welcome");
  if (backBtn && onBackWelcome) {
    backBtn.onclick = onBackWelcome;
  }

  const localBtn = document.getElementById("l-local-enter");
  if (localBtn && onLocalEnter) {
    localBtn.onclick = () => {
      onLocalEnter();
      toast("Masuk sebagai Admin (Mode Lokal)");
    };
  }

  const form = document.getElementById("login-form") as HTMLFormElement | null;
  if (!form || !auth) return;
  const firebaseAuth = auth;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = (document.getElementById("l-email") as HTMLInputElement).value.trim();
    const pass = (document.getElementById("l-pass") as HTMLInputElement).value;
    const btn = document.getElementById("l-submit") as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = "MEMPROSES...";
    try {
      await signInWithEmailAndPassword(firebaseAuth, email, pass);
      toast("Berhasil masuk");
    } catch {
      toast("Email atau kata sandi salah");
      btn.disabled = false;
      btn.textContent = "MASUK";
    }
  };
}
