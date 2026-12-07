import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  AgentConfiguration, forChannels, MAX_AGENT_CONFIGURATION_BYTES, MAX_AGENT_CONFIGURATION_ENTRIES,
  type AgentConfigurationTarget, type AgentProfile, type AgentProfileAvatar, type Squad, type SquadAvatarSetting
} from '@antumi/protocol'
import { validateProfileAgent, type AgentProfileService } from './agent-profile-service'
import { AgentProfileStore } from './agent-profile-store'
import { requireAvatarImage } from './avatar-image'
import { Rejection } from './rejection'
import { validateSquadFields, type SquadService } from './squad-service'
import { SquadStore } from './squad-store'

type Events = {
  profile: (profile: AgentProfile) => void
  profileAvatar: (entry: AgentProfileAvatar) => void
  squad: (squad: Squad) => void
  squadAvatar: (entry: SquadAvatarSetting) => void
}

const invalid = () => new Rejection('agent-configuration-invalid', '配置文件包含无效的智能体或团队引用')
const tooLarge = () => new Rejection('agent-configuration-too-large', '配置文件超出大小限制')

function checkSize(config: AgentConfiguration): void {
  if (Buffer.byteLength(JSON.stringify(config)) > MAX_AGENT_CONFIGURATION_BYTES) throw tooLarge()
}

function indexById<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]))
}

function lookup<T>(items: Map<string, T>, id: string): T {
  const value = items.get(id)
  if (value === undefined) throw invalid()
  return value
}

function copyName(name: string, names: Set<string>, limit: number): string {
  let candidate = name
  for (let number = 2; names.has(candidate.toLocaleLowerCase()); number++) {
    const suffix = ` (${number})`
    const prefix = name.slice(0, limit - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
    candidate = prefix + suffix
  }
  names.add(candidate.toLocaleLowerCase())
  return candidate
}

export class AgentConfigurationService {
  constructor(
    private readonly database: string,
    private readonly profiles: Pick<AgentProfileService, 'list' | 'listAvatars'>,
    private readonly squads: Pick<SquadService, 'list' | 'listAvatars' | 'resolve'>,
    private readonly events: Events
  ) {}

  export(target: AgentConfigurationTarget): AgentConfiguration {
    const profiles = indexById(this.profiles.list())
    const squads = indexById(this.squads.list())
    const profileAvatars = indexById(this.profiles.listAvatars())
    const squadAvatars = indexById(this.squads.listAvatars())
    const exportedProfiles = new Map<string, AgentConfiguration['profiles'][number]>()
    const exportedSquads = new Map<string, AgentConfiguration['squads'][number]>()

    // Callable configurations form a graph, including teams whose members can call the team back.
    const pending = [target]
    for (const { kind, id } of pending) {
      if (kind === 'profile') {
        if (exportedProfiles.has(id)) continue
        if (exportedProfiles.size >= MAX_AGENT_CONFIGURATION_ENTRIES) throw tooLarge()
        const { modelProvider, ...profile } = lookup(profiles, id)
        const callableProfiles = profile.callableProfiles.filter((key) => {
          const other = profiles.get(key)
          return other?.archivedAt === null && !forChannels(other) && key !== id
        })
        const callableSquads = profile.callableSquads.filter((key) => squads.get(key)?.archivedAt === null)
        exportedProfiles.set(id, {
          ...profile, callableProfiles, callableSquads,
          model: modelProvider ? null : profile.model, effort: modelProvider ? null : profile.effort,
          avatar: profileAvatars.get(id)?.avatar ?? { kind: 'robot', seed: id }
        })
        for (const key of callableProfiles) pending.push({ kind: 'profile', id: key })
        for (const key of callableSquads) pending.push({ kind: 'squad', id: key })
      } else {
        if (exportedSquads.has(id)) continue
        if (exportedSquads.size >= MAX_AGENT_CONFIGURATION_ENTRIES) throw tooLarge()
        const squad = this.squads.resolve(lookup(squads, id))
        const members = squad.members.map(({ modelProvider, profile: _profile, ...member }) => {
          if (member.profileId) pending.push({ kind: 'profile', id: member.profileId })
          return { ...member, model: modelProvider ? null : member.model, effort: modelProvider ? null : member.effort }
        })
        exportedSquads.set(id, { ...squad, members, avatar: squadAvatars.get(id)?.avatar ?? undefined })
      }
    }
    const config = AgentConfiguration.parse({
      format: 'antumi-agent-configuration', version: 1, target,
      profiles: [...exportedProfiles.values()], squads: [...exportedSquads.values()]
    })
    checkSize(config)
    return config
  }

  import(config: AgentConfiguration): AgentConfigurationTarget {
    checkSize(config)
    if (indexById(config.profiles).size !== config.profiles.length || indexById(config.squads).size !== config.squads.length) throw invalid()

    const profileIds = new Map<string, string>()
    const squadIds = new Map<string, string>()
    const changedProfiles: AgentProfile[] = []
    const changedSquads: Squad[] = []
    const profileAvatars: AgentProfileAvatar[] = []
    const squadAvatars: SquadAvatarSetting[] = []
    const db = new DatabaseSync(this.database)
    const profiles = new AgentProfileStore(db)
    const squads = new SquadStore(db)
    let target: AgentConfigurationTarget
    try {
      db.exec('BEGIN IMMEDIATE')
      try {
        const profileNames = new Set(profiles.list().map(({ name }) => name.toLocaleLowerCase()))
        const squadNames = new Set(squads.list().map(({ name }) => name.toLocaleLowerCase()))
        for (const { id, avatar, ...fields } of config.profiles) {
          validateProfileAgent(fields)
          const profile = profiles.save({
            ...fields, name: copyName(fields.name, profileNames, 60), callableProfiles: [], callableSquads: [],
            delegationMode: fields.capability === 'develop' ? fields.delegationMode : null
          })
          profileIds.set(id, profile.id)
          if (avatar) {
            if (avatar.kind === 'upload') requireAvatarImage(avatar)
            profileAvatars.push(profiles.setAvatar({ id: profile.id, avatar }))
          }
        }
        const importedProfile = (id: string) => {
          const profile = profiles.get(id)
          if (forChannels(profile)) throw invalid()
          return profile
        }
        for (const { id, avatar, members, leaderId, ...fields } of config.squads) {
          const memberIds = new Map(members.map((member) => [member.id, randomUUID()]))
          const roster = members.map((member) => {
            const profileId = member.profileId ? lookup(profileIds, member.profileId) : null
            const profile = profileId ? importedProfile(profileId) : null
            return {
              ...member, id: lookup(memberIds, member.id), profileId,
              agent: profile ? profile.agent : member.agent,
              model: profile ? profile.model : member.model,
              effort: profile ? profile.effort : member.effort
            }
          })
          const squadFields = { ...fields, name: copyName(fields.name, squadNames, 200), members: roster, leaderId: lookup(memberIds, leaderId) }
          validateSquadFields(squadFields, importedProfile)
          const squad = squads.create(squadFields)
          squadIds.set(id, squad.id)
          changedSquads.push(squad)
          if (avatar) {
            requireAvatarImage(avatar)
            squadAvatars.push(squads.setAvatar({ id: squad.id, avatar }))
          }
        }
        for (const { id, callableProfiles, callableSquads } of config.profiles) {
          const profile = profiles.get(lookup(profileIds, id))
          if (callableProfiles.includes(id)) throw invalid()
          const linkedProfiles = callableProfiles.map((key) => importedProfile(lookup(profileIds, key)).id)
          const linkedSquads = callableSquads.map((key) => lookup(squadIds, key))
          changedProfiles.push(linkedProfiles.length || linkedSquads.length
            ? profiles.save({ ...profile, callableProfiles: linkedProfiles, callableSquads: linkedSquads }, profile.id)
            : profile)
        }
        const { kind, id } = config.target
        target = { kind, id: lookup(kind === 'profile' ? profileIds : squadIds, id) }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } finally {
      db.close()
    }
    for (const profile of changedProfiles) this.events.profile(profile)
    for (const entry of profileAvatars) this.events.profileAvatar(entry)
    for (const squad of changedSquads) this.events.squad(squad)
    for (const entry of squadAvatars) this.events.squadAvatar(entry)
    return target
  }
}
