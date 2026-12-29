import { pushLog } from "../utils/activity-log";

let timer: number | undefined;

export function toast(msg: string, level?: "info" | "err"): void {
  const isError =
    level === "err" || /^(gagal|error|kesalahan)\b/i.test(msg.trim());
  if (isError) {
    pushLog({
      level: "error",
      action: "ui_error",
      message: msg,
      cloud: true,
    });
  }
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  if (timer) window.clearTimeout(timer);
  timer = window.setTimeout(() => el?.classList.remove("show"), 2600);
}
