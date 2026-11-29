"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

import { type Mode, modeForPath } from "@/components/shell/nav";

// Which menu the user sees (exporter or Amazon seller). Kept per device; a page that only
// belongs to one mode switches to it, so a shared link always opens with the right menu.

const KEY = "ws-mode";
const listeners = new Set<() => void>();

function read(): Mode {
  try {
    return localStorage.getItem(KEY) === "amazon" ? "amazon" : "export";
  } catch {
    return "export";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMode(mode: Mode) {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // private window or blocked storage: the menu still follows the current page
  }
  listeners.forEach((listener) => listener());
}

export function useMode(): Mode {
  const path = usePathname();
  const stored = useSyncExternalStore(subscribe, read, () => "export" as Mode);
  const forced = modeForPath(path);
  useEffect(() => {
    if (forced && forced !== stored) setMode(forced);
  }, [forced, stored]);
  return forced ?? stored;
}
