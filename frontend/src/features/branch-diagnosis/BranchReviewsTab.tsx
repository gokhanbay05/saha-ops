import { useAutoAnimate } from "@formkit/auto-animate/react";
import { ChevronLeft, ChevronRight, MessageChatSquare, Star01 } from "@untitledui/icons";
import type { PaginatedReviewsResponse } from "../../types/api";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { HighlightQuote, InfoHelp } from "@/components/domain";
import {
  ReviewFilterBar,
  type ReviewFilterOptions,
  type ReviewFilterValues,
} from "../../components/reviews/ReviewFilterBar";

interface BranchReviewsTabProps {
  reviews: PaginatedReviewsResponse | null;
  filters: ReviewFilterValues;
  filterOptions: ReviewFilterOptions;
  onFiltersChange: (patch: Partial<ReviewFilterValues>) => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
}

/**
 * Tab 2 of Branch Analysis: clean divided customer review stream with canonical
 * ReviewFilterBar and HighlightQuote rationale spans (zero heavy nested cards).
 */
export function BranchReviewsTab({
  reviews,
  filters,
  filterOptions,
  onFiltersChange,
  onResetFilters,
  onPageChange,
}: BranchReviewsTabProps) {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 180 });

  const totalCount = reviews?.total ?? 0;
  const items = reviews?.items ?? [];

  return (
    <section data-tour="branch-reviews-panel" className="overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary">
      {/* Header + Canonical Filter Bar */}
      <div className="space-y-4 border-b border-secondary px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-md font-semibold text-primary">Müşteri Yorumları</h2>
            <Badge color="gray" type="modern" size="sm" className="tabular-nums">
              {totalCount.toLocaleString("tr-TR")}
            </Badge>
            <InfoHelp text="Analiz sekmesindeki Alt-Sorun veya Ürün çubuklarına tıklayarak ya da aşağıdaki filtrelerle yorumları daraltabilirsiniz." />
          </div>
          <p className="mt-0.5 text-sm text-tertiary">
            Vurgulanan bölümler modelin ilgili kategoriyi seçerken dayandığı birebir müşteri ifadeleridir.
          </p>
        </div>

        <ReviewFilterBar
          values={filters}
          onChange={onFiltersChange}
          onReset={onResetFilters}
          options={filterOptions}
        />
      </div>

      {/* Clean Divided Review Stream */}
      <div ref={listRef} className="divide-y divide-secondary">
        {items.map((rev) => {
          const matchingQuote =
            rev.aspects
              .filter((a) => {
                const catOk = filters.category === "ALL" || a.category === filters.category;
                const sentOk = filters.sentiment === "all" || a.sentiment === filters.sentiment;
                return catOk && sentOk;
              })
              .map((a) => a.rationale_quote)
              .find((q) => Boolean(q && q.trim())) ?? null;

          const visibleAspects = rev.aspects.filter(
            (a) => filters.sentiment === "all" || a.sentiment === filters.sentiment,
          );

          return (
            <article key={rev.id} className="space-y-2.5 px-5 py-4 transition-colors hover:bg-secondary_subtle">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-2 text-tertiary">
                  <span className="font-semibold text-primary">{rev.review_code}</span>
                  <span className="text-quaternary">·</span>
                  <span>{rev.platform_label}</span>
                  <span className="text-quaternary">·</span>
                  <span>{rev.review_date}</span>
                  <span className="text-quaternary">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    <Star01 className="size-3.5 text-fg-warning-secondary" />
                    {rev.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleAspects.map((a) => (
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
                    <Badge key={prod} size="sm" type="modern" color="gray">
                      {prod}
                    </Badge>
                  ))}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-primary">
                <HighlightQuote text={rev.text} quote={matchingQuote} />
              </p>
            </article>
          );
        })}

        {reviews && items.length === 0 && (
          <EmptyState
            icon={MessageChatSquare}
            title="Seçilen filtrelere uygun yorum bulunamadı"
            description="Filtreleri gevşeterek veya sıfırlayarak diğer müşteri yorumlarını görüntüleyebilirsiniz."
            action={
              <Button color="secondary" size="sm" onPress={onResetFilters}>
                Filtreleri Sıfırla
              </Button>
            }
          />
        )}
      </div>

      {/* Pagination Footer */}
      {reviews && reviews.total_pages > 1 && (
        <div className="flex items-center justify-between border-t border-secondary bg-secondary_subtle px-5 py-3 text-xs text-tertiary tabular-nums">
          <span>
            Sayfa <strong className="font-semibold text-primary">{reviews.page}</strong> /{" "}
            {reviews.total_pages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              color="secondary"
              size="sm"
              isDisabled={reviews.page <= 1}
              onPress={() => onPageChange(Math.max(1, reviews.page - 1))}
              iconLeading={ChevronLeft}
            >
              Önceki
            </Button>
            <Button
              color="secondary"
              size="sm"
              isDisabled={reviews.page >= reviews.total_pages}
              onPress={() => onPageChange(Math.min(reviews.total_pages, reviews.page + 1))}
              iconTrailing={ChevronRight}
            >
              Sonraki
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
