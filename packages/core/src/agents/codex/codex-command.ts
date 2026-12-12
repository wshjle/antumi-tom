import { RESERVED_MCP_SERVER_NAME, SHOW_PREVIEW_TOOL } from '@antumi/protocol'
import type { AgentCommand, AgentMcpServer } from '../../agent-command'
import { startNote } from '../../agent-prompt'
import type { AgentLaunch } from '../agent-adapter'
import { codexProviderLaunch } from './codex-provider'
import { lockedCodexCommand } from './codex-lockdown'

// The ChatGPT app's own browser, which its unified-computer-use plugin gives every Codex as the
// cua_repl MCP server: beside Antumi's browser tools Codex reached for it first, and its policy,
// kept in that app, refuses a Codex that Antumi runs. A whole entry, disabled, overrides the
// plugin's; enabled=false alone is an incomplete server that Codex refuses to start with, and a
// whole one is harmless where the plugin is not installed.
const HIDDEN_CODEX_BROWSERS: readonly string[] = ['-c', 'mcp_servers.cua_repl={command="/usr/bin/true",enabled=false}']

// Codex may defer the tool description until the model looks for a preview tool.
export const CODEX_PREVIEW_NOTE = `在 Antumi 里交付供用户查看或验收的 HTML 页面、原型、图表或截图时，先确认文件和引用的资源已就绪，再查找并调用 Antumi 的 ${SHOW_PREVIEW_TOOL} 工具，用绝对路径展示成品。一组截图用 files 一次展示。文件放在本会话的项目或工具说明中的产物目录。HTML 页面在回复里也给出可点击的 Markdown 链接，指向实际文件，路径中的空格写成 %20。需要服务运行的页面给出可访问的 HTTP 地址。工具不可用时仍提供真实链接，说明预览限制。仅讨论源码或中间步骤时无需展示。`

// Codex's memories off (AgentLaunch.nativeMemory): neither read into the thread nor written from
// it, whatever the user's config.toml turned on. The locked command already has the feature off,
// in a home of its own.
const NO_CODEX_MEMORIES: readonly string[] = ['-c', 'features.memories=false', '-c', 'memories.generate_memories=false', '-c', 'memories.use_memories=false']

const tomlTable = (values: Record<string, string>) => `{${Object.entries(values).map(([key, value]) => `${JSON.stringify(key)}=${JSON.stringify(value)}`).join(',')}}`

// A whole entry, as an inline table: it replaces one of the same name in the user's config.toml
// rather than merging with it. JSON arrays of strings are TOML arrays too.
function codexServer(server: AgentMcpServer): string {
  return server.type === 'stdio'
    ? `{command=${JSON.stringify(server.command)},args=${JSON.stringify(server.args)}${server.env ? `,env=${tomlTable(server.env)}` : ''}}`
    : `{url=${JSON.stringify(server.url)}}`
}

// app-server takes the thread, sandbox and extra roots over the protocol instead; Antumi's MCP
// server goes in as a config override, as does the start note (the user's vault itself is a
// writable root of each turn, see CodexAppServer). A JSON string is a TOML basic string. A skills
// bundle (AgentLaunch.skills) is not given: Codex reads skills from fixed folders only; the places
// to try are skills.config in its config and the cwds of skills/list (CodexAppServer).
export function codexCommand(launch: AgentLaunch): AgentCommand {
  if (launch.lockdown) return lockedCodexCommand(launch, launch.lockdown)
  const { mcp, userMcp = [], knowledgeBase, instructions, todos = true, provider, preferred, account } = launch
  const note = [startNote({ knowledgeBase, instructions, todos: Boolean(mcp) && todos }), mcp && CODEX_PREVIEW_NOTE].filter(Boolean).join('\n\n')
  const onProvider = provider ? codexProviderLaunch(provider, preferred?.model) : null
  // A provider is reached with a key, not an account: it takes the place of one.
  const env = onProvider ? onProvider.env : account?.env
  return { command: 'codex', ...(env ? { env } : {}), args: [
    'app-server',
    ...(mcp ? ['-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.command=${JSON.stringify(mcp.command)}`, '-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.args=${JSON.stringify(mcp.args)}`, ...(mcp.env ? ['-c', `mcp_servers.${RESERVED_MCP_SERVER_NAME}.env=${tomlTable(mcp.env)}`] : []), ...HIDDEN_CODEX_BROWSERS] : []),
    ...userMcp.flatMap((server) => ['-c', `mcp_servers.${server.name}=${codexServer(server)}`]),
    ...(note ? ['-c', `developer_instructions=${JSON.stringify(note)}`] : []),
    ...(launch.nativeMemory === 'off' ? NO_CODEX_MEMORIES : []),
    ...(onProvider?.args ?? [])
  ] }
}
