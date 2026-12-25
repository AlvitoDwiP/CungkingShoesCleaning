import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import type {
  DropPoint,
  Employee,
  Expense,
  Order,
  OrderItem,
  Payment,
  PayrollStatus,
  PublicCatalog,
  Service,
  Settings,
} from "./types";
import { ORDER_FLOW, orderDeadline, orderSisa, serviceEstimasi } from "./utils/calc";
import { ymd } from "./utils/format";

export const DEFAULT_SETTINGS: Settings = {
  id: "global",
  per_sd: 12,
  per_ed: 11,
  bagi_bahan: 16.66,
  bagi_tk: 26.67,
  bagi_f: 50,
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
  ["Fast Clean", 35000, 1],
  ["Deep Clean", 50000, 3],
  ["Unyellowing", 75000, 4],
  ["Repaint", 150000, 5],
  ["Reglue", 60000, 4],
  ["Big Shoes", 0, 3],
  ["Slippers/Flat Shoes", 0, 3],
  ["Leather Deep Clean", 0, 3],
  ["Cuci Topi", 0, 2],
  ["Suede Deep Clean", 0, 3],
  ["XL Bag Deep Clean", 0, 4],
  ["L Bag Deep Clean", 0, 4],
  ["M Bag Deep Clean", 0, 3],
  ["Unyellowing Deep Clean", 0, 4],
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
  services: Service[];
  dropPoints: DropPoint[];
  expenses: Expense[];
  employees: Employee[];
  payroll: Record<string, PayrollStatus>;
  settings: Settings;
  publicCatalog: PublicCatalog;
  syncStatus: "online" | "offline" | "local" | "error";
  loaded: boolean;
}

export const state: AppState = {
  orders: [],
  services: [],
  dropPoints: [],
  expenses: [],
  employees: [],
  payroll: {},
  settings: { ...DEFAULT_SETTINGS },
  publicCatalog: { ...DEFAULT_PUBLIC_CATALOG },
  syncStatus: isFirebaseConfigured ? "online" : "local",
  loaded: false,
};

let unsubs: Unsubscribe[] = [];
let publicUnsub: Unsubscribe | null = null;
let seededServices = false;
let seededDropPoints = false;
let localListener: (() => void) | null = null;

const LS_KEYS = {
  orders: "csc-v2-orders",
  services: "csc-v2-services",
  dropPoints: "csc-v2-drop-points",
  expenses: "csc-v2-expenses",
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

export function stopSubscriptions(): void {
  unsubs.forEach((u) => u());
  unsubs = [];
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
        })),
      dropPoints: state.dropPoints
        .filter((d) => d.aktif)
        .map((d) => ({ id: d.id, nama: d.nama, ...(d.alamat ? { alamat: d.alamat } : {}) })),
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
    () => {}
  );
}

export async function syncPublicCatalog(): Promise<void> {
  if (!db) return;
  const payload = getPublicCatalog();
  await setDoc(doc(db, "public", "catalog"), payload).catch(() => {});
}

export function startSubscriptions(onUpdate: () => void): void {
  stopSubscriptions();
  localListener = onUpdate;

  if (!db) {
    const rawOrders = (() => {
      try {
        return localStorage.getItem(LS_KEYS.orders);
      } catch {
        return null;
      }
    })();

    if (rawOrders === null && typeof fetch === "function") {
      state.orders = [];
      fetch("/dummy-100-orders.json")
        .then((r) => (r.ok ? r.json() : []))
        .then((list: Order[]) => {
          if (Array.isArray(list) && list.length > 0 && state.orders.length === 0) {
            state.orders = list;
            writeLS(LS_KEYS.orders, list);
            notifyLocal();
          }
        })
        .catch(() => { });
    } else {
      state.orders = readLS<Order[]>(LS_KEYS.orders, []);
    }
    let svcs = readLS<Service[]>(LS_KEYS.services, []);
    if (!svcs.length) {
      svcs = SEED_SERVICES.map(([nama, harga, estimasi_hari], idx) => ({
        id: `svc_${String(idx + 1).padStart(2, "0")}`,
        nama,
        harga,
        estimasi_hari,
        aktif: true,
        urutan: idx + 1,
      }));
      writeLS(LS_KEYS.services, svcs);
    }
    state.services = svcs.sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0));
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
    state.expenses = readLS<Expense[]>(LS_KEYS.expenses, []).sort((a, b) =>
      b.tanggal.localeCompare(a.tanggal)
    );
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

  unsubs = [u1, u2, u3, u4, u5, u6, u7];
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
}): Promise<Order> {
  const now = new Date();
  const dateStr = ymd(now);
  const yymmdd = dateStr.slice(2).replace(/-/g, "");
  const prefix = `CSC-${yymmdd}-`;
  const id = `o${now.getTime()}`;
  const harga = input.items.reduce((a, x) => a + x.harga, 0);
  const masukIso = now.toISOString();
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
    status: "Masuk" as const,
    masuk: masukIso,
    keluar: null,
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
        status: "Masuk",
        masuk: masukIso,
        keluar: null,
        payments: [],
      },
      state.services
    ),
    nota_downloaded: false,
    payments:
      input.dp > 0
        ? [{ tgl: now.toISOString(), jml: input.dp, met: input.met }]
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
    notifyLocal();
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
    return created;
  } catch {
    // Offline fallback: Firestore persistentLocalCache queues setDoc until online
    const fallbackOrder: Order = {
      ...baseFields,
      kode: `${prefix}X${String(now.getTime()).slice(-3)}`,
    };
    await setDoc(orderRef, fallbackOrder);
    return fallbackOrder;
  }
}

export async function saveOrder(order: Order): Promise<void> {
  const clean = sanitizeOrder(order);
  if (!db) {
    const idx = state.orders.findIndex((x) => x.id === clean.id);
    if (idx < 0) state.orders.push(clean);
    else state.orders[idx] = clean;
    writeLS(LS_KEYS.orders, state.orders);
    notifyLocal();
    return;
  }
  await setDoc(doc(db, "orders", clean.id), clean);
}

export async function advanceOrderStatus(id: string): Promise<string> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  const idx = ORDER_FLOW.indexOf(cur.status as (typeof ORDER_FLOW)[number]);
  if (idx < 0 || idx >= ORDER_FLOW.length - 1) {
    throw new Error("Status tidak bisa dinaikkan");
  }
  const next = ORDER_FLOW[idx + 1];
  if (next === "Diambil" && orderSisa(cur) > 0) {
    throw new Error("Lunasi pembayaran dulu sebelum sepatu diambil");
  }
  const updated: Order = {
    ...cur,
    status: next,
    keluar: next === "Diambil" ? new Date().toISOString() : cur.keluar,
  };
  await saveOrder(updated);
  return next;
}

export async function markNotaDownloaded(id: string): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur || cur.nota_downloaded) return;
  await saveOrder({ ...cur, nota_downloaded: true });
}

export async function addOrderPayment(id: string, p: Payment): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  if (p.jml <= 0 || p.jml > orderSisa(cur)) {
    throw new Error("Jumlah pembayaran tidak valid");
  }
  await saveOrder({
    ...cur,
    payments: [...(cur.payments || []), p],
  });
}

export async function cancelOrder(id: string): Promise<void> {
  const cur = state.orders.find((x) => x.id === id);
  if (!cur) throw new Error("Order tidak ditemukan");
  await saveOrder({
    ...cur,
    status: "Dibatalkan",
    cancelled_at: new Date().toISOString(),
  });
}

export async function deleteOrder(id: string): Promise<void> {
  if (!db) {
    state.orders = state.orders.filter((x) => x.id !== id);
    writeLS(LS_KEYS.orders, state.orders);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "orders", id));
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
    return;
  }
  await setDoc(doc(db, "expenses", exp.id), exp);
}

export async function deleteExpense(id: string): Promise<void> {
  if (!db) {
    state.expenses = state.expenses.filter((x) => x.id !== id);
    writeLS(LS_KEYS.expenses, state.expenses);
    notifyLocal();
    return;
  }
  await deleteDoc(doc(db, "expenses", id));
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
    return;
  }
  await setDoc(doc(db, "payroll", `p_${key}`), next);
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
    return;
  }
  await setDoc(doc(db, "settings", "global"), s);
  void syncPublicCatalog();
}

export async function importOrdersBatch(orders: Order[]): Promise<number> {
  const cleanOrders = orders.map(sanitizeOrder);
  if (!db) {
    state.orders = [...cleanOrders, ...state.orders];
    writeLS(LS_KEYS.orders, state.orders);
    notifyLocal();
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
  return count;
}
