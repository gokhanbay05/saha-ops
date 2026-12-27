import type { ChangeEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Building02,
  Check,
  Database01,
  Grid01,
  Image01,
  Lock01,
  Mail01,
  MarkerPin01,
  Moon01,
  Plus,
  Rocket02,
  Server01,
  ShoppingBag01,
  Sun,
  Trash01,
  UploadCloud02,
  User01,
  XClose,
} from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { Button } from "@/components/base/buttons/button";
import { ButtonUtility } from "@/components/base/buttons/button-utility";
import { Input } from "@/components/base/input/input";
import { LocationPickerMap } from "@/components/charts/LocationPickerMap";
import { AppModal, SearchableSelect } from "@/components/domain";
import { BackdropFocalPicker } from "@/components/domain/backdrop-focal-picker";
import { BrandMark } from "@/components/foundations/brand-mark";
import { useAuth } from "@/context/AuthContext";
import { BRAND_ACCENT_PRESETS, useBrand, WALLPAPER_PRESETS } from "@/context/BrandContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { TURKEY_CITIES } from "@/data/turkeyLocations";
import { EASE_OUT_FAST } from "@/lib/motion";
import type { WorkspaceSetupResponse } from "@/types/api";
import { cx } from "@/utils/cx";

const STEPS = [
  { id: 1, label: "Marka & Görünüm", title: "Marka ve görünüm", desc: "Çalışma alanınızın adını, logosunu ve kenar çubuğu arka planını belirleyin." },
  { id: 2, label: "Yönetici", title: "Yönetici hesabı oluşturun", desc: "Sistem Yöneticisi yetkisiyle tanımlanır ve kurulum bitince otomatik oturum açılır." },
  { id: 3, label: "Bölge & Şube", title: "Başlangıç bölge ve şubeler", desc: "İlk bölgenizi ve şubelerinizi konumlarıyla ekleyebilir ya da boş geçebilirsiniz." },
  { id: 4, label: "Veri Kaynakları", title: "Veri kaynaklarını seçin", desc: "Kullandığınız sipariş platformlarını ve POS/KDS bağlantısını işaretleyin." },
] as const;

const PLATFORMS = [
  { id: "yemeksepeti", label: "Yemeksepeti", desc: "Yorum ve sipariş memnuniyet akışı", icon: ShoppingBag01 },
  { id: "trendyol", label: "Trendyol Yemek", desc: "Müşteri değerlendirme & puan verisi", icon: ShoppingBag01 },
  { id: "migros", label: "Migros Yemek", desc: "Çok kanallı geri bildirim entegrasyonu", icon: ShoppingBag01 },
  { id: "pos_kds", label: "POS / KDS Sistemi", desc: "Hazırlama süresi, sipariş ve vardiya telemetrisi", icon: Server01 },
] as const;

interface StarterBranch {
  id: string;
  short_name: string;
  district: string;
  address: string;
  staff_count: string;
  lat: number | null;
  lng: number | null;
}

export function SetupWizard({ onBack }: { onBack: () => void }) {
  const { updateSession } = useAuth();
  const { applyWorkspace } = useBrand();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const logoRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1);
  const [brand, setBrand] = useState({
    name: "",
    logo: "",
    accent: "#171717",
    backdrop: WALLPAPER_PRESETS[0].url,
    backdropPosition: "50% 50%",
  });
  const [admin, setAdmin] = useState({ fullName: "", email: "", password: "" });
  const [region, setRegion] = useState({ name: "", city: "İstanbul" });
  const [branches, setBranches] = useState<StarterBranch[]>([]);
  const [platforms, setPlatforms] = useState<string[]>(["yemeksepeti", "trendyol", "migros", "pos_kds"]);
  const [mapBranchId, setMapBranchId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeMeta = STEPS[step - 1];
  const previewBrand = brand.name.trim() || "Markanız";
  const validAccent = /^#[0-9a-fA-F]{6}$/.test(brand.accent.trim()) ? brand.accent.trim() : "#171717";
  const isMonoDark = theme === "dark" && validAccent.toLowerCase() === "#171717";
  const accentStyle = {
    backgroundColor: isMonoDark ? "#ffffff" : validAccent,
    color: isMonoDark ? "#171717" : "#ffffff",
  };
  const previewBranchCount = branches.filter((b) => b.short_name.trim().length >= 2).length;
  const isCustomBackdrop = !WALLPAPER_PRESETS.some((w) => w.url === brand.backdrop);

  const citySpec = useMemo(
    () => TURKEY_CITIES.find((c) => c.name === region.city) ?? TURKEY_CITIES[0],
    [region.city],
  );
  const cityOptions = useMemo(
    () => TURKEY_CITIES.map((c) => ({ value: c.name, label: c.name })),
    [],
  );
  const districtOptions = useMemo(
    () => citySpec.districts.map((d) => ({ value: d, label: d })),
    [citySpec],
  );

  const mapBranch = branches.find((b) => b.id === mapBranchId) ?? null;

  function handleFile(e: ChangeEvent<HTMLInputElement>, maxKb: number, key: "logo" | "backdrop") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > maxKb * 1024) return toast.error(`Dosya en fazla ${maxKb} KB olabilir.`);
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string" &&
      setBrand((b) => ({ ...b, [key]: reader.result as string }));
    reader.readAsDataURL(file);
  }

  function validateUpTo(target: number): string | null {
    if (target >= 2 && brand.name.trim().length < 2) {
      return "Devam etmek için en az 2 karakterlik bir marka adı girin.";
    }
    if (target >= 3) {
      if (admin.fullName.trim().length < 2) return "Yönetici ad soyad bilgisi en az 2 karakter olmalıdır.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email.trim())) return "Geçerli bir yönetici e-posta adresi girin.";
      if (admin.password.length < 4) return "Şifre en az 4 karakter olmalıdır.";
    }
    return null;
  }

  function goToStep(next: number) {
    const err = validateUpTo(next);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep(next);
  }

  function addBranchRow() {
    setBranches((prev) => [
      ...prev,
      {
        id: String(Date.now() + prev.length),
        short_name: "",
        district: citySpec.districts[0] ?? "",
        address: "",
        staff_count: "12",
        lat: citySpec.lat,
        lng: citySpec.lng,
      },
    ]);
  }

  async function handleFinish() {
    const err = validateUpTo(4);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const cleanedBranches = branches
        .filter((b) => b.short_name.trim().length >= 2)
        .map((b) => ({
          short_name: b.short_name.trim(),
          district: b.district.trim() || citySpec.districts[0] || region.city,
          address: b.address.trim() || `${b.district.trim() || region.city}, ${region.city}`,
          staff_count: Math.max(3, Math.min(80, Number(b.staff_count) || 12)),
          lat: b.lat ?? citySpec.lat,
          lng: b.lng ?? citySpec.lng,
        }));

      const res = await apiRequest<WorkspaceSetupResponse>("/api/workspace/setup", {
        method: "POST",
        body: JSON.stringify({
          brand_name: brand.name.trim(),
          logo_data_url: brand.logo,
          accent_color: validAccent,
          backdrop_url: brand.backdrop,
          backdrop_position: brand.backdropPosition,
          admin_full_name: admin.fullName.trim(),
          admin_email: admin.email.trim(),
          admin_password: admin.password,
          region_name: region.name.trim(),
          city: region.city,
          branches: cleanedBranches,
          platforms,
        }),
      });

      localStorage.setItem("saha_pending_tour", "fresh");
      applyWorkspace(res.workspace);
      updateSession(res.access_token, res.user);
      toast.success(`${res.workspace.brand_name} çalışma alanı kuruldu.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kurulum tamamlanamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-primary text-primary lg:h-dvh lg:overflow-hidden">
      <header className="flex h-15 shrink-0 items-center justify-between border-b border-secondary px-5 sm:px-8">
        <Button color="link-gray" size="sm" iconLeading={ArrowLeft} onPress={onBack}>
          Geri Dön
        </Button>

        <nav aria-label="Kurulum adımları" className="hidden items-center gap-2 md:flex">
          {STEPS.map((item, idx) => {
            const active = step === item.id;
            const done = step > item.id;
            return (
              <div key={item.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => item.id <= step && goToStep(item.id)}
                  className={cx(
                    "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition",
                    active && "bg-brand-solid text-primary_on-brand shadow-xs",
                    done && "cursor-pointer bg-secondary text-primary hover:bg-secondary_hover",
                    !active && !done && "cursor-default text-quaternary",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-4 items-center justify-center rounded-full text-[10px] font-semibold",
                      active
                        ? "bg-primary_on-brand/20"
                        : done
                          ? "bg-primary text-primary ring-1 ring-secondary"
                          : "bg-secondary text-quaternary",
                    )}
                  >
                    {done ? <Check className="size-2.5" /> : item.id}
                  </span>
                  <span>{item.label}</span>
                </button>
                {idx < STEPS.length - 1 && <span className="h-px w-4 bg-border-secondary" />}
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-tertiary md:hidden">Adım {step} / 4</span>
          <ButtonUtility
            color="secondary"
            size="sm"
            icon={theme === "dark" ? Sun : Moon01}
            tooltip={theme === "dark" ? "Açık Tema" : "Koyu Tema"}
            onPress={toggleTheme}
          />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        <section className="flex flex-col justify-between overflow-y-auto px-6 py-6 sm:px-10 lg:col-span-7 lg:px-14 lg:py-7">
          <div className="mx-auto w-full max-w-[540px] flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={EASE_OUT_FAST}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h1 className="font-display text-2xl font-bold tracking-[-0.03em] text-primary">
                    {activeMeta.title}
                  </h1>
                  <p className="text-sm text-tertiary">{activeMeta.desc}</p>
                </div>

                {step === 1 && (
                  <div className="space-y-5">
                    <Input
                      label="Marka adı"
                      size="md"
                      isRequired
                      value={brand.name}
                      onChange={(v) => setBrand((b) => ({ ...b, name: v }))}
                      placeholder="Örn. Burger House, Kahve Durağı..."
                    />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-secondary">Logo</span>
                        <span className="text-xs text-quaternary">Opsiyonel · PNG, SVG veya JPG</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-secondary bg-secondary_subtle/50 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          {brand.logo ? (
                            <BrandMark logoUrl={brand.logo} brandName={previewBrand} size="md" />
                          ) : (
                            <span className="font-display flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary ring-1 ring-secondary">
                              {(previewBrand[0] || "m").toLocaleLowerCase("tr-TR")}
                            </span>
                          )}
                          <span className="truncate text-xs font-medium text-secondary">
                            {brand.logo ? "Özel logo eklendi" : "Logo yüklenmezse sade tipografik ad kullanılır"}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <input
                            ref={logoRef}
                            type="file"
                            accept="image/png,image/jpeg,image/svg+xml,image/webp"
                            className="hidden"
                            onChange={(e) => handleFile(e, 400, "logo")}
                          />
                          {brand.logo && (
                            <ButtonUtility
                              color="tertiary"
                              size="sm"
                              icon={XClose}
                              tooltip="Logoyu kaldır"
                              onPress={() => setBrand((b) => ({ ...b, logo: "" }))}
                            />
                          )}
                          <Button color="secondary" size="sm" iconLeading={UploadCloud02} onPress={() => logoRef.current?.click()}>
                            Seç
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-sm font-medium text-secondary">Vurgu rengi</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {BRAND_ACCENT_PRESETS.map((p) => {
                          const active = validAccent.toLowerCase() === p.hex.toLowerCase();
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setBrand((b) => ({ ...b, accent: p.hex }))}
                              title={p.label}
                              className={cx(
                                "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                                active
                                  ? "bg-primary text-primary ring-2 ring-brand-solid"
                                  : "bg-secondary_subtle text-secondary ring-1 ring-secondary hover:bg-primary",
                              )}
                            >
                              <span className="size-3 rounded-full ring-1 ring-black/15" style={{ backgroundColor: p.hex }} />
                              <span>{p.label}</span>
                            </button>
                          );
                        })}
                        <div className="flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 ring-1 ring-secondary">
                          <span className="size-3 rounded-full ring-1 ring-black/15" style={{ backgroundColor: validAccent }} />
                          <input
                            aria-label="Özel HEX rengi"
                            value={brand.accent}
                            onChange={(e) => setBrand((b) => ({ ...b, accent: e.target.value }))}
                            maxLength={7}
                            className="w-15 bg-transparent font-mono text-xs text-primary outline-hidden"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-secondary">Kenar çubuğu arka planı</span>
                        <input
                          ref={backdropRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => handleFile(e, 1400, "backdrop")}
                        />
                        <Button color="link-gray" size="sm" iconLeading={Image01} onPress={() => backdropRef.current?.click()}>
                          {isCustomBackdrop ? "Özel görseli değiştir" : "Özel görsel yükle"}
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        {WALLPAPER_PRESETS.map((wp) => (
                          <button
                            key={wp.id}
                            type="button"
                            onClick={() => setBrand((b) => ({ ...b, backdrop: wp.url }))}
                            className={cx(
                              "relative h-15 cursor-pointer overflow-hidden rounded-xl text-left transition",
                              brand.backdrop === wp.url
                                ? "ring-2 ring-brand-solid ring-offset-2 ring-offset-bg-primary"
                                : "ring-1 ring-secondary hover:ring-primary",
                            )}
                          >
                            <img src={wp.url} alt={wp.label} className="size-full object-cover" />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                            <span className="absolute bottom-1.5 left-2.5 text-[11px] font-medium text-white">{wp.label}</span>
                            {brand.backdrop === wp.url && (
                              <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-white text-neutral-900">
                                <Check className="size-2.5" />
                              </span>
                            )}
                          </button>
                        ))}
                      </div>

                      <BackdropFocalPicker
                        imageUrl={brand.backdrop}
                        position={brand.backdropPosition}
                        onChange={(pos) => setBrand((b) => ({ ...b, backdropPosition: pos }))}
                      />
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <Input
                      label="Ad Soyad"
                      size="md"
                      isRequired
                      icon={User01}
                      value={admin.fullName}
                      onChange={(v) => setAdmin((a) => ({ ...a, fullName: v }))}
                      placeholder="Örn. Ayşe Yılmaz"
                    />
                    <Input
                      label="E-posta"
                      type="email"
                      size="md"
                      isRequired
                      icon={Mail01}
                      value={admin.email}
                      onChange={(v) => setAdmin((a) => ({ ...a, email: v }))}
                      placeholder="ayse@markaniz.com"
                    />
                    <Input
                      label="Şifre"
                      type="password"
                      size="md"
                      isRequired
                      icon={Lock01}
                      value={admin.password}
                      onChange={(v) => setAdmin((a) => ({ ...a, password: v }))}
                      placeholder="En az 4 karakter"
                      hint="Kurulum sonrası ekip üyelerinizi Organizasyon ekranından ekleyebilirsiniz."
                    />
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <Input
                        label="Bölge adı (opsiyonel)"
                        size="md"
                        icon={Building02}
                        value={region.name}
                        onChange={(v) => setRegion((r) => ({ ...r, name: v }))}
                        placeholder="Örn. Marmara Bölgesi"
                      />
                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium text-secondary">Şehir (81 il)</span>
                        <SearchableSelect
                          size="md"
                          value={region.city}
                          options={cityOptions}
                          placeholder="Şehir seçin..."
                          searchPlaceholder="Şehir ara..."
                          onChange={(nextCity) => {
                            const spec = TURKEY_CITIES.find((c) => c.name === nextCity);
                            setRegion((r) => ({ ...r, city: nextCity }));
                            if (spec) {
                              setBranches((prev) =>
                                prev.map((br) => ({
                                  ...br,
                                  district: spec.districts.includes(br.district)
                                    ? br.district
                                    : (spec.districts[0] ?? ""),
                                  lat: spec.lat,
                                  lng: spec.lng,
                                })),
                              );
                            }
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-secondary">Başlangıç şubeleri</span>
                        <Button
                          color="secondary"
                          size="xs"
                          iconLeading={Plus}
                          isDisabled={branches.length >= 5}
                          onPress={addBranchRow}
                        >
                          Şube Ekle
                        </Button>
                      </div>

                      {branches.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-primary bg-secondary_subtle/60 px-4 py-5 text-center text-xs text-tertiary">
                          Henüz şube eklenmedi. Şimdi ekleyebilir ya da kurulum sonrası Organizasyon ekranından tanımlayabilirsiniz.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {branches.map((br, idx) => (
                            <div
                              key={br.id}
                              className="space-y-3 rounded-xl border border-secondary bg-secondary_subtle/45 p-3.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-primary">
                                  Şube #{idx + 1}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    color="secondary"
                                    size="xs"
                                    iconLeading={MarkerPin01}
                                    onPress={() => setMapBranchId(br.id)}
                                  >
                                    {br.lat && br.lng ? "Konumu Güncelle" : "Haritadan Seç"}
                                  </Button>
                                  <ButtonUtility
                                    color="tertiary"
                                    size="xs"
                                    icon={Trash01}
                                    tooltip="Şubeyi sil"
                                    onPress={() => setBranches((p) => p.filter((x) => x.id !== br.id))}
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                                <div className="sm:col-span-5">
                                  <label className="mb-1 block text-[11px] font-medium text-tertiary">
                                    Şube Adı
                                  </label>
                                  <input
                                    value={br.short_name}
                                    onChange={(e) =>
                                      setBranches((p) =>
                                        p.map((x) => (x.id === br.id ? { ...x, short_name: e.target.value } : x)),
                                      )
                                    }
                                    placeholder="Örn. Kadıköy Rıhtım"
                                    className="w-full rounded-lg bg-primary px-2.5 py-1.5 text-xs text-primary ring-1 ring-secondary outline-hidden focus:ring-brand"
                                  />
                                </div>

                                <div className="sm:col-span-4">
                                  <label className="mb-1 block text-[11px] font-medium text-tertiary">
                                    İlçe
                                  </label>
                                  <SearchableSelect
                                    size="sm"
                                    value={br.district}
                                    options={districtOptions}
                                    placeholder="İlçe seç..."
                                    searchPlaceholder="İlçe ara..."
                                    onChange={(val) =>
                                      setBranches((p) =>
                                        p.map((x) => (x.id === br.id ? { ...x, district: val } : x)),
                                      )
                                    }
                                  />
                                </div>

                                <div className="sm:col-span-3">
                                  <label className="mb-1 block text-[11px] font-medium text-tertiary">
                                    Vardiya Çalışanı
                                  </label>
                                  <input
                                    type="number"
                                    min={3}
                                    max={80}
                                    value={br.staff_count}
                                    onChange={(e) =>
                                      setBranches((p) =>
                                        p.map((x) => (x.id === br.id ? { ...x, staff_count: e.target.value } : x)),
                                      )
                                    }
                                    className="w-full rounded-lg bg-primary px-2.5 py-1.5 text-xs tabular-nums text-primary ring-1 ring-secondary outline-hidden focus:ring-brand"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-tertiary">
                                  Açık Adres
                                </label>
                                <input
                                  value={br.address}
                                  onChange={(e) =>
                                    setBranches((p) =>
                                      p.map((x) => (x.id === br.id ? { ...x, address: e.target.value } : x)),
                                    )
                                  }
                                  placeholder="Mahalle, cadde, sokak ve no..."
                                  className="w-full rounded-lg bg-primary px-2.5 py-1.5 text-xs text-primary ring-1 ring-secondary outline-hidden focus:ring-brand"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {PLATFORMS.map(({ id, label, desc, icon: Icon }) => {
                        const checked = platforms.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              setPlatforms((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
                            }
                            className={cx(
                              "flex cursor-pointer items-start gap-3 rounded-xl p-3.5 text-left transition",
                              checked
                                ? "bg-primary shadow-xs ring-2 ring-brand-solid"
                                : "bg-secondary/70 ring-1 ring-secondary hover:bg-secondary",
                            )}
                          >
                            <span
                              className={cx(
                                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                                checked
                                  ? "bg-brand-solid text-primary_on-brand"
                                  : "bg-primary text-fg-tertiary ring-1 ring-secondary",
                              )}
                            >
                              <Icon className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-primary">{label}</span>
                                <span
                                  className={cx(
                                    "flex size-4 shrink-0 items-center justify-center rounded-full",
                                    checked ? "bg-brand-solid text-primary_on-brand" : "ring-1 ring-primary",
                                  )}
                                >
                                  {checked && <Check className="size-2.5" />}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-tertiary">{desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl bg-secondary p-3.5 text-xs leading-relaxed text-tertiary ring-1 ring-secondary">
                      <Database01 className="mt-0.5 size-4 shrink-0 text-fg-secondary" />
                      <span>
                        Yalnızca seçtiğiniz kaynaklar Veri Kaynakları ekranına boş olarak eklenir; API bilgilerinizi veya CSV dosyalarınızı kurulum sonrasında girebilirsiniz.
                      </span>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-error_subtle bg-error-primary px-3.5 py-2.5 text-xs font-medium text-error-primary">
                    <AlertOctagon className="mt-0.5 size-4 shrink-0 text-fg-error-primary" />
                    <span>{error}</span>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mx-auto mt-5 flex w-full max-w-[540px] items-center justify-between border-t border-secondary pt-4">
            <Button color="secondary" size="md" iconLeading={ArrowLeft} onPress={() => (step === 1 ? onBack() : goToStep(step - 1))}>
              {step === 1 ? "Vazgeç" : "Önceki Adım"}
            </Button>
            {step < 4 ? (
              <Button color="primary" size="md" iconTrailing={ArrowRight} onPress={() => goToStep(step + 1)}>
                Devam Et
              </Button>
            ) : (
              <Button color="primary" size="md" isLoading={submitting} showTextWhileLoading iconTrailing={Rocket02} onPress={handleFinish}>
                {submitting ? "Kuruluyor..." : "Çalışma Alanını Kur ve Başlat"}
              </Button>
            )}
          </div>
        </section>

        <aside className="relative hidden flex-col justify-center overflow-hidden border-l border-secondary bg-secondary_subtle/60 px-8 py-8 lg:col-span-5 lg:flex">
          <div className="mx-auto w-full max-w-[440px] space-y-3.5">
            <div className="text-xs font-medium text-tertiary">Arayüz önizlemesi</div>
            <div className="relative h-[370px] overflow-hidden rounded-2xl shadow-lg ring-1 ring-secondary">
              <div
                className="absolute -inset-6 bg-cover transition-all duration-200"
                style={{
                  backgroundImage: `url("${brand.backdrop}")`,
                  backgroundPosition: brand.backdropPosition,
                  filter: "blur(18px) saturate(1.25)",
                }}
              />
              <div className="app-glass-veil relative z-10 flex h-full gap-2.5 p-2.5">
                <div className="flex w-[124px] shrink-0 flex-col justify-between py-1.5 pl-1 pr-0.5">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                      {brand.logo && <BrandMark logoUrl={brand.logo} brandName={previewBrand} size="sm" />}
                      <span className="font-display truncate text-sm leading-snug font-bold tracking-[-0.03em] text-primary">
                        {previewBrand}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {["Bölge Özeti", "Şube Analizi", "Veri Kaynakları", "Organizasyon"].map((nav, i) => (
                        <div
                          key={nav}
                          className={cx("flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium", i === 0 ? "shadow-xs" : "text-secondary")}
                          style={i === 0 ? accentStyle : undefined}
                        >
                          <Grid01 className="size-3 shrink-0 opacity-80" />
                          <span className="truncate">{nav}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg bg-primary/80 px-2 py-1.5 ring-1 ring-secondary backdrop-blur-sm">
                    <div className="truncate text-[10px] font-semibold text-primary">
                      {admin.fullName.trim() || "Sistem Yöneticisi"}
                    </div>
                    <div className="truncate text-[9px] text-tertiary">
                      {admin.email.trim() || "admin@firma.com"}
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between rounded-xl bg-primary p-4 shadow-sm ring-1 ring-secondary">
                  <div className="space-y-3.5">
                    <div>
                      <div className="truncate text-xs font-semibold text-primary">Bölge Özeti</div>
                      <div className="truncate text-[10px] text-tertiary">
                        {region.name.trim() || `${region.city} Çalışma Alanı`}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-secondary_subtle p-2.5 ring-1 ring-secondary">
                        <div className="text-[10px] text-tertiary">Tanımlı Şube</div>
                        <div className="mt-0.5 text-md font-semibold tabular-nums text-primary">{previewBranchCount}</div>
                      </div>
                      <div className="rounded-lg bg-secondary_subtle p-2.5 ring-1 ring-secondary">
                        <div className="text-[10px] text-tertiary">Veri Kaynağı</div>
                        <div className="mt-0.5 text-md font-semibold tabular-nums text-primary">{platforms.length}</div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-medium text-tertiary">Seçili kaynaklar</div>
                      <div className="flex flex-wrap gap-1">
                        {PLATFORMS.filter((p) => platforms.includes(p.id)).map((p) => (
                          <span key={p.id} className="rounded-md bg-secondary_subtle px-2 py-0.5 text-[10px] font-medium text-secondary ring-1 ring-secondary">
                            {p.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] text-quaternary">
                    Kurulum sonrası istediğiniz zaman değiştirebilirsiniz.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Map Location Picker Modal for Setup Branches */}
      <AppModal
        open={Boolean(mapBranch)}
        onClose={() => setMapBranchId(null)}
        size="md"
        title={mapBranch?.short_name ? `${mapBranch.short_name} · Harita Konumu` : "Şube Konumu Seç"}
        subtitle="Haritaya tıklayarak veya pini sürükleyerek şubenin tam konumunu belirleyin."
        footer={
          <Button color="primary" size="md" onPress={() => setMapBranchId(null)}>
            Konumu Onayla
          </Button>
        }
      >
        {mapBranch && (
          <div className="space-y-3">
            <LocationPickerMap
              lat={mapBranch.lat ?? citySpec.lat}
              lng={mapBranch.lng ?? citySpec.lng}
              height={340}
              onPick={(lat, lng) =>
                setBranches((prev) =>
                  prev.map((x) => (x.id === mapBranch.id ? { ...x, lat, lng } : x)),
                )
              }
            />
            <div className="flex items-center justify-between text-xs text-tertiary">
              <span>{mapBranch.address || `${mapBranch.district || region.city}, ${region.city}`}</span>
              <span className="font-mono text-[11px]">
                {(mapBranch.lat ?? citySpec.lat).toFixed(5)}, {(mapBranch.lng ?? citySpec.lng).toFixed(5)}
              </span>
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
}
