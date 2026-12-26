import type {
  Employee,
  Expense,
  Order,
  OrderItem,
  PayrollStatus,
  Service,
  Settings,
} from "../types";
import { ymd } from "./format";
import { calcHppItemsTotal, getEffectiveHppItems } from "./hpp-seed";

export const ORDER_FLOW = ["Masuk", "Dicuci", "Selesai", "Diambil"] as const;

export function orderItems(o: Order): OrderItem[] {
  if (Array.isArray(o.items) && o.items.length > 0) return o.items;
  return [{ sepatu: o.sepatu, layanan: o.layanan, harga: o.harga }];
}

export function orderDibayar(o: Order): number {
  return (o.payments || []).reduce((acc, p) => acc + (p.jml || 0), 0);
}

export function orderSisa(o: Order): number {
  return o.harga - orderDibayar(o);
}

export function defaultServiceEstimasi(nama: string): number {
  const n = nama.toLowerCase();
  if (n.includes("fast") || n.includes("express")) return 1;
  if (n.includes("repaint")) return 5;
  if (n.includes("unyellow") || n.includes("reglue") || n.includes("bag")) return 4;
  if (n.includes("topi")) return 2;
  return 3;
}

export function serviceEstimasi(s: Service): number {
  return Math.max(1, Math.round(s.estimasi_hari ?? defaultServiceEstimasi(s.nama)));
}

export function addDaysYmd(isoOrYmd: string, days: number): string {
  const m = String(isoOrYmd || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date();
  base.setDate(base.getDate() + days);
  return ymd(base);
}

export function orderEstimasiHari(items: OrderItem[], services: Service[]): number {
  if (!items.length) return 3;
  return items.reduce((maxDays, it) => {
    const svc = services.find(
      (s) => s.nama.toLowerCase() === (it.layanan || "").toLowerCase()
    );
    const est = svc ? serviceEstimasi(svc) : defaultServiceEstimasi(it.layanan || "");
    return Math.max(maxDays, est);
  }, 1);
}

/** Hitung tanggal deadline: pengerjaan dihitung mulai besok (H+1) ditambah estimasi hari layanan. */
export function calcDeadlineFromStart(startIsoOrYmd: string, estimasiHari: number): string {
  return addDaysYmd(startIsoOrYmd, 1 + Math.max(1, estimasiHari));
}

export function orderDeadline(o: Order, services: Service[]): string {
  if (o.deadline && /^\d{4}-\d{2}-\d{2}$/.test(o.deadline)) {
    return o.deadline;
  }
  const days = orderEstimasiHari(orderItems(o), services);
  return calcDeadlineFromStart(o.masuk, days);
}

export type UrgencyLevel = "overdue" | "danger" | "warn" | "new" | "normal" | "done";

export interface OrderUrgency {
  deadline: string;
  sisaHari: number;
  level: UrgencyLevel;
  label: string;
  priority: number;
}

export function orderUrgency(
  o: Order,
  services: Service[],
  todayYmd = ymd(new Date())
): OrderUrgency {
  const deadline = orderDeadline(o, services);
  const parseYmd = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, (m || 1) - 1, d || 1).getTime();
  };
  const sisaHari = Math.round((parseYmd(deadline) - parseYmd(todayYmd)) / 86400000);

  if (o.status !== "Masuk" && o.status !== "Dicuci") {
    return { deadline, sisaHari, level: "done", label: "", priority: 9 };
  }

  if (sisaHari < 0) {
    const late = Math.abs(sisaHari);
    return {
      deadline,
      sisaHari,
      level: "overdue",
      label: o.status === "Masuk" ? `Telat ${late}h · Blm Dicuci` : `Telat ${late}h`,
      priority: o.status === "Masuk" ? 0 : 1,
    };
  }

  if (sisaHari <= 1 && o.status === "Masuk") {
    return {
      deadline,
      sisaHari,
      level: "danger",
      label: sisaHari === 0 ? "DL Hari Ini · Blm Dicuci" : "Mepet DL · Blm Dicuci",
      priority: 2,
    };
  }

  if (sisaHari <= 1) {
    return {
      deadline,
      sisaHari,
      level: "warn",
      label: sisaHari === 0 ? "DL Hari Ini" : "DL Besok",
      priority: 3,
    };
  }

  return {
    deadline,
    sisaHari,
    level: o.status === "Masuk" ? "new" : "normal",
    label: o.status === "Masuk" ? `Baru · Sisa ${sisaHari}h` : `Sisa ${sisaHari}h`,
    priority: 4,
  };
}

export interface PeriodRange {
  a: Date;
  b: Date;
  key: string;
}

export function buildPeriods(
  orders: Order[],
  sd: number,
  ed: number
): PeriodRange[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() - (now.getDate() < sd ? 1 : 0);
  const ts = orders.map((o) => new Date(o.masuk).getTime()).filter(Number.isFinite);
  const min = ts.length ? new Date(Math.min(...ts)) : now;
  const my = min.getFullYear();
  const mm = min.getMonth() - (min.getDate() < sd ? 1 : 0);
  const list: PeriodRange[] = [];

  for (let k = 0; k < 72; k++) {
    const a = new Date(y, m - k, sd, 0, 0, 0, 0);
    const b = new Date(y, m - k + 1, ed, 23, 59, 59, 999);
    list.push({ a, b, key: `${ymd(a)}_${ymd(b)}` });
    if (a.getFullYear() < my || (a.getFullYear() === my && a.getMonth() <= mm)) {
      break;
    }
  }
  return list;
}

export interface EmployeeSalaryItem {
  emp: Employee;
  total: number;
  done: boolean;
}

export interface PeriodReport {
  P: PeriodRange;
  oi: Order[];
  ok: Order[];
  pay: Array<{ tgl: string; jml: number; met: string; o: Order }>;
  expList: Expense[];
  tot: number;
  nilai: number;
  piut: number;
  pasang: number;
  nok: number;
  met: Record<string, number>;
  holders: Record<string, number>;
  lay: Record<string, { n: number; t: number; hpp: number }>;
  om: number;
  bb: number;
  tk: number;
  hpp: number;
  hppReal: number;
  expTot: number;
  lb: number;
  fin: number;
  kas: number;
  netDist: number;
  fj: number;
  ay: number;
  dn: PayrollStatus;
  empSalaries: EmployeeSalaryItem[];
  usingCustomEmployees: boolean;
}

export function calcEmployeeSalary(emp: Employee, omzet: number): number {
  const pctAmt = Math.floor((omzet * Math.round((emp.gaji_persen || 0) * 100)) / 10000);
  if (emp.tipe_gaji === "tetap") return Math.max(0, emp.gaji_tetap || 0);
  if (emp.tipe_gaji === "persen") return Math.max(0, pctAmt);
  return Math.max(0, (emp.gaji_tetap || 0) + pctAmt);
}

export function calcPeriodReport(
  orders: Order[],
  expenses: Expense[],
  settings: Settings,
  payrollMap: Record<string, PayrollStatus>,
  P: PeriodRange,
  employees: Employee[] = [],
  services: Service[] = []
): PeriodReport {
  const active = orders.filter((o) => o.status !== "Dibatalkan");
  const inRange = (iso: string | null | undefined) => {
    if (!iso) return false;
    const t = new Date(iso);
    return t >= P.a && t <= P.b;
  };

  const oi = active.filter((o) => inRange(o.masuk));
  const ok = active.filter((o) => inRange(o.keluar));

  const pay = active
    .flatMap((o) => (o.payments || []).map((p) => ({ ...p, o })))
    .filter((p) => inRange(p.tgl));

  const startYmd = ymd(P.a);
  const endYmd = ymd(P.b);
  const expList = expenses.filter(
    (e) => e.tanggal >= startYmd && e.tanggal <= endYmd
  );

  const tot = pay.reduce((a, p) => a + p.jml, 0);
  const nilai = oi.reduce((a, o) => a + o.harga, 0);
  const piut = oi.reduce((a, o) => a + Math.max(0, orderSisa(o)), 0);
  const pasang = oi.reduce((a, o) => a + orderItems(o).length, 0);

  const met: Record<string, number> = {};
  const holders: Record<string, number> = {};
  pay.forEach((p) => {
    met[p.met] = (met[p.met] || 0) + p.jml;
    const h = (p.pemegang || "Kas CSC").trim() || "Kas CSC";
    holders[h] = (holders[h] || 0) + p.jml;
  });

  const lay: Record<string, { n: number; t: number; hpp: number }> = {};
  let hppReal = 0;
  oi.forEach((o) => {
    orderItems(o).forEach((x) => {
      const r = lay[x.layanan] || (lay[x.layanan] = { n: 0, t: 0, hpp: 0 });
      r.n++;
      r.t += x.harga;
      const svc = services.find(
        (s) => s.nama.toLowerCase() === (x.layanan || "").toLowerCase()
      );
      const itemHpp =
        svc?.hpp && svc.hpp > 0
          ? svc.hpp
          : svc
          ? calcHppItemsTotal(getEffectiveHppItems(svc))
          : 0;
      r.hpp += itemHpp;
      hppReal += itemHpp;
    });
  });

  const om = settings.bagi_basis === "nilai" ? nilai : tot;
  const pct = (n: number) => Math.floor((om * Math.round(n * 100)) / 10000);
  const expTot = expList.reduce((a, e) => a + e.jumlah, 0);
  const dn = payrollMap[P.key] || { key: P.key, f: false, a: false, emp: {} };

  const activeEmps = employees.filter((e) => e.aktif);
  const usingCustomEmployees = activeEmps.length > 0;
  const empSalaries: EmployeeSalaryItem[] = activeEmps.map((emp) => ({
    emp,
    total: calcEmployeeSalary(emp, om),
    done: Boolean(dn.emp && dn.emp[emp.id]),
  }));

  // Opsi A: Jika ada karyawan aktif di Master, total gaji mereka menggantikan persentase TK
  const tk = usingCustomEmployees
    ? empSalaries.reduce((a, x) => a + x.total, 0)
    : pct(settings.bagi_tk);

  let bb = 0;
  let hpp = 0;
  let lb = 0;
  let fin = 0;

  if (settings.expense_mode === "replace_bahan") {
    bb = 0;
    hpp = tk + expTot;
    lb = om - tk;
    fin = om - tk - expTot;
  } else {
    bb = pct(settings.bagi_bahan);
    hpp = bb + tk;
    lb = om - hpp;
    fin = lb - expTot;
  }

  const kasPct = Math.max(0, Math.min(100, settings.bagi_kas || 0));
  const kas = fin > 0 && kasPct > 0 ? Math.floor((fin * kasPct) / 100) : 0;
  const netDist = fin - kas;
  const fj = Math.floor((netDist * settings.bagi_f) / 100);
  const ay = netDist - fj;

  return {
    P,
    oi,
    ok,
    pay,
    expList,
    tot,
    nilai,
    piut,
    pasang,
    nok: ok.length,
    met,
    holders,
    lay,
    om,
    bb,
    tk,
    hpp,
    hppReal,
    expTot,
    lb,
    fin,
    kas,
    netDist,
    fj,
    ay,
    dn,
    empSalaries,
    usingCustomEmployees,
  };
}
