import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef, useState } from "react";

const INK = "#2b2d36";
const MID = "#6d7080";
const PALE = "#ebe7de";
const AMBER = "#d9932f";
const WHITE = "#fff";
const HEART = "#e11d48";
const BLUSH = "#f472b6";

const PIXEL_OWL_CSS = `
.po{border:0;background:none;padding:0;cursor:pointer;line-height:0;transition:translate 2s steps(12)}
.po:focus-visible{outline:2px solid ${AMBER};border-radius:10px}
.po svg{overflow:visible;shape-rendering:crispEdges}
.po .bob{animation:po-bob 1.6s steps(1) infinite}
.po.walk .all{animation:po-hop .33s steps(2) infinite}
.po.startle .all{animation:po-jump .6s steps(4)}
.po.petted .all{animation:po-purr .45s steps(2) infinite}
.po .z{opacity:0;animation:po-z 2.4s steps(8) infinite}
.po .heart{opacity:0;animation:po-heart 1.35s steps(7) infinite}
@keyframes po-bob{50%{transform:translateY(.5px)}}
@keyframes po-hop{50%{transform:translateY(-1.5px)}}
@keyframes po-jump{50%{transform:translateY(-4px)}}
@keyframes po-purr{50%{transform:translateY(-.8px)}}
@keyframes po-z{20%{opacity:1}100%{opacity:0;transform:translate(3px,-6px)}}
@keyframes po-heart{15%{opacity:1;transform:translateY(-1px)}100%{opacity:0;transform:translate(1px,-8px)}}
@media (prefers-reduced-motion:reduce){.po,.po *{animation:none!important;transition:none!important}.po .z,.po .heart{opacity:1}}
`;

type RectCoords = [number, number, number, number];

const R = ([x, y, w, h]: RectCoords, c: string, key?: string | number) => (
  <rect key={key ?? `${x}-${y}-${w}-${h}-${c}`} x={x} y={y} width={w} height={h} fill={c} />
);

const both = (r: RectCoords, c: string, prefix: string) => [
  R(r, c, `${prefix}-l`),
  R([24 - r[0] - r[2], r[1], r[2], r[3]], c, `${prefix}-r`),
];

/** 5×4 crisp pixel heart rendered at (ox, oy). */
const PixelHeart = ({ ox, oy, delay, id }: { ox: number; oy: number; delay: string; id: string }) => (
  <g className="heart" style={{ animationDelay: delay }} transform={`translate(${ox} ${oy})`}>
    {R([0, 0, 2, 1], HEART, `${id}-1`)}
    {R([3, 0, 2, 1], HEART, `${id}-2`)}
    {R([0, 1, 5, 1], HEART, `${id}-3`)}
    {R([1, 2, 3, 1], HEART, `${id}-4`)}
    {R([2, 3, 1, 1], HEART, `${id}-5`)}
  </g>
);

export interface PixelOwlProps {
  size?: number;
  walkRange?: number;
  thinking?: boolean;
  isOpen?: boolean;
  activeTab?: string;
  sleepAfter?: number;
  onOpen?: () => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

/**
 * Pixel-art owl mascot ("Puhu") with amber square spectacles:
 * - Tracks mouse cursor pixel-by-pixel while awake
 * - Gentle mouse stroking over Puhu (without clicking) makes him blush, smile, and float pixel hearts
 * - Hops left & right across the sidebar when idle & awake
 * - Turns its head 180° back and forth while thinking
 * - Falls asleep with pixel `z` particles after inactivity; wakes on tab change
 * - Startles with spread wings & hop then smiles when clicked while sleeping
 */
export function PixelOwl({
  size = 96,
  walkRange = 40,
  thinking = false,
  isOpen = false,
  activeTab,
  sleepAfter = 20_000,
  onOpen,
  buttonRef,
}: PixelOwlProps) {
  const localRef = useRef<HTMLButtonElement | null>(null);
  const idleRef = useRef<number | undefined>(undefined);
  const petTimeoutRef = useRef<number | undefined>(undefined);
  const petDistRef = useRef(0);
  const petFlipsRef = useRef(0);
  const petLastDirRef = useRef(0);
  const petWindowRef = useRef(0);
  const lastPetPosRef = useRef<{ x: number; y: number } | null>(null);
  const timersRef = useRef<number[]>([]);

  const [mood, setMood] = useState<"awake" | "sleep" | "startle" | "happy" | "petted">("awake");
  const [eye, setEye] = useState<[number, number]>([0, 0]);
  const [blink, setBlink] = useState(false);
  const [twitch, setTwitch] = useState(false);
  const [turned, setTurned] = useState(false);
  const [x, setX] = useState(0);
  const [walking, setWalking] = useState(false);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const resetSleep = () => {
    if (idleRef.current) window.clearTimeout(idleRef.current);
    idleRef.current = window.setTimeout(() => setMood("sleep"), sleepAfter);
  };

  // Wake up on tab change
  useEffect(() => {
    if (activeTab === undefined) return;
    setMood("awake");
    resetSleep();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Pause walking and keep awake while chat bubble is open
  useEffect(() => {
    if (isOpen) {
      if (idleRef.current) window.clearTimeout(idleRef.current);
      setWalking(false);
      setX(0);
    } else {
      resetSleep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Cursor eye tracking + natural blinking + occasional ear-tuft twitch + visibility wake-up
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = localRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const snap = (v: number) => (Math.abs(v) < 30 ? 0 : Math.sign(v));
      setEye([snap(dx), snap(dy)]);
    };

    const onVisibility = () => {
      if (!document.hidden) {
        setMood("awake");
        resetSleep();
      }
    };

    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    const blinkInterval = window.setInterval(() => {
      setBlink(true);
      later(() => setBlink(false), 140);
    }, 4200);

    const twitchInterval = window.setInterval(() => {
      setTwitch(true);
      later(() => setTwitch(false), 260);
    }, 7800);

    resetSleep();

    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(blinkInterval);
      window.clearInterval(twitchInterval);
      if (idleRef.current) window.clearTimeout(idleRef.current);
      if (petTimeoutRef.current) window.clearTimeout(petTimeoutRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepAfter]);

  // Thinking animation: classic owl 180-degree head turn
  useEffect(() => {
    if (!thinking) {
      setTurned(false);
      return;
    }
    setMood("awake");
    const t = window.setInterval(() => setTurned((v) => !v), 700);
    return () => window.clearInterval(t);
  }, [thinking]);

  // Playful periodic hopping walk across the sidebar when awake & not being petted
  useEffect(() => {
    if (!walkRange || isOpen) {
      setX(0);
      setWalking(false);
      return;
    }
    if (mood !== "awake" || thinking) {
      setWalking(false);
      return;
    }
    let stopTimer: number | undefined;
    const goInterval = window.setInterval(() => {
      setX((prev) => (prev > 0 ? -walkRange : walkRange));
      setWalking(true);
      stopTimer = window.setTimeout(() => setWalking(false), 2000);
    }, 9000);
    return () => {
      window.clearInterval(goInterval);
      if (stopTimer) window.clearTimeout(stopTimer);
    };
  }, [mood, thinking, walkRange, isOpen]);

  // Real petting detection: requires back-and-forth rubbing (at least 2 horizontal reversals)
  const handlePointerMoveOnOwl = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (mood === "sleep" || mood === "startle" || thinking) return;
    const now = Date.now();
    const prev = lastPetPosRef.current;
    lastPetPosRef.current = { x: e.clientX, y: e.clientY };
    if (!prev) {
      petWindowRef.current = now;
      return;
    }

    // Reset stroke counter if the pointer paused for > 1.1s
    if (now - petWindowRef.current > 1100) {
      petDistRef.current = 0;
      petFlipsRef.current = 0;
      petLastDirRef.current = 0;
      petWindowRef.current = now;
    }

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    petDistRef.current += Math.hypot(dx, dy);

    if (Math.abs(dx) >= 3) {
      const dir = Math.sign(dx);
      if (petLastDirRef.current !== 0 && dir !== petLastDirRef.current) {
        petFlipsRef.current += 1;
      }
      petLastDirRef.current = dir;
    }

    if (petFlipsRef.current >= 2 && petDistRef.current >= 48) {
      petDistRef.current = 0;
      petFlipsRef.current = 0;
      petWindowRef.current = now;
      setMood("petted");
      setWalking(false);
      resetSleep();
      if (petTimeoutRef.current) window.clearTimeout(petTimeoutRef.current);
      petTimeoutRef.current = window.setTimeout(() => {
        setMood((curr) => (curr === "petted" ? "awake" : curr));
      }, 1500);
    }
  };

  const handlePointerLeave = () => {
    lastPetPosRef.current = null;
    petDistRef.current = 0;
    petFlipsRef.current = 0;
    petLastDirRef.current = 0;
  };

  const handleClick = () => {
    if (petTimeoutRef.current) window.clearTimeout(petTimeoutRef.current);
    if (mood === "sleep") {
      setMood("startle");
      later(() => setMood("happy"), 620);
      later(() => {
        setMood("awake");
        onOpen?.();
        resetSleep();
      }, 1250);
    } else {
      setMood("happy");
      later(() => setMood("awake"), 500);
      onOpen?.();
      resetSleep();
    }
  };

  const state = thinking ? "think" : walking ? "walk" : mood;

  const renderEyes = (left: number) => {
    if (state === "sleep" || blink) return R([left + 1, 9, 3, 1], INK, `eye-shut-${left}`);
    if (state === "happy" || state === "petted") {
      return (
        <g key={`eye-happy-${left}`}>
          {R([left + 2, 8, 1, 1], INK, `eh1-${left}`)}
          {R([left + 1, 9, 1, 1], INK, `eh2-${left}`)}
          {R([left + 3, 9, 1, 1], INK, `eh3-${left}`)}
        </g>
      );
    }
    if (state === "startle") return R([left + 2, 9, 1, 1], INK, `eye-st-${left}`);
    return (
      <g key={`eye-open-${left}`}>
        {R([left + 1 + eye[0], 8 + eye[1], 3, 3], INK, `ep-${left}`)}
        {R([left + 2 + eye[0], 8 + eye[1], 1, 1], WHITE, `eg-${left}`)}
      </g>
    );
  };

  return (
    <button
      ref={(el) => {
        localRef.current = el;
        buttonRef?.(el);
      }}
      type="button"
      className={`po ${state}`}
      style={{ translate: `${x}px 0` }}
      onClick={handleClick}
      onPointerMove={handlePointerMoveOnOwl}
      onPointerLeave={handlePointerLeave}
      title="Puhu — tıkla sor veya sev"
      aria-label="Puhu asistanını aç"
    >
      <style>{PIXEL_OWL_CSS}</style>
      <svg width={size} height={size} viewBox="0 0 24 24">
        <g className="all">
          {/* Ear tufts with subtle occasional twitch */}
          <g transform={twitch && state === "awake" ? "translate(0 -0.6)" : undefined}>
            {both([3, 1, 2, 4], INK, "tuft1")}
            {both([5, 3, 2, 2], INK, "tuft2")}
          </g>

          <g className="bob">
            {R([5, 13, 14, 7], INK, "body1")}
            {R([6, 20, 12, 1], INK, "body2")}
            {R([8, 14, 8, 6], PALE, "belly")}
            {(
              [
                [9, 15],
                [13, 15],
                [11, 17],
                [9, 18],
                [13, 18],
              ] as [number, number][]
            ).map(([a, b], idx) => R([a, b, 2, 1], MID, `feath-${idx}`))}
          </g>

          {state === "startle"
            ? both([0, 8, 4, 6], MID, "wing-open")
            : state === "petted"
              ? both([2, 12, 3, 6], MID, "wing-happy")
              : both([3, 13, 3, 6], MID, "wing-rest")}

          {both([8, 21, 3, 1], AMBER, "feet")}
          {R([4, 4, 16, 10], INK, "head1")}
          {R([3, 5, 18, 8], INK, "head2")}

          {turned ? (
            (
              [
                [8, 6],
                [14, 6],
                [11, 8],
                [7, 10],
                [15, 10],
              ] as [number, number][]
            ).map(([a, b], idx) => R([a, b, 2, 1], MID, `back-${idx}`))
          ) : (
            <>
              {both([5, 6, 5, 7], AMBER, "spec1")}
              {both([4, 7, 7, 5], AMBER, "spec2")}
              {both([5, 7, 5, 5], PALE, "lens")}
              {R([11, 8, 2, 1], AMBER, "bridge")}
              {renderEyes(5)}
              {renderEyes(14)}
              {state === "petted" && both([4, 11, 2, 1], BLUSH, "blush")}
              {R([11, 11, 2, 2], AMBER, "beak1")}
              {R([11, 13, 2, 1], INK, "beak2")}
            </>
          )}
        </g>

        {/* Pixel floating hearts when petted */}
        {state === "petted" && (
          <>
            <PixelHeart ox={1} oy={-3} delay="0s" id="h1" />
            <PixelHeart ox={17} oy={-4} delay="0.45s" id="h2" />
            <PixelHeart ox={10} oy={-6} delay="0.85s" id="h3" />
          </>
        )}

        {/* Pixel floating z's when sleeping */}
        {state === "sleep" &&
          [0, 1, 2].map((i) => (
            <g
              key={`z-${i}`}
              className="z"
              style={{ animationDelay: `${i * 0.8}s` }}
              transform={`translate(${i} ${-i})`}
            >
              {R([20, 1, 3, 1], MID, `z1-${i}`)}
              {R([21, 2, 1, 1], MID, `z2-${i}`)}
              {R([20, 3, 3, 1], MID, `z3-${i}`)}
            </g>
          ))}
      </svg>
    </button>
  );
}
