"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";

type InlineActionState = {
  ok: boolean;
  message: string;
};

const initialState: InlineActionState = { ok: false, message: "" };

type InlineActionFormProps = Omit<React.ComponentProps<"form">, "action"> & {
  action: (formData: FormData) => Promise<unknown>;
  errorMessage?: string;
  feedbackClassName?: string;
  successMessage?: string;
};

function isRedirectError(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "digest" in error &&
      String(error.digest).startsWith("NEXT_REDIRECT"),
  );
}

export function InlineActionForm({
  action,
  children,
  className,
  errorMessage = "ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง",
  feedbackClassName,
  successMessage = "บันทึกข้อมูลเรียบร้อย",
  ...props
}: InlineActionFormProps) {
  const [state, formAction] = useActionState(
    async (_previousState: InlineActionState, formData: FormData) => {
      try {
        await action(formData);
        return { ok: true, message: successMessage };
      } catch (error) {
        if (isRedirectError(error)) throw error;
        return { ok: false, message: errorMessage };
      }
    },
    initialState,
  );

  return (
    <form action={formAction} className={className} {...props}>
      {children}
      {state.message ? (
        <div
          aria-live="polite"
          className={cn(
            "col-span-full flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
            state.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800",
            feedbackClassName,
          )}
          role={state.ok ? "status" : "alert"}
        >
          {state.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <p>{state.message}</p>
        </div>
      ) : null}
    </form>
  );
}
