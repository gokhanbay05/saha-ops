import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  AlertOctagon,
  ArrowRight,
  BellRinging01,
  CheckCircle,
  ChevronRight,
  Edit02,
  MessageChatSquare,
  Save01,
  Star01,
} from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useToast } from "@/context/ToastContext";
import type { MyBranchOverviewResponse } from "@/types/api";
import { Button } from "@/components/base/buttons/button";
import { Badge } from "@/components/base/badges/badges";
import { Input } from "@/components/base/input/input";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { DashboardSkeleton, HighlightQuote, InfoHelp, MetricCard } from "@/components/domain";
import { PlatformTrendChart } from "@/components/charts/PlatformTrendChart";
import { cx } from "@/utils/cx";
import { EASE_OUT_FAST } from "@/lib/motion";
import { BranchReviewsModal, type ReviewsModalPreset } from "./BranchReviewsModal";

interface MyBranchPageProps {
  onOpenProcesses: () => void;
}

/**
 * Branch Manager Portal: airy Untitled UI overview of own branch KPIs,
 * category & channel breakdown, shift staff count control, and reviews modal.
 */
export function MyBranchPage({ onOpenProcesses }: MyBranchPageProps) {
  const { toast } = useToast();
  const [data, setData] = useState<MyBranchOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [staffCountInput, setStaffCountInput] = useState("14");

  const [reviewsModalOpen, setReviewsModalOpen] = useState(false);
  const [modalPreset, setModalPreset] = useState<ReviewsModalPreset | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<MyBranchOverviewResponse>("/api/analytics/my-branch")
      .then((res) => {
        setData(res);
        setStaffCountInput(String(res.operational.staff_count));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Şube verisi yüklenemedi."))
      .finally(() => setLoading(false));
  }, []);

  const topCategory = useMemo(() => {
    if (!data?.category_breakdown?.length) return null;
    return (
      data.category_breakdown.find((c) => c.label === data.kpis.top_issue_label) ??
      [...data.category_breakdown].sort((a, b) => b.rate_pct - a.rate_pct)[0]
    );
  }, [data]);

  function openReviewsModal(preset?: ReviewsModalPreset) {
    setModalPreset(preset ?? { sentiment: "all" });
    setReviewsModalOpen(true);
  }

  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(staffCountInput);
    if (!Number.isFinite(parsed) || parsed < 3 || parsed > 80) {
      toast.error("Vardiya çalışan sayısı 3 ile 80 arasında olmalıdır.");
      return;
    }
    setSaving(true);
    try {
      const updated = await apiRequest<MyBranchOverviewResponse>("/api/analytics/my-branch/profile", {
        method: "PUT",
        body: JSON.stringify({ staff_count: Math.round(parsed) }),
      });
      setData(updated);
      setStaffCountInput(String(updated.operational.staff_count));
      setEditing(false);
      toast.success("Vardiya çalışan sayısı güncellendi. İş yükü ve bölge analizleri anında yenilendi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Vardiya çalışan sayısı güncellenemedi.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <div className="rounded-xl bg-error-primary p-6 text-sm text-error-primary ring-1 ring-error_subtle">
        {error || "Veri alınamadı."}
      </div>
    );
  }

  const maxSubIssue = data.top_sub_issues?.[0]?.count || 1;
  const maxProduct = data.top_products?.[0]?.count || 1;
  const topIssueTone =
    data.kpis.top_issue_rate >= 30 ? "error" : data.kpis.top_issue_rate >= 20 ? "warning" : "default";

  return (
    <div className="space-y-8">
      {/* Header + Inline Staff Editor grouped so collapse never snaps outer `space-y-8` margin */}
      <div data-tour="my-branch-hero">
        <header className="flex flex-col justify-between gap-4 border-b border-secondary pb-6 sm:flex-row sm:items-end">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-display-xs font-semibold tracking-tight text-primary">
                {data.branch.short_name} Şubesi
              </h1>
              <Badge color="gray" type="modern" size="sm" className="tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Star01 className="size-3.5 text-fg-warning-primary" />
                  {data.kpis.avg_rating.toFixed(2)}
                </span>
              </Badge>
              <InfoHelp
                title="Şubem Görünümü"
                text="Yalnızca kendi şubenize ait değerlendirmeleri, güncel operasyon verilerini ve atanan aksiyonları görüntülüyorsunuz."
              />
            </div>
            <p className="text-sm text-tertiary">
              {data.branch.address}
              <span className="mx-2 text-quaternary">·</span>
              <span className="tabular-nums">{data.kpis.total_reviews.toLocaleString("tr-TR")} müşteri yorumu</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              color="secondary"
              size="sm"
              iconLeading={Edit02}
              onPress={() => setEditing((v) => !v)}
            >
              {editing ? "Düzenlemeyi Kapat" : "Vardiya Kadrosunu Güncelle"}
            </Button>
            {data.kpis.waiting_my_action > 0 && (
              <Button
                color="primary"
                size="sm"
                iconLeading={BellRinging01}
                iconTrailing={ArrowRight}
                onPress={onOpenProcesses}
              >
                {data.kpis.waiting_my_action} Aksiyon Bekliyor
              </Button>
            )}
          </div>
        </header>

        <AnimatePresence initial={false}>
          {editing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={EASE_OUT_FAST}
              className="overflow-hidden"
            >
              <div className="pt-6">
                <div className="rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary">
                  <div className="mb-4 flex items-center gap-2">
                    <h2 className="text-md font-semibold text-primary">Güncel Vardiya Kadrosu</h2>
                    <InfoHelp text="Personel giriş-çıkışı veya vardiya değişimi olduğunda çalışan sayısını buradan güncelleyebilirsiniz." />
                  </div>
                  <form onSubmit={handleSaveStaff} className="flex flex-wrap items-end justify-between gap-4">
                    <div className="w-full max-w-xs">
                      <Input
                        label="Vardiya Çalışan Sayısı"
                        hint="Min. 3 – Maks. 80 kişi"
                        type="number"
                        size="sm"
                        isRequired
                        value={staffCountInput}
                        onChange={setStaffCountInput}
                        inputClassName="font-semibold tabular-nums"
                      />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Button
                        color="secondary"
                        size="sm"
                        onPress={() => {
                          setStaffCountInput(String(data.operational.staff_count));
                          setEditing(false);
                        }}
                      >
                        İptal
                      </Button>
                      <Button
                        type="submit"
                        color="primary"
                        size="sm"
                        isLoading={saving}
                        showTextWhileLoading
                        iconLeading={Save01}
                      >
                        {saving ? "Kaydediliyor..." : "Kaydet"}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 4 Spacious KPI Metric Tiles */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Şikâyet Oranı"
          value={data.kpis.top_issue_rate}
          decimals={1}
          prefix="%"
          count={topCategory?.neg_count}
          tone={topIssueTone}
          subtitle={data.kpis.top_issue_label}
          tooltip="Şubede en yüksek orana sahip şikâyet kategorisi. İlgili yorumları incelemek için tıklayın."
          onClick={
            topCategory
              ? () => openReviewsModal({ category: topCategory.category, sentiment: "negative" })
              : undefined
          }
        />
        <MetricCard
          label="Personel Yükü"
          value={data.operational.orders_per_staff}
          decimals={1}
          suffix=" sip./kişi"
          subtitle={`${data.operational.daily_orders.toLocaleString("tr-TR")} günlük sipariş`}
          tooltip="Günlük sipariş adedinin vardiya çalışan sayısına bölünmesiyle hesaplanır."
        />
        <MetricCard
          label="Vardiya Çalışanı"
          value={data.operational.staff_count}
          decimals={0}
          suffix=" kişi"
          subtitle={editing ? "Düzenleme açık" : "Güncellemek için tıklayın"}
          tooltip="Aktif vardiyadaki personel sayısı. Güncellendiğinde iş yükü anında yeniden hesaplanır."
          onClick={() => setEditing((v) => !v)}
        />
        <MetricCard
          label="Hazırlık Süresi"
          value={data.operational.avg_prep_minutes}
          decimals={1}
          suffix=" dk"
          subtitle={`${data.kpis.active_cases} açık aksiyon süreci`}
          tooltip="Ortalama mutfak sipariş hazırlık süresi."
          onClick={data.kpis.active_cases > 0 ? onOpenProcesses : undefined}
        />
      </div>

      {/* Row 1 (Airy 2-Column): Category Distribution + Platform Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="flex flex-col rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary lg:col-span-5">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-md font-semibold text-primary">Kategori Dağılımı</h2>
                <InfoHelp text="Tüm platformlardan gelen olumsuz yorumların kategorilere göre oranı. İlgili yorumları görmek için tıklayın." />
              </div>
              <p className="mt-0.5 text-xs text-tertiary">Olumsuz yorum oranı ve adet kırılımı</p>
            </div>
          </div>

          <div className="space-y-2">
            {data.category_breakdown.map((c) => {
              const severity = c.rate_pct >= 30 ? "error" : c.rate_pct >= 20 ? "warning" : "success";
              const barColor =
                severity === "error"
                  ? "bg-error-solid"
                  : severity === "warning"
                    ? "bg-warning-solid"
                    : "bg-success-solid";
              const rateColor =
                severity === "error"
                  ? "text-error-primary"
                  : severity === "warning"
                    ? "text-warning-primary"
                    : "text-primary";

              return (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => openReviewsModal({ category: c.category, sentiment: "negative" })}
                  className="group block w-full cursor-pointer rounded-lg px-3 py-2.5 text-left transition duration-100 ease-linear hover:bg-primary_hover"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-primary">
                      {severity === "error" ? (
                        <AlertOctagon className="size-4 shrink-0 text-fg-error-primary" />
                      ) : severity === "warning" ? (
                        <AlertCircle className="size-4 shrink-0 text-fg-warning-primary" />
                      ) : (
                        <CheckCircle className="size-4 shrink-0 text-fg-success-primary" />
                      )}
                      <span className="truncate">{c.label}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-tertiary">
                      <strong className={cx("font-semibold", rateColor)}>%{c.rate_pct.toFixed(1)}</strong>
                      <span className="text-quaternary">({c.neg_count})</span>
                      <ChevronRight className="size-3.5 text-quaternary opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cx("h-full rounded-full transition-all", barColor)}
                      style={{ width: `${Math.min(100, c.rate_pct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary lg:col-span-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-md font-semibold text-primary">Platform Bazında Seyir</h2>
                <InfoHelp text="İçi boş nokta ve kesikli çizgiler düşük örneklemli ayları gösterir; güven aralığı ipucunda yer alır." />
              </div>
              <p className="mt-0.5 text-xs text-tertiary">Aylık olumsuz yorum oranlarının kanallara göre eğilimi</p>
            </div>
          </div>

          <div className="flex-1">
            <PlatformTrendChart
              months={data.platform_time_series.months}
              platforms={data.platform_time_series.platforms}
              height={280}
            />
          </div>
        </section>
      </div>

      {/* Row 2 (Airy 2-Column): Channel Rates & Breakdowns (Monochrome Neutral Bars) + Recent Customer Reviews */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl bg-primary p-6 shadow-xs ring-1 ring-secondary lg:col-span-5">
          <div className="mb-5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-md font-semibold text-primary">Kanal Oranları & Alt Kırılımlar</h2>
              <InfoHelp text="Platform bazlı şikâyet oranları ile vardiya başı toplantısında öncelik vereceğiniz alt-sorun ve ürünler." />
            </div>
            <p className="mt-0.5 text-xs text-tertiary">İlgili yorumlara gitmek için herhangi bir alt başlığa tıklayın</p>
          </div>

          <div className="divide-y divide-secondary">
            {/* Channels */}
            <div className="pb-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-quaternary">
                Kanal Bazlı Şikâyet Oranı
              </h3>
              <div className="space-y-3">
                {(data.platform_breakdown ?? []).map((p) => (
                  <div key={p.platform}>
                    <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-primary">{p.label}</span>
                      <span className="text-tertiary">
                        <strong className="font-semibold text-primary">%{p.rate_pct.toFixed(1)}</strong>{" "}
                        <span className="text-quaternary">
                          ({p.neg_count}/{p.total})
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-neutral-900 transition-all dark:bg-neutral-100"
                        style={{ width: `${Math.min(100, p.rate_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Sub-Issues */}
            <div className="py-5">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-quaternary">
                En Sık Tekrarlayan Alt-Sorunlar
              </h3>
              <div className="space-y-1">
                {(data.top_sub_issues ?? []).slice(0, 5).map((item) => (
                  <button
                    key={item.sub_issue}
                    type="button"
                    onClick={() => openReviewsModal({ subIssue: item.sub_issue, sentiment: "negative" })}
                    className="group block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left transition hover:bg-primary_hover"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="truncate font-medium text-primary">{item.label}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-secondary">
                        {item.count}
                        <ChevronRight className="size-3.5 text-quaternary opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-neutral-600 transition-all dark:bg-neutral-400"
                        style={{ width: `${Math.max(10, (item.count / maxSubIssue) * 100)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Top Products */}
            <div className="pt-5">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-quaternary">
                En Çok Şikâyet Alan Ürünler
              </h3>
              <div className="space-y-1">
                {(data.top_products ?? []).slice(0, 5).map((item) => (
                  <button
                    key={item.product}
                    type="button"
                    onClick={() => openReviewsModal({ product: item.product, sentiment: "negative" })}
                    className="group block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left transition hover:bg-primary_hover"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="truncate font-medium text-primary">{item.product}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-secondary">
                        {item.count}
                        <ChevronRight className="size-3.5 text-quaternary opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-neutral-400 transition-all dark:bg-neutral-500"
                        style={{ width: `${Math.max(10, (item.count / maxProduct) * 100)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Recent Customer Reviews */}
        <section className="flex flex-col overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-secondary px-6 py-5">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-md font-semibold text-primary">Son Müşteri Yorumları</h2>
                <InfoHelp text="Şubenize son dönemde gelen olumsuz yorumlar ve öne çıkan müşteri ifadeleri." />
              </div>
              <p className="mt-0.5 text-xs text-tertiary">Öne çıkan şikâyet ifadeleri otomatik vurgulanır</p>
            </div>
            <Button
              color="secondary"
              size="sm"
              iconTrailing={ArrowRight}
              onPress={() => openReviewsModal({ sentiment: "all" })}
            >
              Tüm Yorumları Gör ({data.kpis.total_reviews.toLocaleString("tr-TR")})
            </Button>
          </div>

          {data.recent_reviews.length === 0 ? (
            <EmptyState
              icon={MessageChatSquare}
              size="sm"
              title="Henüz müşteri yorumu yok"
              description="Şubenize gelen yeni müşteri değerlendirmeleri burada listelenir."
            />
          ) : (
            <div className="divide-y divide-secondary">
              {data.recent_reviews.map((rev) => {
                const firstQuote = rev.aspects.find((a) => a.rationale_quote)?.rationale_quote ?? null;
                return (
                  <article key={rev.id} className="space-y-2.5 px-6 py-4 transition hover:bg-secondary_subtle">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center gap-2 text-tertiary">
                        <span className="font-semibold text-primary">{rev.review_code}</span>
                        <span className="text-quaternary">·</span>
                        <span>{rev.platform}</span>
                        <span className="text-quaternary">·</span>
                        <span>{rev.review_date}</span>
                        <span className="text-quaternary">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-primary">
                          <Star01 className="size-3.5 text-fg-warning-primary" />
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {rev.aspects.map((a) => (
                          <Badge key={a.id} size="sm" type="modern" color="gray">
                            {a.category_label}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed text-secondary">
                      <HighlightQuote text={rev.text} quote={firstQuote} />
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <BranchReviewsModal
        open={reviewsModalOpen}
        onClose={() => setReviewsModalOpen(false)}
        branchId={data.branch.id}
        branchName={data.branch.short_name}
        preset={modalPreset}
      />
    </div>
  );
}
