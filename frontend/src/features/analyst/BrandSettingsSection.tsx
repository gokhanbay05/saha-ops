import { useEffect, useRef, useState } from "react";
import { Check, Image03, Lock01, Save01, Trash01, Upload01 } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { BRAND_ACCENT_PRESETS, WALLPAPER_PRESETS, useBrand } from "@/context/BrandContext";
import { useToast } from "@/context/ToastContext";
import type { WorkspaceBranding } from "@/types/api";
import { cx } from "@/utils/cx";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { BackdropFocalPicker } from "@/components/domain/backdrop-focal-picker";
import { BrandMark } from "@/components/foundations/brand-mark";

const MAX_LOGO_BYTES = 400 * 1024;
const MAX_BACKDROP_BYTES = 1.5 * 1024 * 1024;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Dosya okunamadı."));
    reader.readAsDataURL(file);
  });

export function BrandSettingsSection() {
  const { workspace, applyWorkspace } = useBrand();
  const { user } = useAuth();
  const { toast } = useToast();
  const canEdit = user?.role === "super_admin";

  const [draftName, setDraftName] = useState(workspace.brand_name);
  const [draftLogo, setDraftLogo] = useState(workspace.logo_data_url);
  const [draftAccent, setDraftAccent] = useState(workspace.accent_color || "#171717");
  const [draftBackdrop, setDraftBackdrop] = useState(workspace.backdrop_url || WALLPAPER_PRESETS[0].url);
  const [draftPosition, setDraftPosition] = useState(workspace.backdrop_position || "50% 50%");
  const [saving, setSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const backdropInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftName(workspace.brand_name);
    setDraftLogo(workspace.logo_data_url);
    setDraftAccent(workspace.accent_color || "#171717");
    setDraftBackdrop(workspace.backdrop_url || WALLPAPER_PRESETS[0].url);
    setDraftPosition(workspace.backdrop_position || "50% 50%");
  }, [workspace]);

  const trimmedHex = draftAccent.trim();
  const isValidHex = HEX_RE.test(trimmedHex);
  const previewAccent = isValidHex ? trimmedHex : "#171717";
  const isCustomBackdrop = !WALLPAPER_PRESETS.some((p) => p.url === draftBackdrop);

  async function handleImagePick(file: File | undefined, kind: "logo" | "backdrop") {
    if (!file) return;
    const isLogo = kind === "logo";
    if (file.size > (isLogo ? MAX_LOGO_BYTES : MAX_BACKDROP_BYTES)) {
      return toast.error(isLogo ? "Logo dosyası en fazla 400 KB olabilir." : "Arka plan görseli en fazla 1,5 MB olabilir.");
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      if (dataUrl.length > (isLogo ? 590_000 : 1_990_000)) {
        return toast.error("Dosya sunucu boyut sınırını aşıyor. Daha küçük bir görsel seçin.");
      }
      if (isLogo) setDraftLogo(dataUrl);
      else setDraftBackdrop(dataUrl);
    } catch {
      toast.error("Görsel dosyası okunamadı.");
    }
  }

  async function handleSave() {
    if (!canEdit) return;
    const cleanName = draftName.trim();
    if (!cleanName) return toast.error("Marka adı boş bırakılamaz.");
    if (!isValidHex) return toast.error("Geçerli bir HEX renk kodu girin (ör. #171717).");
    setSaving(true);
    try {
      const updated = await apiRequest<WorkspaceBranding>("/api/workspace/branding", {
        method: "PUT",
        body: JSON.stringify({
          brand_name: cleanName,
          logo_data_url: draftLogo,
          accent_color: trimmedHex,
          backdrop_url: draftBackdrop || WALLPAPER_PRESETS[0].url,
          backdrop_position: draftPosition || "50% 50%",
        }),
      });
      applyWorkspace(updated);
      toast.success("Marka ve görünüm ayarları kaydedildi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Marka ayarları kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-tour="sys-brand" className="space-y-5">
      {!canEdit && (
        <div className="flex items-start gap-3 rounded-xl bg-secondary_subtle px-4 py-3 text-sm text-secondary ring-1 ring-secondary">
          <Lock01 className="mt-0.5 size-4 shrink-0 text-fg-quaternary" />
          <p>
            Marka ve görünüm ayarları yalnızca <strong className="font-semibold text-primary">Sistem Yöneticisi</strong>{" "}
            yetkisiyle düzenlenebilir. Mevcut yapılandırmayı salt okunur görüntülüyorsunuz.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="space-y-5 rounded-2xl bg-primary p-6 ring-1 ring-secondary xl:col-span-7">
          <Input
            label="Marka Adı"
            placeholder="ör. saha"
            size="sm"
            isDisabled={!canEdit}
            value={draftName}
            onChange={setDraftName}
            hint="Kenar çubuğunda ve tarayıcı sekmesinde görüntülenir."
          />

          <div className="space-y-2 border-t border-secondary pt-5">
            <div className="text-sm font-medium text-secondary">Marka Logosu</div>
            <div className="flex flex-wrap items-center gap-4">
              <BrandMark logoUrl={draftLogo} brandName={draftName || "saha"} size="lg" />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  className="hidden"
                  disabled={!canEdit}
                  onChange={(e) => {
                    void handleImagePick(e.target.files?.[0], "logo");
                    e.target.value = "";
                  }}
                />
                <Button
                  color="secondary"
                  size="sm"
                  iconLeading={Upload01}
                  isDisabled={!canEdit}
                  onPress={() => logoInputRef.current?.click()}
                >
                  {draftLogo ? "Logoyu Değiştir" : "Logo Yükle"}
                </Button>
                {draftLogo && (
                  <Button
                    color="tertiary-destructive"
                    size="sm"
                    iconLeading={Trash01}
                    isDisabled={!canEdit}
                    onPress={() => setDraftLogo("")}
                  >
                    Logoyu Kaldır
                  </Button>
                )}
              </div>
            </div>
            <p className="text-xs text-tertiary">PNG, JPG, SVG veya WebP · Maksimum 400 KB.</p>
          </div>

          <div className="space-y-3 border-t border-secondary pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-secondary">Ana Vurgu Rengi</span>
              <span className="text-xs text-tertiary">Birincil butonlar ve vurgu öğeleri</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BRAND_ACCENT_PRESETS.map((preset) => {
                const selected = trimmedHex.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setDraftAccent(preset.hex)}
                    className={cx(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                      selected
                        ? "bg-secondary_subtle ring-2 ring-brand"
                        : "bg-primary ring-1 ring-secondary hover:bg-primary_hover",
                    )}
                  >
                    <span
                      className="flex size-5 shrink-0 items-center justify-center rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="size-3 text-white" />}
                    </span>
                    <span className="truncate text-xs font-medium text-primary">{preset.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <span className="size-8 shrink-0 rounded-lg ring-1 ring-secondary" style={{ backgroundColor: previewAccent }} />
              <div className="w-36">
                <Input
                  aria-label="Özel HEX renk kodu"
                  placeholder="#171717"
                  size="sm"
                  isDisabled={!canEdit}
                  isInvalid={!isValidHex}
                  value={draftAccent}
                  onChange={setDraftAccent}
                  inputClassName="font-mono uppercase"
                />
              </div>
              <span className="text-xs text-tertiary">Özel HEX kodu</span>
            </div>
          </div>

          <div className="space-y-3 border-t border-secondary pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-secondary">Kenar Çubuğu Arka Planı</span>
              <input
                ref={backdropInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={!canEdit}
                onChange={(e) => {
                  void handleImagePick(e.target.files?.[0], "backdrop");
                  e.target.value = "";
                }}
              />
              <Button
                color="secondary"
                size="xs"
                iconLeading={Image03}
                isDisabled={!canEdit}
                onPress={() => backdropInputRef.current?.click()}
              >
                Özel Arka Plan Yükle
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {WALLPAPER_PRESETS.map((wp) => {
                const selected = draftBackdrop === wp.url;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setDraftBackdrop(wp.url)}
                    className={cx(
                      "group relative cursor-pointer overflow-hidden rounded-xl text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                      selected ? "ring-2 ring-brand" : "ring-1 ring-secondary hover:ring-primary",
                    )}
                  >
                    <div className="relative h-20 w-full overflow-hidden bg-secondary_subtle">
                      <img
                        src={wp.url}
                        alt={wp.label}
                        className="size-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      {selected && (
                        <span className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-neutral-900/85 text-white">
                          <Check className="size-3" />
                        </span>
                      )}
                    </div>
                    <div className="bg-primary px-3 py-2 text-xs font-medium text-primary">{wp.label}</div>
                  </button>
                );
              })}
            </div>

            {isCustomBackdrop && (
              <div className="flex items-center justify-between rounded-xl bg-secondary_subtle px-3 py-2 text-xs text-secondary ring-1 ring-secondary">
                <span>Özel arka plan görseli seçili.</span>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDraftBackdrop(WALLPAPER_PRESETS[0].url)}
                  className="cursor-pointer font-medium text-primary underline underline-offset-2 disabled:opacity-50"
                >
                  Varsayılana dön
                </button>
              </div>
            )}

            <BackdropFocalPicker
              imageUrl={draftBackdrop || WALLPAPER_PRESETS[0].url}
              position={draftPosition}
              disabled={!canEdit}
              onChange={setDraftPosition}
            />
          </div>

          <div className="flex justify-end border-t border-secondary pt-5">
            <Button
              color="primary"
              size="sm"
              iconLeading={Save01}
              isDisabled={!canEdit || !draftName.trim() || !isValidHex}
              isLoading={saving}
              showTextWhileLoading
              onPress={() => void handleSave()}
            >
              {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </Button>
          </div>
        </section>

        <div className="xl:col-span-5">
          <section className="sticky top-6 rounded-2xl bg-primary p-5 ring-1 ring-secondary">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-primary">Canlı Önizleme</span>
              <span className="text-xs text-tertiary">Kenar çubuğu & odak</span>
            </div>
            <div className="relative overflow-hidden rounded-xl ring-1 ring-secondary">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 bg-cover blur-md transition-all duration-200"
                style={{
                  backgroundImage: `url("${draftBackdrop || WALLPAPER_PRESETS[0].url}")`,
                  backgroundPosition: draftPosition,
                }}
              />
              <div className="relative flex gap-3 bg-white/65 p-4 backdrop-blur-sm dark:bg-neutral-950/65">
                <div className="w-44 shrink-0 space-y-2 rounded-xl bg-white/75 p-3 shadow-xs ring-1 ring-black/5 dark:bg-neutral-900/75 dark:ring-white/10">
                  <div className="flex items-center gap-2.5">
                    <BrandMark logoUrl={draftLogo} brandName={draftName || "saha"} size="sm" />
                    <div className="min-w-0">
                      <div className="font-display truncate text-sm leading-snug font-bold tracking-[-0.03em] text-primary">
                        {draftName.trim() || "saha"}
                      </div>
                      <div className="truncate text-[11px] text-tertiary">Tüm Bölgeler</div>
                    </div>
                  </div>
                  <div className="space-y-1 pt-2">
                    <div
                      className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs"
                      style={{ backgroundColor: previewAccent }}
                    >
                      <span className="size-1.5 rounded-full bg-white/85" />
                      Bölge Özeti
                    </div>
                    <div className="rounded-lg px-2.5 py-1.5 text-xs text-secondary">Şube Analizi</div>
                    <div className="rounded-lg px-2.5 py-1.5 text-xs text-secondary">Aksiyonlar</div>
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between rounded-xl bg-primary p-3.5 shadow-xs ring-1 ring-secondary">
                  <div className="space-y-1.5">
                    <div className="h-2.5 w-20 rounded-full bg-secondary_subtle" />
                    <div className="h-2 w-28 rounded-full bg-secondary_subtle" />
                  </div>
                  <span
                    className="mt-4 inline-flex w-fit items-center rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs"
                    style={{ backgroundColor: previewAccent }}
                  >
                    Birincil Aksiyon
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
