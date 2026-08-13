export type SdqClassroomFocus = "all" | "attention" | "incomplete" | "risk";
export type SdqTableView = "all" | "attention" | "completion";

export type SdqClassroomSignal = {
  id: number;
  name: string;
  parentDone: number;
  problemCount: number;
  riskCount: number;
  studentDone: number;
  teacherDone: number;
  totalStudents: number;
};

export type SdqStudentFocus = "all" | "attention" | "incomplete" | "risk";

export type SdqStudentSignal = {
  id: number;
  name: string;
  parentResult: string | null;
  studentResult: string | null;
  teacherResult: string | null;
};

export function normalizeSdqClassroomFocus(value: string | undefined): SdqClassroomFocus {
  return value === "all" || value === "incomplete" || value === "risk" ? value : "attention";
}

export function normalizeSdqReportQuery(value: string | undefined) {
  return (value ?? "").trim().slice(0, 80);
}

export function normalizeSdqTableView(value: string | undefined): SdqTableView {
  return value === "all" || value === "completion" ? value : "attention";
}

export function sdqClassroomReasons(room: SdqClassroomSignal) {
  const reasons: string[] = [];
  if (room.problemCount > 0) reasons.push(`มีปัญหา ${room.problemCount.toLocaleString("th-TH")} คน`);
  if (room.riskCount > 0) reasons.push(`กลุ่มเสี่ยง ${room.riskCount.toLocaleString("th-TH")} คน`);

  const missingStudent = Math.max(0, room.totalStudents - room.studentDone);
  const missingParent = Math.max(0, room.totalStudents - room.parentDone);
  const missingTeacher = Math.max(0, room.totalStudents - room.teacherDone);
  if (missingStudent > 0) reasons.push(`นักเรียนยังไม่ส่ง ${missingStudent.toLocaleString("th-TH")} คน`);
  if (missingParent > 0) reasons.push(`ผู้ปกครองยังไม่ส่ง ${missingParent.toLocaleString("th-TH")} คน`);
  if (missingTeacher > 0) reasons.push(`ครูยังไม่ส่ง ${missingTeacher.toLocaleString("th-TH")} คน`);
  return reasons;
}

function hasIncompleteAssessment(room: SdqClassroomSignal) {
  return room.studentDone < room.totalStudents
    || room.parentDone < room.totalStudents
    || room.teacherDone < room.totalStudents;
}

export function prioritizeSdqClassrooms<T extends SdqClassroomSignal>(rooms: readonly T[]) {
  return [...rooms].sort((left, right) => {
    const problemDifference = right.problemCount - left.problemCount;
    if (problemDifference) return problemDifference;
    const riskDifference = right.riskCount - left.riskCount;
    if (riskDifference) return riskDifference;

    const leftMissing = (left.totalStudents - left.studentDone) + (left.totalStudents - left.parentDone) + (left.totalStudents - left.teacherDone);
    const rightMissing = (right.totalStudents - right.studentDone) + (right.totalStudents - right.parentDone) + (right.totalStudents - right.teacherDone);
    if (leftMissing !== rightMissing) return rightMissing - leftMissing;
    return left.name.localeCompare(right.name, "th");
  });
}

export function filterSdqClassrooms<T extends SdqClassroomSignal>(rooms: readonly T[], focus: SdqClassroomFocus) {
  const filtered = rooms.filter((room) => {
    if (focus === "risk") return room.problemCount > 0 || room.riskCount > 0;
    if (focus === "incomplete") return hasIncompleteAssessment(room);
    if (focus === "attention") return room.problemCount > 0 || room.riskCount > 0 || hasIncompleteAssessment(room);
    return true;
  });
  return prioritizeSdqClassrooms(filtered);
}

export function filterSdqClassroomsByQuery<T extends SdqClassroomSignal>(rooms: readonly T[], query: string) {
  const normalized = normalizeSdqReportQuery(query).toLocaleLowerCase("th-TH");
  if (!normalized) return [...rooms];
  return rooms.filter((room) => room.name.toLocaleLowerCase("th-TH").includes(normalized));
}

export function normalizeSdqStudentFocus(value: string | undefined): SdqStudentFocus {
  return value === "all" || value === "incomplete" || value === "risk" ? value : "attention";
}

export function sdqResultFromSeverity(value: number | null) {
  if (value === null) return null;
  if (Number(value) >= 2) return "มีปัญหา";
  if (Number(value) === 1) return "เสี่ยง";
  return "ปกติ";
}

const evaluatorLabels = {
  parentResult: "ผู้ปกครอง",
  studentResult: "นักเรียน",
  teacherResult: "ครู",
} as const;

const evaluatorOrder = ["studentResult", "parentResult", "teacherResult"] as const;

export function sdqStudentReasons(student: SdqStudentSignal) {
  const reasons: string[] = [];
  for (const key of evaluatorOrder) {
    const result = student[key];
    if (result === "มีปัญหา" || result === "เสี่ยง") reasons.push(`${evaluatorLabels[key]}: ${result}`);
    if (!result) reasons.push(`${evaluatorLabels[key]}ยังไม่ส่ง`);
  }
  return reasons;
}

function studentRiskSeverity(student: SdqStudentSignal) {
  const results = evaluatorOrder.map((key) => student[key]);
  if (results.includes("มีปัญหา")) return 2;
  if (results.includes("เสี่ยง")) return 1;
  return 0;
}

function hasIncompleteStudentAssessment(student: SdqStudentSignal) {
  return evaluatorOrder.some((key) => !student[key]);
}

export function prioritizeSdqStudents<T extends SdqStudentSignal>(students: readonly T[]) {
  return [...students].sort((left, right) => {
    const severityDifference = studentRiskSeverity(right) - studentRiskSeverity(left);
    if (severityDifference) return severityDifference;
    const missingDifference = evaluatorOrder.filter((key) => !right[key]).length - evaluatorOrder.filter((key) => !left[key]).length;
    if (missingDifference) return missingDifference;
    return left.name.localeCompare(right.name, "th");
  });
}

export function filterSdqStudents<T extends SdqStudentSignal>(students: readonly T[], focus: SdqStudentFocus) {
  const filtered = students.filter((student) => {
    if (focus === "risk") return studentRiskSeverity(student) > 0;
    if (focus === "incomplete") return hasIncompleteStudentAssessment(student);
    if (focus === "attention") return studentRiskSeverity(student) > 0 || hasIncompleteStudentAssessment(student);
    return true;
  });
  return prioritizeSdqStudents(filtered);
}

export function filterSdqStudentsByQuery<T extends SdqStudentSignal & { studentCode?: string }>(students: readonly T[], query: string) {
  const normalized = normalizeSdqReportQuery(query).toLocaleLowerCase("th-TH");
  if (!normalized) return [...students];
  return students.filter((student) => (
    student.name.toLocaleLowerCase("th-TH").includes(normalized)
    || (student.studentCode ?? "").toLocaleLowerCase("th-TH").includes(normalized)
  ));
}
