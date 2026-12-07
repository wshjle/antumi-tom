import { z } from 'zod'
import { AgentAvatarChoice, AgentProfileFields } from './agent-profile'
import { UploadedAvatar } from './avatar'
import { SquadFields, SquadMember } from './squad'

export const MAX_AGENT_CONFIGURATION_BYTES = 2 * 1024 * 1024
export const MAX_AGENT_CONFIGURATION_ENTRIES = 100
const Id = z.string().uuid()

export const AgentConfigurationTarget = z.object({ kind: z.enum(['profile', 'squad']), id: Id })
export type AgentConfigurationTarget = z.infer<typeof AgentConfigurationTarget>

export const AgentConfiguration = z.object({
  format: z.literal('antumi-agent-configuration'),
  version: z.literal(1),
  target: AgentConfigurationTarget,
  profiles: z.array(AgentProfileFields.omit({ modelProvider: true }).extend({
    id: Id,
    avatar: AgentAvatarChoice.optional()
  })).max(MAX_AGENT_CONFIGURATION_ENTRIES),
  squads: z.array(SquadFields.safeExtend({
    id: Id,
    avatar: UploadedAvatar.optional(),
    members: z.array(SquadMember.omit({ modelProvider: true, profile: true })).min(2).max(5)
  })).max(MAX_AGENT_CONFIGURATION_ENTRIES)
}).refine(({ target, profiles, squads }) => (target.kind === 'profile' ? profiles : squads).some(({ id }) => id === target.id), { path: ['target'] })
export type AgentConfiguration = z.infer<typeof AgentConfiguration>
