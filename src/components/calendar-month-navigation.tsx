import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { adjacentCalendarMonth } from "@/lib/calendar-month";

export function CalendarMonthNavigation({ month, pathname }: { month: string; pathname: string }) {
  return (
    <nav aria-label="เลือกเดือนปฏิทิน" className="flex items-center gap-2 rounded-xl bg-card p-3 shadow-sm">
      <Button aria-label="เดือนก่อน" asChild size="icon" variant="outline">
        <a href={`${pathname}?month=${adjacentCalendarMonth(month, -1)}`}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></a>
      </Button>
      <form className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-2 sm:max-w-xs">
        <label className="sr-only" htmlFor="calendar-month">เลือกเดือน</label>
        <Input defaultValue={month} id="calendar-month" name="month" type="month" />
        <SubmitButton pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
      </form>
      <Button aria-label="เดือนถัดไป" asChild size="icon" variant="outline">
        <a href={`${pathname}?month=${adjacentCalendarMonth(month, 1)}`}><ChevronRight aria-hidden="true" className="h-4 w-4" /></a>
      </Button>
    </nav>
  );
}
