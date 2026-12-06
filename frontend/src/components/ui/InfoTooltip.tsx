import { HelpCircle } from 'lucide-react'

interface InfoTooltipProps {
  text: string
  align?: 'left' | 'center' | 'right'
}

export function InfoTooltip({ text, align = 'center' }: InfoTooltipProps) {
  const posClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      className="group/tip relative inline-flex items-center align-middle"
      onClick={(e) => e.stopPropagation()}
    >
      <span
        role="button"
        tabIndex={0}
        aria-label={text}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-slate-400 transition hover:text-slate-700 focus:outline-none dark:text-zinc-500 dark:hover:text-zinc-200"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-50 mb-2 hidden w-60 rounded-xl bg-slate-900 px-3 py-2 text-left text-[11.5px] font-normal leading-relaxed text-slate-100 shadow-xl ring-1 ring-white/10 group-hover/tip:block group-focus-within/tip:block dark:bg-zinc-800 dark:text-zinc-100 ${posClass}`}
      >
        {text}
      </span>
    </span>
  )
}
