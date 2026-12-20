import { expect, mock, test } from 'claude-code/testing'

import { COMMANDS, SCHEMES, THEMES, bigNumberSvg, buildExport, chipOf, configure, limitColor, openerFor, pickBlocks, runtimeColor, titleSvg } from './register'
import type { Export } from './register'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

const NOW = Date.parse('2026-12-15T06:10:00Z')

const SESSIONS = [
  {
    sessionId: 'local_a',
    title: 'Checkout Flow',
    state: 'working',
    live: true,
    pinned: true,
    lastActivityAt: '2026-12-15T06:01:00Z',
    cwd: '/repo/a',
    link: 'claude://claude.ai/epitaxy/local_a',
    prNumber: 692,
    pid: 4242,
  },
  {
    sessionId: 'local_b',
    title: 'Docs Site',
    state: 'unread',
    live: true,
    pinned: true,
    lastActivityAt: '2026-12-14T17:33:00Z',
    cwd: '/repo/b',
    link: 'claude://claude.ai/epitaxy/local_b',
    prNumber: 558,
  },
  {
    sessionId: 'local_e',
    title: 'Pixel',
    state: 'idle',
    live: true,
    pinned: true,
    lastActivityAt: '2026-12-13T17:33:00Z',
    cwd: '/repo/e',
  },
  {
    sessionId: 'local_c',
    title: 'Fix flaky test',
    state: 'working',
    live: true,
    lastActivityAt: '2026-12-15T06:09:00Z',
    cwd: '/repo/a',
    startedBy: 'local_a',
  },
  {
    sessionId: 'local_d',
    title: 'Old pinned',
    state: 'idle',
    live: false,
    pinned: true,
    lastActivityAt: '2026-12-01T00:00:00Z',
  },
]

const usage = (out: number) => ({ in: 10, out, cw: 1000, cr: 50_000, tools: 7 })

const DETAILS = {
  local_a: {
    branch: 'checkout-redesign',
    model: 'claude-opus-5-5',
    ctx: 770_000,
    window: 1_000_000,
    today: { in: 102, out: 27_822, cw: 730_191, cr: 30_633_865, tools: 43 },
    doneToday: 5,
    hours: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1000, 2000, 5000],
    helpers: [
      { id: 'h1', description: 'Fix flaky login tests, then re-run the security and QA pass up the whole stack and write PR notes', type: 'general-purpose', model: 'claude-opus-5-5', status: 'running', startedAt: NOW - 240_000, lastAt: NOW - 5_000, usage: usage(88_000), task: 'Find and fix the flaky login tests in the auth suite.', now: 'Bash · npm test -- auth' },
      { id: 'h2', description: 'Review PR diff', type: 'general-purpose', model: 'claude-opus-5-5', status: 'done', startedAt: NOW - 900_000, lastAt: NOW - 600_000, usage: usage(21_000) },
    ],
  },
  local_b: { branch: 'docs-refresh', model: 'claude-opus-5-5', ctx: 440_709, window: 1_000_000, today: { in: 0, out: 0, cw: 0, cr: 0, tools: 0 }, doneToday: 0, helpers: [] },
}

const PANE = {
  plugin: 'super-pinned',
  component: 'Pane',
  requestId: 'super-pinned',
  surface: 'desktop',
  props: {
    title: 'Super Pinned',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 60 },
    view: {},
  },
} as const

const text = (value: unknown) => ({ content: [{ type: 'text', text: JSON.stringify(value) }], isError: false })
const run = (stdout: unknown) => ({
  value: { exitCode: 0, stderr: '', stdout: JSON.stringify(stdout), isStdoutTruncated: false, isStderrTruncated: false },
})

test('three blocks show status, context, tokens, PRs and helpers', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  const scanned: string[] = []
  on('process.run', (_, e) => {
    if (e.argv[0] === '/usr/bin/python3') scanned.push(...e.argv)
    return e.argv[0] === '/usr/bin/python3'
      ? run(DETAILS)
      : run(
          e.argv.includes('692')
            ? { title: 'Checkout flow', state: 'OPEN', isDraft: false, reviewDecision: 'APPROVED', statusCheckRollup: [{ conclusion: 'FAILURE' }], mergeable: 'CONFLICTING' }
            : { title: 'Docs Site', state: 'MERGED', isDraft: false, reviewDecision: null, statusCheckRollup: [], mergeable: 'UNKNOWN' },
        )
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)
  const find = async (pattern: RegExp) => (await ui.find({ type: 'Text', text: pattern }))?.text

  // Running first, then the most recent others; the child shows inside its parent.
  // The running session's name is drawn big, as SVG; quiet ones fold to a text row.
  expect(await find(/^Docs Site$/)).toBe('Docs Site')
  expect(await find(/^Pixel$/)).toBe('Pixel')
  expect(await find(/Old pinned/)).toBeUndefined()

  // Status leads as a tag chip, as on a task board; a quiet session folds to one line.
  expect(await find(/^ ● Running $/)).toBe(' ● Running ')
  expect(await find(/^Done · /)).toBeDefined()
  expect(await find(/^Idle · /)).toBeDefined()

  // Each number is its own widget inside the card: context, output, tool calls, helpers.
  // On the desktop the figures are drawn big, as SVG; the labels stay text.
  expect(await find(/^Context$/)).toBe('Context')
  expect(await find(/^Output today$/)).toBe('Output today')
  expect(await find(/^Tool calls$/)).toBe('Tool calls')
  expect(await find(/^5 done today$/)).toBe('5 done today')
  // The PR is a row of chips beside the status.
  expect(await find(/PR #692/)).toBe(' PR #692 open ')
  expect(await find(/checks/)).toBe(' ✕ checks ')
  expect(await find(/conflicts/)).toBe(' ⚠ conflicts ')
  expect(await find(/approved/)).toBe(' ✓ approved ')
  // The done session is folded, so its merged PR stays out of the way.
  expect(await find(/merged/)).toBeUndefined()
  // The overview counts every open session: four live, one stopped.
  expect(await find(/^OPEN SESSIONS$/)).toBe('OPEN SESSIONS')
  expect(await find(/^4$/)).toBe('4')
  expect(await find(/^2 running$/)).toBe('2 running')
  expect(await find(/^1 done$/)).toBe('1 done')
  expect(await find(/^1 general-purpose$/)).toBe('1 general-purpose')
  expect(await find(/^peak /)).toBe('peak 5.0K an hour, this hour')
  // A helper shows its whole task, its bar, how long it has run and what it used.
  expect(await find(/Fix flaky login tests/)).toBe('Fix flaky login tests, then re-run the security and QA pass up the whole stack and write PR notes')
  // Helpers start folded to one row each: name, latest step or when it finished, run time, output.
  expect(await find(/^Bash · npm test -- auth$/)).toBe('Bash · npm test -- auth')
  expect(await find(/^Done 10m ago$/)).toBe('Done 10m ago')
  expect(await find(/^88.0K out$/)).toBe('88.0K out')
  expect(await find(/^Output tokens$/)).toBeUndefined()

  // Pressing a row opens the helper's card: its gauge, its figures, what it's doing and was asked.
  await ui.press({ key: 'row-h1' })
  expect(await find(/^● Running$/)).toBe('● Running')
  expect(await find(/^88.0K$/)).toBe('88.0K')
  expect(await find(/^Now: /)).toBe('Now: Bash · npm test -- auth')
  expect(await find(/^Find and fix/)).toBe('Find and fix the flaky login tests in the auth suite.')
  expect(await find(/^89.0K total tokens$/)).toBe('89.0K total tokens')
  // Collapse folds it back to its row.
  await ui.press({ key: 'fold-h1' })
  expect(await find(/^Now: /)).toBeUndefined()

  // The terminal draws no SVG, so it keeps the text rows with their ▰ bars.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // Where no SVG is drawn, the big title and figures fall back to text.
  expect((await term.find({ type: 'Text', text: /^Checkout Flow$/ }))?.text).toBe('Checkout Flow')
  expect((await term.find({ type: 'Text', text: /^77$/ }))?.text).toBe('77')
  expect((await term.find({ type: 'Text', text: /^43$/ }))?.text).toBe('43')
  expect((await term.find({ type: 'Text', text: /^▰{20}$/ }))?.text).toBe('▰'.repeat(20))
  expect((await term.find({ type: 'Text', text: /^89.0K tokens$/ }))?.text).toBe('89.0K tokens')
  expect((await term.find({ type: 'Text', text: /^done 10m ago$/ }))?.text).toBe('done 10m ago')
  await term.unmount()
  expect(await find(/^LINKED SESSIONS$/)).toBe('LINKED SESSIONS')
  expect(await find(/Fix flaky test/)).toBe('Fix flaky test')
  // Meters are SVG on the desktop: context, output, tools, plus one per helper.
  expect((await ui.findAll({ type: 'Svg' })).length).toBeGreaterThanOrEqual(5)
  // The scan is told each session's process, which names its real log.
  expect(scanned).toContain('local_a|4242|/repo/a')
  expect(scanned).toContain('local_b||/repo/b')
  await ui.unmount()
})

test('an unreachable session list says so', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', () => ({ value: { content: [{ type: 'text', text: 'server not connected' }], isError: true } }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)

  expect((await ui.find({ type: 'Text', text: /Couldn't read sessions/ }))?.text).toContain('server not connected')
  await ui.unmount()
})

test('running sessions come first, newest first, and fill to three', () => {
  const card = (id: string, state: string, at: string, parent: string | null = null) => ({
    id, title: id, state, live: true, pinned: false, lastActivityAt: at, cwd: '', link: '', prNumber: null, parent, pid: null,
  })
  const picked = pickBlocks([
    card('idle-newest', 'idle', '2026-12-17T10:00:00Z'),
    card('running-old', 'working', '2026-12-10T10:00:00Z'),
    card('asks', 'needs_input', '2026-12-16T10:00:00Z'),
    card('child', 'working', '2026-12-17T11:00:00Z', 'running-old'),
    card('idle-older', 'idle', '2026-12-15T10:00:00Z'),
  ])
  expect(picked).toEqual(['asks', 'running-old', 'idle-newest'])
})

test('a session reuses the PR lookup another session just made', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on, {
    'prs-shared': {
      at: NOW - 10_000,
      ids: ['local_a', 'local_b', 'local_e'],
      data: { local_a: { title: 'Shared', state: 'MERGED', checks: 'pass', review: 'approved', conflicts: false } },
    },
  })
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  const ghCalls: string[][] = []
  on('process.run', (_, e) => {
    if (e.argv[0] !== '/usr/bin/python3') ghCalls.push([...e.argv])
    return run(e.argv[0] === '/usr/bin/python3' ? DETAILS : {})
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)

  expect((await ui.find({ type: 'Text', text: /PR #692/ }))?.text).toBe(' PR #692 merged ')
  expect(ghCalls.filter(argv => argv.includes('pr'))).toHaveLength(0)
  await ui.unmount()
})

test('a helper turns from green to orange at 10 minutes and red at 15', () => {
  const min = 60_000
  const green = runtimeColor(0)
  const orange = runtimeColor(10 * min)
  const red = runtimeColor(15 * min)
  expect(new Set([green, orange, red]).size).toBe(3)
  expect(runtimeColor(5 * min)).toBe(green)
  expect(runtimeColor(10 * min - 1)).toBe(green)
  expect(runtimeColor(15 * min - 1)).toBe(orange)
  expect(runtimeColor(60 * min)).toBe(red)
})

test('no session status shares a color with a fresh helper', () => {
  const fresh = runtimeColor(0)
  const session = (state: string, live = true) => ({
    id: state, title: state, state, live, pinned: false, lastActivityAt: '', cwd: '', link: '', prNumber: null, parent: null, pid: null,
  })
  for (const state of ['working', 'needs_input', 'failed', 'unread', 'idle']) {
    expect(chipOf(session(state)).color).not.toBe(fresh)
  }
  expect(chipOf(session('idle', false)).color).not.toBe(fresh)
  expect(chipOf(session('unread')).label).toBe('Done')
})

const ICLOUD = '/Users/me/Library/Mobile Documents/com~apple~CloudDocs/ClaudeRunning'

async function exportRun($: Parameters<TestBody>[0], on: On, store: Record<string, unknown>) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, store)
  mock.env(on, { HOME: '/Users/me' })
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  on('process.run', (_, e) => run(e.argv[0] === '/usr/bin/python3' ? DETAILS : {}))
  const writes: Array<[string, string]> = []
  const renames: Array<[string, string]> = []
  on('fs.write', (_, e) => {
    writes.push([e.path, e.text])
    return { value: undefined }
  })
  on('fs.rename', (_, e) => {
    renames.push([e.from, e.to])
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(30_000)
  return { writes, renames, clock }
}

test('one session writes the phone snapshot to iCloud Drive, through a temp file', { options: { exportToICloud: true } }, async ($, on) => {
  const { writes, renames } = await exportRun($, on, {})
  const mine = writes.filter(([path]) => path.startsWith(ICLOUD))
  expect(mine).toHaveLength(1)
  expect(mine[0]?.[0]).toBe(`${ICLOUD}/.snapshot.json.tmp`)
  expect(renames).toContainEqual([`${ICLOUD}/.snapshot.json.tmp`, `${ICLOUD}/snapshot.json`])
  const out = JSON.parse(mine[0]?.[1] ?? '{}') as Export
  expect(out.overview.openSessions).toBe(4)
  expect(out.sessions.map(one => one.id)).toEqual(['local_a', 'local_b', 'local_e'])
  expect(out.sessions[0]?.helpers[0]?.out).toBe(88_000)
  expect(out.sessions[0]?.pr?.number).toBe(692)
  expect(out.sessions[0]?.link).toBe('claude://claude.ai/epitaxy/local_a')
})

test('a session leaves the snapshot alone while another wrote it just now', { options: { exportToICloud: true } }, async ($, on) => {
  const { writes } = await exportRun($, on, { 'export-shared': { at: NOW + 25_000 } })
  expect(writes.filter(([path]) => path.startsWith(ICLOUD))).toHaveLength(0)
})

test('the snapshot stays under 20 KB with many long helpers', () => {
  const long = 'x'.repeat(2_000)
  const helpers = Array.from({ length: 12 }, (_, i) => ({ id: `h${i}`, description: long, type: 'general-purpose', model: '', status: 'running' as const, startedAt: NOW, lastAt: NOW, usage: usage(1) }))
  const card = (id: string) => ({ id, title: long, state: 'working', live: true, pinned: false, lastActivityAt: '', cwd: '/r', link: '', prNumber: null, parent: null, pid: null })
  const detail = { branch: 'b', model: '', ctx: 1, window: 200_000, today: usage(5), helpers, doneToday: 0 }
  const out = buildExport({
    at: NOW,
    cards: [card('a'), card('b'), card('c')],
    ids: ['a', 'b', 'c'],
    details: { a: detail, b: detail, c: detail },
    prs: {},
    since: {},
  })
  expect(JSON.stringify(out).length).toBeLessThanOrEqual(20_000)
})

test('a usage limit turns orange at 70% and red at 90%, never green', () => {
  const calm = limitColor(0)
  expect(limitColor(69)).toBe(calm)
  expect(limitColor(70)).not.toBe(calm)
  expect(limitColor(89)).toBe(limitColor(70))
  expect(limitColor(90)).not.toBe(limitColor(70))
  expect(limitColor(100)).toBe(limitColor(90))
  for (const p of [0, 50, 70, 96]) expect(limitColor(p)).not.toBe(runtimeColor(0))
})

test('settings pick a color scheme, override single colors and move the thresholds', () => {
  const min = 60_000
  configure({ colorScheme: 'ocean' })
  expect(runtimeColor(0)).toBe(SCHEMES['ocean']!.fresh)
  expect(runtimeColor(15 * min)).toBe(SCHEMES['ocean']!.hot)

  configure({ colorScheme: 'ocean', freshColor: '#123ABC', hotColor: 'not a color' })
  expect(runtimeColor(0)).toBe('#123abc')
  expect(runtimeColor(15 * min)).toBe(SCHEMES['ocean']!.hot)

  configure({ colorScheme: 'no-such-scheme', orangeAfterMinutes: 2, redAfterMinutes: 5 })
  expect(runtimeColor(0)).toBe(SCHEMES['ember']!.fresh)
  expect(runtimeColor(2 * min)).toBe(SCHEMES['ember']!.warm)
  expect(runtimeColor(5 * min)).toBe(SCHEMES['ember']!.hot)

  configure({ sessionCards: 1 })
  const card = (id: string) => ({
    id, title: id, state: 'working', live: true, pinned: false, lastActivityAt: id, cwd: '', link: '', prNumber: null, parent: null, pid: null,
  })
  expect(pickBlocks([card('a'), card('b')])).toHaveLength(1)

  configure({})
  expect(runtimeColor(0)).toBe(SCHEMES['ember']!.fresh)
  expect(pickBlocks([card('a'), card('b'), card('c'), card('d')])).toHaveLength(3)
})

test('on Windows it scans with py -3 and exports to iCloud Drive under the profile', { options: { exportToICloud: true } }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, {})
  mock.env(on, { OS: 'Windows_NT', USERPROFILE: 'C:\\Users\\me' })
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  const ran: string[][] = []
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    // Windows has no /usr/bin/python3: only `py` answers the scan.
    if (e.argv[0] === '/usr/bin/python3') throw new Error('not found')
    return run(e.argv[0] === 'py' ? DETAILS : {})
  })
  const writes: string[] = []
  on('fs.write', (_, e) => {
    writes.push(e.path)
    return { value: undefined }
  })
  on('fs.rename', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(30_000)

  expect(ran.some(argv => argv[0] === 'py' && argv[1] === '-3' && argv[2] === '-I')).toBe(true)
  // The test runs on any computer, which may read C:/ as relative; the path the mod gives ends the same.
  expect(writes.some(path => path.endsWith('C:/Users/me/iCloudDrive/ClaudeRunning/.snapshot.json.tmp'))).toBe(true)
})

test('each computer opens links and runs python its own way', () => {
  const link = 'claude://claude.ai/epitaxy/local_a'
  expect(openerFor('mac', link)).toEqual(['/usr/bin/open', link])
  expect(openerFor('windows', link)).toEqual(['rundll32', 'url.dll,FileProtocolHandler', link])
  expect(openerFor('linux', link)).toEqual(['xdg-open', link])
  expect(COMMANDS.windows.python[0]).toEqual(['py', '-3'])
  expect(COMMANDS.mac.python[0]).toEqual(['/usr/bin/python3'])
})

test('a session waiting on you leads the panel, with an alert and a NEEDS YOU pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const sessions = SESSIONS.map(one => (one.sessionId === 'local_e' ? { ...one, state: 'needs_input', title: 'Waiting Repo' } : one))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(sessions) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  on('process.run', (_, e) => run(e.argv[0] === '/usr/bin/python3' ? DETAILS : {}))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)
  const find = async (pattern: RegExp) => (await ui.find({ type: 'Text', text: pattern }))?.text

  expect(await find(/needs you$/)).toBe('● Waiting Repo needs you')
  expect(await find(/^ ● Needs you $/)).toBe(' ● Needs you ')
  await ui.unmount()
})

test('blocks are ordered by urgency: needs you, failed, running, then the rest', () => {
  const card = (id: string, state: string, at: string) => ({
    id, title: id, state, live: true, pinned: false, lastActivityAt: at, cwd: '', link: '', prNumber: null, parent: null, pid: null,
  })
  configure({ sessionCards: 4 })
  const picked = pickBlocks([
    card('run-new', 'working', '2026-12-17T12:00:00Z'),
    card('idle-newest', 'idle', '2026-12-17T13:00:00Z'),
    card('asks-old', 'needs_input', '2026-12-10T10:00:00Z'),
    card('broke', 'failed', '2026-12-11T10:00:00Z'),
  ])
  configure({})
  expect(picked).toEqual(['asks-old', 'broke', 'run-new', 'idle-newest'])
})

test('many helpers show four rows until asked for all, then fold back', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  const many = Array.from({ length: 6 }, (_, i) => ({
    id: `m${i}`, description: `Helper number ${i}`, type: 'general-purpose', model: 'claude-opus-5-5',
    status: 'running', startedAt: NOW - 60_000, lastAt: NOW - 1_000, usage: usage(1_000 * (i + 1)),
  }))
  const details = { ...DETAILS, local_a: { ...DETAILS.local_a, helpers: many } }
  on('process.run', (_, e) => run(e.argv[0] === '/usr/bin/python3' ? details : {}))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)
  const rows = async () => (await ui.findAll({ type: 'Text', text: /^Helper number / })).length

  expect(await rows()).toBe(4)
  expect((await ui.find({ type: 'Text', text: /^Show all 6 helpers/ }))?.text).toBe('Show all 6 helpers ▾')
  await ui.press({ key: 'all-local_a' })
  expect(await rows()).toBe(6)
  await ui.press({ key: 'all-local_a' })
  expect(await rows()).toBe(4)
  await ui.unmount()
})

test('big titles wrap onto two lines, and big numbers leave room for their unit', () => {
  // Names are drawn large, about 18 characters a line, so most take two lines.
  expect(titleSvg('Jet black UI reskin mod', '#fff').lines).toEqual(['Jet black UI', 'reskin mod'])
  expect(titleSvg('Build the iPhone Running widget today', '#fff').lines).toEqual(['Build the iPhone', 'Running widget today'])
  expect(titleSvg('Short', '#fff').lines).toEqual(['Short'])
  const long = titleSvg('A very long session title that goes on and on past two lines of text', '#fff').lines
  expect(long).toHaveLength(2)
  expect(long[1]?.endsWith('…')).toBe(true)
  expect(titleSvg('Fix <b> & stuff', '#fff').source).toContain('Fix &lt;b&gt; &amp; stuff')

  // The unit sits after the number, and the picture is wide enough to hold it whole.
  const fig = bigNumberSvg('77', '#4cc9f0', '%', '#888')
  const unitX = Number(/x="(\d+)"[^>]*>%</.exec(fig.source)?.[1])
  expect(unitX + 0.95 * 18).toBeLessThanOrEqual(fig.width)
})

test('a running helper counts up every second, between refreshes', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', (_, e) =>
    e.tool === 'list_sessions'
      ? { value: text(SESSIONS) }
      : { value: { content: [{ type: 'text', text: 'no self' }], isError: true } },
  )
  on('process.run', (_, e) => run(e.argv[0] === '/usr/bin/python3' ? DETAILS : {}))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)
  const time = async () => (await ui.find({ type: 'Text', text: /^\d+:\d\d$/ }))?.text

  // The running helper started four minutes before now.
  expect(await time()).toBe('4:00')
  await clock.advance(3_000)
  expect(await time()).toBe('4:03')
  await ui.unmount()
})

test('a full theme repaints the surfaces, and slate sets figures in monospace', () => {
  configure({ colorScheme: 'slate' })
  expect(runtimeColor(0)).toBe(THEMES['slate']!.green!)
  const ctx = bigNumberSvg('24', '#a3b8e2', '%', '#94949a')
  expect(ctx.source).toContain('/ 100%')
  expect(ctx.source).toContain('Monaco')
  expect(titleSvg('Onboarding flow', '#fff').lines).toEqual(['ONBOARDING FLOW'])
  // A single color still overrides the theme.
  configure({ colorScheme: 'coral-flow', freshColor: '#123abc' })
  expect(runtimeColor(0)).toBe('#123abc')
  expect(runtimeColor(20 * 60_000)).toBe(THEMES['coral-flow']!.red!)
  // Back to the default, nothing of the theme is left behind.
  configure({})
  expect(bigNumberSvg('24', '#fff', '%', '#999').source).not.toContain('/ 100%')
  expect(titleSvg('Onboarding flow', '#fff').lines).toEqual(['Onboarding flow'])
})

test('every theme names each of its colors', () => {
  const keys = ['void', 'card', 'inset', 'text', 'sub', 'muted', 'mutedLive', 'faint', 'red', 'orange', 'green', 'amber', 'cyan', 'violet', 'ink', 'hero', 'heroText', 'heroMuted', 'alt', 'altText']
  for (const theme of Object.values(THEMES)) for (const key of keys) expect(String((theme as Record<string, unknown>)[key])).toMatch(/^#[0-9a-f]{6}$/)
})

test('/super-pinned theme switches the look in every session, and default goes back', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'super-pinned' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('mcp.call', () => ({ value: text(SESSIONS) }))
  on('process.run', () => run({}))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE)

  const say = async (args: string) => (await $.command.run({ command: 'super-pinned', args } as never)).text ?? ''
  expect(await say('theme')).toContain('slate')
  expect(await say('theme slate')).toContain('Switched to slate')
  expect(await say('theme')).toContain('Now: slate')
  expect(await say('theme nope')).toContain('No look called')
  expect(await say('theme default')).toContain('Back to the look in your settings')
  expect(await say('theme')).toContain('Now: your settings')
  await ui.unmount()
})
