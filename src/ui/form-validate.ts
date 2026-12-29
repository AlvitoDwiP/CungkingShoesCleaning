import { toast } from "./toast";

function resolveVisibleTarget(el: HTMLElement | null): HTMLElement | null {
  if (!el) return null;
  if (el.tagName === "SELECT" && el.nextElementSibling?.classList.contains("cs-wrap")) {
    return (el.nextElementSibling.querySelector(".cs-trigger") as HTMLElement) || el;
  }
  if (el.parentElement?.classList.contains("dp-wrap")) {
    return (el.parentElement.querySelector(".dp-trigger") as HTMLElement) || el;
  }
  return el;
}

/**
 * Scroll smoothly to the invalid field, highlight + shake it, focus it, and show toast.
 */
export function focusInvalidField(
  el: HTMLElement | null,
  message: string
): null {
  toast(message);
  const target = resolveVisibleTarget(el);
  if (!target) return null;

  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.remove("field-invalid");
  void target.offsetWidth;
  target.classList.add("field-invalid");

  window.setTimeout(() => {
    try {
      target.focus({ preventScroll: true });
    } catch {
      // Ignore focus error
    }
  }, 180);

  const clear = () => target.classList.remove("field-invalid");
  el?.addEventListener("input", clear, { once: true });
  el?.addEventListener("change", clear, { once: true });
  target.addEventListener("click", clear, { once: true });
  window.setTimeout(clear, 2200);

  return null;
}
