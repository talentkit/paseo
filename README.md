## Fork Differences

This branch tracks [getpaseo/paseo](https://github.com/getpaseo/paseo) and carries these local changes:

1. **Launch websites from the workspace top bar.** Project scripts can define an HTTP or HTTPS `url`, including a `{workspacePath}` placeholder. Paseo resolves these links for the active workspace and exposes them from the top-bar Open menu, so a service or other project website can be launched directly in the client browser. Links survive app reloads when directory sync resumes from cached state. Older hosts are capability-gated and prompt the user to update instead of attempting a degraded fallback.
2. **Reliable worktree setup before agent work.** New branch-off workspaces obtain their model-generated title and branch before creation, use that branch as the worktree directory name, and keep collision suffixes paired so setup receives final workspace identifiers. If the model cannot produce a name, the workspace keeps its automatic name instead of failing. Creating the workspace and its idle agent then returns while setup commands continue in the background with throttled progress revealed in the Setup tab. Setup remains available before command progress arrives, and reconnecting refreshes its status so completed setup cannot leave an agent showing "Waiting for workspace setup". Provider turns and configured terminals wait for the shared setup result, long-running setup is not subject to the client's former 60-second deadline, duplicate submissions cannot create duplicate agents, and setup state survives daemon restarts. Failures remain visible on the created agent and block dependent work; archiving the final workspace for a worktree cancels the setup process tree, and setup/config handling avoids leaking source-only lifecycle files into unrelated target refs.
3. **Claude support when the daemon runs as root.** Claude Code rejects permission-bypass launch flags under UID 0. Paseo now detects that constraint, omits the SDK's dangerous-skip capability, and keeps Claude usable in its normal permission modes. Bypass remains visible but disabled with an explanation, and server-side validation prevents drafts, schedules, inherited subagents, or live mode changes from selecting it.
4. **Open assistant file links in the selected external target.** Ctrl-clicking a resolved assistant file link opens it in the current file-aware Open target; Cmd-click does the same on macOS. Editors receive the file and referenced line, file managers reveal the file, and supported forges open its branch URL. When the selected target cannot handle the workspace, Paseo keeps the normal side-pane behavior.

5. **Open folders as workspaces from the CLI.** `paseo .` waits for Desktop's host connection, opens an existing workspace for the folder or creates one, and reports failures in the app. Linux AppImage launches pass the required sandbox flag before Electron starts, and launch errors reach the terminal.
6. **Linux Desktop taskbar identity.** Packaged Linux windows include the Paseo icon and use the same window class as the application launcher, so the taskbar recognizes the app after startup.
7. **Access files outside the project.** Explorer shows and follows external symlinks, including linked folders. Chat links, previews, editing and downloads can access files outside the workspace with the daemon user's filesystem permissions. Composer mentions complete `@~/...`, absolute paths and parent-relative paths one directory at a time, including hidden files. Project searches also follow external symlinks without looping through cycles. Agent terminals stay visible in their owning workspace even when they run outside its directory, including in a symlink target. Live terminal lists and attention notifications follow that ownership.
8. **WebSocket upgrade error handling.** Retains the daemon upgrade dispatcher from [upstream PR #6812](https://github.com/getpaseo/paseo/pull/6812), so malformed upgrade requests cannot stop the daemon. Upstream replaced the service proxy with tunnel providers; the fork keeps that replacement.
9. **Names and faces on a shared host.** A reverse proxy that already asks for a login can sign people in: each username gets its own Paseo account, with no invite and no second password, and usernames on prompts from before accounts become accounts too. A workspace row shows up to three people who prompted its open agents, latest first, with the avatars from their accounts. A host with one person's account shows none. Turn the faces off in the sidebar display preferences' Show menu. See [reverse proxy sign-in](docs/permissions.md#reverse-proxy-sign-in).

10. **Downloads keep the app usable when authentication fails.** Browser and Electron downloads fetch the file before saving it, suppress browser login prompts, and reject HTTP errors or login redirects. Errors stay visible until dismissed. Native downloads also reject HTTP errors. Token-protected downloads support clients hosted on another origin.

11. **Background scripts do not affect agent status.** Upstream shows an idle agent as Waiting while anything it started is still alive. Here, background shells do not count: a leftover dev server or script neither puts an agent, tab, workspace row or subagent in Waiting nor hides its finished marker. Monitors, pull request watches and awaited subagents still show Waiting. The Background tasks pill still lists live scripts and lets you stop them. See [agent status](docs/agent-lifecycle.md#states).

12. **Actions on assistant file links.** Backports [upstream PR #9880](https://github.com/getpaseo/paseo/pull/9880). Right-click a file link to copy its path, open it, reveal it in Paseo or the local file manager, or download it. Native clients use long press. Paths retain literal percent characters and omit navigation line references; Ctrl/Cmd-click keeps the selected external Open target.

13. **New workspace setup layout and shortcuts.** New workspace puts the title at the top with Import session and the launch mode selector (`Chat` / terminal profiles) to its right, anchors a unified `surface1` setup card to the top and the prompt composer to the bottom, and replaces the duplicate bottom picker row with divided card bands of inline ARIA listbox controls for Host (with bordered Add host on its header), Project (with an inline filter bar activated by `Ctrl+F` / `Cmd+F`, `Esc` or `X` to clear, and bordered Add project to its right), Isolation (project directory, new worktree with inline starting-ref picker, existing worktree when available, and plugin items), and Agent profiles. Each shortcut group takes one Tab stop with roving focus, arrow-key navigation, and preserved focus across host switches. The project list stretches to fit available height and scrolls with a fading bottom edge once it hits the viewport limit, ordered by latest workspace prompt or creation time with icons and hover details. Profiles follow the composer's settings and stay visible but disabled for terminal launches.

14. **Links to workspace tabs and prompts on the web.** The address bar names the focused tab of the open workspace, as in `/workspace/<id>?agent=<agentId>` (or `?terminal=` / `?file=`), and the prompt you are reading in an agent's chat, as in `&prompt=<seq>`, so you can copy, bookmark, share, or reload a link to a specific agent or prompt. The prompt follows scrolling and chat outline clicks, and drops out when you return to the end of the chat. Opening a link focuses that tab, opens it if needed, and jumps to the prompt. Browser Back and Forward restore the tab and prompt each history entry showed. Native apps are unchanged.

15. **Browser tabs reach hosts behind an authenticating proxy.** Desktop browser tabs routed through a remote host open their own connection to it. For a direct TCP host, that connection now carries the host's saved password on the WebSocket upgrade, as the main connection does, so a reverse proxy that checks it lets the tab through instead of failing with "Tunnel transport failed". Relays never receive the password.

16. **Vite service hostnames.** Paseo sets `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` to the service's configured hostname or, when no route matches, `.trycloudflare.com`. To use both on one service, include `.trycloudflare.com` in Vite's `server.allowedHosts`.

17. **Direct service links per host.** Configure [service port routes](public-docs/worktrees.md#dynamic-port-allocation) in the daemon's `~/.paseo/config.json`. Scripts opens and copies the same URL on every device, including over relay. On-demand tunnels remain separate.

18. **Clickable service addresses.** In the Scripts popover, click a service address to open it with the same browser preference as the eye button. The adjacent copy button still copies the URL.

19. **Multi-select Open buttons.** The workspace header Open dropdown lets you toggle multiple editors, workspace links, Files, or forge targets at once. Each checked target appears as its own button in the header bar with a hover tooltip, saved per project in client-local storage so daemon protocols and mobile apps stay unchanged. Compact viewports cap visible buttons to one.

<p align="center">
  <img src="packages/website/public/logo.svg" width="64" height="64" alt="Paseo logo">
</p>

<h1 align="center">Paseo</h1>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://github.com/getpaseo/paseo/stargazers">
    <img src="https://img.shields.io/github/stars/getpaseo/paseo?style=flat&logo=github" alt="GitHub stars">
  </a>
  <a href="https://github.com/getpaseo/paseo/releases">
    <img src="https://img.shields.io/github/v/release/getpaseo/paseo?style=flat&logo=github" alt="GitHub release">
  </a>
  <a href="https://x.com/moboudra">
    <img src="https://img.shields.io/badge/%40moboudra-555?logo=x" alt="X">
  </a>
  <a href="https://discord.gg/jz8T2uahpH">
    <img src="https://img.shields.io/badge/Discord-555?logo=discord" alt="Discord">
  </a>
  <a href="https://www.reddit.com/r/PaseoAI/">
    <img src="https://img.shields.io/badge/Reddit-555?logo=reddit" alt="Reddit">
  </a>
</p>

<p align="center">
  <strong>The agentic development environment</strong><br>
  Run many coding agents at once, on any machine. From your desk and from your phone.
</p>

<p align="center">
  <img src="assets/readme-screenshots/desktop.png" alt="Paseo on a Mac: workspaces grouped by status, an agent chat, a browser, a terminal, and the changes for a pull request" width="100%">
</p>

<p align="center">
  <img src="assets/readme-screenshots/iphone.png" alt="Paseo on an iPhone: the workspace list, an agent chat, a diff, and a terminal" width="100%">
</p>

Paseo is an open source environment for working with coding agents. Start them, see what each one is doing, review their changes, and merge, all in one place.

- **Your agents and subscriptions:** Paseo runs Claude Code, Codex, Copilot, OpenCode, Pi, Cursor, Antigravity, Mistral Vibe, Muse Code, and many other agents as you installed them, with your skills and configuration. Switch providers at any time.
- **Many agents at once:** Give each task its own [workspace](https://paseo.sh/docs/workspaces) and Git worktree, so agents do not overwrite each other's work.
- **Orchestration:** An agent in Paseo can create worktrees, start other agents, and send them messages, across providers.
- **Review and merge:** Read diffs, edit files, use terminals, check your app in the built-in browser, and merge pull requests, in split panes that you arrange.
- **Native mobile apps:** Start agents, use terminals, review changes, and merge from iOS or Android, wherever you are.
- **Any machine:** Run agents on your laptop, a server at home, or the cloud. Connect directly, through SSH or Tailscale, or through the optional end-to-end encrypted relay.
- **Automation:** Use the [CLI](#cli), the [TypeScript SDK](#typescript-sdk), or the [MCP server](https://paseo.sh/docs/mcp). [Paseo Hub](https://paseo.sh/docs/hub) starts agents on your machines from a GitHub issue, a Slack message, or a schedule.
- **Voice:** Dictate a task or talk it through in voice mode.
- **Private:** No telemetry, tracking, or forced login. Your code stays on your machine.

## Sponsors

<!-- Sponsors: follow the instructions in packages/website/src/data/sponsors.ts. -->
<table>
  <tr valign="top">
    <td align="center" width="50%"><a href="https://hoplite.sh/?utm_source=paseo&utm_medium=readme&utm_campaign=sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/website/public/sponsors/hoplite-on-dark.svg"><img src="packages/website/public/sponsors/hoplite-on-light.svg" alt="Hoplite" height="56"></picture></a><br><sub>Hoplite runs swarms of coding agents in the cloud.</sub></td>
    <td align="center" width="50%"><a href="https://encore.dev/?utm_source=paseo&utm_medium=readme&utm_campaign=sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/website/public/sponsors/encore-on-dark.svg"><img src="packages/website/public/sponsors/encore-on-light.svg" alt="Encore" height="56"></picture></a><br><sub>Encore lets AI agents ship to production safely, at scale, in your own cloud.</sub></td>
  </tr>
  <tr valign="top">
    <td align="center" width="50%"><a href="https://logits.com/?utm_source=paseo&utm_medium=readme&utm_campaign=sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/website/public/sponsors/logits-on-dark.svg"><img src="packages/website/public/sponsors/logits-on-light.svg" alt="Logits" height="56"></picture></a><br><sub>Logits is a neolab that trains custom models and offers optimized inference for enterprises.</sub></td>
    <td align="center" width="50%"><a href="https://my.host/?utm_source=paseo&utm_medium=readme&utm_campaign=sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/website/public/sponsors/myhost-on-dark.svg"><img src="packages/website/public/sponsors/myhost-on-light.svg" alt="my.host" height="56"></picture></a><br><sub>my.host offers fast, affordable VPS servers, ready for your AI agents via MCP.</sub></td>
  </tr>
  <tr valign="top">
    <td align="center" width="50%"><a href="https://coreload.com/?utm_source=paseo&utm_medium=readme&utm_campaign=sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/website/public/sponsors/coreload-on-dark.svg"><img src="packages/website/public/sponsors/coreload-on-light.svg" alt="Coreload" height="56"></picture></a><br><sub>Agent-scale CI. 2× faster & 14× cheaper than GitHub. Independently verified #1 on runnersbench.com.</sub></td>
    <td align="center" valign="middle" width="50%"><a href="https://paseo.sh/sponsor">Become a sponsor</a></td>
  </tr>
</table>

## Terminals

Open terminals beside your agents, on the machine where the workspace runs. The same terminals are open on your phone.

<p align="center">
  <img src="assets/readme-screenshots/desktop-terminal.png" alt="Terminals in Paseo on a Mac: an editor, a test run, and a development server in split panes" width="100%">
</p>

## Plugins

Your agents can change Paseo itself. Ask for a screen, a theme, or an integration, and the agent builds it as a plugin. It works on desktop, web, iOS, and Android, and installs without a restart.

Plugins can add:

- **UI:** screens, sidebar items, workspace panels, Command Center items, slash commands, composer pills, attachment sources, timeline items, and themes.
- **Agent behavior:** change configuration, environment, and MCP servers, answer permission requests, and follow up when a turn ends.
- **Providers:** add a coding agent as a provider.

To install a plugin from the registry, run `paseo plugin add owner/slug`. You can also install one from Git or a local directory.

**[Browse plugins](https://paseo.sh/plugins)** · **[Plugin docs](https://paseo.sh/docs/plugins)**

Plugins run with access to your daemon machine and inside connected clients. Install only code that you trust.

## Getting Started

Paseo runs a server called the daemon on the machine where your agents work. The desktop, mobile, and web apps and the CLI connect to it.

### Prerequisites

You need at least one agent CLI installed and configured with your credentials:

- [Claude Code](https://docs.anthropic.com/en/docs/claude-code)
- [Codex](https://github.com/openai/codex)
- [GitHub Copilot](https://github.com/features/copilot/cli/)
- [OpenCode](https://github.com/anomalyco/opencode)
- [Pi](https://pi.dev)
- [Antigravity](https://paseo.sh/docs/providers/antigravity)
- [Mistral Vibe](https://paseo.sh/docs/providers/mistral-vibe)
- [Muse Code](https://paseo.sh/docs/providers/muse-code)
- [fx](https://paseo.sh/docs/providers/fx)
- [Hoplite](https://paseo.sh/docs/providers/hoplite)

Paseo also runs Cursor, Gemini CLI, and many other agents. See [Supported providers](https://paseo.sh/docs/providers) for the full list and setup steps.

### Desktop app (recommended)

Download it from [paseo.sh/download](https://paseo.sh/download) or the [GitHub releases page](https://github.com/getpaseo/paseo/releases). The app starts the daemon for you.

To connect from your phone, open **Settings → your host → Pair Device**.

### Server

On a server, a VM, or any machine without the desktop app, install the CLI and start the daemon:

```bash
npm install -g @getpaseo/cli
paseo
```

Paseo starts, then asks whether to enable the end-to-end encrypted relay for device pairing. If you decline, connect over SSH, Tailscale, or direct TCP.

For full setup and configuration, see:

- [Docs](https://paseo.sh/docs)
- [Remote access](https://paseo.sh/docs/server/remote-access)
- [Configuration reference](https://paseo.sh/docs/configuration)

### Docker

Run the Paseo daemon and self-hosted web UI in Docker:

```bash
docker run -d --name paseo \
  -p 6767:6767 \
  -e PASEO_PASSWORD=change-me \
  -v "$PWD/paseo-home:/home/paseo" \
  -v "$PWD:/workspace" \
  ghcr.io/getpaseo/paseo:latest
```

Open `http://localhost:6767` after it starts. Extend the base image with the agent CLIs you use, then provide credentials through environment variables or the persistent `/home/paseo` volume. See the [Docker documentation](https://paseo.sh/docs/server/docker) for full setup details.

## CLI

Start, follow, and direct agents from the terminal or a script.

```bash
paseo run --provider claude "implement user authentication"

# choose a model and work in a new worktree
paseo run --provider codex/gpt-5.5 --new-workspace worktree --new-branch feature-x "implement feature X"

paseo ls                           # list running agents
paseo attach abc123                # stream live output
paseo send abc123 "also add tests" # follow-up task

# run on a remote daemon; --cwd is a path on that host
paseo run --host workstation.local:6767 --cwd /workspace "run the full test suite"
```

See the [CLI guide](https://paseo.sh/docs/cli) and the [full command reference](https://paseo.sh/docs/reference/cli).

## TypeScript SDK

The desktop and mobile apps are clients of the same server API that is open to you. Use it from TypeScript with `@getpaseo/client`:

```ts
import { createPaseoClient } from "@getpaseo/client";

const client = createPaseoClient({ url: "ws://127.0.0.1:6767/ws" });
await client.connect();

const agent = await client.agents.create({
  config: { provider: "codex/gpt-5.5" },
  cwd: "/Users/me/dev/storefront",
  prompt: "Review the current diff and name the riskiest change.",
});

const result = await agent.waitForFinish();
console.log(result.lastMessage);

await client.close();
```

See the [SDK quickstart](https://paseo.sh/docs/sdk), [recipes](https://paseo.sh/docs/sdk/recipes), and [API reference](https://paseo.sh/docs/reference/sdk).

## Skills

[Skills](https://paseo.sh/docs/skills) teach your agents to work with other agents through Paseo.

```bash
npx skills add getpaseo/paseo
```

Then use them in any agent conversation:

- `/paseo`: manage agents, workspaces, and schedules.
- `/paseo-handoff`: transfer a task and its context to another agent. For example, plan with Claude Code, then hand off the implementation to Codex.
- `/paseo-advisor`: get a second opinion on your current work.
- `/paseo-committee`: get two independent analyses of a difficult problem.

## Development

Packages in this monorepo:

- `packages/server`: Paseo daemon (agent process orchestration, WebSocket API, MCP server)
- `packages/app`: Expo client (iOS, Android, web)
- `packages/cli`: `paseo` CLI for daemon and agent workflows
- `packages/desktop`: Electron desktop app
- `packages/relay`: Relay transport and encryption used by the daemon and clients
- `packages/website`: Marketing site and documentation (`paseo.sh`)

Common commands:

```bash
# run all local dev services
npm run dev

# run individual surfaces
npm run dev:server
npm run dev:app
npm run dev:desktop
npm run dev:website

# build the server stack
npm run build:server

# repo-wide checks
npm run typecheck
```

## Support Paseo

Paseo is an independent project used by tens of thousands of developers daily, shaped by the community and funded by the people who use it. Support the work on [GitHub Sponsors](https://github.com/sponsors/boudra). Companies can [sponsor Paseo](https://paseo.sh/sponsor#spot) monthly and have their logo shown at the top of this README and on the paseo.sh homepage and docs.

## Related projects

- [getpaseo/paseo-relay](https://github.com/getpaseo/paseo-relay): the official distributed relay, written in Elixir
- [paseo-vscode](https://marketplace.visualstudio.com/items?itemName=hinnes.paseo-vscode): a VS Code extension

## License

Apache-2.0
