import type { ReactNode } from "react";
import NumberFlow from "@number-flow/react";
import { cx } from "@/utils/cx";
import { InfoHelp } from "./info-help";

interface MetricCardProps {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  count?: number;
  badge?: ReactNode;
  subtitle?: ReactNode;
  tooltip?: string;
  tone?: "default" | "error" | "warning" | "success";
  onClick?: () => void;
  className?: string;
}

const VALUE_TONES = {
  default: "text-primary",
  error: "text-error-primary",
  warning: "text-warning-primary",
  success: "text-success-primary",
};

/**
 * Airy Untitled UI metric tile: subtle hairline border, generous whitespace,
 * bold tabular metric on the left and a single clean badge on the right.
 */
export function MetricCard({
  label,
  value,
  prefix,
  suffix,
  decimals = 0,
  count,
  badge,
  subtitle,
  tooltip,
  tone = "default",
  onClick,
  className,
}: MetricCardProps) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cx(
        "flex flex-col justify-between rounded-2xl bg-primary px-5 py-4.5 text-left ring-1 ring-secondary transition duration-150",
        onClick && "cursor-pointer hover:bg-secondary_subtle hover:ring-primary",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-tertiary">
          <span>{label}</span>
          {tooltip && <InfoHelp text={tooltip} />}
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span
            className={cx(
              "text-[28px] leading-none font-semibold tracking-[-0.03em]",
              VALUE_TONES[tone],
            )}
          >
            {prefix}
            <NumberFlow
              value={value}
              format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals }}
            />
            {suffix}
          </span>
          {count !== undefined && (
            <span className="text-xs font-medium text-quaternary">
              ({count.toLocaleString("tr-TR")})
            </span>
          )}
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>

      {subtitle && <div className="mt-2.5 text-xs text-tertiary">{subtitle}</div>}
    </Tag>
  );
}
