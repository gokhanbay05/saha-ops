import { useEffect, useState } from 'react'
import { Activity, GitBranch, Layers, ListChecks, Sliders, Store } from 'lucide-react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { apiRequest } from './api/client'
import type { ActionCase } from './types/api'
import { LoginPage } from './features/auth/LoginPage'
import { AppShell, type NavTab } from './components/layout/AppShell'
import { IssuesOverviewPage } from './features/issues/IssuesOverviewPage'
import { BranchDiagnosisPage } from './features/branch-diagnosis/BranchDiagnosisPage'
import { ProcessTrackerPage } from './features/process-tracker/ProcessTrackerPage'
import { MyBranchPage } from './features/branch-portal/MyBranchPage'
import { AnalystRulesPage } from './features/analyst/AnalystRulesPage'

function AuthenticatedWorkspace() {
  const { user, loading } = useAuth()

  const [activeTab, setActiveTab] = useState<string>('')
  const [selectedCategory, setSelectedCategory] = useState<string>('Siparis_Dogrulugu_Eksik')
  const [selectedBranchId, setSelectedBranchId] = useState<number>(1)
  const [focusedCaseId, setFocusedCaseId] = useState<number | null>(null)
  const [pendingBadgeCount, setPendingBadgeCount] = useState<number>(0)

  useEffect(() => {
    if (!user) return
    if (user.role === 'group_manager') {
      setActiveTab('issues')
    } else if (user.role === 'branch_manager') {
      setActiveTab('my-branch')
    } else if (user.role === 'analyst') {
      setActiveTab('analyst-console')
    }
  }, [user])

  function refreshPendingBadge() {
    if (!user || user.role === 'analyst') {
      setPendingBadgeCount(0)
      return
    }
    apiRequest<{ items: ActionCase[] }>('/api/cases')
      .then((res) => {
        if (user.role === 'group_manager') {
          setPendingBadgeCount(
            res.items.filter(
              (c) =>
                c.status === 'waiting_manager_approval' ||
                (c.status === 'revision_requested' && c.current_step <= 2),
            ).length,
          )
        } else if (user.role === 'branch_manager') {
          setPendingBadgeCount(
            res.items.filter(
              (c) =>
                c.current_step === 3 &&
                (c.status === 'waiting_branch_feedback' || c.status === 'revision_requested'),
            ).length,
          )
        }
      })
      .catch(() => setPendingBadgeCount(0))
  }

  useEffect(() => {
    refreshPendingBadge()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeTab])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Oturum kontrol ediliyor...
      </div>
    )
  }

  if (!user) {
    return <LoginPage />
  }

  const tabs: NavTab[] =
    user.role === 'group_manager'
      ? [
          { id: 'issues', label: 'Sorun Merkezi', icon: <Layers className="h-4 w-4" /> },
          { id: 'diagnosis', label: 'Şube Kök Neden', icon: <GitBranch className="h-4 w-4" /> },
          {
            id: 'processes',
            label: 'Süreç Takibi & Onaylar',
            icon: <ListChecks className="h-4 w-4" />,
            badge: pendingBadgeCount,
          },
        ]
      : user.role === 'branch_manager'
        ? [
            { id: 'my-branch', label: 'Şubem', icon: <Store className="h-4 w-4" /> },
            {
              id: 'processes',
              label: 'Atanan Süreçler',
              icon: <ListChecks className="h-4 w-4" />,
              badge: pendingBadgeCount,
            },
          ]
        : [
            {
              id: 'analyst-console',
              label: 'Kural & Veri Yönetimi',
              icon: <Sliders className="h-4 w-4" />,
            },
            {
              id: 'issues',
              label: 'Sorun Merkezi',
              icon: <Activity className="h-4 w-4" />,
            },
            {
              id: 'diagnosis',
              label: 'Şube Kök Neden',
              icon: <GitBranch className="h-4 w-4" />,
            },
          ]

  return (
    <AppShell tabs={tabs} activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'issues' && (user.role === 'group_manager' || user.role === 'analyst') && (
        <IssuesOverviewPage
          selectedCategory={selectedCategory}
          onChangeCategory={setSelectedCategory}
          readOnly={user.role === 'analyst'}
          onOpenBranchDiagnosis={(branchId, cat) => {
            setSelectedBranchId(branchId)
            setSelectedCategory(cat)
            setActiveTab('diagnosis')
          }}
          onOpenProcesses={() => setActiveTab('processes')}
        />
      )}

      {activeTab === 'diagnosis' && (user.role === 'group_manager' || user.role === 'analyst') && (
        <BranchDiagnosisPage
          branchId={selectedBranchId}
          category={selectedCategory}
          onChangeBranch={setSelectedBranchId}
          onChangeCategory={setSelectedCategory}
          onBackToIssues={() => setActiveTab('issues')}
          onCaseCreated={(caseId) => {
            setFocusedCaseId(caseId)
            refreshPendingBadge()
            setActiveTab('processes')
          }}
        />
      )}

      {activeTab === 'processes' &&
        (user.role === 'group_manager' || user.role === 'branch_manager') && (
          <ProcessTrackerPage
            initialCaseId={focusedCaseId}
            onCasesChanged={refreshPendingBadge}
          />
        )}

      {activeTab === 'my-branch' && user.role === 'branch_manager' && (
        <MyBranchPage onOpenProcesses={() => setActiveTab('processes')} />
      )}

      {activeTab === 'analyst-console' && user.role === 'analyst' && <AnalystRulesPage />}
    </AppShell>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AuthenticatedWorkspace />
      </AuthProvider>
    </ThemeProvider>
  )
}
