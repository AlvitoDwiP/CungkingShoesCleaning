import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import type {
  BookingPayChoice,
  CustomerBooking,
  DropPoint,
  Employee,
  Expense,
  InstallmentItem,
  InvestmentItem,
  Order,
  OrderItem,
  Payment,
  PayrollStatus,
  PublicCatalog,
  PublicTracking,
  Service,
  Settings,
} from "./types";
import { ORDER_FLOW, calcDeadlineFromStart, orderDeadline, orderDibayar, orderEstimasiHari, orderItems, orderSisa, serviceEstimasi } from "./utils/calc";
import { rp, ymd } from "./utils/format";
import {
  type ActivityLogEntry,
  logActivity,
  setActorLabelMap,
  syncCloudLogsFromSnapshot,
} from "./utils/activity-log";
import { calcHppItemsTotal, getSeedHppItemsForService } from "./utils/hpp-seed";
import {
  SPREADSHEET_EXPENSES,
  SPREADSHEET_INSTALLMENTS,
  SPREADSHEET_INVESTMENTS,
  SPREADSHEET_ORDERS,
  SPREADSHEET_PAYROLL,
  SPREADSHEET_SERVICE_HPP,
} from "./utils/spreadsheet-seed";

export const DEFAULT_SETTINGS: Settings = {
  id: "global",
  per_sd: 13,
  per_ed: 12,
  bagi_bahan: 16.66,
  bagi_tk: 26.67,
  bagi_f: 50,
  bagi_kas: 10,
  bagi_basis: "terima",
  expense_mode: "after_hpp",
  rekening_bca: "BCA 1801552582 a.n. Sahrul Ihza Syahbana",
  rekening_seabank: "SeaBank 901483044747 a.n. Fajrinsyah Akbar Ramadhan",
  wa_admin: "",
  nota_title: "SERVICE RECEIPT",
  nota_greeting: "Yth.",
  nota_qris_label: "SCAN QRIS — ASK US FOR THE QR",
  nota_footer_title: "THANKS FOR THE TRUST.",
  nota_footer_sub: "Your Kicks Deserve The Best Care",
  nota_tagline: "‘At Least. Keep It Clean’",
  nota_ig: "@cungking.shoescleaning",
  nota_accounts: [
    "BCA 1801552582 a.n. Sahrul Ihza Syahbana",
    "SeaBank 901483044747 a.n. Fajrinsyah Akbar Ramadhan",
  ],
  nota_socials: ["IG @cungking.shoescleaning"],
  nota_note: "",
  nota_show_kode: false,
  nota_theme: "teal",
  nota_bg_1: "#0b1113",
  nota_bg_2: "#243234",
  nota_bg_3: "#4a6566",
  nota_logo: "",
  nota_qris_img: "",
};

const SEED_SERVICES: Array<[string, number, number]> = [
  ["Deep Clean", 30000, 3],
  ["Fast Clean", 40000, 1],
  ["Unyellowing", 10000, 4],
  ["Unyellowing Deep Clean", 40000, 4],
  ["Slippers/Flat Shoes", 25000, 3],
  ["Suede Deep Clean", 40000, 3],
  ["Leather Deep Clean", 40000, 3],
  ["Big Shoes", 40000, 3],
  ["Cuci Topi", 15000, 2],
  ["M Bag Deep Clean", 25000, 3],
  ["L Bag Deep Clean", 35000, 4],
  ["XL Bag Deep Clean", 45000, 4],
  ["Reglue Minor", 20000, 3],
  ["Reglue", 55000, 4],
  ["Repaint", 150000, 5],
];

const SEED_DROP_POINTS: string[] = ["Gym", "Barbershop", "Coffee Shop"];

export const DEFAULT_PUBLIC_CATALOG: PublicCatalog = {
  services: SEED_SERVICES.map(([nama, harga, estimasi_hari], idx) => ({
    id: `svc_${String(idx + 1).padStart(2, "0")}`,
    nama,
    harga,
    estimasi_hari,
  })),
  dropPoints: SEED_DROP_POINTS.map((nama, idx) => ({
    id: `dp_${String(idx + 1).padStart(2, "0")}`,
    nama,
    alamat: "",
  })),
  wa_admin: "",
  rekening_accounts: [...(DEFAULT_SETTINGS.nota_accounts || [])],
  qris_img: "",
  qris_label: DEFAULT_SETTINGS.nota_qris_label || "SCAN QRIS — ASK US FOR THE QR",
};

export interface AppState {
  orders: Order[];
  bookings: CustomerBooking[];
  services: Service[];
  dropPoints: DropPoint[];
  expenses: Expense[];
  installments: InstallmentItem[];
  investments: InvestmentItem[];
  employees: Employee[];
  payroll: Record<string, PayrollStatus>;
  settings: Settings;
  publicCatalog: PublicCatalog;
  syncStatus: "online" | "offline" | "local" | "error";
  loaded: boolean;
}

export const state: AppState = {
  orders: [],
  bookings: [],
  services: [],
  dropPoints: [],
  expenses: [],
  installments: [],
  investments: [],
  employees: [],
  payroll: {},
  settings: { ...DEFAULT_SETTINGS },
  publicCatalog: { ...DEFAULT_PUBLIC_CATALOG },
  syncStatus: isFirebaseConfigured ? "online" : "local",
  loaded: false,
};

let unsubs: Unsubscribe[] = [];
let publicUnsub: Unsubscribe | null = null;
let devSyncTimer: number | null = null;
let seededServices = false;
let seededDropPoints = false;
let localListener: (() => void) | null = null;

const LS_KEYS = {
  orders: "csc-v2-orders",
  bookings: "csc-v2-bookings",
  tracking: "csc-v2-tracking",
  services: "csc-v2-services",
  dropPoints: "csc-v2-drop-points",
  expenses: "csc-v2-expenses",
  installments: "csc-v2-installments",
  investments: "csc-v2-investments",
  employees: "csc-v2-employees",
  payroll: "csc-v2-payroll",
  settings: "csc-v2-settings",
};

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore quota errors
  }
}

function notifyLocal(): void {
  if (!db && localListener) localListener();
}

function pushDevSync(payload: Record<string, unknown>): void {
  if (!import.meta.env?.DEV || db) return;
  void fetch("/__local-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => { });
}

async function pullDevSync(): Promise<void> {
  if (!import.meta.env?.DEV || db) return;
  try {
    const res = await fetch("/__local-sync");
    if (!res.ok) return;
    const data = (await res.json()) as {
      bookings?: CustomerBooking[];
      tracking?: Record<string, PublicTracking>;
    };
    let changed = false;
    if (Array.isArray(data.bookings) && data.bookings.length > 0) {
      const mergedMap = new Map<string, CustomerBooking>();
      // Server list is authoritative for cross-device submissions
      data.bookings.forEach((b) => mergedMap.set(b.id, b));
      state.bookings.forEach((b) => {
        if (!mergedMap.has(b.id)) mergedMap.set(b.id, b);
      });
      const merged = applyFifoBuktiLocal(Array.from(mergedMap.values()));
      if (JSON.stringify(merged) !== JSON.stringify(state.bookings)) {
        state.bookings = merged;
        writeLS(LS_KEYS.bookings, merged);
        changed = true;
      }
    }
    if (data.tracking && Object.keys(data.tracking).length > 0) {
      const curMap = readLS<Record<string, PublicTracking>>(LS_KEYS.tracking, {});
      const nextMap = { ...curMap, ...data.tracking };
      if (JSON.stringify(nextMap) !== JSON.stringify(curMap)) {
        writeLS(LS_KEYS.tracking, nextMap);
        changed = true;
      }
    }
    if (changed) notifyLocal();
  } catch {
    // ignore dev sync errors
  }
}

export function stopSubscriptions(): void {
  unsubs.forEach((u) => u());
  unsubs = [];
  if (devSyncTimer !== null) {
    window.clearInterval(devSyncTimer);
    devSyncTimer = null;
  }
}

export function getPublicCatalog(): PublicCatalog {
  if (state.loaded && state.services.length > 0) {
    const accounts = Array.isArray(state.settings.nota_accounts)
      ? state.settings.nota_accounts.filter(Boolean)
      : [state.settings.rekening_bca, state.settings.rekening_seabank].filter(Boolean);
    return {
      services: state.services
        .filter((s) => s.aktif)
        .map((s) => ({
          id: s.id,
          nama: s.nama,
          harga: s.harga,
          estimasi_hari: serviceEstimasi(s),
          ...(s.gambar ? { gambar: s.gambar } : {}),
          ...(s.deskripsi ? { deskripsi: s.deskripsi } : {}),
        })),
      dropPoints: state.dropPoints
        .filter((d) => d.aktif)
        .map((d) => ({
          id: d.id,
          nama: d.nama,
          ...(d.alamat ? { alamat: d.alamat } : {}),
          ...(d.gambar ? { gambar: d.gambar } : {}),
          ...(d.maps_url ? { maps_url: d.maps_url } : {}),
        })),
      wa_admin: (state.settings.wa_admin || "").trim(),
      rekening_accounts: accounts,
      qris_img: state.settings.nota_qris_img || "",
      qris_label: state.settings.nota_qris_label || "SCAN QRIS — ASK US FOR THE QR",
    };
  }
  return state.publicCatalog;
}

export function subscribePublicCatalog(onUpdate: () => void): void {
  if (publicUnsub || !db) return;
  publicUnsub = onSnapshot(
    doc(db, "public", "catalog"),
    (snap) => {
      if (snap.exists()) {
        state.publicCatalog = {
          ...DEFAULT_PUBLIC_CATALOG,
          ...(snap.data() as Partial<PublicCatalog>),
        };
        onUpdate();
      }
    },
    () => { }
  );
}

export async function syncPublicCatalog(): Promise<void> {
  if (!db) return;
  const payload = getPublicCatalog();
  await setDoc(doc(db, "public", "catalog"), payload).catch(() => { });
}

const SHEET_SVC_SYNC_KEY = "csc-v2-svc-sheet-sync-v2";

async function syncServicesWithSheetOnce(): Promise<void> {
  try {
    if (localStorage.getItem(SHEET_SVC_SYNC_KEY) === "1") return;
    localStorage.setItem(SHEET_SVC_SYNC_KEY, "1");
  } catch {
    return;
  }

  const byName = new Map(
    state.services.map((s) => [s.nama.trim().toLowerCase(), s])
  );
  for (let idx = 0; idx < SEED_SERVICES.length; idx++) {
    const [nama, harga, estimasi_hari] = SEED_SERVICES[idx];
    const existing = byName.get(nama.toLowerCase());
    const seedItems = getSeedHppItemsForService(nama);
    const targetHpp = seedItems.length
      ? calcHppItemsTotal(seedItems)
      : SPREADSHEET_SERVICE_HPP[nama] || 0;

    if (!existing) {
      await saveService({
        id: `svc_${String(idx + 1).padStart(2, "0")}`,
        nama,
        harga,
        estimasi_hari,
        aktif: true,
        urutan: idx + 1,
        ...(targetHpp > 0 ? { hpp: targetHpp } : {}),
        ...(seedItems.length ? { hpp_items: seedItems } : {}),
      });
    } else {
      const needPrice = existing.harga !== harga;
      const needHppItems =
        seedItems.length > 0 &&
        (!existing.hpp_items || existing.hpp_items.length === 0);
      const needHpp = targetHpp > 0 && (!existing.hpp || existing.hpp <= 0);
      if (needPrice || needHppItems || needHpp) {
        await saveService({
          ...existing,
          harga,
          estimasi_hari: existing.estimasi_hari ?? estimasi_hari,
          ...(targetHpp > 0 && needHpp ? { hpp: targetHpp } : {}),
          ...(needHppItems ? { hpp_items: seedItems } : {}),
        });
      }
    }
  }
}

const CLEAN_DUMMY_KEY = "csc-v2-clean-dummy-v1";
const WIPE_ORDERS_KEY = "csc-v2-wipe-orders-v2";

function cleanDummyOrdersOnce(): void {
  try {
    if (localStorage.getItem(CLEAN_DUMMY_KEY) === "1") return;
    localStorage.setItem(CLEAN_DUMMY_KEY, "1");
    localStorage.removeItem(LS_KEYS.orders);
    localStorage.removeItem(LS_KEYS.bookings);
    localStorage.removeItem(LS_KEYS.tracking);
    localStorage.removeItem(LS_KEYS.payroll);
  } catch {
    // Ignore storage error
  }
}

function wipeOrdersOnce(): void {
  try {
    if (localStorage.getItem(WIPE_ORDERS_KEY) === "1") return;
    localStorage.setItem(WIPE_ORDERS_KEY, "1");
    localStorage.removeItem(LS_KEYS.orders);
  } catch {
    // Ignore storage error
  }
}

export function startSubscriptions(onUpdate: () => void): void {
  stopSubscriptions();
  localListener = onUpdate;

  if (!db) {
    cleanDummyOrdersOnce();
    wipeOrdersOnce();
    state.orders = readLS<Order[]>(LS_KEYS.orders, []);
    let svcs = readLS<Service[]>(LS_KEYS.services, []);
    if (!svcs.length) {
      svcs = SEED_SERVICES.map(([nama, harga, estimasi_hari], idx) => {
        const hpp = SPREADSHEET_SERVICE_HPP[nama];
        return {
          id: `svc_${String(idx + 1).padStart(2, "0")}`,
          nama,
          harga,
          ...(hpp ? { hpp } : {}),
          estimasi_hari,
          aktif: true,
          urutan: idx + 1,
        };
      });
      writeLS(LS_KEYS.services, svcs);
    }
    state.services = svcs.sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
    void syncServicesWithSheetOnce();
    let dps = readLS<DropPoint[]>(LS_KEYS.dropPoints, []);
    if (!dps.length) {
      dps = SEED_DROP_POINTS.map((nama, idx) => ({
        id: `dp_${String(idx + 1).padStart(2, "0")}`,
        nama,
        aktif: true,
        urutan: idx + 1,
      }));
      writeLS(LS_KEYS.dropPoints, dps);
    }
    state.dropPoints = dps.sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
    state.bookings = readLS<CustomerBooking[]>(LS_KEYS.bookings, []).sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    let exps = readLS<Expense[]>(LS_KEYS.expenses, []);
    if (!exps.length) {
      exps = [...SPREADSHEET_EXPENSES];
      writeLS(LS_KEYS.expenses, exps);
    }
    state.expenses = exps.sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    let cics = readLS<InstallmentItem[]>(LS_KEYS.installments, []);
    if (!cics.length) {
      cics = [...SPREADSHEET_INSTALLMENTS];
      writeLS(LS_KEYS.installments, cics);
    }
    state.installments = cics.sort((a, b) => a.jatuh_tempo - b.jatuh_tempo);

    let invs = readLS<InvestmentItem[]>(LS_KEYS.investments, []);
    if (!invs.length) {
      invs = [...SPREADSHEET_INVESTMENTS];
      writeLS(LS_KEYS.investments, invs);
    }
    state.investments = invs.sort((a, b) => b.created_at.localeCompare(a.created_at));
    state.employees = readLS<Employee[]>(LS_KEYS.employees, []).sort((a, b) =>
      a.nama.localeCompare(b.nama)
    );
    state.payroll = readLS<Record<string, PayrollStatus>>(LS_KEYS.payroll, {});
    state.settings = {
      ...DEFAULT_SETTINGS,
      ...readLS<Partial<Settings>>(LS_KEYS.settings, {}),
    };
    state.syncStatus = "local";
    state.loaded = true;
    onUpdate();
    if (import.meta.env?.DEV) {
      void pullDevSync();
      devSyncTimer = window.setInterval(() => {
        void pullDevSync();
      }, 3500);
    }
    return;
  }
  const firestore = db;

  const u1 = onSnapshot(
    collection(firestore, "orders"),
    { includeMetadataChanges: true },
    (snap) => {
      state.orders = snap.docs.map((d) => d.data() as Order);
      state.syncStatus = snap.metadata.fromCache ? "offline" : "online";
      state.loaded = true;
      onUpdate();
    },
    () => {
      state.syncStatus = "error";
      onUpdate();
    }
  );

  const u2 = onSnapshot(
    collection(firestore, "services"),
    async (snap) => {
      if (snap.empty && !seededServices) {
        seededServices = true;
        const batch = writeBatch(firestore);
        SEED_SERVICES.forEach(([nama, harga, estimasi_hari], idx) => {
          const id = `svc_${String(idx + 1).padStart(2, "0")}`;
          batch.set(doc(firestore, "services", id), {
            id,
            nama,
            harga,
            estimasi_hari,
            aktif: true,
            urutan: idx + 1,
          } satisfies Service);
        });
        await batch.commit().catch(() => { });
        return;
      }
      state.services = snap.docs
        .map((d) => d.data() as Service)
        .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
      void syncServicesWithSheetOnce();
      onUpdate();
    },
    () => { }
  );

  const u3 = onSnapshot(
    collection(firestore, "expenses"),
    (snap) => {
      state.expenses = snap.docs
        .map((d) => d.data() as Expense)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
      onUpdate();
    },
    () => { }
  );

  const u4 = onSnapshot(
    collection(firestore, "payroll"),
    (snap) => {
      const map: Record<string, PayrollStatus> = {};
      snap.docs.forEach((d) => {
        const v = d.data() as PayrollStatus;
        if (v && v.key) map[v.key] = v;
      });
      state.payroll = map;
      onUpdate();
    },
    () => { }
  );

  const u5 = onSnapshot(
    doc(firestore, "settings", "global"),
    (snap) => {
      if (snap.exists()) {
        state.settings = { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<Settings>) };
      }
      onUpdate();
    },
    () => { }
  );

  const u6 = onSnapshot(
    collection(firestore, "employees"),
    (snap) => {
      state.employees = snap.docs
        .map((d) => d.data() as Employee)
        .sort((a, b) => a.nama.localeCompare(b.nama));
      onUpdate();
    },
    () => { }
  );

  const u7 = onSnapshot(
    collection(firestore, "drop_points"),
    async (snap) => {
      if (snap.empty && !seededDropPoints) {
        seededDropPoints = true;
        const batch = writeBatch(firestore);
        SEED_DROP_POINTS.forEach((nama, idx) => {
          const id = `dp_${String(idx + 1).padStart(2, "0")}`;
          batch.set(doc(firestore, "drop_points", id), {
            id,
            nama,
            aktif: true,
            urutan: idx + 1,
          } satisfies DropPoint);
        });
        await batch.commit().catch(() => { });
        return;
      }
      state.dropPoints = snap.docs
        .map((d) => d.data() as DropPoint)
        .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
      onUpdate();
    },
    () => { }
  );

  const u8 = onSnapshot(
    collection(firestore, "bookings"),
    (snap) => {
      state.bookings = snap.docs
        .map((d) => d.data() as CustomerBooking)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      onUpdate();
    },
    () => { }
  );

  const u9 = onSnapshot(
    collection(firestore, "installments"),
    (snap) => {
      state.installments = snap.docs
        .map((d) => d.data() as InstallmentItem)
        .sort((a, b) => a.jatuh_tempo - b.jatuh_tempo);
      onUpdate();
    },
    () => { }
  );

  const u10 = onSnapshot(
    collection(firestore, "investments"),
    (snap) => {
      state.investments = snap.docs
        .map((d) => d.data() as InvestmentItem)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      onUpdate();
    },
    () => { }
  );

  const u11 = onSnapshot(
    doc(firestore, "settings", "activity_logs"),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as { entries?: ActivityLogEntry[] };
        if (Array.isArray(data?.entries)) {
          syncCloudLogsFromSnapshot(data.entries);
        }
      }
      onUpdate();
    },
    () => { }
  );

  const u12 = onSnapshot(
    collection(firestore, "admin_users"),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data() as { email?: string; label?: string };
        return { email: data.email || d.id, label: data.label };
      });
      setActorLabelMap(items);
    },
    () => { }
  );

  unsubs = [u1, u2, u3, u4, u5, u6, u7, u8, u9, u10, u11, u12];
}

function sanitizeOrder(o: Order): Order {
  return {
    ...o,
    nama: o.nama.slice(0, 120),
    wa: (o.wa || "").slice(0, 30),
    alamat: (o.alamat || "").slice(0, 300),
    ...(o.drop_point ? { drop_point: o.drop_point.slice(0, 100) } : {}),
    sepatu: (o.sepatu || "").slice(0, 200),
    layanan: (o.layanan || "").slice(0, 200),
    cat: (o.cat || "").slice(0, 500),
  };
}

export async function createOrder(input: {
  nama: string;
  wa: string;
  alamat: string;
  drop_point?: string;
  items: OrderItem[];
  cat: string;
  dp: number;
  met: Payment["met"];
  pemegang?: string;
  masukDate?: string;
  keluarDate?: string | null;
}): Promise<Order> {
  const now = new Date();
  const todayStr = ymd(now);
  const dateStr =
    input.masukDate && /^\d{4}-\d{2}-\d{2}$/.test(input.masukDate)
      ? input.masukDate
      : todayStr;
  const yymmdd = dateStr.slice(2).replace(/-/g, "");
  const prefix = `CSC-${yymmdd}-`;
  const id = `o${now.getTime()}`;
  const harga = input.items.reduce((a, x) => a + x.harga, 0);
  const masukIso =
    dateStr === todayStr ? now.toISOString() : `${dateStr}T09:00:00.000Z`;
  const hasKeluar = Boolean(
    input.keluarDate && /^\d{4}-\d{2}-\d{2}$/.test(input.keluarDate)
  );
  const keluarIso = hasKeluar ? `${input.keluarDate}T17:00:00.000Z` : null;
  const status: Order["status"] = hasKeluar ? "Diambil" : "Dicuci";
  const payTgl = keluarIso || masukIso;
  const baseFields = {
    id,
    nama: input.nama.slice(0, 120),
    wa: input.wa.slice(0, 30),
    alamat: input.alamat.slice(0, 300),
    ...(input.drop_point ? { drop_point: input.drop_point.slice(0, 100) } : {}),
    items: input.items,
    sepatu: input.items.map((x) => x.sepatu).join(", ").slice(0, 200),
    layanan: input.items.map((x) => x.layanan).join(", ").slice(0, 200),
    harga,
    cat: input.cat.slice(0, 500),
    status,
    masuk: masukIso,
    keluar: keluarIso,
    deadline: orderDeadline(
      {
        id,
        kode: "",
        nama: "",
        wa: "",
        alamat: "",
        items: input.items,
        sepatu: "",
        layanan: "",
        harga,
        cat: "",
        status,
        masuk: masukIso,
        keluar: keluarIso,
        payments: [],
      },
      state.services
    ),
    nota_downloaded: false,
    payments:
      input.dp > 0
        ? [
          {
            tgl: payTgl,
            jml: input.dp,
            met: input.met,
            ...(input.pemegang ? { pemegang: input.pemegang } : {}),
          },
        ]
        : [],
  };

  if (!db) {
    const seqKey = `csc-v2-seq-${yymmdd}`;
    const maxExisting = state.orders
      .filter((o) => o.kode.startsWith(prefix))
      .reduce((max, o) => {
        const n = parseInt(o.kode.slice(prefix.length), 10);
        return Number.isFinite(n) && n > max ? n : max;
      }, 0);
    const nextSeq = Math.max(readLS<number>(seqKey, 0), maxExisting) + 1;
    writeLS(seqKey, nextSeq);
    const order: Order = { ...baseFields, kode: `${prefix}${String(nextSeq).padStart(3, "0")}` };
    state.orders = [order, ...state.orders];
    writeLS(LS_KEYS.orders, state.orders);
    writeOrderTrackingLS(order);
    notifyLocal();
    logActivity(
      "add_order",
      `sukses melakukan add order ${order.kode} (${order.nama} · ${rp(order.harga)})`
    );
    return order;
  }

  const firestore = db;
  const counterRef = doc(firestore, "counters", `orders_${yymmdd}`);
  const orderRef = doc(firestore, "orders", id);

  try {
    const created = await runTransaction(firestore, async (tx) => {
      const cSnap = await tx.get(counterRef);
      const nextSeq = cSnap.exists() ? ((cSnap.data().seq as number) || 0) + 1 : 1;
      tx.set(counterRef, { seq: nextSeq }, { merge: true });

      const order: Order = {
        ...baseFields,
        kode: `${prefix}${String(nextSeq).padStart(3, "0")}`,
      };
      tx.set(orderRef, order);
      return order;
    });
    logActivity(
      "add_order",
      `sukses melakukan add order ${created.kode} (${created.nama} · ${rp(created.harga)})`
    );
    return created;
  } catch {
    // Offline fallback: Firestore persistentLocalCache queues setDoc until online
    const fallbackOrder: Order = {
      ...baseFields,
      kode: `${prefix}X${String(now.getTime()).slice(-3)}`,
    };
    await setDoc(orderRef, fallbackOrder);
    logActivity(
      "add_order",
      `sukses melakukan add order ${fallbackOrder.kode} (${fallbackOrder.nama} · offline queue)`
    );
    return fallbackOrder;
  }
}

export async function saveOrder(
  order: Order,
  opts?: { skipLog?: boolean }
): Promise<void> {
  const clean = sanitizeOrder(order);
  if (!db) {
    const idx = state.orders.findIndex((x) => x.id === clean.id);
    if (idx < 0) state.orders.push(clean);
    else state.orders[idx] = clean;
    writeLS(LS_KEYS.orders, state.orders);
    writeOrderTrackingLS(clean);
    notifyLocal();
    if (!opts?.skipLog) {
      logActivity("edit_order", `mengubah data order ${clean.kode} (${clean.nama})`);
    }
    return;
  }
  await setDoc(doc(db, "orders", clean.id), clean);
  void syncOrderTrackingFirestore(clean);
  if (!opts?.skipLog) {
    logActivity("edit_order", `mengubah data order ${clean.kode} (${clean.nama})`);
  }
}

export async function advanceOrderStatus(id: string): Promise<string> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  const idx = ORDER_FLOW.indexOf(cur.status as (typeof ORDER_FLOW)[number]);
  if (idx < 0 || idx >= ORDER_FLOW.length - 1) {
    throw new Error("Status tidak bisa dinaikkan");
  }
  const next = ORDER_FLOW[idx + 1];
  if (next === "Selesai" && orderSisa(cur) > 0) {
    throw new Error("Lunasi pembayaran dulu sebelum status Selesai");
  }
  if (next === "Diambil" && orderSisa(cur) > 0) {
    throw new Error("Lunasi pembayaran dulu sebelum sepatu diambil");
  }
  const updated: Order = {
    ...cur,
    status: next,
    keluar: next === "Diambil" ? new Date().toISOString() : cur.keluar,
  };
  await saveOrder(updated, { skipLog: true });
  logActivity(
    "update_status",
    `mengubah status order ${cur.kode} (${cur.nama}) → ${next}`
  );
  return next;
}

export async function markNotaDownloaded(id: string): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur || cur.nota_downloaded) return;
  await saveOrder({ ...cur, nota_downloaded: true }, { skipLog: true });
}

export async function addOrderPayment(id: string, p: Payment): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  if (p.jml <= 0 || p.jml > orderSisa(cur)) {
    throw new Error("Jumlah pembayaran tidak valid");
  }
  await saveOrder(
    {
      ...cur,
      payments: [...(cur.payments || []), p],
    },
    { skipLog: true }
  );
  logActivity(
    "add_payment",
    `mencatat pembayaran ${rp(p.jml)} (${p.met}) untuk order ${cur.kode}`
  );
}

export async function refundOrderPayment(id: string, p: Payment): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  const overpaid = Math.max(0, -orderSisa(cur));
  if (p.jml <= 0 || p.jml > overpaid) {
    throw new Error("Jumlah pengembalian tidak valid");
  }
  await saveOrder(
    {
      ...cur,
      payments: [...(cur.payments || []), { ...p, jml: -Math.abs(p.jml) }],
    },
    { skipLog: true }
  );
  logActivity(
    "refund_payment",
    `mencatat pengembalian dana ${rp(p.jml)} untuk order ${cur.kode}`
  );
}

export async function cancelOrder(id: string): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  await saveOrder(
    {
      ...cur,
      status: "Dibatalkan",
      cancelled_at: new Date().toISOString(),
    },
    { skipLog: true }
  );
  logActivity("cancel_order", `membatalkan order ${cur.kode} (${cur.nama})`);
}

export async function deleteOrder(id: string): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!db) {
    state.orders = state.orders.filter((x) => x.id !== id);
    writeLS(LS_KEYS.orders, state.orders);
    notifyLocal();
    logActivity(
      "delete_order",
      `menghapus order ${cur?.kode || id}${cur ? ` (${cur.nama})` : ""}`
    );
    return;
  }
  await deleteDoc(doc(db, "orders", id));
  logActivity(
    "delete_order",
    `menghapus order ${cur?.kode || id}${cur ? ` (${cur.nama})` : ""}`
  );
}

export async function saveService(svc: Service): Promise<void> {
  if (!db) {
    const idx = state.services.findIndex((x) => x.id === svc.id);
    if (idx < 0) state.services.push(svc);
    else state.services[idx] = svc;
    state.services.sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
    writeLS(LS_KEYS.services, state.services);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "services", svc.id), svc);
  void syncPublicCatalog();
}

export async function deleteService(id: string): Promise<void> {
  if (!db) {
    state.services = state.services.filter((x) => x.id !== id);
    writeLS(LS_KEYS.services, state.services);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "services", id));
  void syncPublicCatalog();
}

export async function saveExpense(exp: Expense): Promise<void> {
  if (!db) {
    const idx = state.expenses.findIndex((x) => x.id === exp.id);
    if (idx < 0) state.expenses.push(exp);
    else state.expenses[idx] = exp;
    state.expenses.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    writeLS(LS_KEYS.expenses, state.expenses);
    notifyLocal();
    logActivity("save_expense", `mencatat pengeluaran ${exp.keterangan} (${rp(exp.jumlah)})`);
    return;
  }
  await setDoc(doc(db, "expenses", exp.id), exp);
  logActivity("save_expense", `mencatat pengeluaran ${exp.keterangan} (${rp(exp.jumlah)})`);
}

export async function deleteExpense(id: string): Promise<void> {
  const cur = state.expenses.find((x) => x.id === id);
  if (!db) {
    state.expenses = state.expenses.filter((x) => x.id !== id);
    writeLS(LS_KEYS.expenses, state.expenses);
    notifyLocal();
    logActivity("delete_expense", `menghapus pengeluaran ${cur?.keterangan || id}`);
    return;
  }
  await deleteDoc(doc(db, "expenses", id));
  logActivity("delete_expense", `menghapus pengeluaran ${cur?.keterangan || id}`);
}

export async function saveInstallment(item: InstallmentItem): Promise<void> {
  if (!db) {
    const idx = state.installments.findIndex((x) => x.id === item.id);
    if (idx < 0) state.installments.push(item);
    else state.installments[idx] = item;
    state.installments.sort((a, b) => a.jatuh_tempo - b.jatuh_tempo);
    writeLS(LS_KEYS.installments, state.installments);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "installments", item.id), item);
}

export async function deleteInstallment(id: string): Promise<void> {
  if (!db) {
    state.installments = state.installments.filter((x) => x.id !== id);
    writeLS(LS_KEYS.installments, state.installments);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "installments", id));
}

export async function saveInvestment(item: InvestmentItem): Promise<void> {
  if (!db) {
    const idx = state.investments.findIndex((x) => x.id === item.id);
    if (idx < 0) state.investments.push(item);
    else state.investments[idx] = item;
    state.investments.sort((a, b) => b.created_at.localeCompare(a.created_at));
    writeLS(LS_KEYS.investments, state.investments);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "investments", item.id), item);
}

export async function deleteInvestment(id: string): Promise<void> {
  if (!db) {
    state.investments = state.investments.filter((x) => x.id !== id);
    writeLS(LS_KEYS.investments, state.investments);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "investments", id));
}

export async function importSpreadsheetRealData(): Promise<{
  orders: number;
  payroll: number;
  expenses: number;
  installments: number;
  investments: number;
  servicesUpdated: number;
}> {
  const ordIds = new Set(state.orders.map((o) => o.id));
  const expIds = new Set(state.expenses.map((e) => e.id));
  const cicIds = new Set(state.installments.map((c) => c.id));
  const invIds = new Set(state.investments.map((i) => i.id));

  const newOrders = SPREADSHEET_ORDERS.filter((o) => !ordIds.has(o.id));
  const newPayrollEntries = Object.entries(SPREADSHEET_PAYROLL).filter(
    ([key]) => !state.payroll[key]
  );
  const newExps = SPREADSHEET_EXPENSES.filter((e) => !expIds.has(e.id));
  const newCics = SPREADSHEET_INSTALLMENTS.filter((c) => !cicIds.has(c.id));
  const newInvs = SPREADSHEET_INVESTMENTS.filter((i) => !invIds.has(i.id));
  const svcsToUpdate = state.services.filter((s) => {
    const seed = SEED_SERVICES.find(([n]) => n === s.nama);
    const targetHpp = SPREADSHEET_SERVICE_HPP[s.nama] || 0;
    const needHpp = targetHpp > 0 && (!s.hpp || s.hpp <= 0);
    const needPrice = Boolean(seed && seed[1] > 0 && s.harga !== seed[1]);
    return needHpp || needPrice;
  });

  if (newOrders.length) {
    await importOrdersBatch(newOrders);
  }
  if (newPayrollEntries.length) {
    if (!db) {
      const merged = { ...state.payroll };
      for (const [key, val] of newPayrollEntries) merged[key] = val;
      state.payroll = merged;
      writeLS(LS_KEYS.payroll, merged);
      notifyLocal();
    } else {
      for (const [key, val] of newPayrollEntries) {
        await setDoc(doc(db, "payroll", `p_${key}`), val);
      }
    }
  }
  for (const e of newExps) await saveExpense(e);
  for (const c of newCics) await saveInstallment(c);
  for (const i of newInvs) await saveInvestment(i);
  for (const s of svcsToUpdate) {
    const seed = SEED_SERVICES.find(([n]) => n === s.nama);
    const targetHpp = SPREADSHEET_SERVICE_HPP[s.nama] || s.hpp || 0;
    await saveService({
      ...s,
      harga: seed && seed[1] > 0 ? seed[1] : s.harga,
      ...(targetHpp > 0 ? { hpp: targetHpp } : {}),
    });
  }

  if (!state.settings.bagi_kas) {
    await saveSettings({ ...state.settings, bagi_kas: 10, per_sd: 13, per_ed: 12 });
  }

  return {
    orders: newOrders.length,
    payroll: newPayrollEntries.length,
    expenses: newExps.length,
    installments: newCics.length,
    investments: newInvs.length,
    servicesUpdated: svcsToUpdate.length,
  };
}

export async function togglePayrollDone(
  key: string,
  who: string
): Promise<void> {
  const cur = state.payroll[key] || { key, f: false, a: false, emp: {} };
  const next: PayrollStatus =
    who === "f" || who === "a"
      ? {
        ...cur,
        key,
        [who]: !cur[who],
        updated_at: new Date().toISOString(),
      }
      : {
        ...cur,
        key,
        emp: {
          ...(cur.emp || {}),
          [who]: !(cur.emp || {})[who],
        },
        updated_at: new Date().toISOString(),
      };
  if (!db) {
    state.payroll = { ...state.payroll, [key]: next };
    writeLS(LS_KEYS.payroll, state.payroll);
    notifyLocal();
    logActivity("close_book", `melakukan tutup buku periode ${key}`);
    return;
  }
  await setDoc(doc(db, "payroll", `p_${key}`), next);
  logActivity("close_book", `melakukan tutup buku periode ${key}`);
}

export async function closePeriodBook(
  key: string,
  empIds: string[]
): Promise<void> {
  const cur = state.payroll[key] || { key, f: false, a: false, emp: {} };
  const empMap: Record<string, boolean> = { ...(cur.emp || {}) };
  empIds.forEach((id) => {
    empMap[id] = true;
  });
  const next: PayrollStatus = {
    ...cur,
    key,
    f: true,
    a: true,
    emp: empMap,
    updated_at: new Date().toISOString(),
  };
  if (!db) {
    state.payroll = { ...state.payroll, [key]: next };
    writeLS(LS_KEYS.payroll, state.payroll);
    notifyLocal();
    logActivity("close_book", `melakukan tutup buku periode ${key}`);
    return;
  }
  await setDoc(doc(db, "payroll", `p_${key}`), next);
  logActivity("close_book", `melakukan tutup buku periode ${key}`);
}

export async function saveEmployee(emp: Employee): Promise<void> {
  if (!db) {
    const idx = state.employees.findIndex((x) => x.id === emp.id);
    if (idx < 0) state.employees.push(emp);
    else state.employees[idx] = emp;
    state.employees.sort((a, b) => a.nama.localeCompare(b.nama));
    writeLS(LS_KEYS.employees, state.employees);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "employees", emp.id), emp);
}

export async function deleteEmployee(id: string): Promise<void> {
  if (!db) {
    state.employees = state.employees.filter((x) => x.id !== id);
    writeLS(LS_KEYS.employees, state.employees);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "employees", id));
}

export async function saveDropPoint(dp: DropPoint): Promise<void> {
  if (!db) {
    const idx = state.dropPoints.findIndex((x) => x.id === dp.id);
    if (idx < 0) state.dropPoints.push(dp);
    else state.dropPoints[idx] = dp;
    state.dropPoints.sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
    writeLS(LS_KEYS.dropPoints, state.dropPoints);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "drop_points", dp.id), dp);
  void syncPublicCatalog();
}

export async function deleteDropPoint(id: string): Promise<void> {
  if (!db) {
    state.dropPoints = state.dropPoints.filter((x) => x.id !== id);
    writeLS(LS_KEYS.dropPoints, state.dropPoints);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "drop_points", id));
  void syncPublicCatalog();
}

export async function saveSettings(s: Settings): Promise<void> {
  if (!db) {
    state.settings = s;
    writeLS(LS_KEYS.settings, s);
    notifyLocal();
    logActivity("save_settings", "memperbarui pengaturan aplikasi");
    return;
  }
  await setDoc(doc(db, "settings", "global"), s);
  void syncPublicCatalog();
  logActivity("save_settings", "memperbarui pengaturan aplikasi");
}

export async function importOrdersBatch(orders: Order[]): Promise<number> {
  const cleanOrders = orders.map(sanitizeOrder);
  if (!db) {
    state.orders = [...cleanOrders, ...state.orders];
    writeLS(LS_KEYS.orders, state.orders);
    notifyLocal();
    logActivity("import_orders", `mengimpor ${cleanOrders.length} order`);
    return cleanOrders.length;
  }
  const firestore = db;
  let count = 0;
  for (let i = 0; i < cleanOrders.length; i += 450) {
    const chunk = cleanOrders.slice(i, i + 450);
    const batch = writeBatch(firestore);
    chunk.forEach((o) => {
      batch.set(doc(firestore, "orders", o.id), o);
      count++;
    });
    await batch.commit();
  }
  logActivity("import_orders", `mengimpor ${count} order`);
  return count;
}

const MAX_FIFO_BUKTI_TF = 20;

export function maskWaNumber(wa: string): string {
  const digits = (wa || "").replace(/\D/g, "");
  if (digits.length <= 6) return digits ? `${digits.slice(0, 2)}****` : "-";
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

function buildTrackingFromOrder(o: Order): PublicTracking {
  return {
    kode: o.kode.toUpperCase(),
    nama: o.nama,
    wa_masked: maskWaNumber(o.wa),
    alamat: o.alamat,
    ...(o.drop_point ? { drop_point: o.drop_point } : {}),
    items: orderItems(o),
    harga: o.harga,
    dibayar: orderDibayar(o),
    deadline: orderDeadline(o, state.services),
    cat: o.cat || "",
    pay_choice: orderDibayar(o) >= o.harga ? "full" : orderDibayar(o) > 0 ? "dp" : "later",
    status: o.status,
    confirmed: true,
    masuk: o.masuk,
    keluar: o.keluar,
    updated_at: new Date().toISOString(),
  };
}

function writeOrderTrackingLS(o: Order): void {
  const map = readLS<Record<string, PublicTracking>>(LS_KEYS.tracking, {});
  const tr = buildTrackingFromOrder(o);
  map[o.kode.toUpperCase()] = tr;
  writeLS(LS_KEYS.tracking, map);
  pushDevSync({ action: "sync_tracking", tracking: tr });
}

async function syncOrderTrackingFirestore(o: Order): Promise<void> {
  if (!db) return;
  const payload = buildTrackingFromOrder(o);
  await setDoc(doc(db, "public_tracking", payload.kode), payload).catch(() => { });
}

type BookingFifoImageField = "bukti_tf" | "foto_sepatu";

function applyFifoImageFieldLocal(
  list: CustomerBooking[],
  field: BookingFifoImageField
): CustomerBooking[] {
  let kept = 0;
  return list
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((b) => {
      if (!b[field]) return b;
      kept++;
      if (kept <= MAX_FIFO_BUKTI_TF) return b;
      const copy = { ...b };
      delete copy[field];
      return copy;
    });
}

function applyFifoBuktiLocal(list: CustomerBooking[]): CustomerBooking[] {
  return applyFifoImageFieldLocal(
    applyFifoImageFieldLocal(list, "bukti_tf"),
    "foto_sepatu"
  );
}

async function cleanupFifoFieldFirestore(
  field: BookingFifoImageField
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const withImg = state.bookings
    .filter((b) => Boolean(b[field]))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (withImg.length <= MAX_FIFO_BUKTI_TF) return;
  const stale = withImg.slice(MAX_FIFO_BUKTI_TF);
  await Promise.all(
    stale.map((b) =>
      updateDoc(doc(firestore, "bookings", b.id), { [field]: deleteField() }).catch(
        () => {}
      )
    )
  );
}

async function cleanupFifoBuktiFirestore(): Promise<void> {
  await Promise.all([
    cleanupFifoFieldFirestore("bukti_tf"),
    cleanupFifoFieldFirestore("foto_sepatu"),
  ]);
}

export async function submitCustomerBooking(input: {
  nama: string;
  wa: string;
  alamat: string;
  drop_point?: string;
  items: OrderItem[];
  deadline: string;
  planned_date?: string;
  cat: string;
  pay_choice: BookingPayChoice;
  dp_amount: number;
  bukti_tf?: string;
  foto_sepatu?: string;
}): Promise<CustomerBooking> {
  const now = new Date();
  const yymmdd = ymd(now).slice(2).replace(/-/g, "");
  const suffix = `B${String(now.getTime()).slice(-4)}`;
  const kode = `CSC-${yymmdd}-${suffix}`;
  const id = `bk_${now.getTime()}`;
  const harga = input.items.reduce((a, x) => a + x.harga, 0);
  const plannedDate =
    input.planned_date && /^\d{4}-\d{2}-\d{2}$/.test(input.planned_date)
      ? input.planned_date
      : ymd(now);

  const booking: CustomerBooking = {
    id,
    kode,
    nama: input.nama.slice(0, 120),
    wa: input.wa.slice(0, 30),
    alamat: input.alamat.slice(0, 300),
    ...(input.drop_point ? { drop_point: input.drop_point.slice(0, 100) } : {}),
    items: input.items,
    harga,
    deadline: input.deadline,
    planned_date: plannedDate,
    cat: input.cat.slice(0, 500),
    pay_choice: input.pay_choice,
    dp_amount: Math.max(0, Math.min(harga || input.dp_amount, input.dp_amount)),
    ...(input.bukti_tf ? { bukti_tf: input.bukti_tf } : {}),
    ...(input.foto_sepatu ? { foto_sepatu: input.foto_sepatu } : {}),
    status: "Menunggu",
    created_at: now.toISOString(),
  };

  const tracking: PublicTracking = {
    kode: kode.toUpperCase(),
    nama: booking.nama,
    wa_masked: maskWaNumber(booking.wa),
    alamat: booking.alamat,
    ...(booking.drop_point ? { drop_point: booking.drop_point } : {}),
    items: booking.items,
    harga: booking.harga,
    dibayar: booking.dp_amount,
    deadline: booking.deadline,
    cat: booking.cat,
    pay_choice: booking.pay_choice,
    status: "Menunggu",
    confirmed: false,
    masuk: booking.created_at,
    keluar: null,
    updated_at: booking.created_at,
  };

  if (!db) {
    state.bookings = applyFifoBuktiLocal([booking, ...state.bookings]);
    writeLS(LS_KEYS.bookings, state.bookings);
    const map = readLS<Record<string, PublicTracking>>(LS_KEYS.tracking, {});
    map[tracking.kode] = tracking;
    writeLS(LS_KEYS.tracking, map);
    pushDevSync({ action: "submit_booking", booking });
    pushDevSync({ action: "sync_tracking", tracking });
    notifyLocal();
    return booking;
  }

  await setDoc(doc(db, "bookings", booking.id), booking);
  await setDoc(doc(db, "public_tracking", tracking.kode), tracking).catch(() => { });
  return booking;
}

export async function approveBooking(
  bookingId: string,
  overrideItems?: OrderItem[],
  overridePlannedDate?: string
): Promise<Order> {
  const bk = state.bookings.find((x) => x.id === bookingId);
  if (!bk) throw new Error("Pesanan customer tidak ditemukan");

  const finalItems = overrideItems && overrideItems.length ? overrideItems : bk.items;
  const finalHarga = finalItems.reduce((a, x) => a + x.harga, 0);
  const todayStr = ymd(new Date());
  const finalPlannedDate =
    overridePlannedDate && /^\d{4}-\d{2}-\d{2}$/.test(overridePlannedDate)
      ? overridePlannedDate
      : bk.planned_date || todayStr;
  const masukIso =
    finalPlannedDate === todayStr
      ? new Date().toISOString()
      : `${finalPlannedDate}T09:00:00.000Z`;
  const estDays = orderEstimasiHari(finalItems, state.services);
  const confirmedDeadline = calcDeadlineFromStart(masukIso, estDays);
  const order: Order = sanitizeOrder({
    id: `o${Date.now()}`,
    kode: bk.kode,
    nama: bk.nama,
    wa: bk.wa,
    alamat: bk.alamat,
    ...(bk.drop_point ? { drop_point: bk.drop_point } : {}),
    items: finalItems,
    sepatu: finalItems.map((x) => x.sepatu).join(", "),
    layanan: finalItems.map((x) => x.layanan).join(", "),
    harga: finalHarga,
    cat: bk.cat,
    status: "Dicuci",
    masuk: masukIso,
    keluar: null,
    deadline: confirmedDeadline,
    planned_date: finalPlannedDate,
    ...(bk.planned_date && bk.planned_date !== finalPlannedDate
      ? { planned_date_original: bk.planned_date }
      : {}),
    nota_downloaded: false,
    payments:
      bk.dp_amount > 0
        ? [{ tgl: masukIso, jml: bk.dp_amount, met: "Transfer" }]
        : [],
  });

  if (!db) {
    state.orders = [order, ...state.orders];
    writeLS(LS_KEYS.orders, state.orders);
    writeOrderTrackingLS(order);
    state.bookings = applyFifoBuktiLocal(
      state.bookings.map((x) =>
        x.id === bk.id
          ? {
            ...x,
            items: finalItems,
            harga: finalHarga,
            status: "Diterima",
            order_id: order.id,
          }
          : x
      )
    );
    writeLS(LS_KEYS.bookings, state.bookings);
    pushDevSync({ action: "sync_bookings", bookings: state.bookings });
    pushDevSync({ action: "sync_tracking", tracking: buildTrackingFromOrder(order) });
    notifyLocal();
    logActivity("approve_booking", `menyetujui booking ${order.kode} (${order.nama})`);
    return order;
  }

  await setDoc(doc(db, "orders", order.id), order);
  await updateDoc(doc(db, "bookings", bk.id), {
    items: finalItems,
    harga: finalHarga,
    status: "Diterima",
    order_id: order.id,
  });
  await syncOrderTrackingFirestore(order);
  void cleanupFifoBuktiFirestore();
  logActivity("approve_booking", `menyetujui booking ${order.kode} (${order.nama})`);
  return order;
}

export async function rejectBooking(bookingId: string, reason?: string): Promise<void> {
  const bk = state.bookings.find((x) => x.id === bookingId);
  if (!bk) return;
  const finalReason = (reason || "").trim().slice(0, 500) || "Maaf, pesanan Anda ditolak";
  const nowIso = new Date().toISOString();

  if (!db) {
    state.bookings = applyFifoBuktiLocal(
      state.bookings.map((x) =>
        x.id === bk.id ? { ...x, status: "Ditolak", reject_reason: finalReason } : x
      )
    );
    writeLS(LS_KEYS.bookings, state.bookings);
    const map = readLS<Record<string, PublicTracking>>(LS_KEYS.tracking, {});
    const k = bk.kode.toUpperCase();
    const prevTr: PublicTracking = map[k] || {
      kode: k,
      nama: bk.nama,
      wa_masked: maskWaNumber(bk.wa),
      alamat: bk.alamat,
      ...(bk.drop_point ? { drop_point: bk.drop_point } : {}),
      items: bk.items,
      harga: bk.harga,
      dibayar: bk.dp_amount,
      deadline: bk.deadline,
      cat: bk.cat,
      pay_choice: bk.pay_choice,
      status: "Ditolak",
      confirmed: false,
      masuk: bk.created_at,
      keluar: null,
      updated_at: nowIso,
    };
    map[k] = {
      ...prevTr,
      status: "Ditolak",
      reject_reason: finalReason,
      confirmed: false,
      updated_at: nowIso,
    };
    writeLS(LS_KEYS.tracking, map);
    pushDevSync({ action: "sync_tracking", tracking: map[k] });
    pushDevSync({ action: "sync_bookings", bookings: state.bookings });
    notifyLocal();
    return;
  }

  await updateDoc(doc(db, "bookings", bk.id), {
    status: "Ditolak",
    reject_reason: finalReason,
  });
  await setDoc(
    doc(db, "public_tracking", bk.kode.toUpperCase()),
    {
      status: "Ditolak",
      reject_reason: finalReason,
      confirmed: false,
      updated_at: nowIso,
    },
    { merge: true }
  ).catch(() => { });
  void cleanupFifoBuktiFirestore();
}

export async function fetchTrackingByKode(
  rawKode: string
): Promise<PublicTracking | null> {
  const clean = rawKode.trim().toUpperCase();
  if (!clean) return null;

  // 1. Check in-memory admin orders first (covers logged-in admin & same-browser Local Mode)
  const ord = state.orders.find((o) => o.kode.toUpperCase() === clean);
  if (ord) return buildTrackingFromOrder(ord);

  const bkToTracking = (bk: CustomerBooking): PublicTracking => ({
    kode: bk.kode.toUpperCase(),
    nama: bk.nama,
    wa_masked: maskWaNumber(bk.wa),
    alamat: bk.alamat,
    ...(bk.drop_point ? { drop_point: bk.drop_point } : {}),
    items: bk.items,
    harga: bk.harga,
    dibayar: bk.dp_amount,
    deadline: bk.deadline,
    cat: bk.cat,
    pay_choice: bk.pay_choice,
    status: bk.status === "Diterima" ? "Dicuci" : bk.status,
    ...(bk.reject_reason ? { reject_reason: bk.reject_reason } : {}),
    confirmed: bk.status === "Diterima",
    masuk: bk.created_at,
    keluar: null,
    updated_at: bk.created_at,
  });

  if (!db) {
    await pullDevSync();
    const ord2 = state.orders.find((o) => o.kode.toUpperCase() === clean);
    if (ord2) return buildTrackingFromOrder(ord2);

    const map = readLS<Record<string, PublicTracking>>(LS_KEYS.tracking, {});
    const tr = map[clean];
    if (tr && (tr.confirmed || tr.status !== "Menunggu")) return tr;

    const bk = state.bookings.find((b) => b.kode.toUpperCase() === clean);
    if (bk) return bkToTracking(bk);
    return tr || null;
  }

  try {
    const snap = await getDoc(doc(db, "public_tracking", clean));
    if (snap.exists()) return snap.data() as PublicTracking;
  } catch {
    // fallback to in-memory booking if public_tracking is unavailable
  }

  const bk = state.bookings.find((b) => b.kode.toUpperCase() === clean);
  return bk ? bkToTracking(bk) : null;
}
