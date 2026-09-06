import { describe, expect, it } from "vitest";
import { findDesktopApp, resolveDesktopLaunch } from "./open.js";

describe("findDesktopApp (Windows)", () => {
  it("finds Paseo installed in Program Files", () => {
    const programFilesExe = "C:\\Program Files\\Paseo\\Paseo.exe";
    const found = findDesktopApp({
      platform: "win32",
      env: {
        LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local",
        ProgramFiles: "C:\\Program Files",
      },
      exists: (candidate) => candidate === programFilesExe,
    });

    expect(found).toBe(programFilesExe);
  });

  it("checks per-user, ProgramFiles, a distinct ProgramW6432, and ProgramFiles(x86) in order", () => {
    const probed: string[] = [];
    const found = findDesktopApp({
      platform: "win32",
      env: {
        LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local",
        ProgramFiles: "C:\\Program Files",
        ProgramW6432: "D:\\Program Files",
        "ProgramFiles(x86)": "C:\\Program Files (x86)",
      },
      exists: (candidate) => {
        probed.push(candidate);
        return false;
      },
    });

    expect(found).toBeNull();
    expect(probed).toEqual([
      "C:\\Users\\alice\\AppData\\Local\\Programs\\Paseo\\Paseo.exe",
      "C:\\Program Files\\Paseo\\Paseo.exe",
      "D:\\Program Files\\Paseo\\Paseo.exe",
      "C:\\Program Files (x86)\\Paseo\\Paseo.exe",
    ]);
  });

  it("deduplicates case-only duplicate Windows roots", () => {
    const probed: string[] = [];
    findDesktopApp({
      platform: "win32",
      env: {
        ProgramFiles: "C:\\Program Files",
        ProgramW6432: "c:\\program files",
      },
      exists: (candidate) => {
        probed.push(candidate);
        return false;
      },
    });

    expect(probed).toEqual(["C:\\Program Files\\Paseo\\Paseo.exe"]);
  });

  it("still checks Program Files when LOCALAPPDATA is unset", () => {
    const programFilesExe = "C:\\Program Files\\Paseo\\Paseo.exe";
    const found = findDesktopApp({
      platform: "win32",
      env: {
        ProgramFiles: "C:\\Program Files",
      },
      exists: (candidate) => candidate === programFilesExe,
    });

    expect(found).toBe(programFilesExe);
  });

  it("prefers per-user install when both per-user and Program Files exist", () => {
    const perUserExe = "C:\\Users\\alice\\AppData\\Local\\Programs\\Paseo\\Paseo.exe";
    const programFilesExe = "C:\\Program Files\\Paseo\\Paseo.exe";
    const found = findDesktopApp({
      platform: "win32",
      env: {
        LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local",
        ProgramFiles: "C:\\Program Files",
      },
      exists: (candidate) => candidate === perUserExe || candidate === programFilesExe,
    });

    expect(found).toBe(perUserExe);
  });
});

describe("desktop launch", () => {
  it("passes the AppImage sandbox flag before a project path containing spaces", () => {
    expect(
      resolveDesktopLaunch({
        platform: "linux",
        desktopApp: "/home/user/Applications/Paseo.AppImage",
        args: ["/home/user/My project"],
      }),
    ).toEqual({
      command: "/home/user/Applications/Paseo.AppImage",
      args: ["--no-sandbox", "/home/user/My project"],
    });
  });

  it.each(["/usr/bin/Paseo", "/opt/Paseo/Paseo"])(
    "keeps sandboxing enabled for the native Linux package at %s",
    (desktopApp) => {
      expect(
        resolveDesktopLaunch({ platform: "linux", desktopApp, args: ["/home/user/project"] }),
      ).toEqual({ command: desktopApp, args: ["/home/user/project"] });
    },
  );

  it("uses the same AppImage launch settings for agent deep links", () => {
    const deepLink = "paseo://agent?serverId=local&agentId=example";
    expect(
      resolveDesktopLaunch({
        platform: "linux",
        desktopApp: "/home/user/Applications/Paseo.AppImage",
        args: [deepLink],
      }),
    ).toEqual({
      command: "/home/user/Applications/Paseo.AppImage",
      args: ["--no-sandbox", deepLink],
    });
  });

  it("opens a separate macOS instance to forward the project path", () => {
    expect(
      resolveDesktopLaunch({
        platform: "darwin",
        desktopApp: "/Applications/Paseo.app",
        args: ["/Users/user/My project"],
      }),
    ).toEqual({
      command: "open",
      args: ["-n", "-g", "-a", "/Applications/Paseo.app", "--args", "/Users/user/My project"],
    });
  });

  it("launches Windows without Linux flags", () => {
    const desktopApp = "C:\\Users\\user\\Programs\\Paseo\\Paseo.exe";
    expect(
      resolveDesktopLaunch({ platform: "win32", desktopApp, args: ["C:\\My project"] }),
    ).toEqual({ command: desktopApp, args: ["C:\\My project"] });
  });
});
