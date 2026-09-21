"use client";

import { useEffect } from "react";

/** Keep sticky page controls below the shell, including wrapped text and zoom. */
export function WorkspaceHeaderMetrics() {
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".campus-workspace");
    const header = shell?.querySelector<HTMLElement>(".campus-header");
    if (!shell || !header) return;
    const measure = () => shell.style.setProperty("--campus-header-height", `${header.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--campus-header-height");
    };
  }, []);
  return null;
}
