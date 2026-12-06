import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import { ArrowRight, Clock, Expand, MapPin, RotateCcw, Star, Users, X } from 'lucide-react'
import type { MapBranchPoint, TableBranchRow } from '../../types/api'
import { useTheme } from '../../context/ThemeContext'
import { Sparkline } from './Sparkline'

interface BranchMapProps {
  branches: MapBranchPoint[]
  tableRows?: TableBranchRow[]
  selectedBranchId: number | null
  issueLabel: string
  height?: number
  onSelectBranch: (branchId: number | null) => void
  onOpenDiagnosis: (branchId: number, categoryOverride?: string) => void
}

const MAPTILER_KEY = (import.meta.env.VITE_MAPTILER_KEY as string | undefined)?.trim()

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  Siparis_Dogrulugu_Eksik: 'Sipariş / Eksik',
  Sicaklik_Tazelik_Paketleme: 'Sıcaklık / Paket',
  Teslimat_Hizi_Kurye: 'Hız / Kurye',
  Urun_Lezzet_Hijyen: 'Lezzet / Hijyen',
  Fiyat_Porsiyon_Deger: 'Fiyat / Porsiyon',
  Platform_Destek_Iade: 'Platform / İade',
}

const OSM_FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap',
    },
  },
  layers: [{ id: 'osm-layer', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 19 }],
}

function getStyleSpec(theme: 'light' | 'dark'): string | StyleSpecification {
  if (MAPTILER_KEY && MAPTILER_KEY !== 'your_maptiler_key_here') {
    return theme === 'dark'
      ? `https://api.maptiler.com/maps/streets-v2-dark/style.json?key=${MAPTILER_KEY}`
      : `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`
  }
  return OSM_FALLBACK_STYLE
}

function markerColor(status: MapBranchPoint['status']): string {
  if (status === 'anomaly') return '#dc2626'
  if (status === 'chronic_region') return '#d97706'
  return '#0a4c75'
}

function statusBadge(status: MapBranchPoint['status']) {
  if (status === 'anomaly')
    return {
      label: 'Anomali',
      cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900/70',
    }
  if (status === 'chronic_region')
    return {
      label: 'Bölge Kronik',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/70',
    }
  return {
    label: 'Normal',
    cls: 'bg-sky-50 text-[#0a4c75] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900/70',
  }
}

export function BranchMap({
  branches,
  tableRows = [],
  selectedBranchId,
  issueLabel,
  height = 400,
  onSelectBranch,
  onOpenDiagnosis,
}: BranchMapProps) {
  const { theme } = useTheme()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])
  const branchesRef = useRef<MapBranchPoint[]>(branches)
  branchesRef.current = branches

  const fittedOnceRef = useRef(false)
  const fallbackAppliedRef = useRef(false)
  const [mapReady, setMapReady] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [modalBranchId, setModalBranchId] = useState<number | null>(null)

  const onSelectRef = useRef(onSelectBranch)
  onSelectRef.current = onSelectBranch

  const modalBranch = branches.find((b) => b.branch_id === modalBranchId) ?? null
  const modalTableRow = tableRows.find((r) => r.branch_id === modalBranchId) ?? null

  function fitAllBranches(map: maplibregl.Map, list: MapBranchPoint[], animate = true) {
    if (list.length === 0) return
    if (list.length === 1) {
      map.flyTo({ center: [list[0].lng, list[0].lat], zoom: 13.6, duration: animate ? 450 : 0 })
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    list.forEach((b) => bounds.extend([b.lng, b.lat]))
    map.fitBounds(bounds, { padding: 54, maxZoom: 13.6, duration: animate ? 520 : 0 })
  }

  // Initialize MapLibre instance
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    fallbackAppliedRef.current = false
    fittedOnceRef.current = false
    setMapReady(false)

    const map = new maplibregl.Map({
      container: el,
      style: getStyleSpec(theme),
      center: [32.815, 39.904],
      zoom: 11.4,
      pitchWithRotate: false,
      dragRotate: false,
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left')

    map.on('load', () => {
      map.resize()
      setMapReady(true)
      if (!fittedOnceRef.current && branchesRef.current.length > 0) {
        fitAllBranches(map, branchesRef.current, false)
        fittedOnceRef.current = true
      }
    })

    map.on('error', (evt) => {
      const status = (evt?.error as { status?: number } | undefined)?.status
      if (!fallbackAppliedRef.current && (status === 401 || status === 403 || status === 404)) {
        fallbackAppliedRef.current = true
        map.setStyle(OSM_FALLBACK_STYLE)
      }
    })

    map.on('click', () => {
      onSelectRef.current(null)
    })

    const ro = new ResizeObserver(() => {
      map.resize()
    })
    ro.observe(el)

    mapRef.current = map

    return () => {
      ro.disconnect()
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
    // Re-init cleanly when theme flips so vector style switches seamlessly
  }, [theme])

  // Resize smoothly when expanding/collapsing full map view
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const t = setTimeout(() => {
      map.resize()
      if (!modalBranchId && branchesRef.current.length > 0) {
        fitAllBranches(map, branchesRef.current, true)
      }
    }, 220)
    return () => clearTimeout(t)
  }, [expanded, modalBranchId])

  // Render crisp custom markers
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    if (branches.length === 0) return

    const compactMode = branches.length > 6 && !expanded

    branches.forEach((b) => {
      const color = markerColor(b.status)
      const isSelected = selectedBranchId === b.branch_id || modalBranchId === b.branch_id
      const baseZ = isSelected ? '30' : b.status === 'anomaly' ? '20' : '10'

      const el = document.createElement('button')
      el.type = 'button'
      el.style.cursor = 'pointer'
      el.style.border = 'none'
      el.style.background = 'transparent'
      el.style.padding = '0'

      let dotEl: HTMLElement | null = null
      let hoverBadgeEl: HTMLElement | null = null

      if (compactMode) {
        const badgeBg = theme === 'dark' ? '#18181b' : '#ffffff'
        const badgeText = theme === 'dark' ? '#f4f4f5' : '#0f172a'
        const badgeBorder = theme === 'dark' ? '#3f3f46' : '#cbd5e1'

        el.innerHTML = `
          <div style="position:relative;display:flex;align-items:center;justify-content:center;">
            <div data-role="hover-badge" style="
              position:absolute;
              bottom:calc(100% + 8px);
              left:50%;
              transform:translate(-50%, 4px) scale(0.96);
              opacity:0;
              pointer-events:none;
              display:inline-flex;
              align-items:center;
              gap:5px;
              background:${badgeBg};
              border:1px solid ${badgeBorder};
              border-radius:9999px;
              padding:3px 9px 3px 6px;
              box-shadow:0 6px 18px rgba(15,23,42,0.22);
              white-space:nowrap;
              font-size:11px;
              font-weight:600;
              color:${badgeText};
              transition:opacity 140ms ease, transform 160ms cubic-bezier(0.16,1,0.3,1);
            ">
              <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
              <span>${b.short_name}</span>
              <span style="color:${color};font-variant-numeric:tabular-nums;">%${b.issue_rate_pct.toFixed(1)}</span>
            </div>
            <div data-role="dot" style="
              width:${isSelected ? 20 : 15}px;
              height:${isSelected ? 20 : 15}px;
              border-radius:9999px;
              background:${color};
              border:2.5px solid #ffffff;
              box-shadow:0 3px 10px rgba(15,23,42,0.34)${isSelected ? ',0 0 0 3px rgba(10,76,117,0.45)' : ''};
              transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);
            "></div>
          </div>
        `
        dotEl = el.querySelector('[data-role="dot"]') as HTMLElement | null
        hoverBadgeEl = el.querySelector('[data-role="hover-badge"]') as HTMLElement | null
      } else {
        el.innerHTML = `
          <div data-role="pill" style="
            display:inline-flex;
            align-items:center;
            gap:6px;
            background:${theme === 'dark' ? '#18181b' : '#ffffff'};
            border:1.5px solid ${isSelected ? (theme === 'dark' ? '#38bdf8' : '#0a4c75') : color};
            border-radius:9999px;
            padding:4px 10px 4px 6px;
            box-shadow:0 4px 12px rgba(15,23,42,0.2);
            white-space:nowrap;
            font-size:11.5px;
            font-weight:600;
            color:${theme === 'dark' ? '#f4f4f5' : '#0f172a'};
            transition:transform 150ms cubic-bezier(0.175,0.885,0.32,1.275);
          ">
            <span style="width:9px;height:9px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
            <span>${b.short_name}</span>
            <span style="color:${color};font-variant-numeric:tabular-nums;">%${b.issue_rate_pct.toFixed(1)}</span>
          </div>
        `
        dotEl = el.querySelector('[data-role="pill"]') as HTMLElement | null
      }

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([b.lng, b.lat])
        .addTo(map)

      const markerRoot = marker.getElement()
      markerRoot.style.zIndex = baseZ

      el.addEventListener('mouseenter', () => {
        markerRoot.style.zIndex = '60'
        if (dotEl) dotEl.style.transform = compactMode ? 'scale(1.24)' : 'scale(1.08)'
        if (hoverBadgeEl) {
          hoverBadgeEl.style.opacity = '1'
          hoverBadgeEl.style.transform = 'translate(-50%, 0) scale(1)'
        }
      })
      el.addEventListener('mouseleave', () => {
        markerRoot.style.zIndex = baseZ
        if (dotEl) dotEl.style.transform = 'scale(1)'
        if (hoverBadgeEl) {
          hoverBadgeEl.style.opacity = '0'
          hoverBadgeEl.style.transform = 'translate(-50%, 4px) scale(0.96)'
        }
      })
      el.addEventListener('click', (evt) => {
        evt.stopPropagation()
        onSelectRef.current(b.branch_id)
        setModalBranchId(b.branch_id)
        setExpanded(true)
        map.flyTo({
          center: [b.lng, b.lat],
          zoom: 14.3,
          duration: 620,
          essential: true,
        })
      })

      markersRef.current.push(marker)
    })

    if (mapReady && !fittedOnceRef.current) {
      fitAllBranches(map, branches, false)
      fittedOnceRef.current = true
    }
  }, [branches, selectedBranchId, modalBranchId, mapReady, expanded, theme])

  // Close expanded map on Escape
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false)
        setModalBranchId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])

  const mapFrame = (
    <div
      style={expanded ? undefined : { height }}
      className={
        expanded
          ? 'fixed inset-4 sm:inset-8 z-50 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl transition-all duration-300 dark:border-zinc-700 dark:bg-zinc-950'
          : 'relative w-full overflow-hidden rounded-xl border border-slate-200/90 bg-slate-100 transition-all duration-300 dark:border-zinc-800 dark:bg-zinc-900'
      }
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Left Map Controls */}
      <div className="absolute left-3.5 top-3.5 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onSelectBranch(null)
            setModalBranchId(null)
            if (mapRef.current) fitAllBranches(mapRef.current, branches, true)
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/92 px-3 py-1.5 text-[11.5px] font-medium text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-3 w-3" />
          Tüm Bölge ({branches.length})
        </button>

        {!expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Haritayı Büyüt"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/92 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Expand className="h-3 w-3" />
            Büyüt
          </button>
        )}
      </div>

      {/* Top-Right Close Button in Expanded Fullscreen Map */}
      {expanded && (
        <button
          type="button"
          onClick={() => {
            setExpanded(false)
            setModalBranchId(null)
          }}
          aria-label="Haritayı kapat"
          className="absolute right-3.5 top-3.5 z-30 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-md transition hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="h-3.5 w-3.5" />
          Kapat
        </button>
      )}

      {/* Rich GeoSocial-style Floating Branch Inspection Drawer/Modal inside Expanded Map */}
      {expanded && modalBranch && (
        <div className="animate-modal-pop absolute bottom-3.5 right-3.5 top-14 z-30 flex w-[calc(100%-1.75rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-zinc-700/90 dark:bg-zinc-900/95">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-zinc-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  {modalBranch.short_name}
                </h3>
                <span
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                    statusBadge(modalBranch.status).cls
                  }`}
                >
                  {statusBadge(modalBranch.status).label}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-zinc-400">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{modalBranch.address}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setModalBranchId(null)}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Rich Content */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Primary Issue Metric + Sparkline */}
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div className="tabular-nums">
                <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {issueLabel}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white">
                    %{modalBranch.issue_rate_pct.toFixed(1)}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      modalBranch.delta_pp >= 4
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {modalBranch.delta_pp >= 0 ? '+' : ''}
                    {modalBranch.delta_pp.toFixed(1)}p bölge farkı
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  {modalBranch.issue_neg_count} / {modalBranch.total_reviews} yorum · {modalBranch.kelley_label}
                </div>
              </div>
              {modalTableRow && (
                <div className="shrink-0 text-right">
                  <div className="mb-1 text-[10px] text-slate-400">6 Ay Seyir</div>
                  <Sparkline
                    values={modalTableRow.sparkline.map((s) => s.rate_pct)}
                    isAlert={modalBranch.status === 'anomaly'}
                  />
                </div>
              )}
            </div>

            {/* Operational Telemetry 4-Grid */}
            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-xl border border-slate-200/75 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  <Users className="h-3 w-3" /> Personel Yükü
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {modalBranch.orders_per_staff} sip./kişi
                </div>
                <div className="text-[11px] text-slate-400 dark:text-zinc-500">
                  {modalBranch.staff_count} çalışan · {modalBranch.daily_orders} fiş/gün
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/75 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  <Clock className="h-3 w-3" /> Hazırlık & Puan
                </div>
                <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <span>{modalBranch.avg_prep_minutes} dk</span>
                  <span className="text-slate-300 dark:text-zinc-700">·</span>
                  <span className="inline-flex items-center gap-0.5">
                    {modalBranch.avg_rating}
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 dark:text-zinc-500">
                  {modalBranch.branch_type}
                </div>
              </div>
            </div>

            {/* All 6 Categories Quick Overview */}
            {modalTableRow && (
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Şubedeki Tüm Sorun Kategorileri
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(modalTableRow.categories).map(([catKey, cell]) => (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => {
                        setExpanded(false)
                        setModalBranchId(null)
                        onOpenDiagnosis(modalBranch.branch_id, catKey)
                      }}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left text-xs transition hover:border-[#0a4c75] dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-sky-400"
                    >
                      <span className="truncate text-slate-600 dark:text-zinc-300">
                        {CATEGORY_SHORT_LABELS[catKey] || catKey}
                      </span>
                      <span
                        className={`ml-1.5 font-semibold tabular-nums ${
                          cell.status === 'anomaly'
                            ? 'text-red-600 dark:text-red-400'
                            : cell.status === 'chronic_region'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-800 dark:text-zinc-200'
                        }`}
                      >
                        %{cell.rate_pct.toFixed(1)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer Primary CTA */}
          <div className="border-t border-slate-100 p-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setExpanded(false)
                setModalBranchId(null)
                onOpenDiagnosis(modalBranch.branch_id)
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0a4c75] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#063554] dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400"
            >
              Kök Neden & Yorum Analizine Git
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-2.5">
      {expanded && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-sm transition-opacity"
          onClick={() => {
            setExpanded(false)
            setModalBranchId(null)
          }}
        />
      )}

      {/* Keep layout height stable when map pops into fullscreen modal */}
      {expanded && <div style={{ height }} className="w-full rounded-xl bg-slate-100 dark:bg-zinc-900" />}

      {mapFrame}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Anomali
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Bölge Kronik
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0a4c75] dark:bg-sky-500" />
            Normal
          </span>
        </div>
        <span className="text-[11px] text-slate-400 dark:text-zinc-500">
          Detaylı şube kartı için bir noktaya tıklayın
        </span>
      </div>
    </div>
  )
}
