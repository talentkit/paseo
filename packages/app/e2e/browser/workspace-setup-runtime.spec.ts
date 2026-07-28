import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { createTempGitRepo } from "../support/helpers/workspace";
import { clickNewTerminal } from "../support/helpers/launcher";
import { expectTerminalSurfaceVisible } from "../support/helpers/terminal-perf";
import {
  connectWorkspaceSetupClient,
  createWorkspaceThroughDaemon,
  expectSetupPanel,
  expectSetupStatus,
  fetchWorkspaceById,
  findWorktreeWorkspaceForProject,
  navigateToWorkspaceViaSidebar,
  openHomeWithProject,
  seedProjectForWorkspaceSetup,
  waitForWorkspaceSetupProgress,
} from "../support/helpers/workspace-setup";
import { installDaemonWebSocketGate } from "../support/helpers/daemon-websocket-gate";

test.describe("Workspace setup runtime authority", () => {
  test.describe.configure({ retries: 1 });

  test("refreshes setup completed while the browser was disconnected", async ({ page }) => {
    test.setTimeout(90_000);
    const gate = await installDaemonWebSocketGate(page);
    const client = await connectWorkspaceSetupClient();
    const repo = await createTempGitRepo("workspace-setup-reconnect-", {
      paseoConfig: { worktree: { setup: "node setup.cjs" } },
      files: [
        {
          path: "setup.cjs",
          content: `const { existsSync } = require("node:fs");
console.log("Waiting for setup release");
const timer = setInterval(() => {
  if (existsSync("allow-setup")) {
    clearInterval(timer);
    console.log("Setup finished");
  }
}, 20);
`,
        },
      ],
    });

    try {
      await seedProjectForWorkspaceSetup(client, repo.path);
      const workspace = await createWorkspaceThroughDaemon(client, {
        cwd: repo.path,
        worktreeSlug: "setup-reconnect",
      });
      const descriptor = await fetchWorkspaceById(client, workspace.id);
      await openHomeWithProject(page, repo.path);
      await navigateToWorkspaceViaSidebar(page, workspace.id);
      await expectSetupPanel(page);
      await expectSetupStatus(page, "Running");

      await gate.drop();
      await gate.waitForBlockedConnection();
      const completed = waitForWorkspaceSetupProgress(
        client,
        (progress) => progress.workspaceId === workspace.id && progress.status === "completed",
      );
      await writeFile(path.join(descriptor.workspaceDirectory, "allow-setup"), "ok\n");
      await completed;
      await expectSetupStatus(page, "Running");

      gate.restore();
      await expectSetupStatus(page, "Completed");
    } finally {
      gate.restore();
      await client.close();
      await repo.cleanup();
    }
  });

  test("opens a new worktree and starts its first terminal there", async ({ page }) => {
    test.setTimeout(90_000);

    const client = await connectWorkspaceSetupClient();
    const repo = await createTempGitRepo("workspace-setup-terminal-");

    try {
      await seedProjectForWorkspaceSetup(client, repo.path);

      const workspace = await test.step("creates a worktree in its own directory", async () => {
        const result = await client.createPaseoWorktree({
          cwd: repo.path,
          worktreeSlug: `setup-terminal-${Date.now()}`,
        });
        if (!result.workspace || result.error) {
          throw new Error(result.error ?? "Failed to create workspace");
        }

        const listedWorkspace = await findWorktreeWorkspaceForProject(client, repo.path);
        expect(listedWorkspace.workspaceDirectory).toBe(result.workspace.workspaceDirectory);
        expect(listedWorkspace.workspaceDirectory).not.toBe(repo.path);
        expect(existsSync(listedWorkspace.workspaceDirectory)).toBe(true);
        return result.workspace;
      });

      await test.step("opens the worktree from the sidebar", async () => {
        await openHomeWithProject(page, repo.path);
        await navigateToWorkspaceViaSidebar(page, workspace.id);
        await expect(page).toHaveURL(/\/workspace\//, { timeout: 30_000 });
      });

      const countWorktreeTerminals = async () =>
        (await client.listTerminals(workspace.workspaceDirectory)).terminals.length;
      await test.step("registers the first terminal under the worktree directory", async () => {
        await clickNewTerminal(page);
        await expectTerminalSurfaceVisible(page);

        await expect.poll(countWorktreeTerminals, { timeout: 30_000 }).toBeGreaterThan(0);
        expect((await client.listTerminals(repo.path)).terminals.length).toBe(0);
      });
    } finally {
      await client.close();
      await repo.cleanup();
    }
  });
});
