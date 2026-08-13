"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { useFormStatus } from "react-dom";

import { importWorkflowAction, type ImportKind, type ImportWorkflowState } from "@/actions/import-export";
import { ImportWorkflowSteps } from "@/components/import-workflow-steps";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isCurrentImportPreview } from "@/lib/import-workflow-progress";

const initialState: ImportWorkflowState = {
  errors: [],
  previewRows: [],
  status: "idle",
};

export function ImportWorkflowCard({
  description,
  kind,
  sampleCsv,
  supportedColumns,
  templateHref,
  title,
}: {
  description: string;
  kind: ImportKind;
  sampleCsv: string;
  supportedColumns: string;
  templateHref: string;
  title: string;
}) {
  const [state, formAction] = useActionState(importWorkflowAction, { ...initialState, kind });
  const [csvInput, setCsvInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [fileError, setFileError] = useState("");
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [previewSignature, setPreviewSignature] = useState("");
  const summary = state.summary;
  const currentSignature = `${csvInput}\0${reasonInput}`;
  const previewIsCurrent = isCurrentImportPreview(state.status, previewSignature, currentSignature);
  const workflowStatus = state.status === "preview" && !previewIsCurrent ? "idle" : state.status;
  const sourceId = `import-${kind}-source`;

  function submitPreview(formData: FormData) {
    formData.set("kind", kind);
    formData.set("intent", "preview");
    formData.set("csv", csvInput);
    formData.set("reason", reasonInput);
    setPreviewSignature(currentSignature);
    formAction(formData);
  }

  function submitCommit(formData: FormData) {
    formData.set("kind", kind);
    formData.set("intent", "commit");
    formData.set("csv", csvInput);
    formData.set("reason", reasonInput);
    formData.set("previewToken", state.previewToken ?? "");
    formAction(formData);
  }

  return (
    <Card className="min-w-0">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Button asChild className="w-full sm:w-auto" variant="outline">
          <a download href={templateHref}>
            <FileSpreadsheet className="h-4 w-4" />
            Template
          </a>
        </Button>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        <ImportWorkflowSteps label={`ขั้นตอน${title}`} status={workflowStatus} />

        {state.status === "success" && summary ? (
          <ResultPanel created={summary.created} kind={kind} skipped={summary.skipped} total={summary.total} updated={summary.updated} />
        ) : null}

        {state.errors.length ? <ErrorPanel errors={state.errors} sourceId={sourceId} /> : null}

        {state.status === "preview" && !previewIsCurrent ? (
          <section aria-live="polite" className="rounded-md border border-brand-border bg-brand-soft p-4 text-sm text-brand-foreground">
            ไฟล์หรือเหตุผลเปลี่ยนหลังตรวจสอบ กรุณากดตรวจสอบข้อมูลอีกครั้งก่อนยืนยันนำเข้า
          </section>
        ) : null}

        {previewIsCurrent && summary && state.previewToken ? (
          <PreviewPanel
            previewRows={state.previewRows}
            total={summary.total}
            created={summary.created}
            skipped={summary.skipped}
            updated={summary.updated}
            formAction={submitCommit}
          />
        ) : null}

        <form action={submitPreview} className="min-w-0 space-y-4 scroll-mt-28" id={sourceId}>
          <div className="rounded-md border bg-muted/40 p-4 text-sm">
            <p className="font-medium">คอลัมน์ที่รองรับ</p>
            <p className="mt-1 break-words text-muted-foreground">{supportedColumns}</p>
          </div>

          <details className="rounded-md border bg-white p-4 text-sm">
            <summary className="cursor-pointer font-medium">ดูตัวอย่างรูปแบบ CSV</summary>
            <pre className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 text-xs">
              {sampleCsv}
            </pre>
            <p className="mt-2 text-muted-foreground">ตัวอย่างนี้ใช้ดูโครงสร้างเท่านั้น ระบบจะไม่นำเข้าจนกว่าจะเลือกไฟล์หรือวางข้อมูลจริง</p>
          </details>

          <label className="space-y-1.5 text-sm font-medium">
            <span>ไฟล์ CSV UTF-8</span>
            <Input
              accept=".csv,text/csv"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                setFileError("");
                setIsReadingFile(true);
                try {
                  setCsvInput(await file.text());
                } catch {
                  setFileError("ไม่สามารถอ่านไฟล์นี้ได้ กรุณาเลือกไฟล์ CSV ใหม่");
                } finally {
                  setIsReadingFile(false);
                }
              }}
              type="file"
            />
            {fileError ? <span className="block text-sm text-red-700">{fileError}</span> : null}
          </label>

          <label className="space-y-1.5 text-sm font-medium">
            <span>หรือวางข้อมูล CSV</span>
            <textarea
              className="min-h-44 w-full min-w-0 max-w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              name="csv"
              onChange={(event) => setCsvInput(event.currentTarget.value)}
              placeholder="วางข้อมูล CSV ที่นี่ หรือเลือกไฟล์ด้านบน"
              value={csvInput}
            />
          </label>

          <label className="space-y-1.5 text-sm font-medium">
            <span>เหตุผลการนำเข้า</span>
            <Input
              name="reason"
              onChange={(event) => setReasonInput(event.currentTarget.value)}
              placeholder="เช่น นำเข้าข้อมูลจากทะเบียนกลางรอบต้นปีการศึกษา"
              required
              value={reasonInput}
            />
          </label>

          <PreviewButton disabled={isReadingFile || !csvInput.trim()} />
        </form>
      </CardContent>
    </Card>
  );
}

function PreviewButton({ disabled = false }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button disabled={disabled || pending} type="submit" variant="outline">
      {pending ? (
        <>
          <LoaderCircle className="h-5 w-5 animate-spin" />
          กำลังตรวจไฟล์
        </>
      ) : (
        "ตรวจสอบข้อมูลก่อนนำเข้า"
      )}
    </Button>
  );
}

function CommitButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm("ยืนยันนำเข้าข้อมูลชุดนี้ใช่ไหม? ระบบจะบันทึกข้อมูลจริงและสร้าง audit log")) {
          event.preventDefault();
        }
      }}
      type="submit"
    >
      {pending ? (
        <>
          <LoaderCircle className="h-5 w-5 animate-spin" />
          กำลังนำเข้า
        </>
      ) : (
        "ยืนยันนำเข้าข้อมูลจริง"
      )}
    </Button>
  );
}

function ErrorPanel({ errors, sourceId }: { errors: ImportWorkflowState["errors"]; sourceId: string }) {
  return (
    <section aria-live="assertive" className="rounded-md border border-red-200 bg-red-50/60 p-4 text-sm" role="alert">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
        <div>
          <p className="font-medium text-red-900">ยังนำเข้าไม่ได้ กรุณาตรวจสอบข้อมูล</p>
          <ul className="mt-2 space-y-1 text-red-800">
            {errors.slice(0, 8).map((error, index) => (
              <li key={`${error.row ?? "all"}-${index}`}>{error.message}</li>
            ))}
          </ul>
          {errors.length > 8 ? (
            <details className="mt-3 text-red-800">
              <summary className="cursor-pointer font-medium">ดูข้อผิดพลาดที่เหลืออีก {errors.length - 8} รายการ</summary>
              <ul className="mt-2 space-y-1">
                {errors.slice(8).map((error, index) => <li key={`${error.row ?? "all"}-${index + 8}`}>{error.message}</li>)}
              </ul>
            </details>
          ) : null}
          <Button asChild className="mt-3" size="sm" variant="outline">
            <a href={`#${sourceId}`}>กลับไปแก้ไฟล์หรือเหตุผล</a>
          </Button>
        </div>
      </div>
    </section>
  );
}

function ResultPanel({
  created,
  kind,
  skipped,
  total,
  updated,
}: {
  created: number;
  kind: ImportKind;
  skipped: number;
  total: number;
  updated: number;
}) {
  return (
    <section className="rounded-md border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
        <div>
          <p className="font-medium text-emerald-950">นำเข้าข้อมูลสำเร็จ</p>
          <p className="mt-1 text-emerald-900">
            ทั้งหมด {total} รายการ · เพิ่มใหม่ {created} รายการ · อัปเดต {updated} รายการ · ข้าม {skipped} รายการ
          </p>
          {kind === "staff" && created > 0 ? (
            <p className="mt-1 text-emerald-900">
              บัญชีใหม่ยังเข้าสู่ระบบไม่ได้จนกว่าผู้ดูแลจะตั้งรหัสผ่านจากเมนูรีเซ็ตรหัสผ่าน
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function PreviewPanel({
  created,
  formAction,
  previewRows,
  skipped,
  total,
  updated,
}: {
  created: number;
  formAction: (formData: FormData) => void;
  previewRows: ImportWorkflowState["previewRows"];
  skipped: number;
  total: number;
  updated: number;
}) {
  return (
    <section className="rounded-md border border-brand-border bg-brand-soft p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-medium text-brand-foreground">ตรวจสอบแล้ว พร้อมนำเข้า</p>
          <p className="mt-1 text-sm text-muted-foreground">
            ทั้งหมด {total} รายการ · เพิ่มใหม่ {created} รายการ · อัปเดต {updated} รายการ · ข้าม {skipped} รายการ
          </p>
        </div>
        <form action={formAction}>
          <CommitButton />
        </form>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">หากยอดหรือข้อมูลไม่ถูกต้อง ให้กลับไปแก้ไฟล์แล้ว Preview ใหม่ก่อนยืนยัน หลังนำเข้าจริงให้แก้ผ่านทะเบียนกลาง หรือกู้คืนจาก backup ที่ตรวจสอบแล้วโดยผู้ดูแลระบบ</p>

      <div className="mt-4 max-h-64 overflow-auto rounded-md border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">แถว</th>
              <th className="px-3 py-2 font-medium">การทำงาน</th>
              <th className="px-3 py-2 font-medium">รหัส/บัญชี</th>
              <th className="px-3 py-2 font-medium">รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            {previewRows.map((row) => (
              <tr className="border-t" key={`${row.row}-${row.key}`}>
                <td className="px-3 py-2 tabular-nums">{row.row}</td>
                <td className="px-3 py-2">
                  <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium">
                    {row.action === "create" ? "เพิ่มใหม่" : "อัปเดต"}
                  </span>
                </td>
                <td className="px-3 py-2 font-medium">{row.key}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > previewRows.length ? (
        <p className="mt-2 text-xs text-muted-foreground">แสดงตัวอย่าง 30 รายการแรกจากทั้งหมด {total} รายการ</p>
      ) : null}
    </section>
  );
}
