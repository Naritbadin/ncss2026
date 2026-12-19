"use client";

import { useMemo, useState } from "react";

export type AssigneeOption = {
  id: number;
  is_active?: number;
  label: string;
};

export function AssigneePicker({ options, selectedIds }: { options: AssigneeOption[]; selectedIds: readonly number[] }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set(selectedIds.map(Number)));
  const visibleOptions = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("th-TH");
    if (!keyword) return options;
    return options.filter((person) => person.label.toLocaleLowerCase("th-TH").includes(keyword));
  }, [options, query]);
  const visibleIds = useMemo(() => new Set(visibleOptions.map((person) => Number(person.id))), [visibleOptions]);
  const selectedNames = options.filter((person) => selected.has(Number(person.id))).map((person) => person.label);

  return (
    <div className="mt-2 rounded-md border bg-surface-strong p-2">
      {[...selected]
        .filter((id) => !visibleIds.has(id))
        .map((id) => <input key={id} name="assigneeIds" type="hidden" value={id} />)}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <input
          aria-label="ค้นหาผู้รับผิดชอบ"
          className="min-h-11 w-full rounded-md border bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-sm"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ค้นหาชื่อผู้รับผิดชอบ"
          type="search"
          value={query}
        />
        <span className="text-xs text-muted-foreground">เลือกแล้ว {selected.size} คน · พบ {visibleOptions.length} คน</span>
      </div>
      {selectedNames.length ? (
        <p aria-live="polite" className="mt-2 rounded-md bg-brand-soft px-3 py-2 text-sm text-brand-foreground">
          ผู้รับผิดชอบที่เลือก: {selectedNames.join(", ")}
        </p>
      ) : null}
      <div className="mt-2 grid gap-1 rounded-md border bg-card p-1 sm:max-h-72 sm:grid-cols-2 sm:overflow-y-auto">
        {visibleOptions.length ? visibleOptions.map((person) => (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-muted" key={person.id}>
            <input checked={selected.has(Number(person.id))} onChange={(event) => {
              const checked = event.target.checked;
              setSelected((previous) => {
                const next = new Set(previous);
                if (checked) next.add(Number(person.id));
                else next.delete(Number(person.id));
                return next;
              });
            }} className="h-4 w-4 accent-primary" name="assigneeIds" type="checkbox" value={person.id} />
            <span className="min-w-0 flex-1 truncate">{person.label}</span>
            {person.is_active === 0 ? <span className="shrink-0 text-xs text-amber-700">หมดสิทธิ์แล้ว</span> : null}
          </label>
        )) : <p className="col-span-full px-3 py-4 text-center text-sm text-muted-foreground">ไม่พบชื่อที่ค้นหา</p>}
      </div>
    </div>
  );
}
