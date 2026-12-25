import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { animate, hover, inView, press } from "motion";

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;
let tickerCb: ((time: number) => void) | null = null;
let gsapCtx: gsap.Context | null = null;
let cleanups: Array<() => void> = [];

export function scrollToWelcomeSection(selector: string): void {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;
  if (activeLenis) {
    activeLenis.scrollTo(target, { offset: -64, duration: 1.05 });
  } else {
    target.scrollIntoView({ behavior: "smooth" });
  }
}

export function scrollToWelcomeTop(): void {
  if (activeLenis) {
    activeLenis.scrollTo(0, { duration: 0.9 });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

export function destroyWelcomeAnimations(): void {
  cleanups.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore cleanup error
    }
  });
  cleanups = [];

  if (gsapCtx) {
    gsapCtx.revert();
    gsapCtx = null;
  }

  ScrollTrigger.getAll().forEach((st) => st.kill());

  if (tickerCb) {
    gsap.ticker.remove(tickerCb);
    tickerCb = null;
  }

  if (activeLenis) {
    activeLenis.destroy();
    activeLenis = null;
  }
}

export function initWelcomeAnimations(): void {
  destroyWelcomeAnimations();

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isDesktopPointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)"
  ).matches;
  const isMobile = window.innerWidth <= 900 || !isDesktopPointer;
  const scope = document.querySelector<HTMLElement>(".welcome-shell");
  if (!scope) return;

  ScrollTrigger.config({ ignoreMobileResize: true });

  if (reduced) {
    scope.querySelectorAll<HTMLElement>(".ws-reveal").forEach((el) => {
      el.style.opacity = "1";
      el.style.transform = "none";
    });
    return;
  }

  // 1. Lenis Smooth Scroll: desktop pointer only (mobile keeps native 60fps OS momentum scroll)
  let lenis: Lenis | null = null;
  if (isDesktopPointer) {
    lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
    });
    activeLenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);

    tickerCb = (time: number) => {
      lenis?.raf(time * 1000);
    };
    gsap.ticker.add(tickerCb);
    gsap.ticker.lagSmoothing(0);
  }

  // Smooth anchor navigation via Lenis (desktop) or native smooth scroll (mobile)
  scope.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
    const onClick = (e: MouseEvent) => {
      const href = link.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector<HTMLElement>(href);
      if (target) {
        e.preventDefault();
        if (lenis) {
          lenis.scrollTo(target, { offset: -64, duration: 1.05 });
        } else {
          target.scrollIntoView({ behavior: "smooth" });
        }
      }
    };
    link.addEventListener("click", onClick);
    cleanups.push(() => link.removeEventListener("click", onClick));
  });

  // 2. GSAP + ScrollTrigger timelines & scroll scrub
  gsapCtx = gsap.context(() => {
    const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
    heroTl
      .from(".welcome-hero-copy .welcome-eyebrow", { y: 18, opacity: 0, duration: 0.5 })
      .from(
        ".welcome-hero-h1 > *",
        { y: 26, opacity: 0, duration: 0.55, stagger: 0.06 },
        "-=0.3"
      )
      .from(".welcome-hero-tags", { y: 14, opacity: 0, duration: 0.45 }, "-=0.25")
      .from(".welcome-hero-actions", { y: 16, opacity: 0, duration: 0.45 }, "-=0.25")
      .from(
        "#ws-showcase .ws-card",
        {
          scale: 0.9,
          opacity: 0,
          y: 28,
          duration: 0.65,
          stagger: 0.08,
          clearProps: "transform",
        },
        "-=0.5"
      )
      .from(
        ".ws-float-badge",
        { scale: 0.8, opacity: 0, x: -16, duration: 0.5 },
        "-=0.3"
      );

    // Top scroll progress bar scrubbed by ScrollTrigger
    gsap.to("#w-scroll-bar", {
      scaleX: 1,
      ease: "none",
      scrollTrigger: {
        trigger: ".welcome-shell",
        start: "top top",
        end: "bottom bottom",
        scrub: isMobile ? 0.35 : 0.15,
      },
    });

    // Parallax scrub on hero showcase layers (desktop only so mobile scroll stays 60fps)
    if (!isMobile) {
      gsap.to("#ws-showcase", {
        y: -34,
        ease: "none",
        scrollTrigger: {
          trigger: ".welcome-hero-band",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });

      gsap.to(".ws-back-1", {
        rotation: -14,
        y: -14,
        ease: "none",
        scrollTrigger: {
          trigger: ".welcome-hero-band",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });

      gsap.to(".ws-back-2", {
        rotation: 12,
        y: 12,
        ease: "none",
        scrollTrigger: {
          trigger: ".welcome-hero-band",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
    }

    // Stats strip & section headers reveal via ScrollTrigger
    gsap.from(".ws-stat", {
      y: 22,
      opacity: 0,
      duration: 0.55,
      stagger: 0.08,
      ease: "power2.out",
      clearProps: "transform,opacity",
      scrollTrigger: {
        trigger: ".welcome-stats-strip",
        start: "top 88%",
        once: true,
      },
    });

    gsap.utils.toArray<HTMLElement>(".welcome-sec-head").forEach((head) => {
      gsap.from(head, {
        y: 22,
        opacity: 0,
        duration: 0.6,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: head,
          start: "top 88%",
          once: true,
        },
      });
    });
  }, scope);

  const cardDur = isMobile ? 0.36 : 0.5;
  const cardShift = isMobile ? 14 : 24;

  // 3. Motion (motion/dom): GPU-only card entrances + press (hover only on desktop pointer)
  const stopServiceInView = inView(
    ".ws-service-card",
    (el) => {
      animate(
        el,
        { opacity: [0, 1], y: [cardShift, 0] },
        { duration: cardDur, ease: [0.22, 1, 0.36, 1] }
      );
    },
    { amount: 0.1 }
  );
  cleanups.push(stopServiceInView);

  const stopDropInView = inView(
    ".ws-drop-card",
    (el) => {
      animate(
        el,
        { opacity: [0, 1], y: [cardShift, 0] },
        { duration: cardDur, ease: [0.22, 1, 0.36, 1] }
      );
    },
    { amount: 0.1 }
  );
  cleanups.push(stopDropInView);

  // Show floating "Pesan Sekarang" + Scroll Top stack only after scrolling past hero
  const fabStack = document.getElementById("w-fab-stack");
  if (fabStack) {
    const syncFab = () => {
      fabStack.classList.toggle("visible", window.scrollY > 240);
    };
    window.addEventListener("scroll", syncFab, { passive: true });
    cleanups.push(() => window.removeEventListener("scroll", syncFab));
    syncFab();
  }

  if (isDesktopPointer) {
    const stopCardHover = hover(".ws-service-card, .ws-drop-card", (el) => {
      animate(el, { y: -6, scale: 1.015 }, { duration: 0.22, ease: "easeOut" });
      return () => {
        animate(el, { y: 0, scale: 1 }, { duration: 0.25, ease: "easeOut" });
      };
    });
    cleanups.push(stopCardHover);

    const stopBtnHover = hover(
      ".welcome-hero-actions .btn, #w-submit, .ws-nav-btn",
      (el) => {
        animate(el, { scale: 1.04 }, { duration: 0.18 });
        return () => {
          animate(el, { scale: 1 }, { duration: 0.2 });
        };
      }
    );
    cleanups.push(stopBtnHover);
  }

  const stopCardPress = press(".ws-service-card, .ws-drop-card", (el) => {
    animate(el, { scale: 0.97 }, { duration: 0.12 });
    return () => {
      animate(el, { scale: 1 }, { duration: 0.18 });
    };
  });
  cleanups.push(stopCardPress);

  const stopBtnPress = press(".welcome-hero-actions .btn, #w-submit, .ws-nav-btn", (el) => {
    animate(el, { scale: 0.94 }, { duration: 0.1 });
    return () => {
      animate(el, { scale: 1 }, { duration: 0.16 });
    };
  });
  cleanups.push(stopBtnPress);
}
