export type DirectoryType = "staff" | "students";

export function directoryType(value?: string): DirectoryType {
  return value === "staff" ? "staff" : "students";
}

export function directoryQuery(value?: string) {
  return String(value ?? "").trim().slice(0, 100);
}

export function resolveStaffPosition({
  catalogPosition,
  legacyPosition,
  personnelType,
  role,
}: {
  catalogPosition?: string | null;
  legacyPosition?: string | null;
  personnelType?: string | null;
  role: "admin" | "executive" | "teacher" | "trainee";
}) {
  const catalog = String(catalogPosition ?? "").trim();
  if (catalog) return catalog;

  const legacy = String(legacyPosition ?? "").trim();
  const classroomLike = /^(?:อ|ป|ม)\.\d+(?:\/\d+)?$/u.test(legacy);
  if (legacy && !classroomLike) return legacy;

  const personnel = String(personnelType ?? "").trim();
  if (personnel) return personnel;
  if (role === "executive") return "ผู้บริหาร";
  if (role === "admin") return "ผู้ดูแลระบบ";
  if (role === "trainee") return "นักศึกษาฝึกสอน";
  return "ครู/บุคลากร";
}
