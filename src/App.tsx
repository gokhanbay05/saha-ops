import { AppShell } from '@astryxdesign/core/AppShell';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { useToast } from '@astryxdesign/core/Toast';
import { TopBar } from './components/TopBar';
import { MonitoringScreen } from './screens/MonitoringScreen';
import { DiagnosisScreen } from './screens/DiagnosisScreen';
import { KanbanScreen } from './screens/KanbanScreen';
import { useKdsState } from './state/useKdsState';
import type { DiagnosisItem, TopAction } from './types/kds';

export default function App() {
  const kds = useKdsState();
  const showToast = useToast();

  const handleAssignAction = (diagnosis: DiagnosisItem, action: TopAction) => {
    const res = kds.assignAction(diagnosis, action);
    if (res.added) {
      showToast({
        body: `"${action.short_label}" (${diagnosis.short_branch}) görev listesine eklendi.`,
      });
    } else {
      showToast({
        body: `Bu görev zaten takip listesinde mevcut.`,
      });
    }
  };

  const activeTaskCount = kds.tasks.filter((c) => c.status !== 'done').length;

  return (
    <AppShell
      height="auto"
      variant="wash"
      topNav={
        <TopBar
          screen={kds.screen}
          onScreenChange={kds.setScreen}
          anomalyCount={kds.bundle.overview.anomaly_cell_count}
          activeTaskCount={activeTaskCount}
        />
      }
    >
      <Layout
        height="auto"
        contentWidth={1120}
        content={
          <LayoutContent role="main" isScrollable={false} padding={6}>
            <VStack gap={8}>
              {kds.screen === 'genel' && (
                <MonitoringScreen
                  bundle={kds.bundle}
                  branchFilter={kds.branchFilter}
                  onBranchFilterChange={kds.setBranchFilter}
                  platformFilter={kds.platformFilter}
                  onPlatformFilterChange={kds.setPlatformFilter}
                  onOpenDiagnosis={kds.openDiagnosis}
                  onGoToDiagnosis={() => kds.setScreen('incele')}
                />
              )}

              {kds.screen === 'incele' && (
                <DiagnosisScreen
                  bundle={kds.bundle}
                  selectedDiagnosisId={kds.selectedDiagnosisId}
                  onSelectDiagnosis={kds.setSelectedDiagnosisId}
                  tasks={kds.tasks}
                  onAssignAction={handleAssignAction}
                />
              )}

              {kds.screen === 'gorevler' && (
                <KanbanScreen
                  bundle={kds.bundle}
                  tasks={kds.tasks}
                  onMoveTask={(id, status) => {
                    kds.moveTask(id, status);
                    showToast({
                      body:
                        status === 'done'
                          ? 'Görev tamamlandı olarak işaretlendi.'
                          : 'Görev durumu güncellendi.',
                    });
                  }}
                  onRemoveTask={kds.removeTask}
                  onGoToDiagnosis={() => kds.setScreen('incele')}
                />
              )}

              <Divider />

              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <Text type="supporting" color="secondary">
                  Grup Müdürü Pilot Paneli · {kds.bundle.overview.total_reviews}{' '}
                  gerçek ve anonim müşteri yorumu
                </Text>
                <Button
                  size="sm"
                  variant="ghost"
                  label="Örnek Görevleri Sıfırla"
                  onClick={() => {
                    kds.resetTasks();
                    showToast({ body: 'Görev listesi varsayılana sıfırlandı.' });
                  }}
                />
              </HStack>
            </VStack>
          </LayoutContent>
        }
      />
    </AppShell>
  );
}
