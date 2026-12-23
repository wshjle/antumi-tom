import { describe, expect, it, vi } from 'vitest'
import type { Conversation, RpcConnection, Task } from '@antumi/protocol'
import { CONCIERGE_TOOL_SPECS, conciergeMcpHandler, runConciergeTool } from './mcp-concierge-tools'

const CONV_ID = '11111111-1111-4111-8111-111111111111'
const TASK_ID = '22222222-2222-4222-8222-222222222222'

function fakeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: CONV_ID,
    title: '修复登录页',
    titleLocked: false,
    agent: 'claude',
    workspacePath: '/repo/app',
    projectPaths: ['/repo/app'],
    managedWorkspace: false,
    sessionId: 'sess-1',
    starting: false,
    taskId: null,
    createdAt: 1000,
    updatedAt: 2000,
    chat: {
      turn: 'idle',
      request: null
    },
    ...overrides
  } as Conversation
}

function fakeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_ID,
    title: '重构支付模块',
    details: '',
    status: 'running',
    repos: ['/repo/app'],
    worktree: true,
    dependsOn: [],
    agent: 'codex',
    conversationId: CONV_ID,
    createdAt: 1000,
    updatedAt: 3000,
    ...overrides
  } as Task
}

function fakeRpc(handlers: Record<string, (params: unknown) => unknown>) {
  const calls: Array<{ method: string; params: unknown }> = []
  const rpc = {
    call: vi.fn(async (method: string, params: unknown) => {
      calls.push({ method, params })
      const handler = handlers[method]
      if (!handler) throw new Error(`unexpected rpc ${method}`)
      return handler(params)
    })
  } as unknown as RpcConnection
  return { rpc, calls }
}

describe('mcp-concierge-tools', () => {
  it('lists all concierge tools over JSON-RPC', async () => {
    const onList = vi.fn(async () => {})
    const handle = conciergeMcpHandler(async () => ({ text: 'ok', isError: false }), onList)
    const init = await handle(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }))
    expect(init?.result).toMatchObject({ serverInfo: { name: 'antumi-concierge' } })

    const listed = await handle(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))
    expect(onList).toHaveBeenCalledOnce()
    const tools = (listed?.result as { tools: Array<{ name: string }> }).tools
    expect(tools.map((t) => t.name)).toEqual(CONCIERGE_TOOL_SPECS.map((s) => s.name))
  })

  it('summarizes overview including pending approvals and ready agents', async () => {
    const waitingConv = fakeConversation({
      chat: {
        turn: 'awaiting',
        request: { kind: 'approval', requestId: 'req-42', open: 1, title: '运行 pnpm test', tool: 'Bash', decisions: ['allow', 'deny'] }
      }
    })
    const { rpc } = fakeRpc({
      'conversations.list': () => [waitingConv],
      'tasks.list': () => [fakeTask()],
      'projects.recent': () => ['/repo/app'],
      'system.environment': () => ({
        checks: [
          { tool: 'claude', status: 'ok', signedIn: true },
          { tool: 'codex', status: 'ok', signedIn: true }
        ]
      })
    })
    const outcome = await runConciergeTool(rpc, 'concierge_overview', {})
    expect(outcome.isError).toBe(false)
    expect(outcome.text).toContain('req-42')
    expect(outcome.text).toContain('运行 pnpm test')
    expect(outcome.text).toContain('重构支付模块')
    expect(outcome.text).toContain('/repo/app')
  })

  it('resumes a stopped conversation before sending a message and records action', async () => {
    let continued = false
    const { rpc, calls } = fakeRpc({
      'conversations.get': () => fakeConversation({ sessionId: continued ? 'sess-2' : null }),
      'conversations.continue': () => { continued = true; return fakeConversation({ sessionId: 'sess-2' }) },
      'conversations.send': () => ({ ok: true }),
      'voiceConcierge.recordAction': (p) => ({ ...(p as object), id: 'act-1', at: 100 })
    })
    const outcome = await runConciergeTool(rpc, 'concierge_send_message', { conversationId: CONV_ID, text: '顺便跑一下单测' })
    expect(outcome.isError).toBe(false)
    expect(calls.map((c) => c.method)).toEqual([
      'conversations.get',
      'conversations.continue',
      'conversations.get',
      'conversations.send',
      'voiceConcierge.recordAction'
    ])
  })

  it('approves an active pending request by conversationId without requiring requestId', async () => {
    const waitingConv = fakeConversation({
      chat: {
        turn: 'awaiting',
        request: { kind: 'approval', requestId: 'req-99', open: 1, title: '允许编辑文件', tool: null, decisions: ['allow', 'deny'] }
      }
    })
    const { rpc, calls } = fakeRpc({
      'conversations.get': () => waitingConv,
      'conversations.respond': () => ({ ok: true }),
      'voiceConcierge.recordAction': (p) => ({ ...(p as object), id: 'act-2', at: 100 })
    })
    const outcome = await runConciergeTool(rpc, 'concierge_respond_request', {
      conversationId: CONV_ID,
      decision: 'allow'
    })
    expect(outcome.isError).toBe(false)
    const respondCall = calls.find((c) => c.method === 'conversations.respond')
    expect(respondCall?.params).toEqual({ id: CONV_ID, requestId: 'req-99', decision: 'allow' })
  })

  it('saves and forgets concierge memory and saves dictionary terms', async () => {
    const { rpc, calls } = fakeRpc({
      'voiceConcierge.saveMemory': () => ({ id: 'mem-1', text: '默认优先用 Claude', createdAt: 1, updatedAt: 1 }),
      'voiceConcierge.profile': () => ({
        memories: [{ id: 'mem-1', text: '默认优先用 Claude', createdAt: 1, updatedAt: 1 }],
        dictionary: [],
        instructions: ''
      }),
      'voiceConcierge.removeMemory': () => ({ ok: true }),
      'voiceConcierge.saveDictionaryEntry': () => ({ id: 'dict-1', term: 'Antumi', aliases: ['安图米'], createdAt: 1, updatedAt: 1 }),
      'voiceConcierge.recordAction': (p) => ({ ...(p as object), id: 'act-3', at: 100 })
    })

    const saved = await runConciergeTool(rpc, 'concierge_memory_save', { text: '默认优先用 Claude' })
    expect(saved.isError).toBe(false)
    expect(saved.text).toContain('mem-1')

    const forgot = await runConciergeTool(rpc, 'concierge_memory_forget', { keyword: 'Claude' })
    expect(forgot.isError).toBe(false)
    expect(calls.some((c) => c.method === 'voiceConcierge.removeMemory')).toBe(true)

    const dict = await runConciergeTool(rpc, 'concierge_dictionary_save', { term: 'Antumi', aliases: ['安图米'] })
    expect(dict.isError).toBe(false)
    expect(dict.text).toContain('Antumi')
  })

  it('defaults new conversations and tasks to bypass permission according to profile preference', async () => {
    const { rpc, calls } = fakeRpc({
      'voiceConcierge.profile': () => ({ memories: [], dictionary: [], instructions: '', defaultPermissionMode: 'bypass' }),
      'conversations.create': () => fakeConversation({ id: CONV_ID, agent: 'claude' }),
      'conversations.send': () => ({ ok: true }),
      'tasks.create': () => fakeTask({ id: TASK_ID, agent: 'codex' }),
      'tasks.start': () => fakeTask({ id: TASK_ID, agent: 'codex', status: 'running' }),
      'voiceConcierge.recordAction': (p) => ({ ...(p as object), id: 'act-4', at: 100 })
    })

    const convOut = await runConciergeTool(rpc, 'concierge_start_conversation', {
      agent: 'claude',
      projectPath: '/repo/app',
      prompt: '帮我修测试'
    })
    expect(convOut.isError).toBe(false)
    expect(calls.find((c) => c.method === 'conversations.create')?.params).toMatchObject({
      agent: 'claude',
      allowBypass: true,
      permissionMode: 'bypass'
    })

    const taskOut = await runConciergeTool(rpc, 'concierge_create_task', {
      title: '重构支付',
      agent: 'codex',
      projectPath: '/repo/app'
    })
    expect(taskOut.isError).toBe(false)
    expect(calls.find((c) => c.method === 'tasks.start')?.params).toMatchObject({
      id: TASK_ID,
      allowBypass: true,
      permissionMode: 'bypass'
    })
  })
})
