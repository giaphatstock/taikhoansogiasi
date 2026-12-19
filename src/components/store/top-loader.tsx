"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Lightweight top navigation progress bar.
 * Starts immediately on any internal link click so users get instant 0ms feedback.
 */
export function TopLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");

  // Complete whenever the URL finishes changing
  useEffect(() => {
    const t1 = setTimeout(() => setState((s) => (s === "loading" ? "done" : s)), 0);
    const t2 = setTimeout(() => setState("idle"), 260);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pathname, searchParams]);

  // Listen globally for clicks on internal <a> links
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http") || anchor.target === "_blank") return;
      const current = `${window.location.pathname}${window.location.search}`;
      if (href === current) return;
      setState("loading");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (state === "idle") return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-transparent">
      <div
        className={`h-full bg-gradient-to-r from-brand via-[oklch(0.65_0.22_310)] to-brand transition-all duration-300 ease-out ${
          state === "loading" ? "w-4/5 opacity-100" : "w-full opacity-0"
        }`}
      />
    </div>
  );
}
