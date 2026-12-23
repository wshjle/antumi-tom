import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import {
  RESERVED_MCP_SERVER_NAME,
  agentDescriptor,
  conversationAlert,
  isHelper,
  plainTeamMentions,
  type ChatPermissionMode,
  type Conversation,
  type Task,
  type VoiceConciergeAction,
  type VoiceConciergeActionInput,
  type VoiceConciergeActivity,
  type VoiceConciergeDictionaryEntry,
  type VoiceConciergeMemory,
  type VoiceConciergeMode,
  type VoiceConciergeProfile,
  type VoiceConciergeState,
  type VoiceConciergeTranscript
} from '@antumi/protocol'
import { createLineDecoder, type DaemonEvent } from '@antumi/protocol/node'
import { readCodexAuth } from './agents/codex/codex-auth'
import { applyActiveAgentProxy } from './agent-proxy'
import type { SessionHost } from './daemon-client'
import type { EnvironmentService } from './environment-check'
import { mcpCommand } from './mcp-command'
import { Rejection } from './rejection'
import { VoiceConciergeStore } from './voice-concierge-store'

const HIDDEN_CODEX_BROWSERS: readonly string[] = ['-c', 'mcp_servers.cua_repl={command="/usr/bin/true",enabled=false}']
const NO_CODEX_MEMORIES: readonly string[] = [
  '-c', 'features.memories=false',
  '-c', 'memories.generate_memories=false',
  '-c', 'memories.use_memories=false'
]

const ANNOUNCE_DEBOUNCE_MS = 1200
const MAX_RECENT_ACTIONS = 10
const SEEN_LIMIT = 400

const DEFAULT_CONCIERGE_PROMPT = [
  '你是 Antumi 的全局实时语音管家，常驻在用户的桌面上（附身在桌宠里），帮用户通过语音统筹管理 Antumi 里的全部会话、任务和外部 Agent（Claude Code、Codex、Gemini、Cursor、OpenCode 等）。',
  '规则：',
  '1. 说话简短自然、口语化、干练直接，通常 1 到 2 句话说完，不要念长代码、路径或 UUID。',
  '2. 用户要查进度、发消息给某个会话、新建会话、建任务或审批时，先调用 concierge_overview 确认准确的会话、项目路径和 Agent，再调用对应工具执行。',
  '3. 收到系统推送的后台事件（某任务完成、报错或有会话等待审批/提问）时，立刻用简短口语告诉用户是哪件事、哪个 Agent、需要做什么。',
  '4. 只有当用户明确口头说出同意、批准、拒绝或回答内容时，才调用 concierge_respond_request 提交审批或回答；拿不准对象时先简短确认一句。',
  '5. 当用户表达长期习惯、默认偏好、项目简称时，主动调用 concierge_memory_save 记住；用户纠正某个专有名词或项目名读音/听写错误时，调用 concierge_dictionary_save 记入语音词典；用户要求忘掉某条偏好时，调用 concierge_memory_forget。',
  '6. 你只负责全局调度与汇报，不直接修改用户代码。'
].join('\n')

const tomlTable = (values: Record<string, string>) =>
  `{${Object.entries(values).map(([key, value]) => `${JSON.stringify(key)}=${JSON.stringify(value)}`).join(',')}}`

const shorten = (text: string, max = 60): string => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

export type VoiceConciergeHooks = {
  changed: (state: VoiceConciergeState) => void
  sdp: (payload: { sdp: string; threadId: string }) => void
  transcript: (payload: { role: 'user' | 'assistant'; delta?: string; text?: string; done: boolean; at: number }) => void
  action: (action: VoiceConciergeAction) => void
  profileChanged?: (profile: VoiceConciergeProfile) => void
}

export type VoiceConciergeDeps = {
  home: string
  sessions: SessionHost
  environment: EnvironmentService
  store?: VoiceConciergeStore
  autoTerms?: () => readonly string[]
  readAuth?: () => ReturnType<typeof readCodexAuth>
  hooks: VoiceConciergeHooks
}

type RpcMsg = {
  id?: unknown
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message?: string }
}

export class VoiceConciergeService {
  private readonly readAuth: () => ReturnType<typeof readCodexAuth>
  private readonly store: VoiceConciergeStore
  private readonly unsubDaemon: () => void
  private sessionId: string | null = null
  private threadId: string | null = null
  private nextRpcId = 1
  private initRpcId: number | null = null
  private threadStartRpcId: number | null = null
  private realtimeStartRpcId: number | null = null
  private pendingOfferSdp: string | null = null
  private pendingInstructions: string | null = null
  private decodeLine: ((chunk: Buffer | string) => void) | null = null

  private statusValue: VoiceConciergeState['status'] = 'off'
  private mode: VoiceConciergeMode = 'continuous'
  private muted = false
  private activity: VoiceConciergeActivity = 'idle'
  private error: string | null = null
  private transcript: VoiceConciergeTranscript | null = null
  private recentActions: VoiceConciergeAction[] = []
  private startedAt: number | null = null
  private available = true
  private unavailableReason: string | null = null

  private readonly prevConversations = new Map<string, Conversation>()
  private readonly prevTasks = new Map<string, Task>()
  private readonly seenEvents = new Set<string>()
  private readonly announceQueue: string[] = []
  private announceTimer: ReturnType<typeof setTimeout> | null = null
  private generation = 0

  constructor(private readonly deps: VoiceConciergeDeps) {
    this.readAuth = deps.readAuth ?? (() => readCodexAuth())
    this.store = deps.store ?? new VoiceConciergeStore(deps.home)
    this.unsubDaemon = deps.sessions.onEvent((event) => this.onDaemonEvent(event))
  }

  profile(): VoiceConciergeProfile {
    return this.store.profile()
  }

  async saveMemory(input: { id?: string; text: string }): Promise<VoiceConciergeMemory> {
    const saved = await this.store.saveMemory(input)
    this.notifyProfileUpdated(`用户更新了管家记忆：${saved.text}`)
    return saved
  }

  async removeMemory(id: string): Promise<void> {
    const removed = await this.store.removeMemory(id)
    if (removed) this.notifyProfileUpdated('用户移除了一条管家记忆，请按最新记忆行事。')
  }

  async clearMemories(): Promise<void> {
    await this.store.clearMemories()
    this.notifyProfileUpdated('用户清空了全部管家记忆。')
  }

  async saveDictionaryEntry(input: { id?: string; term: string; aliases?: readonly string[]; note?: string }): Promise<VoiceConciergeDictionaryEntry> {
    const saved = await this.store.saveDictionaryEntry(input)
    const aliasText = saved.aliases.length ? `（易听成：${saved.aliases.join('、')}）` : ''
    this.notifyProfileUpdated(`语音词典新增/更新词条：${saved.term}${aliasText}${saved.note ? ` — ${saved.note}` : ''}`)
    return saved
  }

  async removeDictionaryEntry(id: string): Promise<void> {
    const removed = await this.store.removeDictionaryEntry(id)
    if (removed) this.deps.hooks.profileChanged?.(this.store.profile())
  }

  async setInstructions(instructions: string, defaultPermissionMode?: ChatPermissionMode): Promise<VoiceConciergeProfile> {
    const next = await this.store.setInstructions(instructions, defaultPermissionMode)
    this.notifyProfileUpdated(next.instructions ? `用户更新了管家补充人设与指令：\n${next.instructions}` : '用户清空了补充人设指令，请恢复默认干练管家风格。')
    return next
  }

  seed(conversations: readonly Conversation[], tasks: readonly Task[]): void {
    this.prevConversations.clear()
    this.prevTasks.clear()
    for (const c of conversations) {
      this.prevConversations.set(c.id, c)
      if (c.chat?.request) {
        this.rememberEvent(`request:${c.id}:${c.chat.request.requestId}:${c.chat.request.open}`)
      }
    }
    for (const t of tasks) this.prevTasks.set(t.id, t)
  }

  async status(): Promise<VoiceConciergeState> {
    await this.refreshAvailability()
    return this.snapshot()
  }

  snapshot(): VoiceConciergeState {
    return {
      available: this.available,
      unavailableReason: this.unavailableReason,
      status: this.statusValue,
      mode: this.mode,
      muted: this.muted,
      activity: this.activity,
      error: this.error,
      threadId: this.threadId,
      transcript: this.transcript,
      lastAction: this.recentActions[0] ?? null,
      recentActions: [...this.recentActions],
      startedAt: this.startedAt
    }
  }

  async start(params: { sdp: string; mode?: VoiceConciergeMode; muted?: boolean; instructions?: string }): Promise<VoiceConciergeState> {
    await this.refreshAvailability()
    if (!this.available) {
      throw new Rejection('voice-concierge-unavailable', this.unavailableReason ?? 'Codex 实时语音不可用')
    }
    await this.teardownSession()

    const gen = ++this.generation
    this.mode = params.mode ?? this.mode
    this.muted = params.muted ?? (this.mode === 'push-to-talk')
    this.statusValue = 'starting'
    this.activity = 'idle'
    this.error = null
    this.transcript = null
    this.threadId = null
    this.pendingOfferSdp = params.sdp
    this.pendingInstructions = params.instructions?.trim() || null
    this.emitChanged()

    const mcp = mcpCommand('--home', this.deps.home, '--tool-set', 'concierge')
    const args = [
      'app-server',
      '-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.command=${JSON.stringify(mcp.command)}`,
      '-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.args=${JSON.stringify(mcp.args)}`,
      ...(mcp.env ? ['-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.env=${tomlTable(mcp.env)}`] : []),
      ...HIDDEN_CODEX_BROWSERS,
      ...NO_CODEX_MEMORIES
    ]

    try {
      const proxy = applyActiveAgentProxy('codex')
      const { sessionId } = await this.deps.sessions.request('spawnPipe', {
        agent: 'codex',
        command: 'codex',
        args,
        cwd: homedir(),
        env: proxy.env,
        ...(proxy.unsetEnv.length ? { unsetEnv: proxy.unsetEnv } : {})
      })
      if (gen !== this.generation) {
        await this.deps.sessions.request('kill', { sessionId }).catch(() => {})
        return this.snapshot()
      }
      this.sessionId = sessionId
      this.decodeLine = createLineDecoder((line) => this.handleCodexLine(gen, line))
      this.initRpcId = this.sendRpc('initialize', {
        clientInfo: { name: 'antumi-concierge', version: '0.1.0' },
        capabilities: { experimentalApi: true }
      })
      return this.snapshot()
    } catch (error) {
      this.statusValue = 'error'
      this.error = error instanceof Error ? error.message : String(error)
      this.pendingOfferSdp = null
      this.emitChanged()
      throw error
    }
  }

  async stop(): Promise<VoiceConciergeState> {
    this.generation++
    await this.teardownSession()
    this.statusValue = 'off'
    this.activity = 'idle'
    this.error = null
    this.startedAt = null
    this.pendingOfferSdp = null
    this.emitChanged()
    return this.snapshot()
  }

  setMuted(muted: boolean): VoiceConciergeState {
    this.muted = muted
    if (muted && this.activity === 'listening') this.activity = 'idle'
    this.emitChanged()
    return this.snapshot()
  }

  setMode(mode: VoiceConciergeMode): VoiceConciergeState {
    this.mode = mode
    if (mode === 'push-to-talk' && !this.muted) {
      this.muted = true
      if (this.activity === 'listening') this.activity = 'idle'
    }
    this.emitChanged()
    return this.snapshot()
  }

  setActivity(activity: VoiceConciergeActivity): void {
    if (this.activity === activity) return
    this.activity = activity
    this.emitChanged()
  }

  sendText(text: string): void {
    if (this.statusValue !== 'active' || !this.threadId || !this.sessionId) {
      throw new Rejection('voice-concierge-not-active', '语音管家未在运行')
    }
    this.sendRpc('thread/realtime/appendText', { threadId: this.threadId, role: 'user', text })
  }

  announce(text: string): void {
    if (this.statusValue !== 'active' || !this.threadId || !this.sessionId) return
    const clean = text.trim()
    if (!clean) return
    this.announceQueue.push(clean)
    if (this.announceTimer) return
    this.announceTimer = setTimeout(() => {
      this.announceTimer = null
      this.flushAnnouncements()
    }, ANNOUNCE_DEBOUNCE_MS)
  }

  recordAction(input: VoiceConciergeActionInput): VoiceConciergeAction {
    const action: VoiceConciergeAction = {
      ...input,
      id: randomUUID(),
      at: Date.now()
    }
    this.recentActions = [action, ...this.recentActions].slice(0, MAX_RECENT_ACTIONS)
    this.deps.hooks.action(action)
    this.emitChanged()
    return action
  }

  conversationChanged(conversation: Conversation, task: Task | null): void {
    const before = this.prevConversations.get(conversation.id)
    this.prevConversations.set(conversation.id, conversation)
    if (conversation.archivedAt != null || isHelper(conversation) || conversation.discussionId != null || conversation.channel != null || conversation.routineId != null || conversation.parentConversationId) {
      return
    }
    if (task && (task.status === 'done' || task.status === 'abandoned')) return

    const label = plainTeamMentions(task ? task.title : conversation.title || '未命名会话')
    const agent = agentDescriptor(conversation.agent).label
    const req = conversation.chat?.request
    const prevReq = before?.chat?.request

    if (req && req.open && (req.requestId !== prevReq?.requestId || !prevReq?.open)) {
      const key = `request:${conversation.id}:${req.requestId}:open`
      if (this.rememberEvent(key)) {
        const detail = shorten(req.title ?? req.tool ?? '', 50)
        if (req.kind === 'approval') {
          this.announce(`${agent} 的「${shorten(label, 30)}」正在等你批准权限${detail ? `：${detail}` : ''}。`)
        } else {
          this.announce(`${agent} 的「${shorten(label, 30)}」向你提了个问题${detail ? `：${detail}` : ''}。`)
        }
      }
    }

    const alert = conversationAlert(before, conversation, () => Boolean(task?.squadId))
    if (alert === 'finished') {
      const key = `turn:${conversation.id}:${conversation.lastTurn?.stageId ?? 's'}:${conversation.lastTurn?.id ?? conversation.updatedAt}`
      if (this.rememberEvent(key)) {
        this.announce(`${agent} 的「${shorten(label, 30)}」刚刚完成了这一轮。`)
      }
    } else if (alert === 'crashed') {
      const key = `crash:${conversation.id}:${conversation.lastExit?.at ?? conversation.updatedAt}`
      if (this.rememberEvent(key)) {
        this.announce(`${agent} 的「${shorten(label, 30)}」意外中断了。`)
      }
    } else if (alert === 'finishedAsking' && !(req && req.open && req.requestId !== prevReq?.requestId)) {
      const key = `ask:${conversation.id}:${conversation.lastTurn?.stageId ?? 's'}:${conversation.lastTurn?.id ?? conversation.updatedAt}`
      if (this.rememberEvent(key)) {
        this.announce(`${agent} 的「${shorten(label, 30)}」有内容需要你回复。`)
      }
    }
  }

  taskChanged(task: Task): void {
    const before = this.prevTasks.get(task.id)
    this.prevTasks.set(task.id, task)
    if (task.squadId && task.status === 'review' && before?.status === 'running') {
      const key = `task-review:${task.id}:${task.updatedAt}`
      if (this.rememberEvent(key)) {
        this.announce(`团队任务「${shorten(task.title, 30)}」已提交待验收。`)
      }
    }
  }

  workFailed(conversationId: string, reason?: string): void {
    const key = `workfail:${conversationId}:${reason ?? ''}:${Math.floor(Date.now() / 5000)}`
    if (!this.rememberEvent(key)) return
    const c = this.prevConversations.get(conversationId)
    if (!c || c.parentConversationId) return
    const label = shorten(plainTeamMentions(c.title || '会话'), 30)
    const agent = agentDescriptor(c.agent).label
    this.announce(`${agent} 的「${label}」执行失败${reason ? `：${shorten(reason, 40)}` : ''}。`)
  }

  async close(): Promise<void> {
    this.unsubDaemon()
    this.generation++
    await this.teardownSession()
  }

  private async refreshAvailability(): Promise<void> {
    const env = this.deps.environment.current()
    const codex = env?.checks.find((entry) => entry.tool === 'codex')
    if (codex && codex.status === 'missing') {
      this.available = false
      this.unavailableReason = '未检测到 Codex CLI，请先安装并登录 Codex（ChatGPT 账号）'
      return
    }
    const auth = await this.readAuth().catch(() => null)
    if (!auth) {
      this.available = false
      this.unavailableReason = '请先登录 Codex（ChatGPT 订阅账号）以启用实时语音管家'
      return
    }
    if (auth.type !== 'chatgpt') {
      this.available = false
      this.unavailableReason = '实时语音管家（WebRTC）当前需要 Codex 使用 ChatGPT 账号登录'
      return
    }
    this.available = true
    this.unavailableReason = null
  }

  private flushAnnouncements(): void {
    if (this.announceQueue.length === 0) return
    const items = this.announceQueue.splice(0, this.announceQueue.length)
    if (this.statusValue !== 'active' || !this.threadId || !this.sessionId) return
    const combined = items.length === 1
      ? `后台更新：${items[0]}`
      : `后台有 ${items.length} 条新动态：${items.join(' ')}`
    this.sendRpc('thread/realtime/appendSpeech', { threadId: this.threadId, text: combined })
  }

  private rememberEvent(key: string): boolean {
    if (this.seenEvents.has(key)) return false
    this.seenEvents.add(key)
    if (this.seenEvents.size > SEEN_LIMIT) {
      const oldest = this.seenEvents.values().next().value
      if (oldest !== undefined) this.seenEvents.delete(oldest)
    }
    return true
  }

  private onDaemonEvent(event: DaemonEvent): void {
    if (!this.sessionId || event.sessionId !== this.sessionId) return
    if (event.event === 'data') {
      this.decodeLine?.(event.data)
    } else if (event.event === 'exit') {
      const wasActive = this.statusValue === 'active' || this.statusValue === 'starting'
      this.sessionId = null
      this.threadId = null
      this.decodeLine = null
      this.pendingOfferSdp = null
      if (wasActive) {
        this.statusValue = event.exitCode === 0 ? 'off' : 'error'
        this.activity = 'idle'
        this.error = event.exitCode === 0 ? null : `语音管家进程已退出（code ${event.exitCode}）`
        this.startedAt = null
        this.emitChanged()
      }
    }
  }

  private handleCodexLine(gen: number, line: string): void {
    if (gen !== this.generation) return
    let msg: RpcMsg
    try { msg = JSON.parse(line) as RpcMsg } catch { return }

    if (msg.id !== undefined && msg.id === this.initRpcId) {
      this.initRpcId = null
      if (msg.error) {
        this.fail(msg.error.message ?? 'Codex 初始化失败')
        return
      }
      this.sendNotification('initialized')
      this.threadStartRpcId = this.sendRpc('thread/start', {
        cwd: homedir(),
        ephemeral: true,
        approvalPolicy: 'never',
        sandbox: 'read-only'
      })
      return
    }

    if (msg.id !== undefined && msg.id === this.threadStartRpcId) {
      this.threadStartRpcId = null
      if (msg.error) {
        this.fail(msg.error.message ?? '创建语音会话失败')
        return
      }
      const thread = msg.result?.thread as { id?: string } | undefined
      const threadId = thread?.id
      if (!threadId || !this.pendingOfferSdp) {
        this.fail('未能获取语音会话 ID 或 SDP')
        return
      }
      this.threadId = threadId
      const sdp = this.pendingOfferSdp
      this.pendingOfferSdp = null
      const prompt = this.buildPrompt()
      this.realtimeStartRpcId = this.sendRpc('thread/realtime/start', {
        threadId,
        outputModality: 'audio',
        version: 'v3',
        transport: { type: 'webrtc', sdp },
        prompt
      })
      return
    }

    if (msg.id !== undefined && msg.id === this.realtimeStartRpcId) {
      this.realtimeStartRpcId = null
      if (msg.error) {
        this.fail(msg.error.message ?? '启动实时语音失败')
      }
      return
    }

    const method = msg.method
    const params = msg.params
    if (!method || !params) return

    if (method === 'thread/realtime/sdp') {
      const sdp = typeof params.sdp === 'string' ? params.sdp : null
      const threadId = typeof params.threadId === 'string' ? params.threadId : this.threadId
      if (sdp && threadId) {
        this.deps.hooks.sdp({ sdp, threadId })
      }
      return
    }

    if (method === 'thread/realtime/started') {
      this.statusValue = 'active'
      this.error = null
      this.startedAt = Date.now()
      this.activity = this.muted ? 'idle' : 'listening'
      this.emitChanged()
      return
    }

    if (method === 'thread/realtime/transcript/delta') {
      const role = params.role === 'user' ? 'user' : 'assistant'
      const delta = typeof params.delta === 'string' ? params.delta : ''
      if (!delta) return
      const now = Date.now()
      const prev = this.transcript
      const text = prev && prev.role === role && !prev.done ? `${prev.text}${delta}` : delta
      this.transcript = { role, text, done: false, at: now }
      this.activity = role === 'assistant' ? 'speaking' : 'listening'
      this.deps.hooks.transcript({ role, delta, text, done: false, at: now })
      this.emitChanged()
      return
    }

    if (method === 'thread/realtime/transcript/done') {
      const role = params.role === 'user' ? 'user' : 'assistant'
      const text = typeof params.text === 'string' ? params.text : ''
      const now = Date.now()
      this.transcript = { role, text, done: true, at: now }
      this.activity = role === 'user' ? 'thinking' : (this.muted ? 'idle' : 'listening')
      this.deps.hooks.transcript({ role, text, done: true, at: now })
      this.emitChanged()
      return
    }

    if (method === 'thread/realtime/error') {
      const message = typeof params.message === 'string' ? params.message : '实时语音出错'
      this.fail(message)
      return
    }

    if (method === 'thread/realtime/closed') {
      const reason = typeof params.reason === 'string' ? params.reason : null
      this.statusValue = reason && reason !== 'client_stopped' && reason !== 'normal' ? 'error' : 'off'
      this.error = this.statusValue === 'error' ? reason : null
      this.activity = 'idle'
      this.startedAt = null
      void this.teardownSession()
      this.emitChanged()
    }
  }

  private fail(message: string): void {
    this.statusValue = 'error'
    this.activity = 'idle'
    this.error = message
    this.startedAt = null
    this.pendingOfferSdp = null
    void this.teardownSession()
    this.emitChanged()
  }

  private sendRpc(method: string, params: Record<string, unknown>): number {
    const id = this.nextRpcId++
    if (this.sessionId) {
      const frame = `${JSON.stringify({ id, method, params })}\n`
      void this.deps.sessions.request('write', { sessionId: this.sessionId, data: frame }).catch(() => {})
    }
    return id
  }

  private sendNotification(method: string, params?: Record<string, unknown>): void {
    if (!this.sessionId) return
    const frame = `${JSON.stringify(params ? { method, params } : { method })}\n`
    void this.deps.sessions.request('write', { sessionId: this.sessionId, data: frame }).catch(() => {})
  }

  private async teardownSession(): Promise<void> {
    if (this.announceTimer) {
      clearTimeout(this.announceTimer)
      this.announceTimer = null
    }
    this.announceQueue.length = 0
    const sid = this.sessionId
    const tid = this.threadId
    this.sessionId = null
    this.threadId = null
    this.decodeLine = null
    this.initRpcId = null
    this.threadStartRpcId = null
    this.realtimeStartRpcId = null
    if (!sid) return
    if (tid) {
      const stopFrame = `${JSON.stringify({ id: this.nextRpcId++, method: 'thread/realtime/stop', params: { threadId: tid } })}\n`
      await this.deps.sessions.request('write', { sessionId: sid, data: stopFrame }).catch(() => {})
    }
    await this.deps.sessions.request('kill', { sessionId: sid }).catch(() => {})
  }

  private emitChanged(): void {
    this.deps.hooks.changed(this.snapshot())
  }

  private notifyProfileUpdated(developerNote: string): void {
    this.deps.hooks.profileChanged?.(this.store.profile())
    if (this.statusValue === 'active' && this.threadId && this.sessionId) {
      this.sendRpc('thread/realtime/appendText', {
        threadId: this.threadId,
        role: 'developer',
        text: developerNote
      })
    }
  }

  private buildPrompt(): string {
    const profile = this.store.profile()
    const sections: string[] = [DEFAULT_CONCIERGE_PROMPT]

    const extraInstructions = [profile.instructions, this.pendingInstructions].filter(Boolean).join('\n')
    if (extraInstructions) {
      sections.push(`【用户人设与习惯要求】\n${extraInstructions}`)
    }

    if (profile.memories.length > 0) {
      const lines = profile.memories.map((m) => `- (${m.id}) ${m.text}`)
      sections.push(`【管家长期记忆】\n${lines.join('\n')}`)
    }

    const customDictLines = profile.dictionary.map((d) => {
      const aliases = d.aliases.length ? `（常见误听/同音：${d.aliases.join('、')}）` : ''
      const note = d.note ? `：${d.note}` : ''
      return `- ${d.term}${aliases}${note}`
    })
    const autoTerms = [...new Set((this.deps.autoTerms?.() ?? []).map((s) => s.trim()).filter(Boolean))].slice(0, 60)
    if (customDictLines.length > 0 || autoTerms.length > 0) {
      const dictParts: string[] = ['【语音词典与术语纠偏】请结合以下专有名词准确理解用户的中英混说语音：']
      if (customDictLines.length > 0) dictParts.push(customDictLines.join('\n'))
      if (autoTerms.length > 0) dictParts.push(`工作区常见项目/智能体/团队名称：${autoTerms.join('、')}`)
      sections.push(dictParts.join('\n'))
    }

    return sections.join('\n\n')
  }
}
