import { AlertCircle, Check, Circle } from "lucide-react";

import { importWorkflowProgress, type ImportWorkflowStatus } from "@/lib/import-workflow-progress";
import { cn } from "@/lib/utils";

export function ImportWorkflowSteps({ label, status }: { label: string; status: ImportWorkflowStatus }) {
  const steps = importWorkflowProgress(status);
  return (
    <nav aria-label={label} className="overflow-x-auto pb-1" tabIndex={0}>
      <ol className="flex min-w-max items-start gap-2 md:grid md:min-w-0 md:grid-cols-5">
        {steps.map((step, index) => (
          <li
            aria-current={step.state === "current" || step.state === "error" ? "step" : undefined}
            className={cn(
              "flex min-h-16 w-40 items-start gap-2 rounded-md border bg-card px-3 py-3 text-sm md:w-auto",
              step.state === "current" && "border-brand bg-brand-soft text-brand-foreground",
              step.state === "error" && "border-red-200 bg-red-50 text-red-900",
              step.state === "upcoming" && "text-muted-foreground",
            )}
            key={step.label}
          >
            <span className={cn(
              "mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
              step.state === "done" && "border-emerald-200 bg-emerald-50 text-emerald-700",
              step.state === "current" && "border-brand bg-brand text-white",
              step.state === "error" && "border-red-200 bg-red-100 text-red-700",
            )}>
              {step.state === "done"
                ? <Check aria-hidden="true" className="h-3.5 w-3.5" />
                : step.state === "error"
                  ? <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
                  : step.state === "upcoming"
                    ? <Circle aria-hidden="true" className="h-3 w-3" />
                    : index + 1}
            </span>
            <span className="leading-5">{step.label}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}
