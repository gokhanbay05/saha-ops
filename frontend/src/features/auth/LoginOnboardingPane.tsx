import { ArrowLeft, Building02, CheckCircle, Link01, Palette } from "@untitledui/icons";
import { BadgeWithDot, BadgeWithIcon } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";

const ONBOARDING_STEPS = [
  {
    step: "01",
    icon: Palette,
    title: "Marka, Logo & Tema",
    desc: "Kurumsal ana renginizi ve logonuzu tek tıkla white-label olarak tanımlayın.",
  },
  {
    step: "02",
    icon: Building02,
    title: "Bölge & Şubeler",
    desc: "Şube hiyerarşisini, bölge yöneticilerini ve rol yetkilerini oluşturun.",
  },
  {
    step: "03",
    icon: Link01,
    title: "Veri Kaynağı Endpoint Bağlama",
    desc: "Yorum ve sipariş akışlarınızı güvenli REST endpoint veya webhook ile bağlayın.",
  },
];

/** Next-phase white-label SaaS onboarding preview shown in the LoginPage setup tab. */
export function LoginOnboardingPane({ onReturnToDemo }: { onReturnToDemo: () => void }) {
  return (
    <div className="space-y-5">
      <div>
        <BadgeWithDot color="brand" type="modern" size="md">
          Yakında · Kurulum Sihirbazı
        </BadgeWithDot>
        <h2 className="mt-3 text-display-xs font-semibold tracking-tight text-primary">
          Kendi markanızı dakikalar içinde canlıya alın
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-tertiary">
          Çok şubeli restoran zinciriniz için beyaz etiketli kurulum sihirbazı bir sonraki sürümde
          açılıyor.
        </p>
      </div>

      <div className="space-y-2.5">
        {ONBOARDING_STEPS.map(({ step, icon: Icon, title, desc }) => (
          <div
            key={step}
            className="flex items-start gap-3.5 rounded-xl bg-secondary p-4 ring-1 ring-secondary"
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-fg-secondary shadow-xs ring-1 ring-secondary">
              <Icon className="size-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BadgeWithIcon
                  iconLeading={CheckCircle}
                  color="gray"
                  type="modern"
                  size="sm"
                  className="font-mono"
                >
                  {step}
                </BadgeWithIcon>
                <span className="text-sm font-semibold text-primary">{title}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-tertiary">{desc}</p>
            </div>
          </div>
        ))}
      </div>

      <Button
        color="primary"
        size="lg"
        className="w-full"
        iconLeading={ArrowLeft}
        onPress={onReturnToDemo}
      >
        Canlı Demoya Dön ve İncele
      </Button>
    </div>
  );
}
