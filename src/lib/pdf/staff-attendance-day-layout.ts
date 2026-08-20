export type StaffAttendanceOrderRow = {
  attendance_id: number | null;
  fullname: string;
  time_in: string | null;
};

export function staffAttendancePageSequences(
  totalRows: number,
  pageIndex: number,
  pageSize = 25,
) {
  const start = pageIndex * pageSize;
  const count = Math.min(Math.max(totalRows - start, 0), pageSize);
  return Array.from({ length: count }, (_, index) => start + index + 1);
}

export function sortStaffAttendanceDayRows<T extends StaffAttendanceOrderRow>(rows: readonly T[]) {
  return [...rows].sort((left, right) => {
    const attendanceDifference = Number(left.attendance_id === null) - Number(right.attendance_id === null);
    if (attendanceDifference) return attendanceDifference;

    const timeDifference = Number(left.time_in === null) - Number(right.time_in === null);
    if (timeDifference) return timeDifference;

    const timeComparison = (left.time_in ?? "").localeCompare(right.time_in ?? "");
    if (timeComparison) return timeComparison;

    return left.fullname.localeCompare(right.fullname, "th");
  });
}
