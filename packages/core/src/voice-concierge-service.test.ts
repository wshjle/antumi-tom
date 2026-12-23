import { describe, expect, it, vi } from 'vitest'
import type { Conversation, Task } from '@antumi/protocol'
import type { DaemonEvent } from '@antumi/protocol/node'
import type { SessionHost } from './daemon-client'
import type { EnvironmentService } from './environment-check'
import { VoiceConciergeService } from './voice-concierge-service'

function createFakeDaemon() {
  const listeners = new Set<(event: DaemonEvent) => void>()
  const writes: Array<Record<string, unknown>> = []
  let killed: string[] = []
  const host: SessionHost = {
    request: vi.fn(async (method: string, params: Record<string, unknown>) => {
      if (method === 'spawnPipe') return { sessionId: 'concierge-sess-1' }
      if (method === 'write') {
        for (const line of String(params.data).split('\n')) {
          if (line.trim()) writes.push(JSON.parse(line) as Record<string, unknown>)
        }
        return { ok: true }
      }
      if (method === 'kill') {
        killed.push(String(params.sessionId))
        return { ok: true }
      }
      throw new Error(`unexpected daemon method ${method}`)
    }) as unknown as SessionHost['request'],
    onEvent: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
  const emitFromCodex = (frame: Record<string, unknown>) => {
    const data = `${JSON.stringify(frame)}\n`
    for (const listener of listeners) {
      listener({ event: 'data', sessionId: 'concierge-sess-1', data, offset: 0 })
    }
  }
  return { host, writes, killed, emitFromCodex }
}

const fakeEnv = {
  current: () => ({ checks: [{ tool: 'codex', status: 'ok', signedIn: true }] })
} as unknown as EnvironmentService

describe('VoiceConciergeService', () => {
  it('completes WebRTC handshake, forwards SDP answer, and announces background completion', async () => {
    vi.useFakeTimers()
    try {
      const daemon = createFakeDaemon()
      const sdpReceived = vi.fn()
      const transcriptReceived = vi.fn()
      const service = new VoiceConciergeService({
        home: '/tmp/antumi-test',
        sessions: daemon.host,
        environment: fakeEnv,
        readAuth: async () => ({ type: 'chatgpt', tokens: { access_token: 'tok' } }),
        hooks: {
          changed: () => {},
          sdp: sdpReceived,
          transcript: transcriptReceived,
          action: () => {}
        }
      })

      await service.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n', mode: 'continuous' })
      expect(service.snapshot().status).toBe('starting')

      const initReq = daemon.writes[0]
      expect(initReq?.method).toBe('initialize')
      daemon.emitFromCodex({ id: initReq?.id, result: { codexHome: '/tmp/.codex' } })

      const threadStartReq = daemon.writes.find((w) => w.method === 'thread/start')
      expect(threadStartReq).toBeTruthy()
      daemon.emitFromCodex({ id: threadStartReq?.id, result: { thread: { id: 'thr-1' } } })

      const rtStartReq = daemon.writes.find((w) => w.method === 'thread/realtime/start')
      expect(rtStartReq?.params).toMatchObject({
        threadId: 'thr-1',
        outputModality: 'audio',
        version: 'v3',
        transport: { type: 'webrtc', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
      })

      daemon.emitFromCodex({ method: 'thread/realtime/sdp', params: { threadId: 'thr-1', sdp: 'v=0\r\nanswer' } })
      expect(sdpReceived).toHaveBeenCalledWith({ threadId: 'thr-1', sdp: 'v=0\r\nanswer' })

      daemon.emitFromCodex({ method: 'thread/realtime/started', params: { threadId: 'thr-1', version: 'v3' } })
      expect(service.snapshot().status).toBe('active')

      // Background conversation finishes a turn -> debounced appendSpeech
      const convBefore = {
        id: '11111111-1111-4111-8111-111111111111',
        title: '修复登录页',
        agent: 'claude',
        sessionId: 's1',
        updatedAt: 1000,
        chat: { turn: 'running', request: null }
      } as unknown as Conversation
      const convAfter = {
        ...convBefore,
        updatedAt: 2000,
        lastTurn: { stageId: 'st-1', id: 't-1', endedAt: 2000, state: 'completed' },
        chat: { turn: 'idle', request: null }
      } as unknown as Conversation

      service.seed([convBefore], [] as Task[])
      service.conversationChanged(convAfter, null)
      vi.advanceTimersByTime(1300)

      const speechReq = daemon.writes.find((w) => w.method === 'thread/realtime/appendSpeech')
      expect(speechReq?.params).toMatchObject({
        threadId: 'thr-1'
      })
      expect(String((speechReq?.params as { text: string }).text)).toContain('修复登录页')

      await service.stop()
      expect(service.snapshot().status).toBe('off')
      expect(daemon.killed).toContain('concierge-sess-1')
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects start when Codex is not signed in with ChatGPT', async () => {
    const daemon = createFakeDaemon()
    const service = new VoiceConciergeService({
      home: '/tmp/antumi-test',
      sessions: daemon.host,
      environment: fakeEnv,
      readAuth: async () => ({ type: 'api-key' }),
      hooks: { changed: () => {}, sdp: () => {}, transcript: () => {}, action: () => {} }
    })

    await expect(service.start({ sdp: 'v=0' })).rejects.toThrow(/ChatGPT/)
    expect(service.snapshot().available).toBe(false)
    expect(service.snapshot().codex).toMatchObject({
      cliInstalled: true,
      authType: 'api-key'
    })
  })

  it('reports structured Codex CLI and auth diagnostics in status()', async () => {
    const daemon = createFakeDaemon()
    const changed = vi.fn()
    let envChecks: Array<{ tool: string; status: string; version?: string | null; path?: string | null }> = [
      { tool: 'codex', status: 'missing', version: null, path: null }
    ]
    let authResult: Awaited<ReturnType<typeof import('./agents/codex/codex-auth').readCodexAuth>> = null
    const service = new VoiceConciergeService({
      home: '/tmp/antumi-test',
      sessions: daemon.host,
      environment: { current: () => ({ checks: envChecks }) } as unknown as EnvironmentService,
      readAuth: async () => authResult,
      hooks: { changed, sdp: () => {}, transcript: () => {}, action: () => {} }
    })

    const missing = await service.status()
    expect(missing.available).toBe(false)
    expect(missing.codex).toEqual({ cliInstalled: false, cliVersion: null, cliPath: null, authType: 'none' })
    expect(changed).toHaveBeenCalledTimes(1)

    envChecks = [{ tool: 'codex', status: 'ok', version: '0.156.1', path: '/usr/local/bin/codex' }]
    authResult = { type: 'chatgpt', tokens: { access_token: 'tok' } }
    const ready = await service.status()
    expect(ready.available).toBe(true)
    expect(ready.unavailableReason).toBeNull()
    expect(ready.codex).toEqual({
      cliInstalled: true,
      cliVersion: '0.156.1',
      cliPath: '/usr/local/bin/codex',
      authType: 'chatgpt'
    })
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('injects persisted memories, custom dictionary, and auto terms into realtime prompt and hot-syncs live updates', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    const home = mkdtempSync(path.join(tmpdir(), 'antumi-vc-svc-'))
    try {
      const daemon = createFakeDaemon()
      const profileChanged = vi.fn()
      const service = new VoiceConciergeService({
        home,
        sessions: daemon.host,
        environment: fakeEnv,
        autoTerms: () => ['antumi', '代码审查员'],
        readAuth: async () => ({ type: 'chatgpt', tokens: { access_token: 'tok' } }),
        hooks: { changed: () => {}, sdp: () => {}, transcript: () => {}, action: () => {}, profileChanged }
      })

      await service.saveMemory({ text: '默认派活优先用 Claude Code' })
      await service.saveDictionaryEntry({ term: 'Antumi', aliases: ['安图米'], note: '主项目' })
      await service.setInstructions('汇报尽量一句话说完')

      await service.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' })
      const initReq = daemon.writes[0]
      daemon.emitFromCodex({ id: initReq?.id, result: {} })
      const threadStartReq = daemon.writes.find((w) => w.method === 'thread/start')
      daemon.emitFromCodex({ id: threadStartReq?.id, result: { thread: { id: 'thr-2' } } })

      const rtStartReq = daemon.writes.find((w) => w.method === 'thread/realtime/start')
      const prompt = String((rtStartReq?.params as { prompt?: string })?.prompt ?? '')
      expect(prompt).toContain('默认派活优先用 Claude Code')
      expect(prompt).toContain('Antumi（常见误听/同音：安图米）：主项目')
      expect(prompt).toContain('代码审查员')
      expect(prompt).toContain('汇报尽量一句话说完')

      daemon.emitFromCodex({ method: 'thread/realtime/started', params: { threadId: 'thr-2', version: 'v3' } })
      await service.saveDictionaryEntry({ term: 'worktree', aliases: ['工作树'] })
      const hotSync = daemon.writes.find((w) => w.method === 'thread/realtime/appendText')
      expect(hotSync?.params).toMatchObject({ threadId: 'thr-2', role: 'developer' })
      expect(String((hotSync?.params as { text?: string })?.text)).toContain('worktree')
      expect(profileChanged).toHaveBeenCalled()

      await service.stop()
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('keeps realtime v3 outputModality=audio when Volcengine TTS is active', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    const { CredentialStore } = await import('./credential-store')
    const home = mkdtempSync(path.join(tmpdir(), 'antumi-vc-volc-'))
    try {
      const daemon = createFakeDaemon()
      const credentials = new CredentialStore(path.join(home, 'credentials.json'))
      const service = new VoiceConciergeService({
        home,
        sessions: daemon.host,
        environment: fakeEnv,
        credentials,
        readAuth: async () => ({ type: 'chatgpt', tokens: { access_token: 'tok' } }),
        hooks: { changed: () => {}, sdp: () => {}, transcript: () => {}, action: () => {} }
      })

      await service.setTtsSettings({
        engine: 'volcengine',
        volcengine: { secret: 'volc-test-key' }
      })

      await service.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' })
      const initReq = daemon.writes[0]
      daemon.emitFromCodex({ id: initReq?.id, result: {} })
      const threadStartReq = daemon.writes.find((w) => w.method === 'thread/start')
      daemon.emitFromCodex({ id: threadStartReq?.id, result: { thread: { id: 'thr-volc' } } })

      const rtStartReq = daemon.writes.find((w) => w.method === 'thread/realtime/start')
      expect(rtStartReq?.params).toMatchObject({
        threadId: 'thr-volc',
        outputModality: 'audio',
        version: 'v3'
      })

      await service.stop()
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('mounts selected external MCP servers into codex app-server and announces their presence in realtime prompt', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const path = await import('node:path')
    const home = mkdtempSync(path.join(tmpdir(), 'antumi-vc-mcp-'))
    try {
      const daemon = createFakeDaemon()
      const profileChanged = vi.fn()
      const service = new VoiceConciergeService({
        home,
        sessions: daemon.host,
        environment: fakeEnv,
        userMcp: (selected) => {
          const all = [
            { name: 'aurora', type: 'stdio' as const, command: 'node', args: ['mcp.mjs', '--home', home, '--run', 'aurora', '--announce'] },
            { name: 'docs', type: 'http' as const, url: 'https://mcp.example.com/mcp' }
          ]
          return selected === null ? all : all.filter((s) => selected.includes(s.name))
        },
        readAuth: async () => ({ type: 'chatgpt', tokens: { access_token: 'tok' } }),
        hooks: { changed: () => {}, sdp: () => {}, transcript: () => {}, action: () => {}, profileChanged }
      })

      // Default profile.mcpServers === null mounts all Codex MCP servers.
      await service.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' })
      const spawnCall = (daemon.host.request as ReturnType<typeof vi.fn>).mock.calls.find(([method]) => method === 'spawnPipe')
      const spawnedArgs = (spawnCall?.[1] as { args: string[] }).args
      expect(spawnedArgs).toContain('mcp_servers.aurora={command="node",args=["mcp.mjs","--home",' + JSON.stringify(home) + ',"--run","aurora","--announce"]}')
      expect(spawnedArgs).toContain('mcp_servers.docs={url="https://mcp.example.com/mcp"}')

      const initReq = daemon.writes[0]
      daemon.emitFromCodex({ id: initReq?.id, result: {} })
      const threadStartReq = daemon.writes.find((w) => w.method === 'thread/start')
      daemon.emitFromCodex({ id: threadStartReq?.id, result: { thread: { id: 'thr-mcp' } } })
      const rtStartReq = daemon.writes.find((w) => w.method === 'thread/realtime/start')
      const prompt = String((rtStartReq?.params as { prompt?: string })?.prompt ?? '')
      expect(prompt).toContain('已挂载外部 MCP 工具服务器')
      expect(prompt).toContain('aurora')
      expect(prompt).toContain('docs')

      // Narrowing to only ['aurora'] persists and excludes 'docs' on next start.
      const updated = await service.setMcpServers(['aurora'])
      expect(updated.mcpServers).toEqual(['aurora'])
      expect(profileChanged).toHaveBeenCalled()
      await service.stop()

      await service.start({ sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' })
      const secondSpawn = (daemon.host.request as ReturnType<typeof vi.fn>).mock.calls.filter(([method]) => method === 'spawnPipe')[1]
      const secondArgs = (secondSpawn?.[1] as { args: string[] }).args
      expect(secondArgs.some((a) => a.startsWith('mcp_servers.aurora='))).toBe(true)
      expect(secondArgs.some((a) => a.startsWith('mcp_servers.docs='))).toBe(false)

      await service.stop()
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})
