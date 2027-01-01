import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { driver, type DriveStep, type Driver } from "driver.js";
import { useAuth } from "./AuthContext";
import { useBrand } from "./BrandContext";
import { readCssVar } from "../lib/chartTokens";
import {
  buildDemoTourSteps,
  buildFreshTourSteps,
  type GuidedTourStep,
  type TourMode,
  type TourNavigator,
} from "@/features/tour/tourSteps";

const PENDING_TOUR_KEY = "saha_pending_tour";
const TOUR_SEEN_PREFIX = "saha_tour_seen_";

/** Returns true if the visitor already completed or dismissed the given tour mode. */
export function hasSeenTour(mode: TourMode): boolean {
  try {
    return localStorage.getItem(`${TOUR_SEEN_PREFIX}${mode}`) === "1";
  } catch {
    return false;
  }
}

function markTourSeen(mode: TourMode): void {
  try {
    localStorage.setItem(`${TOUR_SEEN_PREFIX}${mode}`, "1");
  } catch {
    /* ignore storage errors */
  }
}

interface TourContextValue {
  isTourActive: boolean;
  startTour: (mode?: TourMode) => void;
  stopTour: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<boolean>((resolve) => {
    if (signal.aborted) return resolve(false);
    const onAbort = () => { window.clearTimeout(id); resolve(false); };
    const id = window.setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(true); }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });

const findVisible = (selector: string): HTMLElement | null => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

function waitForElement(selector: string, timeoutMs: number, signal: AbortSignal) {
  return new Promise<HTMLElement | null>((resolve) => {
    if (signal.aborted) return resolve(null);
    const immediate = findVisible(selector);
    if (immediate) return resolve(immediate);

    let done = false;
    const finish = (el: HTMLElement | null) => {
      if (done) return;
      done = true;
      observer.disconnect();
      window.clearInterval(pollId);
      window.clearTimeout(timerId);
      signal.removeEventListener("abort", onAbort);
      resolve(el);
    };
    const check = () => { const el = findVisible(selector); if (el) finish(el); };
    const onAbort = () => finish(null);
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    const pollId = window.setInterval(check, 90);
    const timerId = window.setTimeout(() => finish(null), timeoutMs);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

const formatDescription = (s: GuidedTourStep) =>
  `${s.roleTag ? `<div class="saha-tour-role-tag">${s.roleTag}</div>` : ""}<div>${s.description}</div>${s.hint ? `<span class="saha-tour-hint">${s.hint}</span>` : ""}`;

/**
 * Orchestrates interactive cross-screen & cross-role `driver.js` tours with
 * AbortController cancellation, ESC handling, and async DOM settling.
 */
export function TourProvider({ navigator, children }: { navigator: TourNavigator; children: React.ReactNode }) {
  const { user, login } = useAuth();
  const { workspace } = useBrand();
  const [isTourActive, setIsTourActive] = useState(false);

  const driverRef = useRef<Driver | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const activeModeRef = useRef<TourMode | null>(null);
  const busyRef = useRef(false);
  const refs = useRef({ navigator, user, login, workspace });
  refs.current = { navigator, user, login, workspace };

  const clearStepCleanup = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, []);

  const stopTour = useCallback(() => {
    if (activeModeRef.current) {
      markTourSeen(activeModeRef.current);
      activeModeRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    clearStepCleanup();
    busyRef.current = false;
    const inst = driverRef.current;
    driverRef.current = null;
    if (inst?.isActive()) inst.destroy();
    setIsTourActive(false);
  }, [clearStepCleanup]);

  const ensureDemoRole = useCallback(async (email: string) => {
    if (refs.current.user?.email === email) return;
    await refs.current.login(email, "123456");
    await new Promise((r) => window.setTimeout(r, 70));
  }, []);

  const startTour = useCallback((requestedMode?: TourMode) => {
    stopTour();
    const { workspace: ws } = refs.current;
    const mode: TourMode = requestedMode ?? (ws.is_demo_mode ? "demo" : "fresh");
    const steps = mode === "demo" ? buildDemoTourSteps(ws.brand_name) : buildFreshTourSteps(ws.brand_name);
    if (!steps.length) return;

    const controller = new AbortController();
    abortRef.current = controller;
    activeModeRef.current = mode;
    markTourSeen(mode);
    setIsTourActive(true);

    const drv = driver({
      animate: true,
      smoothScroll: true,
      allowClose: true,
      allowKeyboardControl: true,
      overlayClickBehavior: "none",
      overlayColor: readCssVar("--color-tour-overlay"),
      overlayOpacity: 0.56,
      stagePadding: 10,
      stageRadius: 12,
      popoverOffset: 14,
      popoverClass: "saha-tour-popover",
      closeBtnLabel: "Turu kapat",
      onDestroyed: () => {
        if (driverRef.current !== drv) return;
        abortRef.current?.abort();
        abortRef.current = null;
        clearStepCleanup();
        busyRef.current = false;
        driverRef.current = null;
        setIsTourActive(false);
      },
    });
    driverRef.current = drv;

    const onEscape = (e: KeyboardEvent) => { if (e.key === "Escape") stopTour(); };
    window.addEventListener("keydown", onEscape);
    controller.signal.addEventListener("abort", () => window.removeEventListener("keydown", onEscape));

    let activeIdx = 0;

    const finishTour = async () => {
      stopTour();
      if (mode === "demo" && refs.current.user?.email !== "mudur@qsr.local") {
        try {
          await refs.current.login("mudur@qsr.local", "123456");
          window.setTimeout(() => {
            refs.current.navigator.setActiveTab("issues");
            refs.current.navigator.selectOverviewCategory("Siparis_Dogrulugu_Eksik");
          }, 70);
        } catch { /* ignore if offline */ }
      }
    };

    const showStep = async (index: number) => {
      if (controller.signal.aborted || busyRef.current) return;
      if (index < 0 || index >= steps.length) return void finishTour();

      busyRef.current = true;
      clearStepCleanup();
      activeIdx = index;
      const step = steps[index];
      const isFirst = index === 0;
      const isLast = index === steps.length - 1;

      try {
        await step.beforeEnter?.({ navigator: refs.current.navigator, ensureDemoRole });
        if (controller.signal.aborted) return;

        let targetEl: HTMLElement | null = null;
        if (step.selector) {
          targetEl = await waitForElement(step.selector, 4500, controller.signal);
          if (controller.signal.aborted) return;
          if (targetEl) {
            const isTall = targetEl.getBoundingClientRect().height > window.innerHeight * 0.62;
            targetEl.scrollIntoView({ behavior: "smooth", block: isTall ? "start" : "nearest", inline: "nearest" });
            if (!(await sleep(180, controller.signal))) return;
          }
        }
        if (controller.signal.aborted || driverRef.current !== drv) return;

        const driveStep: DriveStep = {
          element: targetEl ?? undefined,
          disableActiveInteraction: false,
          scrollIntoView: false,
          popover: {
            title: step.title,
            description: formatDescription(step),
            side: targetEl ? (step.side ?? "bottom") : undefined,
            align: targetEl ? (step.align ?? "center") : undefined,
            showProgress: true,
            progressText: `Adım ${index + 1} / ${steps.length}`,
            showButtons: isFirst ? ["next", "close"] : ["previous", "next", "close"],
            prevBtnText: "Geri",
            nextBtnText: step.nextBtnText ?? (isLast ? "Bitir" : "İleri"),
            onNextClick: () => (isLast ? void finishTour() : void showStep(activeIdx + 1)),
            onPrevClick: () => activeIdx > 0 && void showStep(activeIdx - 1),
            onCloseClick: () => stopTour(),
            onPopoverRender: (popover) => {
              const existing = popover.footerButtons.querySelector(".saha-tour-skip-btn");
              if (isLast) return void existing?.remove();
              if (!existing) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "saha-tour-skip-btn";
                btn.textContent = "Turu Atla";
                btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); stopTour(); });
                popover.footerButtons.prepend(btn);
              }
            },
          },
          onHighlighted: (el) => {
            if (!el || !step.interactiveAdvanceSelector || isLast) return;
            const trigger = el.querySelector<HTMLElement>(step.interactiveAdvanceSelector);
            if (!trigger) return;
            const onClick = () => {
              clearStepCleanup();
              window.setTimeout(() => { if (!controller.signal.aborted && activeIdx === index) void showStep(index + 1); }, 140);
            };
            trigger.addEventListener("click", onClick);
            cleanupRef.current = () => trigger.removeEventListener("click", onClick);
          },
        };
        drv.highlight(driveStep);
      } finally {
        busyRef.current = false;
      }
    };

    void showStep(0);
  }, [clearStepCleanup, ensureDemoRole, stopTour]);

  useEffect(() => {
    if (!user) return;
    let pending: TourMode | null = null;
    try {
      const raw = localStorage.getItem(PENDING_TOUR_KEY);
      if (raw === "demo" || raw === "fresh") pending = raw;
    } catch {
      pending = null;
    }
    if (!pending) return;
    const modeToStart = pending;
    const timer = window.setTimeout(() => {
      try {
        localStorage.removeItem(PENDING_TOUR_KEY);
      } catch {
        /* ignore storage errors */
      }
      startTour(modeToStart);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [user?.id, startTour]);

  useEffect(() => stopTour, [stopTour]);

  return <TourContext.Provider value={{ isTourActive, startTour, stopTour }}>{children}</TourContext.Provider>;
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within TourProvider");
  return ctx;
}
