import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Building02,
  CheckDone01,
  GitBranch01,
  Grid01,
  Sliders04,
} from "@untitledui/icons";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { BrandProvider } from "./context/BrandContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { TourProvider } from "./context/TourContext";
import type { DiagnosisSubTab, TourNavigator } from "./features/tour/tourSteps";
import { apiRequest } from "./api/client";
import { trackVisitEvent } from "./lib/visitAnalytics";
import type { ActionCase } from "./types/api";
import { LoginPage } from "./features/auth/LoginPage";
import { AppShell, type NavTab } from "./components/layout/AppShell";
import { IssuesOverviewPage } from "./features/issues/IssuesOverviewPage";
import { BranchDiagnosisPage } from "./features/branch-diagnosis/BranchDiagnosisPage";
import { ProcessTrackerPage } from "./features/process-tracker/ProcessTrackerPage";
import { MyBranchPage } from "./features/branch-portal/MyBranchPage";
import { AnalystRulesPage, type SystemTab } from "./features/analyst/AnalystRulesPage";

const SYSTEM_TAB_IDS: Record<string, SystemTab> = {
  "sys-rules": "rules",
  "sys-data": "data",
  "sys-sources": "sources",
  "sys-absa": "absa",
  "sys-org": "org",
  "sys-brand": "brand" as SystemTab,
  "sys-logs": "logs",
};

/**
 * Main authenticated router & workspace coordinator.
 * Maps role-based single-sidebar navigation (including indented System Management links).
 */
function AuthenticatedWorkspace() {
  const { user, loading } = useAuth();

  const [activeTab, setActiveTab] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("Siparis_Dogrulugu_Eksik");
  const [diagnosisCategory, setDiagnosisCategory] = useState<string>("ALL");
  const [diagnosisSubTab, setDiagnosisSubTab] = useState<DiagnosisSubTab>("analytics");
  const [selectedBranchId, setSelectedBranchId] = useState<number>(1);
  const [focusedCaseId, setFocusedCaseId] = useState<number | null>(null);
  const [pendingBadgeCount, setPendingBadgeCount] = useState<number>(0);

  const tourNavigator = useMemo<TourNavigator>(
    () => ({
      setActiveTab: (tabId) => setActiveTab(tabId),
      openBranchDiagnosis: (branchId, category, subTab) => {
        setSelectedBranchId(branchId);
        setDiagnosisCategory(category);
        setDiagnosisSubTab(subTab ?? "analytics");
        setActiveTab("diagnosis");
      },
      setDiagnosisSubTab: (subTab) => setDiagnosisSubTab(subTab),
      selectOverviewCategory: (category) => setSelectedCategory(category),
    }),
    [],
  );

  useEffect(() => {
    if (!user) return;
    if (user.role === "group_manager") {
      setActiveTab("issues");
    } else if (user.role === "branch_manager") {
      setActiveTab("my-branch");
    } else if (user.role === "analyst" || user.role === "super_admin") {
      setActiveTab("sys-rules");
    }
  }, [user]);

  function refreshPendingBadge() {
    if (!user || user.role === "analyst" || user.role === "super_admin") {
      setPendingBadgeCount(0);
      return;
    }
    apiRequest<{ items: ActionCase[] }>("/api/cases")
      .then((res) => {
        if (user.role === "group_manager") {
          setPendingBadgeCount(
            res.items.filter(
              (c) => c.current_step === 3 && c.status === "waiting_manager_approval",
            ).length,
          );
        } else if (user.role === "branch_manager") {
          setPendingBadgeCount(
            res.items.filter(
              (c) =>
                c.current_step === 2 &&
                (c.status === "waiting_branch_feedback" || c.status === "revision_requested"),
            ).length,
          );
        }
      })
      .catch(() => setPendingBadgeCount(0));
  }

  useEffect(() => {
    refreshPendingBadge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeTab]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-primary text-sm text-tertiary">
        <div className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="text-xs font-medium text-tertiary">Oturum kontrol ediliyor...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const tabs: NavTab[] =
    user.role === "group_manager"
      ? [
          { id: "issues", label: "Bölge Özeti", icon: <Grid01 className="size-4.5" /> },
          { id: "diagnosis", label: "Şube Analizi", icon: <GitBranch01 className="size-4.5" /> },
          {
            id: "processes",
            label: "Aksiyonlar",
            icon: <CheckDone01 className="size-4.5" />,
            badge: pendingBadgeCount,
          },
        ]
      : user.role === "branch_manager"
        ? [
            { id: "my-branch", label: "Şubem", icon: <Building02 className="size-4.5" /> },
            {
              id: "processes",
              label: "Aksiyonlar",
              icon: <CheckDone01 className="size-4.5" />,
              badge: pendingBadgeCount,
            },
          ]
        : [
            { id: "issues", label: "Bölge Özeti", icon: <Grid01 className="size-4.5" /> },
            { id: "diagnosis", label: "Şube Analizi", icon: <GitBranch01 className="size-4.5" /> },
            {
              id: "sys-group",
              label: "Sistem Yönetimi",
              icon: <Sliders04 className="size-4.5" />,
              dividerBefore: true,
              children: [
                { id: "sys-rules", label: "Kural & Eşikler" },
                { id: "sys-data", label: "Veri Denetimi" },
                { id: "sys-sources", label: "Veri Kaynakları" },
                { id: "sys-absa", label: "ABSA Doğrulama" },
                { id: "sys-org", label: "Organizasyon & Ekip" },
                { id: "sys-brand", label: "Marka & Görünüm" },
                { id: "sys-logs", label: "İşlem Geçmişi" },
              ],
            },
          ];

  const isSystemConsoleRole = user.role === "analyst" || user.role === "super_admin";
  const activeSystemSection = SYSTEM_TAB_IDS[activeTab] ?? null;

  function handleSelectTab(tabId: string) {
    if (tabId === "diagnosis") {
      setDiagnosisCategory("ALL");
      setDiagnosisSubTab("analytics");
    }
    trackVisitEvent("Sekme", `${user?.role ?? "guest"} → ${tabId}`);
    setActiveTab(tabId);
  }

  return (
    <TourProvider navigator={tourNavigator}>
      <AppShell
        tabs={tabs}
        activeTab={activeTab}
        activeBranchId={
          activeTab === "diagnosis"
            ? selectedBranchId
            : activeTab === "my-branch"
              ? (user.branch_id ?? null)
              : null
        }
        activeCategory={
          activeTab === "diagnosis"
            ? diagnosisCategory
            : activeTab === "issues"
              ? selectedCategory
              : ""
        }
        onSelectTab={handleSelectTab}
      >
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
        >
          {activeTab === "issues" && (user.role === "group_manager" || isSystemConsoleRole) && (
            <IssuesOverviewPage
              selectedCategory={selectedCategory}
              onChangeCategory={setSelectedCategory}
              readOnly={isSystemConsoleRole}
              onOpenBranchDiagnosis={(branchId, cat) => {
                setSelectedBranchId(branchId);
                setDiagnosisCategory(cat);
                setDiagnosisSubTab("analytics");
                setActiveTab("diagnosis");
              }}
              onOpenProcesses={
                user.role === "group_manager" ? () => setActiveTab("processes") : undefined
              }
            />
          )}

          {activeTab === "diagnosis" && (user.role === "group_manager" || isSystemConsoleRole) && (
            <BranchDiagnosisPage
              branchId={selectedBranchId}
              category={diagnosisCategory}
              requestedSubTab={diagnosisSubTab}
              onSubTabChange={setDiagnosisSubTab}
              onChangeBranch={setSelectedBranchId}
              onChangeCategory={setDiagnosisCategory}
              onBackToIssues={() => setActiveTab("issues")}
              onOpenProcess={
                user.role === "group_manager"
                  ? (caseId) => {
                      setFocusedCaseId(caseId);
                      setActiveTab("processes");
                    }
                  : undefined
              }
              onCaseCreated={(caseId) => {
                setFocusedCaseId(caseId);
                refreshPendingBadge();
                setActiveTab("processes");
              }}
            />
          )}

          {activeTab === "my-branch" && user.role === "branch_manager" && (
            <MyBranchPage onOpenProcesses={() => setActiveTab("processes")} />
          )}

          {activeTab === "processes" && !isSystemConsoleRole && (
            <ProcessTrackerPage
              initialCaseId={focusedCaseId}
              onCasesChanged={() => {
                setFocusedCaseId(null);
                refreshPendingBadge();
              }}
            />
          )}

          {activeSystemSection && isSystemConsoleRole && (
            <AnalystRulesPage
              activeTab={activeSystemSection}
              onNavigateTab={(next) => setActiveTab(`sys-${next}`)}
              onOpenBranchDiagnosis={(branchId) => {
                setSelectedBranchId(branchId);
                setDiagnosisCategory("ALL");
                setActiveTab("diagnosis");
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>
      </AppShell>
    </TourProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrandProvider>
          <ToastProvider>
            <AuthenticatedWorkspace />
          </ToastProvider>
        </BrandProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
