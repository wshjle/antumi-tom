import { execFile } from 'node:child_process'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, watch, type FSWatcher } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { createConnection, type Socket } from 'node:net'
import { homedir } from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { promisify } from 'node:util'
import { z } from 'zod'
import { connectRpc, coreUrl } from '@antumi/protocol'
import { readCoreEndpoint } from '@antumi/protocol/node'

const execFileAsync = promisify(execFile)
const HEX_64 = /^[0-9a-f]{64}$/
const HEX_32 = /^[0-9a-f]{32}$/
const FALLBACK_PROTOCOL_VERSION = '2025-06-18'

export type AuroraControlTier = 'isolated' | 'direct' | 'full'

export interface AuroraDiscoveredFileInstance {
  instance: string
  project: string
  projectName: string
  address: string
  pid?: number
  tier?: AuroraControlTier
  auroraBinary?: string
  updatedAt?: number
}

export interface AuroraLiveInstanceInfo {
  instance: string
  project: string
  projectName: string
  address: string
  pid: number | null
  tier: AuroraControlTier | null
  readOnly: boolean
  actions: string[]
  auroraBinary: string | null
  updatedAt: number | null
}

export interface AuroraGatewayConfigSnapshot {
  enabled: boolean
  tier: AuroraControlTier
  allowPresent: boolean
  allowUiOperate: boolean
  allowAgent: boolean
  allowTools: boolean
  allowCli: boolean
}

export interface AuroraGatewayProbe {
  status: 'connected' | 'gateway-idle' | 'gateway-disabled' | 'not-found'
  controlDir: string
  hasKey: boolean
  config: AuroraGatewayConfigSnapshot | null
  auroraBinary: string | null
  instances: AuroraLiveInstanceInfo[]
  checkedAt: number
}

export interface AuroraV2Event {
  topic: string
  data: Record<string, unknown>
  seq: number
}

/**
 * Resolves Aurora Studio's user-private persistent control directory without hardcoding any machine path.
 * Matches `studioConfigDir() + '/control'` in Aurora Studio across Windows, macOS, and Linux, while
 * respecting `AURORA_CONTROL_DIRECTORY` and `AURORA_STUDIO_CONFIG_DIR` overrides.
 */
export function defaultAuroraControlDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home = homedir()
): string {
  const explicitDir = env.AURORA_CONTROL_DIRECTORY?.trim()
  if (explicitDir) return path.resolve(explicitDir)
  const explicitConfig = env.AURORA_STUDIO_CONFIG_DIR?.trim()
  const configRoot = explicitConfig || (
    platform === 'darwin'
      ? path.join(home, 'Library', 'Application Support', 'Aurora Studio')
      : platform === 'win32'
        ? path.join(env.APPDATA?.trim() || path.join(home, 'AppData', 'Roaming'), 'Aurora Studio')
        : path.join(env.XDG_CONFIG_HOME?.trim() || path.join(home, '.config'), 'aurora-studio')
  )
  return path.join(configRoot, 'control')
}

export function auroraPipeAddress(controlDir: string, instance: string): string {
  return process.platform === 'win32'
    ? `\\\\.\\pipe\\aurora-control-${instance}`
    : path.join(controlDir, `${instance}.sock`)
}

export async function readAuroraControlKey(controlDir: string, env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const envKey = env.AURORA_CONTROL_KEY?.trim()
  if (envKey && HEX_64.test(envKey)) return envKey
  try {
    const fileKey = (await readFile(path.join(controlDir, 'local.key'), 'utf8')).trim()
    return HEX_64.test(fileKey) ? fileKey : null
  } catch {
    return null
  }
}

function isPidAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function parseTier(value: unknown): AuroraControlTier | undefined {
  return value === 'isolated' || value === 'direct' || value === 'full' ? value : undefined
}

async function readJsonFile(file: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

export async function discoverAuroraControlFiles(controlDir: string): Promise<AuroraDiscoveredFileInstance[]> {
  let names: string[]
  try {
    names = await readdir(controlDir)
  } catch {
    return []
  }
  const byId = new Map<string, AuroraDiscoveredFileInstance>()
  for (const name of names) {
    if (!name.endsWith('.meta.json')) continue
    const id = name.slice(0, -'.meta.json'.length)
    if (!HEX_32.test(id)) continue
    const parsed = await readJsonFile(path.join(controlDir, name))
    if (!parsed) continue
    const pid = typeof parsed.pid === 'number' ? parsed.pid : undefined
    if (pid !== undefined && !isPidAlive(pid)) continue
    if (typeof parsed.project !== 'string' || typeof parsed.address !== 'string') continue
    const tier = parseTier(parsed.tier)
    byId.set(id, {
      instance: id,
      project: parsed.project,
      projectName: typeof parsed.projectName === 'string' && parsed.projectName ? parsed.projectName : path.basename(parsed.project),
      address: parsed.address,
      ...(pid !== undefined ? { pid } : {}),
      ...(tier ? { tier } : {}),
      ...(typeof parsed.auroraBinary === 'string' && parsed.auroraBinary ? { auroraBinary: parsed.auroraBinary } : {}),
      ...(typeof parsed.updatedAt === 'number' ? { updatedAt: parsed.updatedAt } : {})
    })
  }
  for (const name of names) {
    if (!name.endsWith('.instance')) continue
    const id = name.slice(0, -'.instance'.length)
    if (!HEX_32.test(id) || byId.has(id)) continue
    byId.set(id, {
      instance: id,
      project: '',
      projectName: '',
      address: auroraPipeAddress(controlDir, id)
    })
  }
  return [...byId.values()].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}

interface PendingReq {
  resolve: (value: { ok: boolean; result?: Record<string, unknown>; error?: string }) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * Authenticated persistent multiplexed v2 client for Aurora Studio's local control IPC.
 * Reuses a single named pipe / Unix socket for ~5ms calls and real-time event streaming.
 */
export class AuroraControlV2Connection {
  readonly instance: string
  readonly address: string
  private readonly key: Buffer
  private readonly socket: Socket
  private readonly pending = new Map<string, PendingReq>()
  private readonly eventListeners = new Set<(event: AuroraV2Event) => void>()
  private readonly closeListeners = new Set<() => void>()
  private context = ''
  private pendingBuf = ''
  private clientSeq = 0
  private lastServerSeq = 0
  private nextReqId = 1
  private closed = false
  private readyResolve?: () => void
  private readyReject?: (error: Error) => void
  private readonly ready: Promise<void>
  private connectionBinding = ''

  private constructor(instance: string, address: string, keyHex: string, clientNonce: string, handshakeTimeoutMs: number) {
    this.instance = instance
    this.address = address
    this.key = Buffer.from(keyHex, 'hex')
    this.ready = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve
      this.readyReject = reject
    })
    const handshakeTimer = setTimeout(() => {
      this.failAll(new Error('Aurora control v2 handshake timed out'))
    }, handshakeTimeoutMs)
    handshakeTimer.unref?.()

    const socket = createConnection(address)
    this.socket = socket
    socket.setEncoding('utf8')
    socket.on('connect', () => {
      socket.write(`v2 ${clientNonce}\n`)
    })
    socket.on('data', (chunk: string) => {
      this.pendingBuf += chunk
      while (!this.closed && this.pendingBuf.includes('\n')) {
        const nl = this.pendingBuf.indexOf('\n')
        const line = this.pendingBuf.slice(0, nl)
        this.pendingBuf = this.pendingBuf.slice(nl + 1)
        if (!this.context) {
          clearTimeout(handshakeTimer)
          const space = line.indexOf(' ')
          const serverNonce = space > 0 ? line.slice(0, space) : ''
          const proof = space > 0 ? line.slice(space + 1) : ''
          if (!HEX_64.test(serverNonce) || !HEX_64.test(proof)) {
            this.failAll(new Error('Invalid Aurora control v2 hello'))
            return
          }
          this.context = `aurora-control-v2:${instance}:${clientNonce}:${serverNonce}`
          const expected = this.mac('hello', '')
          if (!timingSafeEqual(Buffer.from(proof, 'hex'), Buffer.from(expected, 'hex'))) {
            this.failAll(new Error('Aurora control v2 hello HMAC mismatch'))
            return
          }
          this.readyResolve?.()
          continue
        }
        this.handleFrame(line)
      }
    })
    socket.on('error', (err) => {
      clearTimeout(handshakeTimer)
      this.failAll(err instanceof Error ? err : new Error(String(err)))
    })
    socket.on('close', () => {
      clearTimeout(handshakeTimer)
      this.failAll(new Error('Aurora control v2 connection closed'))
    })
  }

  static async open(instance: string, address: string, keyHex: string, handshakeTimeoutMs = 4000): Promise<AuroraControlV2Connection> {
    if (!HEX_32.test(instance) || !HEX_64.test(keyHex)) throw new Error('Invalid Aurora instance or key')
    const clientNonce = randomBytes(32).toString('hex')
    const conn = new AuroraControlV2Connection(instance, address, keyHex, clientNonce, handshakeTimeoutMs)
    await conn.ready
    return conn
  }

  get alive(): boolean {
    return !this.closed && !this.socket.destroyed
  }

  async probe(timeoutMs = 2000): Promise<{ instance: string; project: string; tier?: AuroraControlTier; readOnly?: boolean }> {
    const res = await this.call('instances.list', '', '', timeoutMs)
    if (!res.ok || !res.result) throw new Error(res.error ?? 'UNAVAILABLE')
    return res.result as { instance: string; project: string; tier?: AuroraControlTier; readOnly?: boolean }
  }

  async bindProject(project: string, timeoutMs = 4000): Promise<{ project: string; connection: string; tier?: AuroraControlTier; readOnly?: boolean }> {
    const res = await this.call('connect', project, '', timeoutMs)
    if (!res.ok || typeof res.result?.connection !== 'string') {
      throw new Error(`Aurora refused project bind (${res.error ?? 'DENIED'})`)
    }
    this.connectionBinding = res.result.connection
    return res.result as { project: string; connection: string; tier?: AuroraControlTier; readOnly?: boolean }
  }

  call(
    action: string,
    argument: string,
    binding = this.connectionBinding,
    timeoutMs = 15_000
  ): Promise<{ ok: boolean; result?: Record<string, unknown>; error?: string }> {
    return this.sendFrame(
      'req',
      {
        payload: {
          version: 1,
          action,
          argument,
          desktop: 'project',
          connection: action === 'instances.list' || action === 'connect' ? '' : binding
        }
      },
      timeoutMs
    )
  }

  subscribe(topics?: string[]): Promise<{ ok: boolean; result?: Record<string, unknown>; error?: string }> {
    return this.sendFrame('subscribe', topics ? { topics } : {}, 5000)
  }

  onEvent(listener: (event: AuroraV2Event) => void): () => void {
    this.eventListeners.add(listener)
    return () => { this.eventListeners.delete(listener) }
  }

  onClose(listener: () => void): () => void {
    this.closeListeners.add(listener)
    return () => { this.closeListeners.delete(listener) }
  }

  close(): void {
    this.failAll(new Error('Aurora control v2 closed by client'))
  }

  private mac(phase: string, body: string): string {
    return createHmac('sha256', this.key).update(`${this.context}:${phase}:${body}`).digest('hex')
  }

  private sendFrame(
    type: 'req' | 'subscribe' | 'unsubscribe' | 'ping',
    extra: Record<string, unknown>,
    timeoutMs: number
  ): Promise<{ ok: boolean; result?: Record<string, unknown>; error?: string }> {
    if (!this.alive) return Promise.reject(new Error('Aurora control v2 connection is closed'))
    const id = `r${this.nextReqId++}`
    const seq = ++this.clientSeq
    const body = JSON.stringify({ seq, id, type, ...extra })
    const tag = this.mac('req', body)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Aurora control v2 ${type} timed out after ${timeoutMs}ms`))
      }, timeoutMs)
      timer.unref?.()
      this.pending.set(id, { resolve, reject, timer })
      this.socket.write(`${tag} ${body}\n`, (err) => {
        if (err) {
          const entry = this.pending.get(id)
          if (entry) {
            clearTimeout(entry.timer)
            this.pending.delete(id)
            entry.reject(err)
          }
        }
      })
    })
  }

  private handleFrame(line: string): void {
    const tag = line.slice(0, 64)
    const body = line.slice(65)
    if (line[64] !== ' ' || !HEX_64.test(tag)) {
      this.failAll(new Error('Malformed Aurora control v2 frame'))
      return
    }
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(body) as Record<string, unknown>
    } catch {
      this.failAll(new Error('Invalid Aurora control v2 JSON'))
      return
    }
    const phase = parsed.type === 'event' ? 'evt' : 'res'
    const expected = this.mac(phase, body)
    if (!timingSafeEqual(Buffer.from(tag, 'hex'), Buffer.from(expected, 'hex'))) {
      this.failAll(new Error('Aurora control v2 HMAC mismatch'))
      return
    }
    const seq = parsed.seq
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq <= this.lastServerSeq) {
      this.failAll(new Error('Aurora control v2 sequence replay'))
      return
    }
    this.lastServerSeq = seq

    if (parsed.type === 'event') {
      const topic = typeof parsed.topic === 'string' ? parsed.topic : ''
      const data = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? (parsed.data as Record<string, unknown>)
        : {}
      for (const listener of this.eventListeners) {
        try { listener({ topic, data, seq }) } catch { /* isolate listener */ }
      }
      return
    }

    const reqId = typeof parsed.id === 'string' ? parsed.id : ''
    const waiter = this.pending.get(reqId)
    if (!waiter) return
    this.pending.delete(reqId)
    clearTimeout(waiter.timer)
    if (parsed.ok === true) {
      waiter.resolve({ ok: true, result: (parsed.result ?? {}) as Record<string, unknown> })
    } else {
      waiter.resolve({ ok: false, error: typeof parsed.error === 'string' ? parsed.error : 'DENIED' })
    }
  }

  private failAll(error: Error): void {
    if (this.closed) return
    this.closed = true
    this.readyReject?.(error)
    for (const [id, waiter] of this.pending) {
      clearTimeout(waiter.timer)
      waiter.reject(error)
      this.pending.delete(id)
    }
    try { this.socket.destroy() } catch { /* ignore */ }
    for (const listener of this.closeListeners) {
      try { listener() } catch { /* ignore */ }
    }
  }
}

/**
 * Inspects Aurora Studio's local persistent control directory, verifies live instances via
 * authenticated v2 handshake, and returns non-secret connection status.
 */
export async function inspectAuroraGateway(controlDir = defaultAuroraControlDir()): Promise<AuroraGatewayProbe> {
  const checkedAt = Date.now()
  const [configRaw, gatewayRaw, key, candidates] = await Promise.all([
    readJsonFile(path.join(controlDir, 'config.json')),
    readJsonFile(path.join(controlDir, 'gateway.json')),
    readAuroraControlKey(controlDir),
    discoverAuroraControlFiles(controlDir)
  ])

  const src = gatewayRaw ?? configRaw
  const config: AuroraGatewayConfigSnapshot | null = src
    ? {
        enabled: src.enabled === true,
        tier: parseTier(src.tier) ?? 'direct',
        allowPresent: src.allowPresent !== false,
        allowUiOperate: src.allowUiOperate !== false,
        allowAgent: src.allowAgent !== false,
        allowTools: src.allowTools !== false,
        allowCli: src.allowCli !== false
      }
    : null

  let auroraBinary: string | null =
    (typeof gatewayRaw?.auroraBinary === 'string' && gatewayRaw.auroraBinary)
      ? gatewayRaw.auroraBinary
      : (process.env.AURORA_CLI?.trim() || null)

  const instances: AuroraLiveInstanceInfo[] = []
  if (key && candidates.length > 0) {
    await Promise.all(candidates.map(async (item) => {
      let conn: AuroraControlV2Connection | null = null
      try {
        conn = await AuroraControlV2Connection.open(item.instance, item.address, key, 1500)
        const probed = await conn.probe(1500)
        const project = probed.project || item.project
        if (!project) return
        const bound = await conn.bindProject(project, 1500)
        const caps = await conn.call('capabilities.list', '', undefined, 1500).catch(() => ({ ok: false, result: undefined as Record<string, unknown> | undefined }))
        const actions = caps.ok && Array.isArray(caps.result?.actions)
          ? caps.result.actions.filter((a): a is string => typeof a === 'string')
          : []
        if (!auroraBinary && item.auroraBinary) auroraBinary = item.auroraBinary
        instances.push({
          instance: item.instance,
          project: bound.project,
          projectName: item.projectName || path.basename(bound.project),
          address: item.address,
          pid: item.pid ?? null,
          tier: bound.tier ?? item.tier ?? config?.tier ?? null,
          readOnly: bound.readOnly !== false,
          actions,
          auroraBinary: item.auroraBinary ?? auroraBinary,
          updatedAt: item.updatedAt ?? null
        })
      } catch {
        // Stale or unreachable pipe: skip without throwing.
      } finally {
        conn?.close()
      }
    }))
  }

  instances.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

  const status: AuroraGatewayProbe['status'] =
    instances.length > 0
      ? 'connected'
      : config && !config.enabled
        ? 'gateway-disabled'
        : key && (!config || config.enabled)
          ? 'gateway-idle'
          : 'not-found'

  return {
    status,
    controlDir,
    hasKey: Boolean(key),
    config,
    auroraBinary,
    instances,
    checkedAt
  }
}

// —— Built-in stdio MCP server (`antumi mcp --tool-set aurora`) —————————————————————————————

const OFFLINE_ALLOWED = new Set([
  'info',
  'project check',
  'project sync',
  'project graph',
  'project load',
  'project collect',
  'asset inspect',
  'test run',
  'animation replay',
  'lighting status',
  'lighting plan',
  'unreal manifest check'
])

const targetFields = {
  instance: z.string().regex(/^[a-f0-9]{32}$/).optional().describe('可选：指定 Aurora Studio 实例 ID（单实例时可省略）'),
  project: z.string().min(1).max(1024).optional().describe('可选：按项目名或路径匹配 Aurora Studio 实例')
}

const TOOL_SCHEMAS = {
  aurora_overview: z.strictObject({ ...targetFields }),
  aurora_find: z.strictObject({
    ...targetFields,
    query: z.string().min(1).max(256).describe('按资源名、场景名、技能名或关键词搜索')
  }),
  aurora_window_control: z.strictObject({
    ...targetFields,
    mode: z.enum(['list', 'prepare', 'present', 'layout', 'snapshot', 'release']),
    path: z.string().min(1).max(1024).optional(),
    opener: z.string().min(1).max(128).optional(),
    document: z.string().regex(/^[a-f0-9]{32}$/).optional(),
    layout: z.strictObject({
      display: z.string().optional(),
      mode: z.enum(['auto', 'columns', 'rows', 'grid']).optional(),
      targets: z.array(z.record(z.string(), z.unknown())).min(1).max(16)
    }).optional()
  }),
  aurora_tool_search: z.strictObject({
    ...targetFields,
    query: z.string().max(128).optional(),
    server: z.string().min(1).max(64).optional(),
    includeSchema: z.boolean().optional()
  }),
  aurora_tool_invoke: z.strictObject({
    ...targetFields,
    name: z.string().min(1).max(128),
    args: z.record(z.string(), z.unknown()).optional(),
    desktop: z.string().min(1).max(64).optional(),
    async: z.boolean().optional(),
    confirm: z.boolean().optional()
  }),
  aurora_cli_run: z.strictObject({
    command: z.string().min(1).max(64),
    args: z.array(z.string().max(1024)).max(32).optional(),
    workspace: z.string().min(1).max(1024).optional()
  }),
  aurora_job_control: z.strictObject({
    ...targetFields,
    action: z.enum(['list', 'status', 'cancel']),
    jobId: z.string().min(16).max(64).optional()
  }),
  aurora_agent_create_task: z.strictObject({
    ...targetFields,
    prompt: z.string().min(1).max(16000),
    title: z.string().min(1).max(80).optional(),
    scope: z.enum(['desktop', 'window']).optional(),
    attachments: z.array(z.string().min(1).max(512)).max(16).optional(),
    planMode: z.boolean().optional()
  }),
  aurora_agent_list: z.strictObject({ ...targetFields }),
  aurora_agent_read: z.strictObject({
    ...targetFields,
    sessionId: z.string().min(1).max(64),
    limit: z.number().int().min(1).max(40).optional()
  }),
  aurora_agent_send: z.strictObject({
    ...targetFields,
    sessionId: z.string().min(1).max(64),
    prompt: z.string().min(1).max(16000),
    attachments: z.array(z.string().min(1).max(512)).max(16).optional(),
    planMode: z.boolean().optional()
  }),
  aurora_agent_decide: z.strictObject({
    ...targetFields,
    proposalId: z.string().min(1).max(64),
    accept: z.boolean()
  }),
  aurora_agent_cancel: z.strictObject({
    ...targetFields,
    sessionId: z.string().min(1).max(64).optional(),
    turnId: z.string().min(1).max(64).optional()
  }),
  aurora_agent_merge: z.strictObject({
    ...targetFields,
    sessionId: z.string().min(1).max(64),
    action: z.enum(['status', 'diff', 'merge', 'discard']),
    path: z.string().min(1).max(1024).optional(),
    paths: z.array(z.string().min(1).max(1024)).max(128).optional(),
    confirm: z.boolean().optional()
  })
} as const

type AuroraToolName = keyof typeof TOOL_SCHEMAS

function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema, { target: 'draft-7' }) as Record<string, unknown>
  delete raw.$schema
  return raw
}

export const AURORA_BRIDGE_TOOL_SPECS = [
  { name: 'aurora_overview', title: '查看 Aurora 全局态势', description: '自动发现本机正在运行的 Aurora Studio 实例，返回当前项目、权限档位、打开的窗口、活跃 AI Agent 任务、待审批提案和运行中的异步任务。', readOnly: true },
  { name: 'aurora_find', title: '查找项目资源', description: '按名称模糊查找 Aurora 项目中的场景、技能、模型、UI、脚本等文件。', readOnly: true },
  { name: 'aurora_window_control', title: '前后台窗口与文档控制', description: '查询窗口列表（list）、后台准备文档不抢焦点（prepare）、显式呼到前台（present）或分屏/四宫格排布（layout）。', readOnly: false },
  { name: 'aurora_tool_search', title: '搜索 Aurora 引擎领域工具', description: '检索当前 Studio 已加载拓展包提供的领域工具（场景、UI、战斗、动画、粒子、材质、地形、音频、构建、Console 等）及其参数。', readOnly: true },
  { name: 'aurora_tool_invoke', title: '调用 Aurora 引擎领域工具', description: '按当前授权档位调用 Studio 已启用的领域工具；耗时进程工具会自动转入异步后台任务并返回 jobId。', readOnly: false },
  { name: 'aurora_cli_run', title: '运行离线 Aurora 引擎 CLI', description: '直接运行 aurora CLI 只读/校验子命令（project check、asset inspect、test run、animation replay、lighting status 等）。', readOnly: true },
  { name: 'aurora_job_control', title: '管理异步后台任务', description: '列出、查询或取消正在运行的异步构建、烘焙或长耗时工具任务。', readOnly: false },
  { name: 'aurora_agent_create_task', title: '创建 Aurora AI Agent 任务', description: '在 Aurora Studio 中直接新建并启动一个独立 AI 会话桌面任务（隔离副本 SessionCopy，侧边栏实时显示页签与气泡，不打断前台）。', readOnly: false },
  { name: 'aurora_agent_list', title: '列出 Aurora AI Agent 任务', description: '查看 Aurora Studio 内所有运行中与最近的 AI Agent 会话、待审批提案和未合入副本改动数。', readOnly: true },
  { name: 'aurora_agent_read', title: '读取 Aurora AI Agent 进展', description: '读取指定 AI 会话的状态、待审批提案详情、隔离副本状态和最近消息。', readOnly: true },
  { name: 'aurora_agent_send', title: '给 Aurora AI Agent 追发指令', description: '向已存在的 Aurora AI 会话发送新的补充要求或纠偏指令。', readOnly: false },
  { name: 'aurora_agent_decide', title: '审批 Aurora AI 修改提案', description: '批准或拒绝指定 AI 会话等待确认的提案。仅在用户口头明确同意或拒绝后调用。', readOnly: false },
  { name: 'aurora_agent_cancel', title: '中止 Aurora AI Agent 任务', description: '立即停止正在运行的 Aurora AI 会话回合。', readOnly: false },
  { name: 'aurora_agent_merge', title: '查看或合入 AI 副本改动', description: '查看独立 AI 会话桌面的文件副本状态/差异，或在用户明确同意后合入主工程或放弃改动。', readOnly: false }
].map((spec) => ({
  ...spec,
  inputSchema: toJsonSchema(TOOL_SCHEMAS[spec.name as AuroraToolName])
}))

const AURORA_MCP_INSTRUCTIONS =
  'Aurora Studio 自动发现长连接桥接（零手动配置，自动跟踪新启动或切换项目的本机 Aurora Studio 实例）。' +
  '查项目、查窗口、找资源、切前台/排布或改单个参数请直接调用对应工具；复杂多步任务请用 aurora_agent_create_task 在 Aurora 侧边栏新建独立 AI 会话桌面；' +
  '涉及审批提案、合入副本或删除前必须获得用户明确口头确认。'

function formatAnnouncement(projectName: string, event: AuroraV2Event): string | null {
  const d = event.data
  const title = typeof d.title === 'string' && d.title ? d.title : 'AI 任务'
  switch (event.topic) {
    case 'agent.proposal':
      return `Aurora（${projectName}）的「${title}」正在等你确认修改提案：${typeof d.summary === 'string' ? d.summary : d.name ?? ''}。`
    case 'agent.done': {
      const changes = typeof d.changesCount === 'number' && d.changesCount > 0 ? `，改了 ${d.changesCount} 个文件` : ''
      const summary = typeof d.summary === 'string' && d.summary ? `：${d.summary.slice(0, 120)}` : ''
      return `Aurora（${projectName}）的「${title}」已经完成了${changes}${summary}`
    }
    case 'agent.error':
      return `Aurora（${projectName}）的「${title}」出错了：${typeof d.message === 'string' ? d.message.slice(0, 120) : '未知错误'}。`
    case 'job.succeeded': {
      const job = (d.job ?? {}) as Record<string, unknown>
      return `Aurora（${projectName}）的后台任务「${typeof job.title === 'string' ? job.title : job.kind ?? '任务'}」已完成。`
    }
    case 'job.failed': {
      const job = (d.job ?? {}) as Record<string, unknown>
      return `Aurora（${projectName}）的后台任务「${typeof job.title === 'string' ? job.title : job.kind ?? '任务'}」失败了：${typeof job.error === 'string' ? job.error.slice(0, 120) : ''}。`
    }
    default:
      return null
  }
}

interface LiveSlot {
  instance: string
  project: string
  projectName: string
  address: string
  tier?: AuroraControlTier
  auroraBinary?: string
  conn: AuroraControlV2Connection
}

export interface AuroraBridgeToolsOptions {
  controlDir?: string
  onNotify?: (method: string, params: Record<string, unknown>) => void
  onAnnounce?: (text: string) => void
  watchDir?: boolean
}

export function createAuroraBridgeTools(options: AuroraBridgeToolsOptions = {}) {
  const controlDir = options.controlDir ? path.resolve(options.controlDir) : defaultAuroraControlDir()
  const pool = new Map<string, LiveSlot>()
  let watcher: FSWatcher | null = null
  let rescanTimer: ReturnType<typeof setInterval> | null = null
  const extraCleanups: Array<() => void> = []

  const attachSlot = async (item: AuroraDiscoveredFileInstance): Promise<LiveSlot | null> => {
    const existing = pool.get(item.instance)
    if (existing && existing.conn.alive) return existing
    pool.delete(item.instance)
    const key = await readAuroraControlKey(controlDir)
    if (!key) return null
    try {
      const conn = await AuroraControlV2Connection.open(item.instance, item.address, key)
      const probed = item.project ? { project: item.project } : await conn.probe()
      const project = probed.project || item.project
      if (!project) {
        conn.close()
        return null
      }
      const bound = await conn.bindProject(project)
      const projectName = item.projectName || path.basename(bound.project)
      const slot: LiveSlot = {
        instance: item.instance,
        project: bound.project,
        projectName,
        address: item.address,
        ...(bound.tier ? { tier: bound.tier } : item.tier ? { tier: item.tier } : {}),
        ...(item.auroraBinary ? { auroraBinary: item.auroraBinary } : {}),
        conn
      }
      pool.set(item.instance, slot)
      conn.onClose(() => {
        if (pool.get(item.instance) === slot) pool.delete(item.instance)
      })
      conn.onEvent((event) => {
        const announce = formatAnnouncement(slot.projectName, event)
        if (announce) options.onAnnounce?.(announce)
        options.onNotify?.('notifications/message', {
          level: event.topic.endsWith('error') || event.topic.endsWith('failed') ? 'warning' : 'info',
          logger: 'aurora-bridge',
          data: {
            source: 'aurora',
            instance: slot.instance,
            project: slot.project,
            projectName: slot.projectName,
            topic: event.topic,
            ...(announce ? { announce } : {}),
            payload: event.data
          }
        })
      })
      await conn.subscribe().catch(() => {})
      return slot
    } catch {
      return null
    }
  }

  const syncInstances = async (): Promise<LiveSlot[]> => {
    const discovered = await discoverAuroraControlFiles(controlDir)
    const seen = new Set(discovered.map((d) => d.instance))
    for (const [id, slot] of pool) {
      if (!seen.has(id) || !slot.conn.alive) {
        slot.conn.close()
        pool.delete(id)
      }
    }
    const slots: LiveSlot[] = []
    for (const item of discovered) {
      const slot = await attachSlot(item)
      if (slot) slots.push(slot)
    }
    return slots
  }

  if (options.watchDir) {
    let parentWatcher: FSWatcher | null = null
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSync = () => {
      if (debounceTimer) return
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        tryWatch()
        void syncInstances()
      }, 150)
      debounceTimer.unref?.()
    }
    const tryWatch = () => {
      if (!watcher && existsSync(controlDir)) {
        try {
          watcher = watch(controlDir, () => scheduleSync())
          watcher.on('error', () => {
            watcher?.close()
            watcher = null
          })
        } catch {
          watcher = null
        }
      }
      const parentDir = path.dirname(controlDir)
      if (!watcher && !parentWatcher && parentDir !== controlDir && existsSync(parentDir)) {
        try {
          parentWatcher = watch(parentDir, () => scheduleSync())
          parentWatcher.on('error', () => {
            parentWatcher?.close()
            parentWatcher = null
          })
        } catch {
          parentWatcher = null
        }
      }
      if (watcher && parentWatcher) {
        parentWatcher.close()
        parentWatcher = null
      }
    }
    tryWatch()
    void syncInstances()
    rescanTimer = setInterval(() => {
      tryWatch()
      void syncInstances()
    }, 5000)
    rescanTimer.unref?.()
    const prevClose = () => {
      if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null }
      parentWatcher?.close()
      parentWatcher = null
    }
    extraCleanups.push(prevClose)
  }

  const resolveSlot = async (target: { instance?: string; project?: string }): Promise<LiveSlot> => {
    const slots = await syncInstances()
    if (slots.length === 0) {
      throw new Error(
        `未检测到已开启本机控制网关的 Aurora Studio（检查目录：${controlDir}）。请启动 Aurora Studio 并在「插件市场 → 连接器」开启「常驻本机控制网关」。`
      )
    }
    if (target.instance) {
      const exact = slots.find((s) => s.instance === target.instance)
      if (!exact) throw new Error(`未找到 Aurora 实例 ${target.instance}`)
      return exact
    }
    if (target.project) {
      const q = target.project.toLowerCase()
      const matched = slots.filter(
        (s) => s.project.toLowerCase() === q || s.projectName.toLowerCase() === q || s.project.toLowerCase().includes(q)
      )
      if (matched.length === 1) return matched[0]!
      if (matched.length > 1) {
        throw new Error(`匹配到多个 Aurora 项目，请指定 instance：${matched.map((s) => `${s.projectName}(${s.instance})`).join('、')}`)
      }
      throw new Error(`未找到匹配「${target.project}」的 Aurora 项目`)
    }
    if (slots.length === 1) return slots[0]!
    throw new Error(`当前有 ${slots.length} 个 Aurora 项目，请指定 project 或 instance：${slots.map((s) => `${s.projectName}(${s.instance})`).join('、')}`)
  }

  const invokeControl = async (
    slot: LiveSlot,
    action: string,
    argument: string
  ): Promise<{ ok: boolean; text: string; structured: Record<string, unknown> }> => {
    const reply = await slot.conn.call(action, argument)
    const structured: Record<string, unknown> = reply.ok
      ? { instance: slot.instance, project: slot.project, ...(reply.result ?? {}) }
      : { instance: slot.instance, project: slot.project, error: reply.error ?? 'DENIED' }
    return { ok: reply.ok, text: JSON.stringify(structured), structured }
  }

  const resolveAuroraCli = async (slots: readonly LiveSlot[]): Promise<string> => {
    for (const slot of slots) {
      if (slot.auroraBinary && existsSync(slot.auroraBinary)) return slot.auroraBinary
    }
    const gateway = await readJsonFile(path.join(controlDir, 'gateway.json'))
    if (typeof gateway?.auroraBinary === 'string' && existsSync(gateway.auroraBinary)) {
      return gateway.auroraBinary
    }
    const envBin = process.env.AURORA_CLI?.trim()
    if (envBin && existsSync(envBin)) return envBin
    return process.platform === 'win32' ? 'aurora.exe' : 'aurora'
  }

  return {
    controlDir,
    list: () => AURORA_BRIDGE_TOOL_SPECS,
    close() {
      if (rescanTimer) { clearInterval(rescanTimer); rescanTimer = null }
      watcher?.close()
      watcher = null
      for (const fn of extraCleanups) fn()
      extraCleanups.length = 0
      for (const slot of pool.values()) slot.conn.close()
      pool.clear()
    },
    async call(name: string, rawArgs: unknown): Promise<{ ok: boolean; text: string; structured: Record<string, unknown> }> {
      if (!(name in TOOL_SCHEMAS)) {
        return { ok: false, text: `未知 Aurora 工具：${name}`, structured: { error: `Unknown tool: ${name}` } }
      }
      const tool = name as AuroraToolName
      try {
        switch (tool) {
          case 'aurora_overview': {
            const args = TOOL_SCHEMAS.aurora_overview.parse(rawArgs ?? {})
            const slots = await syncInstances()
            const filtered = args.instance
              ? slots.filter((s) => s.instance === args.instance)
              : args.project
                ? slots.filter((s) => s.project.toLowerCase().includes(args.project!.toLowerCase()))
                : slots
            const fallback = { ok: false, result: undefined as Record<string, unknown> | undefined }
            const instances = await Promise.all(filtered.map(async (slot) => {
              const [caps, wins, agents, jobs] = await Promise.all([
                slot.conn.call('capabilities.list', '').catch(() => fallback),
                slot.conn.call('windows.list', '').catch(() => fallback),
                slot.conn.call('agent.list', '').catch(() => fallback),
                slot.conn.call('jobs.list', '').catch(() => fallback)
              ])
              return {
                instance: slot.instance,
                project: slot.project,
                projectName: slot.projectName,
                tier: slot.tier ?? 'isolated',
                actions: caps.ok ? (caps.result?.actions ?? []) : [],
                windows: wins.ok ? (wins.result?.windows ?? []) : [],
                tasks: agents.ok ? (agents.result?.tasks ?? []) : [],
                jobs: jobs.ok ? (jobs.result?.jobs ?? []) : []
              }
            }))
            const structured = { controlDir, connectedCount: instances.length, instances }
            return { ok: true, text: JSON.stringify(structured), structured }
          }
          case 'aurora_find': {
            const args = TOOL_SCHEMAS.aurora_find.parse(rawArgs)
            const slot = await resolveSlot(args)
            return invokeControl(slot, 'find', args.query)
          }
          case 'aurora_window_control': {
            const args = TOOL_SCHEMAS.aurora_window_control.parse(rawArgs)
            const slot = await resolveSlot(args)
            if (args.mode === 'list') return invokeControl(slot, 'windows.list', '')
            if (args.mode === 'snapshot') {
              if (!args.document) throw new Error('snapshot 需要 document 句柄')
              return invokeControl(slot, 'snapshot', args.document)
            }
            if (args.mode === 'release') {
              if (!args.document) throw new Error('release 需要 document 句柄')
              return invokeControl(slot, 'release', args.document)
            }
            if (args.mode === 'prepare') {
              if (!args.path || !args.opener) throw new Error('prepare 需要 path 和 opener')
              return invokeControl(slot, 'prepare', JSON.stringify({ path: args.path, opener: args.opener }))
            }
            if (args.mode === 'present') {
              const payload = args.document
                ? { document: args.document }
                : args.path && args.opener
                  ? { path: args.path, opener: args.opener }
                  : null
              if (!payload) throw new Error('present 需要 document，或同时提供 path 和 opener')
              return invokeControl(slot, 'present', JSON.stringify(payload))
            }
            if (!args.layout) throw new Error('layout 需要 layout 参数对象')
            return invokeControl(slot, 'layout', JSON.stringify(args.layout))
          }
          case 'aurora_tool_search': {
            const args = TOOL_SCHEMAS.aurora_tool_search.parse(rawArgs ?? {})
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'tools.search', JSON.stringify(payload))
          }
          case 'aurora_tool_invoke': {
            const args = TOOL_SCHEMAS.aurora_tool_invoke.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'tools.invoke', JSON.stringify(payload))
          }
          case 'aurora_cli_run': {
            const args = TOOL_SCHEMAS.aurora_cli_run.parse(rawArgs)
            const cmd = args.command.trim().replace(/\s+/g, ' ')
            if (!OFFLINE_ALLOWED.has(cmd)) {
              throw new Error(`离线 CLI 不允许命令「${cmd}」，允许：${[...OFFLINE_ALLOWED].join(', ')}`)
            }
            const slots = await syncInstances()
            const cwd = args.workspace ? path.resolve(args.workspace) : (slots[0]?.project ?? process.cwd())
            const binary = await resolveAuroraCli(slots)
            const { stdout } = await execFileAsync(binary, [...cmd.split(' '), ...(args.args ?? [])], {
              cwd,
              timeout: 30_000,
              maxBuffer: 8 * 1024 * 1024,
              windowsHide: true
            })
            let parsed: unknown = stdout.trim()
            try { parsed = JSON.parse(stdout) } catch { /* keep raw stdout */ }
            const ok = (parsed as { ok?: unknown })?.ok !== false
            const structured = { command: cmd, cwd, response: parsed }
            return { ok, text: JSON.stringify(structured), structured }
          }
          case 'aurora_job_control': {
            const args = TOOL_SCHEMAS.aurora_job_control.parse(rawArgs)
            const slot = await resolveSlot(args)
            if (args.action === 'list') return invokeControl(slot, 'jobs.list', '')
            if (!args.jobId) throw new Error(`${args.action} 需要 jobId`)
            return invokeControl(slot, `jobs.${args.action}`, JSON.stringify({ jobId: args.jobId }))
          }
          case 'aurora_agent_create_task': {
            const args = TOOL_SCHEMAS.aurora_agent_create_task.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.create', JSON.stringify(payload))
          }
          case 'aurora_agent_list': {
            const args = TOOL_SCHEMAS.aurora_agent_list.parse(rawArgs ?? {})
            const slot = await resolveSlot(args)
            return invokeControl(slot, 'agent.list', '')
          }
          case 'aurora_agent_read': {
            const args = TOOL_SCHEMAS.aurora_agent_read.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.read', JSON.stringify(payload))
          }
          case 'aurora_agent_send': {
            const args = TOOL_SCHEMAS.aurora_agent_send.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.send', JSON.stringify(payload))
          }
          case 'aurora_agent_decide': {
            const args = TOOL_SCHEMAS.aurora_agent_decide.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.decide', JSON.stringify(payload))
          }
          case 'aurora_agent_cancel': {
            const args = TOOL_SCHEMAS.aurora_agent_cancel.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.cancel', JSON.stringify(payload))
          }
          case 'aurora_agent_merge': {
            const args = TOOL_SCHEMAS.aurora_agent_merge.parse(rawArgs)
            const slot = await resolveSlot(args)
            const { instance: _i, project: _p, ...payload } = args
            return invokeControl(slot, 'agent.merge', JSON.stringify(payload))
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return { ok: false, text: message, structured: { error: message } }
      }
    }
  }
}

const RpcMessage = z.object({ id: z.union([z.string(), z.number()]).optional(), method: z.string(), params: z.unknown().optional() })
const RpcCallParams = z.object({ name: z.string(), arguments: z.unknown().optional() })
const RpcInitParams = z.object({ protocolVersion: z.string() })

/**
 * Serves Aurora's persistent auto-discovery bridge over stdio MCP (`antumi mcp --tool-set aurora`).
 * Works identically in dev checkouts and packaged Electron builds without any hardcoded machine paths.
 */
export async function serveAuroraMcp(
  home: string | undefined,
  onReady?: () => Promise<void>,
  options?: { controlDir?: string; announce?: boolean }
): Promise<void> {
  const send = (payload: unknown) => process.stdout.write(`${JSON.stringify(payload)}\n`)
  let announceQueue: Promise<void> = Promise.resolve()
  const forwardAnnounce = (text: string) => {
    if (!home) return
    announceQueue = announceQueue.then(async () => {
      try {
        const endpoint = await readCoreEndpoint(home)
        if (!endpoint) return
        const rpc = await connectRpc(coreUrl(endpoint))
        try {
          await rpc.call('voiceConcierge.announce', { text })
        } finally {
          rpc.close()
        }
      } catch {
        // Core restarting or voice inactive: keep MCP transport healthy.
      }
    })
  }

  const tools = createAuroraBridgeTools({
    ...(options?.controlDir ? { controlDir: options.controlDir } : {}),
    watchDir: true,
    onNotify: (method, params) => send({ jsonrpc: '2.0', method, params }),
    // Only call Core directly when invoked standalone with --announce; when launched under
    // `runUserMcp(..., announce=true)`, the launcher relays `notifications/message` once.
    ...(options?.announce ? { onAnnounce: forwardAnnounce } : {})
  })

  try {
    const lines = readline.createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })
    for await (const line of lines) {
      if (!line.trim()) continue
      let raw: unknown
      try {
        raw = JSON.parse(line)
      } catch {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } })
        continue
      }
      const parsed = RpcMessage.safeParse(raw)
      if (!parsed.success) {
        send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'invalid request' } })
        continue
      }
      const { id, method, params } = parsed.data
      if (id === undefined) continue
      const reply = (result: unknown) => send({ jsonrpc: '2.0', id, result })
      switch (method) {
        case 'initialize': {
          const init = RpcInitParams.safeParse(params)
          reply({
            protocolVersion: init.success ? init.data.protocolVersion : FALLBACK_PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: 'aurora-bridge', version: '1.0.0' },
            instructions: AURORA_MCP_INSTRUCTIONS
          })
          break
        }
        case 'ping':
          reply({})
          break
        case 'tools/list':
          await onReady?.()
          reply({
            tools: tools.list().map(({ name, title, description, inputSchema, readOnly }) => ({
              name,
              title,
              description,
              inputSchema,
              annotations: { title, readOnlyHint: readOnly, openWorldHint: false }
            }))
          })
          break
        case 'tools/call': {
          const asked = RpcCallParams.safeParse(params)
          if (!asked.success || !tools.list().some((t) => t.name === asked.data.name)) {
            send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'unknown tool' } })
            break
          }
          const result = await tools.call(asked.data.name, asked.data.arguments)
          reply({
            content: [{ type: 'text', text: result.text }],
            structuredContent: result.structured,
            isError: !result.ok
          })
          break
        }
        default:
          send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } })
      }
    }
  } finally {
    tools.close()
  }
}
