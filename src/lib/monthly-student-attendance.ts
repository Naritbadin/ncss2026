type CalendarDay = {
  date: string;
  type: "holiday" | "school_day";
};

type DateRange = {
  end: string;
  start: string;
};

export function attendancePercentage(value: number, total: number) {
  if (!total) return null;
  return Math.round((Number(value) / Number(total)) * 1000) / 10;
}

export function formatAttendancePercentage(value: number | null) {
  return value === null ? "-" : `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
}

export function monthlyRecordedResultsDetail({
  checkedDays,
  recordedResults,
  studentCount,
}: {
  checkedDays: number;
  recordedResults: number;
  studentCount: number;
}) {
  const currentRosterBasis = studentCount * checkedDays;
  return currentRosterBasis === recordedResults
    ? `${studentCount.toLocaleString("th-TH")} คน × ${checkedDays.toLocaleString("th-TH")} วันที่เช็กชื่อ`
    : `รวมผลจาก ${checkedDays.toLocaleString("th-TH")} วันที่เช็กชื่อ`;
}

export function monthlyAttendanceSummary({
  absent,
  authorizedLate,
  checkedDays,
  expectedDays,
  late,
  leave,
  present,
  studentCount,
  total,
}: {
  absent: number;
  authorizedLate: number;
  checkedDays: number;
  expectedDays: number;
  late: number;
  leave: number;
  present: number;
  studentCount: number;
  total: number;
}) {
  return {
    absentRate: attendancePercentage(absent, total),
    attendanceRate: attendancePercentage(present + authorizedLate + late, total),
    authorizedLateRate: attendancePercentage(authorizedLate, total),
    checkedDays,
    expectedDays,
    lateRate: attendancePercentage(late, total),
    leaveRate: attendancePercentage(leave, total),
    recordedStudentDays: total,
    studentCount,
  };
}

export function countExpectedSchoolDays({
  calendarDays,
  endExclusive,
  ranges,
  start,
  through,
}: {
  calendarDays: CalendarDay[];
  endExclusive: string;
  ranges: DateRange[];
  start: string;
  through: string;
}) {
  const overrides = new Map(calendarDays.map((day) => [day.date, day.type]));
  const lastDate = through < endExclusive ? through : previousDate(endExclusive);
  if (lastDate < start) return 0;

  let count = 0;
  for (let date = start; date <= lastDate; date = nextDate(date)) {
    if (!ranges.some((range) => date >= range.start && date <= range.end)) continue;

    const override = overrides.get(date);
    if (override === "school_day") {
      count += 1;
      continue;
    }
    if (override === "holiday") continue;

    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

function nextDate(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

function previousDate(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - 1);
  return value.toISOString().slice(0, 10);
}
