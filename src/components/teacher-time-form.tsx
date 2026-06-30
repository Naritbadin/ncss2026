"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Clock3, LogOut } from "lucide-react";

import { checkInTeacherAction, checkOutTeacherAction, type ActionResult } from "@/actions/attendance";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

const initialState: ActionResult = { ok: false, message: "" };

function InlineFeedback({ state }: { state: ActionResult }) {
  if (!state.message) return null;

  return (
    <div
      className={cn(
        "mt-3 flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        state.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-800",
      )}
      role="status"
    >
      {state.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
      <p>{state.message}</p>
    </div>
  );
}

export function TeacherCheckInForm({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState(checkInTeacherAction, initialState);

  return (
    <form action={action}>
      <SubmitButton disabled={disabled} pendingText="กำลังบันทึกเวลาเข้า">
        <Clock3 className="h-5 w-5" />
        บันทึกเวลาเข้าทำงานวันนี้
      </SubmitButton>
      <InlineFeedback state={state} />
    </form>
  );
}

export function TeacherCheckOutForm({ disabled }: { disabled: boolean }) {
  const [state, action] = useActionState(checkOutTeacherAction, initialState);

  return (
    <form action={action}>
      <SubmitButton disabled={disabled} pendingText="กำลังบันทึกเวลาออก" variant="outline">
        <LogOut className="h-5 w-5" />
        บันทึกเวลาออกวันนี้
      </SubmitButton>
      <InlineFeedback state={state} />
    </form>
  );
}
