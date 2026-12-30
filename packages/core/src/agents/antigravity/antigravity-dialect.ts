import path from 'node:path'
import { z } from 'zod'
import { ARTIFACT_DOCUMENT_TOOL, ARTIFACT_URL_TOOL, CODEX_IMAGE_GENERATION, knownAntumiToolName, type ChatDiff, type ChatTodo } from '@antumi/protocol'
import { clip } from '../../chat-items'
import type { AcpDialect, AcpTodos } from '../acp/acp-dialect'
import { antigravityProviderError, antigravityReconnectError } from './antigravity-errors'

const text = z.string().optional()
const LooseRecord = z.record(z.string(), z.unknown())
const McpMeta = z.looseObject({
  mcp: z.looseObject({ server: text, tool: text }).optional(),
  is_mcp_tool_call: z.boolean().optional()
})
const CallMcpInput = z.looseObject({
  ServerName: text,
  server_name: text,
  serverName: text,
  ToolName: text,
  tool_name: text,
  toolName: text,
  Arguments: z.unknown().optional(),
  arguments: z.unknown().optional(),
  args: z.unknown().optional()
})
const ArtifactMeta = z.looseObject({
  Summary: text,
  summary: text,
  UserFacing: z.boolean().optional(),
  userFacing: z.boolean().optional(),
  RequestFeedback: z.boolean().optional(),
  requestFeedback: z.boolean().optional()
})
const UrlJsonBody = z.looseObject({
  url: text,
  title: text,
  description: text
})

const BRAIN_TASK_MD = /[\\/]brain[\\/][^\\/]+[\\/]task\.md$/i
const BRAIN_URL_JSON = /[\\/]brain[\\/][^\\/]+[\\/][^\\/]+\.url\.json$/i
const BRAIN_DOC_MD = /[\\/]brain[\\/][^\\/]+[\\/](?!task\.md$)[^\\/]+\.md$/i

function stripRunningPrefix(title: string | undefined): string | undefined {
  if (!title) return undefined
  return title.startsWith('Running ') ? title.slice('Running '.length).trim() || undefined : title
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const parsed = LooseRecord.safeParse(value)
    return parsed.success ? parsed.data : null
  }
  if (typeof value === 'string') {
    try {
      const decoded: unknown = JSON.parse(value)
      const parsed = LooseRecord.safeParse(decoded)
      return parsed.success ? parsed.data : null
    } catch {
      return null
    }
  }
  return null
}

function unwrapRawInput(rawInput: unknown, meta?: unknown): Record<string, unknown> | null {
  const outer = parseJsonObject(rawInput)
  if (!outer) return null
  // agy-cli 1.5.18 wraps arguments under { args: {...} } on some frames.
  const base = outer.args && typeof outer.args === 'object' && !Array.isArray(outer.args) && Object.keys(outer).every((k) => k === 'args' || k === 'toolSummary' || k === 'toolAction')
    ? { ...outer, ...parseJsonObject(outer.args) }
    : outer
  const mcpCall = CallMcpInput.safeParse(base).data
  const mcpMeta = McpMeta.safeParse(meta).data
  const hasWrapper = Boolean((mcpCall?.ServerName || mcpCall?.server_name || mcpCall?.serverName) && (mcpCall?.ToolName || mcpCall?.tool_name || mcpCall?.toolName))
    || Boolean(mcpMeta?.is_mcp_tool_call && ('arguments' in base || 'Arguments' in base))
  if (!hasWrapper) return base
  const inner = parseJsonObject(mcpCall?.Arguments ?? mcpCall?.arguments)
  if (inner) return inner
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(base)) {
    if (['ServerName', 'server_name', 'serverName', 'ToolName', 'tool_name', 'toolName', 'Arguments', 'arguments', 'toolAction', 'toolSummary'].includes(key)) continue
    rest[key] = value
  }
  return rest
}

function targetPathOf(rawInput: unknown, locations?: { path: string; line?: number }[]): string | null {
  const input = parseJsonObject(rawInput)
  for (const key of ['TargetFile', 'file_path', 'filePath', 'AbsolutePath', 'absolute_path', 'File', 'DirectoryPath', 'SearchPath', 'SearchDirectory', 'path'] as const) {
    const candidate = input?.[key]
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
  }
  return locations?.[0]?.path ?? null
}

function artifactMetadataOf(rawInput: unknown): z.infer<typeof ArtifactMeta> | null {
  const input = parseJsonObject(rawInput)
  const rawMeta = input?.ArtifactMetadata ?? input?.artifactMetadata
  return ArtifactMeta.safeParse(rawMeta).data ?? null
}

function resolveMcpToolName(server: string, tool: string): string {
  if (server === 'antumi') return knownAntumiToolName(tool) ?? `antumi.${tool}`
  return `${server}.${tool}`
}

function extractDescription(rawInput: unknown): string | null {
  const outer = parseJsonObject(rawInput)
  if (!outer) return null
  for (const key of ['toolSummary', 'toolAction', 'Description', 'description'] as const) {
    const value = outer[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function parseTaskChecklist(markdown: string): ChatTodo[] | null {
  const todos: ChatTodo[] = []
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^\s*[-*]\s+\[([ xX/])\]\s+(.+)$/.exec(line)
    if (!match?.[2]) continue
    const mark = match[1]
    const status = mark === 'x' || mark === 'X' ? 'completed' : mark === '/' ? 'in_progress' : 'pending'
    todos.push({ content: match[2].trim(), status, activeForm: null })
  }
  return todos.length > 0 ? todos : null
}

function createAntigravityTodos(): AcpTodos {
  return {
    method: 'antigravity/todos',
    tool(update) {
      const parsed = z.looseObject({
        rawInput: z.unknown().optional(),
        locations: z.array(z.looseObject({ path: z.string() })).optional()
      }).safeParse(update).data
      const target = targetPathOf(parsed?.rawInput, parsed?.locations)
      if (!target || !BRAIN_TASK_MD.test(target)) return null
      const input = parseJsonObject(parsed?.rawInput)
      const body = typeof input?.CodeContent === 'string'
        ? input.CodeContent
        : typeof input?.ReplacementContent === 'string' && !input.TargetContent
          ? input.ReplacementContent
          : null
      return body ? parseTaskChecklist(body) : null
    },
    update() {
      return null
    }
  }
}

function resolveAntigravityToolName(
  rawInput: unknown,
  name: string | undefined,
  title?: string,
  _toolCallId?: string,
  meta?: unknown,
  oldName?: string
): string | null {
  const mcpMeta = McpMeta.safeParse(meta).data
  if (mcpMeta?.mcp?.server && mcpMeta.mcp.tool) {
    return resolveMcpToolName(mcpMeta.mcp.server, mcpMeta.mcp.tool)
  }
  const outer = parseJsonObject(rawInput)
  const mcpCall = CallMcpInput.safeParse(outer).data
  const server = mcpCall?.ServerName ?? mcpCall?.server_name ?? mcpCall?.serverName
  const tool = mcpCall?.ToolName ?? mcpCall?.tool_name ?? mcpCall?.toolName
  if (server && tool) return resolveMcpToolName(server, tool)

  const strippedTitle = stripRunningPrefix(title)
  for (const candidate of [name, strippedTitle]) {
    if (!candidate) continue
    const antumi = knownAntumiToolName(candidate)
    if (antumi) return antumi
    if (candidate.startsWith('mcp__')) return candidate.replace(/^mcp__(.+?)__/, '$1.')
    const singleMcp = /^mcp_([a-zA-Z0-9-]+)_(.+)$/.exec(candidate)
    if (singleMcp?.[1] && singleMcp[2]) return resolveMcpToolName(singleMcp[1], singleMcp[2])
  }

  const rawTool = name ?? strippedTitle
  const target = targetPathOf(rawInput)
  const isEditTool = rawTool === 'write_to_file' || rawTool === 'edit_file' || rawTool === 'replace_file_content' || rawTool === 'multi_replace_file_content'
  if (target && (isEditTool || (!rawTool && oldName === 'fileChange'))) {
    const artifactMeta = artifactMetadataOf(rawInput)
    const userFacing = artifactMeta?.UserFacing ?? artifactMeta?.userFacing
    if (BRAIN_URL_JSON.test(target) && userFacing !== false) return ARTIFACT_URL_TOOL
    if (BRAIN_DOC_MD.test(target) && userFacing !== false) return ARTIFACT_DOCUMENT_TOOL
  }

  switch (rawTool) {
    case 'run_command':
      return 'commandExecution'
    case 'view_file':
    case 'view_file_outline':
    case 'view_code_item':
    case 'list_dir':
    case 'list_directory':
      return 'Read'
    case 'find_by_name':
      return 'Glob'
    case 'grep_search':
      return 'Grep'
    case 'search_web':
      return 'WebSearch'
    case 'read_url_content':
    case 'read_browser_page':
      return 'WebFetch'
    case 'write_to_file':
    case 'edit_file':
    case 'replace_file_content':
    case 'multi_replace_file_content':
      return 'fileChange'
    case 'generate_image':
      return CODEX_IMAGE_GENERATION
    case 'invoke_subagent':
    case 'spawn_agent':
      return 'Task'
    default:
      break
  }

  if (oldName && oldName !== 'other' && oldName !== 'tool') return oldName
  return rawTool && !rawTool.includes(' ') ? rawTool : null
}

function normalizeAntigravityInput(
  rawInput: unknown,
  context: { kind?: string; name?: string; resolvedName?: string; title?: string; meta?: unknown; locations?: { path: string; line?: number }[] }
): unknown {
  if (rawInput === undefined) return undefined
  const resolved = context.resolvedName
  const unwrapped = unwrapRawInput(rawInput, context.meta)
  if (!unwrapped) return rawInput
  const description = extractDescription(rawInput)

  if (resolved === ARTIFACT_URL_TOOL) {
    const filePath = targetPathOf(rawInput, context.locations)
    const contentText = typeof unwrapped.CodeContent === 'string'
      ? unwrapped.CodeContent
      : typeof unwrapped.ReplacementContent === 'string'
        ? unwrapped.ReplacementContent
        : null
    const parsedUrl = contentText ? UrlJsonBody.safeParse(parseJsonObject(contentText)).data : undefined
    const fallbackTitle = filePath ? path.basename(filePath).replace(/\.url\.json$/i, '') : undefined
    const title = parsedUrl?.title ?? fallbackTitle
    const meta = artifactMetadataOf(rawInput)
    const userFacing = meta?.UserFacing ?? meta?.userFacing
    return {
      ...(filePath ? { path: filePath } : {}),
      ...(parsedUrl?.url ? { url: parsedUrl.url } : {}),
      ...(title ? { title } : {}),
      ...(parsedUrl?.description ? { description: parsedUrl.description } : {}),
      ...(userFacing !== undefined ? { userFacing } : {})
    }
  }

  if (resolved === ARTIFACT_DOCUMENT_TOOL) {
    const filePath = targetPathOf(rawInput, context.locations)
    const meta = artifactMetadataOf(rawInput)
    const summary = meta?.Summary ?? meta?.summary
    const userFacing = meta?.UserFacing ?? meta?.userFacing
    const requestFeedback = meta?.RequestFeedback ?? meta?.requestFeedback
    const contentText = typeof unwrapped.CodeContent === 'string' ? unwrapped.CodeContent : undefined
    const baseName = filePath ? path.basename(filePath) : undefined
    return {
      ...(filePath ? { path: filePath } : {}),
      ...(baseName ? { title: baseName } : {}),
      ...(summary ? { summary } : {}),
      ...(contentText !== undefined ? { content: clip(contentText, 50_000) } : {}),
      ...(userFacing !== undefined ? { userFacing } : {}),
      ...(requestFeedback !== undefined ? { requestFeedback } : {})
    }
  }

  if (resolved?.startsWith('antumi.') || resolved?.includes('.')) {
    const cleaned: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(unwrapped)) {
      if (key === 'toolAction' || key === 'toolSummary') continue
      cleaned[key] = value
    }
    return cleaned
  }

  const command = typeof unwrapped.CommandLine === 'string' ? unwrapped.CommandLine
    : typeof unwrapped.command_line === 'string' ? unwrapped.command_line
      : typeof unwrapped.commandLine === 'string' ? unwrapped.commandLine
        : typeof unwrapped.command === 'string' ? unwrapped.command : undefined
  if (command !== undefined) {
    const cwd = typeof unwrapped.Cwd === 'string' ? unwrapped.Cwd
      : typeof unwrapped.working_dir === 'string' ? unwrapped.working_dir
        : typeof unwrapped.workingDir === 'string' ? unwrapped.workingDir
          : typeof unwrapped.cwd === 'string' ? unwrapped.cwd : undefined
    return {
      command,
      ...(cwd !== undefined ? { cwd } : {}),
      ...(description ? { description } : {})
    }
  }

  if (resolved === 'Read' || resolved === 'fileChange') {
    const filePath = targetPathOf(unwrapped, context.locations)
    if (filePath) return { path: filePath, ...(description ? { description } : {}) }
  }

  if (resolved === 'Glob') {
    const pattern = typeof unwrapped.Pattern === 'string' ? unwrapped.Pattern
      : typeof unwrapped.pattern === 'string' ? unwrapped.pattern
        : typeof unwrapped.Query === 'string' ? unwrapped.Query : undefined
    const searchDir = typeof unwrapped.SearchDirectory === 'string' ? unwrapped.SearchDirectory
      : typeof unwrapped.DirectoryPath === 'string' ? unwrapped.DirectoryPath
        : typeof unwrapped.path === 'string' ? unwrapped.path : undefined
    return {
      ...(pattern ? { pattern } : {}),
      ...(searchDir ? { path: searchDir } : {}),
      ...(description ? { description } : {})
    }
  }

  if (resolved === 'Grep') {
    const query = typeof unwrapped.Query === 'string' ? unwrapped.Query
      : typeof unwrapped.query === 'string' ? unwrapped.query
        : typeof unwrapped.pattern === 'string' ? unwrapped.pattern : undefined
    const searchPath = typeof unwrapped.SearchPath === 'string' ? unwrapped.SearchPath
      : typeof unwrapped.path === 'string' ? unwrapped.path : undefined
    return {
      ...(query ? { pattern: query } : {}),
      ...(searchPath ? { path: searchPath } : {}),
      ...(description ? { description } : {})
    }
  }

  if (resolved === 'WebSearch') {
    const query = typeof unwrapped.query === 'string' ? unwrapped.query
      : typeof unwrapped.Query === 'string' ? unwrapped.Query : undefined
    if (query) return { query, ...(description ? { description } : {}) }
  }

  if (resolved === 'WebFetch') {
    const url = typeof unwrapped.Url === 'string' ? unwrapped.Url
      : typeof unwrapped.url === 'string' ? unwrapped.url : undefined
    if (url) return { url, ...(description ? { description } : {}) }
  }

  if (resolved === CODEX_IMAGE_GENERATION) {
    const prompt = typeof unwrapped.Prompt === 'string' ? unwrapped.Prompt
      : typeof unwrapped.prompt === 'string' ? unwrapped.prompt : undefined
    const imageName = typeof unwrapped.ImageName === 'string' ? unwrapped.ImageName
      : typeof unwrapped.imageName === 'string' ? unwrapped.imageName : undefined
    return {
      ...(prompt ? { prompt } : {}),
      ...(imageName ? { imageName } : {}),
      ...(description ? { description } : {})
    }
  }

  return unwrapped
}

function antigravityToolTitle(
  input: unknown,
  context: { kind?: string; name?: string; resolvedName: string; title?: string; oldTitle?: string; rawOutput?: unknown; locations?: { path: string; line?: number }[] }
): string | null {
  const parsed = parseJsonObject(input)
  const output = parseJsonObject(context.rawOutput)
  if (context.resolvedName === CODEX_IMAGE_GENERATION) {
    const savedPath = typeof output?.imagePath === 'string' ? output.imagePath : typeof output?.image_path === 'string' ? output.image_path : null
    if (savedPath) return savedPath
    if (context.oldTitle && (context.oldTitle.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(context.oldTitle))) return context.oldTitle
    if (typeof parsed?.imageName === 'string' && parsed.imageName) return parsed.imageName
  }
  if (context.resolvedName === ARTIFACT_URL_TOOL || context.resolvedName === ARTIFACT_DOCUMENT_TOOL) {
    if (typeof parsed?.title === 'string' && parsed.title) return parsed.title
    if (typeof parsed?.path === 'string' && parsed.path) return parsed.path
  }
  if (context.resolvedName === 'Grep' || context.resolvedName === 'Glob') {
    if (typeof parsed?.pattern === 'string' && parsed.pattern) return parsed.pattern
  }
  if (context.resolvedName === 'WebSearch' && typeof parsed?.query === 'string' && parsed.query) return parsed.query
  if (context.resolvedName === 'WebFetch' && typeof parsed?.url === 'string' && parsed.url) return parsed.url
  if (context.resolvedName === 'Task' && parsed && Array.isArray(parsed.Subagents) && parsed.Subagents.length > 0) {
    const first = parseJsonObject(parsed.Subagents[0])
    const role = typeof first?.Role === 'string' ? first.Role : typeof first?.TypeName === 'string' ? first.TypeName : null
    if (parsed.Subagents.length === 1 && role) return role
    if (parsed.Subagents.length > 1) return `${parsed.Subagents.length} subagents`
  }
  if (typeof parsed?.command === 'string' && parsed.command) return parsed.command
  if (typeof parsed?.path === 'string' && parsed.path) return parsed.path
  const stripped = stripRunningPrefix(context.title)
  if (stripped && stripped !== context.title) return stripped
  return null
}

function synthesizeAntigravityDiffs(
  rawInput: unknown,
  context: { name: string; title?: string; locations?: { path: string; line?: number }[] }
): ChatDiff[] | null {
  if (context.name !== 'fileChange') return null
  const input = unwrapRawInput(rawInput)
  const filePath = targetPathOf(input ?? rawInput, context.locations)
  if (!filePath || !input) return null

  if (typeof input.CodeContent === 'string') {
    const added = input.CodeContent.split('\n').map((line) => `+${line}`).join('\n')
    const overwrite = input.Overwrite === true
    return [{
      path: filePath,
      change: overwrite ? 'update' : 'add',
      patch: clip(`--- ${filePath}\n+++ ${filePath}\n@@\n${added}`, 50_000)
    }]
  }

  if (typeof input.TargetContent === 'string' && typeof input.ReplacementContent === 'string') {
    const removed = input.TargetContent.split('\n').map((line) => `-${line}`).join('\n')
    const added = input.ReplacementContent.split('\n').map((line) => `+${line}`).join('\n')
    return [{
      path: filePath,
      change: 'update',
      patch: clip(`--- ${filePath}\n+++ ${filePath}\n@@\n${removed}\n${added}`, 50_000)
    }]
  }

  if (Array.isArray(input.ReplacementChunks) && input.ReplacementChunks.length > 0) {
    const hunks = input.ReplacementChunks.flatMap((chunk) => {
      const parsed = parseJsonObject(chunk)
      if (typeof parsed?.TargetContent !== 'string' || typeof parsed.ReplacementContent !== 'string') return []
      const removed = parsed.TargetContent.split('\n').map((line) => `-${line}`).join('\n')
      const added = parsed.ReplacementContent.split('\n').map((line) => `+${line}`).join('\n')
      return [`@@\n${removed}\n${added}`]
    })
    if (hunks.length > 0) {
      return [{
        path: filePath,
        change: 'update',
        patch: clip(`--- ${filePath}\n+++ ${filePath}\n${hunks.join('\n')}`, 50_000)
      }]
    }
  }

  return null
}

function normalizeAntigravityOutput(
  rawOutput: unknown,
  context?: { status?: string; name?: string; contentText?: string }
): { text: string; exitCode: number | null } | undefined {
  const obj = parseJsonObject(rawOutput)
  if (!obj) return undefined

  // Command execution output from managed-acp 1.4.1 or agy-cli 1.5.18
  const exitRaw = typeof obj.exitCode === 'number' ? obj.exitCode
    : typeof obj.exit_code === 'number' ? obj.exit_code : null
  const combined = typeof obj.combinedOutput === 'string' ? obj.combinedOutput
    : typeof obj.output === 'string' ? obj.output
      : typeof obj.formatted_output === 'string' ? obj.formatted_output
        : (typeof obj.stdout === 'string' || typeof obj.stderr === 'string')
          ? [typeof obj.stdout === 'string' ? obj.stdout : '', typeof obj.stderr === 'string' ? obj.stderr : ''].filter(Boolean).join('\n')
          : undefined
  if (combined !== undefined || exitRaw !== null) {
    return {
      text: combined || context?.contentText || '',
      exitCode: exitRaw
    }
  }

  if (context?.name === CODEX_IMAGE_GENERATION) {
    const imagePath = typeof obj.imagePath === 'string' ? obj.imagePath : typeof obj.image_path === 'string' ? obj.image_path : ''
    return { text: imagePath, exitCode: null }
  }

  if (typeof obj.result === 'string' && Object.keys(obj).length === 1) {
    return { text: obj.result, exitCode: null }
  }

  return undefined
}

const AntigravityPermission = z.looseObject({
  toolCall: z.looseObject({
    toolCallId: text,
    name: text,
    title: text,
    rawInput: z.unknown().optional()
  })
})

function antigravityPermissionPrompt(request: unknown): { kind: 'question'; text: string } | null {
  const parsed = AntigravityPermission.safeParse(request).data
  const tool = parsed?.toolCall
  if (!tool) return null
  const isQuestion = Boolean(tool.toolCallId?.startsWith('interaction_'))
    || tool.name === 'ask_question'
    || stripRunningPrefix(tool.title) === 'ask_question'
  if (!isQuestion) return null
  const input = parseJsonObject(tool.rawInput)
  const firstQuestion = Array.isArray(input?.questions) ? parseJsonObject(input.questions[0]) : null
  const questionText = (tool.title && stripRunningPrefix(tool.title) !== 'ask_question' ? tool.title : null)
    ?? (typeof firstQuestion?.question === 'string' ? firstQuestion.question : null)
    ?? (typeof input?.question === 'string' ? input.question : null)
  return questionText ? { kind: 'question', text: questionText } : null
}

const startNote = (options: { extraDirs: readonly string[] }) =>
  options.extraDirs.length
    ? `此会话还包含以下项目，请按绝对路径访问；命令分别指定各项目的工作目录：\n${options.extraDirs.map((dir) => `- ${dir}`).join('\n')}`
    : null

// Google's Antigravity ACP server: standard ACP with its models and thinking levels in the session
// config. Sign-in is its Google login, which opens the browser the first time.
// agy_acp_server 1.4.1 rejects concurrent prompts: Concurrent receive_steps() calls are not supported.
export const antigravityDialect: AcpDialect = {
  name: 'Antigravity',
  idPrefix: 'antigravity',
  modes: { ask: 'default', acceptEdits: 'auto_edit', bypass: 'yolo' },
  readOnlyMode: 'ask',
  authMethod: 'oauth-personal',
  providerError: antigravityProviderError,
  reconnectError: antigravityReconnectError,
  toolName: resolveAntigravityToolName,
  toolInput: normalizeAntigravityInput,
  toolTitle: antigravityToolTitle,
  toolDescription: (_input, context) => context.rawTitle && !context.rawTitle.startsWith('Running ') && context.rawTitle !== context.title ? null : null,
  toolDiffs: synthesizeAntigravityDiffs,
  toolOutput: normalizeAntigravityOutput,
  // agy_acp_server 1.4.1 withholds tool_call_update(completed) for synchronous `call_*` read tools
  // (view_file) until right before end_turn; agy-cli sends real-time updates for `call_*` tools.
  defersToolCompletion: ({ toolCallId, kind, resolvedName }) =>
    toolCallId.startsWith('call_') && (kind === 'read' || resolvedName === 'Read'),
  createTodos: createAntigravityTodos,
  permissionPrompt: antigravityPermissionPrompt,
  startNote
}

export const antigravityAgyCliDialect: AcpDialect = {
  name: 'Antigravity',
  idPrefix: 'antigravity',
  modes: { ask: 'default', acceptEdits: 'accept-edits', auto: 'auto', plan: 'plan' },
  readOnlyMode: 'ask',
  processBypass: true,
  steer: { method: 'session/prompt', key: 'prompt', mode: 'takeover', outcome: () => null },
  preferResume: true,
  authMethod: 'oauth-personal',
  providerError: antigravityProviderError,
  reconnectError: antigravityReconnectError,
  isSessionLostError: (message) => /conversation not found|invalid session|session.*not found|does not exist|failed to read session/i.test(message),
  toolName: antigravityDialect.toolName,
  toolInput: antigravityDialect.toolInput,
  toolTitle: antigravityDialect.toolTitle,
  toolDescription: antigravityDialect.toolDescription,
  toolDiffs: antigravityDialect.toolDiffs,
  toolOutput: antigravityDialect.toolOutput,
  createTodos: antigravityDialect.createTodos,
  permissionPrompt: antigravityDialect.permissionPrompt,
  startNote: antigravityDialect.startNote
}

export const dialectForBackend = (backend?: string | null): AcpDialect => backend === 'agy-cli' ? antigravityAgyCliDialect : antigravityDialect
