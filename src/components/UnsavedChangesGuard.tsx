"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";

/**
 * Warns before losing unsaved form changes.
 * - Tab close / refresh: native `beforeunload` prompt.
 * - In-app navigation: a capture-phase click listener intercepts internal
 *   <a href> clicks (sidebar, Cancel, breadcrumbs…) before Next's <Link>
 *   handler and asks "Discard unsaved changes?".
 * Listeners exist only while `dirty` and while the page is visible (Next 16
 * keeps hidden pages in <Activity>, whose effect cleanups remove them).
 * The browser's own Back button cannot be blocked (platform limitation).
 */
export function useUnsavedChangesGuard(dirty: boolean, onDiscard: () => void) {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const discardRef = useRef(onDiscard);
  useEffect(() => {
    discardRef.current = onDiscard;
  });

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setPendingHref(url.pathname + url.search + url.hash);
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  /** Ask before leaving via code (e.g. a Cancel button). */
  function confirmLeave(href: string) {
    if (dirty) setPendingHref(href);
    else router.push(href);
  }

  const dialog = (
    <ConfirmDialog
      open={pendingHref !== null}
      title="Discard unsaved changes?"
      confirmLabel="Discard changes"
      danger
      onConfirm={() => {
        const href = pendingHref;
        setPendingHref(null);
        discardRef.current();
        if (href) router.push(href);
      }}
      onCancel={() => setPendingHref(null)}
    >
      <p>You have unsaved changes. If you leave this page, they will be lost.</p>
    </ConfirmDialog>
  );

  return { confirmLeave, dialog };
}
