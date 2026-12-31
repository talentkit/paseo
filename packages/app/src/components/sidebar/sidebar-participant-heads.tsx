import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import type { UserMessageAuthor } from "@getpaseo/protocol/agent-types";
import { HostAccountAvatar } from "@/accounts";
import type { SidebarSurfaceBackdrop } from "@/styles/surface-backdrop";

/** Three reads as "a few people". More would compete with the title for width. */
const MAX_VISIBLE_HEADS = 3;
const FACE_SIZE = 14;
const RING_WIDTH = 2;
const HEAD_SIZE = FACE_SIZE + RING_WIDTH * 2;
// Enough overlap to read as one cluster, while the ring keeps enough of every face to know it.
const HEAD_OVERLAP = 5;
// The stack takes the height of the line it sits on, so it centers there without stretching the row.
const TITLE_LINE_HEIGHT = 20;
const META_LINE_HEIGHT = 16;

/**
 * The people who have prompted a workspace, as overlapping faces in the row's trailing area. The
 * stack never takes a press, and every face names its person for screen readers.
 */
export function SidebarParticipantHeads({
  serverId,
  participants,
  backdrop,
  hidden = false,
  line = "title",
}: {
  serverId: string;
  participants: readonly UserMessageAuthor[];
  backdrop: SidebarSurfaceBackdrop;
  /** Which line of the row the stack sits on. */
  line?: "title" | "meta";
  /** Hovering the row puts its actions here. The faces keep their space but step out of the way. */
  hidden?: boolean;
}) {
  const visible = participants.slice(0, MAX_VISIBLE_HEADS);
  if (visible.length === 0) return null;
  return (
    <View
      style={[styles.stack, line === "meta" && styles.stackOnMetaLine, hidden && styles.hidden]}
      pointerEvents="none"
      testID="sidebar-participant-heads"
    >
      {visible.map(({ accountId, label, avatarRevision }, index) => (
        <View
          key={accountId}
          role="img"
          accessibilityLabel={label}
          style={[
            styles.head,
            getBackdropStyle(backdrop),
            index > 0 && styles.headOverlapping,
            { zIndex: visible.length - index },
          ]}
          testID={`sidebar-participant-head-${label}`}
        >
          <HostAccountAvatar
            serverId={serverId}
            accountId={accountId}
            label={label}
            avatarRevision={avatarRevision}
            size={FACE_SIZE}
          />
        </View>
      ))}
    </View>
  );
}

function getBackdropStyle(backdrop: SidebarSurfaceBackdrop) {
  switch (backdrop) {
    case "surfaceSidebar":
      return styles.headOnSidebar;
    case "surfaceSidebarHover":
      return styles.headOnHover;
    case "surfaceSidebarSelected":
      return styles.headOnSelected;
    case "surface2":
      return styles.headOnSurface2;
  }
}

const styles = StyleSheet.create((theme) => ({
  stack: {
    flexDirection: "row",
    alignItems: "center",
    height: TITLE_LINE_HEIGHT,
    flexShrink: 0,
  },
  stackOnMetaLine: { height: META_LINE_HEIGHT },
  hidden: { opacity: 0 },
  // The ring is a knockout: it has the color of the row behind the stack, so an overlapping face
  // reads as a gap rather than as a white halo.
  head: {
    width: HEAD_SIZE,
    height: HEAD_SIZE,
    borderRadius: HEAD_SIZE / 2,
    borderWidth: RING_WIDTH,
    overflow: "hidden",
  },
  headOverlapping: { marginLeft: -HEAD_OVERLAP },
  headOnSidebar: { borderColor: theme.colors.surfaceSidebar },
  headOnHover: { borderColor: theme.colors.surfaceSidebarHover },
  headOnSelected: { borderColor: theme.colors.surfaceSidebarSelected },
  headOnSurface2: { borderColor: theme.colors.surface2 },
}));
