import {
  AlertCircle,
  AlertOctagon,
  Building07,
  CheckCircle,
  Globe02,
  Link01,
  Package,
  ShieldTick,
} from "@untitledui/icons";
import { BadgeWithIcon } from "@/components/base/badges/badges";
import type { BadgeColors } from "@/components/base/badges/badge-types";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import { getRootCauseDescriptor, getSeverityDescriptor, type BadgeTone } from "@/lib/badges";

function mapToneToUntitledColor(tone: BadgeTone): BadgeColors {
  switch (tone) {
    case "critical":
      return "error";
    case "high":
      return "orange";
    case "warning":
      return "warning";
    case "stable":
      return "success";
    case "brand":
      return "brand";
    default:
      return "gray";
  }
}

/** Global severity badge (Anomali / Bölge Kronik / Normal Bant) built on Untitled UI BadgeWithIcon + Tooltip. */
export function SeverityBadge({
  status,
  compact = false,
  size = "sm",
  className,
}: {
  status?: string | null;
  compact?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const desc = getSeverityDescriptor(status);
  const color = mapToneToUntitledColor(desc.tone);
  const Icon =
    desc.key === "anomaly" ? AlertOctagon : desc.key === "chronic" ? AlertCircle : CheckCircle;

  return (
    <Tooltip title={desc.label} description={desc.rule} delay={200}>
      <TooltipTrigger className="inline-flex cursor-help outline-hidden">
        <BadgeWithIcon iconLeading={Icon} color={color} type="pill-color" size={size} className={className}>
          {compact ? desc.shortLabel : desc.label}
        </BadgeWithIcon>
      </TooltipTrigger>
    </Tooltip>
  );
}

/** Global Kelley root-cause badge covering all 5 backend codes on Untitled UI BadgeWithIcon + Tooltip. */
export function RootCauseBadge({
  code,
  compact = false,
  size = "sm",
  className,
}: {
  code?: string | null;
  compact?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const desc = getRootCauseDescriptor(code);
  const color = mapToneToUntitledColor(desc.tone);
  const Icon =
    desc.key === "ic_sistemik"
      ? Building07
      : desc.key === "tekil_3p_kanal"
        ? Link01
        : desc.key === "merkez_tedarik"
          ? Package
          : desc.key === "bolge_kronik_surec"
            ? Globe02
            : ShieldTick;

  return (
    <Tooltip title={desc.label} description={desc.rule} delay={200}>
      <TooltipTrigger className="inline-flex cursor-help outline-hidden">
        <BadgeWithIcon iconLeading={Icon} color={color} type="modern" size={size} className={className}>
          {compact ? desc.shortLabel : desc.label}
        </BadgeWithIcon>
      </TooltipTrigger>
    </Tooltip>
  );
}
