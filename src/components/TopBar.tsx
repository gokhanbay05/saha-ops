import { TopNav } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { Badge } from '@astryxdesign/core/Badge';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Icon } from '@astryxdesign/core/Icon';
import { Section } from '@astryxdesign/core/Section';
import {
  ChartBarSquareIcon,
  MagnifyingGlassCircleIcon,
  ClipboardDocumentListIcon,
} from '@heroicons/react/24/outline';
import type { ScreenId } from '../types/kds';

interface TopBarProps {
  screen: ScreenId;
  onScreenChange: (screen: ScreenId) => void;
  anomalyCount: number;
  activeTaskCount: number;
}

export function TopBar({
  screen,
  onScreenChange,
  anomalyCount,
  activeTaskCount,
}: TopBarProps) {
  return (
    <VStack gap={0}>
      <TopNav
        label="Ana gezinme"
        heading={
          <VStack gap={0}>
            <Heading level={5}>QSR Operasyon Paneli</Heading>
            <Text type="supporting" color="secondary">
              Ankara Çankaya · 3 Pilot Şube
            </Text>
          </VStack>
        }
        endContent={
          <HStack gap={1.5} align="center">
            <StatusDot variant="success" label="Aktif profil" />
            <Text type="supporting" weight="medium">
              Grup Müdürü
            </Text>
          </HStack>
        }
      />
      <Section variant="section" padding={0} dividers={['bottom']}>
        <Layout
          height="auto"
          contentWidth={1120}
          content={
            <LayoutContent isScrollable={false} padding={0}>
              <VStack paddingInline={6}>
                <TabList
                  value={screen}
                  onChange={(val) => onScreenChange(val as ScreenId)}
                  size="md"
                >
                  <Tab
                    value="genel"
                    label="1. Genel Bakış"
                    icon={<Icon icon={ChartBarSquareIcon} size="sm" />}
                  />
                  <Tab
                    value="incele"
                    label="2. Sorun İncele & Çözüm"
                    icon={<Icon icon={MagnifyingGlassCircleIcon} size="sm" />}
                    endContent={
                      anomalyCount > 0 ? (
                        <Badge label={String(anomalyCount)} variant="error" />
                      ) : undefined
                    }
                  />
                  <Tab
                    value="gorevler"
                    label="3. Görev Takibi"
                    icon={<Icon icon={ClipboardDocumentListIcon} size="sm" />}
                    endContent={
                      activeTaskCount > 0 ? (
                        <Badge
                          label={String(activeTaskCount)}
                          variant="neutral"
                        />
                      ) : undefined
                    }
                  />
                </TabList>
              </VStack>
            </LayoutContent>
          }
        />
      </Section>
    </VStack>
  );
}
