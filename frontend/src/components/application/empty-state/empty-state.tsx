import type { ComponentPropsWithRef, FC, ReactNode } from "react";
import { SearchLg } from "@untitledui/icons";
import { FeaturedIcon } from "@/components/foundations/featured-icon/featured-icon";
import { cx } from "@/utils/cx";

interface EmptyStateProps extends ComponentPropsWithRef<"div"> {
    icon?: FC<{ className?: string }>;
    title: string;
    description?: string;
    action?: ReactNode;
    size?: "sm" | "md" | "lg";
}

/** Clean Untitled UI empty state built on FeaturedIcon. */
export const EmptyState = ({
    icon = SearchLg,
    title,
    description,
    action,
    size = "md",
    className,
    ...props
}: EmptyStateProps) => (
    <div
        {...props}
        className={cx(
            "mx-auto flex w-full max-w-md flex-col items-center justify-center text-center",
            size === "sm" ? "py-8" : size === "lg" ? "py-16" : "py-12",
            className,
        )}
    >
        <FeaturedIcon icon={icon} color="gray" theme="modern" size={size === "sm" ? "md" : "lg"} />
        <h3 className={cx("mt-4 font-semibold text-primary", size === "sm" ? "text-sm" : "text-md")}>
            {title}
        </h3>
        {description && <p className="mt-1 text-sm text-tertiary">{description}</p>}
        {action && <div className="mt-5 flex items-center gap-2.5">{action}</div>}
    </div>
);
