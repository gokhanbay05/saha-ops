import type { ReactNode } from "react";
import { Dialog, Modal, ModalOverlay } from "@/components/application/modals/modal";
import { CloseButton } from "@/components/base/buttons/close-button";
import { cx } from "@/utils/cx";

interface AppModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  stickyHeader?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

const SIZE_MAP = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

/** High-level modal built on real Untitled UI React Aria ModalOverlay / Modal / Dialog. */
export function AppModal({
  open,
  onClose,
  title,
  subtitle,
  stickyHeader,
  size = "md",
  children,
  footer,
  className,
}: AppModalProps) {
  return (
    <ModalOverlay isOpen={open} onOpenChange={(isOpen) => !isOpen && onClose()} isDismissable>
      <Modal className={cx("ring-1 ring-secondary", SIZE_MAP[size], className)}>
        <Dialog className="flex max-h-[85vh] flex-col">
          {title && (
            <div className="flex items-start justify-between gap-4 border-b border-secondary px-6 py-4">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-primary">{title}</h3>
                {subtitle && <p className="mt-0.5 text-sm text-tertiary">{subtitle}</p>}
              </div>
              <CloseButton size="sm" onPress={onClose} label="Kapat" />
            </div>
          )}

          {stickyHeader && (
            <div className="shrink-0 border-b border-secondary bg-primary px-6 py-3.5">
              {stickyHeader}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

          {footer && (
            <div className="flex items-center justify-end gap-3 border-t border-secondary bg-secondary_subtle px-6 py-4">
              {footer}
            </div>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
