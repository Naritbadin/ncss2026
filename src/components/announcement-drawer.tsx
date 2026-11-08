"use client";

import { useEffect, useRef, useState } from "react";
import { BellPlus, Pencil, X } from "lucide-react";

import { createAnnouncement, updateAnnouncement } from "@/actions/announcements";
import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import type { AnnouncementItem } from "@/lib/announcement-data";

function dateTimeInput(value: string | null | undefined) {
  return value ? value.replace(" ", "T").slice(0, 16) : "";
}

export function AnnouncementDrawer({ announcement, defaultStartsAt, iconOnly = false }: { announcement?: AnnouncementItem; defaultStartsAt: string; iconOnly?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const editing = Boolean(announcement);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open) {
      wasOpenRef.current = true;
      if (dialog && !dialog.open) dialog.showModal();
    } else {
      if (dialog?.open) dialog.close();
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        triggerRef.current?.focus();
      }
    }
  }, [open]);

  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)} ref={triggerRef} size={iconOnly ? "icon" : "default"} type="button" variant={editing ? "outline" : "default"}>
        {editing ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <BellPlus className="h-4 w-4" aria-hidden="true" />}
        {iconOnly ? <span className="sr-only">แก้ไขประกาศ {announcement?.title}</span> : "เพิ่มประกาศ"}
      </Button>
      <dialog
        aria-labelledby={`announcement-drawer-title-${announcement?.id ?? "new"}`}
        className="campus-sheet fixed inset-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-surface p-0 text-card-foreground backdrop:bg-black/35 sm:w-[min(36rem,calc(100vw-2rem))]"
        onCancel={(event) => { event.preventDefault(); setOpen(false); }}
        onClose={() => setOpen(false)}
        ref={dialogRef}
      >
        {open ? (
          <div className="flex h-full min-h-0 flex-col">
            <header className="flex min-h-16 items-center justify-between gap-3 border-b px-4 sm:px-6">
              <div>
                <h2 className="font-semibold" id={`announcement-drawer-title-${announcement?.id ?? "new"}`}>{editing ? "แก้ไขประกาศ" : "เพิ่มประกาศ"}</h2>
              </div>
              <Button aria-label="ปิดแบบฟอร์มประกาศ" onClick={() => setOpen(false)} size="icon" type="button" variant="outline"><X className="h-5 w-5" aria-hidden="true" /></Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <InlineActionForm action={editing ? updateAnnouncement : createAnnouncement} className="grid gap-5 sm:grid-cols-2" errorMessage="ไม่สามารถบันทึกประกาศได้ กรุณาตรวจสอบหัวข้อ เนื้อหา และช่วงเวลา">
                {announcement ? <input name="announcementId" type="hidden" value={announcement.id} /> : null}
                <FormField className="sm:col-span-2" label="หัวข้อประกาศ" required><Input defaultValue={announcement?.title ?? ""} maxLength={180} name="title" required /></FormField>
                <FormField className="sm:col-span-2" hint="ข้อความยาวจะแสดงแบบย่อ ผู้ใช้กดอ่านทั้งหมดได้" label="รายละเอียด" required>
                  <textarea className="min-h-40 w-full rounded-md border bg-card p-3 text-sm leading-6 outline-none focus:ring-2 focus:ring-ring/35" defaultValue={announcement?.body ?? ""} maxLength={5000} name="body" required />
                </FormField>
                <FormField label="ประเภท" required><Select defaultValue={announcement?.kind ?? "news"} name="kind"><option value="news">ข่าวสาร</option><option value="update">อัปเดตระบบ</option><option value="urgent">ประกาศด่วน</option></Select></FormField>
                <FormField label="กลุ่มผู้รับ" required><Select defaultValue={announcement?.audience ?? "all"} name="audience"><option value="all">ทุกคน</option><option value="staff">บุคลากร</option><option value="students">นักเรียน</option></Select></FormField>
                <FormField label="เริ่มแสดง" required><Input defaultValue={dateTimeInput(announcement?.startsAt ?? defaultStartsAt)} name="startsAt" required type="datetime-local" /></FormField>
                <FormField hint="เว้นว่างได้ หากต้องการแสดงต่อไป" label="สิ้นสุดการแสดง"><Input defaultValue={dateTimeInput(announcement?.endsAt)} name="endsAt" type="datetime-local" /></FormField>
                <FormField className="sm:col-span-2" hint="ฉบับร่างจะไม่แสดงต่อผู้ใช้ ส่วนประกาศที่เผยแพร่จะแสดงตามช่วงเวลาที่กำหนด" label="สถานะ" required><Select defaultValue={announcement?.status === "published" ? "published" : "draft"} name="status"><option value="published">เผยแพร่</option><option value="draft">บันทึกเป็นฉบับร่าง</option></Select></FormField>
                <label className="sm:col-span-2 flex items-start gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
                  <input className="mt-0.5 h-4 w-4 accent-brand" defaultChecked={announcement?.pushEnabled ?? false} name="pushEnabled" type="checkbox" />
                  <span><span className="block font-medium">ส่งแจ้งเตือนเมื่อเริ่มเผยแพร่</span><span className="mt-1 block text-muted-foreground">ส่งครั้งเดียวให้กลุ่มผู้รับที่เลือก ทั้งในเว็บและ Push ของผู้ที่เปิดรับบนอุปกรณ์</span></span>
                </label>
                <div className="sticky bottom-0 col-span-full -mx-4 mt-2 flex flex-col-reverse gap-2 border-t bg-surface px-4 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
                  <Button onClick={() => setOpen(false)} type="button" variant="outline">ยกเลิก</Button>
                  <SubmitButton pendingText="กำลังบันทึก">{editing ? "บันทึกการแก้ไข" : "บันทึกประกาศ"}</SubmitButton>
                </div>
              </InlineActionForm>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
