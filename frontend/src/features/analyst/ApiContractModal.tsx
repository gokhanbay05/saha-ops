import { useState } from "react";
import { Check, Code02, Copy01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { AppModal } from "@/components/domain";
import { useToast } from "@/context/ToastContext";
import { cx } from "@/utils/cx";

interface ApiContractModalProps {
  open: boolean;
  onClose: () => void;
}

const REVIEWS_JSON = `{
  "items": [
    {
      "external_id": "TY-2026-99412",
      "branch_code": "BK-CEBECI",
      "platform": "trendyol",
      "review_date": "2026-12-27",
      "month_key": "2026-12",
      "rating": 2.0,
      "text": "Patates soğuk geldi, sarımsaklı mayonez unutulmuş."
    }
  ]
}`;

const POS_JSON = `{
  "month_key": "2026-12",
  "items": [
    {
      "branch_code": "BK-CEBECI",
      "staff_count": 14,
      "daily_orders": 385,
      "avg_prep_minutes": 15.2
    }
  ]
}`;

/**
 * Clean reference modal explaining the canonical REST JSON contract expected
 * by the polling ingestion worker for both review feeds and POS/KDS telemetry.
 */
export function ApiContractModal({ open, onClose }: ApiContractModalProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"reviews" | "pos">("reviews");
  const [copied, setCopied] = useState(false);

  const sampleJson = tab === "reviews" ? REVIEWS_JSON : POS_JSON;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(sampleJson);
      setCopied(true);
      toast.success("Örnek JSON panoya kopyalandı.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Panoya kopyalanamadı.");
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="md"
      title="API Bağlantı Formatı"
      subtitle="Sistemin periyodik olarak okuduğu standart REST GET JSON yanıt yapısı."
      footer={
        <Button color="primary" size="md" onPress={onClose}>
          Anladım
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Source Type Switcher */}
        <div className="inline-flex rounded-lg bg-secondary p-1 ring-1 ring-secondary">
          <button
            type="button"
            onClick={() => setTab("reviews")}
            className={cx(
              "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition",
              tab === "reviews"
                ? "bg-primary text-primary shadow-2xs ring-1 ring-black/[0.06] dark:ring-white/[0.1]"
                : "text-tertiary hover:text-primary",
            )}
          >
            Yorum API'si
          </button>
          <button
            type="button"
            onClick={() => setTab("pos")}
            className={cx(
              "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition",
              tab === "pos"
                ? "bg-primary text-primary shadow-2xs ring-1 ring-black/[0.06] dark:ring-white/[0.1]"
                : "text-tertiary hover:text-primary",
            )}
          >
            POS / KDS Telemetrisi
          </button>
        </div>

        {/* Request Spec */}
        <div className="space-y-1.5 rounded-xl bg-secondary_subtle p-3.5 text-xs ring-1 ring-secondary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-medium text-primary">
              {tab === "reviews" ? "GET <endpoint_url>?limit=<paket_boyutu>" : "GET <endpoint_url>"}
            </span>
            <span className="text-[11px] text-tertiary">Header: X-API-Key (opsiyonel)</span>
          </div>
          <p className="leading-relaxed text-tertiary">
            API Anahtarı girilirse istek başlığına <code className="font-mono text-secondary">X-API-Key</code>{" "}
            eklenir; boş bırakılırsa anahtarsız istek gönderilir.
          </p>
        </div>

        {/* JSON Payload Sample + Copy Button */}
        <div className="overflow-hidden rounded-xl border border-secondary bg-secondary_subtle/60">
          <div className="flex items-center justify-between border-b border-secondary px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
              <Code02 className="size-3.5 text-tertiary" />
              Beklenen JSON Yanıtı
            </span>
            <Button
              color="tertiary"
              size="xs"
              iconLeading={copied ? Check : Copy01}
              onPress={() => void handleCopy()}
            >
              {copied ? "Kopyalandı" : "Kopyala"}
            </Button>
          </div>
          <pre className="overflow-x-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-primary">
            {sampleJson}
          </pre>
        </div>

        {/* Field Notes */}
        <ul className="space-y-1.5 text-xs leading-relaxed text-tertiary">
          {tab === "reviews" ? (
            <>
              <li>
                <strong className="font-medium text-primary">external_id:</strong> Tekil yorum kimliği — aynı yorumun ikinci kez işlenmesini engeller.
              </li>
              <li>
                <strong className="font-medium text-primary">branch_code:</strong> Organizasyon ekranındaki şube kodu ile eşleşir.
              </li>
              <li>
                <strong className="font-medium text-primary">text:</strong> Müşteri yorum metni; yapay zekâ kategori, alt-sorun ve duyguyu otomatik çıkarır.
              </li>
            </>
          ) : (
            <>
              <li>
                <strong className="font-medium text-primary">month_key:</strong> İlgili dönem (<code className="font-mono">YYYY-AA</code>). Aynı şube ve dönem kaydı varsa güncellenir.
              </li>
              <li>
                <strong className="font-medium text-primary">branch_code:</strong> Organizasyon ekranındaki şube kodu ile eşleşir.
              </li>
              <li>
                <strong className="font-medium text-primary">staff_count / daily_orders / avg_prep_minutes:</strong> Vardiya kadrosu, günlük sipariş ve ortalama hazırlık süresi (dk).
              </li>
            </>
          )}
        </ul>
      </div>
    </AppModal>
  );
}
