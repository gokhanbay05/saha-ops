import * as maplibregl from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

// Ensure Vite emits and wires MapLibre v6's module worker URL in production builds
maplibregl.setWorkerUrl(maplibreWorkerUrl);

const MAPTILER_KEY = (import.meta.env.VITE_MAPTILER_KEY as string | undefined)?.trim();

/**
 * Clean Carto raster fallback (Positron for Light, Dark Matter for Dark) so the map
 * always matches the active theme even if a MapTiler key is absent or rate-limited.
 */
export function getFallbackMapStyle(theme: "light" | "dark"): StyleSpecification {
  const variant = theme === "dark" ? "dark_all" : "light_all";
  return {
    version: 8,
    sources: {
      carto: {
        type: "raster",
        tiles: [
          `https://a.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}@2x.png`,
          `https://b.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}@2x.png`,
          `https://c.basemaps.cartocdn.com/${variant}/{z}/{x}/{y}@2x.png`,
        ],
        tileSize: 256,
        attribution: "© OpenStreetMap © CARTO",
      },
    },
    layers: [{ id: "carto-layer", type: "raster", source: "carto", minzoom: 0, maxzoom: 20 }],
  };
}

/**
 * Uses MapTiler's clean `basic-v2` / `basic-v2-dark` vector basemaps so operational
 * branch markers and clusters stand out without noisy street-level visual clutter.
 */
export function getMapStyleSpec(theme: "light" | "dark"): string | StyleSpecification {
  if (MAPTILER_KEY && MAPTILER_KEY !== "your_maptiler_key_here") {
    const styleId = theme === "dark" ? "basic-v2-dark" : "basic-v2";
    return `https://api.maptiler.com/maps/${styleId}/style.json?key=${MAPTILER_KEY}`;
  }
  return getFallbackMapStyle(theme);
}
