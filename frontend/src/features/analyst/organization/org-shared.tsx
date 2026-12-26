import type { ReactNode } from 'react'
import { AlertTriangle } from '@untitledui/icons'
import type { BadgeColors } from '@/components/base/badges/badge-types'
import { Button } from '@/components/base/buttons/button'
import type { SearchableOption } from '@/components/domain'

export interface AdminRegionItem {
  id: number
  name: string
  city: string
  branch_count: number
  group_manager_id: number | null
  group_manager_name: string | null
}

export interface AdminBranchItem {
  id: number
  code: string
  short_name: string
  name: string
  region_id: number
  region_name: string
  district: string
  address: string
  lat: number
  lng: number
  is_active: boolean
  review_count: number
  manager_id: number | null
  manager_name: string | null
}

export interface AdminUserItem {
  id: number
  full_name: string
  email: string
  title: string
  role: string
  region_id: number | null
  region_name: string | null
  branch_id: number | null
  branch_name: string | null
  is_active: boolean
}

/** Backend 409 payload when a branch/region already has a manager. */
export interface ManagerConflict {
  existing_name?: string
  message: string
}

export const ROLE_META: Record<string, { label: string; color: BadgeColors }> = {
  branch_manager: { label: 'Şube Müdürü', color: 'success' },
  group_manager: { label: 'Grup Müdürü', color: 'brand' },
  analyst: { label: 'Veri Analisti', color: 'orange' },
  super_admin: { label: 'Sistem Yöneticisi', color: 'warning' },
}

export const STATUS_OPTIONS: SearchableOption[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'active', label: 'Aktif' },
  { value: 'inactive', label: 'Pasif' },
]

export function parseManagerConflict(err: unknown): ManagerConflict | null {
  if (!(err instanceof Error)) return null
  try {
    const p = JSON.parse(err.message) as { code?: string; existing_name?: string; message?: string }
    if (p?.code === 'MANAGER_EXISTS' && p.message) return { existing_name: p.existing_name, message: p.message }
  } catch {
    /* plain text error */
  }
  return null
}

export function getErrMsg(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    try {
      const p = JSON.parse(err.message) as { message?: string }
      if (p?.message) return p.message
    } catch {
      return err.message
    }
  }
  return fallback
}

/** Label + control wrapper for controls that have no built-in label (e.g. SearchableSelect). */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-secondary">{label}</span>
        {hint && <span className="text-xs text-tertiary">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="flex items-start gap-2 rounded-lg bg-error-primary px-3.5 py-2.5 text-sm text-error-primary ring-1 ring-error_subtle">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

/** Manager-handover confirmation shown when the backend answers 409 MANAGER_EXISTS. */
export function ConflictBox({
  conflict,
  busy,
  label,
  onConfirm,
  onCancel,
}: {
  conflict: ManagerConflict | null
  busy: boolean
  label: string
  onConfirm: () => void
  onCancel: () => void
}) {
  if (!conflict) return null
  return (
    <div className="rounded-lg bg-warning-primary p-4 ring-1 ring-secondary">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-fg-warning-primary" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="text-sm font-semibold text-primary">Görev Devri Onayı</div>
          <p className="text-sm text-secondary">{conflict.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" isLoading={busy} onPress={onConfirm}>
              {label}
            </Button>
            <Button size="sm" color="tertiary" onPress={onCancel}>
              İptal
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ModalFooter({
  formId,
  onCancel,
  busy,
  submitLabel,
}: {
  formId: string
  onCancel: () => void
  busy: boolean
  submitLabel: string
}) {
  return (
    <>
      <Button color="secondary" onPress={onCancel}>
        Vazgeç
      </Button>
      <Button type="submit" form={formId} isLoading={busy}>
        {submitLabel}
      </Button>
    </>
  )
}
