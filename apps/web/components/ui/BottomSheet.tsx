"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Visually hide the title (still announced to screen readers). */
  hideTitle?: boolean;
  children: React.ReactNode;
  className?: string;
  /** "sheet" = bottom sheet on mobile, centered dialog on sm+ (default). "always-sheet" keeps the sheet on all sizes. */
  variant?: "sheet" | "always-sheet";
};

// Accessible modal: bottom sheet on phones, dialog on larger screens. Esc / backdrop close,
// focus moves in on open and returns to the opener on close, body scroll is locked.
export function BottomSheet({ open, onClose, title, hideTitle, children, className, variant = "sheet" }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFirst = window.setTimeout(() => {
      const target = panelRef.current?.querySelector<HTMLElement>("[data-autofocus], a[href], button:not([disabled]), input, select, textarea");
      (target ?? panelRef.current)?.focus();
    }, 30);

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])")
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusFirst);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const sheetOnly = variant === "always-sheet";

  return createPortal(
    <div className={cn("fixed inset-0 z-[60] flex items-end justify-center", !sheetOnly && "sm:items-center sm:p-6")}>
      <button
        type="button"
        aria-label="Закрити"
        tabIndex={-1}
        onClick={onClose}
        className="animate-fade-in absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "animate-sheet-up relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[1.75rem] border border-line bg-elevated text-fg shadow-2xl focus:outline-none",
          !sheetOnly && "sm:max-w-md sm:animate-pop sm:rounded-[1.75rem]",
          className
        )}
      >
        <div className={cn("mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-line-strong", !sheetOnly && "sm:hidden")} aria-hidden />
        <div className={cn("flex shrink-0 items-center justify-between gap-3 px-5 pt-3", hideTitle && "sr-only")}>
          <h2 id={titleId} className="text-lg font-black">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="grid size-11 place-items-center rounded-2xl text-muted transition hover:bg-inset"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">{children}</div>
      </div>
    </div>,
    document.body
  );
}
