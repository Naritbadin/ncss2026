"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, Pencil, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const OPEN_PROFILE_EDITOR_EVENT = "ncss:open-profile-editor";
export const PROFILE_EDITOR_SECTION_EVENT = "ncss:profile-editor-section";
export const PROFILE_SAVED_EVENT = "ncss:profile-saved";

type EditorSection = {
  id: string;
  label: string;
};

export function ProfileEditPanel({
  children,
  description,
  id,
  sections,
  title,
}: {
  children: React.ReactNode;
  description: string;
  id: string;
  sections: EditorSection[];
  title: string;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const pendingFocusField = useRef<string | null>(null);
  const [activeSection, setActiveSection] = useState(sections[0]?.id ?? "");
  const [dirty, setDirty] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function openFromHash() {
      const fragment = decodeURIComponent(window.location.hash.slice(1));
      if (fragment !== id && !fragment.startsWith(`${id}:`)) return;
      const requestedSection = fragment.slice(id.length + 1);
      if (sections.some((section) => section.id === requestedSection)) {
        setActiveSection(requestedSection);
      }
      setOpen(true);
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "start" }));
    }
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [id, sections]);

  useEffect(() => {
    function handleOpen(event: Event) {
      if (!(event instanceof CustomEvent) || event.detail !== id) return;
      setOpen(true);
    }

    window.addEventListener(OPEN_PROFILE_EDITOR_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_PROFILE_EDITOR_EVENT, handleOpen);
  }, [id]);

  useEffect(() => {
    function handleSection(event: Event) {
      if (!(event instanceof CustomEvent) || event.detail?.panelId !== id) return;
      if (!sections.some((section) => section.id === event.detail.sectionId)) return;
      pendingFocusField.current = typeof event.detail.focusFieldName === "string"
        ? event.detail.focusFieldName
        : null;
      if (pendingFocusField.current) setFocusRequest((count) => count + 1);
      setOpen(true);
      setActiveSection(event.detail.sectionId);
    }
    function handleSaved(event: Event) {
      if (!(event instanceof CustomEvent) || event.detail !== id) return;
      setDirty(false);
    }
    window.addEventListener(PROFILE_EDITOR_SECTION_EVENT, handleSection);
    window.addEventListener(PROFILE_SAVED_EVENT, handleSaved);
    return () => {
      window.removeEventListener(PROFILE_EDITOR_SECTION_EVENT, handleSection);
      window.removeEventListener(PROFILE_SAVED_EVENT, handleSaved);
    };
  }, [id, sections]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    for (const section of panel.querySelectorAll<HTMLElement>("[data-editor-section]")) {
      section.hidden = section.dataset.editorSection !== activeSection;
    }
    const focusFieldName = pendingFocusField.current;
    if (focusFieldName) {
      pendingFocusField.current = null;
      const field = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("[name]"))
        .find((control) => control.name === focusFieldName);
      if (field) {
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", "staff-profile-feedback");
        field.focus({ preventScroll: true });
        field.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeSection, focusRequest, open]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function closeEditor() {
    if (dirty && !window.confirm("มีข้อมูลที่ยังไม่ได้บันทึก ต้องการออกจากโหมดแก้ไขหรือไม่")) return;
    setDirty(false);
    setOpen(false);
  }

  if (!open) {
    return (
      <section className="scroll-mt-24 border-t pt-5" id={id} ref={panelRef}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
          <Button className="self-start sm:self-auto" onClick={() => setOpen(true)} type="button" variant="outline">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            แก้ไขข้อมูล
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="scroll-mt-24 overflow-clip rounded-lg border bg-card"
      id={id}
      onChange={() => setDirty(true)}
      onInput={() => setDirty(true)}
      ref={panelRef}
    >
      <header className="campus-sticky-below-shell sticky top-16 z-20 border-b bg-card/95 px-4 py-4 backdrop-blur-sm sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold" data-profile-editor-heading tabIndex={-1}>{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            <p
              aria-live="polite"
              className={cn(
                "mt-2 flex min-h-5 items-center gap-1.5 text-xs font-medium",
                dirty ? "text-warning-foreground" : "text-muted-foreground",
              )}
            >
              {dirty ? <><CircleAlert aria-hidden="true" className="h-3.5 w-3.5" />มีข้อมูลที่ยังไม่ได้บันทึก</> : "ยังไม่มีการเปลี่ยนแปลง"}
            </p>
          </div>
          <Button aria-label="ปิดโหมดแก้ไข" onClick={closeEditor} size="icon" type="button" variant="outline">
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        {sections.length > 1 ? (
          <nav aria-label="หมวดที่กำลังแก้ไข" className="mt-4 flex gap-1 overflow-x-auto">
            {sections.map((section) => (
              <button
                aria-current={activeSection === section.id ? "step" : undefined}
                className={cn(
                  "min-h-11 shrink-0 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  activeSection === section.id
                    ? "bg-brand-soft text-brand-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
                )}
                key={section.id}
                onClick={() => setActiveSection(section.id)}
                type="button"
              >
                {section.label}
              </button>
            ))}
          </nav>
        ) : null}
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
