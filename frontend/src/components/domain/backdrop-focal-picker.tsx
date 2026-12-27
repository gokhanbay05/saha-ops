import type { PointerEvent } from "react";
import { useRef } from "react";

interface BackdropFocalPickerProps {
  imageUrl: string;
  position: string;
  disabled?: boolean;
  onChange: (nextPosition: string) => void;
}

function parsePosition(pos: string): { x: number; y: number } {
  const match = pos.trim().match(/^(\d{1,3})%\s+(\d{1,3})%$/);
  if (!match) return { x: 50, y: 50 };
  return {
    x: Math.max(0, Math.min(100, Number(match[1]))),
    y: Math.max(0, Math.min(100, Number(match[2]))),
  };
}

/**
 * Interactive click-or-drag focal point selector for the frosted glass sidebar backdrop.
 * Lets users position the subject (e.g. product photo) directly inside the left sidebar area.
 */
export function BackdropFocalPicker({
  imageUrl,
  position,
  disabled = false,
  onChange,
}: BackdropFocalPickerProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const { x, y } = parsePosition(position);

  function updateFromPointer(e: PointerEvent<HTMLDivElement>) {
    if (disabled || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    onChange(`${nx}% ${ny}%`);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-tertiary">Odak noktası (tıklayıp sürükleyin)</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-quaternary">
            {x}% · {y}%
          </span>
          {(x !== 50 || y !== 50) && !disabled && (
            <button
              type="button"
              onClick={() => onChange("50% 50%")}
              className="cursor-pointer text-[11px] font-medium text-secondary underline underline-offset-2 hover:text-primary"
            >
              Ortala
            </button>
          )}
        </div>
      </div>

      <div
        ref={boxRef}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateFromPointer(e);
        }}
        className="relative h-24 w-full cursor-crosshair overflow-hidden rounded-xl ring-1 ring-secondary select-none"
      >
        <img
          src={imageUrl}
          alt="Arka plan odak seçimi"
          draggable={false}
          className="size-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-black/15" />
        {/* Rule-of-thirds hairline guides */}
        <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/25" />
        <div className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/25" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/25" />
        {/* Focal crosshair dot */}
        <div
          style={{ left: `${x}%`, top: `${y}%` }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
        >
          <span className="flex size-5 items-center justify-center rounded-full border-2 border-white bg-black/55 shadow-md">
            <span className="size-1.5 rounded-full bg-white" />
          </span>
        </div>
      </div>
    </div>
  );
}
