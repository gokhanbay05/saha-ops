import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

export interface BranchOption {
  id: number
  short_name: string
  name?: string
  rate_pct?: number
  status?: string
}

interface BranchComboboxProps {
  options: BranchOption[]
  value: number
  onChange: (branchId: number) => void
  placeholder?: string
}

export function BranchCombobox({
  options,
  value,
  onChange,
  placeholder = 'Şube seçin...',
}: BranchComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const selected = options.find((o) => o.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    if (!q) return options
    return options.filter(
      (o) =>
        o.short_name.toLocaleLowerCase('tr-TR').includes(q) ||
        (o.name && o.name.toLocaleLowerCase('tr-TR').includes(q)),
    )
  }, [options, query])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10)
    } else {
      setQuery('')
    }
  }, [open])

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-w-[185px] max-w-[225px] items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 shadow-2xs transition hover:border-slate-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600"
      >
        <span className="flex items-center gap-2 truncate">
          {selected?.status && (
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                selected.status === 'anomaly'
                  ? 'bg-red-500'
                  : selected.status === 'chronic_region'
                    ? 'bg-amber-500'
                    : 'bg-sky-500'
              }`}
            />
          )}
          <span className="truncate">{selected ? selected.short_name : placeholder}</span>
          {typeof selected?.rate_pct === 'number' && (
            <span className="text-[11px] text-slate-400 tabular-nums dark:text-zinc-400">
              %{selected.rate_pct.toFixed(1)}
            </span>
          )}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500" />
      </button>

      {open && (
        <div className="animate-modal-pop absolute right-0 z-50 mt-1.5 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5 dark:border-zinc-800">
            <Search className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Şube ara (${options.length} şube)...`}
              className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            {filtered.map((opt) => {
              const isSelected = opt.id === value
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'bg-[#0a4c75] text-white dark:bg-sky-500 dark:text-zinc-950'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    {opt.status && (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          opt.status === 'anomaly'
                            ? 'bg-red-500'
                            : opt.status === 'chronic_region'
                              ? 'bg-amber-500'
                              : 'bg-sky-500'
                        }`}
                      />
                    )}
                    <span className="truncate font-medium">{opt.short_name}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    {typeof opt.rate_pct === 'number' && (
                      <span
                        className={
                          isSelected
                            ? 'text-white/80 dark:text-zinc-900/80'
                            : 'text-slate-500 dark:text-zinc-400'
                        }
                      >
                        %{opt.rate_pct.toFixed(1)}
                      </span>
                    )}
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              )
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-zinc-500">
                Eşleşen şube bulunamadı
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
