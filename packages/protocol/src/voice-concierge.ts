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

export const VoiceConciergeProfile = z.object({
  memories: z.array(VoiceConciergeMemory),
  dictionary: z.array(VoiceConciergeDictionaryEntry),
  instructions: z.string().max(2000),
  defaultPermissionMode: ChatPermissionMode.catch('bypass').default('bypass')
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
