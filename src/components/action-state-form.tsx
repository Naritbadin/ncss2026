"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import type { ActionResult } from "@/actions/attendance";
import { cn } from "@/lib/utils";

const initialState: ActionResult = { ok: false, message: "" };

type ActionStateFormProps = Omit<React.ComponentProps<"form">, "action"> & {
  action: (previousState: ActionResult, formData: FormData) => Promise<ActionResult>;
  feedbackClassName?: string;
};

export function ActionStateForm({
  action,
  children,
  className,
  feedbackClassName,
  ...props
}: ActionStateFormProps) {
  const [state, formAction] = useActionState(action, initialState);

  return (
    <form action={formAction} className={className} {...props}>
      {children}
      {state.message ? (
        <div
          className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
            state.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800",
            feedbackClassName,
          )}
          role="status"
        >
          {state.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <p>{state.message}</p>
        </div>
      ) : null}
    </form>
  );
}
