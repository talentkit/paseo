import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawnProcess } from "@getpaseo/server/process";
import { buildAgentDeepLink, type AgentDeepLinkTarget } from "@getpaseo/protocol/agent-deep-link";

function getWindowsDesktopAppCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const addCandidate = (candidate: string): void => {
    const normalized = candidate.toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      candidates.push(candidate);
    }
  };

  if (env.LOCALAPPDATA) {
    addCandidate(path.win32.join(env.LOCALAPPDATA, "Programs", "Paseo", "Paseo.exe"));
  }

  for (const key of ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] as const) {
    const programFilesDir = env[key];
    if (programFilesDir) {
      addCandidate(path.win32.join(programFilesDir, "Paseo", "Paseo.exe"));
    }
  }

  return candidates;
}

export function findDesktopApp(
  options: {
    platform?: NodeJS.Platform;
    env?: NodeJS.ProcessEnv;
    home?: string;
    exists?: (candidate: string) => boolean;
  } = {},
): string | null {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const exists = options.exists ?? existsSync;

  let candidates: string[] = [];
  if (platform === "darwin") {
    candidates = ["/Applications/Paseo.app", path.join(home, "Applications", "Paseo.app")];
  } else if (platform === "linux") {
    candidates = [
      "/usr/bin/Paseo",
      "/opt/Paseo/Paseo",
      path.join(home, "Applications", "Paseo.AppImage"),
    ];
  } else if (platform === "win32") {
    candidates = getWindowsDesktopAppCandidates(env);
  }

  for (const candidate of candidates) {
    if (exists(candidate)) {
      return candidate;
    }
  }

  return null;
}

function cleanEnvForDesktopLaunch(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  // The CLI runs via ELECTRON_RUN_AS_NODE=1. On Linux/Windows the spawned
  // desktop process inherits the env directly, so we must strip it or the
  // desktop app would start as a bare Node process instead of Electron.
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_NO_ATTACH_CONSOLE;
  delete env.PASEO_NODE_ENV;
  return env;
}

export function resolveDesktopLaunch(input: {
  platform: NodeJS.Platform;
  desktopApp: string;
  args: string[];
}): { command: string; args: string[] } {
  if (input.platform === "darwin") {
    // A new instance relays argv through Electron's single-instance lock.
    return { command: "open", args: ["-n", "-g", "-a", input.desktopApp, "--args", ...input.args] };
  }

  const isLinuxAppImage = input.platform === "linux" && input.desktopApp.endsWith(".AppImage");
  // Match the AppImage desktop launcher. Electron can fail on its unprivileged
  // chrome-sandbox helper before main.ts gets to append this switch.
  const args = isLinuxAppImage ? ["--no-sandbox", ...input.args] : input.args;
  return { command: input.desktopApp, args };
}

async function spawnDetached(command: string, args: string[]): Promise<void> {
  const child = spawnProcess(command, args, {
    detached: true,
    stdio: ["ignore", "ignore", "inherit"],
    env: cleanEnvForDesktopLaunch(),
  });
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function launchDesktop(args: string[]): Promise<void> {
  if (process.env.PASEO_DESKTOP_CLI === "1") {
    throw new Error("Cannot open Paseo Desktop while running in desktop CLI passthrough mode.");
  }

  const desktopApp = findDesktopApp();
  if (!desktopApp) {
    throw new Error(
      "Paseo desktop app not found. Install it from https://github.com/getpaseo/paseo/releases",
    );
  }

  const launch = resolveDesktopLaunch({ platform: process.platform, desktopApp, args });
  await spawnDetached(launch.command, launch.args);
}

export async function openDesktopWithProject(projectPath: string): Promise<void> {
  try {
    await launchDesktop([projectPath]);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error) throw error;
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}

export async function openDesktopWithAgent(target: AgentDeepLinkTarget): Promise<void> {
  await launchDesktop([buildAgentDeepLink(target)]);
}
