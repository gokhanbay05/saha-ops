import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { RulesSettingsSection } from "./RulesSettingsSection";
import { DataAuditSection } from "./DataAuditSection";
import { DataSourcesSection } from "./DataSourcesSection";
import { AbsaVerifySection } from "./AbsaVerifySection";
import {
  OrganizationSection,
  type AdminBranchItem,
  type AdminRegionItem,
  type AdminUserItem,
} from "./OrganizationSection";
import { AuditLogSection } from "./AuditLogSection";
import { BrandSettingsSection } from "./BrandSettingsSection";

export type SystemTab = "rules" | "data" | "sources" | "absa" | "org" | "brand" | "logs";

interface AnalystRulesPageProps {
  activeTab: SystemTab;
  onNavigateTab: (tab: SystemTab) => void;
  onOpenBranchDiagnosis?: (branchId: number) => void;
}

interface AdminOverview {
  can_manage_org: boolean;
  can_manage_privileged_roles: boolean;
  quality: { verified_aspects: number };
  regions: AdminRegionItem[];
  branches: AdminBranchItem[];
  users: AdminUserItem[];
}

const SECTION_META: Record<SystemTab, { title: string; subtitle: string }> = {
  rules: {
    title: "Kural & Eşikler",
    subtitle: "Anomali, bölge kronik ve tek platform ayrışma parametrelerini yapılandırın.",
  },
  data: {
    title: "Veri Denetimi",
    subtitle: "Şube bazlı dönemsel operasyon kayıtlarını inceleyin ve gerektiğinde düzeltin.",
  },
  sources: {
    title: "Veri Kaynakları",
    subtitle: "Harici yorum ve POS/KDS uç noktalarını periyodik akışa bağlayın, canlı ABSA sürecini izleyin.",
  },
  absa: {
    title: "ABSA Doğrulama",
    subtitle: "Modelin çıkardığı kategori, alt-sorun ve duygu etiketlerini doğrulayın.",
  },
  org: {
    title: "Organizasyon & Ekip",
    subtitle: "Bölgeleri, şubeleri ve kullanıcı yetkilerini tek merkezden yönetin.",
  },
  brand: {
    title: "Marka & Görünüm",
    subtitle: "Kurumsal marka adı, logo, vurgu rengi ve arayüz arka planını özelleştirin.",
  },
  logs: {
    title: "İşlem Geçmişi",
    subtitle: "Sistem genelinde yapılan tüm kural, veri ve yetki değişiklikleri.",
  },
};

/**
 * Full-width System Management workspace driven directly by the main sidebar sub-navigation
 * (eliminating the awkward sidebar-inside-sidebar layout).
 */
export function AnalystRulesPage({
  activeTab,
  onNavigateTab,
  onOpenBranchDiagnosis,
}: AnalystRulesPageProps) {
  const { user } = useAuth();
  const [auditInitialCategory, setAuditInitialCategory] = useState<"all" | "rules">("all");
  const [adminData, setAdminData] = useState<AdminOverview | null>(null);

  const loadAdminOverview = useCallback(() => {
    apiRequest<AdminOverview>("/api/analyst/admin-overview")
      .then(setAdminData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  useEffect(() => {
    if (activeTab !== "logs") {
      setAuditInitialCategory("all");
    }
  }, [activeTab]);

  const meta = SECTION_META[activeTab];

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-display-xs font-semibold tracking-tight text-primary">{meta.title}</h1>
        <p className="text-sm text-tertiary">{meta.subtitle}</p>
      </header>

      <div className="min-w-0">
        {activeTab === "rules" && (
          <RulesSettingsSection
            onOpenAuditHistory={() => {
              setAuditInitialCategory("rules");
              onNavigateTab("logs");
            }}
          />
        )}

        {activeTab === "data" && (
          <div data-tour="sys-audit">
            <DataAuditSection />
          </div>
        )}

        {activeTab === "sources" && <DataSourcesSection />}

        {activeTab === "absa" && (
          <div data-tour="sys-absa">
            <AbsaVerifySection
              branches={(adminData?.branches ?? []).map((b) => ({
                id: b.id,
                short_name: b.short_name,
              }))}
              verifiedCount={adminData?.quality.verified_aspects ?? 0}
              onDataChanged={loadAdminOverview}
            />
          </div>
        )}

        {activeTab === "org" && (
          <div data-tour="sys-org">
            <OrganizationSection
              regions={adminData?.regions ?? []}
              branches={adminData?.branches ?? []}
              users={adminData?.users ?? []}
              canManagePrivilegedRoles={Boolean(adminData?.can_manage_privileged_roles)}
              currentUserId={user?.id ?? 0}
              onRefresh={loadAdminOverview}
              onOpenBranchDiagnosis={onOpenBranchDiagnosis}
            />
          </div>
        )}

        {activeTab === "brand" && <BrandSettingsSection />}

        {activeTab === "logs" && <AuditLogSection initialCategory={auditInitialCategory} />}
      </div>
    </div>
  );
}
