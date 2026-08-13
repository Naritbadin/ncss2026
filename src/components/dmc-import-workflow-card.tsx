"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, LoaderCircle, ShieldCheck } from "lucide-react";
import { useFormStatus } from "react-dom";

import { dmcImportAction, type DmcImportState } from "@/actions/dmc-import";
import { ImportWorkflowSteps } from "@/components/import-workflow-steps";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DMC_MAX_XLSX_BYTES } from "@/lib/dmc-import-policy";
import { isCurrentImportPreview } from "@/lib/import-workflow-progress";

const initialState: DmcImportState = { errors: [], previewRows: [], status: "idle" };

function fileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์ไม่ได้"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });
}

export function DmcImportWorkflowCard() {
  const [state, formAction] = useActionState(dmcImportAction, initialState);
  const [base64, setBase64] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [reason, setReason] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [previewSignature, setPreviewSignature] = useState("");
  const currentSignature = `${base64}\0${reason}`;
  const previewIsCurrent = isCurrentImportPreview(state.status, previewSignature, currentSignature);
  const workflowStatus = state.status === "preview" && !previewIsCurrent ? "idle" : state.status;

  function preview(formData: FormData) {
    formData.set("intent", "preview");
    formData.set("xlsxBase64", base64);
    formData.set("reason", reason);
    setPreviewSignature(currentSignature);
    formAction(formData);
  }

  function commit(formData: FormData) {
    formData.set("intent", "commit");
    formData.set("xlsxBase64", base64);
    formData.set("reason", reason);
    formData.set("previewToken", state.previewToken ?? "");
    formAction(formData);
  }

  return (
    <Card className="min-w-0 border-brand-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5" />
          อัปเดตข้อมูลนักเรียนจาก DMC (.xlsx)
        </CardTitle>
        <CardDescription>
          ใช้ DMC เป็นข้อมูลหลักเพื่อเพิ่มหรืออัปเดตนักเรียน ทะเบียน ห้องเรียน ที่อยู่ ผู้ปกครอง สุขภาพ และความด้อยโอกาส
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        <ImportWorkflowSteps label="ขั้นตอนอัปเดตข้อมูลนักเรียนจาก DMC" status={workflowStatus} />

        <div className="rounded-md border border-brand-border bg-brand-soft p-4 text-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-foreground" />
            <div>
              <p className="font-medium text-brand-foreground">DMC เป็นแหล่งข้อมูลหลักสำหรับการนำเข้าครั้งนี้</p>
              <p className="mt-1 text-muted-foreground">ข้อมูลเดิมจะถูกเขียนทับตาม DMC นักเรียนใหม่จะถูกเพิ่มและลงทะเบียนในห้องที่ระบุโดยยังไม่กำหนดเลขที่ ส่วนเลขบัตรซ้ำกับนักเรียนคนอื่นจะยังถูกบล็อกเพื่อป้องกันข้อมูลปะปน</p>
            </div>
          </div>
        </div>

        {state.status === "success" && state.summary ? (
          <section aria-live="polite" className="rounded-md border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-medium text-emerald-950">อัปเดตข้อมูล DMC สำเร็จ</p>
                <p className="mt-1 text-emerald-900">เพิ่ม {state.summary.created} คน · อัปเดต {state.summary.updated} คน · ย้ายห้อง {state.summary.moved} คน · ข้าม {state.summary.skipped} คน</p>
              </div>
            </div>
          </section>
        ) : null}

        {state.errors.length ? (
          <section aria-live="assertive" className="rounded-md border border-red-200 bg-red-50/60 p-4 text-sm" role="alert">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <div>
                <p className="font-medium text-red-900">ยังนำเข้าไม่ได้ กรุณาตรวจสอบข้อมูล</p>
                <ul className="mt-2 space-y-1 text-red-800">
                  {state.errors.slice(0, 12).map((error, index) => <li key={`${error.row ?? "all"}-${index}`}>{error.message}</li>)}
                </ul>
                {state.errors.length > 12 ? (
                  <details className="mt-3 text-red-800">
                    <summary className="cursor-pointer font-medium">ดูข้อผิดพลาดที่เหลืออีก {state.errors.length - 12} รายการ</summary>
                    <ul className="mt-2 space-y-1">
                      {state.errors.slice(12).map((error, index) => <li key={`${error.row ?? "all"}-${index + 12}`}>{error.message}</li>)}
                    </ul>
                  </details>
                ) : null}
                <Button asChild className="mt-3" size="sm" variant="outline">
                  <a href="#dmc-import-source">กลับไปแก้ไฟล์หรือเหตุผล</a>
                </Button>
              </div>
            </div>
          </section>
        ) : null}

        {state.status === "preview" && !previewIsCurrent ? (
          <section aria-live="polite" className="rounded-md border border-brand-border bg-brand-soft p-4 text-sm text-brand-foreground">
            ไฟล์หรือเหตุผลเปลี่ยนหลังตรวจสอบ กรุณากดตรวจสอบข้อมูลอีกครั้งก่อนยืนยันนำเข้า
          </section>
        ) : null}

        {previewIsCurrent && state.summary && state.previewToken ? (
          <section className="rounded-md border border-brand-border bg-brand-soft p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-medium text-brand-foreground">ตรวจสอบแล้ว พร้อมนำเข้า {state.summary.total} คน</p>
                <p className="mt-1 text-sm text-brand-foreground">เพิ่ม {state.summary.created} คน · อัปเดต {state.summary.updated} คน · ย้ายห้อง {state.summary.moved} คน · ข้าม {state.summary.skipped} คน</p>
                <p className="mt-1 text-sm text-muted-foreground">กรุณาตรวจตัวอย่างด้านล่างก่อนยืนยัน ข้อมูลที่บันทึกจะมี audit log</p>
                <p className="mt-1 text-xs text-muted-foreground">หากยอดหรือข้อมูลไม่ถูกต้อง ให้เลือกไฟล์ที่แก้แล้ว Preview ใหม่ หลังนำเข้าจริงให้แก้ผ่านทะเบียนกลาง หรือกู้คืนจาก backup ที่ตรวจสอบแล้วโดยผู้ดูแลระบบ</p>
              </div>
              <form action={commit}>
                <CommitButton />
              </form>
            </div>
            <div className="mt-4 max-h-64 overflow-auto rounded-md border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-muted text-muted-foreground">
                  <tr><th className="px-3 py-2 font-medium">แถว</th><th className="px-3 py-2 font-medium">การทำงาน</th><th className="px-3 py-2 font-medium">รหัส</th><th className="px-3 py-2 font-medium">การเปลี่ยนแปลง</th></tr>
                </thead>
                <tbody>
                  {state.previewRows.map((row) => (
                    <tr className="border-t" key={`${row.row}-${row.key}`}>
                      <td className="px-3 py-2 tabular-nums">{row.row}</td>
                      <td className="px-3 py-2">{row.action === "create" ? "เพิ่มใหม่" : row.action === "skip" ? "ข้าม" : "อัปเดต"}</td>
                      <td className="px-3 py-2 font-medium">{row.key}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">แสดงรายการครบทั้ง {state.summary.total} คน เลื่อนในตารางเพื่อตรวจสอบก่อนยืนยัน</p>
          </section>
        ) : null}

        <form action={preview} className="space-y-4 scroll-mt-28" id="dmc-import-source">
          <label className="space-y-1.5 text-sm font-medium">
            <span>ไฟล์ Excel ที่ Export จาก DMC</span>
            <Input
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                setBase64(""); setFileName(""); setFileError("");
                if (!file) return;
                if (file.size > DMC_MAX_XLSX_BYTES) { setFileError("ไฟล์ต้องมีขนาดไม่เกิน 500 KB"); return; }
                setIsReading(true);
                try { setBase64(await fileAsBase64(file)); setFileName(file.name); }
                catch { setFileError("ไม่สามารถอ่านไฟล์นี้ได้ กรุณาเลือกไฟล์ .xlsx ใหม่"); }
                finally { setIsReading(false); }
              }}
              type="file"
            />
            {fileName ? <span className="block text-sm text-muted-foreground">เลือกแล้ว: {fileName}</span> : null}
            {fileError ? <span className="block text-sm text-red-700">{fileError}</span> : null}
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            <span>เหตุผลการนำเข้า</span>
            <Input onChange={(event) => setReason(event.currentTarget.value)} placeholder="เช่น อัปเดตข้อมูลจาก DMC ภาคเรียนที่ 2/2569" required value={reason} />
          </label>
          <PreviewButton disabled={!base64 || isReading} />
        </form>
      </CardContent>
    </Card>
  );
}

function PreviewButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return <Button className="min-h-11 w-full sm:w-auto" disabled={disabled || pending} type="submit" variant="outline">{pending ? <><LoaderCircle className="h-5 w-5 animate-spin" />กำลังตรวจไฟล์</> : "Preview และตรวจสอบข้อมูล"}</Button>;
}

function CommitButton() {
  const { pending } = useFormStatus();
  return (
    <Button className="min-h-11 w-full sm:w-auto" disabled={pending} onClick={(event) => {
      if (!window.confirm("ยืนยันอัปเดตข้อมูลนักเรียนจากไฟล์ DMC ชุดนี้ใช่ไหม?")) event.preventDefault();
    }} type="submit">
      {pending ? <><LoaderCircle className="h-5 w-5 animate-spin" />กำลังอัปเดต</> : "ยืนยันอัปเดตข้อมูลจริง"}
    </Button>
  );
}
