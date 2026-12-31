import { timingSafeEqual } from "node:crypto";
import type { PluginServerContext } from "@getpaseo/plugin/server";

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/;

function matches(supplied: string | undefined, expected: string): boolean {
  if (supplied === undefined) return false;
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return (
    suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes)
  );
}

/**
 * Signs in whoever a trusted reverse proxy already authenticated. The proxy sends the username and
 * a secret only it and the daemon know. Any other connection is left to the host's own sign-in.
 */
export default function contribute(server: PluginServerContext) {
  const secret = process.env.PASEO_USER_IDENTITY_PROXY_SECRET?.trim();
  if (!secret) return;
  const ownerUsername = process.env.PASEO_USER_IDENTITY_OWNER?.trim();

  return server.registerAccessAuthenticator({
    id: "proxy",
    async authenticate({ headers }, { paseo }) {
      const username = headers?.["x-paseo-user"];
      if (!username || !USERNAME.test(username)) return { type: "abstain" };
      if (!matches(headers?.["x-paseo-proxy-secret"], secret)) return { type: "abstain" };
      if (username === ownerUsername) {
        return { type: "authenticated", identity: { type: "account", accountId: "owner" } };
      }

      // An external identity rewrites the account's permissions on every sign-in, so it only
      // creates the account. Later sign-ins keep what was changed in Access settings.
      const { accounts } = await paseo.access.accounts.list();
      const known = accounts.find((account) => account.metadata?.proxyUser === username);
      if (known) {
        return { type: "authenticated", identity: { type: "account", accountId: known.id } };
      }
      const owner = accounts.find((account) => account.id === "owner");
      return {
        type: "authenticated",
        identity: {
          type: "external",
          provider: "proxy",
          subject: username,
          label: username,
          permissions: owner?.permissions,
          metadata: { proxyUser: username },
        },
      };
    },
  });
}
