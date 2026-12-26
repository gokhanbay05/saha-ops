import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle,
  Maximize02,
  Minimize02,
  Target04,
  XClose,
} from "@untitledui/icons";
import type { MapBranchPoint, TableBranchRow } from "../../types/api";
import { useTheme } from "../../context/ThemeContext";
import { BranchMapDrawer } from "./BranchMapDrawer";

interface BranchMapProps {
  branches: MapBranchPoint[];
  tableRows?: TableBranchRow[];
  selectedBranchId: number | null;
  issueLabel: string;
  height?: number;
  onSelectBranch: (branchId: number | null) => void;
  onOpenDiagnosis: (branchId: number, categoryOverride?: string) => void;
}

const MAPTILER_KEY = (import.meta.env.VITE_MAPTILER_KEY as string | undefined)?.trim();

const OSM_FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap",
    },
  },
  layers: [{ id: "osm-layer", type: "raster", source: "osm", minzoom: 0, maxzoom: 19 }],
};

const getStyleSpec = (theme: "light" | "dark"): string | StyleSpecification =>
  MAPTILER_KEY && MAPTILER_KEY !== "your_maptiler_key_here"
    ? `https://api.maptiler.com/maps/${theme === "dark" ? "streets-v2-dark" : "streets-v2"}/style.json?key=${MAPTILER_KEY}`
    : OSM_FALLBACK_STYLE;

const markerColor = (status: MapBranchPoint["status"], isDark: boolean): string =>
  status === "anomaly"
    ? isDark
      ? "#f97066"
      : "#d92d20"
    : status === "chronic_region"
      ? isDark
        ? "#f7b23b"
        : "#dc6803"
      : isDark
        ? "#47cd89"
        : "#079455";

/** Builds inner HTML for compact dot+hover pill or expanded full pill markers. */
function buildMarkerHtml(
  b: MapBranchPoint,
  {
    compact,
    isSelected,
    color,
    brand,
    isDark,
  }: { compact: boolean; isSelected: boolean; color: string; brand: string; isDark: boolean },
): string {
  const bg = isDark ? "rgba(23,23,23,0.96)" : "#ffffff";
  const fg = isDark ? "#fafafa" : "#171717";
  const bdr = isDark ? "rgba(255,255,255,0.14)" : "#e5e5e5";
  const shadow = isDark ? "rgba(0,0,0,0.48)" : "rgba(10,13,18,0.18)";
  const rate = `%${b.issue_rate_pct.toFixed(1)} (${b.issue_neg_count})`;

  if (compact) {
    const sz = isSelected ? 20 : 15;
    const ring = isSelected ? `,0 0 0 3px ${brand}66` : "";
    return `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
      <div data-role="hover-badge" style="position:absolute;bottom:calc(100% + 8px);left:50%;transform:translate(-50%,4px) scale(0.96);opacity:0;pointer-events:none;display:inline-flex;align-items:center;gap:5px;background:${bg};border:1px solid ${bdr};border-radius:9999px;padding:4px 10px 4px 7px;box-shadow:0 8px 20px ${shadow};white-space:nowrap;font-size:11px;font-weight:600;color:${fg};transition:opacity 140ms ease,transform 160ms cubic-bezier(0.16,1,0.3,1);">
        <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span><span>${b.short_name}</span><span style="color:${color};font-variant-numeric:tabular-nums;">${rate}</span>
      </div>
      <div data-role="dot" style="width:${sz}px;height:${sz}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 10px ${shadow}${ring};transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);"></div>
    </div>`;
  }

  return `<div data-role="pill" style="display:inline-flex;align-items:center;gap:6px;background:${bg};border:1.5px solid ${isSelected ? brand : bdr};border-radius:9999px;padding:4px 10px 4px 7px;box-shadow:0 6px 16px ${shadow};white-space:nowrap;font-size:11.5px;font-weight:600;color:${fg};transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);">
    <span style="width:8px;height:8px;border-radius:9999px;background:${color};flex-shrink:0;"></span><span>${b.short_name}</span><span style="color:${color};font-variant-numeric:tabular-nums;">${rate}</span>
  </div>`;
}

export function BranchMap({
  branches,
  tableRows = [],
  selectedBranchId,
  issueLabel,
  height = 400,
  onSelectBranch,
  onOpenDiagnosis,
}: BranchMapProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const branchesRef = useRef(branches);
  branchesRef.current = branches;
  const onSelectRef = useRef(onSelectBranch);
  onSelectRef.current = onSelectBranch;

  const fittedOnceRef = useRef(false);
  const fallbackAppliedRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [modalBranchId, setModalBranchId] = useState<number | null>(null);

  const modalBranch = branches.find((b) => b.branch_id === modalBranchId) ?? null;
  const modalTableRow = tableRows.find((r) => r.branch_id === modalBranchId) ?? null;

  function fitAllBranches(map: maplibregl.Map, list: MapBranchPoint[], animate = true) {
    if (!list.length) return;
    if (list.length === 1) {
      map.flyTo({ center: [list[0].lng, list[0].lat], zoom: 13.6, duration: animate ? 450 : 0 });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    list.forEach((b) => bounds.extend([b.lng, b.lat]));
    map.fitBounds(bounds, { padding: 54, maxZoom: 13.6, duration: animate ? 520 : 0 });
  }

  // Initialize MapLibre and recreate cleanly when light/dark theme changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    fallbackAppliedRef.current = false;
    fittedOnceRef.current = false;
    setMapReady(false);

    const map = new maplibregl.Map({
      container: el,
      style: getStyleSpec(theme),
      center: [32.815, 39.904],
      zoom: 11.4,
      pitchWithRotate: false,
      dragRotate: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-left");
    map.on("load", () => {
      map.resize();
      setMapReady(true);
      if (!fittedOnceRef.current && branchesRef.current.length) {
        fitAllBranches(map, branchesRef.current, false);
        fittedOnceRef.current = true;
      }
    });
    map.on("error", (evt) => {
      const status = (evt?.error as { status?: number } | undefined)?.status;
      if (!fallbackAppliedRef.current && (status === 401 || status === 403 || status === 404)) {
        fallbackAppliedRef.current = true;
        map.setStyle(OSM_FALLBACK_STYLE);
      }
    });
    map.on("click", () => onSelectRef.current(null));

    // Initial rAF resize + debounced ResizeObserver prevents WebGL white flashes during sidebar transitions
    const initRaf = requestAnimationFrame(() => map.resize());
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        map.resize();
        map.triggerRepaint();
      }, 180);
    });
    ro.observe(el);
    mapRef.current = map;
    return () => {
      cancelAnimationFrame(initRaf);
      if (resizeTimer) clearTimeout(resizeTimer);
      ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [theme]);

  const closeExpanded = () => {
    setExpanded(false);
    setModalBranchId(null);
  };
  const overlayBtnCls =
    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary/92 px-3 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary backdrop-blur-md transition duration-100 ease-linear hover:bg-primary_hover";

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const raf = requestAnimationFrame(() => map.resize());
    const t = setTimeout(() => {
      map.resize();
      if (!modalBranchId && branchesRef.current.length) fitAllBranches(map, branchesRef.current, true);
    }, 200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [expanded, modalBranchId]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeExpanded();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  // Render branch markers — keep root element free of `position: relative` to prevent drift
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (!branches.length) return;

    const brand = isDark ? "#ffffff" : "#171717";
    const compact = branches.length > 6 && !expanded;
    branches.forEach((b) => {
      const color = markerColor(b.status, isDark);
      const isSelected = selectedBranchId === b.branch_id || modalBranchId === b.branch_id;
      const baseZ = isSelected ? "30" : b.status === "anomaly" ? "20" : "10";
      const el = document.createElement("button");
      el.type = "button";
      el.style.cssText = "cursor:pointer;border:none;background:transparent;padding:0;";
      el.innerHTML = buildMarkerHtml(b, { compact, isSelected, color, brand, isDark });

      const targetEl = el.querySelector(compact ? '[data-role="dot"]' : '[data-role="pill"]') as HTMLElement | null;
      const hoverEl = el.querySelector('[data-role="hover-badge"]') as HTMLElement | null;
      const marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([b.lng, b.lat]).addTo(map);
      const root = marker.getElement();
      root.style.zIndex = baseZ;

      el.addEventListener("mouseenter", () => {
        root.style.zIndex = "60";
        if (targetEl) targetEl.style.transform = compact ? "scale(1.24)" : "scale(1.07)";
        if (hoverEl) {
          hoverEl.style.opacity = "1";
          hoverEl.style.transform = "translate(-50%, 0) scale(1)";
        }
      });
      el.addEventListener("mouseleave", () => {
        root.style.zIndex = baseZ;
        if (targetEl) targetEl.style.transform = "scale(1)";
        if (hoverEl) {
          hoverEl.style.opacity = "0";
          hoverEl.style.transform = "translate(-50%, 4px) scale(0.96)";
        }
      });
      el.addEventListener("click", (evt) => {
        evt.stopPropagation();
        onSelectRef.current(b.branch_id);
        setModalBranchId(b.branch_id);
        setExpanded(true);
        map.flyTo({ center: [b.lng, b.lat], zoom: 14.3, duration: 600, essential: true });
      });
      markersRef.current.push(marker);
    });

    if (mapReady && !fittedOnceRef.current) {
      fitAllBranches(map, branches, false);
      fittedOnceRef.current = true;
    }
  }, [branches, selectedBranchId, modalBranchId, mapReady, expanded, isDark]);

  // Lock background page scroll while fullscreen map is open
  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [expanded]);

  return (
    <div className="space-y-2.5">
      {expanded && (
        <div
          className="fixed inset-0 z-[140] !m-0 bg-black/45 animate-in fade-in duration-150"
          onClick={closeExpanded}
        />
      )}
      {expanded && <div style={{ height }} className="w-full rounded-2xl bg-secondary" />}

      <div
        style={expanded ? undefined : { height }}
        onClick={(e) => {
          if (expanded) e.stopPropagation();
        }}
        className={
          expanded
            ? "fixed inset-4 z-[150] !m-0 flex h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl bg-secondary shadow-2xl ring-1 ring-primary animate-in fade-in zoom-in-95 duration-200 sm:inset-8 sm:h-[calc(100dvh-4rem)]"
            : "relative flex w-full flex-col overflow-hidden rounded-2xl bg-secondary ring-1 ring-secondary"
        }
      >
        <div ref={containerRef} className="min-h-0 h-full w-full flex-1 bg-secondary" />

        <div className="absolute left-3 top-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectBranch(null);
              setModalBranchId(null);
              if (mapRef.current) fitAllBranches(mapRef.current, branches, true);
            }}
            className={overlayBtnCls}
          >
            <Target04 className="size-3.5 text-fg-quaternary" />
            Tüm Bölge ({branches.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (expanded) setModalBranchId(null);
              setExpanded((v) => !v);
            }}
            className={overlayBtnCls}
          >
            {expanded ? <Minimize02 className="size-3.5 text-fg-quaternary" /> : <Maximize02 className="size-3.5 text-fg-quaternary" />}
            {expanded ? "Küçült" : "Büyüt"}
          </button>
        </div>

        {expanded && (
          <button type="button" onClick={closeExpanded} aria-label="Haritayı kapat" className={`absolute right-3 top-3 z-30 ${overlayBtnCls}`}>
            <XClose className="size-3.5 text-fg-quaternary" />
            Kapat
          </button>
        )}

        {expanded && modalBranch && (
          <BranchMapDrawer
            branch={modalBranch}
            tableRow={modalTableRow}
            issueLabel={issueLabel}
            onCloseDrawer={() => setModalBranchId(null)}
            onOpenDiagnosis={(branchId, catKey) => {
              closeExpanded();
              onOpenDiagnosis(branchId, catKey);
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-tertiary">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5"><AlertOctagon className="size-3.5 shrink-0 text-fg-error-primary" />Anomali</span>
          <span className="inline-flex items-center gap-1.5"><AlertCircle className="size-3.5 shrink-0 text-fg-warning-primary" />Kronik</span>
          <span className="inline-flex items-center gap-1.5"><CheckCircle className="size-3.5 shrink-0 text-fg-success-primary" />Normal</span>
        </div>
        <span className="text-xs text-quaternary">Detaylı şube kartı için bir noktaya tıklayın</span>
      </div>
    </div>
  );
}
