import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Moon01, Sun } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { BrandWordmark } from "@/components/foundations/brand-mark";
import { useAuth } from "@/context/AuthContext";
import { useBrand } from "@/context/BrandContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { hasSeenTour } from "@/context/TourContext";
import { EASE_OUT_FAST } from "@/lib/motion";
import { trackVisitEvent } from "@/lib/visitAnalytics";
import { LoginCredentialsModal } from "./LoginCredentialsModal";
import { SetupWizard } from "./SetupWizard";
import { LeftButtonCallout, RightButtonCallout } from "./landing/HandDrawnCallouts";
import { MacWindowPreview } from "./landing/MacWindowPreview";
import { BlurText } from "./landing/ReactBitsPrimitives";

const TOUR_STORAGE_KEY = "saha_pending_tour";

/**
 * Single-screen non-scrollable SaaS launchpad (`lg:h-dvh lg:overflow-hidden`):
 * - Minimal centered typographic navbar
 * - Bold geometric tech headline + 2 CTAs with hand-drawn curved arrows & handwritten notes
 * - Half-screen cropped non-interactive macOS app preview anchored to the bottom edge
 */
export function LoginPage() {
  const { login } = useAuth();
  const { workspace } = useBrand();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [view, setView] = useState<"landing" | "wizard">("landing");
  const [signInOpen, setSignInOpen] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const brandName = workspace.brand_name || "saha";

  /** Demo lives in its own isolated tenant DB, so starting it never touches custom companies. */
  async function handleStartDemo() {
    setDemoLoading(true);
    trackVisitEvent("Demo", "Demo ortamı başlatıldı");
    const shouldQueueTour = !hasSeenTour("demo");
    try {
      if (shouldQueueTour) {
        localStorage.setItem(TOUR_STORAGE_KEY, "demo");
      }
      await login("mudur@qsr.local", "123456");
    } catch (err) {
      if (shouldQueueTour) {
        localStorage.removeItem(TOUR_STORAGE_KEY);
      }
      toast.error(err instanceof Error ? err.message : "Demo başlatılamadı.");
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-primary text-primary">
      <AnimatePresence mode="wait">
        {view === "wizard" ? (
          <motion.div
            key="wizard"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={EASE_OUT_FAST}
          >
            <SetupWizard onBack={() => setView("landing")} />
          </motion.div>
        ) : (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={EASE_OUT_FAST}
            className="relative flex min-h-dvh flex-col overflow-hidden bg-primary lg:h-dvh"
          >
            {/* Subtle Engineered Grid Background with Soft Radial Fade */}
            <div
              aria-hidden="true"
              className="tech-grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_78%_68%_at_50%_26%,#000_40%,transparent_100%)]"
            />

            {/* Minimal Centered Navbar */}
            <header className="relative z-30 shrink-0 border-b border-secondary/70 bg-primary/80 backdrop-blur-md">
              <div className="mx-auto grid h-14 max-w-[1440px] grid-cols-3 items-center px-6 lg:px-10">
                <div />

                <div className="flex justify-center">
                  <BrandWordmark
                    brandName={brandName}
                    logoUrl={workspace.logo_data_url}
                    className="text-primary"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setSignInOpen(true)}
                    className="cursor-pointer text-[13px] font-medium text-secondary transition hover:text-primary"
                  >
                    Giriş Yap
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={theme === "dark" ? "Açık temaya geç" : "Koyu temaya geç"}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-tertiary transition hover:bg-secondary hover:text-primary"
                  >
                    {theme === "dark" ? (
                      <Sun className="size-4" />
                    ) : (
                      <Moon01 className="size-4" />
                    )}
                  </button>
                </div>
              </div>
            </header>

            {/* Full-Viewport Single-Screen Stage */}
            <main className="relative flex flex-1 flex-col justify-between overflow-hidden px-6 pt-10 sm:pt-12 lg:pt-14">
              {/* Center Hero Copy + 2 CTAs + Hand-Drawn Curved Arrows */}
              <div className="relative z-20 mx-auto flex max-w-[660px] flex-col items-center text-center">
                <h1 className="font-display text-[clamp(2.2rem,4.6vw,3.9rem)] leading-[1.12] font-bold tracking-[-0.04em] text-primary">
                  <BlurText text="Şube operasyonlarınızı" initialDelay={0.03} />
                  <br />
                  <BlurText
                    text="tek ekrandan yönetin."
                    initialDelay={0.15}
                    className="text-tertiary"
                  />
                </h1>

                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-4 max-w-lg text-sm leading-relaxed text-tertiary sm:text-[15.5px]"
                >
                  Müşteri geri bildirimlerini haritada birleştirin, sorunların gerçek kaynağını
                  görün ve saha aksiyonlarının etkisini canlı takip edin.
                </motion.p>

                {/* Two Primary Action Buttons + Hand-Drawn Curved Callout Arrows */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className="relative mt-7 mb-14 inline-flex flex-wrap items-center justify-center gap-3 sm:mb-16"
                >
                  <LeftButtonCallout />

                  <Button
                    color="primary"
                    size="xl"
                    iconTrailing={ArrowRight}
                    isLoading={demoLoading}
                    showTextWhileLoading
                    onPress={() => void handleStartDemo()}
                  >
                    Canlı Demoyu Başlat
                  </Button>

                  <Button color="secondary" size="xl" onPress={() => setView("wizard")}>
                    Kendi Markanı Kur
                  </Button>

                  <RightButtonCallout />
                </motion.div>
              </div>

              {/* Bottom Half-Screen Cropped Real App Preview (top-anchored so top edge never clips) */}
              <div className="relative z-10 mt-2 flex flex-1 items-start justify-center">
                <MacWindowPreview />
              </div>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      <LoginCredentialsModal open={signInOpen} onClose={() => setSignInOpen(false)} />
    </div>
  );
}
