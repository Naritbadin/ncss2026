"use client";

import { useActionState, useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";

import {
  type StaffProfileActionResult,
  updateStaffProfileDetailsAdminAction,
} from "@/actions/people-results";
import { PROFILE_EDITOR_SECTION_EVENT, PROFILE_SAVED_EVENT } from "@/components/profile-edit-panel";

const initialState: StaffProfileActionResult = { ok: false, message: "" };

export function StaffProfileForm({ children }: { children: React.ReactNode }) {
  const [state, formAction] = useActionState(updateStaffProfileDetailsAdminAction, initialState);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const draftRef = useRef<FormData | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.message) return;
    const form = formRef.current;
    if (!state.ok && form && draftRef.current) {
      for (const [name, value] of draftRef.current.entries()) {
        if (typeof value !== "string") continue;
        const control = form.elements.namedItem(name);
        if (control instanceof RadioNodeList) {
          control.value = value;
        } else if (
          control instanceof HTMLInputElement
          || control instanceof HTMLSelectElement
          || control instanceof HTMLTextAreaElement
        ) {
          if (control.type !== "file") control.value = value;
        }
      }
    }
    if (state.ok) {
      draftRef.current = null;
      router.refresh();
      window.dispatchEvent(new CustomEvent(PROFILE_SAVED_EVENT, { detail: "staff-profile-form" }));
      feedbackRef.current?.focus();
    } else if (state.sectionId && state.fieldName) {
      window.dispatchEvent(new CustomEvent(PROFILE_EDITOR_SECTION_EVENT, {
        detail: {
          panelId: "staff-profile-form",
          sectionId: state.sectionId,
          focusFieldName: state.fieldName,
        },
      }));
    } else {
      feedbackRef.current?.focus();
    }
  }, [router, state]);

  return (
    <form
      action={formAction}
      className="grid gap-6"
      onSubmit={() => {
        if (!formRef.current) return;
        formRef.current.querySelectorAll("[aria-invalid='true']").forEach((field) => {
          field.removeAttribute("aria-invalid");
          field.removeAttribute("aria-describedby");
        });
        draftRef.current = new FormData(formRef.current);
      }}
      ref={formRef}
    >
      {state.message ? (
        <div
          aria-live={state.ok ? "polite" : "assertive"}
          className={`flex items-start gap-3 rounded-md border p-4 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}
          id="staff-profile-feedback"
          ref={feedbackRef}
          role={state.ok ? "status" : "alert"}
          tabIndex={-1}
        >
          {state.ok
            ? <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
            : <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />}
          <div>
            <p className="font-medium">{state.ok ? "บันทึกสำเร็จ" : "ยังบันทึกไม่ได้"}</p>
            <p className="mt-1">{state.message}</p>
            {!state.ok && state.sectionLabel ? (
              <p className="mt-1">ระบบเปิดหมวด{state.sectionLabel}และพาไปยังช่องที่ต้องตรวจแล้ว</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </form>
  );
}
