import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { Toaster, toast as sonnerToast } from 'sonner'
import { useTheme } from './ThemeContext'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

interface ToastContextValue {
  notify: (variant: ToastVariant, message: string, title?: string) => void
  toast: {
    success: (message: string, title?: string) => void
    error: (message: string, title?: string) => void
    warning: (message: string, title?: string) => void
    info: (message: string, title?: string) => void
  }
  dismiss: (id?: string | number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

/**
 * Thin context facade over Sonner so every feature uses a consistent,
 * Apple-style stacked bottom-center toast API.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme()

  const value = useMemo<ToastContextValue>(() => {
    const fire = (variant: ToastVariant, message: string, title?: string) => {
      const opts = title ? { description: message } : undefined
      const primary = title ?? message
      if (variant === 'success') sonnerToast.success(primary, opts)
      else if (variant === 'error') sonnerToast.error(primary, opts)
      else if (variant === 'warning') sonnerToast.warning(primary, opts)
      else sonnerToast.info(primary, opts)
    }
    return {
      notify: fire,
      dismiss: (id) => sonnerToast.dismiss(id),
      toast: {
        success: (msg, title) => fire('success', msg, title),
        error: (msg, title) => fire('error', msg, title),
        warning: (msg, title) => fire('warning', msg, title),
        info: (msg, title) => fire('info', msg, title),
      },
    }
  }, [])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        position="bottom-center"
        theme={theme}
        richColors
        closeButton
        toastOptions={{
          style: {
            borderRadius: '14px',
            fontFamily: 'var(--font-sans)',
            fontSize: '12.5px',
          },
        }}
      />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
