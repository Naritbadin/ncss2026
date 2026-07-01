"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

type DetailsToggleButtonProps = {
  children: ReactNode;
  targetId: string;
};

export function DetailsToggleButton({ children, targetId }: DetailsToggleButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        const target = document.getElementById(targetId);
        if (!(target instanceof HTMLDetailsElement)) return;

        target.open = true;
        requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          target.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
        });
      }}
    >
      {children}
    </Button>
  );
}
