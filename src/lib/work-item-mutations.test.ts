import assert from "node:assert/strict";
import test from "node:test";
import type { PoolConnection } from "mysql2/promise";

import {
  persistWorkItemHidden,
  persistWorkItemStatus,
} from "./work-item-mutations.ts";

function fakeConnection(row: Record<string, unknown>) {
  const calls: Array<{ sql: string; values?: unknown }> = [];
  const connection = {
    async execute(sql: string, values?: unknown) {
      calls.push({ sql: sql.replace(/\s+/g, " ").trim(), values });
      if (sql.includes("SELECT")) return [[row]];
      return [{ affectedRows: 1 }];
    },
  } as unknown as Pick<PoolConnection, "execute">;
  return { calls, connection };
}

test("completing work persists the actor and completion time atomically", async () => {
  const { calls, connection } = fakeConnection({ status: "in_progress" });
  const result = await persistWorkItemStatus(connection, 17, "completed", 4);

  assert.deepEqual(result, { changed: true, previousStatus: "in_progress" });
  assert.match(calls[0].sql, /FOR UPDATE/);
  assert.match(calls[1].sql, /completed_at=NOW\(\)/);
  assert.deepEqual(calls[1].values, { actorId: 4, id: 17 });
});

test("reopening work clears the original completion metadata", async () => {
  const { calls, connection } = fakeConnection({ status: "completed" });
  await persistWorkItemStatus(connection, 17, "in_progress", 4);
  assert.match(calls[1].sql, /completed_at=NULL/);
  assert.match(calls[1].sql, /completed_by_user_id=NULL/);
});

test("repeating the same status is a no-op", async () => {
  const { calls, connection } = fakeConnection({ status: "completed" });
  const result = await persistWorkItemStatus(connection, 17, "completed", 4);
  assert.deepEqual(result, { changed: false, previousStatus: "completed" });
  assert.equal(calls.length, 1);
});

test("hiding and restoring work persist the actor and hidden time", async () => {
  const hidden = fakeConnection({ is_hidden: 0 });
  const hideResult = await persistWorkItemHidden(hidden.connection, 17, true, 4);
  assert.deepEqual(hideResult, { changed: true, previouslyHidden: false });
  assert.match(hidden.calls[1].sql, /hidden_at=NOW\(\)/);
  assert.deepEqual(hidden.calls[1].values, { actorId: 4, id: 17 });

  const restored = fakeConnection({ is_hidden: 1 });
  await persistWorkItemHidden(restored.connection, 17, false, 4);
  assert.match(restored.calls[1].sql, /hidden_at=NULL/);
  assert.match(restored.calls[1].sql, /hidden_by_user_id=NULL/);
});
