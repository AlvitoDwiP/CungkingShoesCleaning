import { doc, setDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "../firebase";

export type LogLevel = "info" | "warn" | "error";

export interface ActivityLogEntry {
  id: string;
  ts: string;
  level: LogLevel;
  actor: string;
  action: string;
  message: string;
  detail?: string;
  source?: string;
}

export const MAX_LOCAL_LOGS = 200;
export const MAX_CLOUD_LOGS = 50;

const LS_LOGS_KEY = "csc-v2-activity-logs";
const LS_LAST_SEEN_KEY = "csc-v2-log-last-seen";
const LS_ACCOUNTS_KEY = "csc-v2-admin-accounts";

const KNOWN_ACTOR_LABELS: Record<string, string> = {
  "owner@example.id": "Owner Utama",
  "fajrin@owner.csc": "Owner Fajrin",
  "ayong@owner.csc": "Owner Ayong",
  "admin@tech.csc": "Maintenance",
};

let currentActorEmail = "";
let currentActorLabel = "";
let actorLabelCache: Record<string, string> = {};
let cloudLogs: ActivityLogEntry[] = [];
let globalListenersReady = false;
let cloudSyncTimer: number | undefined;
const recentFingerprints = new Map<string, number>();

function hasStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readLocalLogs(): ActivityLogEntry[] {
  if (!hasStorage()) return [];
  try {
    const raw = localStorage.getItem(LS_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalLogs(entries: ActivityLogEntry[]): void {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(LS_LOGS_KEY, JSON.stringify(entries.slice(0, MAX_LOCAL_LOGS)));
  } catch {
    // Ignore quota errors
  }
}

export function setActorLabelMap(
  accounts: Array<{ email?: string; label?: string }>
): void {
  const next: Record<string, string> = {};
  for (const a of accounts) {
    const email = (a.email || "").trim().toLowerCase();
    const label = (a.label || "").trim();
    if (email && label) next[email] = label;
  }
  actorLabelCache = next;
  if (currentActorEmail) {
    currentActorLabel = resolveActorLabel(currentActorEmail);
  }
}

export function resolveActorLabel(email?: string): string {
  const norm = (email || "").trim().toLowerCase();
  if (!norm) return "Sistem";
  if (actorLabelCache[norm]) return actorLabelCache[norm];

  if (hasStorage()) {
    try {
      const raw = localStorage.getItem(LS_ACCOUNTS_KEY);
      if (raw) {
        const list = JSON.parse(raw) as Array<{ email?: string; label?: string }>;
        const hit = Array.isArray(list)
          ? list.find((a) => (a.email || "").trim().toLowerCase() === norm)
          : undefined;
        if (hit?.label) return hit.label;
      }
    } catch {
      // Ignore parse error
    }
  }
  if (KNOWN_ACTOR_LABELS[norm]) return KNOWN_ACTOR_LABELS[norm];
  return norm.split("@")[0] || norm;
}

export function setLogActor(email: string, label?: string): void {
  currentActorEmail = (email || "").trim();
  currentActorLabel = (label || "").trim() || resolveActorLabel(currentActorEmail);
}

export function getLogActor(): string {
  if (currentActorLabel) return currentActorLabel;
  if (currentActorEmail) return resolveActorLabel(currentActorEmail);
  return "Sistem";
}

function isDuplicateRecent(level: LogLevel, action: string, message: string): boolean {
  const fp = `${level}|${action}|${message}`;
  const now = Date.now();
  const prev = recentFingerprints.get(fp);
  if (prev && now - prev < 5000) return true;
  recentFingerprints.set(fp, now);
  if (recentFingerprints.size > 60) {
    const oldestKey = recentFingerprints.keys().next().value;
    if (oldestKey) recentFingerprints.delete(oldestKey);
  }
  return false;
}

function scheduleCloudWrite(): void {
  if (!isFirebaseConfigured || !db || !currentActorEmail) return;
  const firestore = db;
  if (typeof window === "undefined") return;
  if (cloudSyncTimer) window.clearTimeout(cloudSyncTimer);
  cloudSyncTimer = window.setTimeout(() => {
    const payload = {
      entries: cloudLogs.slice(0, MAX_CLOUD_LOGS).map((e) => ({
        id: String(e.id).slice(0, 80),
        ts: String(e.ts).slice(0, 40),
        level: e.level,
        actor: String(e.actor).slice(0, 120),
        action: String(e.action).slice(0, 80),
        message: String(e.message).slice(0, 500),
        ...(e.detail ? { detail: String(e.detail).slice(0, 1000) } : {}),
        ...(e.source ? { source: String(e.source).slice(0, 80) } : {}),
      })),
      updated_at: new Date().toISOString(),
    };
    void setDoc(doc(firestore, "settings", "activity_logs"), payload).catch(() => {
      // Never recurse on log sync failure
    });
  }, 250);
}

export function syncCloudLogsFromSnapshot(entries: ActivityLogEntry[]): void {
  if (!Array.isArray(entries)) return;
  cloudLogs = entries.slice(0, MAX_CLOUD_LOGS);
}

export function pushLog(opts: {
  level: LogLevel;
  action: string;
  message: string;
  detail?: string;
  source?: string;
  actor?: string;
  cloud?: boolean;
}): ActivityLogEntry | null {
  const cleanMsg = (opts.message || "").trim().slice(0, 500);
  if (!cleanMsg) return null;
  if (isDuplicateRecent(opts.level, opts.action, cleanMsg)) return null;

  const entry: ActivityLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ts: new Date().toISOString(),
    level: opts.level,
    actor: (opts.actor || getLogActor()).slice(0, 120),
    action: (opts.action || "system").slice(0, 80),
    message: cleanMsg,
    ...(opts.detail ? { detail: opts.detail.trim().slice(0, 1000) } : {}),
    ...(opts.source ? { source: opts.source.trim().slice(0, 80) } : {}),
  };

  // FIFO local ring-buffer (newest first, evicts oldest past MAX_LOCAL_LOGS)
  const local = readLocalLogs();
  writeLocalLogs([entry, ...local].slice(0, MAX_LOCAL_LOGS));

  // FIFO cloud ring-buffer (1 single Firestore doc, max MAX_CLOUD_LOGS)
  if (opts.cloud !== false) {
    cloudLogs = [entry, ...cloudLogs.filter((x) => x.id !== entry.id)].slice(
      0,
      MAX_CLOUD_LOGS
    );
    scheduleCloudWrite();
  }

  return entry;
}

export function logActivity(
  action: string,
  detailMessage: string,
  opts?: { detail?: string; source?: string; actor?: string; cloud?: boolean }
): void {
  const actor = opts?.actor || getLogActor();
  const msg = detailMessage.startsWith(actor)
    ? detailMessage
    : `${actor} ${detailMessage}`;
  pushLog({
    level: "info",
    action,
    message: msg,
    detail: opts?.detail,
    source: opts?.source,
    actor,
    cloud: opts?.cloud ?? true,
  });
}

export function logError(
  action: string,
  err: unknown,
  context?: string
): void {
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : "Terjadi kesalahan tidak terduga";
  const detail =
    err instanceof Error && err.stack
      ? err.stack.split("\n").slice(0, 5).join("\n")
      : undefined;
  const message = context ? `${context}: ${rawMsg}` : rawMsg;
  pushLog({
    level: "error",
    action,
    message,
    detail,
    source: typeof window !== "undefined" ? window.location.pathname : undefined,
    cloud: true,
  });
}

export function getActivityLogs(): ActivityLogEntry[] {
  const map = new Map<string, ActivityLogEntry>();
  for (const item of [...cloudLogs, ...readLocalLogs()]) {
    if (item && item.id && !map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, MAX_LOCAL_LOGS);
}

export function getCloudLogCount(): number {
  return cloudLogs.length;
}

export function getLocalLogCount(): number {
  return readLocalLogs().length;
}

export function getUnreadErrorCount(): number {
  if (!hasStorage()) return 0;
  const lastSeen = localStorage.getItem(LS_LAST_SEEN_KEY) || "";
  return getActivityLogs().filter(
    (e) => e.level === "error" && (!lastSeen || e.ts > lastSeen)
  ).length;
}

export function markLogsAsSeen(): void {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(LS_LAST_SEEN_KEY, new Date().toISOString());
  } catch {
    // Ignore storage error
  }
}

export async function clearAllLogs(): Promise<void> {
  if (hasStorage()) {
    try {
      localStorage.removeItem(LS_LOGS_KEY);
    } catch {
      // Ignore storage error
    }
  }
  cloudLogs = [];
  markLogsAsSeen();
  if (isFirebaseConfigured && db && currentActorEmail) {
    await setDoc(doc(db, "settings", "activity_logs"), {
      entries: [],
      updated_at: new Date().toISOString(),
    }).catch(() => {});
  }
}

export function initGlobalErrorLogging(): void {
  if (globalListenersReady || typeof window === "undefined") return;
  globalListenersReady = true;

  window.addEventListener("error", (ev) => {
    const loc = ev.filename
      ? `${ev.filename.split("/").pop() || ev.filename}:${ev.lineno || 0}`
      : window.location.pathname;
    pushLog({
      level: "error",
      action: "runtime_error",
      message: ev.message || "Unhandled runtime error",
      detail: ev.error instanceof Error ? ev.error.stack : undefined,
      source: loc,
      cloud: true,
    });
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const reason = ev.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
        ? reason
        : "Unhandled promise rejection";
    pushLog({
      level: "error",
      action: "unhandled_promise",
      message: msg,
      detail: reason instanceof Error ? reason.stack : undefined,
      source: window.location.pathname,
      cloud: true,
    });
  });
}
