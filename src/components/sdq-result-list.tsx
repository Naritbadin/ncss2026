import { BarChart3, ChevronDown } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatThaiDate } from "@/lib/school-time";

export type SdqResultListItem = {
  conduct_result: string | null;
  emotional_result: string | null;
  evaluator_name?: string | null;
  evaluator_role: "student" | "parent" | "teacher";
  hyperactivity_result: string | null;
  id: number;
  impact_result: string | null;
  peer_result: string | null;
  prosocial_result: string | null;
  round_name: string;
  submitted_date: string;
  total_difficulties_result: string | null;
  total_difficulties_score: number | null;
};

const roleLabels = {
  parent: "ผู้ปกครอง",
  student: "นักเรียน",
  teacher: "ครู",
};

export function SdqResultList({ items }: { items: SdqResultListItem[] }) {
  if (!items.length) {
    return (
      <EmptyState
        icon={BarChart3}
        title="ยังไม่มีผลการประเมิน"
        description="ผลจะแสดงเมื่อมีการส่งแบบประเมินในรอบที่เปิดใช้งาน"
      />
    );
  }

  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <details className="group overflow-hidden rounded-lg border bg-card" key={item.id}>
          <summary className="flex min-h-16 cursor-pointer list-none flex-col gap-3 px-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 sm:flex-row sm:items-center sm:justify-between [&::-webkit-details-marker]:hidden">
            <div className="min-w-0">
              <p className="font-semibold">{item.round_name}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {roleLabels[item.evaluator_role]}
                {item.evaluator_name ? ` · ${item.evaluator_name}` : ""}
                {` · ${formatThaiDate(item.submitted_date)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <StatusBadge status={item.total_difficulties_result ?? "-"} />
              <span className="text-sm text-muted-foreground">คะแนน {item.total_difficulties_score ?? "-"}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
            </div>
          </summary>
          <div className="border-t px-4 py-4">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <ResultItem label="ด้านอารมณ์" value={item.emotional_result} />
              <ResultItem label="ด้านความประพฤติ" value={item.conduct_result} />
              <ResultItem label="ด้านสมาธิ/อยู่ไม่นิ่ง" value={item.hyperactivity_result} />
              <ResultItem label="ด้านความสัมพันธ์กับเพื่อน" value={item.peer_result} />
              <ResultItem label="ด้านสัมพันธภาพทางสังคม" value={item.prosocial_result} />
              <ResultItem label="ผลกระทบ" value={item.impact_result} />
            </dl>
          </div>
        </details>
      ))}
    </div>
  );
}

function ResultItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1"><StatusBadge status={value ?? "-"} /></dd>
    </div>
  );
}
