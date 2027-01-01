import { motion } from "motion/react";
import { CheckDone01, Grid01, Sliders04, TrendDown01 } from "@untitledui/icons";
import { Badge, BadgeWithIcon } from "@/components/base/badges/badges";
import { MetricCard } from "@/components/domain";
import { useBrand } from "@/context/BrandContext";

/**
 * Non-interactive Retina-crisp macOS window rendering Saha's production UI components
 * (`MetricCard`, `Badge`, frosted sidebar) with pre-captured static Light/Dark map snapshots —
 * zero WebGL overhead, zero map tile loading flash on reload, native Light & Dark theme support.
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
                    Ankara Çankaya · 15 aktif şube · 3.856 değerlendirme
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
                  value={31.6}
                  prefix="%"
                  decimals={1}
                  badge={
                    <Badge color="gray" type="pill-color" size="sm">
                      1.276 yorum
                    </Badge>
                  }
                  subtitle="Bölge puan ortalaması 2.55 / 5"
                />
                <MetricCard
                  label="Anomali Şubeler"
                  value={5}
                  suffix=" şube"
                  tone="error"
                  badge={
                    <Badge color="error" type="pill-color" size="sm">
                      Cebeci %57.7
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

              {/* Instant Static Map Snapshots (Zero tile fetch or loading flash) */}
              <div className="mt-4">
                <div className="mb-2 text-xs font-semibold text-primary">Bölge Haritası</div>
                <div className="h-[320px] overflow-hidden rounded-xl bg-secondary_subtle ring-1 ring-secondary">
                  <img
                    src="/preview/map-light.png"
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-cover object-center dark:hidden"
                  />
                  <img
                    src="/preview/map-dark.png"
                    alt=""
                    loading="eager"
                    decoding="async"
                    className="hidden h-full w-full object-cover object-center dark:block"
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
