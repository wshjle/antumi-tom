import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentConfiguration, type UploadedAvatar } from '@antumi/protocol'
import { AgentConfigurationService } from './agent-configuration-service'
import { AgentProfileStore } from './agent-profile-store'
import { SquadStore } from './squad-store'
import { TaskStore } from './task-store'

function workspace(file: string) {
  new TaskStore(file).close()
  const profiles = new AgentProfileStore(file)
  const squads = new SquadStore(file)
  const events = { profile: vi.fn(), profileAvatar: vi.fn(), squad: vi.fn(), squadAvatar: vi.fn() }
  const configuration = new AgentConfigurationService(file, profiles, {
    list: () => squads.list(), listAvatars: () => squads.listAvatars(), resolve: (squad) => squad
  }, events)
  return { profiles, squads, events, configuration, close: () => { profiles.close(); squads.close() } }
}

const avatar: UploadedAvatar = { kind: 'upload', src: 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4TBUAAAAvn8AnAAcQ/Y/+BwAU6f9/iuh/6gcA' }

describe('sharing agent and team configuration', () => {
  let root: string
  let source: ReturnType<typeof workspace>
  let recipient: ReturnType<typeof workspace>
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'antumi-config-'))
    source = workspace(join(root, 'source.db'))
    recipient = workspace(join(root, 'recipient.db'))
  })
  afterEach(() => {
    source.close()
    recipient.close()
    rmSync(root, { recursive: true, force: true })
  })

  function configurations() {
    const build = source.profiles.save({ name: 'Builder', agent: 'claude', capability: 'develop', delegationMode: 'acceptEdits', instructions: 'Implement the plan.', modelProvider: 'local-provider', model: 'provider-model' })
    const lead = source.profiles.save({ name: 'Leader', agent: 'claude', callableProfiles: [build.id], skills: [{ repo: 'shared', skill: 'review' }], mcpServers: ['notes'] })
    const leaderId = randomUUID()
    const team = source.squads.create({
      name: 'Delivery', instructions: 'Review before shipping', leaderId, members: [
        { id: leaderId, name: 'Lead', agent: 'claude', role: 'Plan', profileId: lead.id },
        { id: randomUUID(), name: 'Build', agent: 'claude', role: 'Implement', profileId: build.id, capability: 'develop' }
      ]
    })
    source.squads.setAvatar({ id: team.id, avatar })
    source.profiles.save({ ...build, callableSquads: [team.id] }, build.id)
    source.profiles.save({ name: 'Private', agent: 'claude' })
    return { team, lead, build }
  }

  it('round-trips shared members, delegation cycles and avatars with local IDs and names', () => {
    const { team, lead, build } = configurations()
    recipient.profiles.save({ name: 'leader', agent: 'claude' })
    recipient.squads.create({ ...team, name: 'DELIVERY' })
    const exported = source.configuration.export({ kind: 'squad', id: team.id })
    expect(exported.profiles.map(({ id }) => id)).toEqual([lead.id, build.id])
    expect(exported.profiles[1]).toMatchObject({ model: null, delegationMode: 'acceptEdits', instructions: 'Implement the plan.' })
    expect(JSON.stringify(exported)).not.toContain('local-provider')
    expect(AgentConfiguration.safeParse({ ...exported, version: 2 }).success).toBe(false)

    const imported = recipient.configuration.import(AgentConfiguration.parse(JSON.parse(JSON.stringify(exported))))
    const nextTeam = recipient.squads.get(imported.id)
    const [nextLead, nextBuild] = nextTeam.members.map((member) => recipient.profiles.get(member.profileId!))
    expect(nextTeam).toMatchObject({ name: 'Delivery (2)', instructions: team.instructions, leaderId: nextTeam.members[0]!.id })
    expect(nextTeam.id).not.toBe(team.id)
    expect(nextTeam.leaderId).not.toBe(team.leaderId)
    expect(nextLead).toMatchObject({ name: 'Leader (2)', callableProfiles: [nextBuild!.id], skills: lead.skills, mcpServers: lead.mcpServers })
    expect(nextBuild).toMatchObject({ name: 'Builder', modelProvider: null, callableSquads: [nextTeam.id] })
    expect(recipient.squads.listAvatars()).toEqual([{ id: nextTeam.id, avatar }])
    expect(recipient.profiles.listAvatars()).toContainEqual({ id: nextLead!.id, avatar: { kind: 'robot', seed: lead.id } })
    expect(recipient.events.profile).toHaveBeenCalledWith(nextLead)
    expect(recipient.events.squad).toHaveBeenCalledWith(nextTeam)

    const duplicate = recipient.configuration.import(exported)
    expect(recipient.squads.get(duplicate.id).name).toBe('Delivery (3)')
    expect(recipient.squads.get(imported.id)).toEqual(nextTeam)
  })

  it('rolls back a team, profiles and avatars when a late reference cannot be resolved', () => {
    const { lead } = configurations()
    const exported = source.configuration.export({ kind: 'profile', id: lead.id })
    exported.profiles[0]!.callableProfiles.push(randomUUID())
    expect(() => recipient.configuration.import(exported)).toThrow(expect.objectContaining({ reason: 'agent-configuration-invalid' }))
    expect(recipient.profiles.list()).toEqual([])
    expect(recipient.profiles.listAvatars()).toEqual([])
    expect(recipient.squads.list()).toEqual([])
    expect(recipient.squads.listAvatars()).toEqual([])
    expect(recipient.events.profile).not.toHaveBeenCalled()
    expect(recipient.events.squad).not.toHaveBeenCalled()
  })
})
