import * as React from "react";

import { cn } from "@/lib/utils";

export function FormField({
  children,
  className,
  error,
  hint,
  label,
  required = false,
}: {
  children: React.ReactNode;
  className?: string;
  error?: string;
  hint?: string;
  label: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className={cn("block space-y-1.5 text-sm font-medium", className)}>
      <span>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {children}
      {hint && !error ? <span className="block text-xs font-normal text-muted-foreground">{hint}</span> : null}
      {error ? <span className="block text-xs font-normal text-destructive">{error}</span> : null}
    </label>
  );
}

export function FormSection({
  children,
  className,
  description,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  description?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <section className={cn("space-y-4 border-t pt-5 first:border-t-0 first:pt-0", className)}>
      <header>
        <h2 className="font-semibold">{title}</h2>
        {description ? <div className="mt-1 text-sm text-muted-foreground">{description}</div> : null}
      </header>
      {children}
    </section>
  );
}
