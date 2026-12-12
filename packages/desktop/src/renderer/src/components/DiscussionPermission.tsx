import { useState } from 'react'
import { agentDescriptor, startModes, type AgentKind, type ChatModel, type ChatPermissionMode, type DiscussionMember } from '@antumi/protocol'
import { resolveModel, useProviderCatalog } from '../agent-models'
import { perform, useCore } from '../core-store'
import { t } from '../i18n'
import { modeLabel, modeOptions, modeTone, useAgentBackend } from './ChatOptionsBar'
import { ChatPicker } from './ChatPicker'

export function useDiscussionPermissionsSupported(): boolean {
  return useCore((state) => state.rpc?.features.includes('discussion-permissions') ?? false)
}

export function DiscussionPermission({ agent, model, value, disabled, onChange }: {
  agent: AgentKind
  model: ChatModel | undefined
  value?: ChatPermissionMode
  disabled: boolean
  onChange: (mode: ChatPermissionMode) => void
}) {
  const backend = useAgentBackend(agent)
  const modes = startModes(agent, model, backend)
  const current = value ?? agentDescriptor(agent).discussionMode
  return (
    <ChatPicker
      label={t('ChatHandoff.permissionMode')}
      value={current}
      placeholder={modeLabel(agent, current)}
      options={modeOptions(agent, modes)}
      tone={modeTone(current)}
      disabled={disabled}
      placement="below"
      onChange={(next) => {
        const mode = modes.find((each) => each === next)
        if (mode) onChange(mode)
      }}
    />
  )
}

export function MemberPermission({ id, member }: { id: string; member: DiscussionMember }) {
  const [saving, setSaving] = useState(false)
  const catalog = useProviderCatalog(member.agent, member.modelProvider)
  const { model } = resolveModel(catalog, { model: member.model ?? undefined })
  return (
    <DiscussionPermission
      agent={member.agent}
      model={model}
      value={member.permissionMode}
      disabled={saving || member.status !== 'idle'}
      onChange={async (permissionMode) => {
        setSaving(true)
        try {
          await perform((rpc) => rpc.call('discussions.setPermissionMode', { id, memberId: member.id, permissionMode }))
        } finally {
          setSaving(false)
        }
      }}
    />
  )
}
