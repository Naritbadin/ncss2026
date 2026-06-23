"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { useFormStatus } from "react-dom";

import { importWorkflowAction, type ImportKind, type ImportWorkflowState } from "@/actions/import-export";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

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
  const summary = state.summary;

  return (
    <Card>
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
      <CardContent className="space-y-4">
        {state.status === "success" && summary ? (
          <ResultPanel created={summary.created} total={summary.total} updated={summary.updated} />
        ) : null}

        {state.errors.length ? <ErrorPanel errors={state.errors} /> : null}

        {state.status === "preview" && summary ? (
          <PreviewPanel
            csv={state.csv ?? ""}
            kind={kind}
            previewRows={state.previewRows}
            reason={state.reason ?? ""}
            total={summary.total}
            created={summary.created}
            updated={summary.updated}
            formAction={formAction}
          />
        ) : null}

        <form action={formAction} className="space-y-4">
          <input name="kind" type="hidden" value={kind} />
          <input name="intent" type="hidden" value="preview" />

          <div className="rounded-md border bg-muted/40 p-4 text-sm">
            <p className="font-medium">คอลัมน์ที่รองรับ</p>
            <p className="mt-1 break-words text-muted-foreground">{supportedColumns}</p>
          </div>

          <label className="space-y-1.5 text-sm font-medium">
            <span>ไฟล์ CSV UTF-8</span>
            <Input accept=".csv,text/csv" name="csvFile" type="file" />
          </label>

          <label className="space-y-1.5 text-sm font-medium">
            <span>หรือวางข้อมูล CSV</span>
            <textarea
              className="min-h-44 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              defaultValue={state.csv || sampleCsv}
              name="csv"
            />
          </label>

          <label className="space-y-1.5 text-sm font-medium">
            <span>เหตุผลการนำเข้า</span>
            <Input
              defaultValue={state.reason ?? ""}
              name="reason"
              placeholder="เช่น นำเข้าข้อมูลจากทะเบียนกลางรอบต้นปีการศึกษา"
              required
            />
          </label>

          <PreviewButton />
        </form>
      </CardContent>
    </Card>
  );
}

function PreviewButton() {
  const { pending } = useFormStatus();
  return (
    <Button disabled={pending} type="submit" variant="outline">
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

function ErrorPanel({ errors }: { errors: ImportWorkflowState["errors"] }) {
  return (
    <section className="rounded-md border border-red-200 bg-red-50/60 p-4 text-sm">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
        <div>
          <p className="font-medium text-red-900">ยังนำเข้าไม่ได้ กรุณาตรวจสอบข้อมูล</p>
          <ul className="mt-2 space-y-1 text-red-800">
            {errors.slice(0, 8).map((error, index) => (
              <li key={`${error.row ?? "all"}-${index}`}>{error.message}</li>
            ))}
          </ul>
          {errors.length > 8 ? <p className="mt-2 text-red-800">และข้อผิดพลาดอื่นอีก {errors.length - 8} รายการ</p> : null}
        </div>
      </div>
    </section>
  );
}

function ResultPanel({ created, total, updated }: { created: number; total: number; updated: number }) {
  return (
    <section className="rounded-md border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
        <div>
          <p className="font-medium text-emerald-950">นำเข้าข้อมูลสำเร็จ</p>
          <p className="mt-1 text-emerald-900">
            ทั้งหมด {total} รายการ · เพิ่มใหม่ {created} รายการ · อัปเดต {updated} รายการ
          </p>
        </div>
      </div>
    </section>
  );
}

function PreviewPanel({
  created,
  csv,
  formAction,
  kind,
  previewRows,
  reason,
  total,
  updated,
}: {
  created: number;
  csv: string;
  formAction: (formData: FormData) => void;
  kind: ImportKind;
  previewRows: ImportWorkflowState["previewRows"];
  reason: string;
  total: number;
  updated: number;
}) {
  return (
    <section className="rounded-md border border-brand-border bg-brand-soft p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-medium text-brand-foreground">ตรวจสอบแล้ว พร้อมนำเข้า</p>
          <p className="mt-1 text-sm text-muted-foreground">
            ทั้งหมด {total} รายการ · เพิ่มใหม่ {created} รายการ · อัปเดต {updated} รายการ
          </p>
        </div>
        <form action={formAction}>
          <input name="kind" type="hidden" value={kind} />
          <input name="intent" type="hidden" value="commit" />
          <input name="reason" type="hidden" value={reason} />
          <textarea className="hidden" name="csv" readOnly value={csv} />
          <CommitButton />
        </form>
      </div>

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
