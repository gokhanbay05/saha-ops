import { useRef, useState } from "react";
import { AlertCircle, CheckCircle, Download01, File02, UploadCloud01, XClose } from "@untitledui/icons";
import { API_BASE, apiRequest, getStoredToken } from "@/api/client";
import { useToast } from "@/context/ToastContext";
import type { CsvImportResponse } from "@/types/api";
import { cx } from "@/utils/cx";
import { Button } from "@/components/base/buttons/button";
import { AppModal } from "@/components/domain";

type ImportType = "reviews" | "metrics";

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const formatSize = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / (1024 * 1024)).toFixed(2)} MB`);

export function CsvImportModal({ open, onClose, onImported }: CsvImportModalProps) {
  const { toast } = useToast();
  const [importType, setImportType] = useState<ImportType>("reviews");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<CsvImportResponse | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function selectType(next: ImportType) {
    if (next === importType) return;
    setImportType(next);
    setFile(null);
    setResult(null);
  }

  function handlePickFile(picked: File | undefined) {
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".csv") && picked.type !== "text/csv") {
      return toast.error("Lütfen yalnızca .csv uzantılı bir dosya seçin.");
    }
    if (picked.size > MAX_CSV_BYTES) return toast.error("CSV dosyası en fazla 2 MB olabilir.");
    setFile(picked);
    setResult(null);
  }

  async function handleDownloadTemplate() {
    setDownloading(true);
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_BASE}/api/ingestion/csv-template?import_type=${importType}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error("Örnek CSV indirilemedi.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = importType === "metrics" ? "ornek_operasyon.csv" : "ornek_yorumlar.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Örnek CSV indirilemedi.");
    } finally {
      setDownloading(false);
    }
  }

  async function handleSubmit() {
    if (!file) return;
    setUploading(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("import_type", importType);
      const res = await apiRequest<CsvImportResponse>("/api/ingestion/import-csv", { method: "POST", body: formData });
      setResult(res);
      toast.success(res.message);
      onImported();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV içe aktarma başarısız.");
    } finally {
      setUploading(false);
    }
  }

  function handleClose() {
    if (uploading) return;
    setResult(null);
    setFile(null);
    onClose();
  }

  return (
    <AppModal
      open={open}
      onClose={handleClose}
      size="md"
      title="Geçmiş Veri İçe Aktar (CSV)"
      subtitle="Geçmiş müşteri yorumlarını veya aylık operasyon verilerini çalışma alanınıza yükleyin."
      footer={
        <>
          <Button color="secondary" size="sm" isDisabled={uploading} onPress={handleClose}>Kapat</Button>
          <Button color="primary" size="sm" iconLeading={UploadCloud01} isDisabled={!file} isLoading={uploading} showTextWhileLoading onPress={() => void handleSubmit()}>
            {uploading ? "İçe Aktarılıyor..." : "CSV İçe Aktar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-secondary_subtle p-1 ring-1 ring-secondary">
          {([
            { id: "reviews", label: "Geçmiş Müşteri Yorumları (CSV)" },
            { id: "metrics", label: "Aylık Operasyon Verileri (CSV)" },
          ] as const).map((tab) => (
            <button key={tab.id} type="button" disabled={uploading} onClick={() => selectType(tab.id)} className={cx("cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition", importType === tab.id ? "bg-primary text-primary shadow-xs ring-1 ring-secondary" : "text-tertiary hover:text-primary")}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 rounded-xl bg-secondary_subtle px-4 py-3 ring-1 ring-secondary sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-primary">Beklenen Sütunlar</div>
            <code className="block font-mono text-[11px] text-secondary">
              {importType === "reviews"
                ? "branch_code, platform, review_date, rating, text"
                : "branch_code, month_key, staff_count, daily_orders, avg_prep_minutes"}
            </code>
            <p className="text-tertiary">
              {importType === "reviews"
                ? "Etiket sütunları boşsa Gemini ABSA otomatik sınıflandırır."
                : "Ay değeri YYYY-AA biçiminde olmalıdır (ör. 2026-11)."}
            </p>
          </div>
          <Button color="secondary" size="xs" iconLeading={Download01} isLoading={downloading} onPress={() => void handleDownloadTemplate()} className="shrink-0">
            Örnek CSV İndir
          </Button>
        </div>

        <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { handlePickFile(e.target.files?.[0]); e.target.value = ""; }} />
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handlePickFile(e.dataTransfer.files?.[0]); }}
          className={cx(
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-6 text-center transition",
            dragging ? "border-brand bg-secondary_subtle" : "border-primary bg-primary hover:bg-primary_hover",
          )}
        >
          {file ? (
            <div className="flex w-full items-center justify-between gap-3 rounded-lg bg-secondary_subtle px-3.5 py-2.5 text-left ring-1 ring-secondary">
              <div className="flex min-w-0 items-center gap-2.5">
                <File02 className="size-4 shrink-0 text-fg-quaternary" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-primary">{file.name}</div>
                  <div className="text-xs text-tertiary">{formatSize(file.size)}</div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Seçimi temizle"
                onClick={(e) => { e.stopPropagation(); setFile(null); setResult(null); }}
                className="cursor-pointer rounded-md p-1 text-tertiary hover:bg-primary hover:text-primary"
              >
                <XClose className="size-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex size-10 items-center justify-center rounded-xl bg-secondary_subtle text-fg-quaternary ring-1 ring-secondary">
                <UploadCloud01 className="size-5" />
              </div>
              <p className="mt-2.5 text-sm font-medium text-primary">CSV dosyasını sürükleyip bırakın veya seçin</p>
              <p className="mt-0.5 text-xs text-tertiary">UTF-8 .csv formatı · Maksimum 2 MB</p>
            </>
          )}
        </div>

        {result && (
          <div className="space-y-2 rounded-xl bg-secondary_subtle p-3.5 text-xs ring-1 ring-secondary">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <CheckCircle className="size-4 shrink-0 text-fg-success-primary" />
              <span>
                {result.imported_count} kayıt içe aktarıldı
                {result.skipped_count > 0 ? ` · ${result.skipped_count} satır atlandı` : ""}
              </span>
            </div>
            {result.errors.length > 0 && (
              <ul className="space-y-1 pl-6 text-tertiary">
                {result.errors.slice(0, 3).map((warn, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-fg-warning-primary" />
                    <span>{warn}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </AppModal>
  );
}
