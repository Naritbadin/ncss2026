"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { OPEN_PROFILE_EDITOR_EVENT } from "@/components/profile-edit-panel";

type DetailsToggleButtonProps = {
  children: ReactNode;
  targetId: string;
};

export function DetailsToggleButton({ children, targetId }: DetailsToggleButtonProps) {
  return (
    <Button
      data-profile-editor-trigger={targetId}
      type="button"
      variant="outline"
      onClick={() => {
        const target = document.getElementById(targetId);
        if (!target) return;

        if (target instanceof HTMLDetailsElement) {
          target.open = true;
        } else {
          window.dispatchEvent(new CustomEvent(OPEN_PROFILE_EDITOR_EVENT, { detail: targetId }));
        }
        requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          target.querySelector<HTMLElement>("summary, [data-profile-editor-heading]")?.focus({ preventScroll: true });
        });
      }}
    >
      {children}
    </Button>
  );
}
