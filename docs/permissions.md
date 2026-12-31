# Daemon permissions

Semantic permissions are the only authority. RPC names and protocol namespaces grant nothing. The user guide is [access and permissions](../public-docs/server/access-and-permissions.md).

## Rules

- Permissions only allow. Missing authority denies. Do not add deny rules.
- Never branch authorization on `service` or a role name.
- Owner and Collaborator are presets that expand into permissions once. Never persist them as roles.
- Adding a permission never widens an existing account, token or approval.
- A principal is not its credential. You can rotate a credential or attach a second device without changing the principal.
- A principal grants only what it holds. A session can narrow those grants, never widen them.
- Agents and terminals share workspace authority. Both run code, so the daemon cannot isolate one from the other.
- Hub users and roles are opaque to the daemon.
- Workspace-scoped grants cannot ship until every read and observation enforces the boundary. In this fork every file operation can reach any path the daemon user can, so a workspace cwd is a base for relative paths, not a boundary. Start there and with [file preview](../SECURITY.md#local-daemon-trust-boundary).

## Admission order

A device on the local socket is the Owner. Every other connection, `127.0.0.1` included, is judged once, on everything it brought. The first of these that applies decides:

1. An invite, unless the device also brings a sign-in plugin credential. A password sent with it is not looked at.
2. A sign-in plugin, when it is asked. [Reverse proxy sign-in](#reverse-proxy-sign-in) is one.
3. A saved sign-in that has not been removed: its own account and permissions, whatever password came with it.
4. The host password: the Owner.
5. Neither: refused if the host has a password or requires sign-in on this route, otherwise the Owner.

A wrong host password counts as none. Judge the password before you store anything, so a refusal spends no invite and saves no sign-in.

A redeemed invite and a cancelled one both report `invite_used`.

## Reverse proxy sign-in

When a reverse proxy already asks for a login, the built-in `proxy-sign-in` plugin gives each person an account, so prompts carry their name. Leave the host password unset and sign-in off, or people log in twice.

- Set `PASEO_USER_IDENTITY_PROXY_SECRET` on the daemon. The plugin does nothing without it.
- On `/ws`, the proxy overwrites `X-Paseo-User` with the verified username and `X-Paseo-Proxy-Secret` with the secret. Clear both headers on every route that skips the login, or a visitor can pick a name.
- Everyone who can reach the daemon without these headers is still the Owner. The proxy is what keeps strangers out.
- The first visit creates an account with the Owner's permissions. Later visits keep the name and permissions set in the host's access settings. Removing the account keeps that username out.
- `PASEO_USER_IDENTITY_OWNER` names the username that signs in as the built-in Owner. Set it on a host you use alone, before the first start: a host with one person's account draws no names or faces.
- On first start the daemon turns the usernames on old prompts into accounts.

## Saved sign-ins

- The app keeps one keypair per host, so hosts cannot correlate a device.
- A refused connection never deletes a keypair. The relay can refuse one that a direct connection is using.
- Never fall back to the old shared `@paseo:device-keypair-v1`. It would sign a removed and re-added host back in.
