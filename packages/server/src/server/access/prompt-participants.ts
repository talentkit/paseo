import { randomBytes } from "node:crypto";
import type { UserMessageAuthor } from "@getpaseo/protocol/agent-types";
import { OWNER_PERMISSIONS } from "../authorization/index.js";
import type { DaemonDatabase, SchemaModule, SqlValue, WriteSql } from "../database/index.js";

/** Enough for any sidebar stack; the rest of a long list is not shown. */
const MAX_WORKSPACE_PARTICIPANTS = 4;

const SCHEMA_V1 = `
CREATE TABLE prompt_participants (
  agent_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  last_prompt_at TEXT NOT NULL,
  PRIMARY KEY (agent_id, account_id)
) WITHOUT ROWID;
`;

const LEGACY_AUTHOR_ROWS =
  "item_type = 'user_message' AND json_extract(row, '$.item.author.username') IS NOT NULL " +
  "AND json_extract(row, '$.item.author.accountId') IS NULL";

// COMPAT(proxyPromptAuthors): added in v0.23.2, remove after 2027-06-30.
// Before accounts existed, a prompt named its author only by the proxy's username.
function convertLegacyAuthors(sql: WriteSql, ownerUsername: string | undefined): void {
  const usernames = sql
    .all<{ username: string }>(
      "SELECT DISTINCT json_extract(row, '$.item.author.username') AS username " +
        `FROM timeline_rows WHERE ${LEGACY_AUTHOR_ROWS}`,
    )
    .map((row) => row.username);
  if (usernames.length === 0) return;
  const now = new Date().toISOString();
  for (const username of usernames) {
    if (username === ownerUsername) {
      sql.run("UPDATE accounts SET label = ? WHERE id = 'owner' AND label = 'Owner'", username);
      continue;
    }
    sql.run(
      "INSERT INTO accounts (id, service, label, avatar_revision, permissions_json, metadata_json, " +
        "external_provider, external_subject, created_at, revoked_at) " +
        "SELECT ?, 0, ?, NULL, ?, ?, 'proxy', ?, ?, NULL WHERE NOT EXISTS " +
        "(SELECT 1 FROM accounts WHERE external_provider = 'proxy' AND external_subject = ?)",
      `acc_${randomBytes(8).toString("hex")}`,
      username,
      JSON.stringify(OWNER_PERMISSIONS),
      JSON.stringify({ proxyUser: username }),
      username,
      now,
      username,
    );
  }
  sql.run(
    "UPDATE timeline_rows SET row = json_set(row, '$.item.author', json_object(" +
      "'accountId', CASE WHEN json_extract(row, '$.item.author.username') = ? THEN 'owner' ELSE " +
      "(SELECT id FROM accounts WHERE external_provider = 'proxy' " +
      "AND external_subject = json_extract(row, '$.item.author.username')) END, " +
      "'label', json_extract(row, '$.item.author.username'), " +
      "'username', json_extract(row, '$.item.author.username'))) " +
      `WHERE ${LEGACY_AUTHOR_ROWS}`,
    ownerUsername ?? null,
  );
}

function collectParticipants(sql: WriteSql): void {
  sql.exec(
    "INSERT INTO prompt_participants (agent_id, account_id, last_prompt_at) " +
      "SELECT s.agent_id, json_extract(r.row, '$.item.author.accountId') AS account_id, " +
      "MAX(json_extract(r.row, '$.timestamp')) " +
      "FROM timeline_rows r JOIN timeline_scopes s ON s.id = r.scope_id " +
      "WHERE r.item_type = 'user_message' AND s.subagent_id IS NULL " +
      "AND json_extract(r.row, '$.item.author.accountId') IS NOT NULL " +
      "GROUP BY s.agent_id, account_id",
  );
}

/**
 * Who prompted each agent. List it after the timeline and access schemas: its first migration reads
 * the prompts already in history.
 */
export function createPromptParticipantsSchema(options: {
  /** The proxy username that belongs to the built-in owner. */
  ownerUsername: string | undefined;
}): SchemaModule {
  return {
    name: "prompt_participants",
    migrations: [
      {
        up: (sql) => {
          sql.exec(SCHEMA_V1);
          convertLegacyAuthors(sql, options.ownerUsername);
          collectParticipants(sql);
        },
      },
    ],
  };
}

export class PromptParticipants {
  constructor(private readonly database: DaemonDatabase) {}

  record(agentId: string, accountId: string, at: Date): void {
    this.database.write((sql) =>
      sql.run(
        "INSERT INTO prompt_participants (agent_id, account_id, last_prompt_at) VALUES (?, ?, ?) " +
          "ON CONFLICT (agent_id, account_id) DO UPDATE SET last_prompt_at = excluded.last_prompt_at",
        agentId,
        accountId,
        at.toISOString(),
      ),
    );
  }

  /**
   * The people behind each workspace's open agents, latest prompt first, as their accounts read
   * now. Empty on a host with one person's account, where a face would say nothing.
   */
  byWorkspace(workspaceIds: Iterable<string>): Map<string, UserMessageAuthor[]> {
    const params: SqlValue[] = [JSON.stringify(Array.from(workspaceIds))];
    const rows = this.database.read((sql) =>
      sql.all<{
        workspaceId: string;
        accountId: string;
        label: string;
        avatarRevision: string | null;
      }>(
        "SELECT a.workspace_id AS workspaceId, c.id AS accountId, c.label, " +
          "c.avatar_revision AS avatarRevision, MAX(p.last_prompt_at) AS at " +
          "FROM agents a JOIN prompt_participants p ON p.agent_id = a.id " +
          "JOIN accounts c ON c.id = p.account_id " +
          "WHERE a.workspace_id IN (SELECT value FROM json_each(?)) " +
          "AND a.archived_at IS NULL AND a.internal = 0 AND a.background = 0 AND c.service = 0 " +
          "AND (SELECT COUNT(*) FROM accounts WHERE service = 0 AND revoked_at IS NULL) > 1 " +
          "GROUP BY a.workspace_id, c.id ORDER BY at DESC",
        ...params,
      ),
    );
    const byWorkspace = new Map<string, UserMessageAuthor[]>();
    for (const { workspaceId, accountId, label, avatarRevision } of rows) {
      const people = byWorkspace.get(workspaceId) ?? [];
      if (people.length === MAX_WORKSPACE_PARTICIPANTS) continue;
      people.push(withLegacyUsername({ accountId, label, avatarRevision }));
      byWorkspace.set(workspaceId, people);
    }
    return byWorkspace;
  }
}

/**
 * COMPAT(proxyPromptAuthors): added in v0.23.2, remove after 2027-06-30. Clients from before
 * accounts reject a prompt whose author has no `username`.
 */
export function withLegacyUsername(author: UserMessageAuthor): UserMessageAuthor {
  return { ...author, username: author.label };
}
