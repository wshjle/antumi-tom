import { z } from 'zod'
import { ChatPermissionMode } from './chat'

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

export const DEFAULT_VOLCENGINE_TTS_ENDPOINT = 'wss://openspeech.bytedance.com/api/v3/tts/bidirection'
export const DEFAULT_VOLCENGINE_HTTP_ENDPOINT = 'https://openspeech.bytedance.com/api/v3/tts/unidirectional'
export const DEFAULT_VOLCENGINE_RESOURCE_ID = 'seed-tts-2.0'
export const DEFAULT_VOLCENGINE_SPEAKER = 'zh_female_vv_uranus_bigtts'

export const VoiceConciergeTtsEngine = z.enum(['codex', 'volcengine'])
export type VoiceConciergeTtsEngine = z.infer<typeof VoiceConciergeTtsEngine>

export const VolcengineAuthMode = z.enum(['api-key', 'app-access'])
export type VolcengineAuthMode = z.infer<typeof VolcengineAuthMode>

export const VOLCENGINE_RESOURCE_PRESETS = [
  { id: 'seed-tts-2.0', label: '豆包语音合成 2.0 (seed-tts-2.0)', series: 'seed-tts-2.0' as const },
  { id: 'seed-tts-3.0', label: '豆包语音合成 3.0 (seed-tts-3.0)', series: 'seed-tts-2.0' as const },
  { id: 'seed-tts-1.0', label: '豆包语音合成 1.0 (seed-tts-1.0)', series: 'seed-tts-1.0' as const },
  { id: 'seed-icl-2.0', label: '豆包声音复刻 2.0 (seed-icl-2.0)', series: 'custom' as const },
  { id: 'seed-icl-1.0', label: '豆包声音复刻 1.0 (seed-icl-1.0)', series: 'custom' as const }
] as const

export type VolcengineSpeakerPreset = {
  readonly id: string
  readonly name: string
  readonly gender: 'female' | 'male'
  readonly style: string
  readonly series: 'seed-tts-2.0' | 'seed-tts-1.0'
}

export const VOLCENGINE_SPEAKER_PRESETS: readonly VolcengineSpeakerPreset[] = [
  // Seed-TTS 2.0 / 3.0 (uranus_bigtts)
  { id: 'zh_female_vv_uranus_bigtts', name: 'Vivi 2.0', gender: 'female', style: '自然亲切 · 中英混说推荐', series: 'seed-tts-2.0' },
  { id: 'zh_female_xiaohe_uranus_bigtts', name: '小何 2.0', gender: 'female', style: '成熟自然 · 稳重对话', series: 'seed-tts-2.0' },
  { id: 'zh_female_qingxinnvsheng_uranus_bigtts', name: '清新女声 2.0', gender: 'female', style: '清新明快 · 助理感', series: 'seed-tts-2.0' },
  { id: 'zh_female_cancan_uranus_bigtts', name: '知性灿灿 2.0', gender: 'female', style: '知性专业 · 汇报清晰', series: 'seed-tts-2.0' },
  { id: 'zh_female_shuangkuaisisi_uranus_bigtts', name: '爽快思思 2.0', gender: 'female', style: '干练利落 · 节奏明快', series: 'seed-tts-2.0' },
  { id: 'zh_female_linjianvhai_uranus_bigtts', name: '邻家女孩 2.0', gender: 'female', style: '温柔邻家 · 陪伴感', series: 'seed-tts-2.0' },
  { id: 'zh_female_tianmeixiaoyuan_uranus_bigtts', name: '甜美小源 2.0', gender: 'female', style: '甜美轻柔', series: 'seed-tts-2.0' },
  { id: 'zh_female_tianmeitaozi_uranus_bigtts', name: '甜美桃子 2.0', gender: 'female', style: '活泼元气', series: 'seed-tts-2.0' },
  { id: 'zh_female_sajiaoxuemei_uranus_bigtts', name: '撒娇学妹 2.0', gender: 'female', style: '可爱俏皮 · 适合桌宠', series: 'seed-tts-2.0' },
  { id: 'zh_female_peiqi_uranus_bigtts', name: '佩奇猪 2.0', gender: 'female', style: '特色萌系', series: 'seed-tts-2.0' },
  { id: 'zh_male_m191_uranus_bigtts', name: '云舟 2.0', gender: 'male', style: '成熟稳重 · 管家风', series: 'seed-tts-2.0' },
  { id: 'zh_male_taocheng_uranus_bigtts', name: '小天 2.0', gender: 'male', style: '阳光青年 · 自然流畅', series: 'seed-tts-2.0' },
  { id: 'zh_male_liufei_uranus_bigtts', name: '刘飞 2.0', gender: 'male', style: '沉稳播报', series: 'seed-tts-2.0' },
  // Seed-TTS 1.0 (mars_bigtts / moon_bigtts)
  { id: 'zh_female_tianmeitaozi_mars_bigtts', name: '甜美桃子 1.0', gender: 'female', style: '多语种热门', series: 'seed-tts-1.0' },
  { id: 'zh_female_linjianvhai_moon_bigtts', name: '邻家女孩 1.0', gender: 'female', style: '亲切自然', series: 'seed-tts-1.0' },
  { id: 'zh_female_wanwanxiaohe_moon_bigtts', name: '弯弯小何 1.0', gender: 'female', style: '温柔细腻', series: 'seed-tts-1.0' },
  { id: 'zh_female_yuanqinvyou_moon_bigtts', name: '元气女友 1.0', gender: 'female', style: '元气活泼', series: 'seed-tts-1.0' },
  { id: 'zh_female_gaolengyujie_moon_bigtts', name: '高冷御姐 1.0', gender: 'female', style: '干练御姐', series: 'seed-tts-1.0' },
  { id: 'zh_male_yangguangqingnian_moon_bigtts', name: '阳光青年 1.0', gender: 'male', style: '清爽阳光', series: 'seed-tts-1.0' },
  { id: 'zh_male_wennuanahu_moon_bigtts', name: '温暖阿虎 1.0', gender: 'male', style: '温暖厚实', series: 'seed-tts-1.0' },
  { id: 'zh_male_jingqiangkanye_moon_bigtts', name: '京腔侃爷 1.0', gender: 'male', style: '京味幽默', series: 'seed-tts-1.0' }
] as const

export const VolcengineTtsConfig = z.object({
  authMode: VolcengineAuthMode.catch('api-key').default('api-key'),
  appId: z.string().trim().max(128).catch('').default(''),
  hasSecret: z.boolean().catch(false).default(false),
  resourceId: z.string().trim().min(1).max(128).catch(DEFAULT_VOLCENGINE_RESOURCE_ID).default(DEFAULT_VOLCENGINE_RESOURCE_ID),
  speaker: z.string().trim().min(1).max(200).catch(DEFAULT_VOLCENGINE_SPEAKER).default(DEFAULT_VOLCENGINE_SPEAKER),
  speechRate: z.number().int().min(-50).max(100).catch(0).default(0),
  endpoint: z.string().trim().min(1).max(512).catch(DEFAULT_VOLCENGINE_TTS_ENDPOINT).default(DEFAULT_VOLCENGINE_TTS_ENDPOINT)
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
  tts: VoiceConciergeTtsSettings.catch(DEFAULT_VOICE_CONCIERGE_TTS_SETTINGS).default(DEFAULT_VOICE_CONCIERGE_TTS_SETTINGS)
})
export type VoiceConciergeProfile = z.infer<typeof VoiceConciergeProfile>

export const VoiceConciergeState = z.object({
  available: z.boolean(),
  unavailableReason: z.string().nullable(),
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
