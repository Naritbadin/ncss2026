"use client";

import { useActionState, useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";

import {
  type StudentProfileActionState,
  updateStudentSelfProfileWorkflowAction,
} from "@/actions/student";
import { PROFILE_EDITOR_SECTION_EVENT, PROFILE_SAVED_EVENT } from "@/components/profile-edit-panel";
import { Button } from "@/components/ui/button";

const initialState: StudentProfileActionState = {
  message: "",
  ok: false,
  sectionId: null,
  sectionLabel: null,
};

export function StudentProfileForm({ children }: { children: React.ReactNode }) {
  const [state, formAction] = useActionState(updateStudentSelfProfileWorkflowAction, initialState);
  const router = useRouter();
  const draftRef = useRef<FormData | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.message) return;
    if (!state.ok && draftRef.current && formRef.current) {
      for (const [name, value] of draftRef.current.entries()) {
        if (typeof value !== "string") continue;
        const control = formRef.current.elements.namedItem(name);
        if (control instanceof RadioNodeList) {
          control.value = value;
        } else if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
          if (control.type !== "file") control.value = value;
        }
      }
    }
    feedbackRef.current?.focus();
    if (state.ok) {
      draftRef.current = null;
      router.refresh();
      window.dispatchEvent(new CustomEvent(PROFILE_SAVED_EVENT, { detail: "student-self-profile-form" }));
    }
  }, [router, state]);

  function openErrorSection() {
    if (!state.sectionId) return;
    window.dispatchEvent(new CustomEvent(PROFILE_EDITOR_SECTION_EVENT, {
      detail: { panelId: "student-self-profile-form", sectionId: state.sectionId },
    }));
  }

  return (
    <form
      action={formAction}
      className="grid gap-6"
      onSubmit={() => {
        if (formRef.current) draftRef.current = new FormData(formRef.current);
      }}
      ref={formRef}
    >
      {state.message ? (
        <div
          aria-live={state.ok ? "polite" : "assertive"}
          className={`flex items-start gap-3 rounded-md border p-4 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}
          ref={feedbackRef}
          role={state.ok ? "status" : "alert"}
          tabIndex={-1}
        >
          {state.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />}
          <div>
            <p className="font-medium">{state.ok ? "บันทึกสำเร็จ" : "ยังบันทึกไม่ได้"}</p>
            <p className="mt-1">{state.message}</p>
            {!state.ok && state.sectionId ? (
              <Button className="mt-3" onClick={openErrorSection} size="sm" type="button" variant="outline">
                เปิดหมวด{state.sectionLabel}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </form>
  );
}
