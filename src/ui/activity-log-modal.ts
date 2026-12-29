import {
  clearAllLogs,
  getActivityLogs,
  getCloudLogCount,
  getLocalLogCount,
  markLogsAsSeen,
  MAX_CLOUD_LOGS,
  MAX_LOCAL_LOGS,
  type ActivityLogEntry,
} from "../utils/activity-log";
import { esc } from "../utils/format";
import { closeModal, confirmModal, openModal } from "./modal";
import { toast } from "./toast";

type LogFilter = "all" | "error" | "info";

function fmtLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function levelBadge(level: ActivityLogEntry["level"]): string {
  if (level === "error") {
    return `<span class="log-badge err">ERROR</span>`;
  }
  if (level === "warn") {
    return `<span class="log-badge warn">WARN</span>`;
  }
  return `<span class="log-badge info">AKTIVITAS</span>`;
}

export function showActivityLogModal(onChanged?: () => void): void {
  markLogsAsSeen();
  onChanged?.();

  let filter: LogFilter = "all";
  let query = "";

  const modal = openModal(
    `
    <div class="log-modal-head">
      <div>
        <h3 style="margin:0">Riwayat Aktivitas &amp; Error</h3>
        <p class="muted" id="log-cap-info" style="font-size:12px;margin:4px 0 0"></p>
      </div>
    </div>

    <div class="log-toolbar">
      <div class="log-tabs" role="tablist">
        <button type="button" class="pill active" data-log-filter="all">Semua</button>
        <button type="button" class="pill" data-log-filter="error">Error</button>
        <button type="button" class="pill" data-log-filter="info">Aktivitas</button>
      </div>
      <input type="search" id="log-search" placeholder="Cari aktor / pesan / aksi..." style="margin-top:8px">
    </div>

    <div id="log-list-wrap" class="log-list-wrap"></div>

    <div class="acts" style="justify-content:space-between;margin-top:14px">
      <div style="display:flex;gap:8px">
        <button type="button" class="btn sec sm" id="log-copy-btn">Salin Log</button>
        <button type="button" class="btn danger sm" id="log-clear-btn">Bersihkan</button>
      </div>
      <button type="button" class="btn sm" id="log-close-btn">Tutup</button>
    </div>
  `,
    "660px"
  );

  const renderList = (): void => {
    const all = getActivityLogs();
    const q = query.trim().toLowerCase();
    const filtered = all.filter((e) => {
      if (filter === "error" && e.level !== "error" && e.level !== "warn") return false;
      if (filter === "info" && e.level !== "info") return false;
      if (!q) return true;
      return (
        e.message.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        (e.detail || "").toLowerCase().includes(q)
      );
    });

    const capEl = modal.querySelector<HTMLElement>("#log-cap-info");
    if (capEl) {
      capEl.textContent = `Mode FIFO · Lokal ${getLocalLogCount()}/${MAX_LOCAL_LOGS} · Cloud ${getCloudLogCount()}/${MAX_CLOUD_LOGS}`;
    }

    const wrap = modal.querySelector<HTMLElement>("#log-list-wrap");
    if (!wrap) return;

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-msg" style="padding:28px 12px">Belum ada catatan log pada filter ini.</div>`;
      return;
    }

    wrap.innerHTML = filtered
      .map(
        (e) => `
      <div class="log-item ${e.level}">
        <div class="log-item-top">
          ${levelBadge(e.level)}
          <span class="log-actor">${esc(e.actor)}</span>
          <span class="log-time mono">${esc(fmtLogTime(e.ts))}</span>
        </div>
        <div class="log-msg">${esc(e.message)}</div>
        ${
          e.detail || e.source
            ? `<details class="log-detail">
                <summary>Detail teknis${e.source ? ` (${esc(e.source)})` : ""}</summary>
                <pre>${esc(e.detail || e.action)}</pre>
              </details>`
            : ""
        }
      </div>
    `
      )
      .join("");
  };

  modal.querySelectorAll<HTMLButtonElement>("[data-log-filter]").forEach((btn) => {
    btn.onclick = () => {
      filter = (btn.dataset.logFilter as LogFilter) || "all";
      modal.querySelectorAll("[data-log-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderList();
    };
  });

  const searchInput = modal.querySelector<HTMLInputElement>("#log-search");
  if (searchInput) {
    searchInput.oninput = () => {
      query = searchInput.value;
      renderList();
    };
  }

  const copyBtn = modal.querySelector<HTMLButtonElement>("#log-copy-btn");
  if (copyBtn) {
    copyBtn.onclick = async () => {
      const text = getActivityLogs()
        .map(
          (e) =>
            `[${fmtLogTime(e.ts)}] [${e.level.toUpperCase()}] [${e.actor}] (${e.action}) ${e.message}${
              e.detail ? `\n  Detail: ${e.detail}` : ""
            }`
        )
        .join("\n");
      try {
        await navigator.clipboard.writeText(text || "Tidak ada log.");
        toast("Log berhasil disalin");
      } catch {
        toast("Gagal menyalin log ke clipboard");
      }
    };
  }

  const clearBtn = modal.querySelector<HTMLButtonElement>("#log-clear-btn");
  if (clearBtn) {
    clearBtn.onclick = async () => {
      const ok = await confirmModal({
        title: "Bersihkan Semua Log?",
        message: "Riwayat aktivitas & error di browser dan cloud akan dikosongkan.",
        confirmText: "Ya, Bersihkan",
        danger: true,
      });
      if (!ok) {
        showActivityLogModal(onChanged);
        return;
      }
      await clearAllLogs();
      toast("Log berhasil dibersihkan");
      onChanged?.();
      showActivityLogModal(onChanged);
    };
  }

  const closeBtn = modal.querySelector<HTMLButtonElement>("#log-close-btn");
  if (closeBtn) closeBtn.onclick = closeModal;

  renderList();
}
