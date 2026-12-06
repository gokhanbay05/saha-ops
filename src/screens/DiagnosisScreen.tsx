import { useMemo, useState, useEffect } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Button } from '@astryxdesign/core/Button';
import { Selector } from '@astryxdesign/core/Selector';
import { TabList, Tab } from '@astryxdesign/core/TabList';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { HighlightQuote } from '../components/HighlightQuote';
import type {
  DiagnosisItem,
  KanbanCard,
  KdsBundle,
  PlatformId,
  TopAction,
} from '../types/kds';
import {
  CATEGORY_LABELS,
  PLAIN_KELLEY_LABEL,
  PLATFORM_LABELS,
  SENTIMENT_LABELS,
  formatSubIssue,
} from '../types/kds';

interface DiagnosisScreenProps {
  bundle: KdsBundle;
  selectedDiagnosisId: string;
  onSelectDiagnosis: (id: string) => void;
  tasks: KanbanCard[];
  onAssignAction: (diagnosis: DiagnosisItem, action: TopAction) => void;
}

type SubTab = 'summary' | 'reviews' | 'urgent';

const PAGE_SIZE = 10;

export function DiagnosisScreen({
  bundle,
  selectedDiagnosisId,
  onSelectDiagnosis,
  tasks,
  onAssignAction,
}: DiagnosisScreenProps) {
  const [subTab, setSubTab] = useState<SubTab>('summary');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  // Reset pagination when case or tab changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedDiagnosisId, subTab]);

  const selectedDiagnosis = useMemo(() => {
    return (
      bundle.diagnoses.find((d) => d.diagnosis_id === selectedDiagnosisId) ??
      bundle.diagnoses[0]
    );
  }, [bundle.diagnoses, selectedDiagnosisId]);

  const diagnosisOptions = useMemo(
    () =>
      bundle.diagnoses.map((d) => {
        const tag =
          d.anomaly_status === 'anomaly'
            ? '[Öncelikli] '
            : d.anomaly_status === 'chronic_region'
              ? '[3 Şubede Ortak] '
              : '';
        return {
          value: d.diagnosis_id,
          label: `${tag}${d.short_branch} · ${d.category_label} (%${d.complaint_rate_pct})`,
        };
      }),
    [bundle.diagnoses],
  );

  // Dynamically fetch ALL real matching reviews (so 237 complaints = 237 reviews!)
  const allMatchingReviews = useMemo(() => {
    const sevRank = { high: 0, medium: 1, low: 2 };
    if (subTab === 'urgent') {
      return bundle.reviews
        .filter((r) => r.severity_flag === 'high')
        .sort((a, b) => b.date.localeCompare(a.date));
    }
    if (!selectedDiagnosis) return [];
    return bundle.reviews
      .filter(
        (r) =>
          r.branch_name === selectedDiagnosis.branch_name &&
          r.aspects.some(
            (a) =>
              a.category === selectedDiagnosis.category &&
              a.sentiment === 'negative',
          ),
      )
      .sort(
        (a, b) =>
          sevRank[a.severity_flag] - sevRank[b.severity_flag] ||
          b.date.localeCompare(a.date),
      );
  }, [bundle.reviews, selectedDiagnosis, subTab]);

  const displayedReviews = useMemo(
    () => allMatchingReviews.slice(0, visibleCount),
    [allMatchingReviews, visibleCount],
  );

  const statusDotVariant = (
    tone: DiagnosisItem['tone'],
  ): 'error' | 'warning' | 'accent' | 'neutral' => {
    if (tone === 'critical') return 'error';
    if (tone === 'warning') return 'warning';
    if (tone === 'info') return 'accent';
    return 'neutral';
  };

  const plainKelley = selectedDiagnosis
    ? PLAIN_KELLEY_LABEL[selectedDiagnosis.kelley_type]
    : null;

  return (
    <VStack gap={6}>
      {/* Page Lead & Case Selector */}
      <VStack gap={4}>
        <HStack justify="between" align="center" wrap="wrap" gap={3}>
          <VStack gap={0.5}>
            <Heading level={2}>Sorun İncele & Çözüm</Heading>
            <Text color="secondary">
              Seçili şubedeki sorunun kaynağını görün ve kanıtlı çözüm önerisini
              görev olarak atayın.
            </Text>
          </VStack>

          {selectedDiagnosis && subTab !== 'urgent' && (
            <Selector
              label="Şube ve konu seçimi"
              isLabelHidden
              size="sm"
              width={360}
              hasSearch
              searchPlaceholder="Şube veya konu ara..."
              options={diagnosisOptions}
              value={selectedDiagnosis.diagnosis_id}
              onChange={(v) => {
                if (v) onSelectDiagnosis(v);
              }}
            />
          )}
        </HStack>

        <TabList
          value={subTab}
          onChange={(v) => setSubTab(v as SubTab)}
          size="sm"
          hasDivider
        >
          <Tab value="summary" label="Teşhis ve Çözüm Önerileri" />
          <Tab
            value="reviews"
            label={`Müşteri Yorumları (${selectedDiagnosis?.negative_count ?? 0})`}
          />
          <Tab
            value="urgent"
            label={`Acil Şikâyetler / CRM (${bundle.overview.high_severity_count})`}
          />
        </TabList>
      </VStack>

      {/* SUB-TAB 1: Plain-Turkish Root Cause + Top-3 Grounded Actions */}
      {subTab === 'summary' && selectedDiagnosis && plainKelley && (
        <VStack gap={6}>
          <Card padding={5}>
            <VStack gap={4}>
              {/* Header: Case + Clear Owner */}
              <HStack justify="between" align="start" wrap="wrap" gap={3}>
                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot
                      variant={statusDotVariant(selectedDiagnosis.tone)}
                      label={plainKelley.source}
                    />
                    <Heading level={3}>
                      {selectedDiagnosis.short_branch} ·{' '}
                      {selectedDiagnosis.category_label}
                    </Heading>
                  </HStack>
                  <Text color="secondary">
                    %{selectedDiagnosis.complaint_rate_pct} (
                    {selectedDiagnosis.negative_count} şikâyet · Bölge ort. %
                    {selectedDiagnosis.region_mean_pct} ·{' '}
                    {selectedDiagnosis.delta_from_region >= 0 ? '+' : ''}
                    {selectedDiagnosis.delta_from_region} puan)
                  </Text>
                </VStack>

                <VStack gap={0.5} align="end">
                  <Text type="supporting" color="secondary">
                    Sorumlu Birim
                  </Text>
                  <Text weight="semibold">{plainKelley.owner}</Text>
                </VStack>
              </HStack>

              <Text color="secondary">
                {plainKelley.source}: {selectedDiagnosis.rationale_summary}
              </Text>

              <Divider />

              {/* 3 Simple Diagnostic Checks (Kelley criteria in plain Turkish) */}
              <Grid columns={{ minWidth: 220, max: 3 }} gap={4}>
                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot
                      variant={
                        selectedDiagnosis.kelley_criteria.consensus.level ===
                        'high'
                          ? 'accent'
                          : 'neutral'
                      }
                      label="Diğer şubeler"
                    />
                    <Text weight="semibold">
                      Diğer Şubelerde:{' '}
                      {selectedDiagnosis.kelley_criteria.consensus.level ===
                      'high'
                        ? 'Yaygın'
                        : 'Sadece Bu Şube'}
                    </Text>
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {selectedDiagnosis.kelley_criteria.consensus.detail}
                  </Text>
                </VStack>

                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot
                      variant={
                        selectedDiagnosis.kelley_criteria.distinctiveness
                          .level === 'high'
                          ? 'warning'
                          : 'error'
                      }
                      label="Platform dağılımı"
                    />
                    <Text weight="semibold">
                      Platform Dağılımı:{' '}
                      {selectedDiagnosis.kelley_criteria.distinctiveness
                        .level === 'high'
                        ? 'Tek Platform'
                        : 'Tüm Platformlar'}
                    </Text>
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {selectedDiagnosis.kelley_criteria.distinctiveness.detail}
                  </Text>
                </VStack>

                <VStack gap={1}>
                  <HStack gap={1.5} align="center">
                    <StatusDot
                      variant={
                        selectedDiagnosis.kelley_criteria.consistency.level ===
                        'high'
                          ? 'error'
                          : 'success'
                      }
                      label="Süreklilik"
                    />
                    <Text weight="semibold">
                      Süreklilik:{' '}
                      {selectedDiagnosis.kelley_criteria.consistency.level ===
                      'high'
                        ? 'Sürekli Tekrar'
                        : 'Tekil Sıçrama'}
                    </Text>
                  </HStack>
                  <Text type="supporting" color="secondary">
                    {selectedDiagnosis.kelley_criteria.consistency.detail}
                  </Text>
                </VStack>
              </Grid>

              <Divider />

              {/* Platform Breakdown + Top Sub-Issues & Products */}
              <Grid columns={{ minWidth: 260, max: 2 }} gap={5}>
                <VStack gap={2}>
                  <Text weight="semibold">Platformlara Göre Şikâyet Oranı</Text>
                  {(['yemeksepeti', 'trendyol', 'migros'] as PlatformId[]).map(
                    (p) => {
                      const pb = selectedDiagnosis.platform_breakdown[p];
                      return (
                        <ProgressBar
                          key={p}
                          label={`${PLATFORM_LABELS[p]} (${pb.negative}/${pb.total})`}
                          value={Math.min(100, Math.round(pb.rate_pct))}
                          hasValueLabel
                          variant={pb.rate_pct >= 35 ? 'error' : 'accent'}
                        />
                      );
                    },
                  )}
                </VStack>

                <VStack gap={3}>
                  <VStack gap={1}>
                    <Text weight="semibold">En Sık Görülen Şikâyet Detayları</Text>
                    <Text type="supporting" color="secondary">
                      {selectedDiagnosis.top_sub_issues
                        .map(
                          (s) => `${formatSubIssue(s.sub_issue)} (${s.count})`,
                        )
                        .join(' · ')}
                    </Text>
                  </VStack>

                  <VStack gap={1}>
                    <Text weight="semibold">Yorumlarda Sık Geçen Ürünler</Text>
                    <Text type="supporting" color="secondary">
                      {selectedDiagnosis.top_products.length > 0
                        ? selectedDiagnosis.top_products
                            .map((pr) => `${pr.product} (${pr.count})`)
                            .join(' · ')
                        : 'Belirli tek bir ürün öne çıkmadı.'}
                    </Text>
                  </VStack>
                </VStack>
              </Grid>
            </VStack>
          </Card>

          {/* Top-3 Recommended Actions */}
          <VStack gap={4}>
            <VStack gap={0.5}>
              <Heading level={4}>Önerilen 3 Çözüm</Heading>
              <Text type="supporting" color="secondary">
                16 maddelik kaynaklı aksiyon kataloğundan bu şube ve sorun için
                en uygun 3 adım.
              </Text>
            </VStack>

            <Grid columns={{ minWidth: 280, max: 3 }} gap={4}>
              {selectedDiagnosis.top3_actions.map((act) => {
                const alreadyAssigned = tasks.some(
                  (c) =>
                    c.diagnosis_id === selectedDiagnosis.diagnosis_id &&
                    c.action_id === act.action_id,
                );
                return (
                  <Card key={act.action_id} padding={5}>
                    <VStack gap={3} justify="between" height="100%">
                      <VStack gap={2}>
                        <Text type="supporting" color="secondary">
                          Öneri #{act.rank} · {act.implementation_horizon}
                        </Text>

                        <Heading level={5}>{act.title}</Heading>

                        <Text type="supporting" color="secondary">
                          {act.description}
                        </Text>

                        <Divider />

                        <VStack gap={1}>
                          {act.operational_steps.map((step, i) => (
                            <Text key={i} type="supporting">
                              {i + 1}. {step}
                            </Text>
                          ))}
                        </VStack>

                        <Text type="supporting" color="secondary">
                          Kaynak: {act.source_citation}
                        </Text>
                      </VStack>

                      <Button
                        variant={alreadyAssigned ? 'secondary' : 'primary'}
                        size="sm"
                        width="100%"
                        isDisabled={alreadyAssigned}
                        icon={<Icon icon={CheckCircleIcon} size="xsm" />}
                        label={
                          alreadyAssigned
                            ? 'Görev Olarak Atandı'
                            : 'Görev Olarak Ata'
                        }
                        onClick={() => onAssignAction(selectedDiagnosis, act)}
                      />
                    </VStack>
                  </Card>
                );
              })}
            </Grid>
          </VStack>
        </VStack>
      )}

      {/* SUB-TAB 2 & 3: All Matching Reviews (Paginated) OR Urgent CRM Complaints */}
      {(subTab === 'reviews' || subTab === 'urgent') && (
        <Card padding={5}>
          <VStack gap={4}>
            <HStack justify="between" align="end" wrap="wrap" gap={2}>
              <VStack gap={0.5}>
                <Heading level={4}>
                  {subTab === 'urgent'
                    ? `Acil Müşteri Şikâyetleri (${allMatchingReviews.length})`
                    : `${selectedDiagnosis?.short_branch ?? ''} · ${selectedDiagnosis?.category_label ?? ''} Yorumları (${allMatchingReviews.length})`}
                </Heading>
                <Text type="supporting" color="secondary">
                  {subTab === 'urgent'
                    ? 'Aynı gün müşteriyle iletişime geçip telafi edilmesi gereken hijyen, alerjen ihlali, kayıp sipariş ve ağır şikâyetler.'
                    : 'Koyu ve tırnak içindeki bölümler, sistemin bu şikâyeti tespit ederken dayandığı birebir cümlelerdir.'}
                </Text>
              </VStack>
              <Text type="supporting" color="secondary">
                Gösterilen: {displayedReviews.length} /{' '}
                {allMatchingReviews.length}
              </Text>
            </HStack>

            {displayedReviews.length === 0 ? (
              <EmptyState
                title="Yorum bulunamadı"
                description="Farklı bir şube veya konu seçerek yorumları inceleyin."
                isCompact
              />
            ) : (
              <VStack gap={0}>
                {displayedReviews.map((rev, index) => (
                  <VStack key={rev.review_id} gap={0}>
                    {index > 0 && <Divider />}
                    <VStack gap={1.5} paddingBlock={3}>
                      <HStack gap={2} align="center" wrap="wrap">
                        <Text type="supporting" weight="semibold">
                          {rev.branch_name.replace('Burger King - ', '')}
                        </Text>
                        <Text type="supporting" color="secondary">
                          {PLATFORM_LABELS[rev.platform]} · {rev.date} ·{' '}
                          {rev.rating}★
                        </Text>
                        {rev.severity_flag === 'high' && (
                          <HStack gap={1} align="center">
                            <StatusDot variant="error" label="Acil" />
                            <Text type="supporting" color="secondary">
                              Acil / Yüksek şiddet
                            </Text>
                          </HStack>
                        )}
                      </HStack>

                      <HighlightQuote text={rev.text} aspects={rev.aspects} />

                      <Text type="supporting" color="secondary">
                        {rev.aspects
                          .map(
                            (a) =>
                              `${CATEGORY_LABELS[a.category]} (${SENTIMENT_LABELS[a.sentiment]})`,
                          )
                          .join(' · ')}
                      </Text>
                    </VStack>
                  </VStack>
                ))}
              </VStack>
            )}

            {displayedReviews.length < allMatchingReviews.length && (
              <HStack justify="center">
                <Button
                  size="sm"
                  variant="secondary"
                  label={`Daha fazla yorum göster (${allMatchingReviews.length - displayedReviews.length} kaldı)`}
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                />
              </HStack>
            )}
          </VStack>
        </Card>
      )}
    </VStack>
  );
}
