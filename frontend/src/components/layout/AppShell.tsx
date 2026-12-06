import React from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'

export interface NavTab {
  id: string
  label: string
  icon: React.ReactNode
  badge?: number
}

interface AppShellProps {
  tabs: NavTab[]
  activeTab: string
  onSelectTab: (id: string) => void
  children: React.ReactNode
}

const ROLE_LABELS: Record<string, string> = {
  group_manager: 'Grup Müdürü',
  branch_manager: 'Şube Müdürü',
  analyst: 'Sistem Analisti',
}

export function AppShell({ tabs, activeTab, onSelectTab, children }: AppShellProps) {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()

  const scopeLabel =
    user?.role === 'branch_manager'
      ? `${user.branch_name} Şubesi`
      : user?.region_name || 'Ankara Çankaya'

  return (
    <div className="min-h-screen bg-[#f4f7fa] text-slate-900 transition-colors dark:bg-[#121215] dark:text-zinc-100">
      <header className="sticky top-0 z-40 h-[60px] border-b border-slate-200/85 bg-white/90 backdrop-blur-md transition-colors dark:border-zinc-800/90 dark:bg-zinc-950/88">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          {/* Bespoke minimal wordmark — clean, human, zero AI slop */}
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1.5 select-none">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0a4c75] dark:bg-sky-400" />
              <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">
                saha
              </span>
            </div>
            <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-zinc-800" />
            <span className="hidden text-xs font-medium text-slate-500 sm:inline-block dark:text-zinc-400">
              {scopeLabel}
            </span>
          </div>

          {/* Primary Navigation */}
          <nav className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-zinc-900">
            {tabs.map((tab) => {
              const active = tab.id === activeTab
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-white text-[#0a4c75] shadow-2xs dark:bg-zinc-800 dark:text-sky-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span className="ml-0.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right Controls: Name & Title (no avatar!) + Theme Toggle + Logout */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-semibold leading-tight text-slate-900 dark:text-zinc-100">
                {user?.full_name}
              </div>
              <div className="text-[11px] leading-tight text-slate-500 dark:text-zinc-400">
                {user ? ROLE_LABELS[user.role] || user.role : ''}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Açık Tema' : 'Koyu Tema'}
                aria-label="Temayı değiştir"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={logout}
                title="Çıkış Yap"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Çıkış</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6 sm:px-8">{children}</main>
    </div>
  )
}
