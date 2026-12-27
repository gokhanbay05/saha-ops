import { Grid01 } from "@untitledui/icons";
import { BrandMark } from "@/components/foundations/brand-mark";
import { cx } from "@/utils/cx";

interface SetupPreviewPaneProps {
  brandName: string;
  logoUrl: string;
  backdropUrl: string;
  backdropPosition: string;
  accentStyle: { backgroundColor: string; color: string };
  adminFullName: string;
  adminEmail: string;
  regionLabel: string;
  branchCount: number;
  selectedPlatforms: { id: string; label: string }[];
}

/** Live right-hand frosted-sidebar preview rendered inside the 4-step SetupWizard. */
export function SetupPreviewPane({
  brandName,
  logoUrl,
  backdropUrl,
  backdropPosition,
  accentStyle,
  adminFullName,
  adminEmail,
  regionLabel,
  branchCount,
  selectedPlatforms,
}: SetupPreviewPaneProps) {
  return (
    <aside className="relative hidden flex-col justify-center overflow-hidden border-l border-secondary bg-secondary_subtle/60 px-8 py-8 lg:col-span-5 lg:flex">
      <div className="mx-auto w-full max-w-[440px] space-y-3.5">
        <div className="text-xs font-medium text-tertiary">Arayüz önizlemesi</div>
        <div className="relative h-[370px] overflow-hidden rounded-2xl shadow-lg ring-1 ring-secondary">
          <div
            className="absolute -inset-6 bg-cover transition-all duration-200"
            style={{
              backgroundImage: `url("${backdropUrl}")`,
              backgroundPosition: backdropPosition,
              filter: "blur(18px) saturate(1.25)",
            }}
          />
          <div className="app-glass-veil relative z-10 flex h-full gap-2.5 p-2.5">
            <div className="flex w-[124px] shrink-0 flex-col justify-between py-1.5 pl-1 pr-0.5">
              <div className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                  {logoUrl && <BrandMark logoUrl={logoUrl} brandName={brandName} size="sm" />}
                  <span className="font-display truncate text-sm leading-snug font-bold tracking-[-0.03em] text-primary">
                    {brandName}
                  </span>
                </div>
                <div className="space-y-1">
                  {["Bölge Özeti", "Şube Analizi", "Veri Kaynakları", "Organizasyon"].map((nav, i) => (
                    <div
                      key={nav}
                      className={cx(
                        "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium",
                        i === 0 ? "shadow-xs" : "text-secondary",
                      )}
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
                  {adminFullName || "Sistem Yöneticisi"}
                </div>
                <div className="truncate text-[9px] text-tertiary">
                  {adminEmail || "admin@firma.com"}
                </div>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between rounded-xl bg-primary p-4 shadow-sm ring-1 ring-secondary">
              <div className="space-y-3.5">
                <div>
                  <div className="truncate text-xs font-semibold text-primary">Bölge Özeti</div>
                  <div className="truncate text-[10px] text-tertiary">{regionLabel}</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-secondary_subtle p-2.5 ring-1 ring-secondary">
                    <div className="text-[10px] text-tertiary">Tanımlı Şube</div>
                    <div className="mt-0.5 text-md font-semibold tabular-nums text-primary">
                      {branchCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-secondary_subtle p-2.5 ring-1 ring-secondary">
                    <div className="text-[10px] text-tertiary">Veri Kaynağı</div>
                    <div className="mt-0.5 text-md font-semibold tabular-nums text-primary">
                      {selectedPlatforms.length}
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-medium text-tertiary">Seçili kaynaklar</div>
                  <div className="flex flex-wrap gap-1">
                    {selectedPlatforms.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-md bg-secondary_subtle px-2 py-0.5 text-[10px] font-medium text-secondary ring-1 ring-secondary"
                      >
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
  );
}
