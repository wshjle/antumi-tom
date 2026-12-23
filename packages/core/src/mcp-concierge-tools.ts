import readline from 'node:readline'
import { z } from 'zod'
import {
  AgentKind,
  ChatDecision,
  ChatPermissionMode,
  agentDescriptor,
  connectRpc,
  coreUrl,
  isHelper,
  type Conversation,
  type RpcConnection,
  type Task,
  type VoiceConciergeActionInput
} from '@antumi/protocol'
import { readCoreEndpoint } from '@antumi/protocol/node'

// Antumi's dedicated MCP toolset for the global voice concierge (--tool-set concierge).
// Lets the voice concierge inspect global conversations/tasks, dispatch messages/tasks across any
// installed agent, and answer approvals or questions when the user explicitly instructs it.

const Message = z.object({ id: z.union([z.string(), z.number()]).optional(), method: z.string(), params: z.unknown().optional() })
const CallParams = z.object({ name: z.string(), arguments: z.unknown().optional() })
const InitializeParams = z.object({ protocolVersion: z.string() })
const FALLBACK_PROTOCOL_VERSION = '2025-06-18'

type Reply = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } }
export type ConciergeToolOutcome = { text: string; isError: boolean }

export type ConciergeToolSpec = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  readOnly: boolean
}

export const CONCIERGE_TOOL_SPECS: readonly ConciergeToolSpec[] = [
  {
    name: 'concierge_overview',
    description: '查看 Antumi 全局现状：正在运行或最近的会话（含等待审批或提问的 requestId 与详情）、看板进行中/待验收/未执行任务、最近项目路径、以及本机已就绪的外部 Agent 列表。派活、查进度或审批前先调用它定位准确的会话或项目。',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: '最多返回多少条会话和任务，默认 12，最大 30' }
      },
      additionalProperties: false
    },
    readOnly: true
  },
  {
    name: 'concierge_read_conversation',
    description: '读取指定会话最近的对话消息和当前状态，用于向用户总结进展、结果或报错原因。',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string', description: '目标会话 UUID' },
        limit: { type: 'number', description: '返回最近多少条消息，默认 8，最大 20' }
      },
      required: ['conversationId'],
      additionalProperties: false
    },
    readOnly: true
  },
  {
    name: 'concierge_send_message',
    description: '向一个已存在的会话（含任务会话，不限 Agent 类型）发送用户的新指令。如果该会话已空闲停止，会自动恢复；如果正在忙碌，可选择排队或插话。',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string', description: '目标会话 UUID' },
        text: { type: 'string', description: '要发送给该会话的具体指令内容' },
        steer: { type: 'boolean', description: '会话正在跑这一轮时，是否直接插话（默认 false，走排队）' }
      },
      required: ['conversationId', 'text'],
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_start_conversation',
    description: '新建一个普通会话并立刻发出首条指令，可指定任意已就绪的外部 Agent（如 claude、codex、gemini、cursor、opencode 等）和项目路径。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '发给新会话的首条任务指令' },
        agent: { type: 'string', description: '目标 Agent ID（如 claude、codex、gemini、cursor），不填则自动选用已就绪的默认 Agent' },
        projectPath: { type: 'string', description: '项目绝对路径，可从 concierge_overview 的最近项目里匹配' },
        worktree: { type: 'boolean', description: '是否新建独立 git worktree（默认 false）' },
        permissionMode: { type: 'string', enum: ['bypass', 'acceptEdits', 'ask', 'plan', 'auto', 'readOnly'], description: '可选权限模式；不填则默认按用户偏好（默认 bypass 全部放行）启动' }
      },
      required: ['prompt'],
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_create_task',
    description: '在 Antumi 看板创建一个新任务，默认立刻开始执行。适合需要独立分支/worktree 和验收流程的正式开发任务。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '简短清晰的任务标题' },
        details: { type: 'string', description: '任务详细说明与验收要求' },
        projectPath: { type: 'string', description: '主项目绝对路径' },
        agent: { type: 'string', description: '负责该任务的 Agent ID（如 claude、codex、gemini），不填则自动选用已就绪 Agent' },
        worktree: { type: 'boolean', description: '是否在独立 worktree 中执行（默认 true）' },
        permissionMode: { type: 'string', enum: ['bypass', 'acceptEdits', 'ask', 'plan', 'auto', 'readOnly'], description: '可选权限模式；不填则默认按用户偏好（默认 bypass 全部放行）启动' },
        start: { type: 'boolean', description: '创建后是否立刻启动执行（默认 true）' }
      },
      required: ['title'],
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_respond_request',
    description: '代用户回复某个会话正在等待的权限审批或提问。只有在用户明确口头说出批准、拒绝或给出回答内容后才能调用。',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string', description: '等待审批或提问的会话 UUID' },
        requestId: { type: 'string', description: '可选，不填则自动使用该会话当前待处理的 requestId' },
        decision: { type: 'string', enum: ['allow', 'allowForSession', 'deny'], description: '审批决定：allow（本次允许）、allowForSession（本会话允许）、deny（拒绝）' },
        message: { type: 'string', description: '可选补充说明或拒绝原因；回答自由文本提问时也可填这里' },
        answers: {
          type: 'object',
          description: '回答结构化提问时的答案映射（questionId -> 字符串数组）',
          additionalProperties: { type: 'array', items: { type: 'string' } }
        }
      },
      required: ['conversationId', 'decision'],
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_memory_save',
    description: '把用户的长期偏好、默认设置、常用项目别名或汇报习惯记进语音管家的持久化记忆中（跨会话生效）。',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: '简洁明确的记忆内容（最多 300 字），如「默认派活优先用 Claude Code」' }
      },
      required: ['text'],
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_memory_forget',
    description: '删除一条不再适用的语音管家记忆，可传 memoryId 或关键词匹配。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '可选，准确的记忆 ID' },
        keyword: { type: 'string', description: '可选，按关键词匹配要遗忘的记忆' }
      },
      additionalProperties: false
    },
    readOnly: false
  },
  {
    name: 'concierge_dictionary_save',
    description: '往语音词典添加或更新专有名词（项目名、产品名、技术术语、人名）及常见语音误听别名，提升识别准确率。',
    inputSchema: {
      type: 'object',
      properties: {
        term: { type: 'string', description: '正确的词条写法，如 Antumi、worktree、ACP' },
        aliases: {
          type: 'array',
          items: { type: 'string' },
          description: '常见误听或同音词，如 ["安图米", "安图密"]'
        },
        note: { type: 'string', description: '可选简短说明' }
      },
      required: ['term'],
      additionalProperties: false
    },
    readOnly: false
  }
]

const OverviewArgs = z.object({ limit: z.number().int().min(1).max(30).optional() })
const ReadArgs = z.object({ conversationId: z.string().uuid(), limit: z.number().int().min(1).max(20).optional() })
const SendArgs = z.object({ conversationId: z.string().uuid(), text: z.string().trim().min(1).max(100_000), steer: z.boolean().optional() })
const StartConversationArgs = z.object({
  prompt: z.string().trim().min(1).max(100_000),
  agent: AgentKind.optional(),
  projectPath: z.string().trim().min(1).max(4096).optional(),
  worktree: z.boolean().optional(),
  permissionMode: ChatPermissionMode.optional()
})
const CreateTaskArgs = z.object({
  title: z.string().trim().min(1).max(200),
  details: z.string().max(100_000).optional(),
  projectPath: z.string().trim().min(1).max(4096).optional(),
  agent: AgentKind.optional(),
  worktree: z.boolean().optional(),
  permissionMode: ChatPermissionMode.optional(),
  start: z.boolean().optional()
})
const RespondArgs = z.object({
  conversationId: z.string().uuid(),
  requestId: z.string().trim().min(1).max(200).optional(),
  decision: ChatDecision,
  message: z.string().trim().max(2000).optional(),
  answers: z.record(z.string().max(500), z.array(z.string().max(2000)).max(20)).optional()
})
const MemorySaveArgs = z.object({ text: z.string().trim().min(1).max(300) })
const MemoryForgetArgs = z.object({ id: z.string().trim().min(1).optional(), keyword: z.string().trim().min(1).max(120).optional() })
const DictionarySaveArgs = z.object({
  term: z.string().trim().min(1).max(120),
  aliases: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  note: z.string().trim().max(200).optional()
})

const shorten = (text: string, max = 180): string => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

function conversationVisible(c: Conversation): boolean {
  return c.archivedAt == null && !isHelper(c) && c.discussionId == null && c.channel == null && c.routineId == null && !c.parentConversationId
}

function formatConversationLine(c: Conversation, taskById: Map<string, Task>): string {
  const task = c.taskId ? taskById.get(c.taskId) : undefined
  const label = task ? `[任务:${task.status}] ${task.title}` : c.title || '未命名会话'
  const agent = agentDescriptor(c.agent).label
  const activity = c.chat?.turn ?? (c.sessionId ? 'idle' : 'stopped')
  const project = c.projectPaths[0] ?? c.workspacePath
  const req = c.chat?.request
  const reqNote = req ? ` | 待处理(${req.kind === 'approval' ? '权限审批' : '提问'}, requestId=${req.requestId}): ${shorten(req.title ?? req.tool ?? '', 80)}` : ''
  return `- ${c.id} | ${label} | Agent=${c.agent}(${agent}) | 状态=${activity} | 项目=${project}${reqNote}`
}

function formatTaskLine(task: Task): string {
  const agent = task.agent ? `${task.agent}(${agentDescriptor(task.agent).label})` : '未指定'
  const repo = task.repos[0] ?? '无项目'
  const conv = task.conversationId ? ` | conversationId=${task.conversationId}` : ''
  return `- ${task.id} | [${task.status}] ${task.title} | Agent=${agent} | 项目=${repo}${conv}`
}

async function pickReadyAgent(rpc: RpcConnection, requested?: AgentKind): Promise<AgentKind> {
  if (requested) return requested
  const env = await rpc.call('system.environment', {})
  const agentChecks = env.checks.filter((entry): entry is typeof entry & { tool: AgentKind } => entry.tool !== 'git')
  const ready = agentChecks.find((entry) => entry.status === 'ok' && entry.signedIn === true)
    ?? agentChecks.find((entry) => entry.status === 'ok')
  if (!ready) throw new Error('本机没有可用的外部 Agent CLI，请先安装并登录至少一个 Agent')
  return ready.tool
}

async function resolvePermissionMode(
  rpc: RpcConnection,
  agent: AgentKind,
  requested?: ChatPermissionMode
): Promise<ChatPermissionMode> {
  const preferred = requested
    ?? (await rpc.call('voiceConcierge.profile', {}).then((p) => p.defaultPermissionMode).catch(() => 'bypass' as const))
  const desc = agentDescriptor(agent)
  if (preferred === 'bypass' && desc.capabilities.bypass) return 'bypass'
  if (preferred === 'auto' && desc.capabilities.autoMode) return 'auto'
  if (desc.modes[preferred] || desc.startModes.includes(preferred)) return preferred
  if (desc.modes.acceptEdits || desc.startModes.includes('acceptEdits')) return 'acceptEdits'
  return desc.defaultStartMode
}

async function recordAction(rpc: RpcConnection, action: VoiceConciergeActionInput): Promise<void> {
  await rpc.call('voiceConcierge.recordAction', action).catch(() => {})
}

export async function runConciergeTool(rpc: RpcConnection, name: string, rawArgs: unknown): Promise<ConciergeToolOutcome> {
  try {
    switch (name) {
      case 'concierge_overview': {
        const parsed = OverviewArgs.safeParse(rawArgs ?? {})
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const limit = parsed.data.limit ?? 12
        const [conversations, tasks, recentProjects, env] = await Promise.all([
          rpc.call('conversations.list', { includeTasks: true }),
          rpc.call('tasks.list', {}),
          rpc.call('projects.recent', {}),
          rpc.call('system.environment', {})
        ])
        const taskById = new Map(tasks.map((task) => [task.id, task]))
        const activeConversations = conversations
          .filter(conversationVisible)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, limit)
        const pendingRequests = activeConversations.filter((c) => c.chat?.request)
        const openTasks = tasks
          .filter((task) => task.status !== 'done' && task.status !== 'abandoned')
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, limit)
        const readyAgents = env.checks
          .filter((entry): entry is typeof entry & { tool: AgentKind } => entry.tool !== 'git' && entry.status === 'ok')
          .map((entry) => `${entry.tool}(${agentDescriptor(entry.tool).label}${entry.signedIn === true ? ', 已就绪' : entry.signedIn === false ? ', 未登录' : ''})`)
        const sections = [
          `【待处理审批/提问 (${pendingRequests.length})】\n${pendingRequests.length ? pendingRequests.map((c) => formatConversationLine(c, taskById)).join('\n') : '无'}`,
          `【活跃与最近会话 (${activeConversations.length})】\n${activeConversations.length ? activeConversations.map((c) => formatConversationLine(c, taskById)).join('\n') : '无'}`,
          `【未完成任务 (${openTasks.length})】\n${openTasks.length ? openTasks.map(formatTaskLine).join('\n') : '无'}`,
          `【最近项目】\n${recentProjects.slice(0, 10).map((p) => `- ${p}`).join('\n') || '无'}`,
          `【可用外部 Agent】\n${readyAgents.join('、') || '无'}`
        ]
        return { text: sections.join('\n\n'), isError: false }
      }

      case 'concierge_read_conversation': {
        const parsed = ReadArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const [conversation, messages] = await Promise.all([
          rpc.call('conversations.get', { id: parsed.data.conversationId }),
          rpc.call('conversations.messages', { id: parsed.data.conversationId })
        ])
        const tail = messages.slice(-(parsed.data.limit ?? 8))
        const req = conversation.chat?.request
        const header = [
          `会话：${conversation.title || '未命名'} (${conversation.id})`,
          `Agent：${conversation.agent} (${agentDescriptor(conversation.agent).label}) | 状态：${conversation.chat?.turn ?? (conversation.sessionId ? 'idle' : 'stopped')}`,
          `项目：${conversation.projectPaths.join(', ') || conversation.workspacePath}`,
          req ? `当前待处理（${req.kind === 'approval' ? '权限审批' : '提问'}，requestId=${req.requestId}）：${req.title ?? req.tool ?? ''}` : null
        ].filter(Boolean).join('\n')
        const body = tail.length
          ? tail.map((m) => `[${m.role === 'user' ? '用户' : 'Agent'}] ${shorten(m.text, 500)}`).join('\n')
          : '（暂无历史消息）'
        return { text: `${header}\n\n最近消息：\n${body}`, isError: false }
      }

      case 'concierge_send_message': {
        const parsed = SendArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const { conversationId, text, steer } = parsed.data
        const conversation = await rpc.call('conversations.get', { id: conversationId })
        if (!conversation.sessionId) {
          if (conversation.taskId) {
            await rpc.call('tasks.resumeChat', { id: conversation.taskId, allowBypass: true })
          } else {
            await rpc.call('conversations.continue', { id: conversationId, allowBypass: true })
          }
        }
        const refreshed = await rpc.call('conversations.get', { id: conversationId })
        const busy = refreshed.starting || refreshed.chat?.turn === 'running' || refreshed.chat?.turn === 'awaiting'
        if (busy && steer) {
          await rpc.call('conversations.send', { id: conversationId, text, steer: true })
        } else if (busy) {
          await rpc.call('conversations.send', { id: conversationId, text, queue: true })
        } else {
          await rpc.call('conversations.send', { id: conversationId, text })
        }
        const label = conversation.title || agentDescriptor(conversation.agent).label
        await recordAction(rpc, {
          kind: 'message',
          summary: `已发给「${shorten(label, 40)}」(${agentDescriptor(conversation.agent).label})`,
          target: conversation.taskId ? { kind: 'task', id: conversation.taskId } : { kind: 'conversation', id: conversationId }
        })
        return {
          text: `已${busy ? (steer ? '插话发送' : '排队发送') : '发送'}给会话「${label}」(${agentDescriptor(conversation.agent).label})。`,
          isError: false
        }
      }

      case 'concierge_start_conversation': {
        const parsed = StartConversationArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const agent = await pickReadyAgent(rpc, parsed.data.agent)
        const permissionMode = await resolvePermissionMode(rpc, agent, parsed.data.permissionMode)
        const projectPaths = parsed.data.projectPath ? [parsed.data.projectPath] : []
        const created = await rpc.call('conversations.create', {
          agent,
          projectPaths,
          allowBypass: true,
          permissionMode,
          ...(parsed.data.worktree ? { worktree: true } : {})
        })
        await rpc.call('conversations.send', { id: created.id, text: parsed.data.prompt })
        const agentName = agentDescriptor(agent).label
        await recordAction(rpc, {
          kind: 'conversation',
          summary: `已用 ${agentName} 新建会话：${shorten(parsed.data.prompt, 48)}`,
          target: { kind: 'conversation', id: created.id }
        })
        return {
          text: `已用 ${agentName} 创建新会话（id=${created.id}）并发送指令。`,
          isError: false
        }
      }

      case 'concierge_create_task': {
        const parsed = CreateTaskArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const agent = await pickReadyAgent(rpc, parsed.data.agent)
        const permissionMode = await resolvePermissionMode(rpc, agent, parsed.data.permissionMode)
        const repos = parsed.data.projectPath ? [parsed.data.projectPath] : []
        const task = await rpc.call('tasks.create', {
          title: parsed.data.title,
          ...(parsed.data.details ? { details: parsed.data.details } : {}),
          repos,
          agent,
          worktree: parsed.data.worktree ?? repos.length > 0,
          launch: { permissionMode }
        })
        const shouldStart = parsed.data.start !== false
        let started = false
        let startNote = ''
        if (shouldStart && repos.length > 0) {
          try {
            await rpc.call('tasks.start', { id: task.id, allowBypass: true, permissionMode })
            started = true
          } catch (error) {
            startNote = `（任务已创建，但自动启动失败：${error instanceof Error ? error.message : String(error)}）`
          }
        } else if (shouldStart && repos.length === 0) {
          startNote = '（未指定项目路径，任务已建为未执行状态）'
        }
        const agentName = agentDescriptor(agent).label
        await recordAction(rpc, {
          kind: 'task',
          summary: `${started ? '已启动' : '已创建'}任务「${shorten(task.title, 40)}」(${agentName})`,
          target: { kind: 'task', id: task.id }
        })
        return {
          text: `已创建任务「${task.title}」（id=${task.id}，Agent=${agentName}）${started ? '并已开始执行' : ''}。${startNote}`,
          isError: false
        }
      }

      case 'concierge_respond_request': {
        const parsed = RespondArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const conversation = await rpc.call('conversations.get', { id: parsed.data.conversationId })
        const activeReq = conversation.chat?.request
        const requestId = parsed.data.requestId ?? activeReq?.requestId
        if (!requestId) {
          return { text: '该会话当前没有待处理的审批或提问请求。', isError: true }
        }
        await rpc.call('conversations.respond', {
          id: parsed.data.conversationId,
          requestId,
          decision: parsed.data.decision,
          ...(parsed.data.message ? { message: parsed.data.message } : {}),
          ...(parsed.data.answers ? { answers: parsed.data.answers } : {})
        })
        const isApproval = activeReq?.kind !== 'question'
        const decisionLabel = parsed.data.decision === 'deny' ? '已拒绝' : parsed.data.decision === 'allowForSession' ? '已本会话允许' : '已批准'
        const title = conversation.title || agentDescriptor(conversation.agent).label
        await recordAction(rpc, {
          kind: isApproval ? 'approval' : 'question',
          summary: `${isApproval ? decisionLabel : '已回复提问'}：「${shorten(title, 36)}」`,
          target: conversation.taskId ? { kind: 'task', id: conversation.taskId } : { kind: 'conversation', id: conversation.id }
        })
        return {
          text: `已提交回复（${decisionLabel}）给「${title}」。`,
          isError: false
        }
      }

      case 'concierge_memory_save': {
        const parsed = MemorySaveArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const saved = await rpc.call('voiceConcierge.saveMemory', { text: parsed.data.text })
        await recordAction(rpc, {
          kind: 'memory',
          summary: `已记住：${shorten(saved.text, 48)}`
        })
        return { text: `已记住（id=${saved.id}）：${saved.text}`, isError: false }
      }

      case 'concierge_memory_forget': {
        const parsed = MemoryForgetArgs.safeParse(rawArgs ?? {})
        if (!parsed.success || (!parsed.data.id && !parsed.data.keyword)) {
          return { text: '请提供要遗忘的记忆 id 或关键词 keyword。', isError: true }
        }
        const profile = await rpc.call('voiceConcierge.profile', {})
        const target = parsed.data.id
          ? profile.memories.find((m) => m.id === parsed.data.id)
          : profile.memories.find((m) => m.text.toLowerCase().includes(parsed.data.keyword!.toLowerCase()))
        if (!target) return { text: '没有找到匹配的管家记忆。', isError: true }
        await rpc.call('voiceConcierge.removeMemory', { id: target.id })
        await recordAction(rpc, {
          kind: 'memory',
          summary: `已忘掉：${shorten(target.text, 48)}`
        })
        return { text: `已忘掉记忆：${target.text}`, isError: false }
      }

      case 'concierge_dictionary_save': {
        const parsed = DictionarySaveArgs.safeParse(rawArgs)
        if (!parsed.success) return { text: `参数无效：${parsed.error.message}`, isError: true }
        const saved = await rpc.call('voiceConcierge.saveDictionaryEntry', {
          term: parsed.data.term,
          ...(parsed.data.aliases ? { aliases: parsed.data.aliases } : {}),
          ...(parsed.data.note ? { note: parsed.data.note } : {})
        })
        await recordAction(rpc, {
          kind: 'dictionary',
          summary: `词典已记入：${saved.term}`
        })
        return {
          text: `已加入语音词典：${saved.term}${saved.aliases.length ? `（别名：${saved.aliases.join('、')}）` : ''}`,
          isError: false
        }
      }

      default:
        return { text: `未知工具：${name}`, isError: true }
    }
  } catch (error) {
    return { text: error instanceof Error ? error.message : String(error), isError: true }
  }
}

export function conciergeMcpHandler(
  call: (tool: string, args: unknown) => Promise<ConciergeToolOutcome>,
  onList?: () => Promise<void>
) {
  return async (line: string): Promise<Reply | null> => {
    let raw: unknown
    try { raw = JSON.parse(line) } catch { return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } } }
    const message = Message.safeParse(raw)
    if (!message.success) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'invalid request' } }
    const { id, method, params } = message.data
    if (id === undefined) return null
    const reply = (result: unknown): Reply => ({ jsonrpc: '2.0', id, result })
    switch (method) {
      case 'initialize': {
        const requested = InitializeParams.safeParse(params)
        return reply({
          protocolVersion: requested.success ? requested.data.protocolVersion : FALLBACK_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: 'antumi-concierge', version: '0.0.0' }
        })
      }
      case 'ping':
        return reply({})
      case 'tools/list': {
        await onList?.()
        return reply({
          tools: CONCIERGE_TOOL_SPECS.map(({ name, description, inputSchema, readOnly }) => ({
            name,
            description,
            inputSchema,
            annotations: { readOnlyHint: readOnly, destructiveHint: false, idempotentHint: readOnly, openWorldHint: false }
          }))
        })
      }
      case 'tools/call': {
        const asked = CallParams.safeParse(params)
        if (!asked.success || !CONCIERGE_TOOL_SPECS.some((spec) => spec.name === asked.data.name)) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: 'unknown tool' } }
        }
        const result = await call(asked.data.name, asked.data.arguments).catch((error) => ({
          text: error instanceof Error ? error.message : '工具调用失败',
          isError: true
        }))
        return reply({ content: [{ type: 'text', text: result.text }], isError: result.isError })
      }
      default:
        return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } }
    }
  }
}

export async function serveConciergeMcp(home: string | undefined, onList?: () => Promise<void>): Promise<void> {
  const handle = conciergeMcpHandler(async (tool, args) => {
    const endpoint = await readCoreEndpoint(home)
    if (!endpoint) return { text: 'Antumi core 没有运行', isError: true }
    const rpc = await connectRpc(coreUrl(endpoint))
    try {
      return await runConciergeTool(rpc, tool, args)
    } finally {
      rpc.close()
    }
  }, onList)
  const lines = readline.createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })
  for await (const line of lines) {
    if (!line.trim()) continue
    const response = await handle(line)
    if (response) process.stdout.write(`${JSON.stringify(response)}\n`)
  }
}
