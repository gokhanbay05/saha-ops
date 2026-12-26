import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import { MarkerPin01 } from "@untitledui/icons";
import { useTheme } from "../../context/ThemeContext";

interface LocationPickerMapProps {
  lat: number;
  lng: number;
  height?: number;
  onPick: (lat: number, lng: number) => void;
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

function getStyleSpec(theme: "light" | "dark"): string | StyleSpecification {
  if (MAPTILER_KEY && MAPTILER_KEY !== "your_maptiler_key_here") {
    return theme === "dark"
      ? `https://api.maptiler.com/maps/streets-v2-dark/style.json?key=${MAPTILER_KEY}`
      : `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`;
  }
  return OSM_FALLBACK_STYLE;
}

function buildPinElement(isDark: boolean): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cursor = "grab";
  el.style.width = "30px";
  el.style.height = "38px";
  el.style.display = "flex";
  el.style.alignItems = "center";
  el.style.justifyContent = "center";

  const fill = isDark ? "#fafafa" : "#171717";
  const inner = isDark ? "#0a0a0a" : "#ffffff";
  const stroke = isDark ? "#0a0a0a" : "#ffffff";

  el.innerHTML = `
    <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 8px rgba(10,13,18,0.34));">
      <path d="M15 1.5C7.82 1.5 2 7.32 2 14.5C2 23.45 12.66 34.48 14.38 36.18C14.72 36.52 15.28 36.52 15.62 36.18C17.34 34.48 28 23.45 28 14.5C28 7.32 22.18 1.5 15 1.5Z" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>
      <circle cx="15" cy="14" r="5" fill="${inner}"/>
    </svg>
  `;
  return el;
}

export function LocationPickerMap({
  lat,
  lng,
  height = 200,
  onPick,
}: LocationPickerMapProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const fallbackAppliedRef = useRef(false);

  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const initialCoordsRef = useRef({ lat, lng });
  initialCoordsRef.current = { lat, lng };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    fallbackAppliedRef.current = false;
    const startLat = Number.isFinite(initialCoordsRef.current.lat) ? initialCoordsRef.current.lat : 39.905;
    const startLng = Number.isFinite(initialCoordsRef.current.lng) ? initialCoordsRef.current.lng : 32.855;

    const map = new maplibregl.Map({
      container: el,
      style: getStyleSpec(theme),
      center: [startLng, startLat],
      zoom: 12.2,
      pitchWithRotate: false,
      dragRotate: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-left");

    const pinEl = buildPinElement(theme === "dark");
    const marker = new maplibregl.Marker({
      element: pinEl,
      anchor: "bottom",
      draggable: true,
    })
      .setLngLat([startLng, startLat])
      .addTo(map);

    marker.on("dragend", () => {
      const ll = marker.getLngLat();
      onPickRef.current(Number(ll.lat.toFixed(5)), Number(ll.lng.toFixed(5)));
    });

    map.on("click", (e) => {
      const nextLat = Number(e.lngLat.lat.toFixed(5));
      const nextLng = Number(e.lngLat.lng.toFixed(5));
      marker.setLngLat([nextLng, nextLat]);
      onPickRef.current(nextLat, nextLng);
    });

    map.on("load", () => {
      map.resize();
    });

    map.on("error", (evt) => {
      const status = (evt?.error as { status?: number } | undefined)?.status;
      if (!fallbackAppliedRef.current && (status === 401 || status === 403 || status === 404)) {
        fallbackAppliedRef.current = true;
        map.setStyle(OSM_FALLBACK_STYLE);
      }
    });

    // Initial rAF resize + debounced ResizeObserver prevents WebGL white flashes during layout transitions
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
    markerRef.current = marker;

    return () => {
      cancelAnimationFrame(initRaf);
      if (resizeTimer) clearTimeout(resizeTimer);
      ro.disconnect();
      marker.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [theme]);

  // Sync external lat/lng edits to pin position
  useEffect(() => {
    const marker = markerRef.current;
    const map = mapRef.current;
    if (!marker || !map) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const cur = marker.getLngLat();
    if (Math.abs(cur.lat - lat) > 0.00001 || Math.abs(cur.lng - lng) > 0.00001) {
      marker.setLngLat([lng, lat]);
      const bounds = map.getBounds();
      if (!bounds.contains([lng, lat])) {
        map.easeTo({ center: [lng, lat], duration: 350 });
      }
    }
  }, [lat, lng]);

  return (
    <div
      style={{ height }}
      className="relative w-full overflow-hidden rounded-xl bg-secondary ring-1 ring-secondary"
    >
      <div ref={containerRef} className="h-full w-full bg-secondary" />

      <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1.5 rounded-lg bg-primary/92 px-2.5 py-1 text-xs font-medium text-primary shadow-xs ring-1 ring-secondary backdrop-blur-md">
        <MarkerPin01 className="size-3.5 text-fg-secondary" />
        Konum seçmek için tıklayın veya pini sürükleyin
      </div>

      <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-lg bg-primary/92 px-2 py-0.5 text-[11px] font-medium text-tertiary shadow-xs ring-1 ring-secondary backdrop-blur-md tabular-nums">
        {Number.isFinite(lat) ? lat.toFixed(5) : "—"}, {Number.isFinite(lng) ? lng.toFixed(5) : "—"}
      </div>
    </div>
  );
}
