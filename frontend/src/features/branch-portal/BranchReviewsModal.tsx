import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { MessageChatSquare, RefreshCcw01, RefreshCw01, SearchLg, Star01 } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import type { PaginatedReviewsResponse, ReviewItem } from "@/types/api";
import { Button } from "@/components/base/buttons/button";
import { Badge } from "@/components/base/badges/badges";
import { Input } from "@/components/base/input/input";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { AppModal, HighlightQuote, SearchableSelect, type SearchableOption } from "@/components/domain";

export interface ReviewsModalPreset {
  category?: string;
  subIssue?: string;
  product?: string;
  sentiment?: "all" | "negative" | "neutral" | "positive";
}

interface BranchReviewsModalProps {
  open: boolean;
  onClose: () => void;
  branchId: number;
  branchName: string;
  preset: ReviewsModalPreset | null;
}

interface FilterOptionsResponse {
  categories: { key: string; label: string; short: string }[];
  sub_issues: { value: string; count: number }[];
  products: { value: string; count: number }[];
  platforms: { key: string; label: string }[];
}

interface FilterState {
  search: string;
  category: string;
  subIssue: string;
  product: string;
  platform: string;
  sentiment: string;
}

const MODAL_PAGE_SIZE = 15;

const DEFAULT_FILTERS: FilterState = {
  search: "",
  category: "ALL",
  subIssue: "",
  product: "",
  platform: "all",
  sentiment: "all",
};

const DEFAULT_CATEGORIES = [
  { key: "Siparis_Dogrulugu_Eksik", label: "Sipariş Doğruluğu & Eksik Ürün", short: "Sipariş / Eksik" },
  { key: "Sicaklik_Tazelik_Paketleme", label: "Sıcaklık, Tazelik & Paketleme", short: "Sıcaklık / Paket" },
  { key: "Teslimat_Hizi_Kurye", label: "Teslimat Hızı & Kurye", short: "Hız / Kurye" },
  { key: "Urun_Lezzet_Hijyen", label: "Ürün Lezzeti & Hijyen", short: "Lezzet / Hijyen" },
  { key: "Fiyat_Porsiyon_Deger", label: "Fiyat, Porsiyon & Değer", short: "Fiyat / Porsiyon" },
  { key: "Platform_Destek_Iade", label: "Platform, Destek & İade", short: "Platform / İade" },
];

const DEFAULT_PLATFORMS = [
  { key: "yemeksepeti", label: "Yemeksepeti" },
  { key: "trendyol_yemek", label: "Trendyol Yemek" },
  { key: "migros_yemek", label: "Migros Yemek" },
];

const SENTIMENT_OPTIONS: SearchableOption[] = [
  { value: "all", label: "Tüm Duygular" },
  { value: "negative", label: "Olumsuz" },
  { value: "neutral", label: "Nötr" },
  { value: "positive", label: "Olumlu" },
];

/**
 * Full-branch infinite-scroll review explorer modal built on Untitled UI AppModal,
 * clean filter bar, IntersectionObserver, and AutoAnimate.
 */
export function BranchReviewsModal({
  open,
  onClose,
  branchId,
  branchName,
  preset,
}: BranchReviewsModalProps) {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 160 });

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterOptions, setFilterOptions] = useState<FilterOptionsResponse>({
    categories: [],
    sub_issues: [],
    products: [],
    platforms: [],
  });

  const [items, setItems] = useState<ReviewItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef(0);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setFilters({
      ...DEFAULT_FILTERS,
      category: preset?.category ?? "ALL",
      sentiment: preset?.sentiment ?? "all",
      subIssue: preset?.subIssue ?? "",
      product: preset?.product ?? "",
    });
    setDebouncedSearch("");
    setError(null);
  }, [open, preset]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(filters.search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  useEffect(() => {
    if (!open || !branchId) return;
    const qs =
      filters.category && filters.category !== "ALL"
        ? `?category=${encodeURIComponent(filters.category)}`
        : "";
    apiRequest<FilterOptionsResponse>(`/api/analytics/filter-options${qs}`)
      .then(setFilterOptions)
      .catch(() => {});
  }, [open, branchId, filters.category]);

  const buildUrl = useCallback(
    (targetPage: number) => {
      const params = new URLSearchParams({
        branch_id: String(branchId),
        category: filters.category || "ALL",
        platform: filters.platform || "all",
        sentiment: filters.sentiment || "all",
        page: String(targetPage),
        page_size: String(MODAL_PAGE_SIZE),
      });
      if (filters.subIssue) params.set("sub_issue", filters.subIssue);
      if (filters.product) params.set("product", filters.product);
      if (debouncedSearch) params.set("search", debouncedSearch);
      return `/api/analytics/reviews?${params.toString()}`;
    },
    [
      branchId,
      filters.category,
      filters.platform,
      filters.sentiment,
      filters.subIssue,
      filters.product,
      debouncedSearch,
    ],
  );

  useEffect(() => {
    if (!open || !branchId) return;
    const seq = ++requestSeqRef.current;
    loadingMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);

    apiRequest<PaginatedReviewsResponse>(buildUrl(1))
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        setItems(res.items);
        setPage(res.page);
        setTotalPages(res.total_pages);
        setTotal(res.total);
      })
      .catch((err) => {
        if (seq !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Yorumlar yüklenemedi.");
        setItems([]);
        setTotal(0);
        setPage(1);
        setTotalPages(1);
      })
      .finally(() => {
        if (seq === requestSeqRef.current) setLoading(false);
      });
  }, [open, branchId, buildUrl]);

  const loadNextPage = useCallback(() => {
    if (!open || loading || loadingMoreRef.current || page >= totalPages) return;
    const seq = requestSeqRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    apiRequest<PaginatedReviewsResponse>(buildUrl(page + 1))
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
        });
        setPage(res.page);
        setTotalPages(res.total_pages);
        setTotal(res.total);
      })
      .catch((err) => {
        if (seq === requestSeqRef.current) {
          setError(err instanceof Error ? err.message : "Devamı yüklenemedi.");
        }
      })
      .finally(() => {
        if (seq === requestSeqRef.current) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        }
      });
  }, [open, loading, page, totalPages, buildUrl]);

  useEffect(() => {
    if (!open || !sentinelRef.current) return;
    const sentinel = sentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadNextPage();
      },
      { root: sentinel.closest(".overflow-y-auto"), rootMargin: "180px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, loadNextPage, items.length]);

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setDebouncedSearch("");
  };

  const categoryOpts = useMemo<SearchableOption[]>(() => {
    const list = filterOptions.categories.length > 0 ? filterOptions.categories : DEFAULT_CATEGORIES;
    return [{ value: "ALL", label: "Tüm Sorunlar" }, ...list.map((c) => ({ value: c.key, label: c.label }))];
  }, [filterOptions.categories]);

  const subIssueOpts = useMemo<SearchableOption[]>(
    () => [
      { value: "", label: "Tüm Alt-Sorunlar" },
      ...filterOptions.sub_issues.map((s) => ({ value: s.value, label: s.value, badge: s.count })),
    ],
    [filterOptions.sub_issues],
  );

  const productOpts = useMemo<SearchableOption[]>(
    () => [
      { value: "", label: "Tüm Ürünler" },
      ...filterOptions.products.map((p) => ({ value: p.value, label: p.value, badge: p.count })),
    ],
    [filterOptions.products],
  );

  const platformOpts = useMemo<SearchableOption[]>(() => {
    const list = filterOptions.platforms.length > 0 ? filterOptions.platforms : DEFAULT_PLATFORMS;
    return [{ value: "all", label: "Tüm Kanallar" }, ...list.map((p) => ({ value: p.key, label: p.label }))];
  }, [filterOptions.platforms]);

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.category !== "ALL" ||
      filters.platform !== "all" ||
      filters.sentiment !== "all" ||
      filters.subIssue ||
      filters.product,
  );

  const filterBar = (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="min-w-[190px] flex-1 sm:max-w-[240px]">
        <Input
          size="sm"
          icon={SearchLg}
          value={filters.search}
          onChange={(val) => setFilters((prev) => ({ ...prev, search: val }))}
          placeholder="Yorum metninde ara..."
        />
      </div>

      <SearchableSelect
        size="sm"
        value={filters.category}
        onChange={(val) => setFilters((prev) => ({ ...prev, category: val }))}
        options={categoryOpts}
        placeholder="Tüm Sorunlar"
        searchPlaceholder="Sorun kategorisi ara..."
        className="w-[180px]"
        dropdownMinWidth={240}
        ariaLabel="Kategori filtresi"
      />

      <SearchableSelect
        size="sm"
        value={filters.subIssue}
        onChange={(val) => setFilters((prev) => ({ ...prev, subIssue: val }))}
        options={subIssueOpts}
        placeholder="Tüm Alt-Sorunlar"
        searchPlaceholder="Alt-sorun ara..."
        className="w-[160px]"
        dropdownMinWidth={220}
        ariaLabel="Alt-sorun filtresi"
      />

      <SearchableSelect
        size="sm"
        value={filters.product}
        onChange={(val) => setFilters((prev) => ({ ...prev, product: val }))}
        options={productOpts}
        placeholder="Tüm Ürünler"
        searchPlaceholder="Ürün ara..."
        className="w-[145px]"
        dropdownMinWidth={200}
        ariaLabel="Ürün filtresi"
      />

      <SearchableSelect
        size="sm"
        value={filters.platform}
        onChange={(val) => setFilters((prev) => ({ ...prev, platform: val }))}
        options={platformOpts}
        placeholder="Tüm Kanallar"
        searchPlaceholder="Kanal ara..."
        className="w-[140px]"
        ariaLabel="Platform filtresi"
      />

      <SearchableSelect
        size="sm"
        value={filters.sentiment}
        onChange={(val) => setFilters((prev) => ({ ...prev, sentiment: val }))}
        options={SENTIMENT_OPTIONS}
        placeholder="Tüm Duygular"
        searchPlaceholder="Duygu ara..."
        className="w-[130px]"
        ariaLabel="Duygu filtresi"
      />

      {hasActiveFilters && (
        <Button
          color="tertiary"
          size="sm"
          iconLeading={RefreshCcw01}
          onPress={resetFilters}
        >
          Temizle
        </Button>
      )}
    </div>
  );

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="xl"
      title="Tüm Şube Yorumları"
      subtitle={`${branchName} Şubesi · ${loading ? "Yükleniyor..." : `${total.toLocaleString("tr-TR")} yorum`}`}
      stickyHeader={filterBar}
    >

      {error && (
        <div className="mb-4 rounded-xl bg-error-primary px-4 py-3 text-sm text-error-primary ring-1 ring-error_subtle">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center gap-2 text-sm text-tertiary">
          <RefreshCw01 className="size-4 animate-spin text-fg-quaternary" />
          <span>Yorumlar yükleniyor...</span>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageChatSquare}
          size="sm"
          title="Eşleşen yorum bulunamadı"
          description="Seçilen filtrelere uygun müşteri yorumu bulunamadı."
          action={
            hasActiveFilters ? (
              <Button color="secondary" size="sm" onPress={resetFilters}>
                Filtreleri Temizle
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div ref={listRef} className="divide-y divide-secondary rounded-xl ring-1 ring-secondary">
          {items.map((rev) => {
            const matchingQuote =
              rev.aspects.find(
                (a) =>
                  a.rationale_quote &&
                  (filters.sentiment === "all" || a.sentiment === filters.sentiment) &&
                  (filters.category === "ALL" || a.category === filters.category),
              )?.rationale_quote ?? null;

            return (
              <article key={rev.id} className="space-y-2.5 bg-primary px-5 py-4 first:rounded-t-xl last:rounded-b-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-2 text-tertiary">
                    <span className="font-semibold text-primary">{rev.review_code}</span>
                    <span className="text-quaternary">·</span>
                    <span>{rev.platform_label}</span>
                    <span className="text-quaternary">·</span>
                    <span>{rev.review_date}</span>
                    <span className="text-quaternary">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-primary">
                      <Star01 className="size-3.5 text-fg-warning-primary" />
                      {rev.rating.toFixed(1)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {rev.aspects.map((a) => (
                      <Badge
                        key={a.id}
                        size="sm"
                        type="pill-color"
                        color={
                          a.sentiment === "positive"
                            ? "success"
                            : a.sentiment === "negative"
                              ? "error"
                              : "gray"
                        }
                      >
                        {a.sub_issue ? a.sub_issue.replace(/_/g, " ") : a.category_label}
                      </Badge>
                    ))}
                    {rev.mentioned_products?.map((prod) => (
                      <Badge key={prod} size="sm" type="pill-color" color="warning">
                        {prod}
                      </Badge>
                    ))}
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-secondary">
                  <HighlightQuote text={rev.text} quote={matchingQuote} />
                </p>
              </article>
            );
          })}
        </div>
      )}

      <div ref={sentinelRef} className="py-5 text-center">
        {loadingMore ? (
          <div className="inline-flex items-center gap-2 text-xs text-tertiary">
            <RefreshCw01 className="size-3.5 animate-spin text-fg-quaternary" />
            <span>Daha fazla yorum yükleniyor...</span>
          </div>
        ) : (
          !loading &&
          items.length > 0 &&
          page >= totalPages && (
            <span className="text-xs text-quaternary tabular-nums">
              Tüm {total.toLocaleString("tr-TR")} yorum listelendi
            </span>
          )
        )}
      </div>
    </AppModal>
  );
}
