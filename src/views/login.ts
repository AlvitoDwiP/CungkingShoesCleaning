import { signInWithEmailAndPassword } from "firebase/auth";
import { auth, isFirebaseConfigured } from "../firebase";
import { toast } from "../ui/toast";
import { verifyLocalLogin } from "../utils/admin-accounts";

export function renderLogin(): string {
  return `
    <div class="login-wrap">
      <form class="card login-card" id="login-form">
        <img class="login-logo" src="/icons/logo-full.webp" alt="Cungking.Shoescleaning">
        <h1>MASUK OWNER</h1>
        <p class="muted">Akses khusus admin Cungking.Shoescleaning</p>
        <label for="l-email">Email</label>
        <input id="l-email" type="email" autocomplete="email" required placeholder="owner@example.id">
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
  onLocalEnter?: (email: string) => void
): void {
  const backBtn = document.getElementById("l-back-welcome");
  if (backBtn && onBackWelcome) {
    backBtn.onclick = onBackWelcome;
  }

  const form = document.getElementById("login-form") as HTMLFormElement | null;
  if (!form) return;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = (document.getElementById("l-email") as HTMLInputElement).value.trim();
    const pass = (document.getElementById("l-pass") as HTMLInputElement).value;
    const btn = document.getElementById("l-submit") as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = "MEMPROSES...";

    if (!isFirebaseConfigured || !auth) {
      const matchedEmail = await verifyLocalLogin(email, pass);
      if (matchedEmail) {
        onLocalEnter?.(matchedEmail);
        toast("Berhasil masuk sebagai Admin");
      } else {
        toast("Email atau kata sandi salah");
        btn.disabled = false;
        btn.textContent = "MASUK";
      }
      return;
    }

    try {
      await signInWithEmailAndPassword(auth, email, pass);
      toast("Berhasil masuk");
    } catch {
      toast("Email atau kata sandi salah");
      btn.disabled = false;
      btn.textContent = "MASUK";
    }
  };
}
