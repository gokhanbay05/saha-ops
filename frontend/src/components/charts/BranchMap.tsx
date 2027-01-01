import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import Supercluster from "supercluster";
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
import { getChartTokens, getStatusColor, type ChartTokens } from "../../lib/chartTokens";
import { getFallbackMapStyle, getMapStyleSpec } from "../../lib/mapStyle";
import { BranchClusterCard } from "./BranchClusterCard";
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

interface BranchFeatureProps {
  branch: MapBranchPoint;
}

interface ActiveClusterState {
  clusterId: number;
  lng: number;
  lat: number;
  expansionZoom: number;
  branchIds: number[];
}

function getWorstStatus(list: MapBranchPoint[]): MapBranchPoint["status"] {
  if (list.some((b) => b.status === "anomaly")) return "anomaly";
  if (list.some((b) => b.status === "chronic_region")) return "chronic_region";
  return "normal";
}

/** Builds a clean single-branch pill marker (compact or expanded detail) using CSS tokens. */
function buildBranchPillHtml(
  b: MapBranchPoint,
  {
    expanded,
    isSelected,
    color,
    tokens,
  }: { expanded: boolean; isSelected: boolean; color: string; tokens: ChartTokens },
): string {
  const rate = expanded
    ? `%${b.issue_rate_pct.toFixed(1)} (${b.issue_neg_count})`
    : `%${b.issue_rate_pct.toFixed(1)}`;
  const border = isSelected ? tokens.textPrimary : tokens.border;
  const borderW = isSelected ? "1.5px" : "1px";
  const pad = expanded ? "4px 10px 4px 7px" : "3px 8px 3px 6px";
  const fontSize = expanded ? "11.5px" : "10.5px";
  const dotSize = expanded ? "8px" : "7px";

  return `<div data-role="pill" style="display:inline-flex;align-items:center;gap:5px;background:${tokens.surfacePill};border:${borderW} solid ${border};border-radius:9999px;padding:${pad};box-shadow:0 6px 16px ${tokens.markerShadow};white-space:nowrap;font-size:${fontSize};font-weight:600;color:${tokens.textPrimary};backdrop-filter:blur(8px);transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);">
    <span style="width:${dotSize};height:${dotSize};border-radius:9999px;background:${color};flex-shrink:0;"></span>
    <span>${b.short_name}</span>
    <span style="color:${color};font-variant-numeric:tabular-nums;">${rate}</span>
  </div>`;
}

/**
 * Builds a cluster badge with a fixed 1-line aggregated hover summary (safe for 50+ branches).
 * Clicking opens BranchClusterCard with sorted 5-by-5 progressive scroll and zoom-in action.
 */
function buildClusterMarkerHtml(
  leaves: MapBranchPoint[],
  {
    expanded,
    isActive,
    color,
    tokens,
  }: { expanded: boolean; isActive: boolean; color: string; tokens: ChartTokens },
): string {
  const count = leaves.length;
  const anomalyCount = leaves.filter((b) => b.status === "anomaly").length;
  const chronicCount = leaves.filter((b) => b.status === "chronic_region").length;
  const normalCount = count - anomalyCount - chronicCount;

  const summaryParts: string[] = [`${count} şube`];
  if (anomalyCount > 0) summaryParts.push(`${anomalyCount} Anomali`);
  if (chronicCount > 0) summaryParts.push(`${chronicCount} Kronik`);
  if (anomalyCount === 0 && chronicCount === 0 && normalCount > 0) summaryParts.push(`${normalCount} Normal`);
  const summaryLine = summaryParts.join(" · ");

  const ring = isActive ? `0 0 0 3px ${tokens.haloShadow},` : "";
  const badge = expanded
    ? `<div data-role="cluster" style="display:inline-flex;align-items:center;gap:6px;background:${tokens.surfacePill};border:1.5px solid ${color};border-radius:9999px;padding:3px 10px 3px 4px;box-shadow:${ring}0 6px 18px ${tokens.markerShadow};white-space:nowrap;font-size:11.5px;font-weight:600;color:${tokens.textPrimary};backdrop-filter:blur(8px);transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);">
        <span style="display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 5px;border-radius:9999px;background:${color};color:${tokens.onSolid};font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;">${count}</span>
        <span>şube</span>
      </div>`
    : `<div data-role="cluster" style="display:inline-flex;align-items:center;justify-content:center;min-width:30px;height:30px;padding:0 7px;border-radius:9999px;background:${color};color:${tokens.onSolid};border:2.5px solid ${tokens.onSolid};box-shadow:${ring}0 4px 14px ${tokens.markerShadow};font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);">${count}</div>`;

  return `<div style="position:relative;display:flex;align-items:center;justify-content:center;">
    <div data-role="hover-summary" style="position:absolute;bottom:calc(100% + 8px);left:50%;transform:translate(-50%,4px) scale(0.96);opacity:0;pointer-events:none;display:inline-flex;align-items:center;gap:6px;background:${tokens.surfaceElevated};border:1px solid ${tokens.border};border-radius:9999px;padding:4px 10px;box-shadow:${tokens.tooltipShadow};white-space:nowrap;font-size:11px;font-weight:600;color:${tokens.textPrimary};transition:opacity 140ms ease,transform 160ms cubic-bezier(0.16,1,0.3,1);">
      <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
      <span style="font-variant-numeric:tabular-nums;">${summaryLine}</span>
    </div>
    ${badge}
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
  const [activeCluster, setActiveCluster] = useState<ActiveClusterState | null>(null);
  const [viewport, setViewport] = useState<{
    bbox: [number, number, number, number];
    zoom: number;
  } | null>(null);

  const modalBranch = branches.find((b) => b.branch_id === modalBranchId) ?? null;
  const modalTableRow = tableRows.find((r) => r.branch_id === modalBranchId) ?? null;

  const activeClusterBranches = useMemo(() => {
    if (!activeCluster) return [];
    const byId = new Map(branches.map((b) => [b.branch_id, b]));
    return activeCluster.branchIds
      .map((id) => byId.get(id))
      .filter((b): b is MapBranchPoint => Boolean(b));
  }, [activeCluster, branches]);

  // Build spatial Supercluster index tailored to pill width so visible branch labels never overlap
  const clusterIndex = useMemo(() => {
    const index = new Supercluster<BranchFeatureProps>({
      radius: expanded ? 86 : 68,
      maxZoom: 17,
      minPoints: 2,
    });
    index.load(
      branches.map((b) => ({
        type: "Feature" as const,
        properties: { branch: b },
        geometry: {
          type: "Point" as const,
          coordinates: [b.lng, b.lat],
        },
      })),
    );
    return index;
  }, [branches, expanded]);

  const syncViewport = useCallback((map: maplibregl.Map) => {
    const b = map.getBounds();
    setViewport({
      bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
      zoom: map.getZoom(),
    });
  }, []);

  const fitAllBranches = useCallback(
    (map: maplibregl.Map, list: MapBranchPoint[], animate = true, isExpanded = false) => {
      if (!list.length) return;
      if (list.length === 1) {
        map.flyTo({ center: [list[0].lng, list[0].lat], zoom: 13.6, duration: animate ? 450 : 0 });
        return;
      }
      const bounds = new maplibregl.LngLatBounds();
      list.forEach((b) => bounds.extend([b.lng, b.lat]));
      const padding = isExpanded
        ? { top: 82, bottom: 60, left: 112, right: 112 }
        : { top: 62, bottom: 48, left: 82, right: 82 };
      map.fitBounds(bounds, { padding, maxZoom: 13.6, duration: animate ? 520 : 0 });
    },
    [],
  );

  const openBranchDetail = useCallback((b: MapBranchPoint) => {
    setActiveCluster(null);
    onSelectRef.current(b.branch_id);
    setModalBranchId(b.branch_id);
    setExpanded(true);
    mapRef.current?.flyTo({
      center: [b.lng, b.lat],
      zoom: 14.4,
      duration: 560,
      essential: true,
    });
  }, []);

  // Initialize MapLibre and recreate cleanly when light/dark theme changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    fallbackAppliedRef.current = false;
    fittedOnceRef.current = false;
    setMapReady(false);

    const map = new maplibregl.Map({
      container: el,
      style: getMapStyleSpec(theme),
      center: [32.815, 39.904],
      zoom: 11.4,
      pitchWithRotate: false,
      dragRotate: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-left");

    const onMoveEnd = () => syncViewport(map);
    map.on("moveend", onMoveEnd);
    map.on("zoomend", onMoveEnd);

    map.on("load", () => {
      map.resize();
      setMapReady(true);
      if (!fittedOnceRef.current && branchesRef.current.length) {
        fitAllBranches(map, branchesRef.current, false);
        fittedOnceRef.current = true;
      }
      syncViewport(map);
    });

    map.on("error", (evt) => {
      const status = (evt?.error as { status?: number } | undefined)?.status;
      if (!fallbackAppliedRef.current && (status === 401 || status === 403 || status === 404)) {
        fallbackAppliedRef.current = true;
        map.setStyle(getFallbackMapStyle(theme));
      }
    });

    map.on("click", () => {
      setActiveCluster(null);
      onSelectRef.current(null);
    });

    // Initial rAF resize + debounced ResizeObserver prevents WebGL flashes during sidebar transitions
    const initRaf = requestAnimationFrame(() => {
      map.resize();
      syncViewport(map);
    });
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        map.resize();
        map.triggerRepaint();
        syncViewport(map);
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
  }, [theme, fitAllBranches, syncViewport]);

  const closeExpanded = () => {
    setExpanded(false);
    setModalBranchId(null);
    setActiveCluster(null);
  };

  const overlayBtnCls =
    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary/92 px-3 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary backdrop-blur-md transition duration-100 ease-linear hover:bg-primary_hover";

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const raf = requestAnimationFrame(() => map.resize());
    const t = setTimeout(() => {
      map.resize();
      if (!modalBranchId && branchesRef.current.length) {
        fitAllBranches(map, branchesRef.current, true, expanded);
      }
      syncViewport(map);
    }, 200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [expanded, modalBranchId, fitAllBranches, syncViewport]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeExpanded();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  // Render zoom-adaptive Supercluster markers (clusters when close, labeled pills when separated)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (!branches.length) return;

    if (mapReady && !fittedOnceRef.current) {
      fitAllBranches(map, branches, false, expanded);
      fittedOnceRef.current = true;
      syncViewport(map);
      return;
    }

    const bounds = map.getBounds();
    const bbox: [number, number, number, number] = viewport?.bbox ?? [
      bounds.getWest(),
      bounds.getSouth(),
      bounds.getEast(),
      bounds.getNorth(),
    ];
    const zoom = Math.floor(viewport?.zoom ?? map.getZoom());
    const clusters = clusterIndex.getClusters(bbox, zoom);
    const tokens = getChartTokens();

    clusters.forEach((feature) => {
      const [lng, lat] = feature.geometry.coordinates;
      const props = feature.properties as
        | { cluster: true; cluster_id: number; point_count: number }
        | ({ cluster?: false } & BranchFeatureProps);

      if (props.cluster) {
        const clusterId = props.cluster_id;
        const leaves = clusterIndex
          .getLeaves(clusterId, Infinity)
          .map((leaf) => leaf.properties.branch);
        const worstStatus = getWorstStatus(leaves);
        const color = getStatusColor(worstStatus, tokens);
        const isActive = activeCluster?.clusterId === clusterId;
        const baseZ = isActive ? "35" : worstStatus === "anomaly" ? "24" : "16";

        const el = document.createElement("button");
        el.type = "button";
        el.style.cssText = "cursor:pointer;border:none;background:transparent;padding:0;";
        el.innerHTML = buildClusterMarkerHtml(leaves, { expanded, isActive, color, tokens });

        const clusterBadgeEl = el.querySelector('[data-role="cluster"]') as HTMLElement | null;
        const hoverEl = el.querySelector('[data-role="hover-summary"]') as HTMLElement | null;
        const marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([lng, lat])
          .addTo(map);
        const root = marker.getElement();
        root.style.zIndex = baseZ;

        el.addEventListener("mouseenter", () => {
          root.style.zIndex = "65";
          if (clusterBadgeEl) clusterBadgeEl.style.transform = "scale(1.08)";
          if (hoverEl) {
            hoverEl.style.opacity = "1";
            hoverEl.style.transform = "translate(-50%, 0) scale(1)";
          }
        });
        el.addEventListener("mouseleave", () => {
          root.style.zIndex = baseZ;
          if (clusterBadgeEl) clusterBadgeEl.style.transform = "scale(1)";
          if (hoverEl) {
            hoverEl.style.opacity = "0";
            hoverEl.style.transform = "translate(-50%, 4px) scale(0.96)";
          }
        });
        el.addEventListener("click", (evt) => {
          evt.stopPropagation();
          setModalBranchId(null);
          const expansionZoom = Math.min(clusterIndex.getClusterExpansionZoom(clusterId), 16.5);
          setActiveCluster({
            clusterId,
            lng,
            lat,
            expansionZoom,
            branchIds: leaves.map((b) => b.branch_id),
          });
        });

        markersRef.current.push(marker);
        return;
      }

      const b = props.branch;
      const color = getStatusColor(b.status, tokens);
      const isSelected = selectedBranchId === b.branch_id || modalBranchId === b.branch_id;
      const baseZ = isSelected ? "30" : b.status === "anomaly" ? "20" : "10";

      const el = document.createElement("button");
      el.type = "button";
      el.style.cssText = "cursor:pointer;border:none;background:transparent;padding:0;";
      el.innerHTML = buildBranchPillHtml(b, { expanded, isSelected, color, tokens });

      const pillEl = el.querySelector('[data-role="pill"]') as HTMLElement | null;
      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([b.lng, b.lat])
        .addTo(map);
      const root = marker.getElement();
      root.style.zIndex = baseZ;

      el.addEventListener("mouseenter", () => {
        root.style.zIndex = "60";
        if (pillEl) pillEl.style.transform = "scale(1.06)";
      });
      el.addEventListener("mouseleave", () => {
        root.style.zIndex = baseZ;
        if (pillEl) pillEl.style.transform = "scale(1)";
      });
      el.addEventListener("click", (evt) => {
        evt.stopPropagation();
        openBranchDetail(b);
      });

      markersRef.current.push(marker);
    });
  }, [
    branches,
    clusterIndex,
    viewport,
    selectedBranchId,
    modalBranchId,
    activeCluster?.clusterId,
    mapReady,
    expanded,
    theme,
    fitAllBranches,
    syncViewport,
    openBranchDetail,
  ]);

  // Lock background page scroll while fullscreen map is open
  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [expanded]);

  const handleZoomIntoCluster = () => {
    const map = mapRef.current;
    if (!map || !activeCluster) return;
    const { lng, lat, expansionZoom } = activeCluster;
    setActiveCluster(null);
    map.easeTo({
      center: [lng, lat],
      zoom: Math.max(map.getZoom() + 1.2, expansionZoom),
      duration: 480,
      essential: true,
    });
  };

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

        <div className="absolute left-3 top-3 z-[75] flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectBranch(null);
              setModalBranchId(null);
              setActiveCluster(null);
              if (mapRef.current) fitAllBranches(mapRef.current, branches, true, expanded);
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
              setActiveCluster(null);
              setExpanded((v) => !v);
            }}
            className={overlayBtnCls}
          >
            {expanded ? (
              <Minimize02 className="size-3.5 text-fg-quaternary" />
            ) : (
              <Maximize02 className="size-3.5 text-fg-quaternary" />
            )}
            {expanded ? "Küçült" : "Büyüt"}
          </button>
        </div>

        {expanded && (
          <button
            type="button"
            onClick={closeExpanded}
            aria-label="Haritayı kapat"
            className={`absolute right-3 top-3 z-[75] ${overlayBtnCls}`}
          >
            <XClose className="size-3.5 text-fg-quaternary" />
            Kapat
          </button>
        )}

        {activeCluster && activeClusterBranches.length > 0 && !modalBranch && (
          <BranchClusterCard
            branches={activeClusterBranches}
            issueLabel={issueLabel}
            expanded={expanded}
            canZoomIn={(viewport?.zoom ?? 12) < 16.2}
            onZoomIn={handleZoomIntoCluster}
            onSelectBranch={openBranchDetail}
            onClose={() => setActiveCluster(null)}
          />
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
          <span className="inline-flex items-center gap-1.5">
            <AlertOctagon className="size-3.5 shrink-0 text-[var(--chart-status-critical)]" />
            Anomali
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="size-3.5 shrink-0 text-[var(--chart-status-warning)]" />
            Kronik
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle className="size-3.5 shrink-0 text-[var(--chart-status-normal)]" />
            Normal
          </span>
        </div>
        <span className="text-xs text-quaternary">
          Yakınlaşın veya kümelere tıklayarak şubeleri inceleyin
        </span>
      </div>
    </div>
  );
}
