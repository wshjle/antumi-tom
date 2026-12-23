import { existsSync, watch, type FSWatcher } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type {
  AuroraIntegrationState,
  AuroraMcpState,
  McpServer,
  McpServerInput,
  VoiceConciergeProfile,
  VoiceConciergeState
} from '@antumi/protocol'
import { readJsonIfExists, writePrivateJson } from '@antumi/protocol/node'
import { defaultAuroraControlDir, inspectAuroraGateway, type AuroraGatewayProbe } from './aurora-bridge'
import type { McpServer as CommandSpec } from './agent-command'
import { mcpCommand } from './mcp-command'
import type { McpServerStore } from './mcp-servers'

export const AURORA_MCP_NAME = 'aurora'

const PersistedState = z.object({
  version: z.literal(1),
  autoRegistered: z.boolean(),
  dismissed: z.boolean()
})
type PersistedState = z.infer<typeof PersistedState>

const DEFAULT_PERSISTED: PersistedState = {
  version: 1,
  autoRegistered: false,
  dismissed: false
}

export interface AuroraVoiceBridge {
  snapshot(): Pick<VoiceConciergeState, 'status' | 'threadId'>
  profile(): Pick<VoiceConciergeProfile, 'mcpServers'>
  hasMountedMcp(name: string): boolean
  announce(text: string): void
}

export interface AuroraIntegrationDeps {
  home: string
  mcpServers: McpServerStore
  voiceConcierge?: AuroraVoiceBridge | null
  controlDir?: string
  probe?: (controlDir: string) => Promise<AuroraGatewayProbe>
  buildCommand?: () => CommandSpec
  changed?: (state: AuroraIntegrationState) => void
  pollIntervalMs?: number
  watchDebounceMs?: number
}

function hasToolSetAurora(args: readonly string[]): boolean {
  for (let i = 0; i < args.length - 1; i++) {
    if (args[i] === '--tool-set' && args[i + 1] === 'aurora') return true
  }
  return false
}

export function isManagedAuroraServer(server: McpServer): boolean {
  return server.transport.type === 'stdio' && hasToolSetAurora(server.transport.args)
}

export function isManualAuroraServer(server: McpServer): boolean {
  if (isManagedAuroraServer(server)) return false
  if (server.name === AURORA_MCP_NAME) return true
  if (server.transport.type !== 'stdio') return false
  if (server.transport.command.toLowerCase().includes('aurora-mcp')) return true
  return server.transport.args.some((arg) => arg.toLowerCase().includes('aurora-mcp'))
}

function findExistingAuroraServer(servers: readonly McpServer[]): McpServer | null {
  return (
    servers.find((server) => server.name === AURORA_MCP_NAME)
    ?? servers.find(isManagedAuroraServer)
    ?? servers.find(isManualAuroraServer)
    ?? null
  )
}

function stateComparableKey(state: AuroraIntegrationState): string {
  const { checkedAt: _ignore, ...rest } = state
  return JSON.stringify(rest)
}

/**
 * Automatically detects local Aurora Studio persistent control gateways, registers Antumi's
 * built-in `aurora` MCP bridge without duplicating or overriding user choices, watches for
 * late-starting Aurora instances, and reports live connection status to Settings UI.
 */
export class AuroraIntegrationService {
  private readonly explicitControlDir: string | null
  private readonly controlDir: string
  private readonly stateFile: string
  private readonly probeGateway: (controlDir: string) => Promise<AuroraGatewayProbe>
  private readonly buildCommand: () => CommandSpec
  private readonly pollIntervalMs: number
  private readonly watchDebounceMs: number

  private persisted: PersistedState = { ...DEFAULT_PERSISTED }
  private persistedLoaded = false
  private chain: Promise<AuroraIntegrationState> | null = null
  private internalSaveDepth = 0
  private watchers = new Map<string, FSWatcher>()
  private debounceTimer: ReturnType<typeof setTimeout> | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private announcedRestartForThread: string | null = null
  private closed = false

  private currentState: AuroraIntegrationState

  constructor(private readonly deps: AuroraIntegrationDeps) {
    this.explicitControlDir = deps.controlDir ? path.resolve(deps.controlDir) : null
    this.controlDir = this.explicitControlDir ?? defaultAuroraControlDir()
    this.stateFile = path.join(deps.home, 'aurora-integration.json')
    this.probeGateway = deps.probe ?? inspectAuroraGateway
    this.buildCommand = deps.buildCommand ?? (() => mcpCommand('--home', deps.home, '--tool-set', 'aurora'))
    this.pollIntervalMs = deps.pollIntervalMs ?? 6000
    this.watchDebounceMs = deps.watchDebounceMs ?? 250
    this.currentState = {
      status: 'not-found',
      mcpState: 'missing',
      mcpServerName: null,
      controlDir: this.controlDir,
      instances: [],
      voiceMounted: false,
      voiceExcludedBySelection: false,
      needsVoiceRestart: false,
      checkedAt: 0
    }
  }

  snapshot(): AuroraIntegrationState {
    return {
      ...this.currentState,
      instances: this.currentState.instances.map((item) => ({ ...item, actions: [...item.actions] }))
    }
  }

  projectTerms(): string[] {
    if (this.currentState.status === 'not-found' && this.currentState.instances.length === 0) return []
    const terms = new Set<string>(['Aurora', 'Aurora Studio'])
    for (const inst of this.currentState.instances) {
      if (inst.projectName) terms.add(inst.projectName)
    }
    return [...terms]
  }

  onMcpServersChanged(): void {
    if (this.closed || this.internalSaveDepth > 0) return
    this.scheduleRefresh(50)
  }

  onVoiceChanged(): void {
    if (this.closed) return
    const voiceSnap = this.deps.voiceConcierge?.snapshot()
    if (!voiceSnap || voiceSnap.status !== 'active') {
      this.announcedRestartForThread = null
    }
    this.scheduleRefresh(50)
  }

  startWatching(): void {
    if (this.closed) return
    this.attachWatchers()
    if (!this.pollTimer) {
      this.pollTimer = setInterval(() => {
        if (this.closed) return
        this.attachWatchers()
        void this.refresh()
      }, this.pollIntervalMs)
      this.pollTimer.unref?.()
    }
  }

  close(): void {
    this.closed = true
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
    for (const watcher of this.watchers.values()) {
      try { watcher.close() } catch { /* ignore */ }
    }
    this.watchers.clear()
  }

  refresh(options?: { restoreAuto?: boolean; forceEmit?: boolean }): Promise<AuroraIntegrationState> {
    const run = async () => this.runRefresh(options)
    const next = this.chain ? this.chain.catch(() => this.currentState).then(run) : run()
    this.chain = next
    return next
  }

  private scheduleRefresh(delayMs = this.watchDebounceMs): void {
    if (this.closed || this.debounceTimer) return
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      if (this.closed) return
      this.attachWatchers()
      void this.refresh()
    }, delayMs)
    this.debounceTimer.unref?.()
  }

  private attachWatchers(): void {
    // Watch controlDir and up to two parent directories so late-created `Aurora Studio/control`
    // directories are caught regardless of startup order.
    const candidates: string[] = []
    let cursor = this.controlDir
    for (let depth = 0; depth < 3; depth++) {
      if (!candidates.includes(cursor)) candidates.push(cursor)
      const parent = path.dirname(cursor)
      if (parent === cursor) break
      cursor = parent
    }

    const activeTargets = new Set<string>()
    for (const dir of candidates) {
      if (!existsSync(dir)) continue
      activeTargets.add(dir)
      if (this.watchers.has(dir)) {
        // Once controlDir itself is watched, watching its direct parent is enough.
        if (dir === this.controlDir) continue
        break
      }
      try {
        const w = watch(dir, () => this.scheduleRefresh())
        w.on('error', () => {
          w.close()
          if (this.watchers.get(dir) === w) this.watchers.delete(dir)
        })
        this.watchers.set(dir, w)
      } catch {
        // Ignore OS watch limits; poll timer provides reliable fallback.
      }
      if (dir !== this.controlDir) break
    }

    for (const [dir, watcher] of this.watchers) {
      if (!activeTargets.has(dir)) {
        try { watcher.close() } catch { /* ignore */ }
        this.watchers.delete(dir)
      }
    }
  }

  private async ensurePersistedLoaded(): Promise<void> {
    if (this.persistedLoaded) return
    this.persistedLoaded = true
    try {
      const raw = await readJsonIfExists(this.stateFile)
      const parsed = raw === undefined ? null : PersistedState.safeParse(raw)
      this.persisted = parsed?.success ? parsed.data : { ...DEFAULT_PERSISTED }
    } catch {
      this.persisted = { ...DEFAULT_PERSISTED }
    }
  }

  private async savePersisted(next: PersistedState): Promise<void> {
    if (
      this.persisted.autoRegistered === next.autoRegistered
      && this.persisted.dismissed === next.dismissed
    ) return
    this.persisted = next
    await writePrivateJson(this.stateFile, next)
  }

  private desiredTransport(): Extract<McpServerInput['transport'], { type: 'stdio' }> {
    const cmd = this.buildCommand()
    const envEntries = Object.entries(cmd.env ?? {}).map(([key, value]) => ({ key, value }))
    if (this.explicitControlDir) {
      envEntries.push({ key: 'AURORA_CONTROL_DIRECTORY', value: this.explicitControlDir })
    }
    return {
      type: 'stdio',
      command: cmd.command,
      args: [...cmd.args],
      cwd: null,
      env: envEntries
    }
  }

  private managedTransportNeedsSync(
    existing: McpServer,
    desired: Extract<McpServerInput['transport'], { type: 'stdio' }>
  ): boolean {
    if (existing.transport.type !== 'stdio') return false
    if (existing.transport.command !== desired.command) return true
    if (existing.transport.args.length !== desired.args.length) return true
    if (existing.transport.args.some((arg, idx) => arg !== desired.args[idx])) return true
    const resolved = this.deps.mcpServers.resolve(existing.name)
    if (!resolved || resolved.transport.type !== 'stdio') return true
    const currentEnv = resolved.transport.env
    if (Object.keys(currentEnv).length !== desired.env.length) return true
    return desired.env.some(({ key, value }) => currentEnv[key] !== value)
  }

  private async runRefresh(options?: { restoreAuto?: boolean; forceEmit?: boolean }): Promise<AuroraIntegrationState> {
    await this.ensurePersistedLoaded()
    const probe = await this.probeGateway(this.controlDir)
    const gatewayReady = probe.status === 'connected' || probe.status === 'gateway-idle'

    let existing = findExistingAuroraServer(this.deps.mcpServers.list())
    let mcpState: AuroraMcpState
    let mcpServerName: string | null = existing?.name ?? null

    if (existing && !isManagedAuroraServer(existing)) {
      // User manually configured an Aurora MCP server: preserve verbatim and never duplicate.
      if (this.persisted.autoRegistered) {
        await this.savePersisted({ version: 1, autoRegistered: false, dismissed: false })
      }
      mcpState = existing.enabled && existing.agents.includes('codex') ? 'manual' : 'disabled'
    } else if (existing && isManagedAuroraServer(existing)) {
      await this.savePersisted({ version: 1, autoRegistered: true, dismissed: false })
      const desired = this.desiredTransport()
      if (this.managedTransportNeedsSync(existing, desired)) {
        this.internalSaveDepth++
        try {
          existing = await this.deps.mcpServers.save({
            name: existing.name,
            previousName: existing.name,
            enabled: existing.enabled,
            agents: [...existing.agents],
            transport: desired
          })
        } finally {
          this.internalSaveDepth--
        }
      }
      mcpServerName = existing.name
      mcpState = existing.enabled && existing.agents.includes('codex') ? 'auto' : 'disabled'
    } else {
      // No Aurora MCP server currently registered.
      if (this.persisted.autoRegistered && !options?.restoreAuto) {
        // User explicitly removed the auto-registered entry; remember dismissal.
        await this.savePersisted({ version: 1, autoRegistered: false, dismissed: true })
        mcpState = 'dismissed'
      } else if (this.persisted.dismissed && !options?.restoreAuto) {
        mcpState = 'dismissed'
      } else if (gatewayReady) {
        const desired = this.desiredTransport()
        this.internalSaveDepth++
        try {
          existing = await this.deps.mcpServers.save({
            name: AURORA_MCP_NAME,
            previousName: null,
            enabled: true,
            agents: ['codex'],
            transport: desired
          })
        } finally {
          this.internalSaveDepth--
        }
        await this.savePersisted({ version: 1, autoRegistered: true, dismissed: false })
        mcpServerName = existing.name
        mcpState = 'auto'
      } else {
        if (options?.restoreAuto && this.persisted.dismissed) {
          await this.savePersisted({ version: 1, autoRegistered: false, dismissed: false })
        }
        mcpState = 'missing'
      }
    }

    const voice = this.deps.voiceConcierge
    const voiceState = voice?.snapshot()
    const voiceProfile = voice?.profile()
    const selected = voiceProfile?.mcpServers ?? null
    const eligible = Boolean(mcpServerName) && (mcpState === 'auto' || mcpState === 'manual')
    const voiceExcludedBySelection = eligible && selected !== null && !selected.includes(mcpServerName!)
    const voiceActive = voiceState?.status === 'active'
    const actuallyMounted = voiceActive && Boolean(mcpServerName) ? Boolean(voice?.hasMountedMcp(mcpServerName!)) : false
    const voiceMounted = voiceActive ? actuallyMounted : (eligible && !voiceExcludedBySelection)
    const needsVoiceRestart = Boolean(voiceActive && eligible && !voiceExcludedBySelection && !actuallyMounted)

    const prevKey = stateComparableKey(this.currentState)
    const nextState: AuroraIntegrationState = {
      status: probe.status,
      mcpState,
      mcpServerName,
      controlDir: probe.controlDir,
      instances: probe.instances.map((item) => ({
        instance: item.instance,
        project: item.project,
        projectName: item.projectName,
        pid: item.pid,
        tier: item.tier,
        readOnly: item.readOnly,
        actions: [...item.actions]
      })),
      voiceMounted,
      voiceExcludedBySelection,
      needsVoiceRestart,
      checkedAt: probe.checkedAt
    }

    this.currentState = nextState

    if (
      needsVoiceRestart
      && probe.status === 'connected'
      && voiceState?.threadId
      && this.announcedRestartForThread !== voiceState.threadId
    ) {
      this.announcedRestartForThread = voiceState.threadId
      const projectLabel = probe.instances[0]?.projectName ? `（${probe.instances[0].projectName}）` : ''
      voice?.announce(`已自动检测到 Aurora Studio${projectLabel} 并添加 MCP，重新连接一下语音就能直接操控引擎。`)
    }

    if (options?.forceEmit || stateComparableKey(nextState) !== prevKey) {
      this.deps.changed?.(this.snapshot())
    }
    return this.snapshot()
  }
}
