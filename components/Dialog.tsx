"use client";

import { useEffect, useRef, type ReactNode } from "react";

const focusableSelector = [
  "a[href]", "button:not([disabled])", "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])",
].join(",");

// Only the top dialog handles Escape/Tab. This also handles Edit above the drawer.
const dialogs: HTMLElement[] = [];
let bodyOverflow = "";

function focusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((element) => !element.matches(":disabled") && !element.closest("[inert]") && element.getClientRects().length > 0);
}

type Props = {
  children: ReactNode;
  label: string;
  onCloseAction: () => void;
  busy?: boolean;
  variant?: "modal" | "drawer" | "navigation";
  className?: string;
};

/** Accessible, dependency-free focus and scroll management for workspace dialogs. */
export default function Dialog({ children, label, onCloseAction, busy = false, variant = "modal", className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onCloseAction);
  const busyRef = useRef(busy);
  closeRef.current = onCloseAction;
  busyRef.current = busy;

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialogs.length) {
      bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    const previousDialog = dialogs.at(-1);
    if (previousDialog) previousDialog.inert = true;
    dialogs.push(root);
    const frame = requestAnimationFrame(() => {
      if (dialogs.at(-1) !== root) return;
      const autoFocus = root.querySelector<HTMLElement>("[data-dialog-autofocus]");
      (autoFocus ?? focusableElements(root)[0] ?? root).focus();
    });

    function keydown(event: KeyboardEvent) {
      if (dialogs.at(-1) !== root) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!busyRef.current) closeRef.current();
      } else if (event.key === "Tab") {
        const elements = focusableElements(root!);
        const first = elements[0];
        const last = elements.at(-1);
        if (!first) {
          event.preventDefault();
          root!.focus();
        } else if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    function keepFocus(event: FocusEvent) {
      if (dialogs.at(-1) === root && event.target instanceof Node && !root!.contains(event.target)) {
        (focusableElements(root!)[0] ?? root!).focus();
      }
    }
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusin", keepFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", keepFocus);
      const index = dialogs.indexOf(root);
      if (index >= 0) dialogs.splice(index, 1);
      const underlying = dialogs.at(-1);
      if (underlying) underlying.inert = false;
      else document.body.style.overflow = bodyOverflow;
      if (previousFocus?.isConnected && !previousFocus.closest("[inert]")) previousFocus.focus();
      else underlying?.focus();
    };
  }, []);

  const overlayClass = variant === "modal" ? "modal-overlay" : variant === "drawer" ? "overlay" : "navigation-overlay";
  const contentClass = variant === "modal" ? "modal" : variant === "drawer" ? "drawer" : "navigation-dialog";
  return (
    <div className={overlayClass} onClick={(event) => {
      if (event.target === event.currentTarget && !busy) onCloseAction();
    }}>
      <div ref={ref} className={`${contentClass} ${className}`} role="dialog" aria-modal="true" aria-label={label} aria-busy={busy || undefined} tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}
