import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, Discussion, ManagedWorktree, Task, type Conversation, type RpcConnection } from '@antumi/protocol'
import { confirmParts, useConfirmDialog } from './confirm-dialog'
import { useCore } from './core-store'
import { setLocale } from './i18n'
import { setPreference, usePreferences } from './preferences'
import {
  archiveProject,
  buildArchiveProjectMessage,
  buildDeleteProjectMessage,
  deleteProject,
  projectArchiveStatus,
  projectItems
} from './project-actions'

const PROJECT = '/code/antumi'
const OTHER = '/code/other'

function makeConversation(id: string, patch: Partial<Conversation> = {}): Conversation {
  return {
    id,
    title: `Chat ${id.slice(0, 4)}`,
    titleLocked: false,
    agent: 'claude',
    workspacePath: PROJECT,
    projectPaths: [PROJECT],
    managedWorkspace: false,
    sessionId: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch
  }
}

function makeDiscussion(id: string, patch: Partial<Discussion> = {}): Discussion {
  const memberId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  return Discussion.parse({
    id,
    title: `Group ${id.slice(0, 4)}`,
    topic: 'topic',
    projectPaths: [PROJECT],
    members: [{
      id: memberId,
      name: 'A',
      agent: 'claude',
      model: null,
      effort: null,
      role: '',
      conversationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      status: 'idle'
    }],
    formerMembers: [],
    chairId: memberId,
    anonymous: false,
    state: 'paused',
    step: 'round',
    round: 1,
    lastRound: 1,
    topicStart: 0,
    maxRounds: 3,
    archivedAt: null,
    pinnedAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...patch
  })
}

function makeWorktree(path: string, conversationId: string): ManagedWorktree {
  return ManagedWorktree.parse({
    path,
    repo: PROJECT,
    branch: 'antumi/wt',
    taskId: null,
    conversationId,
    conversationArchived: false,
    agentCall: null,
    planning: false,
    changes: 0,
    unmerged: null,
    alone: false,
    inUse: false,
    locked: false,
    touchedAt: 1,
    size: null
  })
}

function makeTask(id: string, patch: Partial<Task> = {}): Task {
  return Task.parse({
    id,
    title: `Task ${id.slice(0, 4)}`,
    details: '',
    agent: 'claude',
    status: 'pending',
    dependsOn: [],
    repos: [{ path: PROJECT, baseBranch: null, branch: null, worktreePath: null }],
    createdAt: 1,
    updatedAt: 1,
    ...patch
  })
}

function connectRpc(
  features: readonly string[],
  handler: (method: string, params: unknown) => { result?: unknown; error?: { code: number; message: string; data?: unknown } }
) {
  const calls: Array<{ method: string; params: unknown }> = []
  let rpc!: RpcConnection
  const client = createRpcClient((frame) => {
    const request = JSON.parse(frame) as { id: number; method: string; params: unknown }
    calls.push({ method: request.method, params: request.params })
    const reply = handler(request.method, request.params)
    queueMicrotask(() => {
      if (reply.error) rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: reply.error }))
      else rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: reply.result ?? { ok: true } }))
    })
  })
  rpc = { ...client, features: [...features], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return { rpc, calls }
}

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  usePreferences.setState(usePreferences.getInitialState(), true)
  useConfirmDialog.setState({ asking: null })
  setLocale('zh-CN')
})

afterEach(() => {
  useConfirmDialog.getState().asking?.answer(false)
  setLocale('zh-CN')
})

describe('projectItems and projectArchiveStatus', () => {
  it('groups listed conversations, discussions, tasks, and task-held investigation chats by primary project', () => {
    const active = makeConversation('11111111-1111-4111-8111-111111111111')
    const grouped = makeConversation('22222222-2222-4222-8222-222222222222', { projectPaths: ['/tmp/wt'], projectGroupPath: PROJECT, archivedAt: 10 })
    const helper = makeConversation('33333333-3333-4333-8333-333333333333', { helperOf: active.id })
    const delegate = makeConversation('44444444-4444-4444-8444-444444444444', { parentConversationId: active.id })
    const other = makeConversation('55555555-5555-4555-8555-555555555555', { projectPaths: [OTHER, PROJECT] })
    const invId = '66666666-6666-4666-8666-666666666666'
    const invChat = makeConversation(invId, { taskId: '77777777-7777-4777-8777-777777777777' })
    const invTask = makeTask('77777777-7777-4777-8777-777777777777', {
      status: 'running',
      conversationId: invId,
      sourceInvestigationConversationId: invId
    })
    const doneTask = makeTask('88888888-8888-4888-8888-888888888888', { status: 'done' })
    const disc = makeDiscussion('99999999-9999-4999-8999-999999999999')
    const archivedDisc = makeDiscussion('abababab-abab-4bab-8bab-abababababab', { archivedAt: 5 })

    const state = {
      conversations: Object.fromEntries([active, grouped, helper, delegate, other, invChat].map((c) => [c.id, c])),
      discussions: Object.fromEntries([disc, archivedDisc].map((d) => [d.id, d])),
      tasks: Object.fromEntries([invTask, doneTask].map((t) => [t.id, t]))
    }

    const found = projectItems(PROJECT, state)
    expect(found.conversations.map((c) => c.id)).toEqual([active.id, grouped.id])
    expect(found.activeConversations.map((c) => c.id)).toEqual([active.id])
    expect(found.discussions.map((d) => d.id)).toEqual([disc.id, archivedDisc.id])
    expect(found.activeDiscussions.map((d) => d.id)).toEqual([disc.id])
    expect(found.tasks.map((t) => t.id)).toEqual([invTask.id, doneTask.id])
    expect(found.activeTasks.map((t) => t.id)).toEqual([invTask.id])
    expect(found.investigationConversations.map((c) => c.id)).toEqual([invId])
    expect(found.archivedCount).toBe(3)
    expect(found.running).toBe(true)
  })

  it('marks archive busy when any conversation or discussion in the project is active', () => {
    const busyChat = makeConversation('11111111-1111-4111-8111-111111111111', { sessionId: 's1', chat: { turn: 'running' } })
    const idleDisc = makeDiscussion('22222222-2222-4222-8222-222222222222')
    const runningDisc = makeDiscussion('33333333-3333-4333-8333-333333333333', { state: 'running' })

    expect(projectArchiveStatus(PROJECT, { conversations: { [busyChat.id]: busyChat }, discussions: {}, tasks: {} }, { conversations: true, discussions: true })).toMatchObject({ show: true, busy: true })
    expect(projectArchiveStatus(PROJECT, { conversations: {}, discussions: { [runningDisc.id]: runningDisc }, tasks: {} }, { conversations: true, discussions: true })).toMatchObject({ show: true, busy: true })
    expect(projectArchiveStatus(PROJECT, { conversations: {}, discussions: { [idleDisc.id]: idleDisc }, tasks: {} }, { conversations: true, discussions: false })).toMatchObject({ show: false, busy: false })
    expect(projectArchiveStatus(PROJECT, { conversations: {}, discussions: { [idleDisc.id]: idleDisc }, tasks: {} }, { conversations: true, discussions: true })).toMatchObject({ show: true, busy: false })
  })

  it('formats confirmation titles and bodies cleanly in both Chinese and English', () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111', { sessionId: 's1' })
    const t1 = makeTask('22222222-2222-4222-8222-222222222222', { status: 'done' })
    const state = { conversations: { [c1.id]: c1 }, discussions: {}, tasks: { [t1.id]: t1 } }
    const items = projectItems(PROJECT, state)

    const zhDelete = confirmParts(buildDeleteProjectMessage(PROJECT, items, 2))
    expect(zhDelete.title).toBe('删除项目「antumi」？')
    expect(zhDelete.body).toContain('1 条会话、1 个任务')
    expect(zhDelete.body).toContain('其中包括 1 条已归档记录或已结束任务')
    expect(zhDelete.body).toContain('正在运行的智能体会被停止')
    expect(zhDelete.body).toContain('本地项目目录、代码和已有任务 worktree 都会保留')

    setLocale('en')
    const enDelete = confirmParts(buildDeleteProjectMessage(PROJECT, items, 0))
    expect(enDelete.title).toBe('Delete project “antumi”?')
    expect(enDelete.body).toContain('1 conversation, 1 task')
    expect(enDelete.body).toContain('Local project directories, files, and existing task worktrees will be kept.')

    const enArchive = confirmParts(buildArchiveProjectMessage(PROJECT, { conversations: [c1], discussions: [], activeTasks: [makeTask('33333333-3333-4333-8333-333333333333')] }))
    expect(enArchive.title).toBe('Archive 1 conversation under project “antumi”?')
    expect(enArchive.body).toContain('1 active task does not support archiving')
  })
})

describe('archiveProject', () => {
  it('does nothing when the confirmation dialog is cancelled', async () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111')
    const { calls } = connectRpc(['conversation-archive', 'discussion-archive'], () => ({ result: { ok: true } }))
    useCore.setState({ conversations: { [c1.id]: c1 } })

    const pending = archiveProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    expect(useConfirmDialog.getState().asking?.danger).toBeUndefined()
    useConfirmDialog.getState().asking?.answer(false)

    expect(await pending).toBe(false)
    expect(calls).toEqual([])
  })

  it('archives active conversations and discussions, cleans selected worktrees, and forgets the project when no active tasks remain', async () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111')
    const d1 = makeDiscussion('22222222-2222-4222-8222-222222222222')
    const worktree = makeWorktree('/tmp/wt-1', c1.id)
    const { calls } = connectRpc(['conversation-archive', 'discussion-archive', 'archived-worktrees'], (method) => {
      if (method === 'worktrees.list') return { result: [worktree] }
      if (method === 'worktrees.clean') return { result: [{ path: worktree.path, removed: true }] }
      if (method === 'conversations.setArchived') return { result: { ...c1, archivedAt: 100 } }
      if (method === 'discussions.setArchived') return { result: { ...d1, archivedAt: 100 } }
      return { result: { ok: true } }
    })
    useCore.setState({ conversations: { [c1.id]: c1 }, discussions: { [d1.id]: d1 } })
    setPreference('foldedConversationGroups', [`project:project:${PROJECT}`, 'project:project:/code/keep'])

    const pending = archiveProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    expect(useConfirmDialog.getState().asking?.option?.checked).toBe(true)
    useConfirmDialog.getState().asking?.answer(true, true)

    expect(await pending).toBe(true)
    expect(calls.map((c) => c.method)).toEqual([
      'worktrees.list',
      'conversations.setArchived',
      'discussions.setArchived',
      'worktrees.clean',
      'projects.forget'
    ])
    expect(calls.find((c) => c.method === 'projects.forget')?.params).toEqual({ path: PROJECT })
    expect(usePreferences.getState().foldedConversationGroups).toEqual(['project:project:/code/keep'])
  })

  it('keeps the project remembered when active tasks remain under it', async () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111')
    const t1 = makeTask('22222222-2222-4222-8222-222222222222', { status: 'pending' })
    const { calls } = connectRpc(['conversation-archive'], (method) => {
      if (method === 'conversations.setArchived') return { result: { ...c1, archivedAt: 100 } }
      return { result: { ok: true } }
    })
    useCore.setState({ conversations: { [c1.id]: c1 }, tasks: { [t1.id]: t1 } })

    const pending = archiveProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    useConfirmDialog.getState().asking?.answer(true)

    expect(await pending).toBe(true)
    expect(calls.map((c) => c.method)).toEqual(['conversations.setArchived'])
  })
})

describe('deleteProject', () => {
  it('asks with a danger confirmation dialog and does nothing when cancelled', async () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111')
    const { calls } = connectRpc([], () => ({ result: { ok: true } }))
    useCore.setState({ conversations: { [c1.id]: c1 } })

    const pending = deleteProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    expect(useConfirmDialog.getState().asking?.danger).toBe(true)
    expect(useConfirmDialog.getState().asking?.confirm).toBe('删除项目')
    useConfirmDialog.getState().asking?.answer(false)

    expect(await pending).toBe(false)
    expect(calls).toEqual([])
  })

  it('deletes tasks before discussions before conversations (including investigation chats), cleans worktrees, and forgets the project', async () => {
    const c1 = makeConversation('11111111-1111-4111-8111-111111111111')
    const archived = makeConversation('22222222-2222-4222-8222-222222222222', { archivedAt: 50 })
    const invId = '33333333-3333-4333-8333-333333333333'
    const invChat = makeConversation(invId, { taskId: '44444444-4444-4444-8444-444444444444' })
    const t1 = makeTask('44444444-4444-4444-8444-444444444444', {
      status: 'running',
      conversationId: invId,
      sourceInvestigationConversationId: invId
    })
    const d1 = makeDiscussion('55555555-5555-4555-8555-555555555555')
    const worktree = makeWorktree('/tmp/wt-del', c1.id)
    const { calls } = connectRpc(['archived-worktrees', 'agent-profiles'], (method) => {
      if (method === 'worktrees.list') return { result: [worktree] }
      if (method === 'conversations.list') return { result: [] }
      if (method === 'worktrees.clean') return { result: [{ path: worktree.path, removed: true }] }
      return { result: { ok: true } }
    })
    useCore.setState({
      conversations: { [c1.id]: c1, [archived.id]: archived, [invId]: invChat },
      discussions: { [d1.id]: d1 },
      tasks: { [t1.id]: t1 }
    })
    setPreference('foldedConversationGroups', [`project:project:${PROJECT}`])

    const pending = deleteProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    expect(useConfirmDialog.getState().asking?.danger).toBe(true)
    useConfirmDialog.getState().asking?.answer(true, true)

    expect(await pending).toBe(true)
    const actions = calls.filter((c) => !['worktrees.list', 'conversations.list'].includes(c.method))
    expect(actions).toEqual([
      { method: 'tasks.delete', params: { id: t1.id } },
      { method: 'discussions.delete', params: { id: d1.id } },
      { method: 'conversations.delete', params: { id: c1.id } },
      { method: 'conversations.delete', params: { id: archived.id } },
      { method: 'conversations.delete', params: { id: invId } },
      { method: 'worktrees.clean', params: { paths: [worktree.path] } },
      { method: 'projects.forget', params: { path: PROJECT } }
    ])
    expect(usePreferences.getState().foldedConversationGroups).toEqual([])
  })

  it('stops and keeps the project remembered when a deletion fails', async () => {
    const t1 = makeTask('11111111-1111-4111-8111-111111111111')
    const c1 = makeConversation('22222222-2222-4222-8222-222222222222')
    const { calls } = connectRpc([], (method) => {
      if (method === 'tasks.delete') return { error: { code: -32000, message: 'busy', data: { reason: 'run-in-progress' } } }
      return { result: { ok: true } }
    })
    useCore.setState({ conversations: { [c1.id]: c1 }, tasks: { [t1.id]: t1 } })

    const pending = deleteProject(PROJECT)
    await vi.waitFor(() => expect(useConfirmDialog.getState().asking).not.toBeNull())
    useConfirmDialog.getState().asking?.answer(true)

    expect(await pending).toBe(false)
    expect(calls).toEqual([{ method: 'tasks.delete', params: { id: t1.id } }])
  })
})
