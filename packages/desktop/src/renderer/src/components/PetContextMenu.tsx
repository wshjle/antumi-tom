import { useEffect, useState } from 'react'
import type { PetEdge, PetMode } from '../../../shared/desktop-pet'
import { canShowDesktopPet } from '../desktop-bridge'
import { t, useLocale } from '../i18n'
import { sourceProjects, useRecentProjectChoices } from '../project-choices'
import { projectName } from '../project-names'
import {
  BellIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FolderIcon,
  GearIcon,
  LockIcon,
  MicIcon,
  MicOffIcon,
  MonitorIcon,
  PauseIcon,
  PlusIcon,
  PopInIcon,
  PopOutIcon,
  SparkIcon
} from './icons'
import { useVoiceConcierge } from '../voice-concierge-store'
import { usePreferences } from '../preferences'
import './pet-companion.css'

export function PetContextMenu({
  mode,
  pendingCount,
  hudOpen,
  dnd,
  miniEdge,
  onOpenMain,
  onNewConversation,
  onPickProject,
  onViewPending,
  onToggleHud,
  onToggleMini,
  onToggleDnd,
  onSwitchMode,
  onOpenSettings,
  onVoiceCommand,
  onClose
}: {
  mode: PetMode
  pendingCount: number
  hudOpen: boolean
  dnd: boolean
  miniEdge: PetEdge | null
  onOpenMain(): void
  onNewConversation(projectPath?: string): void
  onPickProject(): void
  onViewPending(): void
  onToggleHud(): void
  onToggleMini?(): void
  onToggleDnd(): void
  onSwitchMode(mode: PetMode): void
  onOpenSettings(): void
  onVoiceCommand?(command: 'toggle' | 'toggle-mute' | 'set-mode', mode?: 'continuous' | 'push-to-talk'): void
  onClose(): void
}) {
  useLocale((s) => s.locale)
  const voiceSupported = useVoiceConcierge((s) => s.supported)
  const voice = useVoiceConcierge((s) => s.state)
  const prefVoiceMode = usePreferences((s) => s.voiceConciergeMode)
  const voiceActive = voice.status === 'active' || voice.status === 'starting'
  const currentVoiceMode = voiceActive ? voice.mode : prefVoiceMode
  const [projectsExpanded, setProjectsExpanded] = useState(false)
  const [modesExpanded, setModesExpanded] = useState(false)
  const recentChoices = useRecentProjectChoices(projectsExpanded)
  const projects = sourceProjects(recentChoices).slice(0, 6)
  const desktopSupported = canShowDesktopPet()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const act = (fn: () => void) => () => {
    fn()
    onClose()
  }

  return (
    <div className="pet-context-menu" role="menu" data-pet-interactive aria-label={t('Pet.menuAriaLabel')}>
      <button type="button" role="menuitem" className="pet-menu-item" onClick={act(onOpenMain)}>
        <PopInIcon />
        <span className="pet-menu-label">{t('Pet.menuOpenAntumi')}</span>
      </button>
      <button type="button" role="menuitem" className="pet-menu-item" onClick={act(() => onNewConversation())}>
        <PlusIcon />
        <span className="pet-menu-label">{t('Pet.menuNewConversation')}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="pet-menu-item"
        aria-expanded={projectsExpanded}
        onClick={() => setProjectsExpanded((open) => !open)}
      >
        <FolderIcon />
        <span className="pet-menu-label">{t('Pet.menuSelectProject')}</span>
        {projectsExpanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
      </button>
      {projectsExpanded && (
        <div className="pet-menu-sublist">
          {projects.map((choice) => (
            <button
              key={choice.path}
              type="button"
              role="menuitem"
              className="pet-menu-item pet-menu-subitem"
              title={choice.path}
              onClick={act(() => onNewConversation(choice.path))}
            >
              <span className="pet-menu-label">{projectName(choice.path)}</span>
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            className="pet-menu-item pet-menu-subitem"
            onClick={act(onPickProject)}
          >
            <span className="pet-menu-label">{t('Pet.menuPickFolder')}</span>
          </button>
        </div>
      )}
      <button
        type="button"
        role="menuitem"
        className="pet-menu-item"
        disabled={pendingCount === 0}
        onClick={act(onViewPending)}
      >
        <LockIcon />
        <span className="pet-menu-label">
          {pendingCount > 0 ? t('Pet.menuViewPending', { count: pendingCount }) : t('Pet.menuNoPending')}
        </span>
        {pendingCount > 0 && <span className="pet-menu-badge">{pendingCount}</span>}
      </button>

      <div className="pet-menu-sep" role="separator" />

      {voiceSupported && onVoiceCommand && (
        <>
          <button
            type="button"
            role="menuitem"
            className="pet-menu-item"
            disabled={!voice.available && !voiceActive}
            onClick={act(() => onVoiceCommand('toggle'))}
          >
            <MicIcon />
            <span className="pet-menu-label">
              {voiceActive ? t('VoiceConcierge.petStop') : t('VoiceConcierge.petStart')}
            </span>
          </button>
          {voice.status === 'active' && (
            <button
              type="button"
              role="menuitem"
              className="pet-menu-item"
              onClick={act(() => onVoiceCommand('toggle-mute'))}
            >
              {voice.muted ? <MicIcon /> : <MicOffIcon />}
              <span className="pet-menu-label">
                {voice.muted ? t('VoiceConcierge.petUnmute') : t('VoiceConcierge.petMute')}
              </span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="pet-menu-item"
            onClick={act(() => onVoiceCommand('set-mode', currentVoiceMode === 'continuous' ? 'push-to-talk' : 'continuous'))}
          >
            <SparkIcon />
            <span className="pet-menu-label">
              {currentVoiceMode === 'continuous' ? t('VoiceConcierge.petSwitchToPtt') : t('VoiceConcierge.petSwitchToContinuous')}
            </span>
          </button>
          <div className="pet-menu-sep" role="separator" />
        </>
      )}

      <button type="button" role="menuitem" className="pet-menu-item" onClick={act(onToggleHud)}>
        <SparkIcon />
        <span className="pet-menu-label">{hudOpen ? t('Pet.menuHideHud') : t('Pet.menuToggleHud')}</span>
      </button>
      {mode === 'desktop' && onToggleMini && (
        <button type="button" role="menuitem" className="pet-menu-item" onClick={act(onToggleMini)}>
          {miniEdge ? <PopOutIcon /> : <PopInIcon />}
          <span className="pet-menu-label">{miniEdge ? t('Pet.menuExitMini') : t('Pet.menuEnterMini')}</span>
        </button>
      )}
      <button type="button" role="menuitemcheckbox" aria-checked={dnd} className="pet-menu-item" onClick={act(onToggleDnd)}>
        {dnd ? <PauseIcon /> : <BellIcon />}
        <span className="pet-menu-label">{t('Pet.menuToggleDnd')}</span>
        {dnd && <span className="pet-menu-check" aria-hidden="true">✓</span>}
      </button>

      <div className="pet-menu-sep" role="separator" />

      <button
        type="button"
        role="menuitem"
        className="pet-menu-item"
        aria-expanded={modesExpanded}
        onClick={() => setModesExpanded((open) => !open)}
      >
        <MonitorIcon />
        <span className="pet-menu-label">{t('Pet.menuSwitchMode')}</span>
        {modesExpanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
      </button>
      {modesExpanded && (
        <div className="pet-menu-sublist">
          {(['in-app', ...(desktopSupported ? (['desktop'] as const) : []), 'off'] as const).map((nextMode) => (
            <button
              key={nextMode}
              type="button"
              role="menuitemradio"
              aria-checked={mode === nextMode}
              data-active={mode === nextMode || undefined}
              className="pet-menu-item pet-menu-subitem"
              onClick={act(() => onSwitchMode(nextMode))}
            >
              <span className="pet-menu-label">
                {nextMode === 'in-app' ? t('Pet.modeInApp') : nextMode === 'desktop' ? t('Pet.modeDesktop') : t('Pet.modeOff')}
              </span>
              {mode === nextMode && <span className="pet-menu-check" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
      <button type="button" role="menuitem" className="pet-menu-item" onClick={act(onOpenSettings)}>
        <GearIcon />
        <span className="pet-menu-label">{t('Pet.menuOpenSettings')}</span>
      </button>
    </div>
  )
}
