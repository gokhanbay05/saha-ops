import React, { useEffect, useState } from "react";
import { ArrowRight, Save01 } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { useToast } from "@/context/ToastContext";
import type { AnalyticsRules } from "@/types/api";
import { Button } from "@/components/base/buttons/button";
import { Badge } from "@/components/base/badges/badges";
import { Input } from "@/components/base/input/input";
import { InfoHelp } from "@/components/domain";

export interface RulesSettingsSectionProps {
  onOpenAuditHistory: () => void;
}

type RuleNumericKey =
  | "anomaly_delta_pp"
  | "chronic_threshold_pct"
  | "consistency_min_months"
  | "single_channel_gap_pp"
  | "min_reviews_for_trend";

interface RuleFieldMeta {
  key: RuleNumericKey;
  label: string;
  unit: string;
  description: string;
  hint: string;
  min: number;
  max: number;
}

const RULE_FIELDS: RuleFieldMeta[] = [
  {
    key: "anomaly_delta_pp",
    label: "Bölge Üstü Anomali Eşiği",
    unit: "+puan",
    description:
      "Bir şubenin şikâyet oranı bölge ortalamasını bu puan kadar aştığında kırmızı anomali bayrağı yanar.",
    hint: "Aralık: 1 – 25 puan",
    min: 1,
    max: 25,
  },
  {
    key: "chronic_threshold_pct",
    label: "Bölge Geneli Kronik Eşiği",
    unit: "%",
    description:
      "Bölge ortalaması bu yüzdenin üzerindeyse sorun tek şubeye değil tüm bölgeye özgü kronik kabul edilir.",
    hint: "Aralık: %5 – %80",
    min: 5,
    max: 80,
  },
  {
    key: "consistency_min_months",
    label: "Tutarlılık Süreklilik Eşiği",
    unit: "ardışık ay",
    description:
      "Sorunun geçici değil sistemik sayılması için en az kaç ardışık ayda tekrarlaması gerektiği.",
    hint: "Aralık: 1 – 6 ay",
    min: 1,
    max: 6,
  },
  {
    key: "single_channel_gap_pp",
    label: "Tekil Platform Fark Eşiği",
    unit: "+puan",
    description:
      "Bir platformun diğer platformlar ortalamasından ne kadar yüksek olduğunda tek platform kaynaklı sayılacağı.",
    hint: "Aralık: 5 – 45 puan",
    min: 5,
    max: 45,
  },
  {
    key: "min_reviews_for_trend",
    label: "Düşük Örneklem Uyarı Eşiği",
    unit: "min. yorum (n)",
    description:
      "Bu sayının altındaki ay veya platform noktaları grafiklerde içi boş nokta ve Wilson %95 güven aralığıyla işaretlenir.",
    hint: "Aralık: 1 – 30 yorum",
    min: 1,
    max: 30,
  },
];

/**
 * Threshold configuration panel for anomaly detection and Kelley root-cause rules.
 * Clean Untitled UI settings rows with instant live recalculation across all dashboards.
 */
export function RulesSettingsSection({ onOpenAuditHistory }: RulesSettingsSectionProps) {
  const { toast } = useToast();
  const [rules, setRules] = useState<AnalyticsRules | null>(null);
  const [drafts, setDrafts] = useState<Record<RuleNumericKey, string>>({
    anomaly_delta_pp: "",
    chronic_threshold_pct: "",
    consistency_min_months: "",
    single_channel_gap_pp: "",
    min_reviews_for_trend: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<AnalyticsRules>("/api/analyst/rules")
      .then((res) => {
        setRules(res);
        setDrafts({
          anomaly_delta_pp: String(res.anomaly_delta_pp),
          chronic_threshold_pct: String(res.chronic_threshold_pct),
          consistency_min_months: String(res.consistency_min_months),
          single_channel_gap_pp: String(res.single_channel_gap_pp),
          min_reviews_for_trend: String(res.min_reviews_for_trend),
        });
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!rules) return;

    for (const field of RULE_FIELDS) {
      const val = Number(drafts[field.key]);
      if (!Number.isFinite(val) || val < field.min || val > field.max) {
        toast.error(`${field.label} için geçerli bir değer girin (${field.min} – ${field.max}).`);
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await apiRequest<AnalyticsRules>("/api/analyst/rules", {
        method: "PUT",
        body: JSON.stringify({
          anomaly_delta_pp: Number(drafts.anomaly_delta_pp),
          chronic_threshold_pct: Number(drafts.chronic_threshold_pct),
          consistency_min_months: Number(drafts.consistency_min_months),
          single_channel_gap_pp: Number(drafts.single_channel_gap_pp),
          min_reviews_for_trend: Number(drafts.min_reviews_for_trend),
        }),
      });
      setRules(updated);
      setDrafts({
        anomaly_delta_pp: String(updated.anomaly_delta_pp),
        chronic_threshold_pct: String(updated.chronic_threshold_pct),
        consistency_min_months: String(updated.consistency_min_months),
        single_channel_gap_pp: String(updated.single_channel_gap_pp),
        min_reviews_for_trend: String(updated.min_reviews_for_trend),
      });
      toast.success("Kurallar kaydedildi. Tüm bölge grafikleri ve anomali bayrakları güncellendi.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kurallar kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section data-tour="sys-rules" className="max-w-3xl border-t border-secondary">

      {!rules ? (
        <div className="px-6 py-12 text-center text-sm text-tertiary">
          Kural parametreleri yükleniyor...
        </div>
      ) : (
        <form onSubmit={handleSave}>
          <div className="divide-y divide-secondary">
            {RULE_FIELDS.map((field) => (
              <div
                key={field.key}
                className="grid grid-cols-1 gap-4 py-5 md:grid-cols-[1fr_210px] md:items-center md:gap-8"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-primary">{field.label}</span>
                    <Badge type="modern" color="gray" size="sm">
                      {field.unit}
                    </Badge>
                  </div>
                  <p className="text-sm leading-relaxed text-tertiary">{field.description}</p>
                </div>

                <div>
                  <Input
                    type="number"
                    size="sm"
                    hint={field.hint}
                    aria-label={field.label}
                    value={drafts[field.key]}
                    onChange={(val) => setDrafts((prev) => ({ ...prev, [field.key]: val }))}
                    inputClassName="font-semibold tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-secondary pt-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-tertiary">
              <span>
                Son güncelleme:{" "}
                <strong className="font-semibold text-primary">
                  {rules.updated_by || "Sistem"}
                </strong>
              </span>
              <span className="text-quaternary">·</span>
              <Button
                color="link-color"
                size="sm"
                iconTrailing={ArrowRight}
                onPress={onOpenAuditHistory}
              >
                Geçmişi gör
              </Button>
            </div>

            <Button
              type="submit"
              color="primary"
              size="sm"
              isLoading={saving}
              showTextWhileLoading
              iconLeading={Save01}
            >
              {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
