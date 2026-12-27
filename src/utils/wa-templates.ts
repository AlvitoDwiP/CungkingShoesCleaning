import type { DropPoint, Order, Service, Settings } from "../types";
import { normalizeWaNumber } from "./booking-prefill";
import { orderDeadline, orderDibayar, orderItems, orderSisa } from "./calc";
import { rp, tglLong } from "./format";
import { triggerDownload } from "./report-pdf";

export type WaTemplateMode = "confirm" | "payment" | "underpay" | "ready" | "refund" | "pickup_reminder";

export function isDropOrder(o: Order): boolean {
  return Boolean(o.drop_point) || o.alamat.startsWith("Drop:");
}

export function getOrderLocationInfo(
  o: Order,
  dropPoints: DropPoint[]
): { isDrop: boolean; detail: string } {
  const isDrop = isDropOrder(o);
  if (!isDrop) return { isDrop: false, detail: o.alamat };
  const dropName = o.drop_point || o.alamat.replace(/^Drop:\s*/i, "").trim();
  const dp = dropPoints.find(
    (d) => d.nama.toLowerCase() === dropName.toLowerCase()
  );
  const detail = dp?.alamat ? `${dropName} (${dp.alamat})` : dropName;
  return { isDrop: true, detail };
}

export function buildWaUrl(wa: string, text: string): string {
  const num = normalizeWaNumber(wa);
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : "";
}

export function buildOrderWaText(
  o: Order,
  settings: Settings,
  services: Service[],
  dropPoints: DropPoint[],
  mode?: WaTemplateMode
): string {
  const itemsText = orderItems(o)
    .map((x, i) => `${i + 1}. ${x.sepatu} (${x.layanan}) — ${rp(x.harga)}`)
    .join("\n");
  const dibayar = orderDibayar(o);
  const sisa = orderSisa(o);
  const { isDrop, detail } = getOrderLocationInfo(o, dropPoints);

  const resolvedMode: WaTemplateMode =
    mode ||
    (sisa < 0
      ? "refund"
      : o.status === "Selesai" || o.status === "Diambil"
      ? sisa > 0
        ? "payment"
        : "ready"
      : "confirm");

  if (resolvedMode === "refund") {
    const lebih = Math.abs(sisa);
    return [
      `Halo Kak *${o.nama}*,`,
      `Pesanan dengan kode *${o.kode}* sudah *selesai dicuci* dan terdapat penyesuaian layanan.`,
      "",
      itemsText,
      "",
      `• Total Terbaru : *${rp(o.harga)}*`,
      `• Sudah Dibayar : ${rp(dibayar)}`,
      `• *Kelebihan Pembayaran : ${rp(lebih)}*`,
      "",
      `Kelebihan dana sebesar *${rp(lebih)}* akan kami kembalikan (secara tunai saat ${
        isDrop ? `pengambilan di tempat drop *${detail}*` : "pengantaran"
      }, atau via transfer — silakan kirim nomor rekening Anda di chat ini jika ingin ditransfer). Terima kasih!`,
    ].join("\n");
  }

  if (resolvedMode === "underpay") {
    const targetLabel = isDrop
      ? `bisa diambil di tempat drop *${detail}*`
      : `kami antar ke alamat Anda (*${detail}*)`;
    return [
      `Halo Kak *${o.nama}*,`,
      `Pesanan dengan kode *${o.kode}* terdapat *penambahan / perubahan layanan* dan hasil cucian sudah rapi.`,
      "",
      itemsText,
      "",
      `• Total Terbaru : *${rp(o.harga)}*`,
      `• Sudah Dibayar : ${rp(dibayar)}`,
      `• *Kekurangan Pembayaran : ${rp(sisa)}*`,
      "",
      `Mohon transfer/lunasi selisih kekurangannya terlebih dahulu sebelum status menjadi *Selesai* dan ${targetLabel}:`,
      ...(settings.nota_accounts && settings.nota_accounts.length > 0
        ? settings.nota_accounts
        : [settings.rekening_bca, settings.rekening_seabank].filter(Boolean)
      ).map((acc) => `• ${acc}`),
      `• Tunai saat pengambilan/pengantaran`,
      "",
      `Jika ingin melakukan pembayaran melalui *QRIS*, silakan konfirmasi di chat ini, nanti akan kami kirimkan kode QR-nya.`,
      `Apabila sudah transfer/bayar selisihnya, mohon balas chat ini dengan bukti pembayarannya. Terima kasih!`,
    ].join("\n");
  }

  if (resolvedMode === "payment") {
    const targetLabel = isDrop
      ? `bisa diambil di tempat drop *${detail}*`
      : `kami antar ke alamat Anda (*${detail}*)`;
    return [
      `Halo Kak *${o.nama}*,`,
      `Kabar baik! Pesanan dengan kode *${o.kode}* sudah *selesai dicuci* dan hasilnya sudah rapi.`,
      "",
      itemsText,
      "",
      `Sebelum status menjadi *Selesai* dan ${targetLabel}, mohon selesaikan pelunasan terlebih dahulu:`,
      `• Total Tagihan : *${rp(o.harga)}*`,
      ...(dibayar > 0 ? [`• Sudah Dibayar : ${rp(dibayar)}`] : []),
      `• *Sisa Pelunasan : ${rp(sisa)}*`,
      "",
      `Pembayaran dapat melalui:`,
      ...(settings.nota_accounts && settings.nota_accounts.length > 0
        ? settings.nota_accounts
        : [settings.rekening_bca, settings.rekening_seabank].filter(Boolean)
      ).map((acc) => `• ${acc}`),
      `• Tunai saat pengambilan/pengantaran`,
      "",
      `Jika ingin melakukan pembayaran melalui *QRIS*, silakan konfirmasi di chat ini, nanti akan kami kirimkan kode QR-nya.`,
      `Apabila sudah transfer/bayar, mohon balas chat ini dengan bukti pembayarannya agar segera kami proses ke tahap Selesai. Terima kasih!`,
    ].join("\n");
  }

  if (resolvedMode === "pickup_reminder") {
    return [
      `Halo Kak *${o.nama}*,`,
      `Sekadar mengingatkan bahwa pesanan cuci sepatu Anda dengan kode *${o.kode}* sudah *SELESAI* dan menunggu serah terima.`,
      "",
      itemsText,
      "",
      isDrop
        ? `Pesanan sudah dapat diambil di tempat drop *${detail}* sesuai jam operasional.`
        : `Pesanan siap kami antar ke alamat *${detail}*. Mohon konfirmasi waktu yang tepat untuk pengantaran.`,
      "",
      `Terima kasih!`,
    ].join("\n");
  }

  if (resolvedMode === "ready") {
    return [
      `Halo Kak *${o.nama}*,`,
      `Pesanan Anda dengan kode *${o.kode}* sudah *SELESAI*!`,
      "",
      itemsText,
      "",
      `• Status Pembayaran : *LUNAS* (${rp(o.harga)})`,
      isDrop
        ? `• Pengambilan : Pesanan sudah bisa diambil di tempat drop *${detail}*.`
        : `• Pengantaran : Pesanan akan segera *kami antar ke alamat Anda* (*${detail}*).`,
      "",
      isDrop
        ? `Silakan diambil sesuai jam operasional titik drop. Terima kasih sudah mempercayakan perawatan sepatunya di *Cungking.ShoesCleaning*!`
        : `Mohon konfirmasi di chat ini jika sudah siap menerima pengantaran. Terima kasih sudah mempercayakan perawatan sepatunya di *Cungking.ShoesCleaning*!`,
    ].join("\n");
  }

  const dl = orderDeadline(o, services);
  const bagItems = orderItems(o).filter((x) =>
    x.layanan.toLowerCase().includes("bag deep clean")
  );
  const scheduleLabel = isDrop ? "Jadwal Rencana Drop" : "Jadwal Penjemputan";
  const scheduleLine = o.planned_date
    ? o.planned_date_original && o.planned_date_original !== o.planned_date
      ? `${scheduleLabel} : *${tglLong(o.planned_date)}* *(disesuaikan admin dari rencana awal ${tglLong(o.planned_date_original)})*`
      : `${scheduleLabel} : *${tglLong(o.planned_date)}*`
    : "";
  return [
    `Halo Kak *${o.nama}*, pesanan di *Cungking.ShoesCleaning* sudah kami konfirmasi dan sedang diproses (*Dicuci*)!`,
    "",
    `Kode Pesanan : *${o.kode}*`,
    `Lokasi : ${o.alamat}`,
    ...(scheduleLine ? [scheduleLine] : []),
    "",
    itemsText,
    ...(bagItems.length
      ? [
          "",
          `Khusus item tas Anda dimasukkan ke kategori *${bagItems
            .map((b) => `${b.layanan} (${rp(b.harga)})`)
            .join(", ")}*.`,
        ]
      : []),
    "",
    `Total : *${rp(o.harga)}*`,
    ...(dibayar > 0 ? [`Sudah Dibayar : ${rp(dibayar)}`] : []),
    sisa > 0 ? `Sisa Pembayaran : *${rp(sisa)}*` : "Status Pembayaran : *LUNAS*",
    `Estimasi Selesai : *${tglLong(dl)}*`,
    "",
    `Pantau progres pesanan Anda kapan saja di:`,
    `${typeof window !== "undefined" ? window.location.origin : "https://cungkingshoescleaning.vercel.app"}/pantau`,
    "",
    "_Nota gambar terlampir di chat ini._",
  ].join("\n");
}

export function prepareNotaPngForWa(pngBlob: Blob, filename: string): void {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    void navigator.clipboard
      .write([new ClipboardItem({ "image/png": pngBlob })])
      .catch(() => {});
  }
  window.setTimeout(() => {
    triggerDownload(pngBlob, filename);
  }, 120);
}
