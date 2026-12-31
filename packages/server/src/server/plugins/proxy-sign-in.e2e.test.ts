import { WebSocket } from "ws";
import { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createTestPaseoDaemon, type TestPaseoDaemon } from "../test-utils/paseo-daemon.js";
import { BuiltinPluginLoader } from "./builtin/index.js";
import { waitForCondition } from "./test-fixtures/access-e2e-harness.js";

let daemon: TestPaseoDaemon;
const clients: DaemonClient[] = [];

beforeEach(async () => {
  vi.stubEnv("PASEO_USER_IDENTITY_PROXY_SECRET", "proxy-secret");
  daemon = await createTestPaseoDaemon({
    pluginsEnabled: false,
    builtinPlugins: new BuiltinPluginLoader(undefined, ["proxy-sign-in"]),
  });
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await daemon.close();
  vi.unstubAllEnvs();
});

async function connect(username?: string, secret = "proxy-secret"): Promise<DaemonClient> {
  const client = new DaemonClient({
    url: `ws://127.0.0.1:${daemon.port}/ws`,
    clientId: `proxy-${username}-${clients.length}`,
    reconnect: { enabled: false },
    webSocketFactory: (url, options) =>
      new WebSocket(url, options?.protocols, {
        headers: {
          ...options?.headers,
          ...(username ? { "X-Paseo-User": username, "X-Paseo-Proxy-Secret": secret } : {}),
        },
      }),
  });
  clients.push(client);
  await client.connect();
  return client;
}

const accountOf = async (client: DaemonClient) => (await client.getAccessStatus()).currentAccount;

test("people behind the proxy share a host under their own names", async () => {
  const ivana = await connect("ivana");
  const panta = await connect("panta");
  const owner = await accountOf(await connect());
  expect(owner.id).toBe("owner");
  expect(await accountOf(await connect("ivana", "forged"))).toMatchObject({ id: "owner" });
  const ivanaAccount = await accountOf(ivana);
  expect(ivanaAccount).toMatchObject({ label: "ivana", permissions: owner.permissions });

  const agent = await ivana.createAgent({
    provider: "claude",
    cwd: daemon.workDir,
    initialPrompt: "First from Ivana",
  });
  await ivana.waitForFinish(agent.id, 10_000);
  await panta.sendMessage(agent.id, "Second from Panta");
  await panta.waitForFinish(agent.id, 10_000);

  const timeline = await panta.fetchAgentTimeline(agent.id, { limit: 100 });
  const prompts = timeline.entries.flatMap(({ item }) =>
    item.type === "user_message" ? item : [],
  );
  expect(prompts.map(({ author }) => author)).toMatchObject([
    { accountId: ivanaAccount.id, label: "ivana", username: "ivana" },
    { label: "panta", username: "panta" },
  ]);
  const participants = await waitForCondition(
    async () => (await panta.fetchWorkspaces()).entries[0]?.participants,
    (people) => people?.length === 2,
  );
  expect(participants).toMatchObject([
    { label: "panta", username: "panta" },
    { accountId: ivanaAccount.id, label: "ivana", username: "ivana" },
  ]);
}, 60_000);

test("changed permissions survive the next sign-in, and a removed account stays out", async () => {
  const { id } = await accountOf(await connect("ivana"));
  const owner = await connect();
  await owner.updateAccessAccount({
    accountId: id,
    label: "Ivana",
    permissions: ["daemon.read", "workspace.read"],
  });

  expect(await accountOf(await connect("ivana"))).toMatchObject({
    id,
    label: "Ivana",
    permissions: ["daemon.read", "workspace.read"],
  });

  await owner.revokeAccessAccount(id);
  await expect(connect("ivana")).rejects.toThrow();
}, 60_000);
