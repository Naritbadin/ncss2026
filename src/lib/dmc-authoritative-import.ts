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
