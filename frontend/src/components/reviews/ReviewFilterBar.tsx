import { FilterLines, SearchLg, XClose } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SearchableSelect, type SearchableOption } from "@/components/domain";

export interface ReviewFilterOptions {
  categories: { key: string; label: string; short: string }[];
  sub_issues: { value: string; count: number }[];
  products: { value: string; count: number }[];
  platforms: { key: string; label: string }[];
}

export interface ReviewFilterValues {
  search: string;
  category: string;
  subIssue: string;
  product: string;
  platform: string;
  sentiment: string;
  branchId?: string;
  verified?: string;
}

interface ReviewFilterBarProps {
  values: ReviewFilterValues;
  onChange: (patch: Partial<ReviewFilterValues>) => void;
  onReset: () => void;
  options: ReviewFilterOptions;
  branches?: { id: number; short_name: string }[];
  showBranchFilter?: boolean;
  showVerifiedFilter?: boolean;
  hideCategoryFilter?: boolean;
  hideProductFilter?: boolean;
}

const DEFAULT_CATEGORIES = [
  { key: "Siparis_Dogrulugu_Eksik", label: "Sipariş Doğruluğu & Eksik Ürün", short: "Sipariş / Eksik" },
  { key: "Sicaklik_Tazelik_Paketleme", label: "Sıcaklık, Tazelik & Paketleme", short: "Sıcaklık / Paket" },
  { key: "Teslimat_Hizi_Kurye", label: "Teslimat Hızı & Kurye", short: "Hız / Kurye" },
  { key: "Urun_Lezzet_Hijyen", label: "Ürün Lezzeti & Hijyen", short: "Lezzet / Hijyen" },
  { key: "Fiyat_Porsiyon_Deger", label: "Fiyat, Porsiyon & Değer", short: "Fiyat / Porsiyon" },
  { key: "Platform_Destek_Iade", label: "Platform, Destek & İade", short: "Platform / İade" },
];

const DEFAULT_PLATFORMS = [
  { key: "yemeksepeti", label: "Yemeksepeti" },
  { key: "trendyol_yemek", label: "Trendyol Yemek" },
  { key: "migros_yemek", label: "Migros Yemek" },
];

/**
 * Canonical Untitled UI review filter bar shared across Branch Analysis, My Branch, and ABSA Verification.
 */
export function ReviewFilterBar({
  values,
  onChange,
  onReset,
  options,
  branches,
  showBranchFilter = false,
  showVerifiedFilter = false,
  hideCategoryFilter = false,
  hideProductFilter = false,
}: ReviewFilterBarProps) {
  const categories = options.categories.length > 0 ? options.categories : DEFAULT_CATEGORIES;
  const platforms = options.platforms.length > 0 ? options.platforms : DEFAULT_PLATFORMS;

  const categoryOpts: SearchableOption[] = [
    { value: "ALL", label: "Tüm Sorunlar" },
    ...categories.map((c) => ({ value: c.key, label: c.label })),
  ];
  const subIssueOpts: SearchableOption[] = [
    { value: "", label: "Tüm Alt-Sorunlar" },
    ...options.sub_issues.map((s) => ({ value: s.value, label: s.value, badge: s.count })),
  ];
  const productOpts: SearchableOption[] = [
    { value: "", label: "Tüm Ürünler" },
    ...options.products.map((p) => ({ value: p.value, label: p.value, badge: p.count })),
  ];
  const platformOpts: SearchableOption[] = [
    { value: "all", label: "Tüm Kanallar" },
    ...platforms.map((p) => ({ value: p.key, label: p.label })),
  ];
  const sentimentOpts: SearchableOption[] = [
    { value: "all", label: "Tüm Duygular" },
    { value: "negative", label: "Olumsuz" },
    { value: "neutral", label: "Nötr" },
    { value: "positive", label: "Olumlu" },
  ];
  const branchOpts: SearchableOption[] = [
    { value: "", label: "Tüm Şubeler" },
    ...(branches ?? []).map((b) => ({ value: String(b.id), label: b.short_name })),
  ];
  const verifiedOpts: SearchableOption[] = [
    { value: "all", label: "Tüm Durumlar" },
    { value: "verified", label: "Doğrulanmış" },
    { value: "unverified", label: "Doğrulanmamış" },
  ];

  const hasActiveFilter = Boolean(
    values.search.trim() ||
      (!hideCategoryFilter && values.category && values.category !== "ALL") ||
      values.subIssue ||
      (!hideProductFilter && values.product) ||
      (values.platform && values.platform !== "all") ||
      (values.sentiment && values.sentiment !== "all") ||
      (showBranchFilter && values.branchId) ||
      (showVerifiedFilter && values.verified && values.verified !== "all"),
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-[200px] flex-1 sm:max-w-[240px]">
        <Input
          size="sm"
          icon={SearchLg}
          value={values.search}
          onChange={(val) => onChange({ search: val })}
          placeholder="Yorum metninde ara..."
        />
      </div>

      <span className="hidden items-center text-fg-quaternary sm:inline-flex" aria-hidden="true">
        <FilterLines className="size-4" />
      </span>

      {showBranchFilter && (
        <SearchableSelect
          size="sm"
          value={values.branchId ?? ""}
          onChange={(v) => onChange({ branchId: v })}
          options={branchOpts}
          placeholder="Tüm Şubeler"
          searchPlaceholder="Şube ara..."
          className="w-[155px]"
        />
      )}

      {!hideCategoryFilter && (
        <SearchableSelect
          size="sm"
          value={values.category || "ALL"}
          onChange={(v) => onChange({ category: v })}
          options={categoryOpts}
          placeholder="Tüm Sorunlar"
          searchPlaceholder="Sorun kategorisi ara..."
          className="w-[185px]"
          dropdownMinWidth={240}
        />
      )}

      <SearchableSelect
        size="sm"
        value={values.subIssue}
        onChange={(v) => onChange({ subIssue: v })}
        options={subIssueOpts}
        placeholder="Tüm Alt-Sorunlar"
        searchPlaceholder="Alt-sorun ara..."
        className="w-[165px]"
        dropdownMinWidth={220}
      />

      {!hideProductFilter && (
        <SearchableSelect
          size="sm"
          value={values.product}
          onChange={(v) => onChange({ product: v })}
          options={productOpts}
          placeholder="Tüm Ürünler"
          searchPlaceholder="Ürün ara..."
          className="w-[150px]"
          dropdownMinWidth={200}
        />
      )}

      <SearchableSelect
        size="sm"
        value={values.platform || "all"}
        onChange={(v) => onChange({ platform: v })}
        options={platformOpts}
        placeholder="Tüm Kanallar"
        searchPlaceholder="Kanal ara..."
        className="w-[140px]"
      />

      <SearchableSelect
        size="sm"
        value={values.sentiment || "all"}
        onChange={(v) => onChange({ sentiment: v })}
        options={sentimentOpts}
        placeholder="Tüm Duygular"
        searchPlaceholder="Duygu ara..."
        className="w-[130px]"
      />

      {showVerifiedFilter && (
        <SearchableSelect
          size="sm"
          value={values.verified || "all"}
          onChange={(v) => onChange({ verified: v })}
          options={verifiedOpts}
          placeholder="Tüm Durumlar"
          searchPlaceholder="Durum ara..."
          className="w-[140px]"
        />
      )}

      {hasActiveFilter && (
        <Button color="tertiary" size="sm" iconLeading={XClose} onPress={onReset}>
          Temizle
        </Button>
      )}
    </div>
  );
}
