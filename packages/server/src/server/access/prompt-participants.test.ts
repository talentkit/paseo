import path from "node:path";
import pino from "pino";
import { afterEach, expect, test } from "vitest";
import { createTempDir } from "../../test-utils/temp-dir.js";
import { agentStorageSchema } from "../agent/agent-storage-table.js";
import { timelineSchema } from "../agent/timeline/internal/sqlite-backend.js";
import { OWNER_PERMISSIONS } from "../authorization/index.js";
import { openDaemonDatabase, type DaemonDatabase, type SchemaModule } from "../database/index.js";
import { accessSchema, createPromptParticipantsSchema } from "./index.js";
import { PromptParticipants } from "./prompt-participants.js";

const logger = pino({ level: "silent" });
const databases: DaemonDatabase[] = [];
afterEach(() => databases.splice(0).forEach((database) => database.close()));

function open(file: string, extra: SchemaModule[]): DaemonDatabase {
  const modules = [timelineSchema, accessSchema, ...extra, agentStorageSchema];
  const database = openDaemonDatabase({ path: file, modules, logger });
  databases.push(database);
  return database;
}

interface Row {
  seq: number;
  item: Record<string, unknown>;
  at: string;
  retired?: boolean;
}

function writeHistory(database: DaemonDatabase, id: number, agentId: string, rows: Row[]): void {
  database.write((sql) => {
    sql.run(
      "INSERT INTO timeline_scopes (id, agent_id, epoch, next_seq, min_seq, active_count, active_max_seq_end, retirement_count) VALUES (?, ?, 'e', 9, 1, 1, 9, 0)",
      id,
      agentId,
    );
    for (const { seq, item, at, retired } of rows) {
      sql.run(
        "INSERT INTO timeline_rows (scope_id, seq_start, seq_end, retired_by, span_start, identity_live, turn_trigger, item_type, row) VALUES (?, ?, ?, ?, 1, 0, 0, ?, ?)",
        id,
        seq,
        seq,
        retired ? 9 : null,
        String(item.type),
        JSON.stringify({ seq, timestamp: at, item }),
      );
    }
  });
}

function writeAgent(
  database: DaemonDatabase,
  agent: { id: string; workspaceId: string; archivedAt?: string; internal?: boolean },
): void {
  database.write((sql) =>
    sql.run(
      "INSERT INTO agents (id, provider, cwd, workspace_id, last_status, internal, created_at, updated_at, archived_at, record_json) VALUES (?, 'claude', '/', ?, 'idle', ?, '', '', ?, '{}')",
      agent.id,
      agent.workspaceId,
      agent.internal ? 1 : 0,
      agent.archivedAt ?? null,
    ),
  );
}

function authors(database: DaemonDatabase) {
  return database.read((sql) =>
    sql
      .all<{ row: string }>("SELECT row FROM timeline_rows ORDER BY scope_id, seq_start")
      .map(({ row }) => JSON.parse(row).item.author),
  );
}

const prompt = (text: string, author?: object) => ({ type: "user_message", text, author });
const day = (n: number) => `2026-12-0${n}T10:00:00.000Z`;

async function convertOldHistory(ownerUsername?: string): Promise<DaemonDatabase> {
  const file = path.join(await createTempDir("paseo-prompt-participants-"), "paseo.db");
  const before = open(file, []);
  writeHistory(before, 1, "agent-1", [
    { seq: 1, at: day(1), item: prompt('Quote " and 😀', { username: "ivana" }) },
    { seq: 2, at: day(2), item: { type: "assistant_message", text: "ok" } },
    { seq: 3, at: day(3), item: prompt("b", { username: "panta" }) },
    { seq: 4, at: day(4), item: prompt("c"), retired: true },
    { seq: 5, at: day(5), item: prompt("d", { username: "zoran" }), retired: true },
  ]);
  databases.splice(0).forEach((database) => database.close());
  return open(file, [createPromptParticipantsSchema({ ownerUsername })]);
}

test("prompts from before accounts keep their author as an account with full access", async () => {
  const database = await convertOldHistory();
  const accounts = database.read((sql) =>
    sql.all<Record<string, string>>(
      "SELECT id, label, external_subject, permissions_json, metadata_json FROM accounts WHERE external_provider = 'proxy' ORDER BY label",
    ),
  );
  expect(accounts.map(({ label }) => label)).toEqual(["ivana", "panta", "zoran"]);
  expect(accounts[0]).toMatchObject({
    external_subject: "ivana",
    permissions_json: JSON.stringify(OWNER_PERMISSIONS),
    metadata_json: JSON.stringify({ proxyUser: "ivana" }),
  });
  const author = (index: number) => {
    const { id, label } = accounts[index]!;
    return { accountId: id, label, username: label };
  };
  expect(authors(database)).toEqual([author(0), undefined, author(1), undefined, author(2)]);
  const first = database.read((sql) => sql.get<{ row: string }>("SELECT row FROM timeline_rows"));
  expect(JSON.parse(first!.row)).toMatchObject({
    seq: 1,
    timestamp: day(1),
    item: { type: "user_message", text: 'Quote " and 😀' },
  });
});

test("the owner's username becomes the built-in owner", async () => {
  const database = await convertOldHistory("panta");
  expect(authors(database)[2]).toEqual({ accountId: "owner", label: "panta", username: "panta" });
  const people = database.read((sql) =>
    sql.all<{ label: string }>("SELECT label FROM accounts ORDER BY label"),
  );
  expect(people.map(({ label }) => label)).toEqual(["ivana", "panta", "zoran"]);
});

test("a workspace lists the people behind its open agents, latest prompt first", async () => {
  const database = await convertOldHistory();
  const participants = new PromptParticipants(database);
  writeAgent(database, { id: "agent-1", workspaceId: "ws-1" });
  writeAgent(database, { id: "agent-2", workspaceId: "ws-1" });
  writeAgent(database, { id: "closed", workspaceId: "ws-2", archivedAt: day(9) });
  writeAgent(database, { id: "hidden", workspaceId: "ws-2", internal: true });
  const labels = (workspaceId: string) =>
    participants
      .byWorkspace(["ws-1", "ws-2"])
      .get(workspaceId)
      ?.map(({ label }) => label);
  expect(labels("ws-1")).toEqual(["zoran", "panta", "ivana"]);

  const ivana = participants.byWorkspace(["ws-1"]).get("ws-1")!.at(-1)!.accountId;
  participants.record("agent-2", ivana, new Date(day(8)));
  participants.record("closed", ivana, new Date(day(8)));
  participants.record("hidden", ivana, new Date(day(8)));
  database.write((sql) => sql.run("UPDATE accounts SET label = 'Ivana' WHERE id = ?", ivana));
  expect(labels("ws-1")).toEqual(["Ivana", "zoran", "panta"]);
  expect(labels("ws-2")).toBeUndefined();
});

test("a host with one person names nobody", async () => {
  const file = path.join(await createTempDir("paseo-prompt-participants-"), "paseo.db");
  const database = open(file, [createPromptParticipantsSchema({ ownerUsername: undefined })]);
  const participants = new PromptParticipants(database);
  writeAgent(database, { id: "agent-1", workspaceId: "ws-1" });
  participants.record("agent-1", "owner", new Date(day(1)));
  expect(participants.byWorkspace(["ws-1"]).size).toBe(0);
});
