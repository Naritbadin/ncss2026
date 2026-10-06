import {
  optionalPositiveInteger,
  requiredPositiveInteger,
  requiredText,
} from "./form-validation.ts";

export type ClassroomAdvisorSelection = {
  acknowledgedMoveUserIds: number[];
  advisorUserIds: number[];
  classroomId: number;
  primaryAdvisorUserId: number | null;
  reason: string;
};

export function parseClassroomAdvisorSelection(
  formData: FormData,
): ClassroomAdvisorSelection {
  const classroomId = requiredPositiveInteger(
    formData.get("classroomId"),
    "CLASSROOM_ID",
  );
  const advisorUserIds = [
    ...new Set(
      formData
        .getAll("advisorUserIds")
        .map((value) => requiredPositiveInteger(value, "ADVISOR_USER_ID")),
    ),
  ];
  const acknowledgedMoveUserIds = [
    ...new Set(
      formData
        .getAll("acknowledgedMoveUserIds")
        .map((value) => requiredPositiveInteger(value, "ACKNOWLEDGED_MOVE_USER_ID")),
    ),
  ];
  const primaryAdvisorUserId = optionalPositiveInteger(
    formData.get("primaryAdvisorUserId"),
    "PRIMARY_ADVISOR_USER_ID",
  );
  const reason = requiredText(formData.get("reason"), "REASON", 255);

  if (advisorUserIds.length > 0 && primaryAdvisorUserId === null) {
    throw new Error("PRIMARY_ADVISOR_REQUIRED");
  }
  if (
    primaryAdvisorUserId !== null
    && !advisorUserIds.includes(primaryAdvisorUserId)
  ) {
    throw new Error("PRIMARY_ADVISOR_NOT_SELECTED");
  }

  return {
    acknowledgedMoveUserIds,
    advisorUserIds,
    classroomId,
    primaryAdvisorUserId,
    reason,
  };
}
