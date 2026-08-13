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
  isCompleteMatch,
  moved,
  previousStatusCode,
}: {
  action: DmcImportClassification["action"];
  isCompleteMatch: boolean;
  moved: boolean;
  previousStatusCode: string | null;
}): "create" | "update" | "skip" {
  if (action === "create") return "create";
  return isCompleteMatch && !moved && previousStatusCode === "studying" ? "skip" : "update";
}
