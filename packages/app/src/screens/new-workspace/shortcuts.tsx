import { useCallback, useMemo, type ReactElement, type ReactNode } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import Animated, {
  createAnimatedComponent,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ScrollView } from "@/components/ui/scroll-view";
import { EdgeFade } from "@/components/ui/edge-fade";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getHostProjectSourceDirectory, type HostProjectListItem } from "@/projects/host-projects";
import type { DraftAgentControlsProps } from "@/composer/agent-controls";
import {
  useAgentProfilePicker,
  useAgentProfiles,
  matchingAgentProfileId,
  type AgentProfileApplyTarget,
  type AgentProfileConfiguration,
} from "@/agent-profiles";
import { useSessionStore } from "@/stores/session-store";
import { useIsCompactFormFactor } from "@/constants/layout";
import { projectOptionId } from "./project-picker";
import { selectRecentWorkspaceProjects } from "./project-selection";
import type { NewWorkspaceFormProps } from "./form";
import { ProjectIcon } from "./form/icons";

const ProjectScrollView = createAnimatedComponent(ScrollView);

interface NewWorkspaceShortcutsProps extends Pick<
  NewWorkspaceFormProps,
  "project" | "host" | "isolation" | "isPending"
> {
  agentControls: DraftAgentControlsProps | undefined;
  agentConfiguration: AgentProfileConfiguration | null;
  profilesDisabled: boolean;
}

interface ShortcutButtonProps<Value extends string> {
  value: Value;
  onSelect: (value: Value) => void;
  selected?: boolean;
  disabled?: boolean;
  hint?: string;
  testID: string;
  icon?: ReactElement;
  children: string;
}

function ShortcutButton<Value extends string>({
  value,
  onSelect,
  selected,
  disabled,
  hint,
  testID,
  icon,
  children,
}: ShortcutButtonProps<Value>) {
  const handlePress = useCallback(() => onSelect(value), [onSelect, value]);
  return (
    <Button
      size="sm"
      variant="outline"
      style={selected ? styles.selectedButton : styles.button}
      numberOfLines={1}
      accessibilityLabel={children}
      aria-selected={selected}
      accessibilityHint={hint}
      leftIcon={icon}
      disabled={disabled}
      onPress={handlePress}
      testID={testID}
    >
      {children}
    </Button>
  );
}

function ShortcutRow({
  title,
  testID,
  children,
}: {
  title: string;
  testID: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section} testID={testID}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.buttons}>{children}</View>
    </View>
  );
}

function ProjectShortcuts({
  project,
  host,
  isPending,
}: Pick<NewWorkspaceFormProps, "project" | "host" | "isPending">) {
  const { t } = useTranslation();
  const workspaces = useSessionStore(
    (state) => state.sessions[project.selectedServerId]?.workspaces,
  );
  const recentProjects = useMemo(
    () =>
      selectRecentWorkspaceProjects({
        projects: project.projectByOptionId.values(),
        serverId: project.selectedServerId,
        workspaces: workspaces?.values() ?? [],
      }),
    [project.projectByOptionId, project.selectedServerId, workspaces],
  );
  const offset = useSharedValue(0);
  const viewportHeight = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent.layout.height;
      if (height > 0) viewportHeight.value = height;
    },
    [viewportHeight],
  );
  const handleContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeight.value = height;
    },
    [contentHeight],
  );
  const handleScroll = useAnimatedScrollHandler((event) => {
    offset.value = event.contentOffset.y;
    viewportHeight.value = event.layoutMeasurement.height;
    contentHeight.value = event.contentSize.height;
  });
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: Number(offset.value + viewportHeight.value < contentHeight.value - 1),
  }));
  const hostLabel =
    host.allHosts.find((item) => item.serverId === host.selectedServerId)?.label ??
    host.selectedServerId;
  return (
    <View style={styles.section} testID="new-workspace-project-shortcuts">
      <Text style={styles.label}>{t("newWorkspace.fields.project")}</Text>
      <View style={styles.projectViewport}>
        <ProjectScrollView
          onLayout={handleLayout}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          testID="new-workspace-project-shortcuts-scroll"
        >
          <View style={styles.buttons}>
            {recentProjects.map((item) => (
              <ProjectShortcut
                key={item.viewKey}
                item={item}
                project={project}
                hostLabel={hostLabel}
                isPending={isPending}
              />
            ))}
          </View>
        </ProjectScrollView>
        <Animated.View
          style={[styles.projectFade, fadeStyle]}
          pointerEvents="none"
          testID="new-workspace-project-shortcuts-fade"
        >
          <EdgeFade edge="bottom" solidFraction={0} backdrop="surface0" style={styles.fadeFill} />
        </Animated.View>
      </View>
    </View>
  );
}

function ProjectShortcut({
  item,
  project,
  hostLabel,
  isPending,
}: {
  item: HostProjectListItem;
  project: NewWorkspaceFormProps["project"];
  hostLabel: string;
  isPending: boolean;
}) {
  const { t } = useTranslation();
  const iconDataUri = project.iconDataByProjectViewKey.get(item.viewKey) ?? null;
  const icon = useMemo(
    () => (
      <View testID={`new-workspace-shortcut-project-icon:${item.viewKey}`}>
        <ProjectIcon
          projectViewKey={item.viewKey}
          projectName={item.projectName}
          iconDataUri={iconDataUri}
        />
      </View>
    ),
    [iconDataUri, item.projectName, item.viewKey],
  );
  const id = projectOptionId(item.viewKey);
  const path = getHostProjectSourceDirectory(item, project.selectedServerId) ?? item.iconWorkingDir;
  const hint = `${path}\n${hostLabel}`;
  return (
    <Tooltip delayDuration={300} enabledOnDesktop={!isPending}>
      <TooltipTrigger asChild>
        <View style={styles.button}>
          <ShortcutButton
            value={id}
            onSelect={project.onSelect}
            selected={id === project.selectedOptionId}
            disabled={isPending}
            icon={icon}
            hint={hint}
            testID={`new-workspace-shortcut-${id}`}
          >
            {item.projectName}
          </ShortcutButton>
        </View>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        align="start"
        maxWidth={480}
        style={styles.projectTooltip}
        testID="new-workspace-project-shortcut-details"
      >
        <Text style={styles.tooltipName}>{item.projectName}</Text>
        <Text style={styles.tooltipPath}>{path}</Text>
        <Text style={styles.tooltipHost}>
          {t("newWorkspace.fields.host")}: {hostLabel}
        </Text>
      </TooltipContent>
    </Tooltip>
  );
}

function ProfileButtons({
  controls,
  configuration,
  disabled,
}: {
  controls: DraftAgentControlsProps;
  configuration: AgentProfileConfiguration | null;
  disabled: boolean;
}) {
  const availableProviders = useMemo(
    () => controls.modelSelectorProviders.map((provider) => provider.id),
    [controls.modelSelectorProviders],
  );
  const target = useMemo<AgentProfileApplyTarget>(
    () => ({ kind: "draft", controls: { applyProfile: controls.onApplyAgentProfile } }),
    [controls.onApplyAgentProfile],
  );
  const profiles = useAgentProfilePicker({
    serverId: controls.modelSelectorServerId ?? null,
    availableProviders,
    target,
  });
  const { profiles: definitions } = useAgentProfiles(controls.modelSelectorServerId ?? null);
  const selectedProfileId = useMemo(() => {
    if (!definitions || !configuration) return null;
    return matchingAgentProfileId(definitions, configuration);
  }, [configuration, definitions]);
  if (!profiles || profiles.rows.length === 0) return null;
  return (
    <>
      {profiles.rows.map((profile) => (
        <ShortcutButton
          key={profile.id}
          value={profile.id}
          onSelect={profiles.applyProfile}
          selected={profile.id === selectedProfileId}
          hint={profile.summary}
          disabled={controls.disabled || disabled}
          testID={`new-workspace-shortcut-profile:${profile.id}`}
        >
          {profile.name}
        </ShortcutButton>
      ))}
    </>
  );
}

export function NewWorkspaceShortcuts({
  project,
  host,
  isolation,
  isPending,
  agentControls,
  agentConfiguration,
  profilesDisabled,
}: NewWorkspaceShortcutsProps) {
  const { t } = useTranslation();
  const isCompact = useIsCompactFormFactor();
  return (
    <View style={styles.panel} testID="new-workspace-shortcuts">
      <ShortcutRow title={t("newWorkspace.fields.host")} testID="new-workspace-host-shortcuts">
        {host.allHosts.map((item) => {
          const selected = item.serverId === host.selectedServerId;
          return (
            <ShortcutButton
              key={item.serverId}
              value={item.serverId}
              onSelect={host.onSelect}
              selected={selected}
              disabled={isPending}
              testID={`new-workspace-shortcut-host:${item.serverId}`}
            >
              {item.label}
            </ShortcutButton>
          );
        })}
      </ShortcutRow>
      <ProjectShortcuts project={project} host={host} isPending={isPending} />
      <ShortcutRow
        title={t("newWorkspace.isolation.label")}
        testID="new-workspace-isolation-shortcuts"
      >
        <ShortcutButton
          value="local"
          onSelect={isolation.onSelect}
          selected={isolation.choice === "local"}
          disabled={isPending || !project.selectedProject}
          testID="new-workspace-shortcut-isolation:local"
        >
          {t("newWorkspace.isolation.local")}
        </ShortcutButton>
        <ShortcutButton
          value="worktree"
          onSelect={isolation.onSelect}
          selected={isolation.choice === "worktree"}
          disabled={isPending || !isolation.canCreateWorktree}
          testID="new-workspace-shortcut-isolation:worktree"
        >
          {t("newWorkspace.isolation.worktree")}
        </ShortcutButton>
      </ShortcutRow>
      <View style={styles.section} testID="new-workspace-profile-shortcuts">
        <Text style={styles.label}>{t("settings.hostSections.agentProfiles")}</Text>
        <View style={isCompact ? styles.compactProfileViewport : styles.profileViewport}>
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <View style={styles.buttons}>
              {agentControls ? (
                <ProfileButtons
                  controls={agentControls}
                  configuration={agentConfiguration}
                  disabled={profilesDisabled}
                />
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  panel: {
    gap: theme.spacing[4],
    paddingHorizontal: theme.spacing[6],
    paddingTop: theme.spacing[4],
    marginBottom: theme.spacing[8],
  },
  section: { gap: theme.spacing[2] },
  label: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[2] },
  // Host changes can replace a full catalog with an empty/loading one. Keep the slots mounted
  // and sized independently of their contents so the remaining controls never move.
  projectViewport: { height: theme.spacing[32], overflow: "hidden" },
  profileViewport: { height: theme.spacing[8], overflow: "hidden" },
  compactProfileViewport: { height: theme.spacing[32], overflow: "hidden" },
  projectFade: { position: "absolute", bottom: 0, left: 0, right: 0, height: theme.spacing[6] },
  fadeFill: { flex: 1 },
  projectTooltip: { padding: theme.spacing[3], gap: theme.spacing[1] },
  tooltipName: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
  },
  tooltipPath: { color: theme.colors.foreground, fontSize: theme.fontSize.sm },
  tooltipHost: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
  button: { maxWidth: "100%" },
  selectedButton: {
    maxWidth: "100%",
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.surface3,
  },
}));
