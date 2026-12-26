import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCcw01, SearchLg, XClose } from '@untitledui/icons'
import { apiRequest } from '@/api/client'
import { Table, TableCard } from '@/components/application/table/table'
import type { BadgeColors } from '@/components/base/badges/badge-types'
import { Badge } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { SearchableSelect, type SearchableOption } from '@/components/domain'

export interface AuditLogSectionProps {
  initialCategory?: string
}

interface AuditLogItem {
  id: number
  category: string
  category_label: string
  action: string
  summary: string
  target_label: string
  actor_id: number | null
  actor_name: string
  actor_role: string
  actor_role_label: string
  created_at: string | null
}

interface AuditLogsResponse {
  total: number
  page: number
  page_size: number
  total_pages: number
  categories: { key: string; label: string }[]
  actors: { id: number; name: string; role: string; role_label: string }[]
  items: AuditLogItem[]
}

const PAGE_SIZE = 25

const CATEGORY_COLORS: Record<string, BadgeColors> = {
  rules: 'brand',
  data: 'gray',
  absa: 'orange',
  organization: 'success',
  users: 'warning',
  security: 'error',
  actions: 'success',
}

function formatAuditTimestamp(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}Z`)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Filterable, paginated system-wide audit log.
 * Syncs with `initialCategory` so deep links pre-filter the list.
 */
export function AuditLogSection({ initialCategory = 'all' }: AuditLogSectionProps) {
  const [category, setCategory] = useState(initialCategory)
  const [actorId, setActorId] = useState('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<AuditLogsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    setCategory(initialCategory || 'all')
    setPage(1)
  }, [initialCategory])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 280)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        category: category || 'all',
        page: String(page),
        page_size: String(PAGE_SIZE),
      })
      if (actorId && actorId !== 'all') params.set('actor_id', actorId)
      if (debouncedSearch) params.set('search', debouncedSearch)
      setData(await apiRequest<AuditLogsResponse>(`/api/analyst/audit-logs?${params.toString()}`))
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'İşlem geçmişi yüklenemedi.')
    } finally {
      setLoading(false)
    }
  }, [category, actorId, debouncedSearch, page])

  useEffect(() => {
    void fetchLogs()
  }, [fetchLogs, refreshTick])

  const categoryOptions = useMemo<SearchableOption[]>(
    () => [
      { value: 'all', label: 'Tüm İşlemler' },
      ...(data?.categories ?? []).map((c) => ({ value: c.key, label: c.label })),
    ],
    [data?.categories],
  )

  const actorOptions = useMemo<SearchableOption[]>(
    () => [
      { value: 'all', label: 'Tüm Kullanıcılar' },
      ...(data?.actors ?? []).map((a) => ({ value: String(a.id), label: a.name, hint: a.role_label })),
    ],
    [data?.actors],
  )

  const hasActiveFilters = category !== 'all' || actorId !== 'all' || searchInput.trim() !== ''
  const total = data?.total ?? 0
  const totalPages = data?.total_pages ?? 1
  const items = data?.items ?? []

  function resetFilters() {
    setCategory('all')
    setActorId('all')
    setSearchInput('')
    setDebouncedSearch('')
    setPage(1)
  }

  return (
    <TableCard.Root size="sm">
      <TableCard.Header
        title="İşlem Geçmişi"
        badge={`${total.toLocaleString('tr-TR')} kayıt`}
        description="Kural, veri, doğrulama, organizasyon, yetki ve aksiyon işlemlerinin tamamı."
        contentTrailing={
          <Button
            color="secondary"
            size="sm"
            isDisabled={loading}
            iconLeading={RefreshCcw01}
            onPress={() => setRefreshTick((t) => t + 1)}
          >
            Yenile
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3 border-b border-secondary px-5 py-3">
        <div className="min-w-[220px] flex-1">
          <Input
            size="sm"
            icon={SearchLg}
            value={searchInput}
            onChange={setSearchInput}
            placeholder="İşlem, hedef veya kullanıcı ara..."
          />
        </div>
        <SearchableSelect
          value={category}
          onChange={(v) => {
            setCategory(v)
            setPage(1)
          }}
          options={categoryOptions}
          placeholder="İşlem Türü"
          searchPlaceholder="Kategori ara..."
          className="w-44"
          ariaLabel="İşlem Türü"
        />
        <SearchableSelect
          value={actorId}
          onChange={(v) => {
            setActorId(v)
            setPage(1)
          }}
          options={actorOptions}
          placeholder="Kullanıcı"
          searchPlaceholder="Kullanıcı ara..."
          className="w-44"
          ariaLabel="Kullanıcı"
        />
        {hasActiveFilters && (
          <Button color="tertiary" size="sm" iconLeading={XClose} onPress={resetFilters}>
            Temizle
          </Button>
        )}
      </div>

      {error && (
        <div className="mx-5 my-4 flex items-center justify-between gap-3 rounded-lg bg-error-primary px-4 py-3 text-sm text-error-primary ring-1 ring-error_subtle">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </span>
          <Button color="secondary-destructive" size="xs" onPress={() => setRefreshTick((t) => t + 1)}>
            Tekrar Dene
          </Button>
        </div>
      )}

      <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <Table aria-label="İşlem geçmişi">
          <Table.Header>
            <Table.Head id="date" isRowHeader label="Tarih / Saat" />
            <Table.Head id="actor" label="Kullanıcı" />
            <Table.Head id="category" label="Kategori" />
            <Table.Head id="target" label="Hedef" />
            <Table.Head id="summary" label="İşlem Özeti" />
          </Table.Header>
          <Table.Body
            items={items}
            renderEmptyState={() => (
              <div className="px-5 py-12 text-center text-sm text-tertiary">
                {loading ? 'Yükleniyor...' : 'Kriterlere uygun işlem kaydı bulunamadı.'}
              </div>
            )}
          >
            {(item) => (
              <Table.Row id={item.id}>
                <Table.Cell className="whitespace-nowrap tabular-nums">
                  {formatAuditTimestamp(item.created_at)}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap">
                  <div className="font-medium text-primary">{item.actor_name || 'Sistem'}</div>
                  {item.actor_role_label && <div className="text-xs text-tertiary">{item.actor_role_label}</div>}
                </Table.Cell>
                <Table.Cell className="whitespace-nowrap">
                  <Badge color={CATEGORY_COLORS[item.category] ?? 'gray'} type="pill-color" size="sm">
                    {item.category_label || item.category}
                  </Badge>
                </Table.Cell>
                <Table.Cell className="max-w-[200px] truncate font-medium text-primary">
                  {item.target_label || '—'}
                </Table.Cell>
                <Table.Cell className="min-w-[240px]">{item.summary}</Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-secondary px-5 py-3.5">
        <span className="text-sm tabular-nums text-tertiary">
          {total > 0
            ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} / ${total.toLocaleString('tr-TR')} kayıt`
            : '0 kayıt'}
        </span>
        <div className="flex items-center gap-2">
          <Button
            color="secondary"
            size="sm"
            iconLeading={ChevronLeft}
            isDisabled={page <= 1 || loading}
            onPress={() => setPage((p) => Math.max(1, p - 1))}
          >
            Önceki
          </Button>
          <span className="px-2 text-sm font-medium tabular-nums text-secondary">
            Sayfa {page} / {totalPages}
          </span>
          <Button
            color="secondary"
            size="sm"
            iconTrailing={ChevronRight}
            isDisabled={page >= totalPages || loading}
            onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Sonraki
          </Button>
        </div>
      </div>
    </TableCard.Root>
  )
}
