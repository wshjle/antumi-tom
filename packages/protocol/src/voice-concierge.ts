import { z } from 'zod'
import { ChatPermissionMode } from './chat'
export {
  VOLCENGINE_LANGUAGE_PRESETS,
  VOLCENGINE_SPEAKER_PRESETS,
  findVolcengineDialectLabel,
  type VolcengineLanguagePreset,
  type VolcengineSpeakerPreset
} from './volcengine-voices'

export const VoiceConciergeMode = z.enum(['continuous', 'push-to-talk'])
export type VoiceConciergeMode = z.infer<typeof VoiceConciergeMode>

export const VoiceConciergeStatus = z.enum(['off', 'starting', 'active', 'error'])
export type VoiceConciergeStatus = z.infer<typeof VoiceConciergeStatus>

export const VoiceConciergeActivity = z.enum(['idle', 'listening', 'thinking', 'speaking'])
export type VoiceConciergeActivity = z.infer<typeof VoiceConciergeActivity>

export const VoiceConciergeTarget = z.object({
  kind: z.enum(['conversation', 'task']),
  id: z.string().min(1)
})
export type VoiceConciergeTarget = z.infer<typeof VoiceConciergeTarget>

export const VoiceConciergeActionKind = z.enum(['message', 'conversation', 'task', 'approval', 'question', 'memory', 'dictionary'])
export type VoiceConciergeActionKind = z.infer<typeof VoiceConciergeActionKind>

export const VoiceConciergeActionInput = z.object({
  kind: VoiceConciergeActionKind,
  summary: z.string().trim().min(1).max(300),
  target: VoiceConciergeTarget.optional()
})
export type VoiceConciergeActionInput = z.infer<typeof VoiceConciergeActionInput>

export const VoiceConciergeAction = VoiceConciergeActionInput.extend({
  id: z.string().min(1),
  at: z.number().int()
})
export type VoiceConciergeAction = z.infer<typeof VoiceConciergeAction>

export const VoiceConciergeTranscript = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  done: z.boolean(),
  at: z.number().int()
})
export type VoiceConciergeTranscript = z.infer<typeof VoiceConciergeTranscript>

export const MAX_VOICE_CONCIERGE_MEMORIES = 60
export const MAX_VOICE_CONCIERGE_DICTIONARY = 200

export const VoiceConciergeMemory = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1).max(300),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type VoiceConciergeMemory = z.infer<typeof VoiceConciergeMemory>

export const VoiceConciergeDictionaryEntry = z.object({
  id: z.string().min(1),
  term: z.string().trim().min(1).max(120),
  aliases: z.array(z.string().trim().min(1).max(80)).max(20),
  note: z.string().trim().max(200).optional(),
  createdAt: z.number().int(),
  updatedAt: z.number().int()
})
export type VoiceConciergeDictionaryEntry = z.infer<typeof VoiceConciergeDictionaryEntry>

export const DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT = 'https://voice.cn-beijing.volces.com/api/v3/text-to-speech/{voice_id}/streaming'
export const DEFAULT_VOLCENGINE_TTS3_WS_ENDPOINT = 'wss://voice.cn-beijing.volces.com/api/v3/text-to-speech/{voice_id}/streaming-input'
export const DEFAULT_VOLCENGINE_TTS3_MODEL_ID = 'doubao-seed-tts-3.0'
export const DEFAULT_VOLCENGINE_TTS3_SPEAKER = 'multi_female_tuanzi_v3_uranus_bigtts'

export const DEFAULT_VOLCENGINE_TTS_ENDPOINT = 'wss://openspeech.bytedance.com/api/v3/tts/bidirection'
export const DEFAULT_VOLCENGINE_HTTP_ENDPOINT = 'https://openspeech.bytedance.com/api/v3/tts/unidirectional'
export const DEFAULT_VOLCENGINE_RESOURCE_ID = DEFAULT_VOLCENGINE_TTS3_MODEL_ID
export const DEFAULT_VOLCENGINE_SPEAKER = DEFAULT_VOLCENGINE_TTS3_SPEAKER

export function isVolcengineTts3Resource(resourceId: string): boolean {
  const normalized = resourceId.trim().toLowerCase()
  return normalized === 'doubao-seed-tts-3.0' || normalized === 'seed-tts-3.0' || normalized.includes('tts-3.0')
}

export const VoiceConciergeTtsEngine = z.enum(['codex', 'volcengine'])
export type VoiceConciergeTtsEngine = z.infer<typeof VoiceConciergeTtsEngine>

export const VolcengineAuthMode = z.enum(['api-key', 'app-access'])
export type VolcengineAuthMode = z.infer<typeof VolcengineAuthMode>

export const VOLCENGINE_RESOURCE_PRESETS = [
  { id: 'doubao-seed-tts-3.0', label: '豆包语音合成 3.0 (doubao-seed-tts-3.0)', series: 'seed-tts-3.0' as const },
  { id: 'seed-tts-2.0', label: '豆包语音合成 2.0 (seed-tts-2.0)', series: 'seed-tts-2.0' as const },
  { id: 'seed-tts-1.0', label: '豆包语音合成 1.0 (seed-tts-1.0)', series: 'seed-tts-1.0' as const },
  { id: 'seed-icl-2.0', label: '豆包声音复刻 2.0 (seed-icl-2.0)', series: 'custom' as const },
  { id: 'seed-icl-1.0', label: '豆包声音复刻 1.0 (seed-icl-1.0)', series: 'custom' as const }
] as const

export const VolcengineTtsConfig = z.object({
  authMode: VolcengineAuthMode.catch('api-key').default('api-key'),
  appId: z.string().trim().max(128).catch('').default(''),
  hasSecret: z.boolean().catch(false).default(false),
  resourceId: z.string().trim().min(1).max(128).catch(DEFAULT_VOLCENGINE_RESOURCE_ID).default(DEFAULT_VOLCENGINE_RESOURCE_ID),
  speaker: z.string().trim().min(1).max(200).catch(DEFAULT_VOLCENGINE_SPEAKER).default(DEFAULT_VOLCENGINE_SPEAKER),
  languageCode: z.string().trim().min(1).max(64).catch('auto').default('auto'),
  styleInstruction: z.string().trim().max(120).catch('').default(''),
  speechRate: z.number().int().min(-50).max(100).catch(0).default(0),
  endpoint: z.string().trim().min(1).max(512).catch(DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT).default(DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT)
})
export type VolcengineTtsConfig = z.infer<typeof VolcengineTtsConfig>

export const DEFAULT_VOLCENGINE_TTS_CONFIG: VolcengineTtsConfig = VolcengineTtsConfig.parse({})

export const VoiceConciergeTtsSettings = z.object({
  engine: VoiceConciergeTtsEngine.catch('codex').default('codex'),
  volcengine: VolcengineTtsConfig.catch(DEFAULT_VOLCENGINE_TTS_CONFIG).default(DEFAULT_VOLCENGINE_TTS_CONFIG)
})
export type VoiceConciergeTtsSettings = z.infer<typeof VoiceConciergeTtsSettings>

export const DEFAULT_VOICE_CONCIERGE_TTS_SETTINGS: VoiceConciergeTtsSettings = VoiceConciergeTtsSettings.parse({})

export const VoiceConciergeTtsSettingsInput = z.object({
  engine: VoiceConciergeTtsEngine,
  volcengine: z.object({
    authMode: VolcengineAuthMode.optional(),
    appId: z.string().trim().max(128).optional(),
    // When provided and non-empty, stored in core's CredentialStore (0600); omitted keeps existing secret.
    secret: z.string().trim().max(4096).optional(),
    clearSecret: z.boolean().optional(),
    resourceId: z.string().trim().min(1).max(128).optional(),
    speaker: z.string().trim().min(1).max(200).optional(),
    languageCode: z.string().trim().min(1).max(64).optional(),
    styleInstruction: z.string().trim().max(120).optional(),
    speechRate: z.number().int().min(-50).max(100).optional(),
    endpoint: z.string().trim().min(1).max(512).optional()
  }).optional()
})
export type VoiceConciergeTtsSettingsInput = z.infer<typeof VoiceConciergeTtsSettingsInput>

export const CodexVoiceOption = z.object({
  voice: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  accent: z.string().nullable(),
  previewUrl: z.string().nullable()
})
export type CodexVoiceOption = z.infer<typeof CodexVoiceOption>

export const VoiceConciergeProfile = z.object({
  memories: z.array(VoiceConciergeMemory),
  dictionary: z.array(VoiceConciergeDictionaryEntry),
  instructions: z.string().max(2000),
  defaultPermissionMode: ChatPermissionMode.catch('bypass').default('bypass'),
  tts: VoiceConciergeTtsSettings.catch(DEFAULT_VOICE_CONCIERGE_TTS_SETTINGS).default(DEFAULT_VOICE_CONCIERGE_TTS_SETTINGS),
  // null = auto-mount all enabled user MCP servers assigned to Codex; array = explicit allowlist.
  mcpServers: z.array(z.string().min(1).max(64)).max(64).nullable().catch(null).default(null)
})
export type VoiceConciergeProfile = z.infer<typeof VoiceConciergeProfile>

export const VoiceConciergeCodexAuth = z.enum(['chatgpt', 'api-key', 'none'])
export type VoiceConciergeCodexAuth = z.infer<typeof VoiceConciergeCodexAuth>

export const VoiceConciergeCodexStatus = z.object({
  cliInstalled: z.boolean().nullable(),
  cliVersion: z.string().nullable(),
  cliPath: z.string().nullable(),
  authType: VoiceConciergeCodexAuth
})
export type VoiceConciergeCodexStatus = z.infer<typeof VoiceConciergeCodexStatus>

export const VoiceConciergeState = z.object({
  available: z.boolean(),
  unavailableReason: z.string().nullable(),
  codex: VoiceConciergeCodexStatus.optional(),
  status: VoiceConciergeStatus,
  mode: VoiceConciergeMode,
  muted: z.boolean(),
  activity: VoiceConciergeActivity,
  error: z.string().nullable(),
  threadId: z.string().nullable(),
  transcript: VoiceConciergeTranscript.nullable(),
  lastAction: VoiceConciergeAction.nullable(),
  recentActions: z.array(VoiceConciergeAction),
  startedAt: z.number().int().nullable()
})
export type VoiceConciergeState = z.infer<typeof VoiceConciergeState>
