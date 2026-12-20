# Claude Sidebar

**See every Claude Code session and helper agent at a glance, right beside the chat.**

A mod for the Claude desktop app that adds a **Running** panel: what needs you, what's running and for how long, how much context and output it's using, and your plan's usage limits.

<p align="center">
  <img src="docs/images/panel.png" alt="The Running panel: an overview of open sessions, helpers and output; usage limits; a Needs you alert; and a running session as a card of widgets with its helpers listed as rows" width="620">
</p>

<p align="center">
  macOS and Windows &nbsp;·&nbsp; six color schemes &nbsp;·&nbsp; nothing leaves your computer &nbsp;·&nbsp; MIT
</p>

---

## Install in one step

Paste this into any Claude Code session, in the desktop app or a terminal. Claude checks what's needed, asks you three setup questions, installs the panel, and confirms it worked.

```text
Install and set up the Claude Sidebar dashboard from github.com/noah-getpie/ClaudeSidebar for me.

1. Check what it uses: whether Python 3 runs (on macOS `/usr/bin/python3 --version`, on Windows `py -3 --version`), and whether the gh command is installed and signed in (run `gh auth status`). Tell me in one line what's missing. Neither is required: without python3 there are no token, context or helper stats, and without gh no pull-request details.
2. Ask me three questions, one at a time, each with its default first:
   - Look: ember (default), ocean, forest, sunset, neon or mono, which color the panel on black; or a full theme: slate (charcoal, a slate tile, monospaced figures), ember-glass (charcoal with tangerine and teal) or coral-flow (black with a coral heat ramp).
   - How many session cards to show: 3 (default), anywhere from 1 to 6.
   - Export a snapshot for a phone widget to iCloud Drive: no (default) or yes. On Windows this needs iCloud for Windows with iCloud Drive turned on.
3. Install it with my answers by running this in a shell, filling in the three values:
   claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar --config colorScheme=<scheme> --config sessionCards=<number> --config exportToICloud=<true or false>
   If cloning fails (for example, no GitHub SSH key), run it again with --marketplace https://github.com/noah-getpie/ClaudeSidebar.git instead.
4. Run `claude plugin list` and confirm that super-pinned@claude-sidebar is listed and enabled. If it isn't, show me the error.
5. Tell me to start a new session, or restart Claude Code, to see the Running panel beside the chat, that /super-pinned opens it again if I close it, and that /super-pinned theme <name> switches its look at any time.
```

Prefer a shell? One line installs it with the default settings:

```bash
claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar
```

More ways to install are [further down](#more-ways-to-install).

---

## What you see

### 1. What needs you, first

<p align="center">
  <img src="docs/images/needs-you.png" alt="A Needs you alert above a waiting session: its card has an amber Needs you chip, its name in big type, context 61%, output 148K tokens, 212 tool calls, no helpers running, and its branch and PR chips along the bottom" width="620">
</p>

Sessions waiting for your answer get an amber **NEEDS YOU** alert at the top of the panel. Session cards are ordered by urgency: needs you, then failed, then running, then the rest. Quiet sessions fold down to a single line.

### 2. Each session, at a glance

<p align="center">
  <img src="docs/images/busy-session.png" alt="A busy session: the overview and usage limits, then a running session called Onboarding Flow with context 24%, 163K output tokens today, 326 tool calls, 4 helpers running, its helper rows with their latest steps and run times, and its branch and PR along the bottom" width="620">
</p>

Each active session is a dark card made of smaller widgets:
- **Status:** a `● Running` or `● Needs you` chip and the session's name in big type.
- **Context:** how full the context window is, as a big number with a bar.
- **Output today**, **tool calls** and **helpers** running, each as a big number.
- **Branch and pull request** along the bottom, as chips: `PR #128 open`, `✓ checks`, `✓ approved`.

### 3. Helpers, folded until you want them

Every helper agent is one row: a dot in its run-time color, its name, what it's doing right now (like `Bash · npm test`), its run time and its output. Click its name or the ▾ to open it. A session shows four rows, then **Show all**, so a busy session never becomes a long scroll.

<p align="center">
  <img src="docs/images/helpers-all.png" alt="Six helper rows after Show all: four running with their latest step, two done, each with run time and output, and Show fewer at the bottom" width="620">
</p>

Click **Show all** and every helper is listed; **Show fewer** folds it back to four.

<p align="center">
  <img src="docs/images/helper-open.png" alt="An opened helper card: a red run-time gauge at 16:12, its name, Running, output tokens and tool calls, its latest step and the task it was given" width="620">
</p>

Click a row to open the helper's card: a gauge with its run time, its output and tool calls, its latest step, and the task it was given.

| Run time | Color |
| --- | --- |
| under 10 minutes | green |
| 10 to 15 minutes | orange |
| 15 minutes and over | red |

You can change both thresholds in the settings.

### 4. The overview and your limits

<p align="center">
  <img src="docs/images/overview.png" alt="The overview: five open sessions by status, two helpers running, 412K output today with a 12-hour graph, and the 5-hour and weekly usage limits" width="620">
</p>

At the top of the panel:
- your open sessions by status
- helpers running now
- output over the last 12 hours
- your plan's **5-hour and weekly usage limits**, with reset times

---

## Themes

<p align="center">
  <img src="docs/images/themes.png" alt="Three full themes side by side. Slate: charcoal cards, a deep slate-blue title tile, cream monospaced figures with small denominators, thin bars and a ring gauge. Ember Glass: charcoal cards, an ember-brown title tile, tangerine output and teal context. Coral Flow: black with gray cards, a rust title tile, and run times that warm from peach to ember" width="760">
</p>

Three full themes change the surfaces too, not only the accents:

- **`slate`**: quiet charcoal, a deep slate tile, cream figures in a monospaced face with small denominators (`24 / 100%`), thin bars and a ring for run time. Muted coral, sand and sage carry the statuses.
- **`ember-glass`**: charcoal cards and an ember tile; tangerine output, teal context, and green, orange and red run times.
- **`coral-flow`**: black and gray with a rust tile; run time warms from peach to coral to ember as it ages, with periwinkle context.

Switch at any time, in every open session at once, with no restart:

```text
/super-pinned theme slate
```

`/super-pinned theme` lists every look, and `/super-pinned theme default` goes back to the one in your settings. Every word in every theme reads at 4.5:1 or better on the surface it sits on.

## Color schemes

<p align="center">
  <img src="docs/images/color-schemes.png" alt="Six color schemes, each shown as fresh, warm and hot run-time gauges plus context and tool-call colors: ember, ocean, forest, sunset, neon and mono" width="620">
</p>

Pick one in the settings, or with `/super-pinned theme <name>`: `ember` (the default), `ocean`, `forest`, `sunset`, `neon` or `mono`. Every color reads at 4.5:1 or better on the panel's card grays. Any single color can be overridden with a hex value.

<details>
<summary><b>Every scheme's colors</b></summary>

| Scheme | Fresh | Warm | Hot | Context | Tool calls |
| --- | --- | --- | --- | --- | --- |
| ember | `#3fd17a` | `#ff8a2b` | `#ff3b4e` | `#4cc9f0` | `#b18cff` |
| ocean | `#5eead4` | `#60a5fa` | `#f472b6` | `#38bdf8` | `#a5b4fc` |
| forest | `#86efac` | `#facc15` | `#fb923c` | `#34d399` | `#bef264` |
| sunset | `#fde68a` | `#fb923c` | `#fb5a74` | `#f9a8d4` | `#c4b5fd` |
| neon | `#39ff14` | `#ffea00` | `#ff2bd6` | `#00f0ff` | `#c77dff` |
| mono | `#a3a3a3` | `#d4d4d4` | `#ffffff` | `#bdbdbd` | `#e5e5e5` |

</details>

---

## Settings

Change settings with `/plugin configure super-pinned@claude-sidebar` in a terminal session, or from a shell by piping in only what you want to change:

```bash
echo '{"colorScheme":"sunset","redAfterMinutes":"20"}' | claude plugin configure super-pinned@claude-sidebar --values-stdin
```

Restart Claude Code to apply them. A bad value falls back to its default.

<details>
<summary><b>All settings</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| Color scheme | `ember` | `ember`, `ocean`, `forest`, `sunset`, `neon` or `mono`. |
| Session cards | 3 | How many sessions get a card (1 to 6). |
| Helpers per session | 6 | How many helper cards each session shows (1 to 12). |
| Refresh every (seconds) | 10 | How often sessions and helpers are read again (5 to 300). |
| Orange after (minutes) | 10 | When a running helper turns from fresh to warm. |
| Red after (minutes) | 15 | When it turns hot; its gauge fills over this time. |
| Open the panel when a session starts | on | Off: open it yourself with `/super-pinned`. |
| Show the overview | on | Open sessions, helpers running, output over 12 hours. |
| Show usage limits | on | Your plan's 5-hour and weekly limits. |
| Show pull requests | on | Each session's PR, read with `gh`. |
| Export for a phone widget | off | Writes a small `snapshot.json` to iCloud Drive every 30 seconds. |
| Fresh, warm, hot, context and tool-call colors | blank | Optional hex colors, like `#ff8a2b`, that override one part of the scheme. |

</details>

---

## Requirements

Works on **macOS** and **Windows**. Linux works too, without the phone export.

- **The Claude desktop app's Code tab.** Gauges are drawn as SVG there; a terminal session gets text bars.
- **Python 3**, for tokens, context and helpers:
  - macOS: `/usr/bin/python3`, from the Xcode command-line tools (`xcode-select --install`).
  - Windows: the `py` launcher from [python.org](https://www.python.org/downloads/windows/). The Microsoft Store's `python` placeholder won't work.
- **`gh`, signed in**, for pull-request details (optional). On Windows: `winget install GitHub.cli`.

<details>
<summary><b>More ways to install</b></summary>

<a id="more-ways-to-install"></a>

With settings, add any `--config`:

```bash
claude plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar --config colorScheme=ocean --config sessionCards=3
```

No GitHub SSH key? Use the HTTPS address:

```bash
claude plugin install super-pinned --marketplace https://github.com/noah-getpie/ClaudeSidebar.git
```

At the prompt of a terminal session:

```
/plugin install super-pinned --marketplace noah-getpie/ClaudeSidebar
```

In the desktop app, where `/plugin` doesn't run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `noah-getpie/ClaudeSidebar`, then **Add plugin**.

Answer `y` to add the marketplace, then choose the user scope. The panel opens in each new session, and `/super-pinned` opens it again if you close it.

</details>

<details>
<summary><b>Notes for Windows</b></summary>

- **Python:** the mod tries `py -3` first, then `python` and `python3`.
- **Open buttons:** they hand `claude://` links to Windows' own link handler, which opens the Claude app as on a Mac.
- **Matching sessions to logs:** this uses PowerShell (`Get-CimInstance`) where a Mac uses `ps`. If PowerShell is blocked, the mod falls back to each folder's most recent log.
- **Phone export:** it writes to `%USERPROFILE%\iCloudDrive\ClaudeRunning`, where iCloud for Windows keeps iCloud Drive.

</details>

---

## Privacy: what it reads and writes

Nothing is sent anywhere.

- **Reads:**
  - your sessions, as the desktop app lists them
  - Claude Code's own logs under `~/.claude/projects`
  - your plan's usage limits
  - your PRs, through `gh`
- **Writes:**
  - a read-position cache at `~/.claude/super-pinned/cache.json`, so each refresh reads only new log lines
  - only with **Export for a phone widget** on: `snapshot.json` in iCloud Drive
- **Shares work across sessions:** every open session runs the panel, so they share one PR lookup a minute and one phone export.

The screenshots in this README use made-up sessions.

## Development

```bash
claude plugin test .
```

## License

MIT
