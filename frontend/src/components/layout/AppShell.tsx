import { Fragment, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LayoutLeft, LogOut01, Menu01, Moon01, Sun, XClose } from "@untitledui/icons";
import { Avatar } from "@/components/base/avatar/avatar";
import { Badge } from "@/components/base/badges/badges";
import { BrandMark } from "@/components/foundations/brand-mark";
import { cx } from "@/utils/cx";
import { useAuth } from "@/context/AuthContext";
import { useBrand } from "@/context/BrandContext";
import { useTheme } from "@/context/ThemeContext";
import { SidebarOwlAssistant } from "@/features/assistant/SidebarOwlAssistant";
import { ProfileModal } from "./ProfileModal";

export interface NavSubItem {
  id: string;
  label: string;
}

export interface NavTab {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  /** Optional indented sub-items rendered directly inside the main sidebar. */
  children?: NavSubItem[];
  /** Visual hairline divider rendered above this item. */
  dividerBefore?: boolean;
}

interface AppShellProps {
  tabs: NavTab[];
  activeTab: string;
  activeBranchId?: number | null;
  activeCategory?: string;
  onSelectTab: (id: string) => void;
  children: ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Sistem Yöneticisi",
  group_manager: "Grup Müdürü",
  branch_manager: "Şube Müdürü",
  analyst: "Veri Analisti",
};

const SIDEBAR_STORAGE_KEY = "saha_sidebar_collapsed_v4";

function getInitials(name?: string | null): string {
  if (!name) return "SH";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * 120Hz Safari-optimized macOS Frosted Glass Sidebar + Pure Flush Workspace Sheet.
 * - Uses a pre-blurred fixed GPU background layer instead of live full-screen `backdrop-filter`.
 * - No top breadcrumb bar; scope label lives cleanly under the brand mark and the collapse button sits at the sidebar bottom.
 */
export function AppShell({
  tabs,
  activeTab,
  activeBranchId = null,
  activeCategory = "",
  onSelectTab,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const { workspace } = useBrand();
  const { theme, toggleTheme } = useTheme();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore storage errors */
    }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const roleLabel = user ? ROLE_LABELS[user.role] || user.role : "";
  const scopeLabel =
    user?.role === "super_admin"
      ? "Tüm Bölgeler"
      : user?.role === "branch_manager"
        ? `${user.branch_name} Şubesi`
        : user?.region_name
          ? user.region_name.includes("Bölge")
            ? user.region_name
            : `${user.region_name} Bölgesi`
          : workspace.is_demo_mode
            ? "Ankara Çankaya Bölgesi"
            : "Tüm Bölgeler";

  const brandName = workspace.brand_name || "saha";
  const activeLabel = (() => {
    for (const t of tabs) {
      if (!t.children?.length && t.id === activeTab) return t.label;
      const sub = t.children?.find((c) => c.id === activeTab);
      if (sub) return sub.label;
    }
    return brandName;
  })();

  const initials = getInitials(user?.full_name);
  const ThemeIcon = theme === "dark" ? Sun : Moon01;
  const themeLabel = theme === "dark" ? "Açık Tema" : "Koyu Tema";
  const collapseLabel = collapsed ? "Menüyü Genişlet" : "Menüyü Daralt";

  function renderNavList(compact: boolean, onAfterSelect?: () => void) {
    return (
      <nav aria-label="Ana menü" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
        {tabs.map((tab) => {
          const hasChildren = Boolean(tab.children?.length);
          const isChildActive = tab.children?.some((c) => c.id === activeTab) ?? false;
          const isDirectActive = !hasChildren && tab.id === activeTab;
          const isHighlighted = isDirectActive || (compact && isChildActive);
          const hasBadge = typeof tab.badge === "number" && tab.badge > 0;

          return (
            <Fragment key={tab.id}>
              {tab.dividerBefore && (
                <hr className="my-2.5 border-0 border-t border-black/[0.08] dark:border-white/[0.1]" />
              )}

              <button
                type="button"
                title={compact ? tab.label : undefined}
                onClick={() => {
                  onSelectTab(hasChildren ? tab.children![0].id : tab.id);
                  onAfterSelect?.();
                }}
                className={cx(
                  "flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-left text-[13.5px] transition duration-100 ease-linear select-none",
                  isHighlighted
                    ? "bg-black/[0.08] font-semibold text-primary dark:bg-white/[0.13]"
                    : isChildActive
                      ? "font-semibold text-primary hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
                      : "font-medium text-secondary hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]",
                )}
              >
                <span className="relative flex size-5 shrink-0 items-center justify-center opacity-85">
                  {tab.icon}
                  {compact && hasBadge && (
                    <span className="absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-error-solid px-1 text-[9px] font-semibold text-white tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </span>
                <span
                  className={cx(
                    "truncate whitespace-nowrap transition-opacity duration-150",
                    compact ? "pointer-events-none w-0 overflow-hidden opacity-0" : "flex-1 opacity-100",
                  )}
                >
                  {tab.label}
                </span>
                {!compact && hasBadge && (
                  <Badge size="sm" color="error" type="pill-color" className="shrink-0 tabular-nums">
                    {tab.badge}
                  </Badge>
                )}
              </button>

              {hasChildren && !compact && (
                <div className="mt-0.5 mb-1 flex flex-col gap-0.5">
                  {tab.children!.map((sub) => {
                    const subActive = sub.id === activeTab;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          onSelectTab(sub.id);
                          onAfterSelect?.();
                        }}
                        className={cx(
                          "flex h-8 w-full cursor-pointer items-center rounded-lg pl-9 pr-2.5 text-left text-[13px] transition duration-100 ease-linear select-none",
                          subActive
                            ? "bg-black/[0.08] font-semibold text-primary dark:bg-white/[0.13]"
                            : "font-medium text-secondary/85 hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]",
                        )}
                      >
                        <span className="truncate">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Fragment>
          );
        })}
      </nav>
    );
  }

  function renderFooter(compact: boolean, showCollapseBtn: boolean, onAfterAction?: () => void) {
    const labelCls = compact
      ? "pointer-events-none w-0 overflow-hidden opacity-0"
      : "min-w-0 flex-1 opacity-100";

    return (
      <div className="mt-auto flex flex-col gap-0.5 border-t border-black/[0.08] p-3 dark:border-white/[0.1]">
        <button
          type="button"
          data-tour="sidebar-profile"
          onClick={() => {
            setProfileOpen(true);
            onAfterAction?.();
          }}
          title={compact ? `${user?.full_name} · Hesap Ayarları` : undefined}
          className="mb-1 flex h-11 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-1.5 text-left transition duration-100 ease-linear select-none hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
        >
          <Avatar initials={initials} size="sm" contrastBorder />
          <div className={cx("transition-opacity duration-150", labelCls)}>
            <div className="truncate whitespace-nowrap text-[13px] leading-tight font-medium text-primary">
              {user?.full_name}
            </div>
            <div className="mt-0.5 truncate whitespace-nowrap text-[11.5px] leading-tight text-secondary">
              {roleLabel}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          title={compact ? themeLabel : undefined}
          aria-label={themeLabel}
          className="flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-left text-[13px] font-medium text-secondary transition duration-100 ease-linear select-none hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]"
        >
          <span className="flex size-5 shrink-0 items-center justify-center opacity-85">
            <ThemeIcon className="size-4.5" />
          </span>
          <span className={cx("truncate whitespace-nowrap transition-opacity duration-150", labelCls)}>
            {themeLabel}
          </span>
        </button>

        <button
          type="button"
          onClick={logout}
          title={compact ? "Çıkış Yap" : undefined}
          aria-label="Çıkış Yap"
          className="flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-left text-[13px] font-medium text-secondary transition duration-100 ease-linear select-none hover:bg-black/[0.06] hover:text-red-700 dark:hover:bg-white/[0.08] dark:hover:text-red-400"
        >
          <span className="flex size-5 shrink-0 items-center justify-center opacity-85">
            <LogOut01 className="size-4.5" />
          </span>
          <span className={cx("truncate whitespace-nowrap transition-opacity duration-150", labelCls)}>
            Çıkış Yap
          </span>
        </button>

        {showCollapseBtn && (
          <div className="mt-1 border-t border-black/[0.07] pt-1.5 dark:border-white/[0.09]">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={compact ? collapseLabel : undefined}
              aria-label={collapseLabel}
              className="flex h-9 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-left text-[13px] font-medium text-secondary transition duration-100 ease-linear select-none hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]"
            >
              <span className="flex size-5 shrink-0 items-center justify-center opacity-85">
                <LayoutLeft className="size-4.5" />
              </span>
              <span className={cx("truncate whitespace-nowrap transition-opacity duration-150", labelCls)}>
                {collapseLabel}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh text-primary">
      {/* Single pre-blurred static GPU layer for unmistakable frosted glass at 120Hz */}
      <div aria-hidden="true" className="app-glass-bg-layer" />

      {/* `relative` without z-index paints above `z-0` backdrop while avoiding a stacking context trap for fixed overlays */}
      <div className="app-glass-veil relative flex min-h-dvh">
        {/* Desktop Seamless Frosted Glass Sidebar */}
        <aside
          className={cx(
            "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out lg:flex",
            collapsed ? "w-[64px]" : "w-[248px]",
          )}
        >
          <div
            className={cx(
              "flex shrink-0 items-center overflow-hidden pt-5 pb-4",
              collapsed ? "justify-center gap-0 px-2" : "gap-2.5 px-5",
            )}
          >
            <BrandMark
              logoUrl={workspace.logo_data_url}
              brandName={brandName}
              size="md"
              showMonogram={collapsed}
            />
            {!collapsed && (
              <div className="min-w-0 flex-1 select-none">
                <div className="font-display truncate text-[19px] leading-snug font-bold tracking-[-0.04em] text-primary">
                  {brandName}
                </div>
                <div className="truncate text-[11.5px] leading-tight font-medium text-secondary">
                  {scopeLabel}
                </div>
              </div>
            )}
          </div>

          {renderNavList(collapsed)}
          <SidebarOwlAssistant
            activeTab={activeTab}
            activeBranchId={activeBranchId}
            activeCategory={activeCategory}
            collapsed={collapsed}
          />
          {renderFooter(collapsed, true)}
        </aside>

        {/* Right Flush Pure Workspace Sheet (Zero breadcrumb bloat, generous top breathing room) */}
        <div className="flex min-w-0 flex-1 flex-col lg:py-2 lg:pr-2">
          <div className="flex min-h-dvh flex-1 flex-col overflow-x-clip bg-primary shadow-[0_2px_20px_-6px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.06] lg:min-h-[calc(100dvh-16px)] lg:rounded-2xl dark:shadow-[0_4px_28px_-6px_rgba(0,0,0,0.65)] dark:ring-white/[0.08]">
            {/* Mobile Header */}
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-secondary bg-primary px-4 lg:hidden">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Menüyü aç"
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-secondary hover:bg-primary_hover hover:text-primary"
                >
                  <Menu01 className="size-5" />
                </button>
                <BrandMark
                  logoUrl={workspace.logo_data_url}
                  brandName={brandName}
                  size="sm"
                />
                <span className="truncate text-sm font-semibold text-primary">{activeLabel}</span>
              </div>
              <Badge color="gray" type="modern" size="sm">
                {scopeLabel}
              </Badge>
            </header>

            <main className="mx-auto w-full max-w-[1380px] flex-1 px-5 py-6 sm:px-8 lg:px-9 lg:py-8">
              {children}
            </main>
          </div>
        </div>
      </div>

      {/* Mobile Slide-Over Frosted Glass Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-50 bg-black/40 lg:hidden"
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="app-glass-backdrop h-full w-[264px]"
            >
              <div className="app-glass-veil flex h-full flex-col backdrop-blur-xl">
                <div className="flex items-center justify-between px-4 py-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BrandMark
                      logoUrl={workspace.logo_data_url}
                      brandName={brandName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[15px] leading-tight font-semibold text-primary">
                        {brandName}
                      </div>
                      <div className="truncate text-[11px] leading-tight text-secondary">
                        {scopeLabel}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Menüyü kapat"
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-secondary hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                  >
                    <XClose className="size-4.5" />
                  </button>
                </div>
                {renderNavList(false, () => setMobileOpen(false))}
                {renderFooter(false, false, () => setMobileOpen(false))}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        roleLabel={roleLabel}
        scopeLabel={scopeLabel}
      />
    </div>
  );
}
