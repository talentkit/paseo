import { useCallback } from "react";
import { useToast } from "@/contexts/toast-context";
import { openProjectWorkspace } from "@/desktop/open-project-workspace";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { normalizeWorkspaceDescriptor, useSessionStore } from "@/stores/session-store";

interface OpenProjectWorkspaceOnHost {
  isReady: boolean;
  open: (path: string) => Promise<void>;
}

/**
 * Opens a folder the desktop was launched with as a workspace and reports the outcome.
 * Rejects after reporting so the launch coordinator can retry a dropped connection.
 */
export function useOpenProjectWorkspace(serverId: string | null): OpenProjectWorkspaceOnHost {
  const client = useHostRuntimeClient(serverId ?? "");
  const serverInfo = useSessionStore((state) =>
    serverId ? (state.sessions[serverId]?.serverInfo ?? null) : null,
  );
  const toast = useToast();

  const open = useCallback(
    async (path: string) => {
      if (!serverId || !client || !serverInfo) return;
      if (!serverInfo.features?.workspaceMultiplicity || !serverInfo.features.projectAdd) {
        toast.show("Update the host to open a workspace from the desktop CLI.", {
          variant: "error",
          durationMs: null,
        });
        return;
      }
      toast.show(`Opening ${path}…`, { durationMs: null });
      try {
        const workspace = await openProjectWorkspace({ client, path });
        useSessionStore
          .getState()
          .mergeWorkspaces(serverId, [normalizeWorkspaceDescriptor(workspace)]);
        navigateToWorkspace({ serverId, workspaceId: workspace.id });
        toast.show(`Opened ${workspace.name}`, { variant: "success" });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        toast.show(`Unable to open ${path}: ${message}`, { variant: "error", durationMs: null });
        throw error;
      }
    },
    [client, serverId, serverInfo, toast],
  );

  return { isReady: client !== null && serverInfo !== null, open };
}
