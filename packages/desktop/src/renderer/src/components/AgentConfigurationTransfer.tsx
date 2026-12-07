import { useRef, useState } from 'react'
import { AgentConfiguration, MAX_AGENT_CONFIGURATION_BYTES, type AgentConfigurationTarget } from '@antumi/protocol'
import { askConfirm } from '../confirm-dialog'
import { perform, showError, useCore } from '../core-store'
import { t } from '../i18n'
import { DownloadIcon } from './icons'

function summary(config: AgentConfiguration): string {
  const names = (items: readonly { name: string }[]) => items.slice(0, 4).map(({ name }) => name).join(' · ')
    + (items.length > 4 ? t('AgentConfiguration.more', { count: items.length - 4 }) : '')
  return [
    config.squads.length ? t('AgentConfiguration.squads', { names: names(config.squads) }) : '',
    config.profiles.length ? t('AgentConfiguration.profiles', { names: names(config.profiles) }) : ''
  ].filter(Boolean).join('\n')
}

export function ExportAgentConfiguration({ kind, id, iconOnly }: AgentConfigurationTarget & { iconOnly?: boolean }) {
  const supported = useCore((state) => state.rpc?.features.includes('agent-configuration-transfer') ?? false)
  const [busy, setBusy] = useState(false)
  const label = t('AgentConfiguration.export')
  if (!supported) return null

  const download = async () => {
    setBusy(true)
    try {
      const config = await perform((rpc) => rpc.call('agentConfiguration.export', { kind, id }))
      if (!config || !await askConfirm({
        message: [t('AgentConfiguration.exportTitle'), summary(config), t('AgentConfiguration.exportHint')].join('\n\n'),
        confirm: label
      })) return
      const items = kind === 'profile' ? config.profiles : config.squads
      const name = items.find((item) => item.id === id)?.name ?? 'configuration'
      const url = URL.createObjectURL(new Blob([JSON.stringify(config)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${Array.from(name).slice(0, 48).join('').replace(/[^\p{L}\p{N}_-]/gu, '_')}.antumi-config.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } finally {
      setBusy(false)
    }
  }

  return <button type="button" className={iconOnly ? 'tool-button' : 'button'} disabled={busy} aria-label={label}
    data-tooltip={iconOnly ? label : undefined} onClick={() => void download()}>
    <DownloadIcon />{!iconOnly && label}
  </button>
}

export function ImportAgentConfiguration({ onImported }: { onImported: (target: AgentConfigurationTarget) => void }) {
  const supported = useCore((state) => state.rpc?.features.includes('agent-configuration-transfer') ?? false)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  if (!supported) return null

  const importFile = async (file: File) => {
    if (file.size > MAX_AGENT_CONFIGURATION_BYTES) {
      showError(t('AgentConfiguration.tooLarge'))
      return
    }
    setBusy(true)
    try {
      const parsed = AgentConfiguration.safeParse(JSON.parse(await file.text()))
      if (!parsed.success) {
        showError(t('AgentConfiguration.invalidFile'))
        return
      }
      const config = parsed.data
      if (!await askConfirm({
        message: [t('AgentConfiguration.importTitle'), summary(config), t('AgentConfiguration.importHint')].join('\n\n'),
        confirm: t('AgentConfiguration.import')
      })) return
      const imported = await perform((rpc) => rpc.call('agentConfiguration.import', config))
      if (imported) onImported(imported)
    } catch {
      showError(t('AgentConfiguration.invalidFile'))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button type="button" className="button" disabled={busy} onClick={() => fileInput.current?.click()}>{t('AgentConfiguration.import')}</button>
    <input ref={fileInput} type="file" hidden accept=".json" onChange={(event) => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (file) void importFile(file)
    }} />
  </>
}
