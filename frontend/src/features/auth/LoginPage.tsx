import type { FormEvent } from "react";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Compass03,
  Lock01,
  Mail01,
  Moon01,
  Rocket02,
  Sun,
} from "@untitledui/icons";
import { Tabs } from "@/components/application/tabs/tabs";
import { Avatar } from "@/components/base/avatar/avatar";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { ButtonUtility } from "@/components/base/buttons/button-utility";
import { Input } from "@/components/base/input/input";
import { cx } from "@/utils/cx";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { EASE_OUT_FAST } from "../../lib/motion";
import { LoginOnboardingPane } from "./LoginOnboardingPane";
import { LoginShowcasePanel } from "./LoginShowcasePanel";

const DEMO_ACCOUNTS = [
  { initials: "GM", role: "Grup Müdürü", scope: "Ankara Çankaya", email: "mudur@qsr.local" },
  { initials: "CB", role: "Şube Müdürü", scope: "Cebeci", email: "cebeci@qsr.local" },
  { initials: "AR", role: "Şube Müdürü", scope: "Armada AVM", email: "armada@qsr.local" },
  { initials: "VA", role: "Veri Analisti", scope: "Kural Motoru", email: "analist@qsr.local" },
  { initials: "SY", role: "Sistem Yöneticisi", scope: "Tüm Bölgeler", email: "admin@qsr.local" },
];

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-error_subtle bg-error-primary px-3.5 py-2.5 text-xs font-medium text-error-primary">
      <AlertOctagon className="mt-0.5 size-4 shrink-0 text-fg-error-primary" />
      <span>{message}</span>
    </div>
  );
}

/** Split-screen SaaS showcase and authentication page built on Untitled UI React. */
export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [panelTab, setPanelTab] = useState<"demo" | "setup">("demo");
  const [authMode, setAuthMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("mudur@qsr.local");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      setResetSuccess(res.message);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Şifre sıfırlama talebi gönderilemedi.");
    } finally {
      setResetSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-primary text-primary lg:h-dvh lg:flex-row lg:overflow-hidden">
      <LoginShowcasePanel />

      {/* RIGHT PANEL (~46%): Pure Untitled UI Auth Sheet */}
      <section className="relative flex flex-1 flex-col justify-between border-t border-secondary bg-primary px-6 py-6 sm:px-10 lg:w-[46%] lg:border-l lg:border-t-0 lg:px-12 lg:py-8">
        <div className="flex items-center justify-between gap-3">
          <Tabs
            selectedKey={panelTab}
            onSelectionChange={(key) => setPanelTab(String(key) as "demo" | "setup")}
            className="w-auto"
          >
            <Tabs.List type="button-border" size="sm">
              <Tabs.Item id="demo" icon={Compass03}>
                Canlı Demo
              </Tabs.Item>
              <Tabs.Item id="setup" icon={Rocket02}>
                Kendi Markanı Kur
              </Tabs.Item>
            </Tabs.List>
          </Tabs>

          <ButtonUtility
            color="secondary"
            size="sm"
            icon={theme === "dark" ? Sun : Moon01}
            tooltip={theme === "dark" ? "Açık Tema" : "Koyu Tema"}
            onPress={toggleTheme}
          />
        </div>

        <div className="mx-auto my-auto w-full max-w-[432px] py-6">
          <AnimatePresence mode="wait">
            {panelTab === "demo" ? (
              <motion.div
                key="demo-pane"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={EASE_OUT_FAST}
                className="space-y-5"
              >
                {authMode === "login" ? (
                  <>
                    <div>
                      <h2 className="text-display-xs font-semibold tracking-tight text-primary">
                        Hesabınıza giriş yapın
                      </h2>
                      <p className="mt-1.5 text-sm text-tertiary">
                        Yetkili olduğunuz şube ve bölge ekranları rolünüze göre açılır.
                      </p>
                    </div>

                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <Input
                        label="E-posta"
                        type="email"
                        size="md"
                        isRequired
                        hideRequiredIndicator
                        autoComplete="email"
                        icon={Mail01}
                        value={email}
                        onChange={setEmail}
                        placeholder="ad.soyad@qsr.local"
                      />

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-secondary">Şifre</span>
                          <Button
                            color="link-color"
                            size="sm"
                            onPress={() => {
                              setResetEmail(email);
                              setResetError(null);
                              setResetSuccess(null);
                              setAuthMode("forgot");
                            }}
                          >
                            Şifremi unuttum
                          </Button>
                        </div>
                        <Input
                          type="password"
                          size="md"
                          isRequired
                          autoComplete="current-password"
                          icon={Lock01}
                          inputClassName="pr-10 font-sans"
                          value={password}
                          onChange={setPassword}
                          placeholder="••••••"
                        />
                      </div>

                      {error && <ErrorBanner message={error} />}

                      <Button
                        type="submit"
                        color="primary"
                        size="lg"
                        isLoading={submitting}
                        showTextWhileLoading
                        iconTrailing={ArrowRight}
                        className="w-full"
                      >
                        {submitting ? "Giriş yapılıyor..." : "Giriş Yap"}
                      </Button>
                    </form>

                    {/* Demo Role Selector */}
                    <div className="rounded-xl bg-secondary p-3.5 ring-1 ring-secondary">
                      <div className="mb-2.5 flex items-center justify-between px-0.5">
                        <span className="text-xs font-semibold text-secondary">
                          Hızlı Demo Girişi
                        </span>
                        <Badge color="gray" type="modern" size="sm" className="font-mono">
                          Şifre: 123456
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {DEMO_ACCOUNTS.map((acc, idx) => {
                          const selected = email === acc.email;
                          return (
                            <button
                              key={acc.email}
                              type="button"
                              onClick={() => {
                                setEmail(acc.email);
                                setPassword("123456");
                                setError(null);
                                setAuthMode("login");
                              }}
                              className={cx(
                                "flex cursor-pointer items-center gap-2.5 rounded-lg bg-primary px-3 py-2.5 text-left transition duration-100 ease-linear",
                                idx === DEMO_ACCOUNTS.length - 1 && "col-span-2",
                                selected
                                  ? "shadow-xs ring-2 ring-brand-solid"
                                  : "ring-1 ring-secondary hover:bg-primary_hover hover:ring-primary",
                              )}
                            >
                              <Avatar initials={acc.initials} size="xs" contrastBorder />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="truncate text-xs font-semibold text-primary">
                                    {acc.role}
                                  </span>
                                  <span className="shrink-0 text-[11px] text-quaternary">
                                    {acc.scope}
                                  </span>
                                </div>
                                <div className="truncate font-mono text-[11px] text-tertiary">
                                  {acc.email}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-5">
                    <Button
                      color="link-gray"
                      size="sm"
                      iconLeading={ArrowLeft}
                      onPress={() => {
                        setAuthMode("login");
                        setResetError(null);
                        setResetSuccess(null);
                      }}
                    >
                      Giriş ekranına dön
                    </Button>

                    <div>
                      <h2 className="text-display-xs font-semibold tracking-tight text-primary">
                        Şifre sıfırlama talebi
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-tertiary">
                        Kayıtlı e-posta adresinizi girin. Talebiniz doğrulama ve sıfırlama için
                        Sistem Yöneticisine iletilir.
                      </p>
                    </div>

                    {resetSuccess ? (
                      <div className="space-y-4">
                        <div className="flex items-start gap-2.5 rounded-lg bg-success-primary p-3.5 text-xs leading-relaxed text-success-primary ring-1 ring-utility-green-200">
                          <CheckCircle className="mt-0.5 size-4 shrink-0 text-fg-success-primary" />
                          <span>{resetSuccess}</span>
                        </div>
                        <Button
                          color="secondary"
                          size="lg"
                          className="w-full"
                          onPress={() => {
                            setAuthMode("login");
                            setResetSuccess(null);
                          }}
                        >
                          Giriş ekranına dön
                        </Button>
                      </div>
                    ) : (
                      <form onSubmit={handleForgotSubmit} className="space-y-4">
                        <Input
                          label="Kayıtlı E-posta Adresi"
                          type="email"
                          size="md"
                          isRequired
                          hideRequiredIndicator
                          autoComplete="email"
                          icon={Mail01}
                          value={resetEmail}
                          onChange={setResetEmail}
                          placeholder="ad.soyad@qsr.local"
                        />
                        {resetError && <ErrorBanner message={resetError} />}
                        <Button
                          type="submit"
                          color="primary"
                          size="lg"
                          isLoading={resetSubmitting}
                          showTextWhileLoading
                          className="w-full"
                        >
                          {resetSubmitting ? "Gönderiliyor..." : "Sıfırlama Talebi Gönder"}
                        </Button>
                      </form>
                    )}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="setup-pane"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={EASE_OUT_FAST}
              >
                <LoginOnboardingPane onReturnToDemo={() => setPanelTab("demo")} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="text-center text-xs text-quaternary">
          saha · Çok Şubeli Operasyon & Müşteri Geri Bildirim Platformu
        </div>
      </section>
    </div>
  );
}
