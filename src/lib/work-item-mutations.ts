import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

import {
  assertWorkItemTransition,
  type WorkItemStatus,
} from "./work-management.ts";

type WorkItemMutationConnection = Pick<PoolConnection, "execute">;

export async function persistWorkItemStatus(
  connection: WorkItemMutationConnection,
  id: number,
  status: WorkItemStatus,
  actorId: number,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT status FROM work_items WHERE id=:id LIMIT 1 FOR UPDATE`,
    { id },
  );
  if (!rows[0]) throw new Error("WORK_ITEM_NOT_FOUND");
  const previousStatus = String(rows[0].status) as WorkItemStatus;
  assertWorkItemTransition(previousStatus, status);
  if (previousStatus === status) return { changed: false, previousStatus };

  if (status === "completed") {
    await connection.execute(
      `UPDATE work_items
       SET status='completed',completed_at=NOW(),completed_by_user_id=:actorId,
           updated_by_user_id=:actorId
       WHERE id=:id`,
      { actorId, id },
    );
  } else {
    await connection.execute(
      `UPDATE work_items
       SET status='in_progress',completed_at=NULL,completed_by_user_id=NULL,
           updated_by_user_id=:actorId
       WHERE id=:id`,
      { actorId, id },
    );
  }

  return { changed: true, previousStatus };
}

export async function persistWorkItemHidden(
  connection: WorkItemMutationConnection,
  id: number,
  isHidden: boolean,
  actorId: number,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT is_hidden FROM work_items WHERE id=:id LIMIT 1 FOR UPDATE`,
    { id },
  );
  if (!rows[0]) throw new Error("WORK_ITEM_NOT_FOUND");
  const previouslyHidden = Boolean(rows[0].is_hidden);
  if (previouslyHidden === isHidden) return { changed: false, previouslyHidden };

  if (isHidden) {
    await connection.execute(
      `UPDATE work_items
       SET is_hidden=1,hidden_at=NOW(),hidden_by_user_id=:actorId,
           updated_by_user_id=:actorId
       WHERE id=:id`,
      { actorId, id },
    );
  } else {
    await connection.execute(
      `UPDATE work_items
       SET is_hidden=0,hidden_at=NULL,hidden_by_user_id=NULL,
           updated_by_user_id=:actorId
       WHERE id=:id`,
      { actorId, id },
    );
  }

  return { changed: true, previouslyHidden };
}
