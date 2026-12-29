export interface BookingPrefill {
  nama: string;
  wa: string;
  alamat: string;
  drop_point?: string;
  items: Array<{ sepatu: string; layanan: string; harga: number }>;
  cat?: string;
  payNow?: boolean;
}

export function encodeBookingPrefill(data: BookingPrefill): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeBookingPrefill(token: string): BookingPrefill | null {
  try {
    const pad = token.length % 4 === 0 ? "" : "=".repeat(4 - (token.length % 4));
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as BookingPrefill;
    if (!parsed || typeof parsed.nama !== "string" || !Array.isArray(parsed.items)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("620")) return `62${digits.slice(3)}`;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

const ID_WA_PREFIX_RE = /^08(1[1-9]|2[1-3]|3[1-8]|5[1-9]|7[78]|8[1-9]|9[5-9])/;

/**
 * Returns an Indonesian error message if the WA number is invalid/fake, or null if valid.
 */
export function validateIndonesianWa(raw: string): string | null {
  const norm = normalizeWaNumber(raw);
  if (!norm) return "No. WhatsApp aktif wajib diisi";
  if (!norm.startsWith("628") || norm.length < 11 || norm.length > 15) {
    return "Format No. WhatsApp harus nomor HP Indonesia (10–14 digit, mis. 0812xxxxxxxx)";
  }
  const local = `0${norm.slice(2)}`;
  if (!ID_WA_PREFIX_RE.test(local)) {
    return "Prefix nomor WhatsApp Indonesia tidak dikenali (cek kembali nomor Anda)";
  }
  const tail = local.slice(2);
  if (
    /^(\d)\1{6,}$/.test(tail) ||
    "01234567890123".includes(tail) ||
    "98765432109876".includes(tail)
  ) {
    return "Masukkan nomor WhatsApp asli Anda (bukan angka berulang atau berurutan)";
  }
  return null;
}
