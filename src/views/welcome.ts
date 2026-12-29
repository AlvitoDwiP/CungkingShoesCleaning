import { getPublicCatalog } from "../store";
import { icons } from "../ui/icons";
import { esc, rp } from "../utils/format";
import {
  initWelcomeAnimations,
  scrollToWelcomeSection,
  scrollToWelcomeTop,
} from "../utils/welcome-motion";

let showAllServices = false;

function serviceTag(_nama: string, est: number): string {
  return `${est} HARI`;
}

function serviceDesc(nama: string): string {
  const n = nama.toLowerCase();
  if (n.includes("unyellow") && n.includes("deep")) {
    return "Paket cuci menyeluruh sekaligus hilangkan noda kuning di midsole agar tampak cerah kembali.";
  }
  if (n.includes("unyellow")) {
    return "Perawatan khusus untuk memudarkan noda kuning pada sol dan midsole supaya kembali cerah.";
  }
  if (n.includes("suede")) {
    return "Cuci khusus bahan suede yang lembut tanpa merusak tekstur beludru dan warnanya.";
  }
  if (n.includes("leather")) {
    return "Perawatan bahan kulit agar bersih, tetap lentur, dan terjaga kilau alaminya.";
  }
  if (n.includes("slipper") || n.includes("flat")) {
    return "Pembersihan lembut untuk sandal dan flat shoes agar nyaman, bersih, dan bebas bau.";
  }
  if (n.includes("big shoes")) {
    return "Cuci menyeluruh untuk sepatu ukuran besar, boots, atau safety shoes hingga ke sela sol.";
  }
  if (n.includes("topi")) {
    return "Pembersihan topi menyeluruh dengan menjaga bentuk dan warna agar tetap rapi saat dipakai.";
  }
  if (n.includes("xl bag") || n.includes("xl ")) {
    return "Pembersihan ekstra untuk tas berukuran besar seperti carrier gunung maupun koper kabin.";
  }
  if (n.includes("l bag") || (n.includes("bag") && n.startsWith("l "))) {
    return "Perawatan cuci menyeluruh untuk backpack, ransel harian, maupun tote bag kesayangan.";
  }
  if (n.includes("m bag") || n.includes("bag")) {
    return "Cuci bersih untuk tas kecil seperti sling bag atau waist bag agar segar dan bebas noda.";
  }
  if (n.includes("reglue minor")) {
    return "Perbaikan lem ringan pada bagian sol atau ujung sepatu yang mulai terbuka agar kuat lagi.";
  }
  if (n.includes("reglue")) {
    return "Lem ulang sol secara menyeluruh sekaligus cuci bersih supaya sepatu kembali kokoh dan rapi.";
  }
  if (n.includes("fast")) {
    return "Pembersihan kilat bagian luar dan midsole dalam 1 hari, siap langsung dipakai lagi.";
  }
  if (n.includes("deep")) {
    return "Cuci menyeluruh dari bagian luar, dalam, tali, sampai insole biar bersih dan wangi lagi.";
  }
  if (n.includes("repaint")) {
    return "Pengecatan ulang warna sepatu yang mulai pudar memakai cat khusus agar tampak segar lagi.";
  }
  return "Perawatan menyeluruh yang disesuaikan dengan bahan barang Anda agar bersih dan terawat.";
}

export function renderWelcome(): string {
  const cat = getPublicCatalog();
  const darkNow =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme === "dark";
  const topServices = cat.services.slice(0, 4);

  return `
    <div class="shell welcome-shell" id="top">
      <div class="welcome-scroll-bar" id="w-scroll-bar" aria-hidden="true"></div>

      <header class="topbar welcome-topbar welcome-topbar-clean">
        <div class="tb-left" id="btn-logo-admin" role="button" tabindex="0" title="Masuk Admin">
          <img class="brand-ic" src="/icons/logo-icon.webp" alt="Cungking.Shoescleaning">
          <div class="brand-name">
            <strong>cungkingShoesCleaning</strong>
            <span>Shoe Care Studio</span>
          </div>
        </div>

        <div class="tb-right">
          <button class="icon-circle" id="btn-theme-welcome" type="button" aria-label="Ganti tema">
            ${darkNow ? icons.sun() : icons.moon()}
          </button>
        </div>
      </header>

      <section class="welcome-hero-band">
        <div class="welcome-container">
          <div class="welcome-hero-grid">
            <div class="welcome-hero-copy">
              <div class="welcome-eyebrow ws-anim-in" style="--d:0ms">— CLEAN &amp; CARE YOUR FAV SHOES</div>
              <h1 class="welcome-hero-h1 ws-anim-in" style="--d:70ms">
                <span>Sepatu</span>
                <strong>BERSIH,</strong>
                <span>melangkah</span>
                <strong class="lime-mark">PERCAYA</strong>
                <strong class="lime-mark">DIRI.</strong>
              </h1>
              <div class="welcome-hero-tags ws-anim-in" style="--d:140ms;text-transform:none;letter-spacing:0.01em;font-size:13.5px">
                <em>“Ath-thahuru syathrul iman.”</em>
                <span style="opacity:0.8">(HR. Muslim No. 223)</span>
              </div>
              <div class="welcome-hero-actions ws-anim-in" style="--d:210ms">
                <button class="btn w-btn-primary" id="w-hero-booking" type="button">PESAN SEKARANG</button>
                <a class="w-btn-outline" href="#layanan-kami">LIHAT TREATMENT ${icons.arrowUpRight()}</a>
              </div>
              <div class="welcome-track-box ws-anim-in" style="--d:250ms">
                <input id="w-hero-track-kode" class="mono" placeholder="Masukkan kode pesanan..." aria-label="Masukkan kode pesanan">
                <button class="btn w-btn-lime w-track-icon-btn" id="w-hero-track-btn" type="button" aria-label="Pantau Pesanan" title="Pantau Pesanan">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="7"/>
                    <path d="M21 21l-4.35-4.35"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="welcome-showcase ws-anim-in" id="ws-showcase" style="--d:160ms" aria-hidden="true">
              <div class="ws-card ws-back-1"></div>
              <div class="ws-card ws-back-2"></div>
              <div class="ws-card ws-front">
                <img class="ws-showcase-img" src="/icons/welcome-showcase.webp" alt="Cungking.Shoescleaning">
                <div class="ws-front-foot" style="justify-content:flex-end">
                  <span class="mono" style="font-size:12px;color:var(--ink);font-weight:700">Mulai ${
                    topServices[0] && topServices[0].harga > 0
                      ? rp(topServices[0].harga)
                      : "Rp35.000"
                  }</span>
                </div>
              </div>
              <div class="ws-float-badge">
                <b>AT LEAST.</b>
                <span>KEEP IT CLEAN</span>
              </div>
            </div>
          </div>

          <div class="welcome-stats-strip">
            <div class="ws-stat ws-reveal">
              <strong>1 HARI</strong>
              <span>Fast Clean Siap Pakai</span>
            </div>
            <div class="ws-stat ws-reveal">
              <strong>${cat.dropPoints.length || 3} MITRA</strong>
              <span>Titik Drop Resmi</span>
            </div>
            <div class="ws-stat ws-reveal">
              <strong>${cat.services.length}</strong>
              <span>Pilihan Treatment</span>
            </div>
            <div class="ws-stat ws-reveal">
              <strong>WA &amp; NOTA</strong>
              <span>Konfirmasi Cepat + Nota PNG</span>
            </div>
          </div>
        </div>
      </section>

      <section id="layanan-kami" class="welcome-section">
        <div class="welcome-container">
          <div class="welcome-sec-head">
            <div>
              <div class="welcome-eyebrow">TREATMENT KAMI</div>
              <h2 class="welcome-sec-title">TREATMENT KAMI</h2>
            </div>
            <button type="button" class="w-btn-outline sm" id="w-toggle-all-svcs">
              ${showAllServices ? "RINGKAS ↑" : "LIHAT LENGKAP →"}
            </button>
          </div>

          <div class="welcome-services-wrap ${showAllServices ? "expanded" : ""}">
            <button class="ws-nav-btn ws-prev" id="ws-prev" type="button" aria-label="Geser layanan ke kiri">‹</button>
            <div class="welcome-services-grid ${showAllServices ? "grid-4col" : ""}" id="ws-track">
              ${cat.services
                .map(
                  (s) => `
                <article class="ws-service-card" data-pick-svc="${esc(s.nama)}">
                  <div class="ws-svc-visual">
                    <span class="ws-svc-price mono">${s.harga > 0 ? rp(s.harga) : "Khusus"}</span>
                    <img src="${s.gambar || "/icons/welcome-showcase.webp"}" alt="${esc(s.nama)}">
                  </div>
                  <div class="ws-svc-tag">${serviceTag(s.nama, s.estimasi_hari)}</div>
                  <h3 class="ws-svc-name">${esc(s.nama.toUpperCase())}</h3>
                  <p class="ws-svc-desc">${esc(s.deskripsi || serviceDesc(s.nama))}</p>
                </article>
              `
                )
                .join("")}
            </div>
            <button class="ws-nav-btn ws-next" id="ws-next" type="button" aria-label="Geser layanan ke kanan">›</button>
          </div>
        </div>
      </section>

      <section id="titik-drop" class="welcome-section welcome-drop-band" style="padding-bottom:64px">
        <div class="welcome-container">
          <div class="welcome-sec-head ws-reveal">
            <div>
              <div class="welcome-eyebrow">TITIK PENITIPAN MITRA</div>
              <h2 class="welcome-sec-title">DROP SEPATU</h2>
            </div>
            <span class="muted">Titip di mitra terdekat</span>
          </div>
          <div class="welcome-drop-grid">
            ${cat.dropPoints
              .map((d, idx) => {
                const nm = d.nama.toLowerCase();
                const fallbackImg = nm.includes("coffee")
                  ? "/icons/drop-coffeeshop.jpg"
                  : nm.includes("gym")
                  ? "/icons/drop-gym.jpg"
                  : nm.includes("barber")
                  ? "/icons/drop-barbershop.jpg"
                  : "/icons/welcome-showcase.webp";
                const imgSrc = d.gambar || fallbackImg;
                return `
              <div class="ws-drop-card ws-reveal" data-pick-drop="${esc(d.nama)}" data-drop-maps="${esc(d.maps_url || "")}" role="button" tabindex="0">
                <div class="ws-drop-img-wrap">
                  <img src="${imgSrc}" alt="${esc(d.nama)}">
                </div>
                <span class="mono" style="font-size:12px;color:var(--ink-muted)">0${idx + 1}</span>
                <strong>${esc(d.nama.toUpperCase())}</strong>
                <span class="muted" style="font-size:12px">${esc(d.alamat || "Lokasi mitra aktif")}</span>
                ${
                  d.maps_url
                    ? `<span style="font-size:11px;font-weight:700;margin-top:4px;color:var(--ink)">Buka Google Maps ↗</span>`
                    : ""
                }
              </div>
            `;
              })
              .join("")}
          </div>
        </div>
      </section>

      <!-- Floating buttons shown when scrolled -->
      <div class="welcome-fab-stack" id="w-fab-stack">
        <button
          class="fab-scroll-top visible"
          id="w-scroll-top"
          type="button"
          aria-label="Gulir ke atas"
          title="Kembali ke atas"
        >
          ${icons.arrowUp()}
        </button>
        <button class="welcome-fab-book" id="w-fab-booking" type="button">
          <span>Pesan Sekarang</span>
          ${icons.arrowUpRight()}
        </button>
      </div>
    </div>
  `;
}

export function bindWelcome(
  onOpenAdminLogin: () => void,
  onToggleTheme: (el?: HTMLElement) => void,
  onGoBooking: (preset?: { service?: string; drop?: string }) => void,
  onGoPantau: (kode: string) => void
): void {
  const logoBtn = document.getElementById("btn-logo-admin");
  if (logoBtn) {
    logoBtn.onclick = onOpenAdminLogin;
    logoBtn.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpenAdminLogin();
      }
    };
  }

  const themeBtn = document.getElementById("btn-theme-welcome");
  if (themeBtn) themeBtn.onclick = () => onToggleTheme(themeBtn);

  const heroBookBtn = document.getElementById("w-hero-booking");
  if (heroBookBtn) heroBookBtn.onclick = () => onGoBooking();

  const trackInp = document.getElementById("w-hero-track-kode") as HTMLInputElement | null;
  const trackBtn = document.getElementById("w-hero-track-btn");
  const submitTrack = () => {
    const kode = trackInp?.value.trim() || "";
    onGoPantau(kode);
  };
  if (trackBtn) trackBtn.onclick = submitTrack;
  if (trackInp) {
    trackInp.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitTrack();
      }
    };

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const phrases = [
        "Masukkan kode pesanan...",
        "Contoh: CSC-261229-001",
        "Cek status cucianmu di sini...",
      ];
      let pIdx = 0;
      let cIdx = 0;
      let deleting = false;
      let timerId = 0;

      const tick = () => {
        if (!document.body.contains(trackInp)) return;
        if (document.activeElement === trackInp || trackInp.value.trim()) {
          trackInp.placeholder = "Masukkan kode pesanan...";
          timerId = window.setTimeout(tick, 500);
          return;
        }
        const cur = phrases[pIdx];
        if (!deleting) {
          cIdx++;
          trackInp.placeholder = `${cur.slice(0, cIdx)}|`;
          if (cIdx >= cur.length) {
            deleting = true;
            timerId = window.setTimeout(tick, 1700);
          } else {
            timerId = window.setTimeout(tick, 68);
          }
        } else {
          cIdx--;
          trackInp.placeholder = cIdx > 0 ? `${cur.slice(0, cIdx)}|` : "|";
          if (cIdx <= 0) {
            deleting = false;
            pIdx = (pIdx + 1) % phrases.length;
            timerId = window.setTimeout(tick, 360);
          } else {
            timerId = window.setTimeout(tick, 34);
          }
        }
      };

      timerId = window.setTimeout(tick, 550);
      trackInp.addEventListener("focus", () => {
        trackInp.placeholder = "Masukkan kode pesanan...";
      });
      void timerId;
    }
  }

  const fabBookBtn = document.getElementById("w-fab-booking");
  if (fabBookBtn) fabBookBtn.onclick = () => onGoBooking();

  const scrollTopBtn = document.getElementById("w-scroll-top");
  if (scrollTopBtn) scrollTopBtn.onclick = () => scrollToWelcomeTop();

  const seeSvcLink = document.querySelector<HTMLAnchorElement>('a[href="#layanan-kami"]');
  if (seeSvcLink) {
    seeSvcLink.onclick = (e) => {
      e.preventDefault();
      scrollToWelcomeSection("#layanan-kami");
    };
  }

  const toggleAllBtn = document.getElementById("w-toggle-all-svcs");
  if (toggleAllBtn) {
    toggleAllBtn.onclick = () => {
      showAllServices = !showAllServices;
      const wrap = document.querySelector(".welcome-services-wrap");
      const tr = document.getElementById("ws-track");
      if (wrap) wrap.classList.toggle("expanded", showAllServices);
      if (tr) tr.classList.toggle("grid-4col", showAllServices);
      toggleAllBtn.textContent = showAllServices ? "RINGKAS ↑" : "LIHAT LENGKAP →";
    };
  }

  const track = document.getElementById("ws-track");
  const prevBtn = document.getElementById("ws-prev");
  const nextBtn = document.getElementById("ws-next");
  if (track && prevBtn && nextBtn) {
    const scrollStep = (dir: -1 | 1) => {
      const cards = Array.from(track.querySelectorAll<HTMLElement>(".ws-service-card"));
      if (!cards.length) return;
      const gap =
        parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap || "0") || 0;
      const step = cards[0].offsetWidth + gap;
      if (step <= 0) return;
      const curIdx = Math.round(track.scrollLeft / step);
      const nextIdx = Math.max(0, Math.min(cards.length - 1, curIdx + dir));
      track.scrollTo({ left: nextIdx * step, behavior: "smooth" });
    };
    prevBtn.onclick = () => scrollStep(-1);
    nextBtn.onclick = () => scrollStep(1);
  }

  // Clicking a service card goes to /booking with that service preselected
  document.querySelectorAll<HTMLElement>("[data-pick-svc]").forEach((el) => {
    el.onclick = () => onGoBooking({ service: el.dataset.pickSvc || "" });
  });

  // Clicking a drop-point card opens Google Maps if configured, otherwise goes to /booking
  document.querySelectorAll<HTMLElement>("[data-pick-drop]").forEach((el) => {
    const go = () => {
      const mapsUrl = (el.dataset.dropMaps || "").trim();
      if (mapsUrl) {
        window.open(mapsUrl, "_blank", "noopener,noreferrer");
        return;
      }
      onGoBooking({ drop: el.dataset.pickDrop || "" });
    };
    el.onclick = go;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    };
  });

  // Initialize Lenis + GSAP ScrollTrigger + Motion animations
  initWelcomeAnimations();

  // Subtle GPU-only 3D tilt on hero showcase (desktop pointer only)
  const showcase = document.getElementById("ws-showcase");
  if (
    showcase &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    showcase.addEventListener("mousemove", (e) => {
      const rect = showcase.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * 10;
      const y = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
      showcase.style.transform = `perspective(700px) rotateX(${y.toFixed(2)}deg) rotateY(${x.toFixed(2)}deg)`;
    });
    showcase.addEventListener("mouseleave", () => {
      showcase.style.transform = "perspective(700px) rotateX(0deg) rotateY(0deg)";
    });
  }
}
