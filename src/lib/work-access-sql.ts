import type { StaffSystemRole } from "./staff-role.ts";

function alias(value: string) { if (!/^[a-z_]+$/.test(value)) throw new Error("INVALID_SQL_ALIAS"); return value; }
export function workReadScope(role: StaffSystemRole, table = "w") {
  const w = alias(table);
  if (role === "admin" || role === "executive") return "TRUE";
  return `(EXISTS (SELECT 1 FROM work_item_assignees access_wa WHERE access_wa.work_item_id=${w}.id AND access_wa.user_id=:actorId)
    OR EXISTS (SELECT 1 FROM work_group_members access_wg WHERE access_wg.work_group_id=${w}.work_group_id AND access_wg.user_id=:actorId))`;
}
export function documentReadScope(role: StaffSystemRole, table = "d") {
  const d = alias(table);
  if (role === "admin" || role === "executive") return "TRUE";
  return `(EXISTS (SELECT 1 FROM incoming_document_assignees access_da WHERE access_da.incoming_document_id=${d}.id AND access_da.user_id=:actorId)
    OR EXISTS (SELECT 1 FROM work_group_members access_dg WHERE access_dg.work_group_id=${d}.work_group_id AND access_dg.user_id=:actorId)
    OR EXISTS (SELECT 1 FROM work_items access_work WHERE access_work.incoming_document_id=${d}.id AND ${workReadScope(role, "access_work")}))`;
}
