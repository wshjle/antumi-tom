import { spawn } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DaemonEvent } from '@antumi/protocol/node'
import { antumiPaths, planLaunch } from '@antumi/protocol/node'
import { userMcpServer } from './antumi-mcp-server'
import {
  auroraPipeAddress,
  defaultAuroraControlDir,
  inspectAuroraGateway,
  type AuroraGatewayProbe
} from './aurora-bridge'
import { AuroraIntegrationService, AURORA_MCP_NAME } from './aurora-integration'
import { CredentialStore } from './credential-store'
import type { SessionHost } from './daemon-client'
import type { EnvironmentService } from './environment-check'
import { McpServerStore } from './mcp-servers'
import { VoiceConciergeService } from './voice-concierge-service'

interface MockAuroraServerHandle {
  instance: string
  project: string
  projectName: string
  address: string
  emitEvent: (topic: string, data: Record<string, unknown>) => void
  close: () => Promise<void>
}

/**
 * Starts a real authenticated Aurora control v2 named pipe / UDS server speaking the exact
 * wire protocol implemented in Aurora Studio (`control-ipc.ts` + `control.ts`).
 */
async function startMockAuroraV2Server(
  controlDir: string,
  options: {
    project: string
    projectName?: string
    tier?: 'isolated' | 'direct' | 'full'
    windows?: Array<Record<string, unknown>>
    keyHex?: string
    writeConfig?: boolean
  }
): Promise<MockAuroraServerHandle> {
  await mkdir(controlDir, { recursive: true })
  const keyHex = options.keyHex ?? randomBytes(32).toString('hex')
  const key = Buffer.from(keyHex, 'hex')
  const instance = randomBytes(16).toString('hex')
  const binding = randomBytes(16).toString('hex')
  const address = auroraPipeAddress(controlDir, instance)
  const project = path.resolve(options.project)
  const projectName = options.projectName ?? path.basename(project)
  const tier = options.tier ?? 'direct'
  const windows = options.windows ?? [
    {
      windowId: 'win-main',
      openerId: 'aurora.scene-editor',
      title: 'MainScene.scene',
      path: 'scenes/MainScene.scene',
      focused: true
    }
  ]

  await writeFile(path.join(controlDir, 'local.key'), `${keyHex}\n`, 'utf8')
  if (options.writeConfig !== false) {
    await writeFile(path.join(controlDir, 'config.json'), JSON.stringify({
      version: 1,
      enabled: true,
      tier,
      allowPresent: true,
      allowUiOperate: true,
      allowAgent: true,
      allowTools: true,
      allowCli: true
    }), 'utf8')
  }

  const subscribers = new Set<(topic: string, data: Record<string, unknown>) => void>()
  const sockets = new Set<Socket>()

  const server: Server = createServer((socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    socket.setEncoding('utf8')
    let buf = ''
    let context = ''
    let serverSeq = 0
    let lastClientSeq = 0
    let subscribed = false

    const mac = (phase: string, body: string) =>
      createHmac('sha256', key).update(`${context}:${phase}:${body}`).digest('hex')

    const sendFrame = (phase: 'res' | 'evt', payload: Record<string, unknown>) => {
      if (socket.destroyed) return
      const body = JSON.stringify({ seq: ++serverSeq, ...payload })
      socket.write(`${mac(phase, body)} ${body}\n`)
    }

    const pushEvent = (topic: string, data: Record<string, unknown>) => {
      if (!subscribed || !context) return
      sendFrame('evt', { type: 'event', topic, data })
    }
    subscribers.add(pushEvent)
    socket.on('close', () => subscribers.delete(pushEvent))

    socket.on('data', (chunk: string) => {
      buf += chunk
      while (buf.includes('\n')) {
        const nl = buf.indexOf('\n')
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        if (!context) {
          if (!line.startsWith('v2 ')) {
            socket.destroy()
            return
          }
          const clientNonce = line.slice(3).trim()
          const serverNonce = randomBytes(32).toString('hex')
          context = `aurora-control-v2:${instance}:${clientNonce}:${serverNonce}`
          socket.write(`${serverNonce} ${mac('hello', '')}\n`)
          continue
        }
        const tag = line.slice(0, 64)
        const body = line.slice(65)
        if (line[64] !== ' ' || tag !== mac('req', body)) {
          socket.destroy()
          return
        }
        const frame = JSON.parse(body) as {
          seq: number
          id: string
          type: string
          payload?: { action: string; argument: string; connection: string }
        }
        if (frame.seq <= lastClientSeq) {
          socket.destroy()
          return
        }
        lastClientSeq = frame.seq
        if (frame.type === 'subscribe') {
          subscribed = true
          sendFrame('res', { id: frame.id, type: 'res', ok: true, result: { subscribed: true } })
          continue
        }
        if (frame.type === 'req' && frame.payload) {
          const { action, connection } = frame.payload
          const identity = { instance, project, desktop: 'project', protocol: 1, readOnly: false, tier }
          if (action === 'instances.list') {
            sendFrame('res', { id: frame.id, type: 'res', ok: true, result: identity })
            continue
          }
          if (action === 'connect') {
            sendFrame('res', { id: frame.id, type: 'res', ok: true, result: { ...identity, connection: `${instance}.${binding}` } })
            continue
          }
          if (connection !== `${instance}.${binding}`) {
            sendFrame('res', { id: frame.id, type: 'res', ok: false, error: 'DENIED' })
            continue
          }
          if (action === 'capabilities.list') {
            sendFrame('res', {
              id: frame.id,
              type: 'res',
              ok: true,
              result: { ...identity, actions: ['instances.list', 'connect', 'capabilities.list', 'windows.list', 'agent.list', 'jobs.list'] }
            })
          } else if (action === 'windows.list') {
            sendFrame('res', { id: frame.id, type: 'res', ok: true, result: { source: 'renderer', windows } })
          } else if (action === 'agent.list') {
            sendFrame('res', { id: frame.id, type: 'res', ok: true, result: { tasks: [] } })
          } else if (action === 'jobs.list') {
            sendFrame('res', { id: frame.id, type: 'res', ok: true, result: { jobs: [] } })
          } else {
            sendFrame('res', { id: frame.id, type: 'res', ok: false, error: 'DENIED' })
          }
        }
      }
    })
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(address, () => resolve())
  })

  const metaFile = path.join(controlDir, `${instance}.meta.json`)
  const instanceFile = path.join(controlDir, `${instance}.instance`)
  await writeFile(metaFile, JSON.stringify({
    instance,
    project,
    projectName,
    pid: process.pid,
    protocol: 2,
    address,
    tier,
    updatedAt: Date.now()
  }), 'utf8')
  await writeFile(instanceFile, '', 'utf8')

  return {
    instance,
    project,
    projectName,
    address,
    emitEvent: (topic, data) => {
      for (const listener of subscribers) listener(topic, data)
    },
    close: async () => {
      for (const sock of sockets) sock.destroy()
      await new Promise<void>((resolve) => server.close(() => resolve()))
      await rm(metaFile, { force: true }).catch(() => {})
      await rm(instanceFile, { force: true }).catch(() => {})
      if (process.platform !== 'win32') await rm(address, { force: true }).catch(() => {})
    }
  }
}

async function createTempEnv() {
  const root = await mkdtemp(path.join(tmpdir(), 'antumi-aurora-int-'))
  const home = path.join(root, 'antumi-home')
  const controlDir = path.join(root, 'Aurora Studio', 'control')
  await mkdir(home, { recursive: true })
  const paths = antumiPaths(home)
  const credentials = new CredentialStore(paths.credentials)
  await credentials.load()
  const mcpServers = new McpServerStore(paths.mcpServers, credentials)
  await mcpServers.load()
  return { root, home, controlDir, credentials, mcpServers }
}

function makeFakeProbe(
  controlDir: string,
  status: AuroraGatewayProbe['status'],
  projectName = 'DemoGame'
): AuroraGatewayProbe {
  return {
    status,
    controlDir,
    hasKey: status === 'connected' || status === 'gateway-idle',
    config: status === 'not-found'
      ? null
      : {
          enabled: status !== 'gateway-disabled',
          tier: 'direct',
          allowPresent: true,
          allowUiOperate: true,
          allowAgent: true,
          allowTools: true,
          allowCli: true
        },
    auroraBinary: null,
    instances: status === 'connected'
      ? [{
          instance: 'a'.repeat(32),
          project: path.join(path.dirname(controlDir), projectName),
          projectName,
          address: auroraPipeAddress(controlDir, 'a'.repeat(32)),
          pid: process.pid,
          tier: 'direct',
          readOnly: false,
          actions: ['instances.list', 'connect', 'capabilities.list', 'windows.list'],
          auroraBinary: null,
          updatedAt: Date.now()
        }]
      : [],
    checkedAt: Date.now()
  }
}

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!().catch(() => {})
  }
})

describe('defaultAuroraControlDir', () => {
  it('resolves platform-standard Aurora Studio control directories without hardcoded machine paths', () => {
    expect(defaultAuroraControlDir({ AURORA_CONTROL_DIRECTORY: '/custom/aurora-ctl' }, 'linux', '/home/tester'))
      .toBe(path.resolve('/custom/aurora-ctl'))
    expect(defaultAuroraControlDir({ AURORA_STUDIO_CONFIG_DIR: '/custom/config' }, 'linux', '/home/tester'))
      .toBe(path.join('/custom/config', 'control'))
    expect(defaultAuroraControlDir({ APPDATA: 'C:\\Users\\Demo\\AppData\\Roaming' }, 'win32', 'C:\\Users\\Demo'))
      .toBe(path.join('C:\\Users\\Demo\\AppData\\Roaming', 'Aurora Studio', 'control'))
    expect(defaultAuroraControlDir({}, 'darwin', '/Users/demo'))
      .toBe(path.join('/Users/demo', 'Library', 'Application Support', 'Aurora Studio', 'control'))
    expect(defaultAuroraControlDir({ XDG_CONFIG_HOME: '/home/demo/.xdg' }, 'linux', '/home/demo'))
      .toBe(path.join('/home/demo/.xdg', 'aurora-studio', 'control'))
  })
})

describe('AuroraIntegrationService', () => {
  it('auto-detects live Aurora gateway from a fresh home, registers aurora MCP once, and syncs managed transport', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    let cmdSpec = { command: 'node', args: ['dev-mcp.mjs', '--home', env.home, '--tool-set', 'aurora'] }
    const integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      probe: async (dir) => makeFakeProbe(dir, 'connected'),
      buildCommand: () => cmdSpec
    })
    cleanups.push(async () => integration.close())

    const state1 = await integration.refresh()
    expect(state1.status).toBe('connected')
    expect(state1.mcpState).toBe('auto')
    expect(state1.mcpServerName).toBe(AURORA_MCP_NAME)
    expect(state1.voiceMounted).toBe(true)
    expect(state1.needsVoiceRestart).toBe(false)
    expect(env.mcpServers.list()).toHaveLength(1)
    expect(env.mcpServers.list()[0]).toMatchObject({
      name: AURORA_MCP_NAME,
      enabled: true,
      agents: ['codex']
    })

    // Repeated refresh does not duplicate.
    await integration.refresh()
    expect(env.mcpServers.list()).toHaveLength(1)

    // Simulate switching from dev checkout to packaged Electron binary (ELECTRON_RUN_AS_NODE=1).
    cmdSpec = {
      command: 'Antumi.exe',
      args: ['mcp.mjs', '--home', env.home, '--tool-set', 'aurora'],
      env: { ELECTRON_RUN_AS_NODE: '1' }
    } as typeof cmdSpec & { env: Record<string, string> }
    await integration.refresh()
    const resolved = env.mcpServers.resolve(AURORA_MCP_NAME)
    expect(resolved?.transport.type).toBe('stdio')
    if (resolved?.transport.type === 'stdio') {
      expect(resolved.transport.command).toBe('Antumi.exe')
      expect(resolved.transport.env.ELECTRON_RUN_AS_NODE).toBe('1')
    }
  })

  it('preserves manual Aurora MCP config without overwriting or duplicating', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    await env.mcpServers.save({
      name: 'my-aurora',
      previousName: null,
      enabled: true,
      agents: ['codex', 'claude'],
      transport: {
        type: 'stdio',
        command: 'node',
        args: ['/custom/aurora-mcp/cli.js', '--auto'],
        cwd: null,
        env: []
      }
    })

    const integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      probe: async (dir) => makeFakeProbe(dir, 'connected')
    })
    cleanups.push(async () => integration.close())

    const state = await integration.refresh()
    expect(state.mcpState).toBe('manual')
    expect(state.mcpServerName).toBe('my-aurora')
    expect(state.voiceMounted).toBe(true)
    expect(env.mcpServers.list()).toHaveLength(1)
    expect(env.mcpServers.list()[0]?.name).toBe('my-aurora')
  })

  it('respects user disabling aurora MCP, removing codex agent, or deleting auto-added aurora', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    const integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      probe: async (dir) => makeFakeProbe(dir, 'connected')
    })
    cleanups.push(async () => integration.close())

    await integration.refresh()
    expect(env.mcpServers.list()).toHaveLength(1)

    // User explicitly disables aurora MCP.
    await env.mcpServers.setEnabled(AURORA_MCP_NAME, false)
    const disabledState = await integration.refresh()
    expect(disabledState.mcpState).toBe('disabled')
    expect(disabledState.voiceMounted).toBe(false)
    expect(env.mcpServers.list()[0]?.enabled).toBe(false)

    // User deletes auto-added aurora MCP -> remembered as dismissed, never recreated silently.
    await env.mcpServers.remove(AURORA_MCP_NAME)
    const dismissedState = await integration.refresh()
    expect(dismissedState.mcpState).toBe('dismissed')
    expect(dismissedState.mcpServerName).toBeNull()
    expect(env.mcpServers.list()).toHaveLength(0)

    // Even after restart (fresh service instance), dismissal persists.
    const integration2 = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      probe: async (dir) => makeFakeProbe(dir, 'connected')
    })
    cleanups.push(async () => integration2.close())
    const stillDismissed = await integration2.refresh()
    expect(stillDismissed.mcpState).toBe('dismissed')
    expect(env.mcpServers.list()).toHaveLength(0)

    // Explicit restoreAuto re-creates managed aurora MCP.
    const restored = await integration2.refresh({ restoreAuto: true })
    expect(restored.mcpState).toBe('auto')
    expect(restored.mcpServerName).toBe(AURORA_MCP_NAME)
    expect(env.mcpServers.list()).toHaveLength(1)
  })

  it('does not auto-register when Aurora gateway is disabled or not found', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    let status: AuroraGatewayProbe['status'] = 'not-found'
    const integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      probe: async (dir) => makeFakeProbe(dir, status)
    })
    cleanups.push(async () => integration.close())

    expect((await integration.refresh()).status).toBe('not-found')
    expect(env.mcpServers.list()).toHaveLength(0)

    status = 'gateway-disabled'
    const disabledGateway = await integration.refresh()
    expect(disabledGateway.status).toBe('gateway-disabled')
    expect(disabledGateway.mcpState).toBe('missing')
    expect(env.mcpServers.list()).toHaveLength(0)

    // Once user turns gateway on (even before opening a project), auto-registers so voice is ready.
    status = 'gateway-idle'
    const idleGateway = await integration.refresh()
    expect(idleGateway.status).toBe('gateway-idle')
    expect(idleGateway.mcpState).toBe('auto')
    expect(env.mcpServers.list()).toHaveLength(1)
  })

  it('auto-discovers Aurora started AFTER Antumi, flags needsVoiceRestart, and announces to active voice', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    const announcements: string[] = []
    const changes: Array<{ status: string; mcpState: string; needsVoiceRestart: boolean }> = []
    const voiceMock = {
      snapshot: () => ({ status: 'active' as const, threadId: 'thr-live-1' }),
      profile: () => ({ mcpServers: null }),
      hasMountedMcp: () => false,
      announce: (text: string) => announcements.push(text)
    }

    const integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      voiceConcierge: voiceMock,
      pollIntervalMs: 300,
      watchDebounceMs: 60,
      changed: (state) => changes.push({
        status: state.status,
        mcpState: state.mcpState,
        needsVoiceRestart: state.needsVoiceRestart
      })
    })
    cleanups.push(async () => integration.close())

    // 1. Antumi starts first while Aurora controlDir does not even exist yet.
    const initial = await integration.refresh()
    expect(initial.status).toBe('not-found')
    expect(env.mcpServers.list()).toHaveLength(0)
    integration.startWatching()

    // 2. Later, Aurora Studio launches and opens a project with persistent gateway enabled.
    const mockProject = path.join(env.root, 'LateProject')
    await mkdir(mockProject, { recursive: true })
    const auroraServer = await startMockAuroraV2Server(env.controlDir, {
      project: mockProject,
      projectName: 'LateProject'
    })
    cleanups.push(() => auroraServer.close())

    // 3. Wait for automatic watcher/poll discovery (no manual detect call!).
    await vi.waitFor(() => {
      expect(integration.snapshot().status).toBe('connected')
    }, { timeout: 4000, interval: 50 })

    const live = integration.snapshot()
    expect(live.mcpState).toBe('auto')
    expect(live.mcpServerName).toBe(AURORA_MCP_NAME)
    expect(live.instances[0]?.projectName).toBe('LateProject')
    expect(live.needsVoiceRestart).toBe(true)
    expect(env.mcpServers.list()).toHaveLength(1)
    expect(announcements).toHaveLength(1)
    expect(announcements[0]).toContain('LateProject')
    expect(changes.some((c) => c.status === 'connected' && c.needsVoiceRestart)).toBe(true)
  })
})

describe('End-to-end zero-config Aurora voice bridge', () => {
  it('auto-adds aurora MCP, mounts it into VoiceConciergeService, and reads real project and windows over stdio MCP', async () => {
    const env = await createTempEnv()
    cleanups.push(() => rm(env.root, { recursive: true, force: true }))

    const mockProject = path.join(env.root, 'SkylineRPG')
    await mkdir(mockProject, { recursive: true })
    const auroraServer = await startMockAuroraV2Server(env.controlDir, {
      project: mockProject,
      projectName: 'SkylineRPG',
      tier: 'direct',
      windows: [
        { windowId: 'win-scene', openerId: 'aurora.scene-editor', title: 'Town.scene', path: 'scenes/Town.scene', focused: true },
        { windowId: 'win-ui', openerId: 'aurora.ui-editor', title: 'Hud.ui', path: 'ui/Hud.ui', focused: false }
      ]
    })
    cleanups.push(() => auroraServer.close())

    // Verify direct probe against live named pipe / UDS.
    const probe = await inspectAuroraGateway(env.controlDir)
    expect(probe.status).toBe('connected')
    expect(probe.instances[0]?.projectName).toBe('SkylineRPG')

    // Wire real AuroraIntegrationService + VoiceConciergeService with a fresh empty Antumi home.
    const spawnCalls: Array<{ command: string; args: string[] }> = []
    const listeners = new Set<(event: DaemonEvent) => void>()
    const fakeDaemon: SessionHost = {
      request: vi.fn(async (method: string, params: Record<string, unknown>) => {
        if (method === 'spawnPipe') {
          spawnCalls.push({ command: String(params.command), args: (params.args as string[]) ?? [] })
          return { sessionId: 'vc-e2e-1' }
        }
        return { ok: true }
      }) as unknown as SessionHost['request'],
      onEvent: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    }
    const fakeEnv = {
      current: () => ({ checks: [{ tool: 'codex', status: 'ok', signedIn: true }] })
    } as unknown as EnvironmentService

    let integration!: AuroraIntegrationService
    const voice = new VoiceConciergeService({
      home: env.home,
      sessions: fakeDaemon,
      environment: fakeEnv,
      readAuth: async () => ({ type: 'chatgpt', tokens: { access_token: 'tok' } }),
      beforeStart: async () => { await integration.refresh() },
      userMcp: (selected) => env.mcpServers
        .forAgent('codex')
        .filter((entry) => selected === null || selected.includes(entry.name))
        .map((entry) => userMcpServer(env.home, entry, false, { announce: true })),
      hooks: { changed: () => {}, sdp: () => {}, transcript: () => {}, action: () => {} }
    })
    integration = new AuroraIntegrationService({
      home: env.home,
      controlDir: env.controlDir,
      mcpServers: env.mcpServers,
      voiceConcierge: voice
    })
    cleanups.push(async () => {
      integration.close()
      await voice.close()
    })

    // Start Voice Concierge directly from a fresh zero-config Antumi home (no prior manual MCP setup!).
    await voice.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n', mode: 'continuous' })
    expect(voice.hasMountedMcp(AURORA_MCP_NAME)).toBe(true)
    expect(env.mcpServers.list().map((s) => s.name)).toEqual([AURORA_MCP_NAME])

    // Verify Codex app-server launch args mounted `mcp_servers.aurora`.
    const codexArgs = spawnCalls[0]?.args ?? []
    expect(codexArgs.some((arg) => arg.startsWith('mcp_servers.aurora='))).toBe(true)

    // Probe the registered MCP server via McpServerStore.probe (exact code path of Settings → Test Connection).
    const mcpProbe = await env.mcpServers.probe(AURORA_MCP_NAME)
    expect(mcpProbe.ok).toBe(true)
    expect(mcpProbe.tools.map((t) => t.name)).toContain('aurora_overview')
    expect(mcpProbe.tools.map((t) => t.name)).toContain('aurora_window_control')

    // Spawn the EXACT `userMcpServer` command that Voice Concierge hands to Codex (`mcp-main --run aurora --announce`)
    // and verify real stdio JSON-RPC reads the live Aurora project & windows.
    const mountedSpec = userMcpServer(env.home, env.mcpServers.list()[0]!, false, { announce: true })
    expect(mountedSpec.type).toBe('stdio')
    if (mountedSpec.type !== 'stdio') throw new Error('expected stdio')

    const launch = planLaunch(mountedSpec.command, mountedSpec.args, env.home, { ...process.env, ...(mountedSpec.env ?? {}) })
    const child = spawn(launch.file, launch.args, { cwd: env.home, env: launch.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    cleanups.push(async () => {
      if (child.exitCode === null) child.kill()
    })

    const waiting = new Map<number, (msg: Record<string, unknown>) => void>()
    const notifications: Array<Record<string, unknown>> = []
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      if (!line.trim()) return
      const msg = JSON.parse(line) as Record<string, unknown>
      if (typeof msg.id === 'number') {
        waiting.get(msg.id)?.(msg)
        waiting.delete(msg.id)
      } else {
        notifications.push(msg)
      }
    })
    const rpc = (id: number, method: string, params: Record<string, unknown>) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`MCP ${method} timed out`)), 15_000)
        waiting.set(id, (msg) => { clearTimeout(timer); resolve(msg) })
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
      })

    const initReply = await rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'codex-test', version: '1' } })
    expect((initReply.result as { serverInfo?: { name?: string } })?.serverInfo?.name).toBe('aurora-bridge')

    const overviewReply = await rpc(2, 'tools/call', { name: 'aurora_overview', arguments: {} })
    const overview = (overviewReply.result as { isError?: boolean; structuredContent?: { connectedCount: number; instances: Array<{ project: string; projectName: string; windows: Array<{ title: string }> }> } })
    expect(overview.isError).toBe(false)
    expect(overview.structuredContent?.connectedCount).toBe(1)
    expect(overview.structuredContent?.instances[0]?.projectName).toBe('SkylineRPG')
    expect(overview.structuredContent?.instances[0]?.windows.map((w) => w.title)).toEqual(['Town.scene', 'Hud.ui'])

    const windowsReply = await rpc(3, 'tools/call', { name: 'aurora_window_control', arguments: { mode: 'list' } })
    const winResult = (windowsReply.result as { isError?: boolean; structuredContent?: { windows: Array<{ windowId: string; title: string }> } })
    expect(winResult.isError).toBe(false)
    expect(winResult.structuredContent?.windows).toHaveLength(2)
    expect(winResult.structuredContent?.windows[0]?.title).toBe('Town.scene')

    // Emit a live Aurora background event and verify MCP notification forwarding.
    auroraServer.emitEvent('agent.done', { title: '生成地形光照', changesCount: 3, summary: '完成烘焙' })
    await vi.waitFor(() => {
      expect(notifications.some((n) => n.method === 'notifications/message')).toBe(true)
    }, { timeout: 5000 })
    const msgNotif = notifications.find((n) => n.method === 'notifications/message') as { params?: { data?: { announce?: string } } }
    expect(msgNotif.params?.data?.announce).toContain('SkylineRPG')
    expect(msgNotif.params?.data?.announce).toContain('生成地形光照')
  }, 30_000)
})
