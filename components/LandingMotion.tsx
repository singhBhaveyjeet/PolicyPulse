"use client";

import { useEffect, useRef, type ReactNode } from "react";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Progressive, landing-only motion. Content and navigation never depend on it. */
export default function LandingMotion({ children, className }: { children: ReactNode; className: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;

    const documentElement = document.documentElement;
    const previousMotion = documentElement.getAttribute("data-landing-motion");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wideViewport = window.matchMedia("(min-width: 1000px) and (min-height: 760px)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const header = element.querySelector<HTMLElement>(".marketing-nav");
    const story = element.querySelector<HTMLElement>("[data-story]");
    const stage = element.querySelector<HTMLElement>("[data-story-stage]");
    const viewport = element.querySelector<HTMLElement>("[data-story-viewport]");
    const track = element.querySelector<HTMLElement>("[data-story-track]");
    const panels = [...element.querySelectorAll<HTMLElement>("[data-story-panel]")];
    const chapterButtons = [...element.querySelectorAll<HTMLButtonElement>("[data-story-jump]")];
    const chapterCount = element.querySelector<HTMLElement>("[data-story-count]");
    const chapterProgress = element.querySelector<HTMLElement>("[data-story-progress]");
    const readingProgress = element.querySelector<HTMLElement>("[data-reading-progress]");
    const halo = element.querySelector<HTMLElement>("[data-pointer-halo]");
    const heroVisual = element.querySelector<HTMLElement>("[data-hero-visual]");
    const hero = heroVisual?.closest<HTMLElement>("section");
    const reveals = [...element.querySelectorAll<HTMLElement>("[data-reveal]")];
    const dayline = element.querySelector<HTMLElement>("[data-dayline]");
    const daylineStage = element.querySelector<HTMLElement>("[data-dayline-stage]");
    const daylineViewport = element.querySelector<HTMLElement>("[data-dayline-viewport]");
    const daylineTrack = element.querySelector<HTMLElement>("[data-dayline-track]");
    const daylineCards = [...element.querySelectorAll<HTMLElement>("[data-dayline-card]")];
    const daylineButtons = [...element.querySelectorAll<HTMLButtonElement>("[data-dayline-jump]")];
    const daylineCount = element.querySelector<HTMLElement>("[data-dayline-count]");
    const daylineProgress = element.querySelector<HTMLElement>("[data-dayline-progress]");
    const parallaxItems = [...element.querySelectorAll<HTMLElement>("[data-parallax]")].map((item) => ({ item, speed: Number(item.dataset.parallax) || 0 })).filter(({ speed }) => speed > 0);

    let disposed = false;
    let scrollFrame = 0;
    let resizeFrame = 0;
    let pointerFrame = 0;
    let revealObserver: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let pinned = false;
    let distance = 0;
    let travel = 0;
    let start = 0;
    let pageTravel = 1;
    let currentChapter = -1;
    let railPinned = false;
    let railDistance = 0;
    let railTravel = 0;
    let railStart = 0;
    let currentMoment = -1;
    let pointerEnabled = false;
    let pointerActive = false;
    let pointerX = 0;
    let pointerY = 0;
    let haloX = 0;
    let haloY = 0;
    let tiltX = 0;
    let tiltY = 0;
    let haloScale = 1;

    const resetPointer = () => {
      pointerActive = false;
      element.removeAttribute("data-pointer-active");
      if (pointerFrame) cancelAnimationFrame(pointerFrame);
      pointerFrame = 0;
      tiltX = 0;
      tiltY = 0;
      heroVisual?.style.removeProperty("--tilt-x");
      heroVisual?.style.removeProperty("--tilt-y");
      heroVisual?.style.removeProperty("--float-x");
      heroVisual?.style.removeProperty("--float-y");
      hero?.style.removeProperty("--spotlight-x");
      hero?.style.removeProperty("--spotlight-y");
      halo?.style.removeProperty("transform");
    };

    const showChapter = (index: number) => {
      if (index === currentChapter) return;
      currentChapter = index;
      chapterButtons.forEach((button, buttonIndex) => {
        if (buttonIndex === index) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      if (chapterCount) chapterCount.textContent = `${String(index + 1).padStart(2, "0")} / ${String(panels.length).padStart(2, "0")}`;
    };

    const showMoment = (index: number) => {
      if (index === currentMoment) return;
      currentMoment = index;
      daylineButtons.forEach((button, buttonIndex) => {
        if (buttonIndex === index) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      if (daylineCount) daylineCount.textContent = `${String(index + 1).padStart(2, "0")} / ${String(daylineCards.length).padStart(2, "0")}`;
    };

    const paintScroll = () => {
      scrollFrame = 0;
      if (disposed || document.hidden) return;
      const scroll = window.scrollY;
      element.dataset.scrolled = String(scroll > 24);
      if (readingProgress) readingProgress.style.transform = `scaleX(${clamp(scroll / pageTravel)})`;
      if (pinned && track) {
        const progress = clamp((scroll - start) / travel);
        track.style.transform = `translate3d(${-distance * progress}px, 0, 0)`;
        if (chapterProgress) chapterProgress.style.transform = `scaleX(${progress})`;
        showChapter(Math.round(progress * Math.max(0, panels.length - 1)));
      }
      if (railPinned && daylineTrack) {
        const progress = clamp((scroll - railStart) / railTravel);
        daylineTrack.style.transform = `translate3d(${-railDistance * progress}px, 0, 0)`;
        if (daylineProgress) daylineProgress.style.transform = `scaleX(${progress})`;
        showMoment(Math.round(progress * Math.max(0, daylineCards.length - 1)));
      }
      if (element.dataset.motion === "full" && parallaxItems.length) {
        const viewportCenter = window.innerHeight / 2;
        for (const { item, speed } of parallaxItems) {
          const rect = item.getBoundingClientRect();
          const offset = rect.top + rect.height / 2 - viewportCenter;
          const shift = clamp(-offset * speed, -90, 90);
          item.style.setProperty("--parallax-y", `${shift.toFixed(1)}px`);
        }
      }
    };

    const queueScroll = () => {
      if (!scrollFrame && !disposed && !document.hidden) scrollFrame = requestAnimationFrame(paintScroll);
    };

    const unpin = () => {
      pinned = false;
      story?.removeAttribute("data-pinned");
      story?.style.removeProperty("--story-height");
      story?.style.removeProperty("--story-top");
      track?.style.removeProperty("transform");
      chapterProgress?.style.removeProperty("transform");
      currentChapter = -1;
      chapterButtons.forEach((button) => button.removeAttribute("aria-current"));
    };

    const unpinRail = () => {
      railPinned = false;
      currentMoment = -1;
      dayline?.removeAttribute("data-pinned");
      dayline?.style.removeProperty("--dayline-height");
      dayline?.style.removeProperty("--dayline-top");
      daylineStage?.style.removeProperty("position");
      daylineTrack?.style.removeProperty("transform");
      daylineProgress?.style.removeProperty("transform");
      daylineButtons.forEach((button) => button.removeAttribute("aria-current"));
    };

    const clearParallax = () => {
      parallaxItems.forEach(({ item }) => item.style.removeProperty("--parallax-y"));
    };

    const measure = () => {
      resizeFrame = 0;
      if (disposed) return;
      const canPin = !reducedMotion.matches && wideViewport.matches && finePointer.matches && panels.length > 1 && typeof ResizeObserver !== "undefined";
      if (canPin && story && stage && viewport && track) {
        // Switch to the compact stage before measuring; SSR uses a readable stack.
        story.dataset.pinned = "true";
        const stickyTop = (header?.offsetHeight ?? 84) + 16;
        story.style.setProperty("--story-top", `${stickyTop}px`);
        const stageHeight = stage.offsetHeight;
        const overflow = Math.max(0, track.scrollWidth - viewport.clientWidth);
        if (stageHeight + stickyTop + 18 <= window.innerHeight && overflow > 0) {
          pinned = true;
          distance = overflow;
          travel = Math.round(Math.max(overflow * 0.62, window.innerHeight * 1.1));
          story.style.setProperty("--story-height", `${stageHeight + travel}px`);
          start = story.getBoundingClientRect().top + window.scrollY - stickyTop;
        } else unpin();
      } else unpin();
      const canPinRail = !reducedMotion.matches && wideViewport.matches && finePointer.matches && daylineCards.length > 1 && typeof ResizeObserver !== "undefined";
      if (canPinRail && dayline && daylineStage && daylineViewport && daylineTrack) {
        dayline.dataset.pinned = "true";
        const stickyTop = (header?.offsetHeight ?? 84) + 16;
        dayline.style.setProperty("--dayline-top", `${stickyTop}px`);
        const stageHeight = daylineStage.offsetHeight;
        const overflow = Math.max(0, daylineTrack.scrollWidth - daylineViewport.clientWidth);
        if (stageHeight + stickyTop + 18 <= window.innerHeight && overflow > 0) {
          railPinned = true;
          railDistance = overflow;
          railTravel = Math.round(Math.max(overflow * 0.55, window.innerHeight * 0.9));
          const paddingTop = parseFloat(getComputedStyle(dayline).paddingTop) || 0;
          dayline.style.setProperty("--dayline-height", `${stageHeight + railTravel + paddingTop}px`);
          railStart = daylineStage.getBoundingClientRect().top + window.scrollY - stickyTop;
        } else unpinRail();
      } else unpinRail();
      if (reducedMotion.matches) clearParallax();
      pageTravel = Math.max(1, documentElement.scrollHeight - window.innerHeight);
      queueScroll();
    };

    const queueMeasure = () => {
      if (!resizeFrame && !disposed) resizeFrame = requestAnimationFrame(measure);
    };

    const setReveals = () => {
      revealObserver?.disconnect();
      revealObserver = null;
      if (reducedMotion.matches || typeof IntersectionObserver === "undefined") {
        reveals.forEach((item) => { item.dataset.reveal = "seen"; });
        return;
      }
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.reveal = "seen";
            revealObserver?.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -5% 0px" });
      reveals.forEach((item) => {
        if (item.dataset.reveal === "seen") return;
        // Never hide content already visible when hydration happens.
        if (item.getBoundingClientRect().top < window.innerHeight * 0.92) item.dataset.reveal = "seen";
        else {
          item.dataset.reveal = "waiting";
          revealObserver?.observe(item);
        }
      });
    };

    const paintPointer = () => {
      pointerFrame = 0;
      if (disposed || !pointerEnabled || !pointerActive || document.hidden) return;
      const heroRect = hero?.getBoundingClientRect();
      const visualRect = heroVisual?.getBoundingClientRect();
      let targetTiltX = 0;
      let targetTiltY = 0;
      if (visualRect && pointerX >= visualRect.left && pointerX <= visualRect.right && pointerY >= visualRect.top && pointerY <= visualRect.bottom) {
        targetTiltY = (clamp((pointerX - visualRect.left) / visualRect.width) - 0.5) * 5;
        targetTiltX = (0.5 - clamp((pointerY - visualRect.top) / visualRect.height)) * 4;
      }
      haloX += (pointerX - haloX) * 0.2;
      haloY += (pointerY - haloY) * 0.2;
      tiltX += (targetTiltX - tiltX) * 0.13;
      tiltY += (targetTiltY - tiltY) * 0.13;
      if (halo) halo.style.transform = `translate3d(${haloX - 21}px, ${haloY - 21}px, 0) scale(${haloScale})`;
      if (heroVisual) {
        heroVisual.style.setProperty("--tilt-x", `${tiltX.toFixed(3)}deg`);
        heroVisual.style.setProperty("--tilt-y", `${tiltY.toFixed(3)}deg`);
        heroVisual.style.setProperty("--float-x", `${(-tiltY * 2).toFixed(2)}px`);
        heroVisual.style.setProperty("--float-y", `${(tiltX * 2).toFixed(2)}px`);
      }
      if (hero && heroRect && pointerY >= heroRect.top && pointerY <= heroRect.bottom) {
        hero.style.setProperty("--spotlight-x", `${(clamp((pointerX - heroRect.left) / heroRect.width) * 100).toFixed(1)}%`);
        hero.style.setProperty("--spotlight-y", `${(clamp((pointerY - heroRect.top) / heroRect.height) * 100).toFixed(1)}%`);
      }
      // Settle and stop. An idle cursor must not run a permanent animation loop.
      if (Math.abs(pointerX - haloX) + Math.abs(pointerY - haloY) > 0.3 || Math.abs(targetTiltX - tiltX) + Math.abs(targetTiltY - tiltY) > 0.015) {
        pointerFrame = requestAnimationFrame(paintPointer);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointerEnabled || event.pointerType !== "mouse") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!pointerActive) {
        haloX = pointerX;
        haloY = pointerY;
        pointerActive = true;
        element.dataset.pointerActive = "true";
      }
      const target = event.target;
      haloScale = target instanceof Element && target.closest("a, button, summary") ? 1.45 : 1;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(paintPointer);
    };

    const updatePreferences = () => {
      const mode = reducedMotion.matches ? "reduced" : "full";
      element.dataset.motion = mode;
      documentElement.setAttribute("data-landing-motion", mode);
      pointerEnabled = !reducedMotion.matches && finePointer.matches;
      element.dataset.pointer = String(pointerEnabled);
      resetPointer();
      setReveals();
      measure();
    };

    const onChapterClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLButtonElement>("[data-story-jump]");
      if (!button || !pinned) return;
      const index = Number(button.dataset.storyJump);
      if (!Number.isInteger(index) || index < 0 || index >= panels.length) return;
      window.scrollTo({ top: start + travel * index / Math.max(1, panels.length - 1), behavior: reducedMotion.matches ? "instant" : "smooth" });
    };

    const onMomentClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLButtonElement>("[data-dayline-jump]");
      if (!button || !railPinned) return;
      const index = Number(button.dataset.daylineJump);
      if (!Number.isInteger(index) || index < 0 || index >= daylineCards.length) return;
      window.scrollTo({ top: railStart + railTravel * index / Math.max(1, daylineCards.length - 1), behavior: reducedMotion.matches ? "instant" : "smooth" });
    };

    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      const reveal = event.target.closest<HTMLElement>("[data-reveal]");
      if (reveal) { reveal.dataset.reveal = "seen"; revealObserver?.unobserve(reveal); }
    };

    const onVisibility = () => {
      if (document.hidden) {
        resetPointer();
        if (scrollFrame) cancelAnimationFrame(scrollFrame);
        scrollFrame = 0;
      } else queueMeasure();
    };

    updatePreferences();
    window.addEventListener("scroll", queueScroll, { passive: true });
    window.addEventListener("resize", queueMeasure, { passive: true });
    element.addEventListener("pointermove", onPointerMove, { passive: true });
    element.addEventListener("pointerleave", resetPointer);
    element.addEventListener("click", onChapterClick);
    element.addEventListener("click", onMomentClick);
    element.addEventListener("focusin", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    reducedMotion.addEventListener("change", updatePreferences);
    wideViewport.addEventListener("change", updatePreferences);
    finePointer.addEventListener("change", updatePreferences);
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(queueMeasure);
      // Root height also tracks FAQ expansion and the change from stack to rail.
      resizeObserver.observe(element);
      if (stage) resizeObserver.observe(stage);
      if (daylineStage) resizeObserver.observe(daylineStage);
    }
    void document.fonts?.ready.then(() => { if (!disposed) queueMeasure(); });

    return () => {
      disposed = true;
      window.removeEventListener("scroll", queueScroll);
      window.removeEventListener("resize", queueMeasure);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerleave", resetPointer);
      element.removeEventListener("click", onChapterClick);
      element.removeEventListener("click", onMomentClick);
      element.removeEventListener("focusin", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedMotion.removeEventListener("change", updatePreferences);
      wideViewport.removeEventListener("change", updatePreferences);
      finePointer.removeEventListener("change", updatePreferences);
      revealObserver?.disconnect();
      resizeObserver?.disconnect();
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resetPointer();
      unpin();
      unpinRail();
      clearParallax();
      reveals.forEach((item) => { item.dataset.reveal = "seen"; });
      if (previousMotion === null) documentElement.removeAttribute("data-landing-motion");
      else documentElement.setAttribute("data-landing-motion", previousMotion);
      element.removeAttribute("data-motion");
      element.removeAttribute("data-pointer");
      element.removeAttribute("data-scrolled");
    };
  }, []);

  return <div ref={root} className={className}>{children}</div>;
}
