export function ymd(d: Date): string {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function rp(n: number): string {
  return "Rp" + Math.round(n || 0).toLocaleString("id-ID");
}

export function idrDot(n: number): string {
  return "Rp." + Math.round(n || 0).toLocaleString("id-ID");
}

export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c] ?? c;
  });
}

export function parseNum(raw: string): number {
  return parseInt(String(raw).replace(/\D/g, ""), 10) || 0;
}

export function parseDec(raw: string): number {
  const n = parseFloat(String(raw).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function fmtRupiahInput(el: HTMLInputElement): void {
  const digits = el.value.replace(/\D/g, "");
  const n = digits ? parseInt(digits, 10) : 0;
  el.value = rp(n);
}

export function tglShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function tglLong(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function dmy(d: Date): string {
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function normalizeWa(raw: string): string {
  return (raw || "").replace(/\D/g, "").replace(/^0/, "62");
}
