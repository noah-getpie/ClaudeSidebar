import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, PluginOptions, Register, RenderChildren } from 'claude-code'

import type { Card, Detail, Helper, PrInfo, Snapshot, Tokens, Usage } from '../types'

const PANE = 'super-pinned'
const TITLE = 'Running'
const STORE_SINCE = 'working-since'
// A look picked with /super-pinned theme, shared by every session; unset, the settings' own.
const STORE_THEME = 'theme'
const SESSIONS = 'ccd_session_mgmt'
// How many session cards show. A setting: see `configure`.
let BLOCKS = 3

const EMPTY: Snapshot = { cards: [], fetchedAt: 0, error: null }

const snapshot = atom({ plugin: 'super-pinned', key: 'snapshot' } as const, EMPTY, { shape: 'snap-1' })
const prs = atom({ plugin: 'super-pinned', key: 'prs' } as const, {} as Record<string, PrInfo>, { shape: 'prs-2' })
const details = atom({ plugin: 'super-pinned', key: 'details' } as const, {} as Record<string, Detail>, {
  shape: 'details-2',
})
const shown = atom({ plugin: 'super-pinned', key: 'shown' } as const, [] as string[], { shape: 'shown-1' })
const workingSince = atom({ plugin: 'super-pinned', key: 'workingSince' } as const, {} as Record<string, number>, {
  shape: 'since-1',
})
const now = atom({ plugin: 'super-pinned', key: 'now' } as const, 0)
const usage = atom({ plugin: 'super-pinned', key: 'usage' } as const, null as Usage | null, { shape: 'usage-1' })
// Helpers open one at a time from a compact row; a session shows four rows until asked for all.
const expandedHelpers = atom({ plugin: 'super-pinned', key: 'expandedHelpers' } as const, [] as string[], { shape: 'open-1' })
const showAllHelpers = atom({ plugin: 'super-pinned', key: 'showAllHelpers' } as const, [] as string[], { shape: 'all-1' })
const ROWS_BEFORE_MORE = 4

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(one => one !== id) : [...list, id])

// Black ground, warm off-white words. On a helper, green, orange and red say how
// long it has run; amber asks; done is white and idle gray, so no status color
// means two things.
const R = {
  void: '#000000',
  edge: '#2a2a2a', // a helper card's outline
  inset: '#1c1c1c', // a card inside a card, such as the PR
  card: '#141414', // each widget: a step above black; every text color still clears 4.5:1 on it
  text: '#f2ede9',
  sub: '#cfc7c2', // a finished helper's title: a step below white
  muted: '#8f8580',
  faint: '#463e3a', // empty gauge segments: 2.0:1 on black, visible but quiet
  red: '#ff3b4e',
  orange: '#ff8a2b',
  amber: '#ffc247',
  ink: '#160e0a', // dark text on a filled status pill: 5.4:1 or better on every scheme's pill
  mutedLive: '#a8a09b', // labels on a tinted, running card: 5.7:1 or better there
  cyan: '#4cc9f0', // context, everywhere: 8.9:1 or better on every card
  violet: '#b18cff', // tool calls, everywhere: 6.5:1 or better on every card
  green: '#3fd17a',
  // A theme may fill the session's title tile and the branch strip with colors of
  // their own; by default they are plain insets.
  hero: '#1c1c1c',
  heroText: '#f2ede9',
  heroMuted: '#8f8580',
  alt: '#1c1c1c',
  altText: '#cfc7c2',
  // The face for figures drawn as pictures (big numbers, the title, gauges); mono
  // says it is monospaced, so every character takes the same room.
  font: '-apple-system, system-ui, Segoe UI, sans-serif',
  mono: false,
}
// The look before any theme or color is applied, so a theme change starts clean.
const BASE = { ...R }

// Full themes: every surface and color, for a different look altogether.
export type Theme = Partial<typeof R> & { label: string }
// Each was measured: every word clears 4.5:1 on the surface it sits on.
export const THEMES: Record<string, Theme> = {
  // Quiet charcoal, a deep slate tile and cream monospaced figures.
  slate: {
    label: 'Slate', mono: true,
    void: '#0f0f12', card: '#19191c', inset: '#212124', text: '#f0ebdd', sub: '#cdc8bc',
    muted: '#94949a', mutedLive: '#a3a3a9', faint: '#4f4f55',
    red: '#ffb1a2', orange: '#ecbd85', green: '#a9cc9e', amber: '#f2cf72', cyan: '#a3b8e2', violet: '#c7b5ec', ink: '#16161a',
    hero: '#2f3a52', heroText: '#f6f1e4', heroMuted: '#c3cbdb', alt: '#262628', altText: '#d8d6cd',
    font: "Monaco, 'Andale Mono', Menlo, 'SF Mono', Consolas, 'Lucida Console', 'Courier New', monospace",
  },
  // Charcoal cards, an ember tile, tangerine output and teal context.
  'ember-glass': {
    label: 'Ember Glass',
    void: '#0d0d0d', card: '#1a1a1a', inset: '#242424', text: '#f5f2ee', sub: '#cdc8c2',
    muted: '#9b958f', mutedLive: '#aaa49e', faint: '#55514d',
    red: '#ff6a48', orange: '#ffa24c', green: '#4fd27e', amber: '#f6c431', cyan: '#2fc9b5', violet: '#e9dccb', ink: '#1a1206',
    hero: '#2a201b', heroText: '#fbf7f2', heroMuted: '#aca39b', alt: '#1f1f1f', altText: '#cdc8c2',
  },
  // Black and gray, a rust tile; run time warms from peach to ember as it ages.
  'coral-flow': {
    label: 'Coral Flow',
    void: '#000000', card: '#161616', inset: '#202020', text: '#f5f3f2', sub: '#c9c4c1',
    muted: '#8f8986', mutedLive: '#a39d99', faint: '#57514e',
    red: '#ff5f4b', orange: '#f4956f', green: '#f7cbb8', amber: '#f7c15c', cyan: '#8f93f2', violet: '#d593d6', ink: '#1a0f0a',
    hero: '#2a120b', heroText: '#fff4ef', heroMuted: '#c89c8c', alt: '#1b1c2c', altText: '#d9daf7',
    font: "'Avenir Next', -apple-system, system-ui, 'Segoe UI', sans-serif",
  },
}

// Everything a person can change, from Claude Code's plugin settings (the
// manifest's `userConfig`). Each value is checked, and a bad one falls back to
// its default rather than breaking the panel.
const CFG = {
  helpersPerSession: 6,
  refreshMs: 10_000,
  openOnStart: true,
  showOverview: true,
  showUsageLimits: true,
  showPullRequests: true,
  exportToICloud: false,
}

// Color schemes: fresh, warm and hot run times, then context and tool calls.
// Every color clears 4.5:1 on each card gray and on its own tinted card.
export const SCHEMES: Record<string, { fresh: string; warm: string; hot: string; context: string; tools: string }> = {
  ember: { fresh: '#3fd17a', warm: '#ff8a2b', hot: '#ff3b4e', context: '#4cc9f0', tools: '#b18cff' },
  ocean: { fresh: '#5eead4', warm: '#60a5fa', hot: '#f472b6', context: '#38bdf8', tools: '#a5b4fc' },
  forest: { fresh: '#86efac', warm: '#facc15', hot: '#fb923c', context: '#34d399', tools: '#bef264' },
  sunset: { fresh: '#fde68a', warm: '#fb923c', hot: '#fb5a74', context: '#f9a8d4', tools: '#c4b5fd' },
  neon: { fresh: '#39ff14', warm: '#ffea00', hot: '#ff2bd6', context: '#00f0ff', tools: '#c77dff' },
  mono: { fresh: '#a3a3a3', warm: '#d4d4d4', hot: '#ffffff', context: '#bdbdbd', tools: '#e5e5e5' },
}

export function configure(options: PluginOptions): void {
  const num = (key: string, fallback: number, min: number, max: number): number => {
    const v = options[key]
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
  }
  const bool = (key: string, fallback: boolean): boolean => {
    const v = options[key]
    return typeof v === 'boolean' ? v : fallback
  }
  const hex = (key: string, fallback: string): string => {
    const v = options[key]
    return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback
  }
  BLOCKS = Math.round(num('sessionCards', 3, 1, 6))
  CFG.helpersPerSession = Math.round(num('helpersPerSession', 6, 1, 12))
  CFG.refreshMs = Math.round(num('refreshSeconds', 10, 5, 300)) * 1000
  const orange = num('orangeAfterMinutes', 10, 1, 240)
  const red = num('redAfterMinutes', 15, 1, 480)
  RUN_ORANGE_MS = Math.min(orange, red) * 60_000
  RUN_RED_MS = Math.max(orange, red) * 60_000
  CFG.openOnStart = bool('openOnStart', true)
  CFG.showOverview = bool('showOverview', true)
  CFG.showUsageLimits = bool('showUsageLimits', true)
  CFG.showPullRequests = bool('showPullRequests', true)
  CFG.exportToICloud = bool('exportToICloud', false)
  // The scheme first; any single color given as hex overrides it.
  const named = typeof options['colorScheme'] === 'string' ? options['colorScheme'] : 'ember'
  Object.assign(R, BASE)
  const theme = THEMES[named]
  if (theme) {
    const { label: _label, ...colors } = theme
    Object.assign(R, colors)
  } else {
    const scheme = SCHEMES[named] ?? SCHEMES['ember']!
    Object.assign(R, { green: scheme.fresh, orange: scheme.warm, red: scheme.hot, cyan: scheme.context, violet: scheme.tools })
  }
  R.green = hex('freshColor', R.green)
  R.orange = hex('warmColor', R.orange)
  R.red = hex('hotColor', R.red)
  R.cyan = hex('contextColor', R.cyan)
  R.violet = hex('toolsColor', R.violet)
}

type Chip = { glyph: string; label: string; color: string; isInverse: boolean }

export function chipOf(card: Card): Chip {
  switch (card.state) {
    case 'working':
      return { glyph: '●', label: 'Running', color: R.red, isInverse: false }
    case 'needs_input':
      return { glyph: '●', label: 'Needs you', color: R.amber, isInverse: false }
    case 'failed':
      return { glyph: '●', label: 'Failed', color: R.red, isInverse: false }
    case 'unread':
      return { glyph: '●', label: 'Done', color: R.text, isInverse: false }
    case 'idle':
      return card.live
        ? { glyph: '●', label: 'Idle', color: R.muted, isInverse: false }
        : { glyph: '○', label: 'Stopped', color: R.muted, isInverse: false }
    default:
      return { glyph: '○', label: 'Stopped', color: R.muted, isInverse: false }
  }
}

const PR_LOOK: Record<PrInfo['state'], string> = {
  OPEN: R.orange,
  MERGED: R.green,
  CLOSED: R.muted,
  DRAFT: R.muted,
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const hours = Math.floor(m / 60)
  if (hours < 24) return `${hours}h ${m % 60}m`
  return `${Math.floor(hours / 24)}d`
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}K`
  return String(n)
}

function segments(fraction: number, count: number): [string, string] {
  const filled = Math.max(0, Math.min(count, Math.round(fraction * count)))
  return ['▰'.repeat(filled), '▱'.repeat(count - filled)]
}

const spent = (t: Tokens) => t.in + t.out + t.cw

async function callJson($: Engine, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const result = await $.mcp.call(SESSIONS, tool, args)
  const text = result.content.map((block: unknown) => (block as { text?: string }).text ?? '').join('')
  if (result.isError) throw new Error(text || `${tool} failed`)
  return JSON.parse(text)
}

type RawSession = {
  sessionId: string
  title?: string
  state?: string
  live?: boolean
  pinned?: boolean
  lastActivityAt?: string
  cwd?: string
  link?: string
  prNumber?: number
  startedBy?: string
  nestedUnder?: string
  isArchived?: boolean
  pid?: number
}

function toCard(raw: RawSession): Card {
  return {
    id: raw.sessionId,
    title: raw.title ?? 'Untitled',
    state: raw.state ?? 'idle',
    live: raw.live ?? false,
    pinned: raw.pinned ?? false,
    lastActivityAt: raw.lastActivityAt ?? '',
    cwd: raw.cwd ?? '',
    link: raw.link ?? '',
    prNumber: raw.prNumber ?? null,
    parent: raw.startedBy ?? raw.nestedUnder ?? null,
    pid: raw.pid ?? null,
  }
}

const isRunning = (card: Card) => card.state === 'working' || card.state === 'needs_input'

// How urgent a session is, most first: waiting on you, failed, running, the rest.
export function urgency(card: Card): number {
  if (card.state === 'needs_input') return 0
  if (card.state === 'failed') return 1
  if (card.state === 'working') return 2
  return 3
}

// The blocks, most urgent first and newest first within each kind. While fewer
// than three need attention, the most recently active others fill the rest. A
// session another one started shows inside its parent's block, not on its own.
export function pickBlocks(cards: Card[]): string[] {
  const ids = new Set(cards.map(card => card.id))
  const topLevel = cards.filter(card => card.parent === null || !ids.has(card.parent))
  const order = (a: Card, b: Card) => urgency(a) - urgency(b) || b.lastActivityAt.localeCompare(a.lastActivityAt)
  return [...topLevel].sort(order).slice(0, BLOCKS).map(card => card.id)
}

let isRefreshing = false

async function refresh($: Engine): Promise<void> {
  if (isRefreshing) return
  isRefreshing = true
  try {
    await refreshOnce($)
  } finally {
    isRefreshing = false
  }
}

// The settings as loaded, and the look picked on top of them, if any.
let OPTIONS: PluginOptions = {}
let picked: string | undefined

// Follows a look picked in any session; true when it changed here.
export async function followTheme($: Engine): Promise<boolean> {
  const value = await $.store.get(STORE_THEME)
  const pick = typeof value === 'string' && (THEMES[value] || SCHEMES[value]) ? value : undefined
  if (pick === picked) return false
  picked = pick
  configure(pick === undefined ? OPTIONS : { ...OPTIONS, colorScheme: pick })
  return true
}

// Every look by name, for /super-pinned theme.
export const LOOKS = (): string[] => [...Object.keys(SCHEMES), ...Object.keys(THEMES)]

async function refreshOnce($: Engine): Promise<void> {
  await followTheme($)
  const at = await $.clock.now()
  await update($, now, () => at)

  let cards: Card[]
  try {
    const list = (await callJson($, 'list_sessions', { limit: 60 })) as RawSession[]
    cards = list.filter(raw => !raw.isArchived).map(toCard)
    try {
      const self = toCard((await callJson($, 'get_session', { session_id: 'self' })) as RawSession)
      cards = [self, ...cards.filter(card => card.id !== self.id)]
    } catch {
      // This session alone is missing then; the rest still shows.
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await update($, snapshot, old => ({ ...old, error: message, fetchedAt: at }))
    return
  }

  // Remember when each session was first seen working, across sessions.
  const since = ((await $.store.get(STORE_SINCE)) ?? {}) as Record<string, number>
  const nextSince: Record<string, number> = {}
  for (const card of cards) {
    if (card.state === 'working') nextSince[card.id] = since[card.id] ?? at
  }
  await $.store.set(STORE_SINCE, nextSince)
  await update($, workingSince, () => nextSince)

  const ids = pickBlocks(cards)
  await update($, shown, () => ids)
  await update($, snapshot, () => ({ cards, fetchedAt: at, error: null }))

  // Every open session, for the overview; the blocks read the same details.
  const open = cards.filter(card => card.live || ids.includes(card.id)).slice(0, 16)
  await refreshDetails($, open)
}

// Reads Claude Code's own logs on this Mac: each session's token use, context,
// branch and model, and each helper's (~/.claude/projects/<folder>/<session>/subagents).
// Keeps a read offset per log in ~/.claude/super-pinned/cache.json, so only new
// lines are read. Prints {"<sessionId>": Detail}.
const SCAN = String.raw`import sys, json, os, glob, re, time, subprocess
from datetime import datetime, timezone

HOME = os.path.expanduser('~/.claude')
CACHE_DIR = os.path.join(HOME, 'super-pinned')
CACHE = os.path.join(CACHE_DIR, 'cache.json')
try:
    cache = json.load(open(CACHE))
except Exception:
    cache = {}
now = time.time()
today = datetime.now().strftime('%Y-%m-%d')
seen = set()

def zero():
    return {'in': 0, 'out': 0, 'cw': 0, 'cr': 0, 'tools': 0}

def local_hour(ts):
    try:
        return datetime.fromisoformat(ts.replace('Z', '+00:00')).astimezone().strftime('%Y-%m-%dT%H')
    except Exception:
        return ''

def last_hours(n):
    t = time.time()
    return [datetime.fromtimestamp(t - 3600 * i).strftime('%Y-%m-%dT%H') for i in range(n - 1, -1, -1)]

def local_day(ts):
    try:
        return datetime.fromisoformat(ts.replace('Z', '+00:00')).astimezone().strftime('%Y-%m-%d')
    except Exception:
        return today

def step_of(block):
    # A helper's latest step, in a few words: the tool and what it touched.
    name = block.get('name') or 'tool'
    inp = block.get('input') or {}
    if not isinstance(inp, dict):
        return name
    for key in ('description', 'command', 'file_path', 'path', 'pattern', 'url', 'query', 'prompt'):
        v = inp.get(key)
        if isinstance(v, str) and v.strip():
            v = v.strip().splitlines()[0]
            if key == 'command':
                # Skip a leading change of folder: show the command that does the work.
                v = re.sub(r'^\s*cd\s+("[^"]*"|\'[^\']*\'|\S+)\s*(&&|;)\s*', '', v)
            if key in ('file_path', 'path'):
                v = os.path.basename(v.rstrip('/\\')) or v
            return (name + ' \u00b7 ' + v)[:90]
    return name

def first_text(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        for b in content:
            if isinstance(b, dict) and b.get('type') == 'text' and b.get('text'):
                return b['text']
    return ''

def scan(path):
    seen.add(path)
    st = os.stat(path)
    c = cache.get(path)
    # A new cache version reads the log again from the top, once.
    if not c or c.get('off', 0) > st.st_size or c.get('v') != 4:
        c = {'v': 4, 'off': 0, 'last': '', 'days': {}, 'hours': {}, 'total': zero(), 'ctx': 0, 'maxctx': 0,
             'model': '', 'branch': '', 'task': '', 'now': ''}
    if st.st_size > c['off']:
        with open(path, 'rb') as f:
            f.seek(c['off'])
            data = f.read()
        end = data.rfind(b'\n') + 1
        for line in data[:end].split(b'\n'):
            # The task a helper was given is its log's first user message.
            if not c['task'] and b'"type":"user"' in line and b'"usage"' not in line:
                try:
                    u = json.loads(line)
                    if u.get('type') == 'user' and isinstance(u.get('message'), dict):
                        t = first_text(u['message'].get('content')).strip()
                        if t and not t.startswith('<'):
                            c['task'] = ' '.join(t.split())[:280]
                except Exception:
                    pass
            if b'"usage"' not in line:
                continue
            try:
                d = json.loads(line)
            except Exception:
                continue
            m = d.get('message')
            if not isinstance(m, dict) or d.get('type') != 'assistant':
                continue
            day = local_day(d.get('timestamp', ''))
            bucket = c['days'].setdefault(day, zero())
            tools = 0
            for b in m.get('content') or []:
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    tools += 1
                    c['now'] = step_of(b)
            bucket['tools'] += tools
            c['total']['tools'] += tools
            if d.get('gitBranch'):
                c['branch'] = d['gitBranch']
            if m.get('model') and not str(m['model']).startswith('<'):
                c['model'] = m['model']
            mid = m.get('id') or ''
            if mid and mid == c['last']:
                continue
            c['last'] = mid
            u = m.get('usage') or {}
            parts = u.get('iterations') or [u]
            hour = local_hour(d.get('timestamp', ''))
            for x in parts:
                if hour:
                    c['hours'][hour] = c['hours'].get(hour, 0) + (x.get('output_tokens') or 0)
                for key, name in (('in', 'input_tokens'), ('out', 'output_tokens'),
                                  ('cw', 'cache_creation_input_tokens'), ('cr', 'cache_read_input_tokens')):
                    v = x.get(name) or 0
                    bucket[key] += v
                    c['total'][key] += v
            lastx = parts[-1] if parts else {}
            ctx = (lastx.get('input_tokens') or 0) + (lastx.get('cache_read_input_tokens') or 0) + \
                  (lastx.get('cache_creation_input_tokens') or 0)
            if ctx:
                c['ctx'] = ctx
                c['maxctx'] = max(c['maxctx'], ctx)
        c['off'] += end
        for day in sorted(c['days'])[:-3]:
            del c['days'][day]
        for hour in sorted(c['hours'])[:-48]:
            del c['hours'][hour]
    cache[path] = c
    return c

def log_id(sid, pid, folder):
    # The app's id and the log's differ once a session is resumed: the running
    # process names its log in --resume or --session-id.
    if pid and pid.isdigit():
        try:
            if os.name == 'nt':
                # Windows has no ps: PowerShell reads the process's command line.
                args = subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command',
                                       '(Get-CimInstance Win32_Process -Filter "ProcessId=%s").CommandLine' % pid],
                                      capture_output=True, text=True, timeout=10).stdout
            else:
                # The desktop app may pass a session's options in its environment
                # (--args-from-env), so read the command line with the environment.
                args = subprocess.run(['/bin/ps', 'eww', '-o', 'command=', '-p', pid], capture_output=True,
                                      text=True, timeout=5).stdout
            # --session-id names the log a session writes; a forked session also
            # carries --resume, naming the log it was copied from. Prefer the first.
            for flag in ('session-id', 'resume'):
                m = re.search(r'--' + flag + r'[= ]"?([0-9a-fA-F-]{36})', args or '')
                if m and os.path.exists(os.path.join(folder, m.group(1) + '.jsonl')):
                    return m.group(1)
        except Exception:
            pass
    raw = sid[6:] if sid.startswith('local_') else sid
    own = os.path.join(folder, raw + '.jsonl')
    logs = glob.glob(os.path.join(folder, '*.jsonl'))
    if os.path.exists(own):
        # A resumed session writes a newer log than the one named after it. If one
        # in the same folder was written since, and recently, it is the live one.
        newest = max(logs, key=os.path.getmtime) if logs else own
        if newest != own and os.path.getmtime(newest) > os.path.getmtime(own) and now - os.path.getmtime(newest) < 3600:
            return os.path.basename(newest)[:-6]
        return raw
    # No process named it and the app's id has no log (the session asking, say):
    # the folder's most recently written log is the live one.
    logs = glob.glob(os.path.join(folder, '*.jsonl'))
    if logs:
        return os.path.basename(max(logs, key=os.path.getmtime))[:-6]
    return raw

out = {}
for arg in sys.argv[1:]:
    sid, pid, cwd = arg.split('|', 2)
    folder = os.path.join(HOME, 'projects', re.sub(r'[^A-Za-z0-9]', '-', cwd))
    base = os.path.join(folder, log_id(sid, pid, folder))
    detail = {'branch': '', 'model': '', 'ctx': 0, 'window': 200000, 'today': zero(), 'helpers': [], 'doneToday': 0,
              'hours': [0] * 12}
    window_hours = last_hours(12)
    try:
        c = scan(base + '.jsonl')
        detail.update(branch=c['branch'], model=c['model'], ctx=c['ctx'],
                      window=1000000 if c['maxctx'] > 200000 else 200000,
                      today=c['days'].get(today, zero()),
                      hours=[c['hours'].get(h, 0) for h in window_hours])
    except Exception:
        pass
    helpers = []
    for meta in glob.glob(os.path.join(base, 'subagents', '*.meta.json')):
        log = meta[:-10] + '.jsonl'
        try:
            d = json.load(open(meta))
            st = os.stat(log)
        except Exception:
            continue
        started = getattr(st, 'st_birthtime', st.st_ctime)
        last = st.st_mtime
        if d.get('finished') is True:
            if now - last < 86400:
                detail['doneToday'] += 1
            if now - last > 1800:
                continue
            status = 'done'
        else:
            if now - last > 3600:
                continue
            status = 'running' if now - last < 900 else 'stalled'
        try:
            hc = scan(log)
            usage = hc['total']
            detail['hours'] = [a + hc['hours'].get(h, 0) for a, h in zip(detail['hours'], window_hours)]
        except Exception:
            hc, usage = {'model': ''}, zero()
        helpers.append({'id': os.path.basename(meta)[:-10], 'description': d.get('description') or 'Helper',
                        'type': d.get('agentType') or 'agent', 'model': d.get('model') or hc.get('model') or '',
                        'status': status, 'startedAt': int(started * 1000), 'lastAt': int(last * 1000),
                        'usage': usage, 'task': hc.get('task', ''), 'now': hc.get('now', '')})
        # A running helper's log is also part of today's spend.
    order = {'running': 0, 'stalled': 1, 'done': 2}
    helpers.sort(key=lambda h: (order[h['status']], -h['lastAt']))
    detail['helpers'] = helpers[:12]
    out[sid] = detail

for path in list(cache):
    if path not in seen and not os.path.exists(path):
        del cache[path]
try:
    os.makedirs(CACHE_DIR, exist_ok=True)
    tmp = CACHE + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(cache, f)
    os.replace(tmp, CACHE)
except Exception:
    pass
print(json.dumps(out))
`

// Which computer this is: Windows says so in OS; a Mac's home is under /Users.
export type Platform = 'mac' | 'windows' | 'linux'

async function platform($: Engine): Promise<Platform> {
  let os: string | undefined
  let home: string | undefined
  try {
    os = await $.env.get('OS')
    home = await $.env.get('HOME')
  } catch {
    // No environment to read: assume a Mac, as the panel first was.
  }
  return os === 'Windows_NT' ? 'windows' : home !== undefined && !home.startsWith('/Users/') ? 'linux' : 'mac'
}

// The commands each computer has, tried in order until one runs.
export const COMMANDS: Record<Platform, { python: string[][]; gh: string[][] }> = {
  mac: { python: [['/usr/bin/python3'], ['python3']], gh: [['gh'], ['/opt/homebrew/bin/gh'], ['/usr/local/bin/gh']] },
  windows: { python: [['py', '-3'], ['python'], ['python3']], gh: [['gh'], ['C:\\Program Files\\GitHub CLI\\gh.exe']] },
  linux: { python: [['python3'], ['/usr/bin/python3']], gh: [['gh']] },
}

// A link opens through the computer's own opener: open, the Windows URL handler, or xdg-open.
export function openerFor(p: Platform, link: string): string[] {
  if (p === 'windows') return ['rundll32', 'url.dll,FileProtocolHandler', link]
  if (p === 'linux') return ['xdg-open', link]
  return ['/usr/bin/open', link]
}

let python: string[] | undefined

async function refreshDetails($: Engine, cards: Card[]): Promise<void> {
  const args = cards.filter(card => card.cwd !== '').map(card => `${card.id}|${card.pid ?? ''}|${card.cwd}`)
  if (args.length === 0) return
  // The first python that runs the scan is kept for the session. On Windows,
  // `python` may be the Store's stand-in, which fails, so `py -3` comes first.
  const tries = python !== undefined ? [python] : COMMANDS[await platform($)].python
  for (const cmd of tries) {
    try {
      const out = await $.process.run([...cmd, '-I', '-c', SCAN, ...args], { timeoutMs: 120_000 })
      if (out.exitCode !== 0) continue
      const found = JSON.parse(out.stdout) as Record<string, Detail>
      python = cmd
      await update($, details, () => found)
      return
    } catch {
      // Not on this computer: try the next.
    }
  }
  // No python or unreadable logs: blocks show without usage.
}

type Check = { conclusion?: string; status?: string; state?: string }

function checksOf(rollup: Check[] | undefined): PrInfo['checks'] {
  if (!rollup || rollup.length === 0) return 'none'
  const outcomes = rollup.map(c => (c.conclusion || c.state || c.status || '').toUpperCase())
  if (outcomes.some(o => ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED'].includes(o))) {
    return 'fail'
  }
  if (outcomes.some(o => ['', 'PENDING', 'IN_PROGRESS', 'QUEUED', 'EXPECTED', 'WAITING'].includes(o))) {
    return 'pending'
  }
  return 'pass'
}

async function gh($: Engine, args: string[], cwd: string) {
  const tries = COMMANDS[await platform($)].gh
  let failure: unknown = new Error('gh not found')
  for (const cmd of tries) {
    try {
      return await $.process.run([...cmd, ...args], { cwd, timeoutMs: 20_000 })
    } catch (error) {
      failure = error
    }
  }
  throw failure
}

// Every open session runs this dashboard, so they share one PR lookup a minute
// through the store: the first to find it stale claims it, the rest read its answer.
const STORE_PRS = 'prs-shared'
const PR_TTL = 55_000

type SharedPrs = { at: number; ids: string[]; data: Record<string, PrInfo> }

async function refreshPrs($: Engine): Promise<void> {
  const snap = await read($, snapshot)
  const ids = await read($, shown)
  const at = await $.clock.now()
  const held = await $.store.get(STORE_PRS, { isVersioned: true })
  const shared = held?.value as SharedPrs | undefined
  const sameBlocks = shared !== undefined && ids.every(id => shared.ids.includes(id))
  if (shared !== undefined && sameBlocks && at - shared.at < PR_TTL) {
    await update($, prs, () => shared.data)
    return
  }
  const claim = await $.store.set(STORE_PRS, { at, ids, data: shared?.data ?? {} } satisfies SharedPrs, {
    ifVersion: held?.version ?? 0,
  })
  if (!claim.isSet) return
  const found: Record<string, PrInfo> = {}

  for (const card of snap.cards) {
    if (!ids.includes(card.id) || card.prNumber === null || card.cwd === '') continue
    try {
      const out = await gh(
        $,
        ['pr', 'view', String(card.prNumber), '--json', 'title,state,isDraft,reviewDecision,statusCheckRollup,mergeable'],
        card.cwd,
      )
      if (out.exitCode !== 0) continue
      const pr = JSON.parse(out.stdout) as {
        title?: string
        state: 'OPEN' | 'MERGED' | 'CLOSED'
        isDraft: boolean
        reviewDecision: string | null
        statusCheckRollup?: Check[]
        mergeable?: string
      }
      found[card.id] = {
        title: pr.title ?? '',
        state: pr.state === 'OPEN' && pr.isDraft ? 'DRAFT' : pr.state,
        checks: checksOf(pr.statusCheckRollup),
        review:
          pr.reviewDecision === 'APPROVED'
            ? 'approved'
            : pr.reviewDecision === 'CHANGES_REQUESTED'
              ? 'changes'
              : pr.reviewDecision === 'REVIEW_REQUIRED'
                ? 'pending'
                : 'none',
        conflicts: pr.mergeable === 'CONFLICTING',
      }
    } catch {
      // No gh, no network or no repo: the block keeps its plain PR number.
    }
  }

  await $.store.set(STORE_PRS, { at: await $.clock.now(), ids, data: found } satisfies SharedPrs)
  await update($, prs, () => found)
}

// The phone's copy. Every 30 seconds one session, elected through the store as
// the PR lookup is, writes the dashboard as one small JSON to iCloud Drive: to a
// temp file first, then renamed over the old one, so a reader never meets half.
const STORE_EXPORT = 'export-shared'
const EXPORT_EVERY = 30_000
// iCloud Drive's folder on each computer: under Library on a Mac, under the
// user's profile on Windows (iCloud for Windows). Linux has none.
const EXPORT_DIR: Record<Platform, string | null> = {
  mac: 'Library/Mobile Documents/com~apple~CloudDocs/ClaudeRunning',
  windows: 'iCloudDrive/ClaudeRunning',
  linux: null,
}
const EXPORT_MAX = 20_000

export type ExportHelper = {
  id: string
  description: string
  status: Helper['status']
  startedAt: number
  lastAt: number
  out: number
  tools: number
  total: number
}

export type ExportSession = {
  id: string
  title: string
  state: string
  live: boolean
  /** When the session's state began: first seen working, else its last activity (epoch ms). */
  sinceMs: number
  branch: string
  link: string
  ctx: number
  window: number
  outToday: number
  toolsToday: number
  pr: (Omit<PrInfo, 'state'> & { number: number; state: PrInfo['state'] | 'UNKNOWN' }) | null
  helpers: ExportHelper[]
}

export type Export = {
  v: 1
  at: number
  overview: {
    openSessions: number
    byState: Record<'working' | 'needs_input' | 'failed' | 'unread' | 'idle', number>
    helpersRunning: number
    helpersDoneToday: number
    outputToday: number
    hourlyOutput: number[]
  }
  sessions: ExportSession[]
}

export function buildExport(input: {
  at: number
  cards: Card[]
  ids: string[]
  details: Record<string, Detail>
  prs: Record<string, PrInfo>
  since: Record<string, number>
}): Export {
  const { at, cards, ids, details: detailMap, prs: prMap, since } = input
  const open = cards.filter(card => card.live)
  const count = (state: string) => open.filter(card => card.state === state).length
  const openDetails = open.map(card => detailMap[card.id]).filter((d): d is Detail => d !== undefined)
  const byId = new Map(cards.map(card => [card.id, card]))
  const toHelper = (one: Helper, cut: number): ExportHelper => ({
    id: one.id,
    description: one.description.length > cut ? `${one.description.slice(0, cut - 1)}…` : one.description,
    status: one.status,
    startedAt: one.startedAt,
    lastAt: one.lastAt,
    out: one.usage.out,
    tools: one.usage.tools,
    total: spent(one.usage),
  })
  const build = (perSession: number, cut: number): Export => ({
    v: 1,
    at,
    overview: {
      openSessions: open.length,
      byState: {
        working: count('working'),
        needs_input: count('needs_input'),
        failed: count('failed'),
        unread: count('unread'),
        idle: count('idle'),
      },
      helpersRunning: openDetails.flatMap(d => d.helpers).filter(one => one.status === 'running').length,
      helpersDoneToday: openDetails.reduce((sum, d) => sum + d.doneToday, 0),
      outputToday: openDetails.reduce((sum, d) => sum + d.today.out, 0),
      hourlyOutput: Array.from({ length: 12 }, (_, i) => openDetails.reduce((sum, d) => sum + (d.hours?.[i] ?? 0), 0)),
    },
    sessions: ids
      .map(id => byId.get(id))
      .filter((card): card is Card => card !== undefined)
      .slice(0, BLOCKS)
      .map(card => {
        const d = detailMap[card.id]
        const pr = prMap[card.id]
        const last = Date.parse(card.lastActivityAt)
        return {
          id: card.id,
          title: card.title,
          state: card.state,
          live: card.live,
          sinceMs: card.state === 'working' && since[card.id] !== undefined ? (since[card.id] ?? at) : Number.isNaN(last) ? 0 : last,
          branch: d && d.branch !== 'HEAD' ? d.branch : '',
          link: card.link,
          ctx: d?.ctx ?? 0,
          window: d?.window ?? 200_000,
          outToday: d?.today.out ?? 0,
          toolsToday: d?.today.tools ?? 0,
          pr:
            card.prNumber === null
              ? null
              : {
                  number: card.prNumber,
                  state: pr?.state ?? 'UNKNOWN',
                  checks: pr?.checks ?? 'none',
                  review: pr?.review ?? 'none',
                  conflicts: pr?.conflicts ?? false,
                  title: (pr?.title ?? '').slice(0, 120),
                },
          helpers: (d?.helpers ?? []).slice(0, perSession).map(one => toHelper(one, cut)),
        }
      }),
  })
  // Keep it under about 20 KB: fewer helpers a session, then shorter tasks.
  for (const [perSession, cut] of [[6, 240], [4, 160], [3, 100], [2, 60]] as const) {
    const out = build(perSession, cut)
    if (JSON.stringify(out).length <= EXPORT_MAX) return out
  }
  return build(1, 40)
}

async function exportSnapshot($: Engine): Promise<void> {
  const snap = await read($, snapshot)
  const detailMap = await read($, details)
  // A session that has not read the logs yet would write an empty dashboard.
  if (snap.fetchedAt === 0 || snap.error !== null) return
  if (snap.cards.some(card => card.live) && Object.keys(detailMap).length === 0) return
  const at = await $.clock.now()
  const held = await $.store.get(STORE_EXPORT, { isVersioned: true })
  const last = held?.value as { at: number } | undefined
  if (last !== undefined && at - last.at < EXPORT_EVERY - 2_000) return
  const claim = await $.store.set(STORE_EXPORT, { at }, { ifVersion: held?.version ?? 0 })
  if (!claim.isSet) return
  const p = await platform($)
  const sub = EXPORT_DIR[p]
  const home = p === 'windows' ? await $.env.get('USERPROFILE') : await $.env.get('HOME')
  if (home === undefined || sub === null) return
  const body = JSON.stringify(
    buildExport({
      at,
      cards: snap.cards,
      ids: await read($, shown),
      details: detailMap,
      prs: await read($, prs),
      since: await read($, workingSince),
    }),
  )
  const dir = `${home.replace(/\\/g, '/')}/${sub}`
  try {
    await $.fs.write(`${dir}/.snapshot.json.tmp`, body)
    await $.fs.rename(`${dir}/.snapshot.json.tmp`, `${dir}/snapshot.json`)
  } catch {
    // No iCloud Drive here: the pane works the same, the phone just goes stale.
  }
}

// claude:// links draw as plain text in a pane, so a press opens them through
// the computer's own link opener.
function openSession($: Engine, link: string): void {
  if (!link.startsWith('claude://')) return
  void platform($).then(p => $.process.run(openerFor(p, link), { timeoutMs: 10_000 }))
}

type Meter = 'pills' | 'ticks' | 'dots'

const METER_H: Record<Meter, number> = { pills: 8, ticks: 14, dots: 8 }

// The reference's three meter shapes, as plain SVG: rounded pills, thin ticks
// or a row of dots, lit from the left by `fraction`.
function meterSvg(kind: Meter, fraction: number, on: string, off: string, width: number): string {
  const height = METER_H[kind]
  if (R.mono && kind === 'ticks') {
    // A monospaced theme draws one thin, square-ended bar along the bottom.
    const filled = Math.max(0, Math.min(1, fraction)) * width
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
      `<rect x="0" y="${height - 4}" width="${width}" height="4" fill="${off}"/>` +
      (filled > 0 ? `<rect x="0" y="${height - 4}" width="${filled.toFixed(1)}" height="4" fill="${on}"/>` : '') +
      `</svg>`
    )
  }
  const count = kind === 'pills' ? 10 : kind === 'ticks' ? Math.max(8, Math.floor(width / 5)) : Math.max(6, Math.floor(width / 11))
  const lit = Math.max(0, Math.min(count, Math.round(fraction * count)))
  const gap = kind === 'pills' ? 4 : kind === 'ticks' ? 2 : 0
  const step = (width + gap) / count
  const parts: string[] = []
  for (let i = 0; i < count; i++) {
    const color = i < lit ? on : off
    if (kind === 'dots') {
      const r = height / 2 - 0.5
      parts.push(`<circle cx="${(i * step + step / 2).toFixed(1)}" cy="${height / 2}" r="${r}" fill="${color}"/>`)
    } else {
      const w = (step - gap).toFixed(1)
      const rx = kind === 'pills' ? height / 2 : 1
      parts.push(`<rect x="${(i * step).toFixed(1)}" y="0" width="${w}" height="${height}" rx="${rx}" fill="${color}"/>`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`
}

// The overview's two graphs. A stacked bar: one rounded segment per status,
// as wide as its share. A sparkline: the last hours as a line over a soft fill.
function stackSvg(parts: Array<{ n: number; color: string }>, empty: string, width: number): string {
  const height = 10
  const total = parts.reduce((sum, part) => sum + part.n, 0)
  if (total === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect x="0" y="0" width="${width}" height="${height}" rx="5" fill="${empty}"/></svg>`
  }
  const shown = parts.filter(part => part.n > 0)
  const gap = 3
  const room = width - gap * (shown.length - 1)
  let x = 0
  const rects = shown.map(part => {
    const w = Math.max(6, (part.n / total) * room)
    const rect = `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${height}" rx="5" fill="${part.color}"/>`
    x += w + gap
    return rect
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${rects.join('')}</svg>`
}

function sparkSvg(values: number[], color: string, base: string, width: number): string {
  const height = 40
  const top = Math.max(1, ...values)
  const step = values.length > 1 ? width / (values.length - 1) : width
  const points = values.map((v, i) => [i * step, height - 3 - (v / top) * (height - 8)] as const)
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `0,${height} ${line} ${width},${height}`
  const [lx, ly] = points[points.length - 1] ?? [width, height]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><line x1="0" y1="${height - 0.5}" x2="${width}" y2="${height - 0.5}" stroke="${base}" stroke-width="1"/><polygon points="${area}" fill="${color}" fill-opacity="0.18"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="3" fill="${color}"/></svg>`
}

// A helper's gauge: 36 ticks around a 270° arc, lit from the lower left by
// `fraction` in the run-time color, with the run time in the same color inside.
const GAUGE = 108

function arcSvg(fraction: number, on: string, off: string, runtime: string, muted: string, isLive = false): string {
  if (R.mono) return ringSvg(fraction, on, off, runtime, muted, isLive)
  const size = GAUGE
  const c = size / 2
  const count = 36
  const lit = Math.max(0, Math.min(count, Math.round(fraction * count)))
  const ticks: string[] = []
  const glow: string[] = []
  for (let i = 0; i < count; i++) {
    const angle = ((135 + (270 * i) / (count - 1)) * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const line = `x1="${(c + 41 * cos).toFixed(1)}" y1="${(c + 41 * sin).toFixed(1)}" x2="${(c + 51 * cos).toFixed(1)}" y2="${(c + 51 * sin).toFixed(1)}" stroke-width="2.5" stroke-linecap="round"`
    if (i < lit) {
      ticks.push(`<line ${line} stroke="${on}" class="lit"/>`)
      if (isLive) glow.push(`<line ${line} stroke="${on}"/>`)
    } else {
      ticks.push(`<line ${line} stroke="${off}"/>`)
    }
  }
  const font = `${face()} text-anchor="middle"`
  const timeSize = runtime.length > 5 ? 18 : 22
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    // Live: the lit ticks glow and breathe slowly; finished, they sit still and flat.
    (isLive
      ? `<style>.lit{animation:breathe 2.6s ease-in-out infinite}@keyframes breathe{0%,100%{opacity:1}50%{opacity:0.55}}@media (prefers-reduced-motion: reduce){.lit{animation:none}}</style>` +
        `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>` +
        `<g filter="url(#glow)" opacity="0.75">${glow.join('')}</g>`
      : '') +
    ticks.join('') +
    `<text x="${c}" y="${c + 5}" ${font} font-size="${timeSize}" font-weight="700" fill="${on}">${runtime}</text>` +
    `<text x="${c}" y="${c + 21}" ${font} font-size="10" font-weight="500" fill="${muted}">Runtime</text>` +
    `</svg>`
  )
}

// The monospaced themes' gauge: a thin full ring, filled clockwise from twelve
// o'clock, a dot at its tip while live, the run time in light figures inside.
function ringSvg(fraction: number, on: string, off: string, runtime: string, muted: string, isLive: boolean): string {
  const size = GAUGE
  const c = size / 2
  const r = 46
  const f = Math.max(0, Math.min(1, fraction))
  const end = -Math.PI / 2 + f * 2 * Math.PI
  const x = c + r * Math.cos(end)
  const y = c + r * Math.sin(end)
  const progress =
    f >= 0.999
      ? `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${on}" stroke-width="3"/>`
      : f > 0
        ? `<path d="M ${c} ${c - r} A ${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}" fill="none" stroke="${on}" stroke-width="3"/>`
        : ''
  const font = `${face()} text-anchor="middle"`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${off}" stroke-width="3"/>` +
    progress +
    (isLive && f > 0 ? `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.5" fill="${on}"/>` : '') +
    `<text x="${c}" y="${c + 5}" ${font} font-size="${runtime.length > 5 ? 17 : 21}" font-weight="400" letter-spacing="-0.4" fill="${on}">${runtime}</text>` +
    `<text x="${c}" y="${c + 21}" ${font} font-size="8.5" font-weight="400" letter-spacing="1.2" fill="${muted}">RUNTIME</text>` +
    `</svg>`
  )
}

// A status dot that breathes while its session is live, so a glance finds it.
function pulseSvg(color: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">` +
    `<style>.p{animation:pulse 1.8s ease-in-out infinite;transform-origin:8px 8px}@keyframes pulse{0%,100%{opacity:0.35;transform:scale(1)}50%{opacity:0.8;transform:scale(1.5)}}@media (prefers-reduced-motion: reduce){.p{animation:none}}</style>` +
    `<circle class="p" cx="8" cy="8" r="5" fill="${color}"/><circle cx="8" cy="8" r="4" fill="${color}"/></svg>`
  )
}

// A card washed with 7% of a color over the inner-card gray: the way a running
// helper shows itself, with no outline.
export function tint(color: string, base = '#1c1c1c', amount = 0.07): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  const mixed = [0, 1, 2].map(i => Math.round(at(base, i) * (1 - amount) + at(color, i) * amount))
  return `#${mixed.map(v => v.toString(16).padStart(2, '0')).join('')}`
}

// How long a helper has run sets its color: green under 10 minutes, orange
// to 15, red past 15. The arc fills over the same 15 minutes.
export let RUN_ORANGE_MS = 10 * 60_000
export let RUN_RED_MS = 15 * 60_000

// The theme's face as an SVG attribute; its quotes made safe for one.
export function face(): string {
  return `font-family="${R.font.replace(/["<>&]/g, ch => (ch === '"' ? "'" : ''))}"`
}

export function runtimeColor(ms: number): string {
  if (ms >= RUN_RED_MS) return R.red
  if (ms >= RUN_ORANGE_MS) return R.orange
  return R.green
}

// A big figure, drawn larger than any text size a pane offers: the number in
// its color, a unit after it in gray.
export function bigNumberSvg(value: string, color: string, unit: string, unitColor: string, size = 40): { source: string; width: number; height: number } {
  if (R.mono) return monoNumberSvg(value, color, unit, unitColor, size)
  const unitSize = Math.round(size * 0.45)
  // Room for each character, wide ones such as % and M counted wider, so nothing is clipped.
  const widthOf = (text: string, px: number) =>
    Math.ceil([...text].reduce((sum, ch) => sum + (/[%MWmw]/.test(ch) ? 0.95 : /[.,:\s]/.test(ch) ? 0.32 : 0.63), 0) * px)
  const valueWidth = widthOf(value, size)
  const unitWidth = unit === '' ? 0 : widthOf(unit, unitSize) + 8
  const pad = Math.round(size * 0.08)
  const width = pad + valueWidth + unitWidth + pad * 2
  const height = Math.ceil(size * 1.15)
  const base = Math.round(size * 0.92)
  const font = face()
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<text x="${pad}" y="${base}" ${font} font-size="${size}" font-weight="700" fill="${color}">${value}</text>` +
    (unit === '' ? '' : `<text x="${pad + valueWidth + 8}" y="${base}" ${font} font-size="${unitSize}" font-weight="600" fill="${unitColor}">${unit}</text>`) +
    `</svg>`
  return { source, width, height }
}

// The monospaced themes' figure: light digits, then a small upper-case unit or
// a "/ 100%" denominator on the same baseline. Every glyph takes 0.61em.
function monoNumberSvg(value: string, color: string, unit: string, unitColor: string, size: number): { source: string; width: number; height: number } {
  const shownUnit = unit === '%' ? '/ 100%' : unit.toUpperCase()
  const unitSize = Math.round(size * 0.36)
  const valueWidth = Math.ceil(value.length * (0.61 - 0.02) * size)
  const gap = Math.round(size * 0.22)
  const unitWidth = shownUnit === '' ? 0 : Math.ceil(shownUnit.length * (0.61 + 0.06) * unitSize) + gap
  const pad = Math.round(size * 0.08)
  const width = pad + valueWidth + unitWidth + pad * 2
  const height = Math.ceil(size * 1.06)
  const base = Math.round(size * 0.86)
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const font = face()
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<text x="${pad}" y="${base}" ${font} font-size="${size}" font-weight="400" letter-spacing="${(-0.02 * size).toFixed(2)}" fill="${color}">${escape(value)}</text>` +
    (shownUnit === '' ? '' : `<text x="${pad + valueWidth + gap}" y="${base}" ${font} font-size="${unitSize}" font-weight="400" letter-spacing="${(0.06 * unitSize).toFixed(2)}" fill="${unitColor}">${escape(shownUnit)}</text>`) +
    `</svg>`
  return { source, width, height }
}

// A session's name, drawn big: up to two lines of about 18 characters, broken
// at spaces, the second cut short with an ellipsis if it still runs on.
export function titleSvg(title: string, color: string, size = 44): { source: string; width: number; height: number; lines: string[] } {
  // A monospaced theme sets the name in capitals, a little smaller, at a regular weight.
  if (R.mono) size = Math.min(size, 40)
  const per = R.mono ? 16 : 18
  const words = (R.mono ? title.toUpperCase() : title).trim().split(/\s+/)
  const lines: string[] = ['']
  for (const word of words) {
    const line = lines[lines.length - 1] ?? ''
    if (line === '' || (line + ' ' + word).length <= per) lines[lines.length - 1] = line === '' ? word : `${line} ${word}`
    else lines.push(word)
  }
  // Everything past the first line joins the second, which is then cut short.
  if (lines.length > 2) lines.splice(1, lines.length - 1, lines.slice(1).join(' '))
  const shown = lines.slice(0, 2).map(line => (line.length > per + 2 ? `${line.slice(0, per)}…` : line))
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const lineHeight = Math.round(size * (R.mono ? 1.08 : 1.18))
  const width = Math.ceil(Math.max(...shown.map(line => line.length)) * size * (R.mono ? 0.63 : 0.56)) + 8
  const height = lineHeight * shown.length + Math.round(size * 0.2)
  const font = R.mono ? `${face()} font-weight="400" letter-spacing="${(0.02 * size).toFixed(2)}"` : `${face()} font-weight="700"`
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    shown.map((line, i) => `<text x="2" y="${Math.round(size * 0.95) + i * lineHeight}" ${font} font-size="${size}" fill="${color}">${escape(line)}</text>`).join('') +
    `</svg>`
  return { source, width, height, lines: shown }
}

// Run time as a clock reads it: 1:42, or 1:02:09 past an hour.
function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

// The account's plan limits (5-hour, weekly), as the app's usage card shows them.
async function refreshUsage($: Engine): Promise<void> {
  try {
    const raw = (await callJson($, 'get_usage', {})) as {
      plan?: { status?: string; plan?: string; windows?: Usage['windows'] }
    }
    if (raw.plan?.status !== 'ok' || !raw.plan.windows) return
    const at = await $.clock.now()
    const windows = raw.plan.windows
    await update($, usage, () => ({ plan: raw.plan?.plan ?? '', windows, at }))
  } catch {
    // Limits unreadable right now: the card keeps its last reading.
  }
}

// White while there's room, orange from 70%, red from 90%. Never green, which
// on this dashboard means a fresh helper run.
export function limitColor(percent: number): string {
  if (percent >= 90) return R.red
  if (percent >= 70) return R.orange
  return R.muted
}

// A limit's bar: a rounded track with the used part filled. It scales to the
// slot it sits in, keeping its proportions.
function limitSvg(percent: number, color: string, track: string): string {
  const w = 600
  const h = 8
  const filled = Math.max(0, Math.min(100, percent)) / 100 * w
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<rect x="0" y="0" width="${w}" height="${h}" rx="4" fill="${track}"/>` +
    (filled > 0 ? `<rect x="0" y="0" width="${filled.toFixed(1)}" height="${h}" rx="4" fill="${color}"/>` : '') +
    `</svg>`
  )
}

let started = false
// Set while drawing: whether a running session or helper is on screen. While one
// is, the clock ticks every second so run times count up live; otherwise it
// waits for the regular refresh, and an idle panel doesn't redraw.
let liveOnScreen = false

async function tick($: Engine): Promise<void> {
  if (!liveOnScreen) return
  const t = await $.clock.now()
  await update($, now, () => t)
}

export const register: Register = (on, options) => {
  OPTIONS = options
  picked = undefined
  configure(options)

  on('session.start', async ($, e, next) => {
    const result = await next(e)

    await $.command.register({ name: 'super-pinned', description: 'Open the Super Pinned dashboard; "theme <name>" switches its look' })
    await followTheme($)
    if (CFG.openOnStart) void $.ui.open({ id: PANE, title: TITLE, backgroundColor: R.void })

    if (!started) {
      started = true
      void refresh($).then(() => (CFG.showPullRequests ? refreshPrs($) : undefined))
      if (CFG.showUsageLimits) {
        void refreshUsage($)
        $.clock.every(60_000, () => void refreshUsage($))
      }
      $.clock.every(CFG.refreshMs, () => void refresh($))
      $.clock.every(1000, () => void tick($))
      if (CFG.showPullRequests) $.clock.every(60_000, () => void refreshPrs($))
      if (CFG.exportToICloud) $.clock.every(EXPORT_EVERY, () => void exportSnapshot($))
    }

    return result
  })

  on('command.run', { command: 'super-pinned' }, async ($, e) => {
    const [word, name] = e.args.trim().toLowerCase().split(/\s+/)
    if (word === 'theme' || word === 'themes') {
      const looks = LOOKS()
      if (name === undefined || name === '') {
        return { text: `Looks: ${looks.join(', ')}, or "default" for your settings' own. Now: ${picked ?? 'your settings'}. Pick one with /super-pinned theme <name>.` }
      }
      if (name === 'default') {
        await $.store.delete(STORE_THEME)
      } else if (looks.includes(name)) {
        await $.store.set(STORE_THEME, name)
      } else {
        return { text: `No look called "${name}". Looks: ${looks.join(', ')}, or default.` }
      }
      await followTheme($)
      const at = await $.clock.now()
      await update($, now, () => at)
      // Opening again repaints the pane's own background in the new look.
      await $.ui.open({ id: PANE, title: TITLE, backgroundColor: R.void })
      return { text: name === 'default' ? 'Back to the look in your settings, in every session.' : `Switched to ${name}, in every session.` }
    }
    await $.ui.open({ id: PANE, title: TITLE, backgroundColor: R.void })
    void refresh($).then(() => refreshPrs($))

    return { text: 'Super Pinned dashboard opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    // Only the desktop draws SVG; the terminal lists it but paints nothing, so
    // every other surface gets text meters and helper rows.
    const Svg = e.surface === 'desktop' && 'Svg' in table ? table.Svg : undefined
    const snap = await read($, snapshot)
    const ids = await read($, shown)
    const prMap = await read($, prs)
    const detailMap = await read($, details)
    const since = await read($, workingSince)
    const at = (await read($, now)) || snap.fetchedAt
    const limits = await read($, usage)
    const opened = await read($, expandedHelpers)
    const showingAll = await read($, showAllHelpers)

    const byId = new Map(snap.cards.map(card => [card.id, card]))
    const blocks = ids
      .map(id => byId.get(id))
      .filter((card): card is Card => card !== undefined)
      .slice(0, BLOCKS)
    const childrenOf = (id: string) => snap.cards.filter(card => card.parent === id)
    const helpersOf = (card: Card) => detailMap[card.id]?.helpers ?? []
    const liveOf = (card: Card) => helpersOf(card).filter(one => one.status === 'running')
    liveOnScreen = blocks.some(card => card.state === 'working' || liveOf(card).length > 0)

    const timing = (card: Card): string => {
      if (card.state === 'working' && since[card.id] !== undefined) {
        return ago(at - (since[card.id] ?? at))
      }
      const last = Date.parse(card.lastActivityAt)
      return Number.isNaN(last) ? '' : `${ago(at - last)} ago`
    }

    // A meter in one of the reference's three shapes: pills, ticks or dots.
    // SVG on the desktop; blocks of text where no SVG is drawn.
    const meter = (kind: Meter, fraction: number, color: string, width: number, alt: string) =>
      Svg !== undefined ? (
        <Svg source={meterSvg(kind, fraction, color, R.faint, width)} alt={alt} width={width} height={METER_H[kind]} />
      ) : (
        <Box flexDirection="row">
          <Text color={color} mono>
            {segments(fraction, 12)[0]}
          </Text>
          <Text color={R.faint} mono>
            {segments(fraction, 12)[1]}
          </Text>
        </Box>
      )

    const label = (text: string, color: string = R.muted) => (
      <Text color={color} size="footnote" weight="semibold">
        {text.toUpperCase()}
      </Text>
    )

    // A big number with its unit set small beside it.
    const figure = (value: string, unit: string, color: string = R.text, size: 'title' | 'heading' | 'body' = 'title') => (
      <Box flexDirection="row" alignItems="flex-end">
        <Text color={color} size={size} weight="bold" tabular>
          {value}
        </Text>
        {unit !== '' && (
          <Text color={R.muted} size="footnote" weight="semibold">
            {unit === '%' ? '%' : ` ${unit}`}
          </Text>
        )}
      </Box>
    )

    // Minimized: one line a block.
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column" gap="xs" padding="xs" backgroundColor={R.void}>
          {blocks.length === 0 && <Text color={R.muted}>No sessions yet</Text>}
          {blocks.map(card => {
            const c = chipOf(card)
            const n = liveOf(card).length
            return (
              <Box key={card.id} flexDirection="row" gap="xs">
                <Text color={c.color}>{c.glyph}</Text>
                <Text color={R.text} wrap="truncate-end">
                  {card.title}
                </Text>
                {n > 0 && (
                  <Text color={R.orange} size="footnote">
                    {`${n} helper${n === 1 ? '' : 's'}`}
                  </Text>
                )}
              </Box>
            )
          })}
        </Box>
      )
    }

    // The busiest block sets the scale, so meters compare across blocks.
    const maxOut = Math.max(1, ...blocks.map(card => detailMap[card.id]?.today.out ?? 0))
    const maxTools = Math.max(1, ...blocks.map(card => detailMap[card.id]?.today.tools ?? 0))

    const statCell = (key: string, title: string, value: string, unit: string, color: string, bar: RenderChildren) => (
      <Box key={key} flexDirection="column" gap="xs">
        {label(title)}
        {figure(value, unit, color, 'body')}
        {bar}
      </Box>
    )

    // A helper, the most important thing on the card: its full task on top,
    // then its progress bar, tokens and tools, with how long it has run on the right.
    const helperRow = (helper: Helper, top: number) => {
      const isLive = helper.status === 'running'
      const ranMs = (isLive ? at : helper.lastAt) - helper.startedAt
      const dot = isLive ? runtimeColor(ranMs) : helper.status === 'stalled' ? R.amber : R.muted
      const used = spent(helper.usage)
      const [filled, empty] = segments(top > 0 ? used / top : 0, 20)
      const ran = ago((isLive ? at : helper.lastAt) - helper.startedAt)
      return (
        <Box key={helper.id} flexDirection="column" gap="xs" paddingY="xs">
          <Box flexDirection="row" gap="sm" justifyContent="space-between" alignItems="flex-start">
            <Box flexDirection="row" gap="xs" flexShrink={1} alignItems="flex-start">
              <Text color={dot} size="body">
                ●
              </Text>
              <Text color={isLive ? R.text : R.muted} size="body" weight={isLive ? 'semibold' : 'regular'}>
                {helper.description}
              </Text>
            </Box>
            <Box flexDirection="column" alignItems="flex-end">
              <Text color={isLive ? dot : R.muted} size="body" weight="bold" tabular wrap="clip">
                {ran}
              </Text>
              <Text color={R.muted} size="footnote" wrap="clip">
                {isLive ? 'running' : helper.status === 'stalled' ? `quiet ${ago(at - helper.lastAt)}` : `done ${ago(at - helper.lastAt)} ago`}
              </Text>
            </Box>
          </Box>
          <Box flexDirection="row" gap="sm" alignItems="center" paddingLeft="md" flexWrap="wrap">
            <Box flexDirection="row">
              <Text color={isLive ? R.orange : R.muted} mono>
                {filled}
              </Text>
              <Text color={R.faint} mono>
                {empty}
              </Text>
            </Box>
            <Text color={isLive ? R.text : R.muted} size="footnote" weight="semibold" tabular>
              {`${fmt(used)} tokens`}
            </Text>
            <Text color={R.muted} size="footnote" tabular>
              {`${helper.usage.tools} tools`}
            </Text>
            {helper.type !== 'general-purpose' && (
              <Text color={R.muted} size="footnote">
                {helper.type}
              </Text>
            )}
          </Box>
        </Box>
      )
    }

    // A helper as a horizontal card: the ring with its run time, the full task
    // with its status, then output and tool calls as figures; total along the foot.
    // Running helpers carry color by run time; a finished one is a full, dim ring.
    const helperCard = (helper: Helper) => {
      const isLive = helper.status === 'running'
      const isQuiet = helper.status === 'stalled'
      const ranMs = (isLive ? at : helper.lastAt) - helper.startedAt
      // The ticks and the time always carry how long it ran; the status says whether it still is.
      const accent = isQuiet ? R.amber : runtimeColor(ranMs)
      const runtime = clock(ranMs)
      const status = isLive
        ? 'Running'
        : isQuiet
          ? `Quiet ${ago(at - helper.lastAt)}`
          : `Done ${ago(at - helper.lastAt)} ago`
      // Plain gray, running or not: color lives on the ring, the dot and the time.
      const ground = R.inset
      const quiet = R.muted
      const figureBox = (value: string, caption: string, color: string) => (
        // Box sizes in a pane are text columns, not pixels: 13 fits "Output tokens".
        <Box flexDirection="column" width={13} flexShrink={0}>
          <Text color={color} size="title" weight="bold" tabular>
            {value}
          </Text>
          <Text color={quiet} size="body">
            {caption}
          </Text>
        </Box>
      )
      return (
        <Box
          key={helper.id}
          flexDirection="column"
          gap="sm"
          width="100%"
          padding="md"
          backgroundColor={ground}
          borderStyle="round"
          borderColor={ground}
        >
          <Box flexDirection="row" gap="lg" alignItems="center">
            {Svg !== undefined && (
              <Svg
                source={arcSvg(ranMs / RUN_RED_MS, accent, R.faint, runtime, quiet, isLive)}
                alt={`Ran ${ago(ranMs)}`}
                width={GAUGE}
                height={GAUGE}
              />
            )}
            <Box flexDirection="column" gap="xs" flexGrow={1} flexShrink={1}>
              <Text color={isLive ? R.text : R.sub} size="heading" weight="bold">
                {helper.description}
              </Text>
              <Text color={isLive ? accent : quiet} size="body" weight="semibold">
                {`● ${status}`}
              </Text>
            </Box>
            {figureBox(fmt(helper.usage.out), 'Output tokens', R.orange)}
            {figureBox(String(helper.usage.tools), 'Tool calls', R.violet)}
          </Box>
          {helper.now !== undefined && helper.now !== '' && (
            <Text color={R.sub} size="body" wrap="truncate-end">
              {`Now: ${helper.now}`}
            </Text>
          )}
          {helper.task !== undefined && helper.task !== '' && (
            <Text color={quiet} size="body" maxLines={3}>
              {helper.task}
            </Text>
          )}
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Text color={quiet} size="footnote" tabular>
              {`${fmt(spent(helper.usage))} total tokens`}
            </Text>
            <Button key={`fold-${helper.id}`} plain onPress={() => void update($, expandedHelpers, list => toggle(list, helper.id))}>
              <Text color={R.orange} size="footnote" weight="semibold">
                Collapse ▴
              </Text>
            </Button>
          </Box>
        </Box>
      )
    }

    // A helper folded to one row: its dot, name and latest step, then run time and
    // output. Only the name and the arrow are buttons, so the scroll wheel still
    // scrolls the panel anywhere else on the row.
    const helperLine = (helper: Helper) => {
      const isLive = helper.status === 'running'
      const isQuiet = helper.status === 'stalled'
      const ranMs = (isLive ? at : helper.lastAt) - helper.startedAt
      const accent = isQuiet ? R.amber : runtimeColor(ranMs)
      const sub = isLive ? (helper.now ?? '') : isQuiet ? `Quiet ${ago(at - helper.lastAt)}` : `Done ${ago(at - helper.lastAt)} ago`
      const open = () => void update($, expandedHelpers, list => toggle(list, helper.id))
      return (
        <Box key={`line-${helper.id}`} flexDirection="row" gap="sm" alignItems="center" padding="sm" backgroundColor={R.inset} borderStyle="round" borderColor={R.inset}>
          <Text color={isLive ? accent : R.muted} size="heading">
            ●
          </Text>
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Button key={`row-${helper.id}`} plain onPress={open}>
              <Text color={isLive ? R.text : R.sub} size="heading" weight="semibold" wrap="truncate-end">
                {helper.description}
              </Text>
            </Button>
            {sub !== '' && (
              <Text color={R.muted} size="footnote" wrap="truncate-end">
                {sub}
              </Text>
            )}
          </Box>
          <Box flexDirection="column" alignItems="flex-end" flexShrink={0}>
            <Text color={accent} size="heading" weight="bold" tabular>
              {clock(ranMs)}
            </Text>
            <Text color={R.orange} size="footnote" tabular>
              {`${fmt(helper.usage.out)} out`}
            </Text>
          </Box>
          <Button key={`chev-${helper.id}`} label={`Open ${helper.description}`} plain onPress={open}>
            <Text color={R.orange} size="heading">
              ▾
            </Text>
          </Button>
        </Box>
      )
    }

    const prColumn = (card: Card) => {
      if (card.prNumber === null) {
        return (
          <Box flexDirection="column" gap="xs">
            {label('Pull request')}
            <Text color={R.muted} size="footnote">
              None yet
            </Text>
          </Box>
        )
      }
      const pr = prMap[card.id]
      const state = (pr?.state ?? 'OPEN').toLowerCase()
      const rows: Array<[string, string, string]> = []
      if (pr?.checks === 'pass') rows.push(['Checks', 'passing', R.green])
      if (pr?.checks === 'fail') rows.push(['Checks', 'failing', R.red])
      if (pr?.checks === 'pending') rows.push(['Checks', 'running', R.amber])
      if (pr?.review === 'approved') rows.push(['Review', 'approved', R.green])
      if (pr?.review === 'changes') rows.push(['Review', 'changes asked', R.red])
      if (pr?.review === 'pending') rows.push(['Review', 'waiting', R.muted])
      if (pr?.conflicts) rows.push(['Merge', 'conflicts', R.amber])
      return (
        <Box flexDirection="column" gap="xs">
          {label(`Pull request #${card.prNumber}`)}
          <Text color={PR_LOOK[pr?.state ?? 'OPEN']} size="heading" weight="bold">
            {state}
          </Text>
          {pr && pr.title !== '' && (
            <Text color={R.muted} size="footnote" maxLines={2}>
              {pr.title}
            </Text>
          )}
          {rows.map(([name, value, color]) => (
            <Box key={name} flexDirection="row" justifyContent="space-between">
              <Text color={R.muted} size="footnote">
                {name}
              </Text>
              <Text color={color} size="footnote" weight="semibold">
                {value}
              </Text>
            </Box>
          ))}
        </Box>
      )
    }

    const isWide = e.props.bodyColumns >= 70

    const block = (card: Card) => {
      const c = chipOf(card)
      const d = detailMap[card.id]
      const helpers = helpersOf(card)
      const live = helpers.filter(one => one.status === 'running')
      const top = Math.max(1, ...helpers.map(one => spent(one.usage)))
      const kids = childrenOf(card.id)
      const allShown = showingAll.includes(card.id)
      const capped = helpers.slice(0, CFG.helpersPerSession)
      const shownHelpers = allShown ? capped : capped.slice(0, ROWS_BEFORE_MORE)
      const ctx = d ? d.ctx / d.window : 0

      const helpersColumn = (
        <Box flexDirection="column" gap="xs" width="100%">
          {Svg !== undefined ? (
            <Box flexDirection="column" gap="xs">
              {shownHelpers.map(one => (opened.includes(one.id) ? helperCard(one) : helperLine(one)))}
            </Box>
          ) : (
            shownHelpers.map(one => helperRow(one, top))
          )}
          {capped.length > ROWS_BEFORE_MORE && (
            <Button key={`all-${card.id}`} plain onPress={() => void update($, showAllHelpers, list => toggle(list, card.id))}>
              <Text color={R.orange} size="body" weight="semibold">
                {allShown ? 'Show fewer ▴' : `Show all ${capped.length} helpers ▾`}
              </Text>
            </Button>
          )}
          {helpers.length > capped.length && (
            <Text color={R.muted} size="footnote">
              {`${helpers.length - capped.length} more past the helpers-per-session setting`}
            </Text>
          )}
          {kids.length > 0 && (
            <Box flexDirection="column" gap="xs" paddingTop="xs">
              {label('Linked sessions', R.orange)}
              {kids.slice(0, 3).map(kid => {
                const kc = chipOf(kid)
                return (
                  <Box key={kid.id} flexDirection="row" gap="xs" justifyContent="space-between">
                    <Box flexDirection="row" gap="xs" flexShrink={1}>
                      <Text color={kc.color} size="footnote">
                        {kc.glyph}
                      </Text>
                      <Button key={`open-${kid.id}`} plain onPress={() => openSession($, kid.link)}>
                        <Text color={R.text} size="footnote" wrap="truncate-end">
                          {kid.title}
                        </Text>
                      </Button>
                    </Box>
                    <Text color={R.muted} size="footnote" tabular>
                      {timing(kid)}
                    </Text>
                  </Box>
                )
              })}
            </Box>
          )}
        </Box>
      )

      // The status leads: a filled pill for what wants your eye (needs you, failed,
      // running), plain gray words for what doesn't. A quiet session folds to one line.
      const urgent = card.state === 'needs_input' || card.state === 'failed'
      const active = urgent || card.state === 'working' || live.length > 0
      const pill = card.state === 'needs_input' ? R.amber : card.state === 'failed' || card.state === 'working' ? R.red : null
      const pillText = card.state === 'needs_input' ? 'NEEDS YOU' : card.state === 'failed' ? 'FAILED' : 'RUNNING'
      const ground = card.state === 'needs_input' ? tint(R.amber, R.card, 0.05) : R.card
      const openButton = card.link !== '' && (
        <Button key={`open-${card.id}`} plain onPress={() => openSession($, card.link)}>
          <Text color={R.orange} size="body" weight="semibold">
            Open ↗
          </Text>
        </Button>
      )

      if (!active) {
        return (
          <Box
            key={card.id}
            flexDirection="row"
            justifyContent="space-between"
            alignItems="center"
            gap="sm"
            paddingX="md"
            paddingY="sm"
            backgroundColor={R.card}
            borderStyle="round"
            borderColor={R.card}
          >
            <Box flexDirection="row" gap="sm" alignItems="center" flexShrink={1}>
              <Text color={c.color} size="footnote">
                {c.glyph}
              </Text>
              <Text color={R.sub} size="body" weight="semibold" wrap="truncate-end">
                {card.title}
              </Text>
              <Text color={R.muted} size="footnote" tabular>
                {`${c.label} · ${timing(card)}`}
              </Text>
              {d && d.doneToday > 0 && (
                <Text color={R.muted} size="footnote" tabular>
                  {`· ${d.doneToday} helpers done today`}
                </Text>
              )}
            </Box>
            {openButton}
          </Box>
        )
      }

      // A session is a dark gray card of smaller widgets, bento style: wide ones
      // for what you read first, narrow ones for the numbers.
      const widget = (key: string, width: string, children: RenderChildren, ground: string = R.inset) => (
        <Box
          key={key}
          flexDirection="column"
          gap="xs"
          width={width}
          padding="sm"
          backgroundColor={ground}
          borderStyle="round"
          borderColor={ground}
        >
          {children}
        </Box>
      )
      const isWaiting = card.state === 'needs_input'
      const statusGround = isWaiting ? tint(R.amber, R.hero, 0.06) : R.hero
      // A tag chip: short words on a 14% wash of their own color.
      // Chips sit on the branch strip unless a base is given (the status chip's is its tile).
      const chip = (key: string, text: string, color: string, wash: string = color, base: string = R.alt) => (
        <Text key={key} color={color} backgroundColor={tint(wash, base, 0.14)} size="footnote" weight="semibold">
          {` ${text} `}
        </Text>
      )
      const pr = card.prNumber !== null ? prMap[card.id] : undefined
      const prChips: RenderChildren[] = []
      if (CFG.showPullRequests && card.prNumber !== null) {
        const state = pr?.state ?? 'OPEN'
        prChips.push(chip('pr', `PR #${card.prNumber} ${state.toLowerCase()}`, PR_LOOK[state]))
        if (pr?.checks === 'pass') prChips.push(chip('checks', '✓ checks', R.green))
        if (pr?.checks === 'fail') prChips.push(chip('checks', '✕ checks', R.red))
        if (pr?.checks === 'pending') prChips.push(chip('checks', '◌ checks', R.amber))
        if (pr?.review === 'approved') prChips.push(chip('review', '✓ approved', R.green))
        if (pr?.review === 'changes') prChips.push(chip('review', '✕ changes asked', R.red))
        if (pr?.conflicts) prChips.push(chip('merge', '⚠ conflicts', R.amber))
      }
      const statusText = isWaiting ? 'Needs you' : card.state === 'failed' ? 'Failed' : 'Running'
      const ctxColor = ctx > 0.8 ? R.red : R.cyan
      const small = (text: string) => (
        <Text color={R.muted} size="body">
          {text}
        </Text>
      )
      const big = (value: string, color: string, unit = '') => {
        // On the desktop, figures are drawn big; elsewhere, the largest text there is.
        if (Svg !== undefined) {
          const fig = bigNumberSvg(value, color, unit.trim(), R.muted)
          return <Svg source={fig.source} alt={`${value}${unit}`} width={fig.width} height={fig.height} />
        }
        return bigText(value, color, unit)
      }
      const bigText = (value: string, color: string, unit = '') => (
        <Box flexDirection="row" alignItems="flex-end">
          <Text color={color} size="title" weight="bold" tabular>
            {value}
          </Text>
          {unit !== '' && (
            <Text color={R.muted} size="body" weight="semibold">
              {unit}
            </Text>
          )}
        </Box>
      )

      return (
        <Box
          key={card.id}
          flexDirection="column"
          gap="sm"
          padding="sm"
          backgroundColor={R.card}
          borderStyle="round"
          borderColor={R.card}
        >
          <Box flexDirection="row" gap="sm" justifyContent="space-between" flexWrap="wrap" rowGap="sm">
            {widget(
              'status',
              '63%',
              <Box flexDirection="column" gap="xs">
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
                  <Box flexDirection="row" gap="xs" alignItems="center">
                    {chip('status', `● ${statusText}`, pill ?? c.color, pill ?? c.color, statusGround)}
                    <Text color={R.heroMuted} size="footnote" tabular>
                      {timing(card)}
                    </Text>
                  </Box>
                  {openButton}
                </Box>
                {Svg !== undefined ? (
                  (() => {
                    const t = titleSvg(card.title, R.heroText)
                    return <Svg source={t.source} alt={card.title} width={t.width} height={t.height} />
                  })()
                ) : (
                  <Text color={R.heroText} weight="bold" size="title" wrap="truncate-end">
                    {card.title}
                  </Text>
                )}

              </Box>,
              statusGround,
            )}
            {widget(
              'ctx',
              '35%',
              <Box flexDirection="column" gap="xs">
                {small('Context')}
                {d ? big(`${Math.round(ctx * 100)}`, ctxColor, '%') : small('Reading logs…')}
                {d && meter('ticks', ctx, ctxColor, 96, `${fmt(d.ctx)} of ${fmt(d.window)} context`)}
              </Box>,
            )}
          </Box>

          {d && (
            <Box flexDirection="row" gap="sm" justifyContent="space-between" flexWrap="wrap" rowGap="sm">
              {widget(
                'out',
                '47%',
                <Box flexDirection="column" gap="xs">
                  {small('Output today')}
                  {big(fmt(d.today.out), R.orange, ' tokens')}
                  {meter('ticks', d.today.out / maxOut, R.orange, 120, `${fmt(d.today.out)} output tokens today`)}
                </Box>,
              )}
              {widget(
                'tools',
                '24%',
                <Box flexDirection="column" gap="xs">
                  {small('Tool calls')}
                  {big(String(d.today.tools), R.violet)}
                </Box>,
              )}
              {widget(
                'helpers',
                '25%',
                <Box flexDirection="column" gap="xs">
                  {small('Helpers')}
                  {big(String(live.length), live.length > 0 ? R.text : R.muted, ' running')}
                  {small(`${d.doneToday} done today`)}
                </Box>,
              )}
            </Box>
          )}

          {(shownHelpers.length > 0 || kids.length > 0) && widget('helper-cards', '100%', helpersColumn)}

          {/* The branch and the PR's checks, in a row of their own along the bottom. */}
          {((d && d.branch !== '' && d.branch !== 'HEAD') || prChips.length > 0) &&
            widget(
              'tags',
              '100%',
              <Box flexDirection="row" gap="xs" flexWrap="wrap" rowGap="xs" alignItems="center">
                {d && d.branch !== '' && d.branch !== 'HEAD' && chip('branch', d.branch, R.altText, R.altText)}
                {prChips}
              </Box>,
              R.alt,
            )}
        </Box>
      )
    }

    // Sessions waiting on you lead the panel, whatever cards show below.
    const waiting = snap.cards.filter(card => card.live && card.state === 'needs_input').slice(0, 4)

    // The overview: everything open, not just the three blocks.
    const open = snap.cards.filter(card => card.live)
    const count = (state: string) => open.filter(card => card.state === state).length
    const statusParts = [
      { n: count('working'), color: R.red, label: 'running' },
      { n: count('needs_input'), color: R.amber, label: 'need you' },
      { n: count('failed'), color: R.red, label: 'failed' },
      { n: count('unread'), color: R.text, label: 'done' },
      { n: count('idle'), color: R.muted, label: 'idle' },
    ]
    const openDetails = open.map(card => detailMap[card.id]).filter((d): d is Detail => d !== undefined)
    const allHelpers = openDetails.flatMap(d => d.helpers)
    const liveHelpers = allHelpers.filter(one => one.status === 'running')
    const doneToday = openDetails.reduce((sum, d) => sum + d.doneToday, 0)
    const kinds = new Map<string, number>()
    for (const one of liveHelpers) kinds.set(one.type, (kinds.get(one.type) ?? 0) + 1)
    const outToday = openDetails.reduce((sum, d) => sum + d.today.out, 0)
    const hours = Array.from({ length: 12 }, (_, i) => openDetails.reduce((sum, d) => sum + (d.hours?.[i] ?? 0), 0))
    const peak = Math.max(...hours)
    const busiest = hours.indexOf(peak)

    const widget = (key: string, children: RenderChildren) => (
      <Box
        key={key}
        flexDirection="column"
        gap="xs"
        width="32%"
        padding="sm"
        backgroundColor={R.card}
        borderStyle="round"
        borderColor={R.card}
      >
        {children}
      </Box>
    )

    const legend = (items: Array<{ n: number; color: string; label: string }>) => (
      <Box flexDirection="row" gap="sm" flexWrap="wrap">
        {items
          .filter(item => item.n > 0)
          .map(item => (
            <Box key={item.label} flexDirection="row" gap="xs" alignItems="center">
              <Text color={item.color} size="footnote">
                ●
              </Text>
              <Text color={R.muted} size="footnote" tabular>
                {`${item.n} ${item.label}`}
              </Text>
            </Box>
          ))}
      </Box>
    )

    const overview = (
      <Box flexDirection="row" justifyContent="space-between" flexWrap="wrap" rowGap="md">
        {widget(
          'sessions',
          <Box flexDirection="column" gap="xs">
            {label('Open sessions')}
            {figure(String(open.length), '')}
            {Svg !== undefined ? (
              <Svg
                source={stackSvg(statusParts, R.faint, 180)}
                alt={statusParts.filter(p => p.n > 0).map(p => `${p.n} ${p.label}`).join(', ') || 'none open'}
                width={180}
                height={10}
              />
            ) : null}
            {legend(statusParts)}
          </Box>,
        )}
        {widget(
          'helpers',
          <Box flexDirection="column" gap="xs">
            {label('Helpers')}
            <Box flexDirection="row" alignItems="flex-end">
              <Text color={liveHelpers.length > 0 ? R.red : R.text} size="title" weight="bold" tabular>
                {String(liveHelpers.length)}
              </Text>
              <Text color={R.muted} size="footnote" weight="semibold">
                {' running'}
              </Text>
            </Box>
            {meter(
              'dots',
              liveHelpers.length + doneToday > 0 ? liveHelpers.length / Math.max(liveHelpers.length, 16) : 0,
              R.red,
              180,
              `${liveHelpers.length} running`,
            )}
            <Text color={R.muted} size="footnote">
              {[...kinds.entries()].map(([kind, n]) => `${n} ${kind}`).join(' · ') || `${doneToday} done today`}
            </Text>
            {kinds.size > 0 && (
              <Text color={R.muted} size="footnote">
                {`${doneToday} done today`}
              </Text>
            )}
          </Box>,
        )}
        {widget(
          'output',
          <Box flexDirection="column" gap="xs">
            {label('Output, last 12 hours')}
            {figure(fmt(outToday), 'today')}
            {Svg !== undefined ? (
              <Svg source={sparkSvg(hours, R.orange, R.faint, 180)} alt={`Peak ${fmt(peak)} tokens an hour`} width={180} height={40} />
            ) : null}
            <Text color={R.muted} size="footnote">
              {peak > 0 ? `peak ${fmt(peak)} an hour, ${busiest === 11 ? 'this hour' : `${11 - busiest}h ago`}` : 'quiet'}
            </Text>
          </Box>,
        )}
      </Box>
    )

    return (
      <Box flexDirection="column" gap="md" padding="md" backgroundColor={R.void}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text color={R.text} weight="bold" size="heading">
            Running
          </Text>
          <Text color={R.muted} size="footnote">
            {snap.fetchedAt === 0 ? 'Syncing' : `Synced ${ago(at - snap.fetchedAt)} ago`}
          </Text>
        </Box>

        {waiting.length > 0 && (
          <Box
            flexDirection="column"
            gap="xs"
            paddingX="md"
            paddingY="sm"
            backgroundColor={R.amber}
            borderStyle="round"
            borderColor={R.amber}
          >
            {waiting.map(card => (
              <Box key={`wait-${card.id}`} flexDirection="row" justifyContent="space-between" alignItems="center" gap="sm">
                <Text color={R.ink} size="heading" weight="bold" wrap="truncate-end">
                  {`● ${card.title} needs you`}
                </Text>
                {card.link !== '' && (
                  <Button key={`wait-open-${card.id}`} plain onPress={() => openSession($, card.link)}>
                    <Text color={R.ink} size="body" weight="bold">
                      Open ↗
                    </Text>
                  </Button>
                )}
              </Box>
            ))}
          </Box>
        )}

        {CFG.showOverview && overview}

        {CFG.showUsageLimits && limits !== null && limits.windows.length > 0 && (
          <Box
            flexDirection="column"
            gap="sm"
            padding="sm"
            backgroundColor={R.card}
            borderStyle="round"
            borderColor={R.card}
          >
            <Box flexDirection="row" justifyContent="space-between">
              <Text color={R.muted} size="footnote">
                {limits.plan !== '' ? `Usage limits · ${limits.plan}` : 'Usage limits'}
              </Text>
            </Box>
            {limits.windows.map(w => (
              <Box key={w.label} flexDirection="column" gap="xs">
                <Box flexDirection="row" justifyContent="space-between" alignItems="flex-end" gap="sm">
                  <Text color={R.text} size="heading" weight="semibold">
                    {w.label}
                  </Text>
                  <Box flexDirection="row" gap="sm" alignItems="flex-end">
                    <Text color={R.muted} size="footnote">
                      {`Resets in ${w.resetsIn}`}
                    </Text>
                    <Text color={limitColor(w.percentUsed)} size="heading" weight="bold" tabular>
                      {`${w.percentUsed}%`}
                    </Text>
                  </Box>
                </Box>
                {Svg !== undefined ? (
                  <Svg source={limitSvg(w.percentUsed, limitColor(w.percentUsed), R.faint)} alt={`${w.label}: ${w.percentUsed}% used`} />
                ) : (
                  meter('pills', w.percentUsed / 100, limitColor(w.percentUsed), 150, `${w.percentUsed}% used`)
                )}
              </Box>
            ))}
          </Box>
        )}


        {snap.error !== null && (
          <Text color={R.red} size="footnote">
            {`Couldn't read sessions: ${snap.error}`}
          </Text>
        )}

        {blocks.length === 0 && snap.fetchedAt !== 0 && (
          <Text color={R.muted}>No sessions yet. Start one and it shows here.</Text>
        )}

        <Box flexDirection="column" gap="md">
          {blocks.map(block)}
        </Box>
      </Box>
    )
  })
}
