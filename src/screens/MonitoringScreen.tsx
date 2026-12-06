import { useMemo } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Button } from '@astryxdesign/core/Button';
import { Table } from '@astryxdesign/core/Table';
import { Selector } from '@astryxdesign/core/Selector';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Icon } from '@astryxdesign/core/Icon';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import type {
  AnomalyStatus,
  CategoryId,
  KdsBundle,
  PlatformId,
} from '../types/kds';
import { PLATFORM_LABELS, SHORT_CATEGORY_LABELS } from '../types/kds';

interface MonitoringScreenProps {
  bundle: KdsBundle;
  branchFilter: string;
  onBranchFilterChange: (b: string) => void;
  platformFilter: 'all' | PlatformId;
  onPlatformFilterChange: (p: 'all' | PlatformId) => void;
  onOpenDiagnosis: (branchName: string, category: string) => void;
  onGoToDiagnosis: () => void;
}

const HEATMAP_CATEGORIES: CategoryId[] = [
  'Siparis_Dogrulugu_Eksik',
  'Sicaklik_Tazelik_Paketleme',
  'Teslimat_Hizi_Kurye',
  'Urun_Lezzet_Hijyen',
  'Fiyat_Porsiyon_Deger',
  'Platform_Destek_Iade',
];

const BRANCH_COLORS = [
  'var(--color-data-categorical-red)',
  'var(--color-data-categorical-blue)',
  'var(--color-data-categorical-teal)',
];

interface HeatmapRow {
  [key: string]: unknown;
  row_id: string;
  label: string;
  subtitle: string;
  is_baseline_row: boolean;
  branch_name: string;
  cells: Record<
    string,
    {
      count: number;
      rate: number;
      delta: number;
      status: AnomalyStatus;
    }
  >;
}

export function MonitoringScreen({
  bundle,
  branchFilter,
  onBranchFilterChange,
  platformFilter,
  onPlatformFilterChange,
  onOpenDiagnosis,
  onGoToDiagnosis,
}: MonitoringScreenProps) {
  const filteredReviews = useMemo(() => {
    return bundle.reviews.filter((r) => {
      if (branchFilter !== 'all' && r.branch_name !== branchFilter) return false;
      if (platformFilter !== 'all' && r.platform !== platformFilter) return false;
      return true;
    });
  }, [bundle.reviews, branchFilter, platformFilter]);

  const kpis = useMemo(() => {
    const n = filteredReviews.length;
    const avgRating =
      n > 0
        ? (
            filteredReviews.reduce((acc, r) => acc + r.rating, 0) / n
          ).toFixed(2)
        : '0.00';
    const highSev = filteredReviews.filter(
      (r) => r.severity_flag === 'high',
    ).length;
    return { n, avgRating, highSev };
  }, [filteredReviews]);

  // Chart 1: Top complaint topics (horizontal bar chart)
  const categoryBarData = useMemo(() => {
    return HEATMAP_CATEGORIES.map((cat) => {
      const count = filteredReviews.filter((r) =>
        r.aspects.some((a) => a.category === cat && a.sentiment === 'negative'),
      ).length;
      return {
        name: SHORT_CATEGORY_LABELS[cat],
        sikayet: count,
      };
    }).sort((a, b) => b.sikayet - a.sikayet);
  }, [filteredReviews]);

  // Chart 2: Branch x Platform average star ratings (grouped bar chart)
  const platformRatingData = useMemo(() => {
    const targetBranches =
      branchFilter === 'all'
        ? bundle.branches
        : bundle.branches.filter((b) => b.branch_name === branchFilter);
    return targetBranches.map((b) => ({
      sube: b.short_name,
      Yemeksepeti: b.platforms.yemeksepeti.avg_rating,
      Trendyol: b.platforms.trendyol.avg_rating,
      Migros: b.platforms.migros.avg_rating,
    }));
  }, [bundle.branches, branchFilter]);

  // Deviation Table rows + Region Average bottom row
  const heatmapRows = useMemo<HeatmapRow[]>(() => {
    const allPlatformReviews = bundle.reviews.filter(
      (r) => platformFilter === 'all' || r.platform === platformFilter,
    );

    const rateByBranch: Record<
      string,
      Record<string, { rate: number; count: number }>
    > = {};
    for (const b of bundle.branches) {
      const bRevs = allPlatformReviews.filter(
        (r) => r.branch_name === b.branch_name,
      );
      const total = bRevs.length;
      rateByBranch[b.branch_name] = {};
      for (const cat of HEATMAP_CATEGORIES) {
        const negC = bRevs.filter((r) =>
          r.aspects.some((a) => a.category === cat && a.sentiment === 'negative'),
        ).length;
        rateByBranch[b.branch_name][cat] = {
          count: negC,
          rate: total > 0 ? Number(((negC / total) * 100).toFixed(1)) : 0,
        };
      }
    }

    const regionMeans: Record<string, number> = {};
    for (const cat of HEATMAP_CATEGORIES) {
      const vals = bundle.branches.map(
        (b) => rateByBranch[b.branch_name][cat].rate,
      );
      regionMeans[cat] = Number(
        (vals.reduce((a, x) => a + x, 0) / Math.max(1, vals.length)).toFixed(1),
      );
    }

    const targetBranches =
      branchFilter === 'all'
        ? bundle.branches
        : bundle.branches.filter((b) => b.branch_name === branchFilter);

    const rows: HeatmapRow[] = targetBranches.map((b) => {
      const bRevs = allPlatformReviews.filter(
        (r) => r.branch_name === b.branch_name,
      );
      const total = bRevs.length;
      const avg =
        total > 0
          ? (bRevs.reduce((s, r) => s + r.rating, 0) / total).toFixed(2)
          : '0.00';

      const cells: HeatmapRow['cells'] = {};
      for (const cat of HEATMAP_CATEGORIES) {
        const { count, rate } = rateByBranch[b.branch_name][cat];
        const delta = Number((rate - regionMeans[cat]).toFixed(1));
        const status: AnomalyStatus =
          delta >= bundle.baseline_rules.peer_anomaly_delta_pp
            ? 'anomaly'
            : regionMeans[cat] >= bundle.baseline_rules.chronic_region_floor_pct
              ? 'chronic_region'
              : 'normal';
        cells[cat] = { count, rate, delta, status };
      }

      return {
        row_id: b.branch_name,
        label: b.short_name,
        subtitle: `${total} yorum · ${avg}★`,
        is_baseline_row: false,
        branch_name: b.branch_name,
        cells,
      };
    });

    const baseCells: HeatmapRow['cells'] = {};
    for (const cat of HEATMAP_CATEGORIES) {
      baseCells[cat] = {
        count: 0,
        rate: regionMeans[cat],
        delta: 0,
        status: 'normal',
      };
    }
    rows.push({
      row_id: '__baseline__',
      label: 'Bölge Ortalaması',
      subtitle: 'Karşılaştırma bazı',
      is_baseline_row: true,
      branch_name: '',
      cells: baseCells,
    });

    return rows;
  }, [bundle, branchFilter, platformFilter]);

  const anomalyCount = useMemo(() => {
    let c = 0;
    for (const row of heatmapRows) {
      if (row.is_baseline_row) continue;
      for (const cat of HEATMAP_CATEGORIES) {
        if (row.cells[cat].status === 'anomaly') c += 1;
      }
    }
    return c;
  }, [heatmapRows]);

  const trendData = useMemo(() => {
    return bundle.monthly_trends.map((m) => {
      const row: Record<string, string | number> = { label: m.label };
      for (const b of bundle.branches) {
        const bp = m.branches[b.branch_name];
        row[b.short_name] = bp && bp.total > 0 ? bp.complaint_rate_pct : 0;
      }
      return row;
    });
  }, [bundle.monthly_trends, bundle.branches]);

  const regionMonthlyBaseline =
    bundle.monthly_trends[0]?.region_baseline_pct ?? 80;

  const branchOptions = useMemo(
    () => [
      { value: 'all', label: 'Tüm Şubeler (3 Şube)' },
      ...bundle.branches.map((b) => ({
        value: b.branch_name,
        label: `${b.short_name} (${b.total_reviews} yorum)`,
      })),
    ],
    [bundle.branches],
  );

  const heatmapColumns = useMemo(
    () => [
      {
        key: 'label',
        header: 'Şube',
        renderCell: (row: HeatmapRow) => (
          <VStack gap={0.5}>
            <Text
              weight={row.is_baseline_row ? 'medium' : 'semibold'}
              color={row.is_baseline_row ? 'secondary' : 'primary'}
            >
              {row.label}
            </Text>
            <Text type="supporting" color="secondary">
              {row.subtitle}
            </Text>
          </VStack>
        ),
      },
      ...HEATMAP_CATEGORIES.map((cat) => ({
        key: cat,
        header: SHORT_CATEGORY_LABELS[cat],
        align: 'center' as const,
        renderCell: (row: HeatmapRow) => {
          const cell = row.cells[cat];
          if (row.is_baseline_row) {
            return (
              <Text weight="medium" color="secondary" hasTabularNumbers>
                %{cell.rate}
              </Text>
            );
          }
          const isAnomaly = cell.status === 'anomaly';
          const isChronic = cell.status === 'chronic_region';
          return (
            <Button
              size="sm"
              variant="ghost"
              label={`${row.label} ${SHORT_CATEGORY_LABELS[cat]} yüzde ${cell.rate}`}
              onClick={() => onOpenDiagnosis(row.branch_name, cat)}
            >
              <VStack gap={0} align="center">
                <HStack gap={1} align="center">
                  {isAnomaly && (
                    <StatusDot variant="error" label="Ortalamadan kötü" />
                  )}
                  {isChronic && (
                    <StatusDot variant="accent" label="3 şubede ortak yüksek" />
                  )}
                  <Text
                    weight={isAnomaly ? 'bold' : 'normal'}
                    color={isAnomaly ? 'primary' : 'secondary'}
                    hasTabularNumbers
                  >
                    %{cell.rate}
                  </Text>
                </HStack>
                {isAnomaly && (
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    +{cell.delta}p
                  </Text>
                )}
              </VStack>
            </Button>
          );
        },
      })),
    ],
    [onOpenDiagnosis],
  );

  return (
    <VStack gap={6}>
      {/* Clean Page Title + Aligned Filter Bar */}
      <VStack gap={4}>
        <HStack justify="between" align="center" wrap="wrap" gap={3}>
          <VStack gap={0.5}>
            <Heading level={2}>Genel Bakış</Heading>
            <Text color="secondary">
              3 şubenin sipariş platformlarındaki güncel müşteri geri bildirim
              özeti.
            </Text>
          </VStack>
          <Button
            variant="primary"
            size="sm"
            label="Öncelikli Sorunları İncele"
            endContent={<Icon icon={ArrowRightIcon} size="xsm" />}
            onClick={onGoToDiagnosis}
          />
        </HStack>

        <HStack gap={3} wrap="wrap" align="center" justify="between">
          <Selector
            label="Şube seçimi"
            isLabelHidden
            size="sm"
            width={240}
            options={branchOptions}
            value={branchFilter}
            onChange={(v) => onBranchFilterChange(v ?? 'all')}
          />

          <SegmentedControl
            label="Sipariş platformu"
            size="sm"
            value={platformFilter}
            onChange={(v) => onPlatformFilterChange(v as 'all' | PlatformId)}
          >
            <SegmentedControlItem value="all" label="Tümü" />
            <SegmentedControlItem value="yemeksepeti" label="Yemeksepeti" />
            <SegmentedControlItem value="trendyol" label="Trendyol" />
            <SegmentedControlItem value="migros" label="Migros" />
          </SegmentedControl>
        </HStack>
      </VStack>

      {/* 4 Clean Executive KPI Cards */}
      <Grid columns={{ minWidth: 200, max: 4 }} gap={4}>
        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Toplam Yorum
            </Text>
            <Heading level={2}>{kpis.n}</Heading>
            <Text type="supporting" color="secondary">
              {platformFilter === 'all'
                ? '3 platform toplamı'
                : PLATFORM_LABELS[platformFilter]}
            </Text>
          </VStack>
        </Card>

        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Ortalama Puan
            </Text>
            <Heading level={2}>{kpis.avgRating} / 5</Heading>
            <Text type="supporting" color="secondary">
              Seçili şube ve kanal ortalaması
            </Text>
          </VStack>
        </Card>

        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Öncelikli Şube Sorunu
            </Text>
            <HStack gap={1.5} align="center">
              <StatusDot
                variant={anomalyCount > 0 ? 'error' : 'success'}
                label="Öncelikli sorun"
              />
              <Heading level={2}>{anomalyCount}</Heading>
            </HStack>
            <Text type="supporting" color="secondary">
              Bölge ortalamasından kötü (+4p↑)
            </Text>
          </VStack>
        </Card>

        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Acil Müşteri Şikâyeti
            </Text>
            <Heading level={2}>{kpis.highSev}</Heading>
            <Text type="supporting" color="secondary">
              Hijyen / kayıp sipariş (CRM)
            </Text>
          </VStack>
        </Card>
      </Grid>

      {/* 2 Side-by-Side Executive Charts */}
      <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
        <Card padding={5}>
          <VStack gap={4}>
            <VStack gap={0.5}>
              <Heading level={4}>En Çok Şikâyet Edilen Konular</Heading>
              <Text type="supporting" color="secondary">
                Seçili kapsamdaki olumsuz yorumların konulara göre dağılımı.
              </Text>
            </VStack>
            <VStack width="100%" height={230}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBarData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="var(--color-border)"
                  />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={112}
                    tick={{ fontSize: 12, fill: 'var(--color-text-primary)' }}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} şikâyet`, 'Sayı']}
                    contentStyle={{
                      backgroundColor: 'var(--color-background-card)',
                      borderColor: 'var(--color-border)',
                      borderRadius: 'var(--radius-element)',
                    }}
                  />
                  <Bar
                    dataKey="sikayet"
                    fill="var(--color-data-categorical-blue)"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </VStack>
          </VStack>
        </Card>

        <Card padding={5}>
          <VStack gap={4}>
            <VStack gap={0.5}>
              <Heading level={4}>Şube ve Platforma Göre Puanlar</Heading>
              <Text type="supporting" color="secondary">
                Aynı şubenin farklı platformlardaki ortalama yıldız puanı (5
                üzerinden).
              </Text>
            </VStack>
            <VStack width="100%" height={230}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={platformRatingData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--color-border)"
                  />
                  <XAxis
                    dataKey="sube"
                    tick={{ fontSize: 12, fill: 'var(--color-text-primary)' }}
                  />
                  <YAxis
                    domain={[0, 5]}
                    tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} ★`, 'Ort. Puan']}
                    contentStyle={{
                      backgroundColor: 'var(--color-background-card)',
                      borderColor: 'var(--color-border)',
                      borderRadius: 'var(--radius-element)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="Yemeksepeti"
                    fill="var(--color-data-categorical-red)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Trendyol"
                    fill="var(--color-data-categorical-orange)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Migros"
                    fill="var(--color-data-categorical-teal)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </VStack>
          </VStack>
        </Card>
      </Grid>

      {/* Branch x Topic Comparison Table */}
      <Card padding={5}>
        <VStack gap={4}>
          <HStack justify="between" align="end" wrap="wrap" gap={2}>
            <VStack gap={0.5}>
              <Heading level={4}>Şube × Konu Karşılaştırma Tablosu</Heading>
              <Text type="supporting" color="secondary">
                Bir şubenin yorumlarının yüzde kaçında o şikâyet geçiyor?
                Detay ve çözüm önerisi için herhangi bir hücreye tıklayın.
              </Text>
            </VStack>
            <HStack gap={3} wrap="wrap">
              <HStack gap={1} align="center">
                <StatusDot variant="error" label="Ortalamadan kötü" />
                <Text type="supporting" color="secondary">
                  Ortalamadan kötü (+4p↑)
                </Text>
              </HStack>
              <HStack gap={1} align="center">
                <StatusDot variant="accent" label="3 şubede ortak yüksek" />
                <Text type="supporting" color="secondary">
                  3 şubede ortak yüksek
                </Text>
              </HStack>
            </HStack>
          </HStack>

          <VStack isScrollable width="100%">
            <Table
              data={heatmapRows}
              columns={heatmapColumns}
              idKey="row_id"
              density="balanced"
              dividers="rows"
              hasHover
            />
          </VStack>
        </VStack>
      </Card>

      {/* Monthly Trend Line Chart */}
      <Card padding={5}>
        <VStack gap={4}>
          <VStack gap={0.5}>
            <Heading level={4}>Aylık Olumsuz Yorum Trendi (Nis–Kas 2026)</Heading>
            <Text type="supporting" color="secondary">
              Son 8 ayda şubelerin olumsuz yorum oranlarının seyri.
            </Text>
          </VStack>

          <VStack width="100%" height={240}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trendData}
                margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-border)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }}
                />
                <Tooltip
                  formatter={(val) => [`%${val}`, 'Olumsuz Oran']}
                  contentStyle={{
                    backgroundColor: 'var(--color-background-card)',
                    borderColor: 'var(--color-border)',
                    borderRadius: 'var(--radius-element)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine
                  y={regionMonthlyBaseline}
                  stroke="var(--color-text-secondary)"
                  strokeDasharray="4 4"
                  label={{
                    value: `Bölge Ort. %${regionMonthlyBaseline}`,
                    position: 'insideBottomRight',
                    fill: 'var(--color-text-secondary)',
                    fontSize: 11,
                  }}
                />
                {bundle.branches.map((b, idx) =>
                  branchFilter === 'all' || branchFilter === b.branch_name ? (
                    <Line
                      key={b.branch_name}
                      type="monotone"
                      dataKey={b.short_name}
                      stroke={BRANCH_COLORS[idx % BRANCH_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  ) : null,
                )}
              </LineChart>
            </ResponsiveContainer>
          </VStack>
        </VStack>
      </Card>
    </VStack>
  );
}
