"use client";

import { useActionState, useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { admitStudentResult, updateStudentEnrollmentAdminAction, updateStudentLifecycleResult } from "@/actions/people-results";
import { PROFILE_SAVED_EVENT } from "@/components/profile-edit-panel";

export function StudentLifecycleForm({ children }: { children: React.ReactNode }) {
  return <StudentRegistryForm mode="status">{children}</StudentRegistryForm>;
}

export function StudentAdmissionForm({ children }: { children: React.ReactNode }) {
  return <StudentRegistryForm mode="admit">{children}</StudentRegistryForm>;
}

export function StudentEnrollmentForm({ children }: { children: React.ReactNode }) {
  return <StudentRegistryForm mode="enrollment">{children}</StudentRegistryForm>;
}

function StudentRegistryForm({ children, mode }: { children: React.ReactNode; mode: "admit" | "status" | "enrollment" }) {
  const action = mode === "admit" ? admitStudentResult
    : mode === "enrollment" ? updateStudentEnrollmentAdminAction : updateStudentLifecycleResult;
  const [state, formAction] = useActionState(action, { ok: false, message: "" });
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const draftRef = useRef<FormData | null>(null);

  useEffect(() => {
    if (!state.message) return;
    if (state.ok) {
      draftRef.current = null;
      if (mode === "enrollment") {
        window.dispatchEvent(new CustomEvent(PROFILE_SAVED_EVENT, { detail: "student-classroom-form" }));
      }
      router.refresh();
      return;
    }
    if (!formRef.current || !draftRef.current) return;
    for (const [name, value] of draftRef.current.entries()) {
      if (typeof value !== "string") continue;
      const control = formRef.current.elements.namedItem(name);
      if (control instanceof RadioNodeList) control.value = value;
      else if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
        if (control.type !== "file") control.value = value;
      }
    }
  }, [mode, router, state]);

  return (
    <form
      action={formAction}
      className={mode === "admit" ? "grid gap-3 md:grid-cols-2" : mode === "enrollment" ? "grid gap-3 md:grid-cols-[1fr_160px_1fr_auto]" : "grid gap-3"}
      onSubmit={() => { if (formRef.current) draftRef.current = new FormData(formRef.current); }}
      ref={formRef}
    >
      {children}
      {state.message ? (
        <div
          aria-live="polite"
          className={`col-span-full flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}
          role={state.ok ? "status" : "alert"}
        >
          {state.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
          <p>{state.message}</p>
        </div>
      ) : null}
    </form>
  );
}
