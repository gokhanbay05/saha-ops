import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, XClose, ZoomIn } from "@untitledui/icons";
import type { MapBranchPoint } from "../../types/api";

interface BranchClusterCardProps {
  branches: MapBranchPoint[];
  issueLabel: string;
  expanded: boolean;
  canZoomIn: boolean;
  onZoomIn: () => void;
  onSelectBranch: (branch: MapBranchPoint) => void;
  onClose: () => void;
}

const PAGE_SIZE = 5;

function statusDotClass(status: MapBranchPoint["status"]): string {
  if (status === "anomaly") return "bg-[var(--chart-status-critical)]";
  if (status === "chronic_region") return "bg-[var(--chart-status-warning)]";
  return "bg-[var(--chart-status-normal)]";
}

function statusTextClass(status: MapBranchPoint["status"]): string {
  if (status === "anomaly") return "text-[var(--chart-status-critical)]";
  if (status === "chronic_region") return "text-[var(--chart-status-warning)]";
  return "text-[var(--chart-status-normal)]";
}

/**
 * Compact, scrollable cluster breakdown card displayed when clicking a map cluster.
 * Branches are sorted by severity (highest complaint rate first) and rendered in
 * progressive 5-row chunks on scroll so large clusters (50+ branches) stay fast and bounded.
 */
export function BranchClusterCard({
  branches,
  issueLabel,
  expanded,
  canZoomIn,
  onZoomIn,
  onSelectBranch,
  onClose,
}: BranchClusterCardProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const listRef = useRef<HTMLDivElement | null>(null);

  const sorted = useMemo(
    () => [...branches].sort((a, b) => b.issue_rate_pct - a.issue_rate_pct),
    [branches],
  );

  // Reset pagination whenever a different cluster is opened
  const clusterKey = useMemo(() => sorted.map((b) => b.branch_id).join(","), [sorted]);
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [clusterKey]);

  const counts = useMemo(() => {
    let anomaly = 0;
    let chronic = 0;
    let normal = 0;
    for (const b of sorted) {
      if (b.status === "anomaly") anomaly += 1;
      else if (b.status === "chronic_region") chronic += 1;
      else normal += 1;
    }
    return { anomaly, chronic, normal };
  }, [sorted]);

  const visibleBranches = sorted.slice(0, visibleCount);
  const remaining = Math.max(0, sorted.length - visibleCount);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el || remaining === 0) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 28) {
      setVisibleCount((prev) => Math.min(sorted.length, prev + PAGE_SIZE));
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute right-3 z-[80] flex flex-col overflow-hidden rounded-2xl bg-primary/95 shadow-xl ring-1 ring-secondary backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 ${
        expanded ? "top-14 w-80 max-w-[calc(100%-1.5rem)]" : "top-3 w-72 max-w-[calc(100%-1.5rem)]"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-secondary px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-primary tabular-nums">
              {sorted.length} şube bu kümede
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-medium text-tertiary tabular-nums">
            {counts.anomaly > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--chart-status-critical)]">
                <span className="size-1.5 rounded-full bg-[var(--chart-status-critical)]" />
                {counts.anomaly} Anomali
              </span>
            )}
            {counts.chronic > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--chart-status-warning)]">
                <span className="size-1.5 rounded-full bg-[var(--chart-status-warning)]" />
                {counts.chronic} Kronik
              </span>
            )}
            {counts.normal > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--chart-status-normal)]">
                <span className="size-1.5 rounded-full bg-[var(--chart-status-normal)]" />
                {counts.normal} Normal
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {canZoomIn && (
            <button
              type="button"
              onClick={onZoomIn}
              title="Kümeyi haritada yakınlaştır"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-secondary px-2 py-1 text-[11px] font-semibold text-primary ring-1 ring-secondary transition duration-100 hover:bg-primary_hover"
            >
              <ZoomIn className="size-3 text-fg-quaternary" />
              Yakınlaş
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Küme listesini kapat"
            className="cursor-pointer rounded-lg p-1 text-fg-quaternary transition duration-100 hover:bg-primary_hover hover:text-fg-secondary"
          >
            <XClose className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Progressive 5-by-5 scrollable branch list */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className={`visible-thin-scrollbar divide-y divide-secondary/70 overflow-y-auto ${
          expanded ? "max-h-80" : "max-h-56"
        }`}
      >
        {visibleBranches.map((b) => (
          <button
            key={b.branch_id}
            type="button"
            onClick={() => onSelectBranch(b)}
            className="group flex w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition duration-100 hover:bg-primary_hover"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className={`size-2 shrink-0 rounded-full ${statusDotClass(b.status)}`} />
                <span className="truncate text-xs font-semibold text-primary">{b.short_name}</span>
              </div>
              <div className="mt-0.5 truncate pl-3.5 text-[11px] text-quaternary">
                {issueLabel} · {b.issue_neg_count}/{b.total_reviews} yorum
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
              <span className={`text-xs font-semibold ${statusTextClass(b.status)}`}>
                %{b.issue_rate_pct.toFixed(1)}
              </span>
              <ArrowRight className="size-3.5 text-fg-quaternary transition-transform duration-100 group-hover:translate-x-0.5 group-hover:text-fg-secondary" />
            </div>
          </button>
        ))}

        {remaining > 0 && (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(sorted.length, prev + PAGE_SIZE))}
            className="w-full cursor-pointer px-3.5 py-2 text-center text-[11px] font-medium text-tertiary transition duration-100 hover:bg-primary_hover hover:text-primary"
          >
            Kaydırın veya +{Math.min(PAGE_SIZE, remaining)} şube daha yükleyin ({remaining} kaldı)
          </button>
        )}
      </div>
    </div>
  );
}
