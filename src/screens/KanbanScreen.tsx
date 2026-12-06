import { useMemo, useState } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Button } from '@astryxdesign/core/Button';
import { Divider } from '@astryxdesign/core/Divider';
import { Selector } from '@astryxdesign/core/Selector';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import {
  PlayIcon,
  CheckIcon,
  ArrowUturnLeftIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import type { KanbanCard, KanbanStatus, KdsBundle } from '../types/kds';

interface KanbanScreenProps {
  bundle: KdsBundle;
  tasks: KanbanCard[];
  onMoveTask: (cardId: string, status: KanbanStatus) => void;
  onRemoveTask: (cardId: string) => void;
  onGoToDiagnosis: () => void;
}

const COLUMNS: Array<{
  status: KanbanStatus;
  title: string;
  dotVariant: 'neutral' | 'accent' | 'success';
}> = [
  { status: 'todo', title: 'Yapılacak', dotVariant: 'neutral' },
  { status: 'in_progress', title: 'Uygulanıyor', dotVariant: 'accent' },
  { status: 'done', title: 'Tamamlandı', dotVariant: 'success' },
];

export function KanbanScreen({
  bundle,
  tasks,
  onMoveTask,
  onRemoveTask,
  onGoToDiagnosis,
}: KanbanScreenProps) {
  const [branchFilter, setBranchFilter] = useState<string>('all');

  const filteredTasks = useMemo(() => {
    if (branchFilter === 'all') return tasks;
    return tasks.filter((c) => c.branch_name === branchFilter);
  }, [tasks, branchFilter]);

  const branchOptions = useMemo(
    () => [
      { value: 'all', label: 'Tüm Şubeler' },
      ...bundle.branches.map((b) => ({
        value: b.branch_name,
        label: b.short_name,
      })),
    ],
    [bundle.branches],
  );

  return (
    <VStack gap={6}>
      {/* Page Lead & Single-Line Filter */}
      <HStack justify="between" align="center" wrap="wrap" gap={3}>
        <VStack gap={0.5}>
          <Heading level={2}>Görev Takibi</Heading>
          <Text color="secondary">
            Onaylanan iyileştirme aksiyonlarının şube ve birim bazlı uygulama
            durumu.
          </Text>
        </VStack>

        <HStack gap={2} align="center" wrap="wrap">
          <Selector
            label="Şube filtresi"
            isLabelHidden
            size="sm"
            width={180}
            options={branchOptions}
            value={branchFilter}
            onChange={(v) => setBranchFilter(v ?? 'all')}
          />
          <Button
            size="sm"
            variant="secondary"
            label="Yeni Görev Seç"
            onClick={onGoToDiagnosis}
          />
        </HStack>
      </HStack>

      {/* 3 Clean Rounded Columns */}
      <Grid columns={{ minWidth: 280, max: 3 }} gap={4} align="start">
        {COLUMNS.map((col) => {
          const colCards = filteredTasks.filter((c) => c.status === col.status);
          return (
            <Card key={col.status} variant="muted" padding={4}>
              <VStack gap={3}>
                <HStack justify="between" align="center">
                  <HStack gap={1.5} align="center">
                    <StatusDot variant={col.dotVariant} label={col.title} />
                    <Heading level={5}>{col.title}</Heading>
                  </HStack>
                  <Badge label={String(colCards.length)} variant="neutral" />
                </HStack>

                {colCards.length === 0 ? (
                  <EmptyState
                    title="Görev yok"
                    description="Bu aşamada henüz bir görev bulunmuyor."
                    isCompact
                  />
                ) : (
                  <VStack gap={3}>
                    {colCards.map((card) => (
                      <Card key={card.id} padding={4}>
                        <VStack gap={2}>
                          <Text type="supporting" color="secondary">
                            {card.short_branch} · {card.implementation_horizon}
                          </Text>

                          <Heading level={6}>{card.title}</Heading>

                          <Text type="supporting" color="secondary">
                            Sorumlu: {card.department}
                          </Text>

                          <Text type="supporting" color="secondary">
                            Konu: {card.category_label} (%{card.baseline_complaint_rate})
                          </Text>

                          <Divider />

                          <HStack justify="between" align="center" gap={1}>
                            <HStack gap={1}>
                              {card.status === 'todo' && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  icon={<Icon icon={PlayIcon} size="xsm" />}
                                  label="Başlat"
                                  onClick={() =>
                                    onMoveTask(card.id, 'in_progress')
                                  }
                                />
                              )}
                              {card.status === 'in_progress' && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    icon={
                                      <Icon
                                        icon={ArrowUturnLeftIcon}
                                        size="xsm"
                                      />
                                    }
                                    label="Geri"
                                    onClick={() => onMoveTask(card.id, 'todo')}
                                  />
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    icon={<Icon icon={CheckIcon} size="xsm" />}
                                    label="Tamamla"
                                    onClick={() => onMoveTask(card.id, 'done')}
                                  />
                                </>
                              )}
                              {card.status === 'done' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={
                                    <Icon
                                      icon={ArrowUturnLeftIcon}
                                      size="xsm"
                                    />
                                  }
                                  label="Geri Al"
                                  onClick={() =>
                                    onMoveTask(card.id, 'in_progress')
                                  }
                                />
                              )}
                            </HStack>

                            <Button
                              size="sm"
                              variant="ghost"
                              isIconOnly
                              icon={<Icon icon={TrashIcon} size="xsm" />}
                              label="Görevi sil"
                              onClick={() => onRemoveTask(card.id)}
                            />
                          </HStack>
                        </VStack>
                      </Card>
                    ))}
                  </VStack>
                )}
              </VStack>
            </Card>
          );
        })}
      </Grid>

      <Card padding={4}>
        <Text type="supporting" color="secondary">
          Not: Tamamlanan aksiyonların şube şikâyet oranlarına etkisi (kapalı
          döngü izleme) ve rol bazlı yetki ayrımı sonraki geliştirme aşamasında
          eklenecektir.
        </Text>
      </Card>
    </VStack>
  );
}
