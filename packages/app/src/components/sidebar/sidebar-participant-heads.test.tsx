/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserMessageAuthor } from "@getpaseo/protocol/agent-types";
import { SidebarParticipantHeads } from "./sidebar-participant-heads";

vi.mock("@/accounts", () => ({
  HostAccountAvatar: ({ label }: { label: string }) => <span>{label.slice(0, 1)}</span>,
}));

// App sources compile against the classic JSX runtime, which expects React on the global.
beforeEach(() => vi.stubGlobal("React", React));

const mounted: Array<{ root: Root; container: HTMLDivElement }> = [];

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    act(() => entry.root.unmount());
    entry.container.remove();
  }
});

function person(label: string): UserMessageAuthor {
  return { accountId: `acc_${label}`, label, avatarRevision: null };
}

function mountHeads(participants: UserMessageAuthor[]): HTMLElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <SidebarParticipantHeads
        serverId="srv"
        participants={participants}
        backdrop="surfaceSidebar"
      />,
    ),
  );
  mounted.push({ root, container });
  return container;
}

function names(container: HTMLElement): Array<string | null> {
  return Array.from(
    container.querySelectorAll('[data-testid^="sidebar-participant-head-"]'),
    (head) => head.getAttribute("aria-label"),
  );
}

describe("SidebarParticipantHeads", () => {
  it("shows nothing when nobody is known", () => {
    expect(mountHeads([]).children).toHaveLength(0);
  });

  it("names three people in order and drops the rest", () => {
    const container = mountHeads(["panta", "ivana", "marko", "ana"].map(person));

    expect(names(container)).toEqual(["panta", "ivana", "marko"]);
  });
});
