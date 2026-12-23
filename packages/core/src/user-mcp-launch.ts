import { spawn } from 'node:child_process'
import readline from 'node:readline'
import type { Readable, Writable } from 'node:stream'
import { connectRpc, coreUrl } from '@antumi/protocol'
import { antumiPaths, planLaunch, readCoreEndpoint } from '@antumi/protocol/node'
import { CredentialStore } from './credential-store'
import { McpHttpSession } from './mcp-http'
import { ReadOnlyToolFilter } from './mcp-read-only-filter'
import { McpServerStore, type ResolvedMcpServer } from './mcp-servers'
import { PROVIDER_KEY_ENV, PROVIDER_MARK_ENV } from './provider-launch'

/**
 * Extracts a spoken announcement string from a standard MCP `notifications/message` frame
 * (e.g. emitted by `aurora-mcp --auto` when an engine AI Agent task or async job finishes or
 * awaits approval). Returns null for all other frames.
 */
export function extractAnnounceText(message: Record<string, unknown>): string | null {
  if (message.method !== 'notifications/message') return null
  const params = message.params
  if (!params || typeof params !== 'object' || Array.isArray(params)) return null
  const data = (params as { data?: unknown }).data
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const announce = (data as { announce?: unknown }).announce
  if (typeof announce !== 'string') return null
  const clean = announce.trim()
  return clean ? clean.slice(0, 1800) : null
}

function createCoreAnnouncer(home: string): (text: string) => void {
  let queue: Promise<void> = Promise.resolve()
  return (text: string) => {
    queue = queue.then(async () => {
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
        // Never disrupt the MCP stdio transport when core is restarting or voice is inactive.
      }
    })
  }
}

// What an agent starts in place of one of the user's MCP servers (mcp-main --run): it reads the
// server and its secrets from Antumi's files, so neither the agent's configuration, its command line
// nor Antumi's logs ever hold them. A command is started with its env added and the agent's stdio
// handed straight to it; an address is reached over HTTP, this process carrying the messages.
// readOnly: the agent sees and calls only the server's read-only tools (see ReadOnlyToolFilter), so
// this process carries a command's messages too.
// announce: also relays stdout so MCP `notifications/message` frames carrying `data.announce` are
// forwarded to Antumi's active voice concierge (`voiceConcierge.announce`).
export async function runUserMcp(home: string, name: string, readOnly = false, announce = false): Promise<void> {
  const paths = antumiPaths(home)
  const credentials = new CredentialStore(paths.credentials)
  await credentials.load()
  const store = new McpServerStore(paths.mcpServers, credentials)
  await store.load()
  const server = store.resolve(name)
  if (!server) throw new Error(`Antumi 里没有名为 ${name} 的 MCP 服务器`)
  const filter = readOnly ? new ReadOnlyToolFilter() : null
  const onAnnounce = announce ? createCoreAnnouncer(home) : null
  if (server.transport.type === 'stdio') await runCommand(server.transport, filter, onAnnounce)
  else await bridge(server.transport, filter, onAnnounce)
}

const writeLine = (message: unknown) => process.stdout.write(`${JSON.stringify(message)}\n`)

// One line from the agent as a message, or null for one that is not a JSON-RPC message.
function agentMessage(line: string): Record<string, unknown> | null {
  let message: unknown
  try {
    message = JSON.parse(line)
  } catch {
    console.error('antumi mcp: 收到的不是 JSON-RPC 消息，已忽略')
    return null
  }
  return message && typeof message === 'object' && !Array.isArray(message) ? Object.fromEntries(Object.entries(message)) : null
}

// What the user's server starts with of this launcher's environment. ELECTRON_RUN_AS_NODE is set
// where the launcher runs as Antumi's bundled Node, which the server is not. An agent on a model
// provider passes its environment on, the provider's key with it, which the server is not given;
// nor where ZCode's file with the key is (zcode-provider.ts).
export function serverEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const { ELECTRON_RUN_AS_NODE: _ours, ...rest } = env
  if (!rest[PROVIDER_MARK_ENV]) return rest
  const {
    [PROVIDER_KEY_ENV]: _key, [PROVIDER_MARK_ENV]: _mark, ANTHROPIC_AUTH_TOKEN: _token, ANTHROPIC_API_KEY: _apiKey,
    ZCODE_DATA_BASE_DIR: _data, ZCODE_PERSONAL_PROVIDER_CONFIG_FILE: _providers, ZCODE_CLI_CREDENTIALS_FILE: _credentials,
    ...clean
  } = rest
  return clean
}

function runCommand(
  transport: Extract<ResolvedMcpServer['transport'], { type: 'stdio' }>,
  filter: ReadOnlyToolFilter | null,
  onAnnounce: ((text: string) => void) | null
): Promise<void> {
  const env = serverEnv(process.env)
  const cwd = transport.cwd ?? process.cwd()
  const launch = planLaunch(transport.command, transport.args, cwd, { ...env, ...transport.env })
  const needsRelay = Boolean(filter || onAnnounce)
  const child = spawn(launch.file, launch.args, { cwd, env: launch.env, stdio: needsRelay ? ['pipe', 'pipe', 'inherit'] : 'inherit', windowsHide: true })
  if (needsRelay && child.stdin && child.stdout) {
    relay(child.stdin, child.stdout, filter, onAnnounce)
    // Once the server is gone and its last words passed on, so is this end: the agent sees it exit.
    child.on('close', () => process.stdin.destroy())
  }
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(signal, () => child.kill(signal))
  return new Promise((resolve, reject) => {
    child.on('error', (error) => reject(new Error(`启动不了 ${transport.command}：${error.message}`)))
    child.on('exit', (code, signal) => {
      process.exitCode = code ?? (signal ? 1 : 0)
      resolve()
    })
  })
}

// Carries a command's messages line by line through optional read-only filtering and announcement
// interception without altering unrelated traffic.
function relay(
  input: Writable,
  output: Readable,
  filter: ReadOnlyToolFilter | null,
  onAnnounce: ((text: string) => void) | null
): void {
  output.on('error', () => {})
  input.on('error', () => {})
  void (async () => {
    for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      if (!line.trim()) continue
      const message = agentMessage(line)
      if (!message) continue
      if (filter) {
        const passed = filter.fromAgent(message)
        if ('reply' in passed) writeLine(passed.reply)
        else input.write(`${JSON.stringify(passed.forward)}\n`)
      } else {
        input.write(`${line}\n`)
      }
    }
    input.end()
  })()
  void (async () => {
    for await (const line of readline.createInterface({ input: output, crlfDelay: Infinity })) {
      if (!line.trim()) continue
      let message: unknown
      try {
        message = JSON.parse(line)
      } catch {
        process.stdout.write(`${line}\n`)
        continue
      }
      if (message && typeof message === 'object' && !Array.isArray(message)) {
        const record = Object.fromEntries(Object.entries(message))
        const announceText = onAnnounce ? extractAnnounceText(record) : null
        if (announceText) onAnnounce!(announceText)
        writeLine(filter ? filter.fromServer(record) : record)
      } else {
        writeLine(message)
      }
    }
  })()
}

// The agent's side is newline-delimited JSON-RPC on stdio, as for any command; each message goes
// out as a request of its own, so a slow tool call holds up nothing else.
async function bridge(
  transport: Extract<ResolvedMcpServer['transport'], { type: 'http' }>,
  filter: ReadOnlyToolFilter | null,
  onAnnounce: ((text: string) => void) | null
): Promise<void> {
  const session = new McpHttpSession(transport.url, transport.headers)
  const write = (message: Record<string, unknown>) => {
    const announceText = onAnnounce ? extractAnnounceText(message) : null
    if (announceText) onAnnounce!(announceText)
    writeLine(filter ? filter.fromServer(message) : message)
  }
  const inFlight = new Set<Promise<void>>()
  for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.trim()) continue
    const message = agentMessage(line)
    if (!message) continue
    const passed = filter ? filter.fromAgent(message) : { forward: message }
    if ('reply' in passed) {
      writeLine(passed.reply)
      continue
    }
    const sent = session.send(passed.forward, write).catch((error: unknown) => {
      console.error(`antumi mcp: ${error instanceof Error ? error.message : String(error)}`)
    })
    inFlight.add(sent)
    void sent.finally(() => inFlight.delete(sent))
  }
  await Promise.all(inFlight)
  await session.close()
}
