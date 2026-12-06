import React, { useState } from 'react'
import { Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'

const TEST_ACCOUNTS = [
  {
    label: 'Grup Müdürü (Bölge)',
    email: 'mudur@qsr.local',
    desc: '15 şube · Sorun Merkezi, Kök Neden, Onaylar',
  },
  {
    label: 'Cebeci Şube Müdürü',
    email: 'cebeci@qsr.local',
    desc: 'Cebeci şubesi · kadro güncelleme & süreçler',
  },
  {
    label: 'Saraçoğlu Şube Müdürü',
    email: 'saracoglu@qsr.local',
    desc: 'Saraçoğlu · bekleyen saha geri bildirimi',
  },
  {
    label: 'Sistem Analisti',
    email: 'analist@qsr.local',
    desc: 'Eşik kuralları, operasyon verisi & ABSA',
  },
]

export function LoginPage() {
  const { login } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [email, setEmail] = useState('mudur@qsr.local')
  const [password, setPassword] = useState('123456')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#f4f7fa] px-4 py-12 transition-colors dark:bg-[#121215]">
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Açık Tema' : 'Koyu Tema'}
        className="absolute right-6 top-6 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12 dark:border-zinc-800 dark:bg-zinc-900">
        {/* Left pane */}
        <div className="flex flex-col justify-between bg-[#0a4c75] p-8 text-white lg:col-span-5 lg:p-10 dark:bg-zinc-950 dark:border-r dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 select-none">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-300" />
              <span className="text-xl font-bold tracking-tight">saha</span>
            </div>
            <h1 className="mt-6 text-2xl font-semibold leading-snug tracking-tight">
              Çok Kaynaklı Müşteri Geri Bildirimi & Bölge Operasyon Analizi
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-sky-100/80 dark:text-zinc-400">
              Sorun odaklı bölgesel izleme, şube bazlı kök neden ve iş yükü çapraz analizi, geri
              beslemeli yönetici onay akışı.
            </p>
          </div>

          <div className="mt-8 space-y-2 border-t border-white/15 pt-6 text-xs text-sky-100/75 dark:border-zinc-800 dark:text-zinc-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Rol tabanlı yetki ve şube veri izolasyonu</span>
            </div>
            <div>Ankara Çankaya · 15 Şube · 3.856 Yorum</div>
          </div>
        </div>

        {/* Right form */}
        <div className="p-8 lg:col-span-7 lg:p-10">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Hesabınıza Giriş Yapın
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Rolünüze göre yetkili olduğunuz operasyon ekranları otomatik açılır.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-[#0a4c75] focus:ring-2 focus:ring-[#0a4c75]/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400"
                  placeholder="ornek@qsr.local"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-zinc-300">
                Şifre
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-[#0a4c75] focus:ring-2 focus:ring-[#0a4c75]/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-sky-400"
                  placeholder="••••••"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#0a4c75] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#063554] disabled:opacity-60 dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400"
            >
              {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>

          <div className="mt-7 border-t border-slate-200 pt-5 dark:border-zinc-800">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-zinc-300">
                Hızlı Rol Girişi
              </span>
              <span className="text-slate-400 dark:text-zinc-500">Şifre: 123456</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TEST_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email)
                    setPassword('123456')
                    setError(null)
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    email === acc.email
                      ? 'border-[#0a4c75] bg-sky-50/60 dark:border-sky-400 dark:bg-sky-950/40'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    {acc.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                    {acc.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
