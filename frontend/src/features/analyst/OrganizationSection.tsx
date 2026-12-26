import { useMemo, useState } from 'react'
import { useToast } from '@/context/ToastContext'
import { apiRequest } from '@/api/client'
import {
  ArrowRight,
  Building02,
  Globe02,
  Lock01,
  MarkerPin01,
  Plus,
  RefreshCcw01,
  SearchLg,
  UserCheck01,
  Users01,
  XClose,
} from '@untitledui/icons'
import { Table, TableCard } from '@/components/application/table/table'
import { Tabs } from '@/components/application/tabs/tabs'
import { Badge } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { SearchableSelect, type SearchableOption } from '@/components/domain'
import { NewBranchModal, NewRegionModal, NewUserModal, ReassignModal } from './organization/org-modals'
import {
  ROLE_META,
  STATUS_OPTIONS,
  getErrMsg,
  type AdminBranchItem,
  type AdminRegionItem,
  type AdminUserItem,
} from './organization/org-shared'

export type { AdminBranchItem, AdminRegionItem, AdminUserItem }

export interface OrganizationSectionProps {
  regions: AdminRegionItem[]
  branches: AdminBranchItem[]
  users: AdminUserItem[]
  canManagePrivilegedRoles: boolean
  currentUserId: number
  onRefresh: () => void
  onOpenBranchDiagnosis?: (branchId: number) => void
}

type OrgTab = 'branches' | 'users' | 'regions'
type OpenModal = 'branch' | 'user' | 'region' | null

const ROLE_FILTER_OPTIONS: SearchableOption[] = [
  { value: 'all', label: 'Tüm Roller' },
  { value: 'branch_manager', label: 'Şube Müdürü' },
  { value: 'group_manager', label: 'Grup Müdürü' },
  { value: 'analyst', label: 'Veri Analisti' },
  { value: 'super_admin', label: 'Sistem Yöneticisi' },
]

const ADD_LABELS: Record<OrgTab, string> = {
  branches: 'Yeni Şube',
  users: 'Yeni Kullanıcı',
  regions: 'Yeni Bölge',
}

const Empty = ({ text }: { text: string }) => <div className="px-5 py-12 text-center text-sm text-tertiary">{text}</div>

/**
 * Organization directory: branches, users and regions in three clean tabs.
 * Analysts manage everything except analyst/admin accounts, which only a super admin can touch.
 */
export function OrganizationSection({
  regions,
  branches,
  users,
  canManagePrivilegedRoles,
  currentUserId,
  onRefresh,
  onOpenBranchDiagnosis,
}: OrganizationSectionProps) {
  const { toast } = useToast()
  const [tab, setTab] = useState<OrgTab>('branches')
  const [bFilter, setBFilter] = useState({ search: '', region: 'all', status: 'all' })
  const [uFilter, setUFilter] = useState({ search: '', role: 'all', status: 'all' })
  const [rSearch, setRSearch] = useState('')
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [openModal, setOpenModal] = useState<OpenModal>(null)
  const [reassignUser, setReassignUser] = useState<AdminUserItem | null>(null)

  const regionFilterOptions = useMemo<SearchableOption[]>(
    () => [
      { value: 'all', label: 'Tüm Bölgeler' },
      ...regions.map((r) => ({ value: String(r.id), label: r.name, hint: r.city, badge: r.branch_count })),
    ],
    [regions],
  )

  const filteredBranches = useMemo(() => {
    const q = bFilter.search.trim().toLocaleLowerCase('tr')
    return branches.filter(
      (b) =>
        (bFilter.region === 'all' || String(b.region_id) === bFilter.region) &&
        (bFilter.status === 'all' || (bFilter.status === 'active' ? b.is_active : !b.is_active)) &&
        (!q ||
          `${b.short_name} ${b.name} ${b.district} ${b.address} ${b.region_name} ${b.manager_name ?? ''}`
            .toLocaleLowerCase('tr')
            .includes(q)),
    )
  }, [branches, bFilter])

  const filteredUsers = useMemo(() => {
    const q = uFilter.search.trim().toLocaleLowerCase('tr')
    return users.filter(
      (u) =>
        (uFilter.role === 'all' || u.role === uFilter.role) &&
        (uFilter.status === 'all' || (uFilter.status === 'active' ? u.is_active : !u.is_active)) &&
        (!q || `${u.full_name} ${u.email} ${u.branch_name ?? ''} ${u.region_name ?? ''}`.toLocaleLowerCase('tr').includes(q)),
    )
  }, [users, uFilter])

  const filteredRegions = useMemo(() => {
    const q = rSearch.trim().toLocaleLowerCase('tr')
    return q
      ? regions.filter((r) => `${r.name} ${r.city} ${r.group_manager_name ?? ''}`.toLocaleLowerCase('tr').includes(q))
      : regions
  }, [regions, rSearch])

  function closeModals() {
    setOpenModal(null)
    setReassignUser(null)
  }

  function handleDone() {
    closeModals()
    onRefresh()
  }

  async function toggleEntity(kind: 'branch' | 'user', id: number, label: string) {
    setTogglingId(`${kind}-${id}`)
    try {
      const path = kind === 'branch' ? `/api/analyst/branches/${id}/toggle` : `/api/analyst/users/${id}/toggle`
      const res = await apiRequest<{ is_active: boolean; notice?: string }>(path, { method: 'PATCH' })
      if (res.notice) toast.warning(res.notice)
      else toast.success(res.is_active ? `${label} aktif hale getirildi.` : `${label} pasife alındı.`)
      onRefresh()
    } catch (err) {
      toast.error(getErrMsg(err, 'Durum güncellenemedi.'))
    } finally {
      setTogglingId(null)
    }
  }

  const addAction = () => {
    if (tab === 'branches') setOpenModal('branch')
    else if (tab === 'users') setOpenModal('user')
    else setOpenModal('region')
  }

  const branchFiltersActive = bFilter.search || bFilter.region !== 'all' || bFilter.status !== 'all'
  const userFiltersActive = uFilter.search || uFilter.role !== 'all' || uFilter.status !== 'all'

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-primary">Organizasyon & Ekip</h2>
          <p className="mt-0.5 text-sm text-tertiary">Şubeleri, kullanıcıları ve bölgeleri tek yerden yönetin.</p>
        </div>
        <Button iconLeading={Plus} onPress={addAction}>
          {ADD_LABELS[tab]}
        </Button>
      </header>

      <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(String(k) as OrgTab)}>
        <Tabs.List type="underline" size="sm" aria-label="Organizasyon bölümleri">
          <Tabs.Item id="branches" icon={Building02} label="Şubeler" badge={branches.length} />
          <Tabs.Item id="users" icon={Users01} label="Kullanıcılar" badge={users.length} />
          <Tabs.Item id="regions" icon={Globe02} label="Bölgeler" badge={regions.length} />
        </Tabs.List>
      </Tabs>

      {/* ---------------------------- BRANCHES ---------------------------- */}
      {tab === 'branches' && (
        <TableCard.Root size="sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-secondary px-5 py-3">
            <div className="min-w-[220px] flex-1">
              <Input
                size="sm"
                icon={SearchLg}
                value={bFilter.search}
                onChange={(v) => setBFilter({ ...bFilter, search: v })}
                placeholder="Şube, ilçe veya müdür ara..."
              />
            </div>
            <SearchableSelect
              value={bFilter.region}
              onChange={(v) => setBFilter({ ...bFilter, region: v })}
              options={regionFilterOptions}
              searchPlaceholder="Bölge ara..."
              className="w-48"
              ariaLabel="Bölge filtresi"
            />
            <SearchableSelect
              value={bFilter.status}
              onChange={(v) => setBFilter({ ...bFilter, status: v })}
              options={STATUS_OPTIONS}
              className="w-32"
              dropdownMinWidth={140}
              ariaLabel="Durum filtresi"
            />
            {branchFiltersActive && (
              <Button
                size="sm"
                color="tertiary"
                iconLeading={XClose}
                onPress={() => setBFilter({ search: '', region: 'all', status: 'all' })}
              >
                Temizle
              </Button>
            )}
          </div>
          <Table aria-label="Şubeler">
            <Table.Header>
              <Table.Head id="name" isRowHeader label="Şube" />
              <Table.Head id="region" label="Bölge / İlçe" />
              <Table.Head id="manager" label="Şube Müdürü" />
              <Table.Head id="reviews" label="Yorum" />
              <Table.Head id="status" label="Durum" />
              <Table.Head id="actions" />
            </Table.Header>
            <Table.Body
              items={filteredBranches}
              renderEmptyState={() => <Empty text="Seçili filtrelere uygun şube bulunamadı." />}
            >
              {(b) => (
                <Table.Row id={b.id}>
                  <Table.Cell className="max-w-[260px]">
                    <div className="font-medium text-primary">{b.short_name}</div>
                    <div title={b.address} className="truncate text-xs text-tertiary">
                      {b.address || 'Adres belirtilmedi'}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="text-primary">{b.region_name || '—'}</div>
                    <div className="text-xs text-tertiary">{b.district || '—'}</div>
                  </Table.Cell>
                  <Table.Cell>
                    {b.manager_name ? (
                      <span className="inline-flex items-center gap-1.5 text-primary">
                        <UserCheck01 className="size-4 text-fg-success-secondary" />
                        {b.manager_name}
                      </span>
                    ) : (
                      <span className="text-quaternary">Atanmadı</span>
                    )}
                  </Table.Cell>
                  <Table.Cell className="tabular-nums">{b.review_count.toLocaleString('tr-TR')}</Table.Cell>
                  <Table.Cell>
                    <button
                      type="button"
                      disabled={togglingId === `branch-${b.id}`}
                      onClick={() => toggleEntity('branch', b.id, b.short_name)}
                      title={b.is_active ? 'Pasife al' : 'Aktifleştir'}
                      className="cursor-pointer disabled:opacity-50"
                    >
                      <Badge color={b.is_active ? 'success' : 'gray'} type="pill-color" size="sm">
                        {b.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </button>
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="sm"
                      color="link-color"
                      isDisabled={!onOpenBranchDiagnosis}
                      iconTrailing={ArrowRight}
                      onPress={() => onOpenBranchDiagnosis?.(b.id)}
                    >
                      Analiz
                    </Button>
                  </Table.Cell>
                </Table.Row>
              )}
            </Table.Body>
          </Table>
        </TableCard.Root>
      )}

      {/* ----------------------------- USERS ------------------------------ */}
      {tab === 'users' && (
        <TableCard.Root size="sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-secondary px-5 py-3">
            <div className="min-w-[220px] flex-1">
              <Input
                size="sm"
                icon={SearchLg}
                value={uFilter.search}
                onChange={(v) => setUFilter({ ...uFilter, search: v })}
                placeholder="Ad veya e-posta ara..."
              />
            </div>
            <SearchableSelect
              value={uFilter.role}
              onChange={(v) => setUFilter({ ...uFilter, role: v })}
              options={ROLE_FILTER_OPTIONS}
              className="w-44"
              ariaLabel="Rol filtresi"
            />
            <SearchableSelect
              value={uFilter.status}
              onChange={(v) => setUFilter({ ...uFilter, status: v })}
              options={STATUS_OPTIONS}
              className="w-32"
              dropdownMinWidth={140}
              ariaLabel="Durum filtresi"
            />
            {userFiltersActive && (
              <Button
                size="sm"
                color="tertiary"
                iconLeading={XClose}
                onPress={() => setUFilter({ search: '', role: 'all', status: 'all' })}
              >
                Temizle
              </Button>
            )}
          </div>
          <Table aria-label="Kullanıcılar">
            <Table.Header>
              <Table.Head id="user" isRowHeader label="Kullanıcı" />
              <Table.Head id="role" label="Rol" />
              <Table.Head id="place" label="Görev Yeri" />
              <Table.Head id="status" label="Durum" />
              <Table.Head id="actions" />
            </Table.Header>
            <Table.Body
              items={filteredUsers}
              renderEmptyState={() => <Empty text="Seçili filtrelere uygun kullanıcı bulunamadı." />}
            >
              {(u) => {
                const meta = ROLE_META[u.role] ?? { label: u.title || u.role, color: 'gray' as const }
                const isProtected = !canManagePrivilegedRoles && (u.role === 'analyst' || u.role === 'super_admin')
                const canReassign = u.role === 'branch_manager' || u.role === 'group_manager'
                return (
                  <Table.Row id={u.id}>
                    <Table.Cell>
                      <div className="font-medium text-primary">{u.full_name}</div>
                      <div className="text-xs text-tertiary">{u.email}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge color={meta.color} type="pill-color" size="sm">
                        {meta.label}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell>{u.branch_name || u.region_name || 'Tüm Sistem'}</Table.Cell>
                    <Table.Cell>
                      <Badge color={u.is_active ? 'success' : 'gray'} type="pill-color" size="sm">
                        {u.is_active ? 'Aktif' : 'Pasif'}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell className="text-right">
                      {isProtected ? (
                        <Badge color="gray" type="modern" size="sm">
                          <Lock01 className="mr-1 size-3" />
                          Korumalı
                        </Badge>
                      ) : u.id === currentUserId ? (
                        <Badge color="gray" type="modern" size="sm">
                          Mevcut oturum
                        </Badge>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {canReassign && (
                            <Button size="xs" color="secondary" iconLeading={RefreshCcw01} onPress={() => setReassignUser(u)}>
                              Devret
                            </Button>
                          )}
                          <Button
                            size="xs"
                            color={u.is_active ? 'tertiary' : 'secondary'}
                            isLoading={togglingId === `user-${u.id}`}
                            onPress={() => toggleEntity('user', u.id, `${u.full_name} hesabı`)}
                          >
                            {u.is_active ? 'Pasif yap' : 'Aktifleştir'}
                          </Button>
                        </div>
                      )}
                    </Table.Cell>
                  </Table.Row>
                )
              }}
            </Table.Body>
          </Table>
        </TableCard.Root>
      )}

      {/* ----------------------------- REGIONS ---------------------------- */}
      {tab === 'regions' && (
        <TableCard.Root size="sm">
          <div className="border-b border-secondary px-5 py-3">
            <div className="max-w-sm">
              <Input
                size="sm"
                icon={SearchLg}
                value={rSearch}
                onChange={setRSearch}
                placeholder="Bölge, şehir veya grup müdürü ara..."
              />
            </div>
          </div>
          <Table aria-label="Bölgeler">
            <Table.Header>
              <Table.Head id="name" isRowHeader label="Bölge Adı" />
              <Table.Head id="city" label="Şehir" />
              <Table.Head id="manager" label="Grup Müdürü" />
              <Table.Head id="branches" />
            </Table.Header>
            <Table.Body items={filteredRegions} renderEmptyState={() => <Empty text="Kayıtlı bölge bulunamadı." />}>
              {(r) => (
                <Table.Row id={r.id}>
                  <Table.Cell className="font-medium text-primary">{r.name}</Table.Cell>
                  <Table.Cell>
                    <span className="inline-flex items-center gap-1.5">
                      <MarkerPin01 className="size-4 text-fg-quaternary" />
                      {r.city}
                    </span>
                  </Table.Cell>
                  <Table.Cell>
                    {r.group_manager_name ? (
                      <span className="inline-flex items-center gap-1.5 text-primary">
                        <UserCheck01 className="size-4 text-fg-brand-primary" />
                        {r.group_manager_name}
                      </span>
                    ) : (
                      <span className="text-quaternary">Atanmadı</span>
                    )}
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Button
                      size="sm"
                      color="link-color"
                      iconTrailing={ArrowRight}
                      onPress={() => {
                        setBFilter({ search: '', region: String(r.id), status: 'all' })
                        setTab('branches')
                      }}
                    >
                      {r.branch_count} aktif şube
                    </Button>
                  </Table.Cell>
                </Table.Row>
              )}
            </Table.Body>
          </Table>
        </TableCard.Root>
      )}

      {/* Modals mount fresh on every open so their forms always start clean. */}
      {openModal === 'branch' && <NewBranchModal open onClose={closeModals} onDone={handleDone} regions={regions} />}
      {openModal === 'user' && (
        <NewUserModal
          open
          onClose={closeModals}
          onDone={handleDone}
          regions={regions}
          branches={branches}
          canManagePrivilegedRoles={canManagePrivilegedRoles}
        />
      )}
      {openModal === 'region' && <NewRegionModal open onClose={closeModals} onDone={handleDone} />}
      {reassignUser && (
        <ReassignModal
          key={reassignUser.id}
          user={reassignUser}
          onClose={closeModals}
          onDone={handleDone}
          regions={regions}
          branches={branches}
        />
      )}
    </section>
  )
}
