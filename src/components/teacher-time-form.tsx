"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, LogOut } from "lucide-react";

import { checkInTeacherAction, checkOutTeacherAction, type ActionResult } from "@/actions/attendance";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { STAFF_SELF_CHECKOUT_START_TIME } from "@/lib/staff-checkout-policy";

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
      <SubmitButton className="w-full" disabled={disabled} pendingText="กำลังบันทึกเวลาเข้า">
        <Clock3 className="h-5 w-5" />
        บันทึกเวลาเข้าทำงานวันนี้
      </SubmitButton>
      <InlineFeedback state={state} />
    </form>
  );
}

export function TeacherCheckOutForm({
  availableAt,
  disabled,
}: {
  availableAt?: string;
  disabled: boolean;
}) {
  const [state, action] = useActionState(checkOutTeacherAction, initialState);
  const [waitingForCheckoutTime, setWaitingForCheckoutTime] = useState(Boolean(availableAt));

  useEffect(() => {
    if (!availableAt) {
      setWaitingForCheckoutTime(false);
      return;
    }
    const remaining = new Date(availableAt).getTime() - Date.now();
    if (remaining <= 0) {
      setWaitingForCheckoutTime(false);
      return;
    }
    setWaitingForCheckoutTime(true);
    const timer = window.setTimeout(() => setWaitingForCheckoutTime(false), remaining);
    return () => window.clearTimeout(timer);
  }, [availableAt]);

  return (
    <form action={action}>
      <SubmitButton className="w-full" disabled={disabled || waitingForCheckoutTime} pendingText="กำลังบันทึกเวลาออก" variant="outline">
        <LogOut className="h-5 w-5" />
        บันทึกเวลาออกวันนี้
      </SubmitButton>
      {waitingForCheckoutTime ? <p className="mt-2 text-sm font-medium text-warning">ลงเวลากลับได้ตั้งแต่ {STAFF_SELF_CHECKOUT_START_TIME} น.</p> : null}
      <InlineFeedback state={state} />
    </form>
  );
}
