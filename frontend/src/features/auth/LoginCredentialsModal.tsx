import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { AlertOctagon, ArrowLeft, ArrowRight, CheckCircle, ChevronDown, Lock01, Mail01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AppModal } from "@/components/domain/app-modal";
import { apiRequest } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { useBrand } from "@/context/BrandContext";
import { cx } from "@/utils/cx";

const DEMO_QUICK_ACCOUNTS = [
  { label: "Grup Müdürü", email: "mudur@qsr.local" },
  { label: "Şube (Cebeci)", email: "cebeci@qsr.local" },
  { label: "Şube (Armada)", email: "armada@qsr.local" },
  { label: "Veri Analisti", email: "analist@qsr.local" },
  { label: "Sistem Yöneticisi", email: "admin@qsr.local" },
];

export function LoginCredentialsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { login } = useAuth();
  const { workspace } = useBrand();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  useEffect(() => {
    if (open) {
      setMode("login");
      setError(null);
      setResetSuccess(null);
      setShowDemoAccounts(false);
    }
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResetSuccess(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        onClose();
      } else {
        const res = await apiRequest<{ message: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: email.trim() }),
        });
        setResetSuccess(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : mode === "login" ? "Giriş yapılamadı." : "Sıfırlama talebi gönderilemedi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="sm"
      title={mode === "login" ? "Mevcut Hesapla Giriş" : "Şifre Sıfırlama Talebi"}
      subtitle={
        mode === "login"
          ? `${workspace.brand_name} çalışma alanına kayıtlı hesabınızla oturum açın.`
          : "Kayıtlı e-posta adresinizi girin; talebiniz sistem yöneticisine iletilir."
      }
    >
      {mode === "forgot" && (
        <div className="mb-4">
          <Button color="link-gray" size="sm" iconLeading={ArrowLeft} onPress={() => { setMode("login"); setError(null); setResetSuccess(null); }}>
            Girişe dön
          </Button>
        </div>
      )}

      {mode === "forgot" && resetSuccess ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg bg-success-primary p-3 text-xs leading-relaxed text-success-primary ring-1 ring-utility-green-200">
            <CheckCircle className="mt-0.5 size-4 shrink-0 text-fg-success-primary" />
            <span>{resetSuccess}</span>
          </div>
          <Button color="secondary" size="md" className="w-full" onPress={() => setMode("login")}>Giriş Ekranına Dön</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label={mode === "login" ? "E-posta" : "Kayıtlı E-posta"} type="email" size="md" isRequired hideRequiredIndicator autoComplete="email" icon={Mail01} value={email} onChange={setEmail} placeholder="ad.soyad@firma.com" />

          {mode === "login" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-secondary">Şifre</span>
                <Button color="link-color" size="sm" onPress={() => { setError(null); setResetSuccess(null); setMode("forgot"); }}>
                  Şifremi unuttum
                </Button>
              </div>
              <Input type="password" size="md" isRequired autoComplete="current-password" icon={Lock01} inputClassName="pr-10 font-sans" value={password} onChange={setPassword} placeholder="••••••" />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-error_subtle bg-error-primary px-3 py-2 text-xs font-medium text-error-primary">
              <AlertOctagon className="mt-0.5 size-4 shrink-0 text-fg-error-primary" />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" color="primary" size="md" isLoading={submitting} showTextWhileLoading iconTrailing={mode === "login" ? ArrowRight : undefined} className="w-full">
            {submitting
              ? mode === "login" ? "Giriş yapılıyor..." : "Gönderiliyor..."
              : mode === "login" ? "Giriş Yap" : "Sıfırlama Talebi Gönder"}
          </Button>

          {mode === "login" && workspace.is_demo_mode && (
            <div className="border-t border-secondary pt-3">
              <button
                type="button"
                onClick={() => setShowDemoAccounts((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs font-medium text-tertiary transition hover:text-primary"
              >
                <span>Demo hesabı ile doldur</span>
                <ChevronDown
                  className={cx(
                    "size-3.5 transition-transform duration-150",
                    showDemoAccounts && "rotate-180",
                  )}
                />
              </button>
              {showDemoAccounts && (
                <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl bg-secondary p-2.5 ring-1 ring-secondary">
                  {DEMO_QUICK_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword("123456");
                        setError(null);
                      }}
                      className={cx(
                        "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition",
                        email === acc.email
                          ? "bg-brand-solid text-primary_on-brand"
                          : "bg-primary text-secondary ring-1 ring-secondary hover:bg-primary_hover",
                      )}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </AppModal>
  );
}
