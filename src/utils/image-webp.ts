/**
 * Compresses any uploaded image File into a lightweight WebP data URL
 * (falling back to JPEG only on browsers lacking WebP canvas export).
 */
export function compressImageToWebP(
  file: File,
  maxSide = 960,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File bukan gambar yang valid"));
      img.onload = () => {
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let out = c.toDataURL("image/webp", quality);
        if (!out.startsWith("data:image/webp")) {
          out = c.toDataURL("image/jpeg", quality);
        }
        if (out.length > 260_000) {
          const smaller = c.toDataURL("image/webp", Math.max(0.5, quality - 0.2));
          out = smaller.startsWith("data:image/webp")
            ? smaller
            : c.toDataURL("image/jpeg", Math.max(0.5, quality - 0.2));
        }
        resolve(out);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}
