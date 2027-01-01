import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUp, Eye, EyeOff, RefreshCcw01, Stars02, XClose } from "@untitledui/icons";
import { apiRequest } from "@/api/client";
import { trackVisitEvent } from "@/lib/visitAnalytics";
import { cx } from "@/utils/cx";
import { PixelOwl } from "./PixelOwl";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface SidebarOwlAssistantProps {
  activeTab: string;
  activeBranchId?: number | null;
  activeCategory?: string;
  collapsed: boolean;
}

function getStarterPrompts(activeTab: string): string[] {
  if (activeTab === "diagnosis") {
    return [
      "Bu şubede sorun mutfakta mı, kuryede mi?",
      "Müşteriler en çok hangi ürünlerden şikâyet ediyor?",
      "Yeni personel almadan şikâyetleri nasıl düşürebiliriz?",
    ];
  }
  if (activeTab === "processes") {
    return [
      "Sahadaki açık aksiyonlar işe yarıyor mu?",
      "Hangi şubede aksiyon süreci onay bekliyor?",
      "En acil yeni aksiyon hangi şubeye açılmalı?",
    ];
  }
  if (activeTab === "my-branch") {
    return [
      "Şubemde bugün en çok neye dikkat etmeliyim?",
      "Müşteriler en çok hangi eksikleri yazmış?",
    ];
  }
  if (activeTab.startsWith("sys-")) {
    return [
      "Anomali eşiğini değiştirirsem kaç şube etkilenir?",
      "Yeni platform veya POS verisini nasıl bağlarım?",
      "Doğruladığım yorum etiketleri sistemi nasıl etkiliyor?",
    ];
  }
  return [
    "Bu hafta ilk hangi şubeyle ilgilenmeliyim?",
    "En sorunlu şubemizde şikâyetler neden bu kadar yüksek?",
    "En iyi performans gösteren şubemiz hangisi, farkı ne?",
  ];
}

/** Lightweight safe formatter for bold (**text**) and bullet lines. */
function FormattedReply({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, li) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        const parts = trimmed.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={li} className="leading-relaxed">
            {parts.map((part, pi) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={pi} className="font-semibold text-primary">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={pi}>{part}</span>
              ),
            )}
          </p>
        );
      })}
    </div>
  );
}

const MASCOT_HIDDEN_KEY = "saha_puhu_hidden";

/**
 * PixelOwl ("Puhu") perched inside the frosted glass sidebar.
 * Can be minimized into a quiet monochrome sidebar button for executives who prefer no mascot.
 */
export function SidebarOwlAssistant({
  activeTab,
  activeBranchId = null,
  activeCategory = "",
  collapsed,
}: SidebarOwlAssistantProps) {
  const [open, setOpen] = useState(false);
  const [mascotHidden, setMascotHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MASCOT_HIDDEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [anchor, setAnchor] = useState<{ bottom: number; tailLeft: number }>({
    bottom: 240,
    tailLeft: 108,
  });

  const toggleMascotHidden = () => {
    setMascotHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MASCOT_HIDDEN_KEY, next ? "1" : "0");
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  const owlBtnRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const starterPrompts = useMemo(() => getStarterPrompts(activeTab), [activeTab]);

  const syncAnchor = () => {
    const el = owlBtnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const bottom = Math.max(120, Math.round(window.innerHeight - rect.top + 14));
    const bubbleLeft = 16;
    const tailLeft = Math.max(20, Math.min(260, Math.round(rect.left + rect.width / 2 - bubbleLeft - 8)));
    setAnchor({ bottom, tailLeft });
  };

  useEffect(() => {
    if (!open) return;
    syncAnchor();
    window.setTimeout(() => inputRef.current?.focus(), 180);

    const onResize = () => syncAnchor();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        owlBtnRef.current &&
        !owlBtnRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, collapsed, mascotHidden]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading]);

  async function sendQuestion(rawText: string) {
    const text = rawText.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", content: text };
    trackVisitEvent("Puhu", text.slice(0, 80));
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await apiRequest<{ reply: string }>("/api/ai/assistant", {
        method: "POST",
        body: JSON.stringify({
          message: text,
          active_tab: activeTab,
          active_branch_id: activeBranchId,
          active_category: activeCategory,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: res.reply },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Şu anda yanıt oluşturulamadı. Biraz sonra tekrar deneyin.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <>
      {/* Puhu mascot OR quiet monochrome sidebar button with right-side Eye button to restore */}
      {mascotHidden ? (
        <div
          data-tour="sidebar-puhu"
          className={cx("flex shrink-0 items-center gap-1 pb-1.5", collapsed ? "px-2" : "px-3")}
        >
          <button
            ref={(el) => {
              owlBtnRef.current = el;
            }}
            type="button"
            onClick={() => {
              syncAnchor();
              setOpen((v) => !v);
            }}
            title={collapsed ? "Puhu Asistan" : undefined}
            aria-label="Puhu Asistanını aç"
            className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-left text-[13px] font-medium text-secondary transition duration-100 ease-linear select-none hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]"
          >
            <span className="flex size-5 shrink-0 items-center justify-center opacity-85">
              <Stars02 className="size-4.5" />
            </span>
            {!collapsed && <span className="truncate whitespace-nowrap">Puhu Asistan</span>}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleMascotHidden}
              title="Puhu'yu göster"
              aria-label="Puhu maskotunu göster"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-tertiary transition hover:bg-black/[0.05] hover:text-primary dark:hover:bg-white/[0.07]"
            >
              <Eye className="size-4" />
            </button>
          )}
        </div>
      ) : (
        <div
          data-tour="sidebar-puhu"
          className={cx(
            "group/puhu flex shrink-0 flex-col items-center justify-end overflow-visible pt-3 pb-1",
            collapsed ? "px-1" : "px-3",
          )}
        >
          <PixelOwl
            size={collapsed ? 48 : 96}
            walkRange={collapsed ? 0 : 40}
            thinking={loading}
            isOpen={open}
            activeTab={activeTab}
            onOpen={() => {
              syncAnchor();
              setOpen((v) => !v);
            }}
            buttonRef={(el) => {
              owlBtnRef.current = el;
            }}
          />
          {!collapsed && (
            <button
              type="button"
              onClick={toggleMascotHidden}
              className="mt-0.5 inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-tertiary opacity-0 transition group-hover/puhu:opacity-100 hover:text-primary focus:opacity-100"
            >
              <EyeOff className="size-3" />
              <span>Puhu'yu gizle</span>
            </button>
          )}
        </div>
      )}

      {/* Spring-Animated Speech-Bubble Chat Popover Emerging Directly Above Puhu's Head */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={popoverRef}
                initial={{ opacity: 0, y: 20, scale: 0.78 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.86 }}
                transition={{
                  type: "spring",
                  stiffness: 340,
                  damping: 26,
                  mass: 0.82,
                }}
                style={{
                  bottom: `${anchor.bottom}px`,
                  left: "16px",
                  transformOrigin: `${anchor.tailLeft + 8}px bottom`,
                }}
                className="fixed z-50 flex h-[500px] max-h-[calc(100dvh-250px)] w-[530px] max-w-[calc(100vw-32px)] flex-col rounded-2xl border border-secondary bg-primary/98 shadow-[0_28px_80px_-18px_rgba(0,0,0,0.28)] ring-1 ring-black/[0.04] backdrop-blur-xl dark:shadow-[0_32px_90px_-14px_rgba(0,0,0,0.88)] dark:ring-white/[0.06]"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-3 rounded-t-2xl border-b border-secondary bg-secondary_subtle/60 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-assistant-accent ring-2 ring-assistant-accent/20" />
                    <span className="font-display text-sm font-bold tracking-[-0.02em] text-primary">
                      Puhu
                    </span>
                    <span className="text-xs text-tertiary">· Asistan</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {messages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMessages([])}
                        title="Sohbeti temizle"
                        className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-tertiary transition hover:bg-secondary hover:text-primary"
                      >
                        <RefreshCcw01 className="size-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Kapat"
                      className="flex size-7 cursor-pointer items-center justify-center rounded-lg text-tertiary transition hover:bg-secondary hover:text-primary"
                    >
                      <XClose className="size-4" />
                    </button>
                  </div>
                </div>

                {/* Messages Stream */}
                <div ref={listRef} className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-[13px]">
                  {messages.length === 0 ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: 0.08 }}
                      className="space-y-4"
                    >
                      <p className="leading-relaxed text-secondary">
                        Selam! Ben <strong className="font-semibold text-primary">Puhu</strong>.
                        Grafikler, sınıflandırmalar ya da şubelerdeki son durum hakkında ne merak
                        ediyorsan sorabilirsin.
                      </p>

                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-quaternary">
                          Bunlarla başlayabilirsin
                        </div>
                        <div className="space-y-1.5">
                          {starterPrompts.map((q, idx) => (
                            <motion.button
                              key={q}
                              type="button"
                              initial={{ opacity: 0, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.22, delay: 0.12 + idx * 0.045 }}
                              onClick={() => void sendQuestion(q)}
                              className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-secondary bg-secondary_subtle/50 px-3.5 py-2.5 text-left text-xs font-medium text-secondary transition hover:border-primary/25 hover:bg-secondary hover:text-primary"
                            >
                              <span>{q}</span>
                              <ArrowRight className="size-3.5 shrink-0 text-quaternary transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                            </motion.button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    messages.map((m) => (
                      <motion.div
                        key={m.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className={cx(
                          "flex",
                          m.role === "user" ? "justify-end" : "justify-start",
                        )}
                      >
                        <div
                          className={cx(
                            "max-w-[86%] rounded-2xl px-4 py-2.5 text-[13px]",
                            m.role === "user"
                              ? "bg-brand-solid text-primary_on-brand"
                              : "bg-secondary_subtle text-secondary ring-1 ring-secondary",
                          )}
                        >
                          {m.role === "assistant" ? (
                            <FormattedReply text={m.content} />
                          ) : (
                            <p className="leading-relaxed">{m.content}</p>
                          )}
                        </div>
                      </motion.div>
                    ))
                  )}

                  {loading && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex justify-start"
                    >
                      <div className="inline-flex items-center gap-1.5 rounded-2xl bg-secondary_subtle px-4 py-2.5 text-xs text-tertiary ring-1 ring-secondary">
                        <span className="size-1.5 animate-pulse rounded-full bg-assistant-accent" />
                        <span className="size-1.5 animate-pulse rounded-full bg-assistant-accent [animation-delay:150ms]" />
                        <span className="size-1.5 animate-pulse rounded-full bg-assistant-accent [animation-delay:300ms]" />
                        <span className="ml-1">Puhu inceliyor...</span>
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-2 rounded-b-2xl border-t border-secondary bg-primary px-4 py-3"
                >
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    disabled={loading}
                    placeholder="Puhu'ya bir şey sor... (ör. en sorunlu şubedeki ana sorun ne?)"
                    className="flex-1 bg-transparent px-1 py-1 text-[13px] text-primary placeholder:text-quaternary outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Gönder"
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-brand-solid text-primary_on-brand transition hover:bg-brand-solid_hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                </form>

                {/* Speech-Bubble Pointer Tail Aimed Directly Down at Puhu's Head */}
                <span
                  aria-hidden="true"
                  style={{ left: `${anchor.tailLeft}px` }}
                  className="pointer-events-none absolute -bottom-[7px] size-3.5 rotate-45 border-r border-b border-secondary bg-primary"
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
