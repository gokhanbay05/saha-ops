import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, SearchLg, XClose } from "@untitledui/icons";
import { cx } from "@/utils/cx";

export interface SearchableOption {
  value: string;
  label: string;
  hint?: string;
  badge?: string | number;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  headerLabel?: string;
  emptyText?: string;
  allowCreate?: boolean;
  createLabel?: (query: string) => string;
  size?: "sm" | "md";
  className?: string;
  dropdownMinWidth?: number;
  disabled?: boolean;
  clearable?: boolean;
  ariaLabel?: string;
}

/**
 * Untitled UI styled searchable dropdown with portal positioning, optional context header,
 * and optional inline item creation.
 */
export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "Seçiniz...",
  searchPlaceholder = "Ara...",
  headerLabel,
  emptyText = "Sonuç bulunamadı",
  allowCreate = false,
  createLabel = (q) => `"${q}" ekle`,
  size = "sm",
  className = "",
  dropdownMinWidth,
  disabled = false,
  clearable = false,
  ariaLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState({ top: 0, left: 0, width: 220, openUp: false });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(() => options.find((o) => o.value === value), [options, value]);
  const displayLabel = selectedOption ? selectedOption.label : value || placeholder;
  const isPlaceholder = !selectedOption && !value;
  const normalizedQuery = query.trim().toLocaleLowerCase("tr");

  const filteredOptions = useMemo(() => {
    if (!normalizedQuery) return options;
    return options.filter((o) =>
      `${o.label} ${o.value} ${o.hint ?? ""}`.toLocaleLowerCase("tr").includes(normalizedQuery),
    );
  }, [options, normalizedQuery]);

  const canCreate = useMemo(() => {
    if (!allowCreate || !query.trim()) return false;
    return !options.some(
      (o) =>
        o.value.toLocaleLowerCase("tr") === normalizedQuery ||
        o.label.toLocaleLowerCase("tr") === normalizedQuery,
    );
  }, [allowCreate, query, normalizedQuery, options]);

  function computePosition() {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 280 && rect.top > spaceBelow;
    const width = Math.max(rect.width, dropdownMinWidth ?? 220);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    return {
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(rect.left, maxLeft),
      width,
      openUp,
    };
  }

  function updatePosition() {
    const next = computePosition();
    if (next) setPos(next);
  }

  function handleToggle() {
    if (disabled) return;
    if (!open) {
      const next = computePosition();
      if (next) setPos(next);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    updatePosition();
    const raf = requestAnimationFrame(() => inputRef.current?.focus());

    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleSelect(val: string) {
    onChange(val);
    setOpen(false);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={handleToggle}
        className={cx(
          "inline-flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-primary text-left font-medium shadow-xs ring-1 ring-inset transition duration-100 ease-linear outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
          open ? "ring-2 ring-brand" : "ring-primary hover:bg-primary_hover",
          size === "sm" ? "h-9 px-3 text-sm" : "h-10 px-3.5 text-sm",
          className,
        )}
      >
        <span className={cx("truncate", isPlaceholder ? "text-placeholder" : "text-primary")}>
          {displayLabel}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="rounded p-0.5 text-fg-quaternary hover:bg-secondary hover:text-fg-secondary"
              title="Temizle"
            >
              <XClose className="size-3.5" />
            </span>
          )}
          <ChevronDown
            className={cx(
              "size-4 text-fg-quaternary transition-transform duration-150",
              open && "rotate-180",
            )}
          />
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.openUp ? "translateY(-100%)" : undefined,
            }}
            className="z-[180] overflow-hidden rounded-lg bg-primary shadow-lg ring-1 ring-secondary_alt animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="flex items-center gap-2 border-b border-secondary px-3 py-2">
              <SearchLg className="size-4 shrink-0 text-fg-quaternary" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (canCreate) handleSelect(query.trim());
                    else if (filteredOptions.length === 1) handleSelect(filteredOptions[0].value);
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-primary placeholder:text-placeholder outline-hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="cursor-pointer rounded p-0.5 text-fg-quaternary hover:text-fg-secondary"
                >
                  <XClose className="size-3.5" />
                </button>
              )}
            </div>

            {headerLabel && (
              <div className="border-b border-secondary bg-secondary_subtle px-3 py-1.5 text-xs font-medium text-tertiary">
                {headerLabel}
              </div>
            )}

            <div className="max-h-64 overflow-y-auto p-1">
              {canCreate && (
                <button
                  type="button"
                  onClick={() => handleSelect(query.trim())}
                  className="mb-1 flex w-full cursor-pointer items-center gap-2 rounded-md bg-secondary px-2.5 py-2 text-left text-sm font-medium text-primary hover:bg-secondary_hover"
                >
                  <Plus className="size-4 shrink-0" />
                  <span className="truncate">{createLabel(query.trim())}</span>
                </button>
              )}

              {filteredOptions.length === 0 ? (
                <div className="px-3 py-6 text-center text-sm text-tertiary">{emptyText}</div>
              ) : (
                filteredOptions.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      className={cx(
                        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition duration-100 ease-linear",
                        selected ? "bg-active font-medium text-primary" : "text-secondary hover:bg-primary_hover",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{opt.label}</div>
                        {opt.hint && <div className="truncate text-xs text-tertiary">{opt.hint}</div>}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {opt.badge !== undefined && (
                          <span className="text-xs font-medium text-tertiary tabular-nums">
                            {opt.badge}
                          </span>
                        )}
                        {selected && <Check className="size-4 text-fg-brand-primary" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
