import type {
  AccessAuthenticatorRegistration,
  PluginAccessConnection,
  PluginServerContext,
} from "@getpaseo/plugin/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import contribute from "./index.server.js";

const OWNER = { id: "owner", label: "Owner", permissions: ["daemon.read", "access.manage"] };

afterEach(() => vi.unstubAllEnvs());

function register(): AccessAuthenticatorRegistration | undefined {
  let registered: AccessAuthenticatorRegistration | undefined;
  contribute({
    registerAccessAuthenticator: (authenticator: AccessAuthenticatorRegistration) => {
      registered = authenticator;
      return () => {};
    },
  } as unknown as PluginServerContext);
  return registered;
}

async function signIn(headers: Record<string, string>, accounts: object[] = [OWNER]) {
  vi.stubEnv("PASEO_USER_IDENTITY_PROXY_SECRET", "secret");
  const connection: PluginAccessConnection = { transport: "direct", peer: "loopback", headers };
  return register()!.authenticate(connection, {
    paseo: { access: { accounts: { list: async () => ({ accounts }) } } } as never,
    signal: new AbortController().signal,
  });
}

const FROM_PROXY = { "x-paseo-user": "ivana", "x-paseo-proxy-secret": "secret" };

describe("proxy sign-in", () => {
  it("does nothing on a host without a proxy secret", () => {
    vi.stubEnv("PASEO_USER_IDENTITY_PROXY_SECRET", "");
    expect(register()).toBeUndefined();
  });

  it("creates an account with the owner's permissions for a new person", async () => {
    expect(await signIn(FROM_PROXY)).toEqual({
      type: "authenticated",
      identity: {
        type: "external",
        provider: "proxy",
        subject: "ivana",
        label: "ivana",
        permissions: OWNER.permissions,
        metadata: { proxyUser: "ivana" },
      },
    });
  });

  it("signs a returning person in without touching their account", async () => {
    const known = { id: "acc_1", label: "Ivana P.", permissions: ["daemon.read"] };
    expect(
      await signIn(FROM_PROXY, [OWNER, { ...known, metadata: { proxyUser: "ivana" } }]),
    ).toEqual({ type: "authenticated", identity: { type: "account", accountId: "acc_1" } });
  });

  it("signs the owner's username in as the built-in owner", async () => {
    vi.stubEnv("PASEO_USER_IDENTITY_OWNER", "ivana");
    expect(await signIn(FROM_PROXY)).toEqual({
      type: "authenticated",
      identity: { type: "account", accountId: "owner" },
    });
  });

  it.each([
    ["no username", { "x-paseo-proxy-secret": "secret" }],
    ["no secret", { "x-paseo-user": "ivana" }],
    ["a wrong secret", { ...FROM_PROXY, "x-paseo-proxy-secret": "secreT" }],
    ["an unusable username", { ...FROM_PROXY, "x-paseo-user": "ivana, panta" }],
  ])("leaves a connection with %s to the host", async (_case, headers) => {
    expect(await signIn(headers)).toEqual({ type: "abstain" });
  });
});
