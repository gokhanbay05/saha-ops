import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest } from "@/api/client";
import type { WorkspaceBranding } from "@/types/api";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export interface WallpaperPreset {
  id: string;
  label: string;
  url: string;
}

export const BRAND_ACCENT_PRESETS: AccentPreset[] = [
  { id: "graphite", label: "Grafit Monokrom", hex: "#171717" },
  { id: "indigo", label: "Gece Mavisi", hex: "#1e3a8a" },
  { id: "emerald", label: "Zümrüt", hex: "#065f46" },
  { id: "crimson", label: "Bordo", hex: "#991b1b" },
  { id: "amber", label: "Kehribar", hex: "#92400e" },
  { id: "slate", label: "Kuzey Grisi", hex: "#334155" },
];

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: "twilight", label: "Alacakaranlık Ufku", url: "/wallpapers/default-backdrop.jpg" },
  { id: "nordic", label: "Kuzey Sisi", url: "/wallpapers/nordic-mist.jpg" },
  { id: "dusk", label: "Sıcak Kum", url: "/wallpapers/warm-dusk.jpg" },
];

const DEFAULT_WORKSPACE: WorkspaceBranding = {
  is_demo_mode: true,
  brand_name: "saha",
  logo_data_url: "",
  accent_color: "#171717",
  backdrop_url: "/wallpapers/default-backdrop.jpg",
  backdrop_position: "50% 50%",
  branch_count: 15,
  review_count: 3856,
  updated_at: null,
};

interface BrandContextValue {
  workspace: WorkspaceBranding;
  loading: boolean;
  refreshWorkspace: () => Promise<WorkspaceBranding>;
  applyWorkspace: (next: WorkspaceBranding) => void;
}

const BrandContext = createContext<BrandContextValue | null>(null);

function hexToRgbTriplet(hex: string): string | null {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

function darkenHex(hex: string, factor = 0.84): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `rgb(${r} ${g} ${b})`;
}

/**
 * Loads white-label workspace branding from `/api/workspace` and synchronizes
 * CSS custom properties (`--brand-backdrop-url`, `--color-bg-brand-solid`, document title).
 */
export function BrandProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [workspace, setWorkspace] = useState<WorkspaceBranding>(DEFAULT_WORKSPACE);
  const [loading, setLoading] = useState(true);

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await apiRequest<WorkspaceBranding>("/api/workspace");
      setWorkspace(res);
      return res;
    } catch {
      return DEFAULT_WORKSPACE;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace, user?.id, user?.email]);

  // Apply CSS custom properties whenever branding or theme changes
  useEffect(() => {
    const root = document.documentElement;
    const backdrop = workspace.backdrop_url || "/wallpapers/default-backdrop.jpg";
    root.style.setProperty("--brand-backdrop-url", `url("${backdrop}")`);
    root.style.setProperty("--brand-backdrop-pos", workspace.backdrop_position || "50% 50%");

    const isDefaultMonochrome = !workspace.accent_color || workspace.accent_color.toLowerCase() === "#171717";
    const rgb = hexToRgbTriplet(workspace.accent_color || "#171717");

    if (isDefaultMonochrome || !rgb) {
      root.style.removeProperty("--color-bg-brand-solid");
      root.style.removeProperty("--color-bg-brand-solid_hover");
      root.style.removeProperty("--color-border-brand");
      root.style.removeProperty("--color-text-primary_on-brand");
    } else if (theme === "light") {
      root.style.setProperty("--color-bg-brand-solid", `rgb(${rgb})`);
      root.style.setProperty("--color-bg-brand-solid_hover", darkenHex(workspace.accent_color, 0.82));
      root.style.setProperty("--color-border-brand", `rgb(${rgb})`);
      root.style.setProperty("--color-text-primary_on-brand", "rgb(255 255 255)");
    } else {
      // In dark mode keep accent crisp & legible with bright contrast
      root.style.setProperty("--color-bg-brand-solid", `rgb(${rgb})`);
      root.style.setProperty("--color-bg-brand-solid_hover", darkenHex(workspace.accent_color, 1.18));
      root.style.setProperty("--color-border-brand", `rgb(${rgb})`);
      root.style.setProperty("--color-text-primary_on-brand", "rgb(255 255 255)");
    }

    document.title = `${workspace.brand_name || "saha"} · Operasyonel Karar Destek`;
  }, [workspace, theme]);

  return (
    <BrandContext.Provider
      value={{
        workspace,
        loading,
        refreshWorkspace,
        applyWorkspace: setWorkspace,
      }}
    >
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error("useBrand must be used within BrandProvider");
  return ctx;
}
