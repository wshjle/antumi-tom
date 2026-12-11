import { describe, expect, it } from 'vitest'
import { Conversation, Discussion, Squad, SquadRun, Task } from '@antumi/protocol'
import { arrangeItems, conversationItem, discussionItem, GROUP_LIMIT, groupActivity, groupOf, itemArchived, itemConversation, itemMatches, itemRunning, itemShown, reorderPinnedIds, shownRows, sortItems, sortPinnedItems, taskItem } from './conversation-list-items'

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
const chat = (n: number, patch: Partial<Conversation> = {}) => conversationItem(Conversation.parse({
  id: id(n), title: `会话 ${n}`, titleLocked: false, agent: 'claude', workspacePath: '/w', projectPaths: [], managedWorkspace: false,
  sessionId: null, createdAt: n, updatedAt: n, ...patch
}))
const member = (n: number, status: 'idle' | 'working' | 'awaiting' = 'idle') => ({ id: id(100 + n), conversationId: id(200 + n), agent: 'codex' as const, model: null, effort: null, name: `成员 ${n}`, role: '', status })
const group = (n: number, patch: Partial<Discussion> = {}) => discussionItem(Discussion.parse({
  id: id(n), title: `群聊 ${n}`, topic: '题目', projectPaths: [], members: [member(1), member(2)], chairId: id(101), maxRounds: 3, anonymous: false,
  state: 'done', step: 'summary', round: 2, lastRound: 2, pinnedAt: null, archivedAt: null, createdAt: n, updatedAt: n, ...patch
}))

// A started task's row: the task with the chat it runs in, which is numbered 500 above the task.
const repo = (path: string) => ({ path, worktreePath: null, branch: null, startRef: null, start: null })
const task = (n: number, patch: Partial<Task> = {}, chatPatch: Partial<Conversation> = {}) => {
  const own = chat(500 + n, { agent: 'codex', ...chatPatch })
  if (own.kind !== 'conversation') throw new Error('chat')
  return taskItem(Task.parse({
    id: id(n), title: `任务 ${n}`, details: '', status: 'running', repos: [], dependsOn: [], agent: 'codex', conversationId: own.id, createdAt: n, updatedAt: n, ...patch
  }), own.conversation)
}

describe('conversation list items', () => {
  it('summarizes all rows in a folded group, keeping unread replies through a new turn until read', () => {
    const items = [
      chat(1, { sessionId: 's', chat: { turn: 'awaiting' } }),
      chat(2, { sessionId: 's', chat: { turn: 'running' } }),
      chat(3, { lastExit: { code: 1, at: 1 } }),
      chat(4, { sessionId: 's', chat: { turn: 'idle' } }),
      chat(5, { starting: true }),
      ...Array.from({ length: GROUP_LIMIT }, (_, index) => chat(10 + index))
    ]
    const unread = { [id(2)]: true, [id(15)]: true } as const
    expect(groupActivity(items, unread)).toEqual({ awaiting: 1, failed: 1, unseen: 2, running: 2 })
    expect(groupActivity(items, {})).toEqual({ awaiting: 1, failed: 1, unseen: 0, running: 2 })
    expect(groupActivity([chat(2)], unread)).toEqual({ awaiting: 0, failed: 0, unseen: 1, running: 0 })
    expect(groupActivity([], unread)).toEqual({ awaiting: 0, failed: 0, unseen: 0, running: 0 })
  })

  it('includes async questions and delegated approvals, ignoring archived activity and stale requests', () => {
    const request = { requestId: 'async:c1', kind: 'question', tool: null, title: '?', decisions: [], open: 1, async: true } as const
    expect(groupActivity([
      chat(1, { sessionId: 's', chat: { turn: 'idle', request: { ...request, decisions: [] } } }),
      chat(2, { delegation: { open: 1, awaiting: 1, writing: false }, chat: { turn: 'idle' } }),
      chat(3, { archivedAt: 1, lastExit: { code: 1, at: 1 } }),
      chat(4, { chat: { turn: 'awaiting' } }),
      chat(5, { delegation: { open: 1, awaiting: 0, writing: false }, chat: { turn: 'idle' } })
    ], { [id(3)]: true })).toEqual({ awaiting: 2, failed: 0, unseen: 0, running: 1 })
  })

  it('counts each group chat once, prioritizing members needing input over the running round', () => {
    expect(groupActivity([
      group(1, { state: 'running', members: [member(1, 'awaiting'), member(2, 'awaiting')] }),
      group(2, { state: 'running' }),
      group(3, { state: 'paused', members: [member(1, 'working')] }),
      group(4),
      group(5, { state: 'running', archivedAt: 1 })
    ], {})).toEqual({ awaiting: 1, failed: 0, unseen: 0, running: 2 })
  })

  it('puts a conversation or group chat under its primary project, whatever else it reaches, and one without last', () => {
    expect(groupOf(chat(1, { projectPaths: ['/code/antumi', '/code/lobehub'] }), 'project')).toEqual({ label: 'antumi', rank: 0 })
    expect(groupOf(group(2, { projectPaths: ['/code/antumi'] }), 'project')).toEqual({ label: 'antumi', rank: 0 })
    expect(groupOf(chat(3), 'project')).toEqual({ label: '无项目', rank: 1 })
  })

  it('groups imported checkouts with the original project and keeps a second project of the same name separate', () => {
    const source = '/code/app'
    const imported = chat(2, { projectPaths: ['/worktrees/ww-one'], projectGroupPath: source })
    const items = [chat(1, { projectPaths: [source] }), imported, chat(3, { projectPaths: ['/worktrees/ww-two'], projectGroupPath: source }), chat(4, { projectPaths: ['/elsewhere/app'] })]
    const groups = arrangeItems(items, 'project', 'created')
    expect(groups.map(({ label, project }) => [label, project])).toEqual([['app', '/elsewhere/app'], ['app', source]])
    expect(groups.find((group) => group.project === source)?.items.map(({ id }) => id)).toEqual([id(3), id(2), id(1)])
    expect(itemMatches(imported, 'app')).toBe(true)
    expect(itemMatches(imported, 'ww-one')).toBe(true)
  })

  it('gives group chats a group of their own after the agents', () => {
    const groups = arrangeItems([chat(1), group(2), chat(3, { agent: 'codex' })], 'agent', 'recent')
    expect(groups.map((each) => [each.label, each.items.map((item) => item.id)])).toEqual([['Claude Code', [id(1)]], ['Codex', [id(3)]], ['群聊', [id(2)]]])
    expect(groups.at(-1)?.discussions).toBe(true)
  })

  it('places pins at the top of their own project, including imported checkouts and projectless rows', () => {
    const source = '/code/alpha'
    const beta = '/code/beta'
    const items = [
      chat(1, { projectPaths: [source], updatedAt: 90 }),
      chat(2, { projectPaths: ['/worktrees/ww-one'], projectGroupPath: source, pinnedAt: 1, updatedAt: 40 }),
      group(3, { projectPaths: [source], pinnedAt: 2, updatedAt: 30 }),
      chat(4, { projectPaths: [beta], updatedAt: 80 }),
      task(5, { repos: [repo(beta)] }, { pinnedAt: 3 }),
      chat(6, { updatedAt: 70 }),
      chat(7, { pinnedAt: 4 })
    ]
    const groups = arrangeItems(items, 'project', 'recent', { pinnedOrder: [id(5), id(3), id(7), id(2)] })
    expect(groups.map(({ project, items }) => [project, items.map(({ id }) => id)])).toEqual([
      [source, [id(3), id(2), id(1)]],
      [beta, [id(5), id(4)]],
      [undefined, [id(7), id(6)]]
    ])
  })

  it('sorts both kinds together, pinned ones first in the chosen order', () => {
    const groups = arrangeItems([chat(1), group(2), chat(3, { pinnedAt: 1 }), group(4, { pinnedAt: 9 }), chat(5, { pinnedAt: 5 })], 'none', 'recent')
    expect(groups.map((each) => each.items.map((item) => item.id))).toEqual([[id(5), id(4), id(3)], [id(2), id(1)]])
  })

  it('counts a group chat as running while it discusses or a member is at work', () => {
    expect(itemRunning(group(1))).toBe(false)
    expect(itemRunning(group(1, { state: 'paused', members: [member(1, 'awaiting'), member(2)] }))).toBe(true)
    expect(itemRunning(group(1, { state: 'running' }))).toBe(true)
    expect(itemRunning(chat(2, { sessionId: 's' }))).toBe(true)
  })

  it('keeps to one kind when asked', () => {
    expect(itemShown(group(1), 'all')).toBe(true)
    expect(itemShown(group(1), 'conversations')).toBe(false)
    expect(itemShown(chat(1), 'discussions')).toBe(false)
    expect(itemShown(chat(1), 'conversations')).toBe(true)
  })

  it('finds a group chat by title or project', () => {
    expect(itemMatches(group(1, { projectPaths: ['/code/antumi'] }), 'ANTU')).toBe(true)
    expect(itemMatches(group(1), '群聊')).toBe(true)
    expect(itemMatches(group(1), '会话')).toBe(false)
  })

  it('lists a started task by its own title and projects, with its chat for the activity', () => {
    const item = task(1, { repos: [repo('/code/antumi'), repo('/code/lobehub')] }, { sessionId: 's', chat: { turn: 'awaiting' } })
    expect(groupOf(item, 'project')).toEqual({ label: 'antumi', rank: 0 })
    expect(groupOf(item, 'agent')).toEqual({ label: 'Codex', rank: 1 })
    expect(itemRunning(item)).toBe(true)
    expect(itemMatches(item, '任务 1')).toBe(true)
    expect(itemMatches(item, '会话')).toBe(false)
    expect(itemMatches(item, 'lobe')).toBe(true)
    expect(itemConversation(item)?.id).toBe(id(501))
    expect(groupActivity([item], { [id(501)]: true })).toEqual({ awaiting: 1, failed: 0, unseen: 1, running: 0 })
  })

  it('puts an accepted or cancelled task with the archived, by its status rather than its chat', () => {
    expect(itemArchived(task(1))).toBe(false)
    expect(itemArchived(task(2, { status: 'review' }))).toBe(false)
    expect(itemArchived(task(3, { status: 'done' }))).toBe(true)
    expect(itemArchived(task(4, { status: 'abandoned' }))).toBe(true)
    expect(itemArchived(task(5, {}, { archivedAt: 1 }))).toBe(false)
  })

  it('sorts a task by whichever moved last, the task or its chat, and pins it through its chat', () => {
    const groups = arrangeItems([chat(10), task(2, { updatedAt: 20 }), task(3, { updatedAt: 1 }, { updatedAt: 30, pinnedAt: 1 }), task(4, { updatedAt: 5 }, { updatedAt: 1 })], 'none', 'recent')
    expect(groups.map((each) => each.items.map((item) => item.id))).toEqual([[id(3)], [id(2), id(10), id(4)]])
    expect(arrangeItems([task(1), group(2), chat(3)], 'agent', 'recent').map((each) => [each.label, each.agent ?? each.discussions])).toEqual([['Claude Code', 'claude'], ['Codex', 'codex'], ['群聊', true]])
  })

  it('keeps to tasks alone when asked', () => {
    expect(itemShown(task(1), 'all')).toBe(true)
    expect(itemShown(task(1), 'tasks')).toBe(true)
    expect(itemShown(task(1), 'conversations')).toBe(false)
    expect(itemShown(chat(1), 'tasks')).toBe(false)
    expect(itemShown(group(1), 'tasks')).toBe(false)
  })

  it("shows a group's first rows, and the open one wherever it falls", () => {
    const items = Array.from({ length: 9 }, (_, index) => ({ id: `c${index}` }))
    expect(shownRows(items, null).map((each) => each.id)).toEqual(items.slice(0, GROUP_LIMIT).map((each) => each.id))
    expect(shownRows(items, 'c8').map((each) => each.id)).toEqual([...items.slice(0, GROUP_LIMIT).map((each) => each.id), 'c8'])
    expect(shownRows(items, null, GROUP_LIMIT + 2)).toHaveLength(GROUP_LIMIT + 2)
  })

  it('orders by finished-unread, then running, then recency in default sort', () => {
    const unreadOld = chat(1, { sessionId: 's', chat: { turn: 'idle' }, updatedAt: 10 })
    const unreadNew = chat(2, { updatedAt: 40 })
    const runningOld = chat(3, { sessionId: 's', chat: { turn: 'running' }, updatedAt: 20 })
    const runningWithStaleUnread = chat(4, { sessionId: 's', chat: { turn: 'running' }, updatedAt: 50 })
    const runningGroup = group(5, { state: 'running', updatedAt: 35 })
    const warmIdle = chat(6, { sessionId: 's', chat: { turn: 'idle' }, updatedAt: 100 })
    const olderIdle = chat(7, { updatedAt: 60 })
    const squad = Squad.parse({ id: id(900), name: 'Team', leaderId: id(902), archivedAt: null, createdAt: 0, updatedAt: 0, members: [{ id: id(902), name: 'Lead', agent: 'claude', capability: 'readOnly' }, { id: id(903), name: 'Dev', agent: 'codex', capability: 'develop' }] })
    const squadTask = task(8, { squadId: squad.id, updatedAt: 25 }, { updatedAt: 25 })
    const squadRun = SquadRun.parse({
      id: id(901), taskId: id(8), squad, leaderConversationId: id(508),
      state: 'running', permissionMode: 'ask', allowBypass: false, summary: null, works: [], createdAt: 1, updatedAt: 1
    })
    const ordered = sortItems(
      [olderIdle, warmIdle, runningOld, unreadOld, squadTask, runningGroup, runningWithStaleUnread, unreadNew],
      'default',
      { unseen: { [id(1)]: true, [id(2)]: true, [id(4)]: true }, squadRuns: { [squadRun.id]: squadRun } }
    )
    expect(ordered.map((each) => each.id)).toEqual([id(2), id(1), id(4), id(5), id(8), id(3), id(6), id(7)])
  })

  it('keeps dragged pinned order across later updates and puts newly pinned items at the top', () => {
    const a = chat(1, { pinnedAt: 1, updatedAt: 100 })
    const b = chat(2, { pinnedAt: 2, updatedAt: 50 })
    const c = chat(3, { pinnedAt: 3, updatedAt: 10 })
    const fresh = chat(4, { pinnedAt: 4, updatedAt: 5 })
    const groups = arrangeItems([a, b, c, fresh], 'none', 'default', { unseen: { [id(1)]: true }, pinnedOrder: [id(3), id(1), id(2)] })
    expect(groups[0]?.items.map((each) => each.id)).toEqual([id(4), id(3), id(1), id(2)])
    expect(sortPinnedItems([a, b, c], [id(2), id(3), id(1)]).map((each) => each.id)).toEqual([id(2), id(3), id(1)])
    expect(reorderPinnedIds([id(1), id(2), id(3)], id(3), id(1), 'before')).toEqual([id(3), id(1), id(2)])
    expect(reorderPinnedIds([id(1), id(2), id(3)], id(1), id(2), 'after')).toEqual([id(2), id(1), id(3)])
    expect(reorderPinnedIds([id(1), id(2), id(3)], id(2), id(2), 'before')).toEqual([id(1), id(2), id(3)])
  })
})
