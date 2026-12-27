import { cx } from "@/utils/cx";

interface BrandMarkProps {
  logoUrl?: string;
  brandName?: string;
  size?: "sm" | "md" | "lg";
  /** Render a clean geometric initial only when collapsed to a narrow icon rail. */
  showMonogram?: boolean;
  className?: string;
}

const IMG_SIZES = {
  sm: "size-6 rounded-md",
  md: "size-7 rounded-lg",
  lg: "size-9 rounded-xl",
};

/**
 * Pure typographic tech brand identity: renders the customer's uploaded logo image when provided,
 * and otherwise keeps the UI clean without boxy icon clutter.
 */
export function BrandMark({
  logoUrl,
  brandName = "saha",
  size = "md",
  showMonogram = false,
  className,
}: BrandMarkProps) {
  if (logoUrl) {
    return (
      <span
        className={cx(
          "inline-flex shrink-0 items-center justify-center overflow-hidden bg-primary shadow-xs ring-1 ring-secondary",
          IMG_SIZES[size],
          className,
        )}
      >
        <img src={logoUrl} alt={brandName} className="size-full object-contain p-0.5" />
      </span>
    );
  }

  if (!showMonogram) return null;

  const initial = (brandName.trim()[0] || "s").toLocaleLowerCase("tr-TR");
  return (
    <span
      aria-hidden="true"
      className={cx(
        "font-display inline-flex shrink-0 items-center justify-center text-[20px] leading-none font-bold tracking-[-0.05em] text-primary select-none",
        className,
      )}
    >
      {initial}
    </span>
  );
}

interface BrandWordmarkProps {
  brandName?: string;
  logoUrl?: string;
  className?: string;
}

/** Crisp geometric sans-serif tech wordmark for `saha` (or white-label custom brand). */
export function BrandWordmark({
  brandName = "saha",
  logoUrl,
  className,
}: BrandWordmarkProps) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 select-none", className)}>
      {logoUrl && <BrandMark logoUrl={logoUrl} brandName={brandName} size="sm" />}
      <span className="font-display text-[21px] leading-none font-bold tracking-[-0.045em]">
        {brandName}
      </span>
    </span>
  );
}
