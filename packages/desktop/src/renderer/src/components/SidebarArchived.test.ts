import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, Discussion, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { ConversationList } from './ConversationList'

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
const chat = (n: number, title: string, archivedAt: number | null) => Conversation.parse({
  id: id(n), title, titleLocked: false, agent: 'claude', workspacePath: '/w', projectPaths: [], managedWorkspace: false,
  sessionId: null, createdAt: n, updatedAt: n, archivedAt
})
const discussion = (n: number, title: string, archivedAt: number | null) => Discussion.parse({
  id: id(n), title, topic: title, projectPaths: [], members: [], chairId: id(99), maxRounds: 3, anonymous: false,
  state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt, createdAt: n, updatedAt: n
})

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  const client = createRpcClient(() => {})
  const rpc: RpcConnection = { ...client, features: ['discussions', 'discussion-archive', 'conversation-archive'], close: () => {}, closed: new Promise(() => {}) }
  useCore.setState({
    connection: 'connected', rpc,
    conversations: { [id(1)]: chat(1, '在用的会话', null), [id(2)]: chat(2, '归档的会话', 5) },
    discussions: { [id(3)]: discussion(3, '在用的群聊', null), [id(4)]: discussion(4, '归档的群聊', 5) }
  })
  usePreferences.setState({ projectRowStyle: 'simple', showArchivedConversations: false, conversationKinds: 'all', conversationGroup: 'project', foldedConversationGroups: [] })
})

describe('conversations and group chats in the sidebar', () => {
  it('keeps the most urgent status compact while the tooltip includes every state', () => {
    const first = { ...chat(1, '等待批准', null), sessionId: 's', chat: { turn: 'awaiting' as const } }
    const second = { ...chat(2, '正在运行', null), sessionId: 's', chat: { turn: 'running' as const } }
    useCore.setState({ conversations: { [first.id]: first, [second.id]: second }, discussions: {}, unseen: { [second.id]: true } })
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html).toContain('title="1 个等你处理 · 1 个有新回复 · 1 个运行中"')
    expect(html).toContain('data-state="awaiting"')
    expect(html).not.toContain('data-state="running"')
    expect(html).not.toContain('data-state="unseen"')
  })

  it('shows activity only in folded headings and preserves unread state when the group opens', () => {
    useCore.setState({ unseen: { [id(1)]: true } })
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    const folded = renderToStaticMarkup(createElement(ConversationList))
    expect(folded).toContain('conversation-group-activity')
    expect(folded).toContain('1 个有新回复')
    expect(folded).not.toContain('data-conversation-id')
    usePreferences.setState({ foldedConversationGroups: [] })
    const opened = renderToStaticMarkup(createElement(ConversationList))
    expect(opened).not.toContain('conversation-group-activity')
    expect(opened).toContain('data-glyph="unseen"')
    expect(useCore.getState().unseen[id(1)]).toBe(true)
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    useCore.setState({ unseen: {} })
    expect(renderToStaticMarkup(createElement(ConversationList))).not.toContain('conversation-group-activity')
  })

  it('shows only the title and work status until the project icon style is selected', () => {
    const first = { ...chat(1, '父会话', null), workEndedAt: 60_000, updatedAt: 120_000 }
    const active = { ...first, delegation: { open: 1, awaiting: 0, writing: false } }
    useCore.setState({ conversations: { [id(1)]: active }, discussions: {} })
    const render = () => renderToStaticMarkup(createElement(ConversationList))
    expect(render()).toContain('data-project-style="simple"')
    expect(render()).toContain('class="chat-spinner"')
    expect(render()).not.toContain('class="agent-status-mark"')
    expect(render()).not.toContain('<time')
    useCore.setState({ conversations: { [id(1)]: first } })
    expect(render()).toContain(new Date(first.workEndedAt).toISOString())
    expect(render()).not.toContain(new Date(first.updatedAt).toISOString())
    usePreferences.setState({ projectRowStyle: 'icons' })
    expect(render()).toContain('class="agent-status-mark"')
    expect(render()).toContain(new Date(first.workEndedAt).toISOString())
  })

  it('lists both in one list, archived ones out of sight until asked for', () => {
    const list = renderToStaticMarkup(createElement(ConversationList))
    expect(list).toContain('在用的会话')
    expect(list).toContain('在用的群聊')
    expect(list).not.toContain('已归档')
    expect(list).not.toContain('归档的会话')
    expect(list).not.toContain('归档的群聊')
  })

  it('shows both kinds, opened, at the end once asked for', () => {
    usePreferences.setState({ showArchivedConversations: true })
    expect(renderToStaticMarkup(createElement(ConversationList))).toMatch(/已归档.*归档的(会话|群聊).*归档的(会话|群聊)/s)
  })

  it('keeps to one kind with the filter in sight, and to conversations on a core without group chats', () => {
    usePreferences.setState({ conversationKinds: 'discussions' })
    const groups = renderToStaticMarkup(createElement(ConversationList))
    expect(groups).toContain('在用的群聊')
    expect(groups).not.toContain('在用的会话')
    expect(groups).toContain('仅群聊')
    const rpc = useCore.getState().rpc
    if (rpc) useCore.setState({ rpc: { ...rpc, features: ['conversation-archive'] } })
    const old = renderToStaticMarkup(createElement(ConversationList))
    expect(old).toContain('在用的会话')
    expect(old).not.toContain('在用的群聊')
    expect(old).not.toContain('仅群聊')
  })

  it('renders compact pinnable rows in project order and skips pin toggles on archived rows', () => {
    const rpc = useCore.getState().rpc
    if (rpc) useCore.setState({ rpc: { ...rpc, features: ['discussions', 'discussion-archive', 'conversation-archive', 'conversation-pin'] } })
    const projectPaths = ['/code/beta']
    const pinnedFirst = { ...chat(1, '置顶甲', null), projectPaths, pinnedAt: 1, updatedAt: 100 }
    const pinnedSecond = { ...chat(2, '置顶乙', null), projectPaths, pinnedAt: 2, updatedAt: 10 }
    const normal = { ...chat(3, '普通会话', null), projectPaths, updatedAt: 200 }
    const archived = chat(4, '已归档会话', 5)
    const other = { ...chat(5, '另一个项目的会话', null), projectPaths: ['/code/alpha'] }
    useCore.setState({
      conversations: Object.fromEntries([pinnedFirst, pinnedSecond, normal, archived, other].map((chat) => [chat.id, chat])),
      discussions: {}
    })
    usePreferences.setState({ showArchivedConversations: true, pinnedConversationOrder: [pinnedSecond.id, pinnedFirst.id] })
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html).not.toContain('已置顶')
    expect(html.indexOf('另一个项目的会话')).toBeLessThan(html.indexOf('aria-label="beta"'))
    expect(html.indexOf('置顶乙')).toBeLessThan(html.indexOf('置顶甲'))
    expect(html.indexOf('置顶甲')).toBeLessThan(html.indexOf('普通会话'))
    const projectSection = html.slice(html.indexOf('aria-label="beta"'), html.indexOf('conversation-archive'))
    expect(projectSection).toContain('置顶乙')
    expect(projectSection).not.toMatch(/agent-status-mark|task-row-meta|conversation-trailing/)
    expect(html).toContain('class="icon-button conversation-row-pin" data-pinned="true" aria-pressed="true" aria-label="取消置顶"')
    expect(html).toContain('class="icon-button conversation-row-pin" aria-pressed="false" aria-label="置顶"')
    const archivedSection = html.slice(html.indexOf('conversation-archive'))
    expect(archivedSection).toContain('已归档会话')
    expect(archivedSection).not.toContain('conversation-row-pin')
  })

  it('defaults to finished-unread before running before recent activity', () => {
    const idleRecent = { ...chat(1, '最近空闲', null), sessionId: 's', chat: { turn: 'idle' as const }, updatedAt: 300 }
    const running = { ...chat(2, '运行中', null), sessionId: 's', chat: { turn: 'running' as const }, updatedAt: 200 }
    const unread = { ...chat(3, '完成未读', null), sessionId: 's', chat: { turn: 'idle' as const }, updatedAt: 100 }
    useCore.setState({
      conversations: { [idleRecent.id]: idleRecent, [running.id]: running, [unread.id]: unread },
      discussions: {},
      unseen: { [unread.id]: true }
    })
    usePreferences.setState({ conversationSort: 'default', conversationGroup: 'none' })
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html.indexOf('完成未读')).toBeLessThan(html.indexOf('运行中'))
    expect(html.indexOf('运行中')).toBeLessThan(html.indexOf('最近空闲'))
  })
})
