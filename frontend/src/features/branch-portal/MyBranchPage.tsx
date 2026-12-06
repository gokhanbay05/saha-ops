import React, { useEffect, useState } from 'react'
import { ArrowRight, Bell, CheckCircle2, Clock, Edit3, Save, Users } from 'lucide-react'
import { apiRequest } from '../../api/client'
import type { MyBranchOverviewResponse } from '../../types/api'
import { Card } from '../../components/ui/Card'
import { InfoTooltip } from '../../components/ui/InfoTooltip'
import { HighlightQuote } from '../../components/ui/HighlightQuote'
import { PlatformTrendChart } from '../../components/charts/PlatformTrendChart'

interface MyBranchPageProps {
  onOpenProcesses: () => void
}

const BRANCH_TYPES = [
  'Cadde · Paket Ağırlıklı',
  'Merkezi Cadde',
  'İş & Yaya Merkezi',
  'AVM İçi',
  'Üniversite / Kampüs Çevresi',
]

export function MyBranchPage({ onOpenProcesses }: MyBranchPageProps) {
  const [data, setData] = useState<MyBranchOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Editable operational profile state
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [form, setForm] = useState({
    branch_type: '',
    staff_count: 15,
    courier_count: 5,
  })

  function hydrateForm(res: MyBranchOverviewResponse) {
    setForm({
      branch_type: res.branch.branch_type,
      staff_count: res.operational.staff_count,
      courier_count: res.operational.courier_count,
    })
  }

  useEffect(() => {
    setLoading(true)
    apiRequest<MyBranchOverviewResponse>('/api/analytics/my-branch')
      .then((res) => {
        setData(res)
        hydrateForm(res)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Şube verisi yüklenemedi.'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveMsg(null)
    try {
      const updated = await apiRequest<MyBranchOverviewResponse>('/api/analytics/my-branch/profile', {
        method: 'PUT',
        body: JSON.stringify({
          branch_type: form.branch_type,
          staff_count: Number(form.staff_count),
          courier_count: Number(form.courier_count),
        }),
      })
      setData(updated)
      hydrateForm(updated)
      setEditing(false)
      setSaveMsg('Şube bilgileri güncellendi. Bölge analizleri ve iş yükü metrikleri anında yenilendi.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güncelleme başarısız.')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
        Yükleniyor...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || 'Veri alınamadı.'}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100 dark:text-white">
              {data.branch.short_name} Şubesi
            </h1>
            <InfoTooltip
              align="left"
              text="Yalnızca kendi şubenize ait değerlendirme, güncel operasyon verileri ve atanan aksiyon süreçlerini görüntülüyorsunuz."
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">{data.branch.branch_type}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditing((v) => !v)
              setSaveMsg(null)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 transition hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {editing ? 'Düzenlemeyi Kapat' : 'Şube & Kadro Bilgilerini Düzenle'}
          </button>

          {data.kpis.waiting_my_action > 0 && (
            <button
              type="button"
              onClick={onOpenProcesses}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
            >
              <Bell className="h-3.5 w-3.5" />
              {data.kpis.waiting_my_action} Süreç Geri Bildiriminizi Bekliyor
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {saveMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {saveMsg}
        </div>
      )}

      {/* Editable Branch Staff & Profile (Orders & Prep Time are read-only from POS/KDS) */}
      {editing && (
        <Card
          title="Şube Profili & Güncel Kadro"
          tooltip="Personel giriş-çıkışı veya kurye değişikliklerini buradan güncelleyin. Günlük sipariş ve hazırlık süresi POS/KDS sisteminden otomatik okunur."
        >
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300 dark:text-zinc-300">Şube Tipi</label>
                <select
                  value={form.branch_type}
                  onChange={(e) => setForm({ ...form, branch_type: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-900"
                >
                  {!BRANCH_TYPES.includes(form.branch_type) && (
                    <option value={form.branch_type}>{form.branch_type}</option>
                  )}
                  {BRANCH_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300 dark:text-zinc-300">
                  Aktif Çalışan Sayısı
                </label>
                <input
                  type="number"
                  min={3}
                  max={80}
                  required
                  value={form.staff_count}
                  onChange={(e) => setForm({ ...form, staff_count: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 px-3 py-2 text-xs font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-zinc-300 dark:text-zinc-300">
                  Aktif Kurye Sayısı
                </label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  required
                  value={form.courier_count}
                  onChange={(e) => setForm({ ...form, courier_count: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 px-3 py-2 text-xs font-semibold tabular-nums outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-zinc-800 pt-3">
              <span className="text-[11px] text-slate-400">
                Günlük sipariş ({data.operational.daily_orders}) ve hazırlık süresi ({data.operational.avg_prep_minutes} dk) POS/KDS verisinden gelir, elle değiştirilemez.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    hydrateForm(data)
                    setEditing(false)
                  }}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800/60"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0a4c75] hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </div>
          </form>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-5 tabular-nums">
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 dark:text-zinc-400">Şube Puanı</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
            {data.kpis.avg_rating.toFixed(2)}★
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">{data.kpis.total_reviews} yorum</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-5 tabular-nums">
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 dark:text-zinc-400">En Yüksek Sorun</div>
          <div className="mt-2 text-2xl font-semibold text-red-700">
            %{data.kpis.top_issue_rate.toFixed(1)}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-zinc-400 dark:text-zinc-400">{data.kpis.top_issue_label}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-5 tabular-nums">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
            <Users className="h-3.5 w-3.5" /> Personel Yükü
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
            {data.operational.orders_per_staff}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-zinc-400 dark:text-zinc-400">sip./kişi</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
            {data.operational.staff_count} çalışan · {data.operational.daily_orders} fiş/gün
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 p-5 tabular-nums">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
            <Clock className="h-3.5 w-3.5" /> Hazırlık & Kurye
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">
            {data.operational.avg_prep_minutes}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-zinc-400 dark:text-zinc-400">dk</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
            {data.operational.courier_count} kurye · {data.kpis.active_cases} açık süreç
          </div>
        </div>
      </div>

      {/* Breakdown & Platform Time Series */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          className="lg:col-span-5"
          title="Sorun Dağılımı"
          tooltip="Tüm platformlardan gelen olumsuz yorumların kategorilere göre oranı."
        >
          <div className="space-y-3.5">
            {data.category_breakdown.map((c) => (
              <div key={c.category}>
                <div className="mb-1 flex justify-between text-xs tabular-nums">
                  <span className="font-medium text-slate-800 dark:text-zinc-200 dark:text-zinc-200">{c.label}</span>
                  <span className="text-slate-600 dark:text-zinc-400 dark:text-zinc-400">
                    <strong className="text-slate-900 dark:text-zinc-100 dark:text-white">%{c.rate_pct.toFixed(1)}</strong> ({c.neg_count})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${c.rate_pct >= 30 ? 'bg-red-600' : 'bg-slate-800'}`}
                    style={{ width: `${Math.min(100, c.rate_pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card
          className="lg:col-span-7"
          title="Platform Seyri"
          tooltip="Şubenizin Yemeksepeti, Trendyol ve Migros kanallarındaki aylık şikâyet oranı."
        >
          <PlatformTrendChart
            months={data.platform_time_series.months}
            platforms={data.platform_time_series.platforms}
            height={265}
          />
        </Card>
      </div>

      {/* Recent Negative Reviews */}
      <Card
        title="Son Müşteri Yorumları"
        tooltip="Şubenize son dönemde gelen olumsuz yorumlar ve öne çıkan müşteri ifadeleri."
      >
        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {data.recent_reviews.map((rev) => (
            <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 dark:text-zinc-400">
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300 dark:text-zinc-300">{rev.review_code}</span>
                  <span>·</span>
                  <span>{rev.platform}</span>
                  <span>·</span>
                  <span>{rev.review_date}</span>
                  <span>·</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 dark:text-white">{rev.rating.toFixed(1)}★</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rev.aspects.map((a) => (
                    <span
                      key={a.id}
                      className="rounded-md bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] text-slate-700 dark:text-zinc-300 dark:text-zinc-300"
                    >
                      {a.category_label}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-zinc-200 dark:text-zinc-200">
                <HighlightQuote
                  text={rev.text}
                  quotes={rev.aspects.map((a) => a.rationale_quote)}
                />
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
