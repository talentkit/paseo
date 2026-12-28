export interface WorkspaceServicePeer {
  scriptName: string;
  port: number;
  serviceUrl?: string;
}

export interface BuildWorkspaceServiceEnvOptions {
  scriptName: string;
  daemonListenHost: string | null | undefined;
  peers: readonly WorkspaceServicePeer[];
}

export function normalizeServiceEnvName(scriptName: string): string {
  return scriptName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildServiceUrl(peer: WorkspaceServicePeer): string {
  return peer.serviceUrl ?? `http://localhost:${peer.port}`;
}

/**
 * Vite 6+ answers only localhost and IP Host names unless told otherwise, so
 * routed services need their exact host. Older Vite versions accept only one
 * additional host, so reserve the Quick Tunnel default for unrouted services.
 */
const CLOUDFLARE_QUICK_TUNNEL_HOSTS = ".trycloudflare.com";

export function buildWorkspaceServiceEnv(
  options: BuildWorkspaceServiceEnvOptions,
): Record<string, string> {
  const scriptNames = options.peers.map((peer) => peer.scriptName);
  assertNoServiceEnvNameCollisions(scriptNames);

  const selfPeer = options.peers.find((peer) => peer.scriptName === options.scriptName);
  if (!selfPeer) {
    throw new Error(`Service '${options.scriptName}' is missing from workspace service peers`);
  }

  const env: Record<string, string> = {
    HOST: resolveServiceBindHost(options.daemonListenHost),
    PASEO_PORT: String(selfPeer.port),
    PASEO_URL: buildServiceUrl(selfPeer),
    __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: selfPeer.serviceUrl
      ? new URL(selfPeer.serviceUrl).hostname
      : CLOUDFLARE_QUICK_TUNNEL_HOSTS,
  };

  for (const peer of options.peers) {
    const envName = normalizeServiceEnvName(peer.scriptName);
    env[`PASEO_SERVICE_${envName}_PORT`] = String(peer.port);
    env[`PASEO_SERVICE_${envName}_URL`] = buildServiceUrl(peer);
  }

  return env;
}

export function resolveServiceBindHost(daemonListenHost: string | null | undefined): string {
  return isLoopbackListenHost(daemonListenHost) ? "127.0.0.1" : "0.0.0.0";
}

function isLoopbackListenHost(host: string | null | undefined): boolean {
  if (!host) {
    return true;
  }

  const normalizedHost = host.trim().toLowerCase();
  return (
    normalizedHost === "localhost" ||
    normalizedHost === "127.0.0.1" ||
    normalizedHost === "::1" ||
    normalizedHost === "[::1]"
  );
}

export function assertNoServiceEnvNameCollisions(scriptNames: readonly string[]): void {
  const scriptNamesByEnvName = new Map<string, string[]>();

  for (const scriptName of scriptNames) {
    const envName = normalizeServiceEnvName(scriptName);
    const namesForEnvName = scriptNamesByEnvName.get(envName) ?? [];
    namesForEnvName.push(scriptName);
    scriptNamesByEnvName.set(envName, namesForEnvName);
  }

  const collisions: string[] = [];
  for (const [envName, names] of scriptNamesByEnvName) {
    if (names.length > 1) {
      collisions.push(`Service env name collision for ${envName}: ${names.join(", ")}`);
    }
  }

  if (collisions.length > 0) {
    throw new Error(collisions.join("; "));
  }
}
