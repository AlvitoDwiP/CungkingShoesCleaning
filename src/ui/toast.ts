let timer: number | undefined;

export function toast(msg: string): void {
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
