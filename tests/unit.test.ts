import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Mock browser globals for Node unit testing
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
(globalThis as unknown as { window: { location: { origin: string } } }).window = {
  location: { origin: "http://localhost:5173" },
};

import {
  addOrderPayment,
  advanceOrderStatus,
  approveBooking,
  cancelOrder,
  closePeriodBook,
  createOrder,
  DEFAULT_SETTINGS,
  refundOrderPayment,
  rejectBooking,
  startSubscriptions,
  state,
  submitCustomerBooking,
} from "../src/store.ts";
import {
  changeAdminPassword,
  createAdminAccount,
  verifyLocalLogin,
} from "../src/utils/admin-accounts.ts";
import {
  calcDeadlineFromStart,
  calcPeriodReport,
  orderDibayar,
  orderSisa,
} from "../src/utils/calc.ts";
import {
  calcHppItemsTotal,
  getEffectiveHppItems,
  getSeedHppItemsForService,
} from "../src/utils/hpp-seed.ts";
import {
  clearAllLogs,
  getActivityLogs,
  getCloudLogCount,
  logError,
  MAX_CLOUD_LOGS,
  MAX_LOCAL_LOGS,
  pushLog,
  setLogActor,
} from "../src/utils/activity-log.ts";
import { buildOrderWaText } from "../src/utils/wa-templates.ts";

describe("Unit Tests: Business Logic, HPP, WA Templates, Auth & Store", () => {
  test("1. Store seed & sheet sync: 15 treatments & HPP seed", async () => {
    mem.clear();
    startSubscriptions(() => {});
    // Allow async syncServicesWithSheetOnce microtasks to settle
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(state.syncStatus, "local");
    assert.equal(state.services.length, 15);
    const deep = state.services.find((s) => s.nama === "Deep Clean");
    assert.ok(deep);
    assert.equal(deep.harga, 30000);
    const items = getEffectiveHppItems(deep);
    assert.equal(items.length, 11);
    assert.equal(calcHppItemsTotal(items), 13028);
  });

  test("2. HPP seed coverage for all 13 seeded treatments", () => {
    const expected = [
      ["Deep Clean", 13028],
      ["Fast Clean", 13028],
      ["Unyellowing", 6650],
      ["Slippers/Flat Shoes", 9675],
      ["Suede Deep Clean", 14886],
      ["Leather Deep Clean", 14308],
      ["Big Shoes", 14308],
      ["Cuci Topi", 9065],
      ["M Bag Deep Clean", 17152],
      ["L Bag Deep Clean", 13005],
      ["XL Bag Deep Clean", 13943],
      ["Reglue Minor", 9335],
      ["Reglue", 17343],
    ] as const;

    for (const [name, total] of expected) {
      const items = getSeedHppItemsForService(name);
      assert.ok(items.length > 0, `Expected HPP items for ${name}`);
      assert.equal(calcHppItemsTotal(items), total, `HPP mismatch for ${name}`);
    }
  });

  test("3. Order lifecycle: block unpaid Selesai & Diambil, allow payment, refund & cancel", async () => {
    mem.clear();
    startSubscriptions(() => {});
    await new Promise((r) => setTimeout(r, 20));

    const ord = await createOrder({
      nama: "Tester Order",
      wa: "081234567890",
      alamat: "Jl. Test No. 1",
      items: [{ sepatu: "Vans", layanan: "Deep Clean", harga: 30000 }],
      cat: "",
      dp: 10000,
      met: "Tunai",
    });
    assert.equal(orderDibayar(ord), 10000);
    assert.equal(orderSisa(ord), 20000);

    // Admin-created order starts at Dicuci
    assert.equal(ord.status, "Dicuci");

    // Block Dicuci -> Selesai while unpaid
    await assert.rejects(() => advanceOrderStatus(ord.id), /Lunasi/);

    // Pay remaining 20.000
    await addOrderPayment(ord.id, {
      tgl: new Date().toISOString(),
      jml: 20000,
      met: "Tunai",
      pemegang: "Kas CSC",
    });
    assert.equal(await advanceOrderStatus(ord.id), "Selesai");
    assert.equal(await advanceOrderStatus(ord.id), "Diambil");

    // Test overpaid refund flow
    const ord2 = await createOrder({
      nama: "Tester Refund",
      wa: "081234567891",
      alamat: "Drop: Gym",
      drop_point: "Gym",
      items: [{ sepatu: "Converse", layanan: "Fast Clean", harga: 40000 }],
      cat: "",
      dp: 40000,
      met: "Tunai",
    });
    // Simulate service downgrade to 25.000 -> overpaid 15.000
    ord2.harga = 25000;
    assert.equal(orderSisa(ord2), -15000);
    await refundOrderPayment(ord2.id, {
      tgl: new Date().toISOString(),
      jml: 15000,
      met: "Tunai",
      pemegang: "Kas CSC",
    });
    const refreshed = state.orders.find((x) => x.id === ord2.id)!;
    assert.equal(orderSisa(refreshed), 0);
    assert.equal(orderDibayar(refreshed), 25000);

    await cancelOrder(ord2.id);
    assert.equal(state.orders.find((x) => x.id === ord2.id)?.status, "Dibatalkan");
  });

  test("4. Booking FIFO cleanup (bukti_tf & foto_sepatu), approve & reject", async () => {
    mem.clear();
    startSubscriptions(() => {});
    await new Promise((r) => setTimeout(r, 20));

    for (let i = 1; i <= 22; i++) {
      await submitCustomerBooking({
        nama: `Client ${i}`,
        wa: "0812000000",
        alamat: "Jl. Client",
        items: [{ sepatu: `Sepatu ${i}`, layanan: "Cuci Tas", harga: 0 }],
        deadline: "2026-12-30",
        cat: "",
        pay_choice: "dp",
        dp_amount: 10000,
        bukti_tf: `data:image/webp;base64,tf_${i}`,
        foto_sepatu: `data:image/webp;base64,shoe_${i}`,
      });
    }
    const withBukti = state.bookings.filter((b) => Boolean(b.bukti_tf));
    const withShoe = state.bookings.filter((b) => Boolean(b.foto_sepatu));
    assert.equal(withBukti.length, 20, `FIFO bukti_tf kept ${withBukti.length}`);
    assert.equal(withShoe.length, 20, `FIFO foto_sepatu kept ${withShoe.length}`);

    const latest = state.bookings[0];
    const approved = await approveBooking(latest.id, [
      { sepatu: "Tas Eiger", layanan: "L Bag Deep Clean", harga: 35000 },
    ]);
    assert.equal(approved.status, "Dicuci");
    assert.equal(approved.harga, 35000);

    const second = state.bookings[1];
    await rejectBooking(second.id, "");
    const rejected = state.bookings.find((b) => b.id === second.id)!;
    assert.equal(rejected.status, "Ditolak");
    assert.equal(rejected.reject_reason, "Maaf, pesanan Anda ditolak");
  });

  test("5. WA Templates & Deadline H+1", () => {
    const dl = calcDeadlineFromStart("2026-12-26", 3);
    assert.equal(dl, "2026-12-30"); // H+1 + 3 hari

    const dropOrder = {
      id: "o_drop",
      kode: "CSC-261226-001",
      nama: "Andi",
      wa: "08123456789",
      alamat: "Drop: Gym",
      drop_point: "Gym",
      sepatu: "Nike",
      layanan: "L Bag Deep Clean",
      items: [{ sepatu: "Tas", layanan: "L Bag Deep Clean", harga: 35000 }],
      harga: 35000,
      status: "Selesai",
      masuk: "2026-12-26T00:00:00.000Z",
      keluar: null,
      deadline: "2026-12-30",
      cat: "",
      payments: [{ tgl: "2026-12-26T00:00:00.000Z", jml: 35000, met: "Tunai" as const }],
    };

    const readyDropMsg = buildOrderWaText(dropOrder, DEFAULT_SETTINGS, [], [{ id: "dp1", nama: "Gym", alamat: "Jl. Gym 1", aktif: true, urutan: 1 }], "ready");
    assert.match(readyDropMsg, /diambil di tempat drop/i);

    const addrOrder = { ...dropOrder, alamat: "Jl. Mawar 10", drop_point: undefined };
    const readyAddrMsg = buildOrderWaText(addrOrder, DEFAULT_SETTINGS, [], [], "ready");
    assert.match(readyAddrMsg, /kami antar ke alamat Anda/i);

    const payMsg = buildOrderWaText({ ...addrOrder, payments: [] }, DEFAULT_SETTINGS, [], [], "payment");
    assert.match(payMsg, /QRIS/i);
    assert.match(payMsg, /Sisa Pelunasan/);
  });

  test("6. Period Report, Tutup Buku & Local Admin Accounts", async () => {
    mem.clear();
    startSubscriptions(() => {});
    await new Promise((r) => setTimeout(r, 20));

    const now = new Date();
    const a = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const b = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    await createOrder({
      nama: "Cash Client",
      wa: "08111",
      alamat: "Jl. A",
      items: [{ sepatu: "Sneakers", layanan: "Deep Clean", harga: 30000 }],
      cat: "",
      dp: 30000,
      met: "Tunai",
    });

    const rep = calcPeriodReport(
      state.orders,
      state.expenses,
      DEFAULT_SETTINGS,
      state.payroll,
      { a, b, key: "test_per" },
      state.employees,
      state.services
    );
    assert.equal(rep.met["Tunai"], 30000);
    await closePeriodBook("test_per", []);
    assert.equal(state.payroll["test_per"]?.f, true);
    assert.equal(state.payroll["test_per"]?.a, true);

    // Local admin account login, change password, create account
    assert.equal(await verifyLocalLogin("owner@example.id", "Owner#2026"), "owner@example.id");
    assert.equal(await verifyLocalLogin("owner@example.id", "salah"), null);
    await changeAdminPassword("owner@example.id", "Owner#2026", "Baru#2026");
    assert.equal(await verifyLocalLogin("owner@example.id", "Baru#2026"), "owner@example.id");
    await createAdminAccount("kasir2@cungking.id", "Kasir#123", "Kasir 2");
    assert.equal(await verifyLocalLogin("kasir2@cungking.id", "Kasir#123"), "kasir2@cungking.id");
  });

  test("7. FIFO Activity & Error Log (Hybrid Local + Cloud)", async () => {
    mem.clear();
    await clearAllLogs();
    setLogActor("fajrin@owner.csc");

    await createOrder({
      nama: "Pelanggan Log",
      wa: "081234567890",
      alamat: "Jl. Melati",
      items: [{ sepatu: "Nike", layanan: "Deep Clean", harga: 35000 }],
      cat: "",
      dp: 35000,
      met: "Tunai",
    });

    logError("test_error", new Error("Simulasi gagal koneksi"), "Simpan Order");

    const initialLogs = getActivityLogs();
    assert.ok(initialLogs.some((l) => l.message.includes("Owner Fajrin sukses melakukan add order")));
    assert.ok(initialLogs.some((l) => l.level === "error" && l.message.includes("Simulasi gagal koneksi")));

    // Verify FIFO eviction past MAX_LOCAL_LOGS and MAX_CLOUD_LOGS
    for (let i = 0; i < MAX_LOCAL_LOGS + 15; i++) {
      pushLog({
        level: "info",
        action: `bulk_${i}`,
        message: `Aktivitas ke-${i}`,
        cloud: true,
      });
    }
    assert.equal(getActivityLogs().length, MAX_LOCAL_LOGS);
    assert.equal(getCloudLogCount(), MAX_CLOUD_LOGS);
  });
});
