import { AlertCircle, Zap } from "@untitledui/icons";
import type { DataSourceConnector } from "@/types/api";
import { cx } from "@/utils/cx";
import { BadgeWithDot } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Toggle } from "@/components/base/toggle/toggle";
import { SearchableSelect, type SearchableOption } from "@/components/domain";

export interface ConnectorDraft {
  endpoint_url: string;
  api_key: string;
  poll_interval_sec: string;
  batch_size: string;
}

const POLL_OPTIONS: SearchableOption[] = [
  { value: "15", label: "15 saniye" },
  { value: "20", label: "20 saniye" },
  { value: "30", label: "30 saniye" },
  { value: "60", label: "60 saniye" },
  { value: "300", label: "5 dakika" },
];

const BATCH_OPTIONS: SearchableOption[] = [
  { value: "2", label: "2 yorum / tur" },
  { value: "3", label: "3 yorum / tur" },
  { value: "4", label: "4 yorum / tur" },
  { value: "5", label: "5 yorum / tur" },
];

export interface DataSourceConnectorCardProps {
  connector: DataSourceConnector;
  draft: ConnectorDraft;
  busy: boolean;
  testing: boolean;
  lastSyncedLabel: string;
  onPatchDraft: (patch: Partial<ConnectorDraft>, autoSave?: boolean) => void;
  onCommitDraft: () => void;
  onToggle: (nextActive: boolean) => void;
  onTest: () => void;
}

/**
 * Single-control connector card: fields lock while active and auto-save while paused or
 * immediately when toggled active — eliminating redundant "Save" buttons.
 */
export function DataSourceConnectorCard({
  connector: c,
  draft,
  busy,
  testing,
  lastSyncedLabel,
  onPatchDraft,
  onCommitDraft,
  onToggle,
  onTest,
}: DataSourceConnectorCardProps) {
  const isReviews = c.source_type.startsWith("reviews");
  const fieldsLocked = c.is_active || busy;
  const badgeColor = c.last_status === "error" ? "error" : c.is_active ? "success" : "gray";
  const badgeText =
    c.last_status === "error" ? "Hata" : c.is_active ? "Aktif" : "Duraklatıldı";

  return (
    <article className="flex flex-col justify-between rounded-2xl bg-primary p-5 ring-1 ring-secondary">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-primary">{c.name}</h2>
            <div className="flex items-center gap-2">
              <BadgeWithDot color={badgeColor} type="pill-color" size="sm">
                {badgeText}
              </BadgeWithDot>
              {c.is_active && (
                <span className="text-[11px] text-quaternary">
                  Düzenlemek için duraklatın
                </span>
              )}
            </div>
          </div>
          <Toggle
            size="md"
            aria-label={`${c.name} periyodik akış`}
            isSelected={c.is_active}
            isDisabled={busy}
            onChange={onToggle}
          />
        </div>

        <div className={cx("mt-5 space-y-3.5 transition-opacity", c.is_active && "opacity-75")}>
          <Input
            size="sm"
            label="Endpoint URL"
            isDisabled={fieldsLocked}
            value={draft.endpoint_url}
            onChange={(val) => onPatchDraft({ endpoint_url: val })}
            onBlur={onCommitDraft}
            placeholder="https://..."
          />
          <Input
            size="sm"
            type="password"
            label="API Anahtarı"
            isDisabled={fieldsLocked}
            value={draft.api_key}
            onChange={(val) => onPatchDraft({ api_key: val })}
            onBlur={onCommitDraft}
            inputClassName="pr-9 font-mono"
            placeholder="Anahtar girin..."
          />

          <div className={cx("grid gap-3", isReviews ? "grid-cols-2" : "grid-cols-1")}>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-secondary">Çekim Periyodu</span>
              <SearchableSelect
                size="sm"
                disabled={fieldsLocked}
                value={draft.poll_interval_sec}
                onChange={(val) => onPatchDraft({ poll_interval_sec: val }, true)}
                options={POLL_OPTIONS}
                ariaLabel="Çekim Periyodu"
              />
            </div>
            {isReviews && (
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-secondary">Paket Boyutu</span>
                <SearchableSelect
                  size="sm"
                  disabled={fieldsLocked}
                  value={draft.batch_size}
                  onChange={(val) => onPatchDraft({ batch_size: val }, true)}
                  options={BATCH_OPTIONS}
                  ariaLabel="Paket Boyutu"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-3 border-t border-secondary pt-4">
        {c.last_status === "error" && c.last_error && (
          <div className="flex items-start gap-2 rounded-lg bg-error-primary px-3 py-2 text-xs text-error-primary ring-1 ring-error_subtle">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span className="break-words">{c.last_error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-tertiary tabular-nums">
            Son çekim: <strong className="font-medium text-primary">{lastSyncedLabel}</strong>
            {" · "}
            <strong className="font-medium text-primary">
              {c.total_synced_count.toLocaleString("tr-TR")}
            </strong>{" "}
            kayıt
          </div>

          <Button
            color="secondary"
            size="sm"
            iconLeading={Zap}
            isLoading={testing}
            showTextWhileLoading
            isDisabled={busy}
            onPress={onTest}
          >
            Bağlantıyı Test Et
          </Button>
        </div>
      </div>
    </article>
  );
}
