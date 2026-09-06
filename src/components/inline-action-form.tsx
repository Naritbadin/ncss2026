"use client";

import { useActionState, useEffect } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";

type InlineActionState = {
  ok: boolean;
  message: string;
  redirectTo?: string;
};

const initialState: InlineActionState = { ok: false, message: "" };

type InlineActionFormProps = Omit<React.ComponentProps<"form">, "action"> & {
  action: (formData: FormData) => Promise<unknown>;
  errorMessage?: string;
  feedbackClassName?: string;
  successMessage?: string;
  refreshOnSuccess?: boolean;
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
  refreshOnSuccess = false,
  ...props
}: InlineActionFormProps) {
  const [state, formAction] = useActionState(
    async (_previousState: InlineActionState, formData: FormData) => {
      try {
        const result = await action(formData);
        if (result && typeof result === "object" && "ok" in result && typeof result.ok === "boolean" && "message" in result && typeof result.message === "string") {
          const redirectTo = "redirectTo" in result && typeof result.redirectTo === "string" && result.redirectTo.startsWith("/") && !result.redirectTo.startsWith("//") ? result.redirectTo : undefined;
          return { ok: result.ok, message: result.message, redirectTo };
        }
        return { ok: true, message: successMessage };
      } catch (error) {
        if (isRedirectError(error)) throw error;
        return { ok: false, message: errorMessage };
      }
    },
    initialState,
  );

  // These data-entry workflows require fresh server data after confirmation.
  // Persist only the generic confirmation, never form values or private data.
  useEffect(() => {
    if (!state.ok) return;
    if (!state.redirectTo && !refreshOnSuccess) return;
    try {
      sessionStorage.setItem("ncss-action-feedback", JSON.stringify({ message: state.message, at: Date.now() }));
    } catch { /* Navigation still succeeds if browser storage is unavailable. */ }
    if (state.redirectTo) window.location.assign(state.redirectTo);
    else window.location.reload();
  }, [refreshOnSuccess, state]);

  return (
    <form action={formAction} className={className} {...props}>
      {children}
      {state.message && (!state.ok || (!refreshOnSuccess && !state.redirectTo)) ? (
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
