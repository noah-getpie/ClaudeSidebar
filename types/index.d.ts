export type PrInfo = {
  state: 'OPEN' | 'MERGED' | 'CLOSED' | 'DRAFT'
  checks: 'pass' | 'fail' | 'pending' | 'none'
  review: 'approved' | 'changes' | 'pending' | 'none'
  conflicts: boolean
  title: string
}

export type Card = {
  id: string
  title: string
  state: string
  live: boolean
  pinned: boolean
  lastActivityAt: string
  cwd: string
  link: string
  prNumber: number | null
  parent: string | null
  /** The session's Claude Code process, which names its log. */
  pid: number | null
}

export type Snapshot = {
  cards: Card[]
  fetchedAt: number
  error: string | null
}

export type Tokens = {
  /** Fresh input tokens. */
  in: number
  out: number
  /** Cache writes and cache reads. */
  cw: number
  cr: number
  tools: number
}

export type Helper = {
  id: string
  description: string
  type: string
  model: string
  status: 'running' | 'stalled' | 'done'
  startedAt: number
  lastAt: number
  usage: Tokens
  /** What it was asked to do: the start of its first message. */
  task?: string
  /** Its latest step: the tool and what it touched. */
  now?: string
}

export type Detail = {
  branch: string
  model: string
  /** Tokens in the context window on the latest reply, and the window's size. */
  ctx: number
  window: number
  today: Tokens
  helpers: Helper[]
  doneToday: number
  /** Output tokens in each of the last 12 hours, oldest first, helpers included. */
  hours?: number[]
}

export type UsageWindow = { label: string; percentUsed: number; resetsAt: string; resetsIn: string }

/** The account's plan limits, as the app's usage card shows them. */
export type Usage = { plan: string; windows: UsageWindow[]; at: number }

declare module 'claude-code' {
  interface PluginState {
    'super-pinned': {
      snapshot: Shaped<Snapshot>
      prs: Shaped<Record<string, PrInfo>>
      details: Shaped<Record<string, Detail>>
      shown: Shaped<string[]>
      workingSince: Shaped<Record<string, number>>
      now: number
      usage: Shaped<Usage | null>
      expandedHelpers: Shaped<string[]>
      showAllHelpers: Shaped<string[]>
    }
  }
}
