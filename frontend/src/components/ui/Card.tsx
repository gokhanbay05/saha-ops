import React from 'react'
import { InfoTooltip } from './InfoTooltip'

interface CardProps {
  title?: string
  tooltip?: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export function Card({ title, tooltip, subtitle, action, children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/85 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-none ${className}`}
    >
      {(title || subtitle || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && (
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                  {title}
                </h2>
                {tooltip && <InfoTooltip text={tooltip} align="left" />}
              </div>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
