import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { AgentKind, AgentUsage } from '@antumi/protocol'
import { useCore } from '../core-store'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { UsageBar } from './UsageBar'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const reading = (agent: AgentKind, status: AgentUsage['status'] = 'ok'): AgentUsage => ({ agent, status, plan: null, error: null, updatedAt: Date.now(), resetCredits: null, windows: [] })
const render = () => renderToStaticMarkup(createElement(UsageBar))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), usage: { claude: reading('claude'), codex: reading('codex') } }, true)
  usePreferences.setState({ ...DEFAULT_PREFERENCES, quotaAdvice: false }, true)
})

describe('status bar usage visibility', () => {
  it('shows every reported Agent by default and hides only the selected one', () => {
    expect(render()).toContain('aria-label="Claude Code"')
    expect(render()).toContain('aria-label="Codex"')
    const usage = useCore.getState().usage
    usePreferences.setState({ hiddenUsageAgents: ['claude'] })
    expect(render()).not.toContain('Claude Code')
    expect(render()).toContain('aria-label="Codex"')
    expect(useCore.getState().usage).toBe(usage)
  })

  it('displays Kimi Code subscription windows alongside other agents independently of the chat model', () => {
    useCore.setState({ usage: { kimi: { ...reading('kimi'), windows: [
      { kind: 'session', usedPercent: 40, model: null, windowMinutes: 300, resetsAt: null },
      { kind: 'monthly', usedPercent: 25, model: null, windowMinutes: 43_200, resetsAt: null }
    ] } } })
    expect(render()).toContain('aria-label="Kimi Code 订阅额度"')
    expect(render()).toContain('5h')
    expect(render()).toContain('本月')
  })

  it('renders nothing when every reported Agent is hidden, without a sign-in warning', () => {
    usePreferences.setState({ hiddenUsageAgents: ['claude', 'codex'] })
    expect(render()).toBe('')
  })

  it('keeps individual choices when the main switch is turned off and back on', () => {
    usePreferences.setState({ showUsage: false, hiddenUsageAgents: ['claude'] })
    expect(render()).toBe('')
    usePreferences.setState({ showUsage: true })
    expect(render()).not.toContain('Claude Code')
    expect(render()).toContain('aria-label="Codex"')
  })

  it('only names visible Agents in a sign-in hint', () => {
    useCore.setState({ usage: { claude: reading('claude', 'signed-out'), codex: reading('codex', 'signed-out') } })
    usePreferences.setState({ hiddenUsageAgents: ['claude'] })
    expect(render()).toContain('未检测到 Codex 的登录')
    expect(render()).not.toContain('Claude Code')
  })

  it('shows only weekly usage and its reset countdown in minimal mode, and restores full mode', () => {
    useCore.setState({ usage: { claude: { ...reading('claude'), windows: [
      { kind: 'session', usedPercent: 40, model: null, windowMinutes: 300, resetsAt: null },
      { kind: 'weekly', usedPercent: 59, model: null, windowMinutes: 10_080, resetsAt: Date.now() + (102 * 60 + 1) * 60_000 },
      { kind: 'monthly', usedPercent: 25, model: null, windowMinutes: 43_200, resetsAt: null }
    ] } } })
    usePreferences.setState({ usageBarMode: 'minimal' })
    const minimal = render()
    expect(minimal).toContain('59%')
    expect(minimal).toContain('4 天 6 小时')
    expect(minimal).toContain('width:59%')
    expect(minimal).not.toContain('>5h ')
    expect(minimal).not.toContain('40%')
    expect(minimal).not.toContain('本周')
    expect(minimal).not.toContain('本月')
    usePreferences.setState({ usageBarMode: 'full' })
    const full = render()
    expect(full).toContain('5h')
    expect(full).toContain('本周')
    expect(full).toContain('本月')
  })

  it('applies the remaining percentage preference to the minimal meter and number', () => {
    useCore.setState({ usage: { claude: { ...reading('claude'), windows: [
      { kind: 'weekly', usedPercent: 59, model: null, windowMinutes: 10_080, resetsAt: null }
    ] } } })
    usePreferences.setState({ usageBarMode: 'minimal', usageDisplay: 'remaining' })
    expect(render()).toContain('剩 41%')
    expect(render()).toContain('width:41%')
  })

  it('keeps the Agent details entry without substituting another window when no weekly reading exists', () => {
    useCore.setState({ usage: { claude: { ...reading('claude'), windows: [
      { kind: 'session', usedPercent: 40, model: null, windowMinutes: 300, resetsAt: null },
      { kind: 'monthly', usedPercent: 25, model: null, windowMinutes: 43_200, resetsAt: null }
    ] } } })
    usePreferences.setState({ usageBarMode: 'minimal' })
    const minimal = render()
    expect(minimal).toContain('aria-label="Claude Code"')
    expect(minimal).toContain('aria-haspopup="dialog"')
    expect(minimal).not.toContain('usage-meter')
    expect(minimal).not.toContain('40%')
    expect(minimal).not.toContain('25%')
  })

  it('prefers the overall weekly window and uses a model-specific one only when necessary', () => {
    const overall = { kind: 'weekly', usedPercent: 59, model: null, windowMinutes: 10_080, resetsAt: null } as const
    const model = { kind: 'weekly', usedPercent: 78, model: 'Opus', windowMinutes: 10_080, resetsAt: null } as const
    useCore.setState({ usage: { claude: { ...reading('claude'), windows: [model, overall] } } })
    usePreferences.setState({ usageBarMode: 'minimal' })
    expect(render()).toContain('59%')
    expect(render()).not.toContain('78%')
    useCore.setState({ usage: { claude: { ...reading('claude'), windows: [model] } } })
    expect(render()).toContain('78%')
  })
})
