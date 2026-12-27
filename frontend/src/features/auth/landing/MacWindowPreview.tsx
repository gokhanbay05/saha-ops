import { motion } from "motion/react";
import { CheckDone01, Grid01, Sliders04, TrendDown01 } from "@untitledui/icons";
import { Badge, BadgeWithIcon } from "@/components/base/badges/badges";
import { BranchMap } from "@/components/charts/BranchMap";
import { MetricCard } from "@/components/domain";
import { useBrand } from "@/context/BrandContext";
import type { MapBranchPoint } from "@/types/api";

const makeBranch = (
  branch_id: number,
  name: string,
  lat: number,
  lng: number,
  issue_rate_pct: number,
  status: MapBranchPoint["status"],
): MapBranchPoint => ({
  branch_id,
  code: `SUBE-${branch_id}`,
  name,
  short_name: name,
  district: "Çankaya",
  address: "Ankara",
  branch_type: "cadde",
  lat,
  lng,
  total_reviews: 240,
  avg_rating: 3.1,
  issue_neg_count: Math.round((240 * issue_rate_pct) / 100),
  issue_rate_pct,
  region_avg_pct: 31.0,
  delta_pp: Number((issue_rate_pct - 31.0).toFixed(1)),
  status,
  kelley_label: status === "anomaly" ? "Şube İçi Sorun" : "Bölge Geneli",
  orders_per_staff: 24.5,
  staff_count: 14,
  daily_orders: 340,
  avg_prep_minutes: 14.5,
  open_cases: status === "anomaly" ? 1 : 0,
});

const PREVIEW_BRANCHES: MapBranchPoint[] = [
  makeBranch(1, "Cebeci", 39.9348, 32.8742, 57.1, "anomaly"),
  makeBranch(2, "Armada AVM", 39.9135, 32.8091, 43.0, "anomaly"),
  makeBranch(3, "Kızılay", 39.9208, 32.8541, 26.9, "chronic_region"),
  makeBranch(4, "Tunalı Hilmi", 39.9032, 32.8602, 25.9, "chronic_region"),
  makeBranch(5, "Balgat", 39.9082, 32.8185, 38.2, "anomaly"),
  makeBranch(6, "Bahçelievler", 39.9219, 32.8253, 37.7, "anomaly"),
  makeBranch(7, "Bilkent", 39.8825, 32.7582, 21.4, "normal"),
  makeBranch(8, "Çayyolu", 39.8921, 32.7058, 25.6, "chronic_region"),
  makeBranch(9, "Ayrancı", 39.9001, 32.8511, 37.0, "anomaly"),
  makeBranch(10, "Oran", 39.8454, 32.8452, 23.4, "normal"),
  makeBranch(11, "Yıldız", 39.8788, 32.8594, 28.7, "chronic_region"),
  makeBranch(12, "Dikmen", 39.8869, 32.8384, 26.8, "chronic_region"),
];

const NOOP = () => {};

/**
 * Non-interactive Retina-crisp macOS window rendering Saha's actual production UI components
 * (`MetricCard`, `Badge`, frosted sidebar, and the live MapLibre GL `BranchMap`) —
 * zero raster blur, native Light & Dark theme support, anchored cleanly from the top edge.
 */
export function MacWindowPreview() {
  const { workspace } = useBrand();
  const brandName = workspace.brand_name || "saha";

  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none relative mx-auto w-full max-w-[1040px] select-none"
    >
      {/* Subtle monochrome halo behind top edge */}
      <div className="absolute -inset-x-8 -top-6 h-20 rounded-full bg-black/[0.04] blur-2xl dark:bg-white/[0.04]" />

      {/* macOS Window Frame */}
      <div className="relative overflow-hidden rounded-t-2xl border border-b-0 border-secondary bg-primary shadow-[0_-10px_60px_-20px_rgba(0,0,0,0.16)] ring-1 ring-black/[0.04] dark:shadow-[0_-16px_70px_-16px_rgba(0,0,0,0.85)] dark:ring-white/[0.07]">
        {/* Clean Minimal macOS Titlebar */}
        <div className="flex h-9 items-center border-b border-secondary bg-secondary_subtle/90 px-4">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff5f57]/85 ring-1 ring-black/10" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/85 ring-1 ring-black/10" />
            <span className="size-2.5 rounded-full bg-[#28c840]/85 ring-1 ring-black/10" />
          </div>
        </div>

        {/* Real Production UI Composition (Frosted Sidebar + Flush Workspace Sheet) */}
        <div className="grid grid-cols-12 bg-secondary_subtle/40">
          {/* Frosted Glass Sidebar */}
          <div className="app-glass-backdrop relative col-span-3 hidden overflow-hidden border-r border-secondary md:block">
            <div className="app-glass-veil flex h-full flex-col p-4 backdrop-blur-md">
              <div className="px-2 pt-1 pb-5">
                <div className="font-display text-[19px] leading-none font-bold tracking-[-0.045em] text-primary">
                  {brandName}
                </div>
                <div className="mt-1 text-[11px] font-medium text-secondary">
                  Ankara Çankaya Bölgesi
                </div>
              </div>

              <div className="space-y-1 text-[13px] font-medium">
                <div className="flex items-center gap-2.5 rounded-lg bg-black/[0.07] px-3 py-2 text-primary dark:bg-white/[0.11]">
                  <Grid01 className="size-4 shrink-0" />
                  <span>Bölge Özeti</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-secondary">
                  <Sliders04 className="size-4 shrink-0" />
                  <span>Şube Analizi</span>
                </div>
                <div className="flex items-center justify-between rounded-lg px-3 py-2 text-secondary">
                  <span className="flex items-center gap-2.5">
                    <CheckDone01 className="size-4 shrink-0" />
                    <span>Aksiyonlar</span>
                  </span>
                  <Badge color="error" type="pill-color" size="sm">
                    2
                  </Badge>
                </div>
              </div>
            </div>
          </div>

          {/* Right Workspace Sheet (Exact Bölge Özeti Structure) */}
          <div className="col-span-12 p-3 md:col-span-9">
            <div className="rounded-xl bg-primary p-5 ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold tracking-[-0.02em] text-primary">
                    Bölge Özeti
                  </div>
                  <div className="mt-0.5 text-xs text-tertiary">
                    Ankara Çankaya · 15 aktif şube · 3.976 değerlendirme
                  </div>
                </div>
                <Badge color="gray" type="modern" size="md">
                  Tüm Kanallar
                </Badge>
              </div>

              {/* 3 Real MetricCards */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <MetricCard
                  label="Sipariş Doğruluğu & Eksik"
                  value={31.0}
                  prefix="%"
                  decimals={1}
                  badge={
                    <Badge color="gray" type="pill-color" size="sm">
                      1.288 yorum
                    </Badge>
                  }
                  subtitle="Bölge puan ortalaması 2.56 / 5"
                />
                <MetricCard
                  label="Anomali Şubeler"
                  value={5}
                  suffix=" şube"
                  tone="error"
                  badge={
                    <Badge color="error" type="pill-color" size="sm">
                      Cebeci %57.1
                    </Badge>
                  }
                  subtitle="Bölge ortalamasını +4 puan aşan"
                />
                <MetricCard
                  label="Son Ay Değişimi"
                  value={-25.5}
                  suffix="p"
                  decimals={1}
                  tone="success"
                  badge={
                    <BadgeWithIcon iconLeading={TrendDown01} color="success" type="pill-color" size="sm">
                      İyileşme
                    </BadgeWithIcon>
                  }
                  subtitle="3 aktif aksiyon süreci"
                />
              </div>

              {/* Real MapLibre GL Vector Map */}
              <div className="mt-4">
                <div className="mb-2 text-xs font-semibold text-primary">Bölge Haritası</div>
                <div className="overflow-hidden rounded-xl ring-1 ring-secondary">
                  <BranchMap
                    branches={PREVIEW_BRANCHES}
                    selectedBranchId={null}
                    issueLabel="Sipariş Doğruluğu & Eksik Ürün"
                    height={320}
                    onSelectBranch={NOOP}
                    onOpenDiagnosis={NOOP}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
