import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { CheckDone01, GitBranch01, Stars02, TrendUp01 } from "@untitledui/icons";
import { BadgeWithIcon } from "@/components/base/badges/badges";
import { RootCauseBadge, SeverityBadge } from "@/components/domain";
import { cx } from "@/utils/cx";
import { SPRING_SOFT } from "../../lib/motion";

const VALUE_HIGHLIGHTS = [
  {
    icon: TrendUp01,
    title: "Anomali & Kök Neden",
    desc: "Şube içi, tekil platform ve bölgesel sapmaları anında ayrıştırır.",
  },
  {
    icon: GitBranch01,
    title: "Çok Kanallı Müşteri Sesi",
    desc: "Yemeksepeti, Trendyol Yemek ve Migros Yemek yorumlarını tek merkezde analiz eder.",
  },
  {
    icon: CheckDone01,
    title: "Kapalı Döngü Aksiyon",
    desc: "Tespit, şube yanıtı ve bölge onayını izlenebilir 3 adımda kapatır.",
  },
];

const LOOP_STEPS = [
  {
    num: "1",
    label: "Tespit & Kök Neden",
    cls: "bg-success-primary text-success-primary ring-utility-green-200",
  },
  {
    num: "2",
    label: "Şube Aksiyonu",
    cls: "bg-primary text-primary ring-primary",
  },
  {
    num: "3",
    label: "Bölge Onayı",
    cls: "bg-secondary text-tertiary ring-secondary",
  },
];

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-solid text-primary_on-brand shadow-xs"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path
          d="M4.2 12.5L6.8 3.5M7.8 12.5L10.4 3.5M11.4 12.5L14 3.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/** Crisp Untitled UI elevated telemetry preview card with subtle pointer-tilt physics. */
function LivePreviewTiltCard() {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [4, -4]), SPRING_SOFT);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-5, 5]), SPRING_SOFT);

  return (
    <div style={{ perspective: 1100 }} className="w-full">
      <motion.div
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mx.set((e.clientX - r.left) / r.width - 0.5);
          my.set((e.clientY - r.top) / r.height - 0.5);
        }}
        onPointerLeave={() => {
          mx.set(0);
          my.set(0);
        }}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d", willChange: "transform" }}
        className="relative overflow-hidden rounded-2xl bg-primary p-5 shadow-lg ring-1 ring-secondary"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-tertiary">
              Canlı Önizleme · Cebeci Şubesi
            </div>
            <div className="mt-0.5 text-md font-semibold tracking-tight text-primary">
              Sipariş Doğruluğu & Eksik Ürün
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge status="anomaly" size="sm" />
            <RootCauseBadge code="ic_sistemik" size="sm" />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-secondary px-4 py-3.5 ring-1 ring-secondary">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-display-xs font-semibold leading-none tracking-tight text-primary tabular-nums">
                %57.7
              </span>
              <span className="text-xs font-medium text-tertiary tabular-nums">(237)</span>
            </div>
            <div className="mt-1.5 text-xs text-tertiary">
              Bölge ort. %29.8 ·{" "}
              <span className="font-semibold text-error-primary">+27.9p sapma</span>
            </div>
          </div>

          <div className="w-36 shrink-0 space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-tertiary">
              <span>Şube</span>
              <span className="font-semibold text-primary tabular-nums">%57.7</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-quaternary">
              <div className="h-full w-[58%] rounded-full bg-error-solid" />
            </div>
            <div className="flex justify-between text-xs font-medium text-tertiary">
              <span>Bölge</span>
              <span className="tabular-nums">%29.8</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-quaternary">
              <div className="h-full w-[30%] rounded-full bg-brand-solid" />
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {LOOP_STEPS.map((s) => (
            <div
              key={s.num}
              className={cx(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium ring-1 ring-inset",
                s.cls,
              )}
            >
              <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-current/12 text-[10px] font-semibold">
                {s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

/** Left split-screen frosted-glass SaaS showcase panel for LoginPage. */
export function LoginShowcasePanel() {
  return (
    <section className="app-glass-backdrop relative flex flex-col justify-between overflow-hidden lg:w-[54%]">
      <div className="app-glass-veil relative z-10 flex h-full flex-col justify-between px-6 py-7 sm:px-10 lg:px-12 lg:py-9">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 select-none">
            <BrandMark />
            <span className="text-xl font-bold tracking-tight text-primary">saha</span>
          </div>
          <BadgeWithIcon iconLeading={Stars02} color="gray" type="modern" size="md">
            Saha Operasyon Zekâsı
          </BadgeWithIcon>
        </div>

        <div className="my-6 flex flex-col gap-6 lg:my-0">
          <div className="max-w-xl">
            <h1 className="text-display-xs font-semibold leading-tight tracking-tight text-primary sm:text-display-sm xl:text-display-md">
              Şube operasyonlarını müşteri sesinden gerçek zamanlı yönetin.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-tertiary sm:text-md">
              Çok kanallı geri bildirimleri otomatik kök neden teşhisine ve kapalı döngü şube
              aksiyonlarına dönüştüren karar destek platformu.
            </p>
          </div>
          <LivePreviewTiltCard />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {VALUE_HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl bg-primary/85 p-3.5 shadow-xs ring-1 ring-secondary backdrop-blur-sm"
            >
              <div className="flex items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-fg-secondary ring-1 ring-secondary">
                  <Icon className="size-4" />
                </span>
                <span className="text-xs font-semibold leading-tight text-primary">{title}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-tertiary">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
