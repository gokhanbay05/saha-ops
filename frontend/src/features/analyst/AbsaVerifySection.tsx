import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { Check, CheckCircle, ChevronLeft, ChevronRight, Plus, Star01, Trash01, XClose } from '@untitledui/icons'
import { apiRequest } from '@/api/client'
import { useToast } from '@/context/ToastContext'
import type { PaginatedReviewsResponse, ReviewAspectItem } from '@/types/api'
import { BadgeWithIcon } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { SearchableSelect, type SearchableOption } from '@/components/domain'
import { EmptyState } from '@/components/application/empty-state/empty-state'
import {
  ReviewFilterBar,
  type ReviewFilterOptions,
  type ReviewFilterValues,
} from '@/components/reviews/ReviewFilterBar'
import { cx } from '@/utils/cx'

export interface AbsaVerifySectionProps {
  branches: { id: number; short_name: string }[]
  verifiedCount: number
  onDataChanged: () => void
}

interface AspectDraft {
  category: string
  sentiment: string
  sub_issue: string
  rationale_quote: string
}

const CATEGORY_OPTIONS: SearchableOption[] = [
  { value: 'Siparis_Dogrulugu_Eksik', label: 'Sipariş Doğruluğu & Eksik Ürün' },
  { value: 'Sicaklik_Tazelik_Paketleme', label: 'Sıcaklık, Tazelik & Paketleme' },
  { value: 'Teslimat_Hizi_Kurye', label: 'Teslimat Hızı & Kurye' },
  { value: 'Urun_Lezzet_Hijyen', label: 'Ürün Lezzeti & Hijyen' },
  { value: 'Fiyat_Porsiyon_Deger', label: 'Fiyat, Porsiyon & Değer' },
  { value: 'Platform_Destek_Iade', label: 'Platform, Destek & İade' },
  { value: 'Belirsiz', label: 'Belirsiz / Genel' },
]

const SENTIMENT_OPTIONS: SearchableOption[] = [
  { value: 'negative', label: 'Olumsuz' },
  { value: 'positive', label: 'Olumlu' },
  { value: 'neutral', label: 'Nötr' },
]

const EMPTY_OPTIONS: ReviewFilterOptions = { categories: [], sub_issues: [], products: [], platforms: [] }
const INITIAL_FILTERS: ReviewFilterValues = {
  search: '',
  category: 'ALL',
  subIssue: '',
  product: '',
  platform: 'all',
  sentiment: 'all',
  branchId: '',
  verified: 'all',
}
const EMPTY_DRAFT: AspectDraft = {
  category: 'Siparis_Dogrulugu_Eksik',
  sentiment: 'negative',
  sub_issue: '',
  rationale_quote: '',
}

/** Editable fields shared by existing aspect rows and the inline "new label" row. */
function AspectFields({
  draft,
  onChange,
  subIssueOptions,
  actions,
  className,
}: {
  draft: AspectDraft
  onChange: (next: AspectDraft) => void
  subIssueOptions: SearchableOption[]
  actions: ReactNode
  className?: string
}) {
  const options = useMemo(() => {
    const trimmed = draft.sub_issue.trim()
    if (!trimmed) return subIssueOptions
    const exists = subIssueOptions.some(
      (o) => o.value.toLocaleLowerCase('tr') === trimmed.toLocaleLowerCase('tr'),
    )
    return exists ? subIssueOptions : [{ value: trimmed, label: trimmed }, ...subIssueOptions]
  }, [draft.sub_issue, subIssueOptions])

  return (
    <div
      className={cx(
        'grid grid-cols-1 gap-2 rounded-lg p-3 md:grid-cols-12 md:items-center',
        className,
      )}
    >
      <SearchableSelect
        value={draft.category}
        onChange={(v) => onChange({ ...draft, category: v })}
        options={CATEGORY_OPTIONS}
        placeholder="Kategori"
        searchPlaceholder="Kategori ara..."
        ariaLabel="Kategori"
        dropdownMinWidth={240}
        className="w-full md:col-span-3"
      />
      <SearchableSelect
        value={draft.sentiment}
        onChange={(v) => onChange({ ...draft, sentiment: v })}
        options={SENTIMENT_OPTIONS}
        placeholder="Duygu"
        searchPlaceholder="Duygu ara..."
        ariaLabel="Duygu"
        dropdownMinWidth={150}
        className="w-full md:col-span-2"
      />
      <SearchableSelect
        allowCreate
        clearable
        value={draft.sub_issue}
        onChange={(v) => onChange({ ...draft, sub_issue: v })}
        options={options}
        placeholder="Alt-sorun seç / ekle"
        searchPlaceholder="Alt-sorun ara veya yeni yaz..."
        ariaLabel="Alt-sorun"
        dropdownMinWidth={230}
        className="w-full md:col-span-2"
      />
      <div className="md:col-span-3">
        <Input
          size="sm"
          aria-label="Kanıt ifadesi"
          value={draft.rationale_quote}
          onChange={(v) => onChange({ ...draft, rationale_quote: v })}
          placeholder="Kanıt ifadesi / alıntı..."
        />
      </div>
      <div className="flex items-center justify-end gap-1.5 md:col-span-2">{actions}</div>
    </div>
  )
}

function AspectEditorRow({
  aspect,
  busy,
  subIssueOptions,
  onSave,
  onDelete,
}: {
  aspect: ReviewAspectItem
  busy: boolean
  subIssueOptions: SearchableOption[]
  onSave: (id: number, payload: AspectDraft) => Promise<void>
  onDelete: (id: number) => Promise<void>
}) {
  const toDraft = useCallback(
    (): AspectDraft => ({
      category: aspect.category,
      sentiment: aspect.sentiment,
      sub_issue: aspect.sub_issue || '',
      rationale_quote: aspect.rationale_quote || '',
    }),
    [aspect.category, aspect.sentiment, aspect.sub_issue, aspect.rationale_quote],
  )
  const [draft, setDraft] = useState<AspectDraft>(toDraft)

  useEffect(() => {
    setDraft(toDraft())
  }, [aspect.id, toDraft])

  const isDirty =
    draft.category !== aspect.category ||
    draft.sentiment !== aspect.sentiment ||
    draft.sub_issue.trim() !== (aspect.sub_issue || '').trim() ||
    draft.rationale_quote.trim() !== (aspect.rationale_quote || '').trim()
  const isVerifiedClean = Boolean(aspect.verified_by_analyst) && !isDirty

  return (
    <AspectFields
      draft={draft}
      onChange={setDraft}
      subIssueOptions={subIssueOptions}
      className="bg-secondary_subtle ring-1 ring-secondary"
      actions={
        <>
          <Button
            size="sm"
            color={isDirty ? 'primary' : 'secondary'}
            isDisabled={busy}
            iconLeading={Check}
            onPress={() => onSave(aspect.id, { ...draft, sub_issue: draft.sub_issue.trim() })}
            className={isVerifiedClean ? 'text-success-primary' : undefined}
          >
            {isDirty ? 'Kaydet' : isVerifiedClean ? 'Doğrulandı' : 'Doğrula'}
          </Button>
          <Button
            size="sm"
            color="tertiary-destructive"
            isDisabled={busy}
            aria-label="Etiketi sil"
            iconLeading={Trash01}
            onPress={() => onDelete(aspect.id)}
          />
        </>
      }
    />
  )
}

/**
 * Human-in-the-loop ABSA label verification queue.
 * Verification is silent and immediately drops a fully verified review from the "Doğrulanmamış" view.
 */
export function AbsaVerifySection({ branches, verifiedCount, onDataChanged }: AbsaVerifySectionProps) {
  const { toast } = useToast()
  const [reviewsListRef] = useAutoAnimate<HTMLDivElement>()

  const [reviews, setReviews] = useState<PaginatedReviewsResponse | null>(null)
  const reviewsRef = useRef<PaginatedReviewsResponse | null>(null)
  reviewsRef.current = reviews
  const reqIdRef = useRef(0)

  const [loadingReviews, setLoadingReviews] = useState(false)
  const [reviewPage, setReviewPage] = useState(1)
  const [filterOptions, setFilterOptions] = useState<ReviewFilterOptions>(EMPTY_OPTIONS)
  const [customSubIssues, setCustomSubIssues] = useState<string[]>([])
  const [filters, setFilters] = useState<ReviewFilterValues>(INITIAL_FILTERS)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [busyAspectId, setBusyAspectId] = useState<number | null>(null)
  const [addingReviewId, setAddingReviewId] = useState<number | null>(null)
  const [newDraft, setNewDraft] = useState<AspectDraft>(EMPTY_DRAFT)
  const [creatingAspect, setCreatingAspect] = useState(false)

  const loadFilterOptions = useCallback(() => {
    apiRequest<ReviewFilterOptions>('/api/analytics/filter-options').then(setFilterOptions).catch(() => {})
  }, [])

  useEffect(() => {
    loadFilterOptions()
  }, [loadFilterOptions])

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(filters.search), 260)
    return () => window.clearTimeout(t)
  }, [filters.search])

  const loadReviews = useCallback(async () => {
    const reqId = ++reqIdRef.current
    const params = new URLSearchParams({
      sentiment: filters.sentiment || 'all',
      page: String(reviewPage),
      page_size: '10',
    })
    if (filters.branchId) params.set('branch_id', filters.branchId)
    if (filters.category && filters.category !== 'ALL') params.set('category', filters.category)
    if (filters.subIssue) params.set('sub_issue', filters.subIssue)
    if (filters.product) params.set('product', filters.product)
    if (filters.platform && filters.platform !== 'all') params.set('platform', filters.platform)
    if (filters.verified && filters.verified !== 'all') params.set('verified', filters.verified)
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

    setLoadingReviews(true)
    try {
      const res = await apiRequest<PaginatedReviewsResponse>(`/api/analytics/reviews?${params.toString()}`)
      if (reqIdRef.current === reqId) setReviews(res)
    } catch {
      /* silent fetch failure */
    } finally {
      if (reqIdRef.current === reqId) setLoadingReviews(false)
    }
  }, [
    reviewPage,
    filters.branchId,
    filters.category,
    filters.subIssue,
    filters.product,
    filters.platform,
    filters.sentiment,
    filters.verified,
    debouncedSearch,
  ])

  useEffect(() => {
    void loadReviews()
  }, [loadReviews])

  const subIssueOptions = useMemo<SearchableOption[]>(() => {
    const map = new Map<string, SearchableOption>()
    filterOptions.sub_issues.forEach((s) =>
      map.set(s.value.toLocaleLowerCase('tr'), { value: s.value, label: s.value, badge: s.count }),
    )
    customSubIssues.forEach((c) => {
      const key = c.toLocaleLowerCase('tr')
      if (!map.has(key)) map.set(key, { value: c, label: c })
    })
    return Array.from(map.values())
  }, [filterOptions.sub_issues, customSubIssues])

  function rememberSubIssue(value: string) {
    const clean = value.trim()
    if (clean) setCustomSubIssues((prev) => (prev.includes(clean) ? prev : [...prev, clean]))
  }

  async function handleSaveAspect(aspectId: number, payload: AspectDraft) {
    setBusyAspectId(aspectId)
    try {
      const updated = await apiRequest<ReviewAspectItem>(`/api/analyst/aspects/${aspectId}`, {
        method: 'PUT',
        body: JSON.stringify({ ...payload, verified_by_analyst: true }),
      })
      rememberSubIssue(payload.sub_issue)

      const current = reviewsRef.current
      if (current) {
        const updatedItems = current.items.map((rev) => ({
          ...rev,
          aspects: rev.aspects.map((a) =>
            a.id === aspectId ? { ...a, ...updated, verified_by_analyst: true } : a,
          ),
        }))

        let next = { ...current, items: updatedItems }
        let shouldRefetch = false
        let targetPage: number | null = null

        // In the "unverified" view a fully verified review leaves the queue right away.
        if (filters.verified === 'unverified') {
          const remaining = updatedItems.filter(
            (rev) => !(rev.aspects.some((a) => a.id === aspectId) && rev.aspects.every((a) => a.verified_by_analyst)),
          )
          const removedCount = updatedItems.length - remaining.length
          if (removedCount > 0) {
            const nextTotal = Math.max(0, current.total - removedCount)
            const nextPages = Math.max(1, Math.ceil(nextTotal / current.page_size))
            next = { ...current, total: nextTotal, total_pages: nextPages, items: remaining }
            if (remaining.length === 0 && nextTotal > 0) {
              shouldRefetch = true
              if (reviewPage > nextPages) targetPage = nextPages
            }
          }
        }

        reviewsRef.current = next
        setReviews(next)
        if (shouldRefetch) {
          if (targetPage !== null) setReviewPage(targetPage)
          else void loadReviews()
        }
      }

      onDataChanged()
      loadFilterOptions()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ABSA etiketi kaydedilemedi.')
    } finally {
      setBusyAspectId(null)
    }
  }

  async function handleDeleteAspect(aspectId: number) {
    setBusyAspectId(aspectId)
    try {
      await apiRequest(`/api/analyst/aspects/${aspectId}`, { method: 'DELETE' })
      setReviews((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((r) => ({ ...r, aspects: r.aspects.filter((a) => a.id !== aspectId) })),
            }
          : prev,
      )
      toast.success('ABSA etiketi silindi.')
      onDataChanged()
      loadFilterOptions()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ABSA etiketi silinemedi.')
    } finally {
      setBusyAspectId(null)
    }
  }

  async function handleAddAspect(reviewId: number) {
    setCreatingAspect(true)
    try {
      const cleanSub = newDraft.sub_issue.trim()
      const created = await apiRequest<ReviewAspectItem>('/api/analyst/aspects', {
        method: 'POST',
        body: JSON.stringify({ review_id: reviewId, ...newDraft, sub_issue: cleanSub }),
      })
      rememberSubIssue(cleanSub)
      setReviews((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((r) => (r.id === reviewId ? { ...r, aspects: [...r.aspects, created] } : r)),
            }
          : prev,
      )
      setAddingReviewId(null)
      setNewDraft(EMPTY_DRAFT)
      toast.success('Yeni ABSA etiketi eklendi ve doğrulandı.')
      onDataChanged()
      loadFilterOptions()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Yeni etiket eklenemedi.')
    } finally {
      setCreatingAspect(false)
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold text-primary">ABSA Yorum Etiketi Doğrulama</h2>
          <p className="mt-0.5 text-sm text-tertiary">
            Modelin çıkardığı kategori, alt-sorun, kanıt ifadesi ve duygu etiketlerini doğrulayın veya düzenleyin.
            Doğrulanan kayıtlar model eğitim veri setine eklenir.
          </p>
        </div>
        <BadgeWithIcon iconLeading={CheckCircle} color="success" type="pill-color" size="md">
          {verifiedCount.toLocaleString('tr-TR')} doğrulanmış kayıt
        </BadgeWithIcon>
      </header>

      <div className="space-y-2 border-b border-secondary pb-4">
        <ReviewFilterBar
          values={filters}
          onChange={(patch) => {
            setFilters((prev) => ({ ...prev, ...patch }))
            setReviewPage(1)
          }}
          onReset={() => {
            setFilters(INITIAL_FILTERS)
            setDebouncedSearch('')
            setReviewPage(1)
          }}
          options={filterOptions}
          branches={branches}
          showBranchFilter
          showVerifiedFilter
        />
        <div className="text-xs tabular-nums text-tertiary">
          {loadingReviews ? 'Yorumlar yükleniyor...' : `${reviews?.total?.toLocaleString('tr-TR') ?? 0} yorum eşleşti`}
        </div>
      </div>

      {!loadingReviews && reviews && reviews.items.length === 0 ? (
        <EmptyState
          size="sm"
          title="Yorum bulunamadı"
          description="Seçili filtrelere uygun yorum yok. Filtreleri temizlemeyi deneyin."
        />
      ) : (
        <div ref={reviewsListRef} className="divide-y divide-secondary">
          {reviews?.items.map((rev) => (
            <div key={rev.id} className="space-y-3 py-5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-tertiary">
                <span className="font-semibold text-primary">{rev.review_code}</span>
                <span>·</span>
                <span>{rev.branch_name}</span>
                <span>·</span>
                <span>{rev.platform_label}</span>
                <span>·</span>
                <span>{rev.review_date}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
                  {rev.rating.toFixed(1)}
                  <Star01 className="size-3.5 fill-current text-warning-primary" />
                </span>
              </div>
              <p className="text-sm leading-relaxed text-primary">{rev.text}</p>

              <div className="space-y-2">
                {rev.aspects.map((asp) => (
                  <AspectEditorRow
                    key={asp.id}
                    aspect={asp}
                    busy={busyAspectId === asp.id}
                    subIssueOptions={subIssueOptions}
                    onSave={handleSaveAspect}
                    onDelete={handleDeleteAspect}
                  />
                ))}

                {addingReviewId === rev.id ? (
                  <AspectFields
                    draft={newDraft}
                    onChange={setNewDraft}
                    subIssueOptions={subIssueOptions}
                    className="bg-primary ring-1 ring-primary ring-dashed"
                    actions={
                      <>
                        <Button
                          size="sm"
                          isLoading={creatingAspect}
                          iconLeading={Plus}
                          onPress={() => handleAddAspect(rev.id)}
                        >
                          Ekle
                        </Button>
                        <Button
                          size="sm"
                          color="secondary"
                          aria-label="İptal"
                          iconLeading={XClose}
                          onPress={() => setAddingReviewId(null)}
                        />
                      </>
                    }
                  />
                ) : (
                  <Button
                    size="xs"
                    color="link-gray"
                    iconLeading={Plus}
                    onPress={() => {
                      setAddingReviewId(rev.id)
                      setNewDraft(EMPTY_DRAFT)
                    }}
                  >
                    Yeni etiket ekle
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {reviews && reviews.total_pages > 1 && (
        <div className="flex items-center justify-between border-t border-secondary pt-4">
          <span className="text-sm tabular-nums text-tertiary">
            Sayfa {reviews.page} / {reviews.total_pages} ({reviews.total} yorum)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              color="secondary"
              iconLeading={ChevronLeft}
              isDisabled={reviews.page <= 1}
              onPress={() => setReviewPage((p) => Math.max(1, p - 1))}
            >
              Önceki
            </Button>
            <Button
              size="sm"
              color="secondary"
              iconTrailing={ChevronRight}
              isDisabled={reviews.page >= reviews.total_pages}
              onPress={() => setReviewPage((p) => Math.min(reviews.total_pages, p + 1))}
            >
              Sonraki
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
