import { useMemo, useState } from 'react'
import { apiRequest } from '@/api/client'
import { AppModal, SearchableSelect, type SearchableOption } from '@/components/domain'
import { Input } from '@/components/base/input/input'
import { TextArea } from '@/components/base/textarea/textarea'
import { LocationPickerMap } from '@/components/charts/LocationPickerMap'
import { TURKEY_CITIES, getCityCenter, getDistrictsForCity } from '@/data/turkeyLocations'
import { useToast } from '@/context/ToastContext'
import {
  ConflictBox,
  Field,
  FormAlert,
  ModalFooter,
  getErrMsg,
  parseManagerConflict,
  type AdminBranchItem,
  type AdminRegionItem,
  type AdminUserItem,
  type ManagerConflict,
  ROLE_META,
} from './org-shared'
import { Badge } from '@/components/base/badges/badges'

const CITY_OPTIONS: SearchableOption[] = TURKEY_CITIES.map((c) => ({ value: c.name, label: c.name }))

interface BaseModalProps {
  open: boolean
  onClose: () => void
  onDone: () => void
}

/* ------------------------------------------------------------------ */
/* New branch (with city-aware map picker)                             */
/* ------------------------------------------------------------------ */

export function NewBranchModal({ open, onClose, onDone, regions }: BaseModalProps & { regions: AdminRegionItem[] }) {
  const { toast } = useToast()
  const firstRegion = regions[0] ?? null
  const initialCenter = getCityCenter(firstRegion?.city ?? 'Ankara')
  const [form, setForm] = useState({
    regionId: firstRegion ? String(firstRegion.id) : '',
    shortName: '',
    district: getDistrictsForCity(firstRegion?.city ?? 'Ankara')[0] ?? 'Merkez',
    staff: '14',
    address: '',
    lat: initialCenter.lat,
    lng: initialCenter.lng,
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const selectedRegion = regions.find((r) => String(r.id) === form.regionId) ?? firstRegion
  const regionOptions = useMemo<SearchableOption[]>(
    () =>
      regions.map((r) => ({
        value: String(r.id),
        label: r.name,
        hint: r.city,
        badge: r.group_manager_name ? 'Müdür Var' : undefined,
      })),
    [regions],
  )
  const districtOptions = useMemo<SearchableOption[]>(
    () => getDistrictsForCity(selectedRegion?.city ?? 'Ankara').map((d) => ({ value: d, label: d })),
    [selectedRegion],
  )

  function changeRegion(nextId: string) {
    const city = regions.find((r) => String(r.id) === nextId)?.city ?? 'Ankara'
    const center = getCityCenter(city)
    setForm((f) => ({
      ...f,
      regionId: nextId,
      lat: center.lat,
      lng: center.lng,
      district: getDistrictsForCity(city)[0] ?? 'Merkez',
    }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const shortName = form.shortName.trim()
    const address = form.address.trim()
    const staff = Number(form.staff)
    if (shortName.length < 2) return setError('Şube adı en az 2 karakter olmalıdır.')
    if (address.length < 3) return setError('Açık adres en az 3 karakter olmalıdır.')
    if (!Number.isFinite(staff) || staff < 3 || staff > 80) return setError('Vardiya çalışan sayısı 3 ile 80 arasında olmalıdır.')

    setBusy(true)
    try {
      await apiRequest('/api/analyst/branches', {
        method: 'POST',
        body: JSON.stringify({
          short_name: shortName,
          address,
          district: form.district.trim() || 'Merkez',
          region_id: form.regionId ? Number(form.regionId) : null,
          lat: Number(form.lat.toFixed(5)),
          lng: Number(form.lng.toFixed(5)),
          staff_count: staff,
        }),
      })
      toast.success(`${shortName} şubesi eklendi.`)
      onDone()
    } catch (err) {
      setError(getErrMsg(err, 'Şube oluşturulamadı.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="lg"
      title="Yeni Şube Ekle"
      subtitle="Şube bilgilerini girin ve haritadan tam konumunu işaretleyin."
      footer={<ModalFooter formId="org-branch-form" onCancel={onClose} busy={busy} submitLabel="Şubeyi Oluştur" />}
    >
      <form id="org-branch-form" onSubmit={submit} className="space-y-4">
        <FormAlert message={error} />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <Field label="Bölge">
              <SearchableSelect
                size="md"
                value={form.regionId}
                onChange={changeRegion}
                options={regionOptions}
                placeholder="Bölge seçiniz..."
                className="w-full"
              />
            </Field>
            <Input
              label="Şube Adı"
              isRequired
              value={form.shortName}
              onChange={(v) => setForm({ ...form, shortName: v })}
              placeholder="Örn: Kızılay Meydan"
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="İlçe">
                <SearchableSelect
                  size="md"
                  allowCreate
                  value={form.district}
                  onChange={(v) => setForm({ ...form, district: v })}
                  options={districtOptions}
                  createLabel={(q) => `"${q}" ilçesini kullan`}
                  placeholder="İlçe..."
                  className="w-full"
                />
              </Field>
              <Input
                label="Vardiya Çalışanı"
                type="number"
                isRequired
                value={form.staff}
                onChange={(v) => setForm({ ...form, staff: v })}
                hint="3–80 kişi"
              />
            </div>
            <TextArea
              label="Açık Adres"
              rows={3}
              isRequired
              value={form.address}
              onChange={(v) => setForm({ ...form, address: v })}
              placeholder="Mahalle, cadde ve kapı numarası..."
            />
          </div>

          <Field label="Harita Konumu" hint={selectedRegion?.city}>
            <LocationPickerMap
              lat={form.lat}
              lng={form.lng}
              height={260}
              onPick={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
            />
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Enlem', form.lat],
                ['Boylam', form.lng],
              ].map(([label, value]) => (
                <div key={label as string} className="rounded-lg bg-secondary_subtle px-3 py-2 ring-1 ring-secondary">
                  <div className="text-xs text-tertiary">{label}</div>
                  <div className="font-mono text-sm font-medium tabular-nums text-primary">
                    {(value as number).toFixed(5)}
                  </div>
                </div>
              ))}
            </div>
          </Field>
        </div>
      </form>
    </AppModal>
  )
}

/* ------------------------------------------------------------------ */
/* New user (with 409 manager handover)                                */
/* ------------------------------------------------------------------ */

export function NewUserModal({
  open,
  onClose,
  onDone,
  regions,
  branches,
  canManagePrivilegedRoles,
}: BaseModalProps & {
  regions: AdminRegionItem[]
  branches: AdminBranchItem[]
  canManagePrivilegedRoles: boolean
}) {
  const { toast } = useToast()
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'branch_manager',
    branchId: branches[0] ? String(branches[0].id) : '',
    regionId: regions[0] ? String(regions[0].id) : '',
  })
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<ManagerConflict | null>(null)
  const [busy, setBusy] = useState(false)

  const roleOptions = useMemo<SearchableOption[]>(() => {
    const base: SearchableOption[] = [
      { value: 'branch_manager', label: 'Şube Müdürü' },
      { value: 'group_manager', label: 'Grup Müdürü' },
    ]
    if (canManagePrivilegedRoles) {
      base.push({ value: 'analyst', label: 'Veri Analisti' }, { value: 'super_admin', label: 'Sistem Yöneticisi' })
    }
    return base
  }, [canManagePrivilegedRoles])
  const branchOptions = useMemo<SearchableOption[]>(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: b.short_name,
        hint: `${b.region_name} · ${b.district}`,
        badge: b.manager_name ? 'Müdür Var' : undefined,
      })),
    [branches],
  )
  const regionOptions = useMemo<SearchableOption[]>(
    () =>
      regions.map((r) => ({
        value: String(r.id),
        label: r.name,
        hint: r.city,
        badge: r.group_manager_name ? 'Müdür Var' : undefined,
      })),
    [regions],
  )

  async function submit(replaceExisting: boolean) {
    setError(null)
    const fullName = form.fullName.trim()
    const email = form.email.trim().toLowerCase()
    if (fullName.length < 2) return setError('Ad soyad en az 2 karakter olmalıdır.')
    if (!email.includes('@')) return setError('Geçerli bir e-posta adresi giriniz.')
    if (form.password.length < 4) return setError('Şifre en az 4 karakter olmalıdır.')
    if (form.role === 'branch_manager' && !form.branchId) return setError('Şube Müdürü için bir şube seçiniz.')
    if (form.role === 'group_manager' && !form.regionId) return setError('Grup Müdürü için bir bölge seçiniz.')

    setBusy(true)
    try {
      const res = await apiRequest<{ full_name: string; replaced_name?: string | null }>('/api/analyst/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          email,
          password: form.password,
          role: form.role,
          branch_id: form.role === 'branch_manager' ? Number(form.branchId) : null,
          region_id: form.role === 'group_manager' ? Number(form.regionId) : null,
          replace_existing: replaceExisting,
        }),
      })
      toast.success(
        res.replaced_name
          ? `${res.full_name} oluşturuldu, görev ${res.replaced_name} üzerinden devralındı.`
          : `${res.full_name} hesabı oluşturuldu.`,
      )
      onDone()
    } catch (err) {
      const c = parseManagerConflict(err)
      if (c) setConflict(c)
      else {
        setConflict(null)
        setError(getErrMsg(err, 'Kullanıcı oluşturulamadı.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="md"
      title="Yeni Kullanıcı Oluştur"
      subtitle="Rol ve görev yerini tanımlayarak yeni ekip üyesi ekleyin."
      footer={<ModalFooter formId="org-user-form" onCancel={onClose} busy={busy} submitLabel="Kullanıcıyı Oluştur" />}
    >
      <form
        id="org-user-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(false)
        }}
        className="space-y-4"
      >
        <FormAlert message={error} />
        <Input
          label="Ad Soyad"
          isRequired
          value={form.fullName}
          onChange={(v) => setForm({ ...form, fullName: v })}
          placeholder="Örn: Zeynep Karahan"
        />
        <Input
          label="E-posta"
          type="email"
          isRequired
          value={form.email}
          onChange={(v) => setForm({ ...form, email: v })}
          placeholder="ad.soyad@sirket.com"
        />
        <Input
          label="Geçici Şifre"
          type="password"
          isRequired
          value={form.password}
          onChange={(v) => setForm({ ...form, password: v })}
          hint="En az 4 karakter"
        />
        <Field label="Rol">
          <SearchableSelect
            size="md"
            value={form.role}
            onChange={(v) => {
              setForm({ ...form, role: v })
              setConflict(null)
            }}
            options={roleOptions}
            className="w-full"
          />
        </Field>
        {form.role === 'branch_manager' && (
          <Field label="Bağlı Şube">
            <SearchableSelect
              size="md"
              value={form.branchId}
              onChange={(v) => {
                setForm({ ...form, branchId: v })
                setConflict(null)
              }}
              options={branchOptions}
              searchPlaceholder="Şube ara..."
              className="w-full"
            />
          </Field>
        )}
        {form.role === 'group_manager' && (
          <Field label="Bağlı Bölge">
            <SearchableSelect
              size="md"
              value={form.regionId}
              onChange={(v) => {
                setForm({ ...form, regionId: v })
                setConflict(null)
              }}
              options={regionOptions}
              searchPlaceholder="Bölge ara..."
              className="w-full"
            />
          </Field>
        )}
        {(form.role === 'analyst' || form.role === 'super_admin') && (
          <p className="rounded-lg bg-secondary_subtle px-3.5 py-2.5 text-sm text-tertiary ring-1 ring-secondary">
            Bu rol tüm bölge ve şubelerde sistem geneli yetkiye sahiptir.
          </p>
        )}
        <ConflictBox
          conflict={conflict}
          busy={busy}
          label="Görevi Devret & Oluştur"
          onConfirm={() => void submit(true)}
          onCancel={() => setConflict(null)}
        />
      </form>
    </AppModal>
  )
}

/* ------------------------------------------------------------------ */
/* New region                                                          */
/* ------------------------------------------------------------------ */

export function NewRegionModal({ open, onClose, onDone }: BaseModalProps) {
  const { toast } = useToast()
  const [form, setForm] = useState({ name: '', city: 'Ankara' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const name = form.name.trim()
    if (name.length < 3) return setError('Bölge adı en az 3 karakter olmalıdır.')
    if (!form.city) return setError('Lütfen bir şehir seçiniz.')

    setBusy(true)
    try {
      await apiRequest('/api/analyst/regions', { method: 'POST', body: JSON.stringify({ name, city: form.city }) })
      toast.success(`${name} bölgesi oluşturuldu.`)
      onDone()
    } catch (err) {
      setError(getErrMsg(err, 'Bölge oluşturulamadı.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="sm"
      title="Yeni Bölge Oluştur"
      subtitle="Şubelerin gruplanacağı yeni bir operasyon bölgesi tanımlayın."
      footer={<ModalFooter formId="org-region-form" onCancel={onClose} busy={busy} submitLabel="Bölgeyi Oluştur" />}
    >
      <form id="org-region-form" onSubmit={submit} className="space-y-4">
        <FormAlert message={error} />
        <Input
          label="Bölge Adı"
          isRequired
          value={form.name}
          onChange={(v) => setForm({ ...form, name: v })}
          placeholder="Örn: İstanbul Anadolu Bölgesi"
        />
        <Field label="Şehir (81 İl)">
          <SearchableSelect
            size="md"
            value={form.city}
            onChange={(v) => setForm({ ...form, city: v })}
            options={CITY_OPTIONS}
            placeholder="Şehir seçiniz..."
            searchPlaceholder="İl ara..."
            className="w-full"
          />
        </Field>
      </form>
    </AppModal>
  )
}

/* ------------------------------------------------------------------ */
/* Reassign manager (with 409 handover)                                */
/* ------------------------------------------------------------------ */

export function ReassignModal({
  user,
  onClose,
  onDone,
  regions,
  branches,
}: {
  user: AdminUserItem | null
  onClose: () => void
  onDone: () => void
  regions: AdminRegionItem[]
  branches: AdminBranchItem[]
}) {
  const { toast } = useToast()
  const isBranchRole = user?.role === 'branch_manager'
  const [targetId, setTargetId] = useState(
    user ? (isBranchRole ? String(user.branch_id ?? branches[0]?.id ?? '') : String(user.region_id ?? regions[0]?.id ?? '')) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<ManagerConflict | null>(null)
  const [busy, setBusy] = useState(false)

  const options = useMemo<SearchableOption[]>(
    () =>
      isBranchRole
        ? branches.map((b) => ({
            value: String(b.id),
            label: b.short_name,
            hint: `${b.region_name} · ${b.district}`,
            badge: b.manager_name ? 'Müdür Var' : undefined,
          }))
        : regions.map((r) => ({
            value: String(r.id),
            label: r.name,
            hint: r.city,
            badge: r.group_manager_name ? 'Müdür Var' : undefined,
          })),
    [isBranchRole, branches, regions],
  )

  async function submit(replaceExisting: boolean) {
    if (!user) return
    setError(null)
    if (!targetId) return setError(isBranchRole ? 'Lütfen hedef şubeyi seçiniz.' : 'Lütfen hedef bölgeyi seçiniz.')

    setBusy(true)
    try {
      await apiRequest(`/api/analyst/users/${user.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          branch_id: isBranchRole ? Number(targetId) : null,
          region_id: user.role === 'group_manager' ? Number(targetId) : null,
          replace_existing: replaceExisting,
        }),
      })
      toast.success(`${user.full_name} yeni göreve devredildi.`)
      onDone()
    } catch (err) {
      const c = parseManagerConflict(err)
      if (c) setConflict(c)
      else {
        setConflict(null)
        setError(getErrMsg(err, 'Görev devri tamamlanamadı.'))
      }
    } finally {
      setBusy(false)
    }
  }

  const meta = user ? ROLE_META[user.role] : null

  return (
    <AppModal
      open={Boolean(user)}
      onClose={onClose}
      size="sm"
      title="Görev Devri"
      subtitle="Kullanıcının bağlı olduğu görev yerini güncelleyin."
      footer={<ModalFooter formId="org-reassign-form" onCancel={onClose} busy={busy} submitLabel="Atamayı Güncelle" />}
    >
      {user && (
        <form
          id="org-reassign-form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(false)
          }}
          className="space-y-4"
        >
          <FormAlert message={error} />
          <div className="rounded-lg bg-secondary_subtle p-3.5 ring-1 ring-secondary">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-primary">{user.full_name}</div>
                <div className="truncate text-xs text-tertiary">{user.email}</div>
              </div>
              {meta && (
                <Badge color={meta.color} type="pill-color" size="sm">
                  {meta.label}
                </Badge>
              )}
            </div>
            <div className="mt-2.5 border-t border-secondary pt-2 text-xs text-tertiary">
              Mevcut görev yeri:{' '}
              <strong className="text-primary">{user.branch_name || user.region_name || 'Atanmadı'}</strong>
            </div>
          </div>
          <Field label={isBranchRole ? 'Hedef Şube' : 'Hedef Bölge'}>
            <SearchableSelect
              size="md"
              value={targetId}
              onChange={(v) => {
                setTargetId(v)
                setConflict(null)
              }}
              options={options}
              searchPlaceholder={isBranchRole ? 'Şube ara...' : 'Bölge ara...'}
              className="w-full"
            />
          </Field>
          <ConflictBox
            conflict={conflict}
            busy={busy}
            label="Görevi Devret"
            onConfirm={() => void submit(true)}
            onCancel={() => setConflict(null)}
          />
        </form>
      )}
    </AppModal>
  )
}
