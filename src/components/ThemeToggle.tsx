"use client";

import { useSyncExternalStore } from "react";

/**
 * Follows the system setting until the visitor picks a theme; the choice is kept
 * in localStorage and applied before first paint by the script in the layout.
 */
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(onChange: () => void) {
  const mq = media();
  mq.addEventListener("change", onChange);
  window.addEventListener("pulse-theme", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
    window.removeEventListener("pulse-theme", onChange);
  };
}

function isDark(): boolean {
  const set = document.documentElement.dataset.theme;
  return set ? set === "dark" : media().matches;
}

export function ThemeToggle() {
  // null on the server, where the theme isn't known yet.
  const dark = useSyncExternalStore<boolean | null>(subscribe, isDark, () => null);
  const toggle = () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("pulse-theme", next);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    window.dispatchEvent(new Event("pulse-theme"));
  };
  return (
    <button className="control icon" aria-pressed={dark ?? false} onClick={toggle} disabled={dark == null} title="Dark theme">
      <span className="vh">Dark theme</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {dark ? (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
    </button>
  );
}
