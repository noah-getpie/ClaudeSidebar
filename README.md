# Claude Sidebar: a Running dashboard for Claude Code

A Claude Code mod that adds a **Running** panel beside the chat in the Claude desktop app. At a glance it shows:

- **Overview:** your open sessions by status, the helper agents running now, and output over the last 12 hours.
- **Usage limits:** your plan's 5-hour and weekly limits, with reset times.
- **A card per session:** the three most recently active running sessions, with status, branch, context in use, output today and tool calls.
- **Helpers:** each helper agent with a run-time gauge that changes color as it runs (green, then orange after 10 minutes, red after 15), plus its output tokens and tool calls. Running helpers glow, and finished ones go quiet.
- **Pull requests:** each session's PR state, checks and review, read with the `gh` command.

## One-click install: paste this into Claude

Copy the block below into any Claude Code session, in the desktop app or a terminal. Claude checks what's needed, asks you three quick setup questions, installs the dashboard with your answers, and confirms it worked.

```text
Install and set up the Claude Sidebar dashboard from github.com/noah-getpie/ClaudeSidebar for me.

1. Check what it uses: whether Python 3 runs (on macOS `/usr/bin/python3 --version`, on Windows `py -3 --version`), and whether the gh command is installed and signed in (run `gh auth status`). Tell me in one line what's missing. Neither is required: without python3 there are no token, context or helper stats, and without gh no pull-request details.
2. Ask me three questions, one at a time, each with its default first:
   - Color scheme: ember (default), ocean, forest, sunset, neon or mono.
   - How many session cards to show: 3 (default), anywhere from 1 to 6.
   - Export a snapshot for a phone widget to iCloud Drive: no (default) or yes. On Windows this needs iCloud for Windows with iCloud Drive turned on.
3. Install it with my answers by running this in a shell, filling in the three values:
   claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar --config colorScheme=<scheme> --config sessionCards=<number> --config exportToICloud=<true or false>
   If cloning fails (for example, no GitHub SSH key), run it again with --marketplace https://github.com/noah-getpie/ClaudeSidebar.git instead.
4. Run `claude plugin list` and confirm that super-pinned@claude-sidebar is listed and enabled. If it isn't, show me the error.
5. Tell me to start a new session, or restart Claude Code, to see the Running panel beside the chat, and that /super-pinned opens it again if I close it.
```

## Install by hand

One line in a shell installs it with the default settings:

```bash
claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar
```

With settings, add any `--config` you like:

```bash
claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar --config colorScheme=ocean --config sessionCards=3
```

No GitHub SSH key? Use the HTTPS address instead:

```bash
claude plugin install super-pinned --marketplace https://github.com/noah-getpie/ClaudeSidebar.git
```

At the prompt of a terminal session:

```
/plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar
```

From a shell:

```bash
claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `noah-getpie/ClaudeSidebar`, then **Add plugin**.

Answer `y` to add the marketplace, then choose the user scope. The panel opens in each new session; `/super-pinned` opens it again if you close it.

## Settings

Change these with `/plugin configure super-pinned@claude-sidebar` in a terminal session, or from a shell by piping in only the settings you want to change:

```bash
echo '{"colorScheme":"sunset","redAfterMinutes":"20"}' | claude plugin configure super-pinned@claude-sidebar --values-stdin
```

Restart Claude Code afterwards to apply them. Every value is checked, and a bad one falls back to its default.

| Setting | Default | What it does |
| --- | --- | --- |
| Color scheme | `ember` | The panel's colors: `ember`, `ocean`, `forest`, `sunset`, `neon` or `mono`. |
| Session cards | 3 | How many sessions get a card (1 to 6). |
| Helpers per session | 6 | How many helper cards each session shows (1 to 12). |
| Refresh every (seconds) | 10 | How often sessions and helpers are read again (5 to 300). |
| Orange after (minutes) | 10 | When a running helper turns from the fresh color to the warm one. |
| Red after (minutes) | 15 | When it turns to the hot color; its gauge fills over this time. |
| Open the panel when a session starts | on | Off: open it yourself with `/super-pinned`. |
| Show the overview | on | Open sessions, helpers running, output over 12 hours. |
| Show usage limits | on | Your plan's 5-hour and weekly limits. |
| Show pull requests | on | Each session's PR, read with `gh`. |
| Export for a phone widget | off | Writes a small `snapshot.json` to iCloud Drive/ClaudeRunning every 30 seconds. |
| Fresh, warm, hot, context and tool-call colors | blank | Optional hex colors, like `#ff8a2b`, that override one part of the scheme. |

### Color schemes

| Scheme | Fresh | Warm | Hot | Context | Tool calls |
| --- | --- | --- | --- | --- | --- |
| ember | `#3fd17a` | `#ff8a2b` | `#ff3b4e` | `#4cc9f0` | `#b18cff` |
| ocean | `#5eead4` | `#60a5fa` | `#f472b6` | `#38bdf8` | `#a5b4fc` |
| forest | `#86efac` | `#facc15` | `#fb923c` | `#34d399` | `#bef264` |
| sunset | `#fde68a` | `#fb923c` | `#fb5a74` | `#f9a8d4` | `#c4b5fd` |
| neon | `#39ff14` | `#ffea00` | `#ff2bd6` | `#00f0ff` | `#c77dff` |
| mono | `#a3a3a3` | `#d4d4d4` | `#ffffff` | `#bdbdbd` | `#e5e5e5` |

Every scheme color reads at 4.5:1 or better on the panel's card grays and on a running helper's tinted card.

## Requirements

Works on **macOS** and **Windows** (Linux too, without the phone export).

- The Claude desktop app's Code tab. Gauges and meters are drawn as SVG there; a terminal session gets text bars instead.
- Python 3, which reads Claude Code's logs on your computer for tokens, context and helpers:
  - macOS: `/usr/bin/python3`, which comes with the Xcode command-line tools (`xcode-select --install`).
  - Windows: the Python launcher `py`, from [python.org](https://www.python.org/downloads/windows/). The mod tries `py -3` first, then `python` and `python3`. The Microsoft Store's `python` stand-in doesn't count; install the real thing.
- `gh`, signed in, for pull-request details. Without it, PRs show their number only. On Windows, `winget install GitHub.cli`.

### On Windows

- **Open** buttons hand `claude://` links to Windows' own link handler, so they open the Claude app as on a Mac.
- Matching sessions to their logs uses PowerShell (`Get-CimInstance`) where a Mac uses `ps`. If that's blocked, the mod falls back to each folder's most recent log.
- The phone export writes to `%USERPROFILE%\iCloudDrive\ClaudeRunning`, where iCloud for Windows keeps iCloud Drive.

## What it reads and writes

- **Reads:** your sessions as the desktop app lists them; Claude Code's own logs under `~/.claude/projects`; your plan's usage limits; and, with `gh`, your PRs. Nothing is sent anywhere.
- **Writes:** a read-position cache at `~/.claude/super-pinned/cache.json` (`%USERPROFILE%\.claude\super-pinned\cache.json` on Windows), so each refresh reads only new log lines; and, only with **Export for a phone widget** on, `snapshot.json` in iCloud Drive (`~/Library/Mobile Documents/com~apple~CloudDocs/ClaudeRunning` on a Mac, `%USERPROFILE%\iCloudDrive\ClaudeRunning` on Windows).
- **Shares work across sessions:** every open session runs the panel, so they share one PR lookup a minute, and one phone export.

## Test

```bash
claude plugin test .
```

## License

MIT
