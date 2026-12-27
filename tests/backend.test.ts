import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "xlsx";

// Mock localStorage before importing store
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    mem.set(k, v);
  },
  removeItem: (k: string) => {
    mem.delete(k);
  },
  clear: () => mem.clear(),
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};

import {
  addOrderPayment,
  advanceOrderStatus,
  approveBooking,
  cancelOrder,
  createOrder,
  DEFAULT_SETTINGS,
  deleteExpense,
  deleteService,
  importOrdersBatch,
  markNotaDownloaded,
  saveEmployee,
  saveExpense,
  saveService,
  saveSettings,
  startSubscriptions,
  state,
  submitCustomerBooking,
  togglePayrollDone,
} from "../src/store.ts";
import {
  calcPeriodReport,
  orderDibayar,
  orderSisa,
} from "../src/utils/calc.ts";
import { parseImportFile } from "../src/utils/import-data.ts";
import { buildOrderWaText } from "../src/utils/wa-templates.ts";

test("Local store lifecycle: seed, order, payment, block unpaid Diambil, cancel, CRUD & import", async () => {
  mem.clear();
  let updates = 0;
  startSubscriptions(() => {
    updates++;
  });

  assert.equal(state.syncStatus, "local");
  assert.equal(state.services.length, 15);
  assert.ok(updates >= 1);

  // 1. Create order with DP 20.000 of 50.000
  const o1 = await createOrder({
    nama: "Budi",
    wa: "08123456789",
    alamat: "Banyuwangi",
    items: [{ sepatu: "Nike AF1", layanan: "Deep Clean", harga: 50000 }],
    cat: "Sol aman",
    dp: 20000,
    met: "Tunai",
  });
  assert.match(o1.kode, /^CSC-\d{6}-001$/);
  assert.equal(orderDibayar(o1), 20000);
  assert.equal(orderSisa(o1), 30000);

  // 2. Order created by admin starts at Dicuci; block Dicuci -> Selesai when unpaid
  await markNotaDownloaded(o1.id);
  await assert.rejects(
    () => advanceOrderStatus(o1.id),
    /Lunasi pembayaran dulu/
  );

  // 3. Pay remaining 30.000, then advance to Selesai and Diambil
  await addOrderPayment(o1.id, {
    tgl: new Date().toISOString(),
    jml: 30000,
    met: "QRIS",
  });
  assert.equal(await advanceOrderStatus(o1.id), "Selesai");
  assert.equal(await advanceOrderStatus(o1.id), "Diambil");
  const updatedO1 = state.orders.find((x) => x.id === o1.id)!;
  assert.equal(orderSisa(updatedO1), 0);
  assert.ok(updatedO1.keluar);

  // 5. Create order o2 with DP and cancel it -> excluded from omzet
  const o2 = await createOrder({
    nama: "Siti",
    wa: "08999",
    alamat: "",
    items: [{ sepatu: "Vans", layanan: "Fast Clean", harga: 35000 }],
    cat: "",
    dp: 15000,
    met: "Transfer",
  });
  assert.match(o2.kode, /^CSC-\d{6}-002$/);
  await cancelOrder(o2.id);
  assert.equal(state.orders.find((x) => x.id === o2.id)?.status, "Dibatalkan");

  // 6. Services CRUD
  await saveService({
    id: "svc_custom",
    nama: "Whitening",
    harga: 80000,
    aktif: true,
    urutan: 99,
  });
  assert.ok(state.services.some((s) => s.id === "svc_custom"));
  await deleteService("svc_custom");
  assert.ok(!state.services.some((s) => s.id === "svc_custom"));

  // 7. Expenses CRUD
  const expBefore = state.expenses.length;
  const todayStr = new Date().toISOString().slice(0, 10);
  await saveExpense({
    id: "exp_1",
    tanggal: todayStr,
    keterangan: "Sabun 1L",
    kategori: "Bahan Cuci",
    jumlah: 10000,
    created_at: new Date().toISOString(),
  });
  assert.equal(state.expenses.length, expBefore + 1);

  // 8. Report calculation: after_hpp vs replace_bahan
  const now = new Date();
  const P = {
    a: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0),
    b: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999),
    key: `${todayStr}_${todayStr}`,
  };

  // Omzet = 50.000 (o2 Dibatalkan excluded!)
  // after_hpp: bb = floor(50000*16.66/100)=8330, tk = floor(50000*26.67/100)=13335, lb = 50000-21665=28335, fin = 28335-10000 = 18335
  const rep1 = calcPeriodReport(
    state.orders,
    state.expenses,
    { ...DEFAULT_SETTINGS, expense_mode: "after_hpp" },
    state.payroll,
    P
  );
  assert.equal(rep1.om, 50000);
  assert.equal(rep1.expTot, 10000);
  assert.equal(rep1.fin, 18335);
  assert.equal(rep1.fj + rep1.ay + rep1.kas, rep1.fin);

  // replace_bahan: tk = 13335, fin = 50000 - 13335 - 10000 = 26665
  const rep2 = calcPeriodReport(
    state.orders,
    state.expenses,
    { ...DEFAULT_SETTINGS, expense_mode: "replace_bahan" },
    state.payroll,
    P
  );
  assert.equal(rep2.fin, 26665);

  await deleteExpense("exp_1");
  assert.equal(state.expenses.length, expBefore);

  // 9. Payroll & Settings
  await togglePayrollDone(P.key, "f");
  assert.equal(state.payroll[P.key]?.f, true);
  await saveSettings({ ...DEFAULT_SETTINGS, per_sd: 1, per_ed: 28 });
  assert.equal(state.settings.per_sd, 1);

  // 11. Custom Employees (Opsi A: replaces bagi_tk% when active)
  await saveEmployee({
    id: "emp_1",
    nama: "Andi",
    posisi: "Cuci",
    tipe_gaji: "kombinasi",
    gaji_tetap: 5000,
    gaji_persen: 10,
    aktif: true,
  });
  // Omzet 50.000 -> gaji Andi = 5.000 + 10%(50.000) = 10.000
  // replace_bahan: fin = 50.000 - 10.000 (tk) - 0 (exp) = 40.000
  const repEmp = calcPeriodReport(
    state.orders,
    state.expenses,
    { ...DEFAULT_SETTINGS, expense_mode: "replace_bahan" },
    state.payroll,
    P,
    state.employees
  );
  assert.equal(repEmp.usingCustomEmployees, true);
  assert.equal(repEmp.tk, 10000);
  assert.equal(repEmp.fin, 40000);
  await togglePayrollDone(P.key, "emp_1");
  assert.equal(state.payroll[P.key]?.emp?.emp_1, true);

  // 10. Import CSV & collision check
  const csv = [
    "Kode,Tgl Masuk,Nama,Sepatu,Layanan,Total,Dibayar,Sisa,Status,Tgl Keluar",
    `${o1.kode},${todayStr},Dup,Nike,Fast Clean,35000,35000,0,Diambil,${todayStr}`,
    `CSC-${todayStr.slice(2).replace(/-/g, "")}-005,${todayStr},Andi,Adidas,Deep Clean,50000,50000,0,Selesai,`,
  ].join("\n");

  const preview = parseImportFile(
    csv,
    "export.csv",
    new Set(state.orders.map((o) => o.kode))
  );
  assert.equal(preview.duplicates, 1);
  assert.equal(preview.valid.length, 1);
  const imported = await importOrdersBatch(preview.valid);
  assert.equal(imported, 1);

  // Next created order must jump past -005 to -006!
  const o3 = await createOrder({
    nama: "Rina",
    wa: "",
    alamat: "",
    items: [{ sepatu: "Converse", layanan: "Deep Clean", harga: 50000 }],
    cat: "",
    dp: 0,
    met: "Tunai",
  });
  assert.match(o3.kode, /^CSC-\d{6}-006$/);

  // 11. Import CSC Sheet format (.csv and .xlsx) with failure details
  const cscCsv = [
    "No,Nama/Jenis barang,Nama Pemilik,Treatment,Tanggal masuk,Tanggal selesai,Harga,Jenis pembayaran,Status,Catatan",
    "1,NB 1906 B,Mas Rohman,Deep Clean,27 Oktober,31 Oktober,Rp30.000,qris,DONE,",
    "2,Reebok Cream,Mas Andre,Deep Clean,,2 Nov,Rp30.000,,DONE,",
    "3,Hoka running,Mas Dehan,Deep Clean,5 Desember,,Rp30.000,Qris,,",
    "4,Tas e Bimo,Bimo,Bag deep clean,7 Desember,,Rp15.000,,ON PROGRESS,",
    "5,NB 1906 B,Mas Rohman,Deep Clean,27 Oktober,31 Oktober,Rp30.000,qris,DONE,",
  ].join("\n");
  const cscCsvPreview = parseImportFile(cscCsv, "cleaning-nov.csv", new Set(), { year: 2026 });
  assert.equal(cscCsvPreview.totalRows, 5);
  assert.equal(cscCsvPreview.valid.length, 4);
  assert.equal(cscCsvPreview.duplicates, 1);
  assert.equal(cscCsvPreview.failures.length, 1);
  assert.equal(cscCsvPreview.failures[0]?.kind, "duplicate");
  assert.equal(cscCsvPreview.valid[0].status, "Diambil");
  assert.equal(cscCsvPreview.valid[0].masuk, "2026-10-27");
  assert.equal(cscCsvPreview.valid[0].payments[0]?.met, "QRIS");
  assert.equal(cscCsvPreview.valid[1].masuk, "2026-10-27");
  assert.equal(cscCsvPreview.valid[1].payments[0]?.met, "Tunai");
  assert.equal(cscCsvPreview.valid[2].status, "Dicuci");
  assert.equal(cscCsvPreview.valid[2].payments[0]?.met, "QRIS");
  assert.equal(cscCsvPreview.valid[3].status, "Dicuci");
  assert.equal(cscCsvPreview.valid[3].payments.length, 0);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["No", "Nama/Jenis barang", "Nama Pemilik", "Treatment", "Tanggal masuk", "Tanggal selesai", "Harga", "Jenis pembayaran", "Status", "Catatan"],
    ["1", "NB 1906 B", "Mas Rohman", "Deep Clean", "27 Oktober", "31 Oktober", "Rp30.000", "qris", "DONE", ""],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "Cleaning");
  const xlsxBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const xlsxPreview = parseImportFile(xlsxBuf, "cleaning.xlsx", new Set(), { year: 2026 });
  assert.equal(xlsxPreview.valid.length, 1);
  assert.equal(xlsxPreview.valid[0].harga, 30000);

  // 12. Backdated order creation & booking planned_date override + WA confirm template
  const backOrder = await createOrder({
    nama: "Arsip Nov",
    wa: "-",
    alamat: "-",
    items: [{ sepatu: "Vans Old Skool", layanan: "Deep Clean", harga: 30000 }],
    cat: "",
    dp: 30000,
    met: "QRIS",
    masukDate: "2026-11-05",
    keluarDate: "2026-11-08",
  });
  assert.match(backOrder.kode, /^CSC-261105-/);
  assert.equal(backOrder.status, "Diambil");
  assert.ok(backOrder.keluar?.startsWith("2026-11-08"));
  assert.ok(backOrder.payments[0]?.tgl.startsWith("2026-11-08"));

  const bkPlanned = await submitCustomerBooking({
    nama: "Nadia",
    wa: "081234567890",
    alamat: "Jl. Mawar No. 9",
    items: [{ sepatu: "Adidas Samba", layanan: "Deep Clean", harga: 30000 }],
    deadline: "2026-12-31",
    planned_date: "2026-12-28",
    cat: "",
    pay_choice: "later",
    dp_amount: 0,
  });
  const approvedPlanned = await approveBooking(bkPlanned.id, undefined, "2026-12-29");
  assert.equal(approvedPlanned.planned_date, "2026-12-29");
  assert.equal(approvedPlanned.planned_date_original, "2026-12-28");
  const waConfirm = buildOrderWaText(
    approvedPlanned,
    state.settings,
    state.services,
    state.dropPoints,
    "confirm"
  );
  assert.match(waConfirm, /Jadwal Penjemputan/);
  assert.match(waConfirm, /disesuaikan admin/);
});
