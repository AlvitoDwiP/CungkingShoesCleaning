import type { HppComponentItem, Service } from "../types";

type RawHppRow = [bahan: string, harga_beli: string, qty: string, biaya: number];

const COMMON_CLEANING_BASE: RawHppRow[] = [
  ["Cleaner", "Rp70.500 / 1.000 ml", "15 ML", 1057.5],
  ["Parfum Refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
  ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
  ["Tisu", "Asumsi Rp10.000 / 1 pack", "Alokasi per pasang", 500],
  ["Silica gel", "Rp11.000", "2 pcs", 220],
  ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
  ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
  ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
  ["Air", "-", "-", 250],
  ["Tenaga kerja", "-", "-", 8000],
  ["Overhead operasional", "-", "-", 500],
];

const LEATHER_AND_BIG_BASE: RawHppRow[] = [
  ["Cleaner", "Rp70.500 / 1.000 ml", "15 ML", 1057.5],
  ["Parfume refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
  ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
  ["Wax Mink Oil", "Rp32.000 / 50Gr", "1", 1280],
  ["Silica gel", "Rp11.000", "2 Pcs", 220],
  ["Tisu", "Asumsi Rp10.000 / 1 pack", "Alokasi Per pasang", 500],
  ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
  ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
  ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
  ["Air", "-", "-", 250],
  ["Tenaga kerja", "-", "-", 8000],
  ["Overhead operasional", "-", "-", 500],
];

const SEED_HPP_BY_KEY: Record<string, RawHppRow[]> = {
  deep: COMMON_CLEANING_BASE,
  fast: COMMON_CLEANING_BASE,
  unyellowing: [
    ["Kenka Unyellowing 100ML", "Rp33.000", "5 ml", 1650],
    ["Tenaga kerja", "-", "-", 5000],
  ],
  slippers: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "10 ML", 705],
    ["Parfume refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Silica gel", "Rp11.000", "2 Pcs", 220],
    ["Tisu", "Asumsi Rp10.000 / 1 pack", "Alokasi Per pasang", 500],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 5000],
    ["Overhead operasional", "-", "-", 500],
  ],
  suede: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "15 ML", 1057.5],
    ["Parfume refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Suede Eraser", "Rp37.150", "2 Pcs", 1858],
    ["Silica gel", "Rp11.000", "2 Pcs", 220],
    ["Tisu", "Asumsi Rp10.000 / 1 pack", "Alokasi Per pasang", 500],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 8000],
    ["Overhead operasional", "-", "-", 500],
  ],
  leather: LEATHER_AND_BIG_BASE,
  big: LEATHER_AND_BIG_BASE,
  topi: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "10 ML", 705],
    ["Parfum Refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Silica gel", "Rp11.000", "1 Pcs", 110],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 5000],
    ["Overhead operasional", "-", "-", 500],
  ],
  bag_m: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "10 ML", 705],
    ["Vanish Pink", "Rp44.000 / 750 ml", "10 ML", 587],
    ["Parfum Refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Silica gel", "Rp11.000", "1 Pcs", 110],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 5000],
    ["Overhead operasional", "-", "-", 8000],
  ],
  bag_l: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "15 ML", 1058],
    ["Vanish Pink", "Rp44.000 / 750 ml", "10 ML", 587],
    ["Parfum Refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Silica gel", "Rp11.000", "1 Pcs", 110],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 8000],
    ["Overhead operasional", "-", "-", 500],
  ],
  bag_xl: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "20 ML", 1410],
    ["Vanish Pink", "Rp44.000 / 750 ml", "10 ML", 1173],
    ["Parfum Refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Silica gel", "Rp11.000", "1 Pcs", 110],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 8000],
    ["Overhead operasional", "-", "-", 500],
  ],
  reglue_minor: [
    ["Lem PU Bond", "Rp33.000", "10 Gr", 1393],
    ["Lem Primer", "Rp16.416", "10 ML", 1642],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Tenaga kerja", "-", "-", 5000],
  ],
  reglue_deep: [
    ["Cleaner", "Rp70.500 / 1.000 ml", "15 ML", 1057.5],
    ["Parfume refreshner", "Rp80.000 / 1.000 ml", "5 ML", 400],
    ["Lem PU Bond", "Rp33.000", "10 Gr", 1393],
    ["Lem Primer", "Rp16.416", "10 ML", 1642],
    ["Dust bag", "Rp39.000 / 30 pcs", "1 Pcs", 1300],
    ["Wax Mink Oil", "Rp32.000 / 50Gr", "1", 1280],
    ["Silica gel", "Rp11.000", "2 Pcs", 220],
    ["Tisu", "Asumsi Rp10.000 / 1 pack", "Alokasi Per pasang", 500],
    ["Tools Sikat (alokasi keausan/penggantian)", "-", "-", 300],
    ["Microfiber (alokasi keausan dan pencucian)", "-", "-", 200],
    ["Listrik untuk pengeringan dan penerangan", "-", "-", 300],
    ["Air", "-", "-", 250],
    ["Tenaga kerja", "-", "-", 8000],
    ["Overhead operasional", "-", "-", 500],
  ],
};

function matchSeedKey(name: string): string | null {
  const n = name.trim().toLowerCase();
  if (n.includes("xl") && (n.includes("bag") || n.includes("tas"))) return "bag_xl";
  if ((n.startsWith("l ") || n.includes("ukuran l")) && (n.includes("bag") || n.includes("tas"))) return "bag_l";
  if ((n.startsWith("m ") || n.includes("ukuran m")) && (n.includes("bag") || n.includes("tas"))) return "bag_m";
  if (n.includes("topi")) return "topi";
  if (n.includes("reglue") && n.includes("minor") && !n.includes("deep")) return "reglue_minor";
  if (n.includes("reglue")) return "reglue_deep";
  if (n.includes("suede")) return "suede";
  if (n.includes("leather")) return "leather";
  if (n.includes("big")) return "big";
  if (n.includes("slipper") || n.includes("flat")) return "slippers";
  if (n === "unyellowing" || (n.includes("unyellow") && !n.includes("deep"))) return "unyellowing";
  if (n.includes("fast")) return "fast";
  if (n.includes("deep")) return "deep";
  return null;
}

export function getSeedHppItemsForService(
  serviceName: string
): HppComponentItem[] {
  const key = matchSeedKey(serviceName);
  if (!key) return [];
  return SEED_HPP_BY_KEY[key].map(([bahan, harga_beli, qty, biaya], idx) => ({
    id: `hpp_${key}_${idx + 1}`,
    bahan,
    harga_beli,
    qty,
    biaya,
  }));
}

export function getEffectiveHppItems(s: Service): HppComponentItem[] {
  if (Array.isArray(s.hpp_items)) return s.hpp_items;
  return getSeedHppItemsForService(s.nama);
}

export function calcHppItemsTotal(items: HppComponentItem[]): number {
  return Math.round(items.reduce((acc, it) => acc + (Number(it.biaya) || 0), 0));
}
