import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, ClipboardCheck, LineChartUp02, MessageChatSquare, Stars02 } from "@untitledui/icons";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type {
  AiRecommendationRecord,
  AiRecommendationResponse,
  BranchDiagnosisResponse,
  PaginatedReviewsResponse,
} from "../../types/api";
import { EASE_OUT_FAST, PAGE_TRANSITION_VARIANTS } from "../../lib/motion";
import { cx } from "@/utils/cx";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Tabs } from "@/components/application/tabs/tabs";
import { BranchDiagnosisSkeleton } from "@/components/domain";
import type {
  ReviewFilterOptions,
  ReviewFilterValues,
} from "../../components/reviews/ReviewFilterBar";
import { BranchSummaryHero } from "./BranchSummaryHero";
import { BranchAnalyticsTab } from "./BranchAnalyticsTab";
import { BranchReviewsTab } from "./BranchReviewsTab";
import { BranchSolutionTab } from "./BranchSolutionTab";

interface BranchDiagnosisPageProps {
  branchId: number;
  category: string;
  onChangeBranch: (branchId: number) => void;
  onChangeCategory: (category: string) => void;
  onBackToIssues: () => void;
  onOpenProcess?: (caseId: number) => void;
  onCaseCreated: (caseId: number) => void;
}

type DiagnosisSubTab = "analytics" | "reviews" | "solution";

const EMPTY_OPTIONS: ReviewFilterOptions = {
  categories: [],
  sub_issues: [],
  products: [],
  platforms: [],
};

const BASE_FILTERS: ReviewFilterValues = {
  search: "",
  category: "ALL",
  subIssue: "",
  product: "",
  platform: "all",
  sentiment: "all",
};

/**
 * Branch Analysis orchestrator: keeps the airy BranchSummaryHero above a centered
 * Untitled UI button-border Tabs workspace (Analytics, Reviews, AI Solution & Action).
 */
export function BranchDiagnosisPage({
  branchId,
  category,
  onChangeBranch,
  onChangeCategory,
  onBackToIssues,
  onOpenProcess,
  onCaseCreated,
}: BranchDiagnosisPageProps) {
  const { user } = useAuth();
  const isOverview = category === "ALL";

  const [activeSubTab, setActiveSubTab] = useState<DiagnosisSubTab>("analytics");
  const [xMetric, setXMetric] = useState("orders_per_staff");
  const [data, setData] = useState<BranchDiagnosisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviews, setReviews] = useState<PaginatedReviewsResponse | null>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [filterOptions, setFilterOptions] = useState<ReviewFilterOptions>(EMPTY_OPTIONS);
  const [reviewFilters, setReviewFilters] = useState<ReviewFilterValues>({
    ...BASE_FILTERS,
    category: category || "ALL",
  });

  const [aiRecord, setAiRecord] = useState<AiRecommendationRecord | null>(null);
  const [aiConfigured, setAiConfigured] = useState(true);

  // Fetch main branch diagnosis payload
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<BranchDiagnosisResponse>(
      `/api/analytics/branch-diagnosis?branch_id=${branchId}&category=${encodeURIComponent(category)}&x_metric=${encodeURIComponent(xMetric)}`,
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Şube analizi yüklenemedi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchId, category, xMetric]);

  // Fetch canonical review filter options for the active branch
  useEffect(() => {
    let active = true;
    apiRequest<ReviewFilterOptions>(
      `/api/analytics/filter-options?branch_id=${encodeURIComponent(String(branchId))}`,
    )
      .then((res) => active && setFilterOptions(res))
      .catch(() => active && setFilterOptions(EMPTY_OPTIONS));
    return () => {
      active = false;
    };
  }, [branchId]);

  // Keep review category synced with active branch/category
  useEffect(() => {
    setReviewFilters((prev) => ({
      ...prev,
      category: category || "ALL",
      subIssue: "",
      product: "",
    }));
  }, [branchId, category]);

  useEffect(() => {
    setReviewPage(1);
  }, [branchId, reviewFilters]);

  // Fetch paginated reviews for the Reviews tab
  useEffect(() => {
    const params = new URLSearchParams({
      branch_id: String(branchId),
      category: reviewFilters.category || "ALL",
      platform: reviewFilters.platform || "all",
      sentiment: reviewFilters.sentiment || "all",
      page: String(reviewPage),
      page_size: "8",
    });
    if (reviewFilters.search.trim()) params.set("search", reviewFilters.search.trim());
    if (reviewFilters.subIssue) params.set("sub_issue", reviewFilters.subIssue);
    if (reviewFilters.product) params.set("product", reviewFilters.product);

    apiRequest<PaginatedReviewsResponse>(`/api/analytics/reviews?${params.toString()}`)
      .then(setReviews)
      .catch(() => setReviews(null));
  }, [branchId, reviewFilters, reviewPage]);

  // Check cached AI recommendation (0 API cost)
  useEffect(() => {
    if (isOverview) {
      setAiRecord(null);
      return;
    }
    let active = true;
    setAiRecord(null);
    apiRequest<AiRecommendationResponse>(
      `/api/ai/recommendation?branch_id=${branchId}&category=${encodeURIComponent(category)}`,
    )
      .then((res) => {
        if (!active) return;
        setAiRecord(res.recommendation_record);
        setAiConfigured(res.ai_status.configured);
      })
      .catch(() => active && setAiRecord(null));
    return () => {
      active = false;
    };
  }, [branchId, category, isOverview]);

  if (loading && !data) {
    return <BranchDiagnosisSkeleton />;
  }

  if (error && !data) {
    return (
      <div className="rounded-xl bg-error-primary p-6 text-sm text-error-primary ring-1 ring-error_subtle">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl bg-error-primary p-6 text-sm text-error-primary ring-1 ring-error_subtle">
        Veri alınamadı.
      </div>
    );
  }

  const effectiveCategory = data.selected_category || category;
  const effectiveIsOverview = effectiveCategory === "ALL";
  const reviewCount = reviews?.total ?? 0;
  const openCases = data.branch_open_cases ?? [];
  const activeCase =
    openCases.find((c) => !effectiveIsOverview && c.category === effectiveCategory) ??
    openCases[0] ??
    null;

  return (
    <div
      className={cx(
        "space-y-6 transition-opacity duration-200",
        loading ? "opacity-75" : "opacity-100",
      )}
    >
      <BranchSummaryHero
        data={data}
        category={effectiveCategory}
        onChangeBranch={onChangeBranch}
        onChangeCategory={onChangeCategory}
        onBackToIssues={onBackToIssues}
        onOpenReviews={() => setActiveSubTab("reviews")}
      />

      {/* Centered Sub-Navigation + Subtle Contextual Active Action Shortcut */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden w-40 lg:block" aria-hidden="true" />
        <Tabs
          selectedKey={activeSubTab}
          onSelectionChange={(key) => setActiveSubTab(String(key) as DiagnosisSubTab)}
          className="w-auto"
        >
          <Tabs.List aria-label="Şube analizi sekmeleri" type="button-border" size="sm">
            <Tabs.Item id="analytics" icon={LineChartUp02}>
              Analiz & Grafikler
            </Tabs.Item>
            <Tabs.Item id="reviews" icon={MessageChatSquare}>
              <span>Müşteri Yorumları</span>
              <span className="text-xs font-medium text-tertiary tabular-nums">
                ({reviewCount.toLocaleString("tr-TR")})
              </span>
            </Tabs.Item>
            <Tabs.Item id="solution" icon={Stars02}>
              <span>AI Çözüm & Aksiyon</span>
              {effectiveIsOverview ? (
                <Badge size="sm" type="modern" color="gray" className="hidden md:flex">
                  Kategori Seç
                </Badge>
              ) : aiRecord ? (
                <Badge size="sm" type="pill-color" color="success" className="hidden md:flex">
                  Hazır
                </Badge>
              ) : null}
            </Tabs.Item>
          </Tabs.List>
        </Tabs>

        <div className="flex min-w-[160px] justify-end">
          {activeCase && onOpenProcess && (
            <Tooltip
              title={`${activeCase.case_code} · ${activeCase.title}`}
              delay={200}
              placement="bottom end"
            >
              <Button
                color="link-gray"
                size="sm"
                iconLeading={ClipboardCheck}
                iconTrailing={ArrowUpRight}
                onPress={() => onOpenProcess(activeCase.id)}
              >
                {openCases.length} aktif aksiyon
              </Button>
            </Tooltip>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${effectiveCategory}-${activeSubTab}`}
          variants={PAGE_TRANSITION_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={EASE_OUT_FAST}
        >
          {activeSubTab === "analytics" && (
            <BranchAnalyticsTab
              data={data}
              isOverview={effectiveIsOverview}
              xMetric={xMetric}
              onChangeXMetric={setXMetric}
              onChangeBranch={onChangeBranch}
              onChangeCategory={onChangeCategory}
              onFilterBySubIssue={(subIssue) => {
                setReviewFilters((prev) => ({ ...prev, product: "", subIssue }));
                setActiveSubTab("reviews");
              }}
              onFilterByProduct={(product) => {
                setReviewFilters((prev) => ({ ...prev, subIssue: "", product }));
                setActiveSubTab("reviews");
              }}
            />
          )}

          {activeSubTab === "reviews" && (
            <BranchReviewsTab
              reviews={reviews}
              filters={reviewFilters}
              filterOptions={filterOptions}
              onFiltersChange={(patch) => setReviewFilters((prev) => ({ ...prev, ...patch }))}
              onResetFilters={() => setReviewFilters(BASE_FILTERS)}
              onPageChange={setReviewPage}
            />
          )}

          {activeSubTab === "solution" && (
            <BranchSolutionTab
              data={data}
              isOverview={effectiveIsOverview}
              userRole={user?.role}
              aiRecord={aiRecord}
              aiConfigured={aiConfigured}
              onAiSynced={(rec, cfg) => {
                setAiRecord(rec);
                setAiConfigured(cfg);
              }}
              onSelectCategory={onChangeCategory}
              onCaseCreated={onCaseCreated}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
