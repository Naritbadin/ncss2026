export type DmcImportClassification = {
  action: "create" | "update";
  moved: boolean;
};

export function classifyDmcStudentImport({
  existingStudentId,
  currentClassroomId,
  targetClassroomId,
}: {
  existingStudentId: number | null;
  currentClassroomId: number | null;
  targetClassroomId: number;
}): DmcImportClassification {
  if (!existingStudentId) return { action: "create", moved: false };
  return {
    action: "update",
    moved: currentClassroomId !== targetClassroomId,
  };
}

export function classifyDmcPlannedAction({
  action,
  changedFieldCount,
  moved,
  previousStatusCode,
}: {
  action: DmcImportClassification["action"];
  changedFieldCount: number;
  moved: boolean;
  previousStatusCode: string | null;
}): "create" | "update" | "skip" {
  if (action === "create") return "create";
  return changedFieldCount === 0 && !moved && previousStatusCode === "studying" ? "skip" : "update";
}
