import { useEffect, useState } from 'react'
import type { AuroraControlTier, AuroraIntegrationState } from '@antumi/protocol'
import { detectAurora, refreshAuroraStatus, useAuroraSupported, useCore } from '../core-store'
import { t } from '../i18n'
import { RefreshIcon } from './icons'
import { SettingsRow } from './SettingsControls'
import './voice-concierge.css'

function tierLabel(tier: AuroraControlTier | null | undefined): string {
  if (tier === 'full') return t('AuroraIntegration.tierFull')
  if (tier === 'direct') return t('AuroraIntegration.tierDirect')
  return t('AuroraIntegration.tierIsolated')
}

function auroraPresentation(state: AuroraIntegrationState): {
  pillText: string
  pillLevel?: 'ok' | 'warning' | 'danger'
  description: string
} {
  const name = state.mcpServerName ?? 'aurora'
  const projects = state.instances.map((item) => item.projectName || item.project).filter(Boolean).join(' / ')
  const tier = tierLabel(state.instances[0]?.tier)

  if (state.mcpState === 'disabled') {
    return {
      pillText: t('AuroraIntegration.statusMcpDisabled'),
      pillLevel: 'warning',
      description: t('AuroraIntegration.descMcpDisabled', { name })
    }
  }
  if (state.mcpState === 'dismissed') {
    return {
      pillText: t('AuroraIntegration.statusDismissed'),
      pillLevel: 'warning',
      description: t('AuroraIntegration.descDismissed')
    }
  }
  if (state.status === 'connected') {
    if (state.voiceExcludedBySelection) {
      return {
        pillText: t('AuroraIntegration.statusExcluded'),
        pillLevel: 'warning',
        description: t('AuroraIntegration.descExcluded', { name })
      }
    }
    if (state.needsVoiceRestart) {
      return {
        pillText: t('AuroraIntegration.statusNeedsRestart'),
        pillLevel: 'warning',
        description: t('AuroraIntegration.descNeedsRestart', { name })
      }
    }
    return {
      pillText: projects
        ? t('AuroraIntegration.statusConnectedProjects', { projects })
        : t('AuroraIntegration.statusConnected'),
      pillLevel: 'ok',
      description: state.mcpState === 'manual'
        ? t('AuroraIntegration.descConnectedManual', { name, tier })
        : t('AuroraIntegration.descConnectedAuto', { name, tier })
    }
  }
  if (state.status === 'gateway-idle') {
    return {
      pillText: t('AuroraIntegration.statusReady'),
      pillLevel: 'ok',
      description: t('AuroraIntegration.descGatewayIdle', { name })
    }
  }
  if (state.status === 'gateway-disabled') {
    return {
      pillText: t('AuroraIntegration.statusGatewayDisabled'),
      pillLevel: 'warning',
      description: t('AuroraIntegration.descGatewayDisabled')
    }
  }
  return {
    pillText: t('AuroraIntegration.statusNotFound'),
    pillLevel: 'danger',
    description: t('AuroraIntegration.descNotFound')
  }
}

export function AuroraStatusRow({ onRestartVoice }: { onRestartVoice?: () => Promise<void> }) {
  const supported = useAuroraSupported()
  const aurora = useCore((s) => s.aurora)
  const [detecting, setDetecting] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)

  useEffect(() => {
    if (supported) void refreshAuroraStatus()
  }, [supported])

  if (!supported) return null

  const state: AuroraIntegrationState = aurora ?? {
    status: 'not-found',
    mcpState: 'missing',
    mcpServerName: null,
    controlDir: '',
    instances: [],
    voiceMounted: false,
    voiceExcludedBySelection: false,
    needsVoiceRestart: false,
    checkedAt: 0
  }
  const view = auroraPresentation(state)

  const handleDetect = async (restoreAuto = false) => {
    if (detecting) return
    setDetecting(true)
    try {
      await detectAurora(restoreAuto ? { restoreAuto: true } : undefined)
    } finally {
      setDetecting(false)
    }
  }

  const handleReconnectVoice = async () => {
    if (!onRestartVoice || reconnecting) return
    setReconnecting(true)
    try {
      await onRestartVoice()
    } finally {
      setReconnecting(false)
    }
  }

  return (
    <SettingsRow
      label={
        <span className="voice-concierge-row-head">
          <span>{t('AuroraIntegration.label')}</span>
          <span className="environment-pill" data-level={view.pillLevel}>{view.pillText}</span>
        </span>
      }
      description={view.description}
      control={() => (
        <div className="voice-concierge-status-actions">
          {state.mcpState === 'dismissed' && (
            <button
              type="button"
              className="button primary"
              disabled={detecting}
              onClick={() => void handleDetect(true)}
            >
              {t('AuroraIntegration.restoreAuto')}
            </button>
          )}
          {state.needsVoiceRestart && onRestartVoice && (
            <button
              type="button"
              className="button primary"
              disabled={reconnecting}
              onClick={() => void handleReconnectVoice()}
            >
              {reconnecting ? t('AuroraIntegration.reconnectingVoice') : t('AuroraIntegration.reconnectVoice')}
            </button>
          )}
          <button
            type="button"
            className="button ghost voice-concierge-recheck-btn"
            disabled={detecting}
            onClick={() => void handleDetect(false)}
          >
            <RefreshIcon />
            {detecting ? t('AuroraIntegration.detecting') : t('AuroraIntegration.redetect')}
          </button>
        </div>
      )}
    />
  )
}
