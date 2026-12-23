import { useEffect, useState } from 'react'
import { openConversationTarget, selectTask } from '../core-store'
import { t, useLocale } from '../i18n'
import { setPreference, usePreferences } from '../preferences'
import {
  beginPushToTalkHold,
  endPushToTalkHold,
  setVoiceConciergeMode,
  toggleVoiceConcierge,
  toggleVoiceConciergeMute
} from '../voice-concierge-audio'
import { useVoiceConcierge } from '../voice-concierge-store'
import { CheckIcon, MicIcon, MicOffIcon } from './icons'
import { Popover } from './Popover'
import { VoiceConciergeProfileDialog } from './VoiceConciergeProfileDialog'
import './voice-concierge.css'

export function VoiceConciergeButton() {
  useLocale((s) => s.locale)
  const supported = useVoiceConcierge((s) => s.supported)
  const state = useVoiceConcierge((s) => s.state)
  const shortcutRegistered = useVoiceConcierge((s) => s.shortcutRegistered)
  const shortcutError = useVoiceConcierge((s) => s.shortcutError)
  const prefMode = usePreferences((s) => s.voiceConciergeMode)
  const prefShortcut = usePreferences((s) => s.voiceConciergeShortcut)

  const [open, setOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [shortcutDraft, setShortcutDraft] = useState(prefShortcut)

  useEffect(() => {
    setShortcutDraft(prefShortcut)
  }, [prefShortcut])

  if (!supported) return null

  const active = state.status === 'active'
  const starting = state.status === 'starting'
  const liveMic = active && !state.muted
  const activeMode = active ? state.mode : prefMode

  const statusText = starting
    ? t('VoiceConcierge.starting')
    : !active
      ? t('VoiceConcierge.label')
      : state.muted
        ? t('VoiceConcierge.standby')
        : state.activity === 'speaking'
          ? t('VoiceConcierge.speaking')
          : state.activity === 'thinking'
            ? t('VoiceConcierge.thinking')
            : t('VoiceConcierge.listening')

  const openActionTarget = (target: { kind: 'conversation' | 'task'; id: string }) => {
    if (target.kind === 'task') selectTask(target.id)
    else openConversationTarget(target.id)
    setOpen(false)
  }

  const tooltipText = starting
    ? `${t('VoiceConcierge.label')} · ${t('VoiceConcierge.starting')}`
    : !active
      ? t('VoiceConcierge.tooltip')
      : `${t('VoiceConcierge.label')} · ${statusText}`

  return (
    <span className="menu-anchor voice-concierge-anchor">
      {active && activeMode === 'push-to-talk' && (
        <button
          type="button"
          className="voice-concierge-ptt-btn"
          data-live={liveMic ? 'true' : undefined}
          onPointerDown={(e) => { e.preventDefault(); beginPushToTalkHold() }}
          onPointerUp={() => endPushToTalkHold()}
          onPointerLeave={() => endPushToTalkHold()}
          onPointerCancel={() => endPushToTalkHold()}
        >
          {liveMic ? t('VoiceConcierge.listening') : t('VoiceConcierge.holdToTalk')}
        </button>
      )}
      <button
        type="button"
        className="tool-button statusbar-icon-button voice-concierge-trigger"
        data-live={liveMic || starting ? 'true' : undefined}
        data-error={state.status === 'error' ? 'true' : undefined}
        aria-label={tooltipText}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-tooltip={tooltipText}
        data-tooltip-side="top-end"
        onClick={() => setOpen((v) => !v)}
      >
        {liveMic ? <span className="voice-concierge-live-dot" aria-hidden="true" /> : null}
        {active && state.muted ? <MicOffIcon /> : <MicIcon />}
      </button>
      {open && (
        <Popover
          label={t('VoiceConcierge.label')}
          onClose={() => setOpen(false)}
        >
          <div className="voice-concierge-popover">
          <div className="voice-concierge-header">
            <span className="voice-concierge-title">
              {active && state.muted ? <MicOffIcon /> : <MicIcon />}
              <span>{t('VoiceConcierge.label')}</span>
            </span>
            <span className="voice-concierge-status-tag">{statusText}</span>
          </div>

          {(state.error || (!state.available && state.unavailableReason)) && (
            <p className="voice-concierge-error">{state.error ?? state.unavailableReason}</p>
          )}

          <button
            type="button"
            className="menu-item"
            disabled={!state.available && !active && !starting}
            onClick={() => { void toggleVoiceConcierge() }}
          >
            <span>{active || starting ? t('VoiceConcierge.stop') : t('VoiceConcierge.start')}</span>
          </button>

          {active && (
            <button
              type="button"
              className="menu-item"
              onClick={() => { void toggleVoiceConciergeMute() }}
            >
              <span>{state.muted ? t('VoiceConcierge.unmute') : t('VoiceConcierge.mute')}</span>
            </button>
          )}

          <div className="menu-separator" role="separator" />

          {([
            ['continuous', t('VoiceConcierge.modeContinuous')],
            ['push-to-talk', t('VoiceConcierge.modePushToTalk')]
          ] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className="menu-item"
              onClick={() => { void setVoiceConciergeMode(mode) }}
            >
              <span>{label}</span>
              <span className="menu-check">{activeMode === mode && <CheckIcon />}</span>
            </button>
          ))}
          <p className="voice-concierge-hint">
            {activeMode === 'continuous'
              ? t('VoiceConcierge.modeHintContinuous')
              : t('VoiceConcierge.modeHintPushToTalk')}
          </p>

          <div className="menu-separator" role="separator" />

          <div className="voice-concierge-shortcut">
            <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.shortcutTitle')}</span>
            <div className="voice-concierge-shortcut-row">
              <input
                type="text"
                className="voice-concierge-shortcut-input"
                value={shortcutDraft}
                placeholder={t('VoiceConcierge.shortcutPlaceholder')}
                onChange={(e) => setShortcutDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setPreference('voiceConciergeShortcut', shortcutDraft.trim())
                }}
              />
              <button
                type="button"
                className="voice-concierge-shortcut-btn"
                onClick={() => setPreference('voiceConciergeShortcut', shortcutDraft.trim())}
              >
                {t('VoiceConcierge.shortcutApply')}
              </button>
              {prefShortcut && (
                <button
                  type="button"
                  className="voice-concierge-shortcut-btn"
                  onClick={() => { setShortcutDraft(''); setPreference('voiceConciergeShortcut', '') }}
                >
                  {t('VoiceConcierge.shortcutClear')}
                </button>
              )}
            </div>
            {shortcutRegistered && (
              <p className="voice-concierge-hint">{t('VoiceConcierge.shortcutActive', { key: shortcutRegistered })}</p>
            )}
            {shortcutError && <p className="voice-concierge-error">{shortcutError}</p>}
          </div>

          <div className="menu-separator" role="separator" />
          <button
            type="button"
            className="menu-item"
            onClick={() => { setOpen(false); setProfileOpen(true) }}
          >
            <span>{t('VoiceConcierge.manageProfile')}</span>
          </button>

          {state.transcript && state.transcript.text.trim() && (
            <>
              <div className="menu-separator" role="separator" />
              <div className="voice-concierge-transcript">
                <strong>
                  {state.transcript.role === 'user'
                    ? t('VoiceConcierge.userRole')
                    : t('VoiceConcierge.assistantRole')}
                  ：
                </strong>
                {state.transcript.text}
              </div>
            </>
          )}

          {state.recentActions.length > 0 && (
            <>
              <div className="menu-separator" role="separator" />
              <div className="voice-concierge-actions-list">
                <span className="voice-concierge-actions-title">{t('VoiceConcierge.recentActions')}</span>
                {state.recentActions.slice(0, 4).map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    className="voice-concierge-action-item"
                    disabled={!action.target}
                    onClick={() => { if (action.target) openActionTarget(action.target) }}
                  >
                    {action.summary}
                  </button>
                ))}
              </div>
            </>
          )}
          </div>
        </Popover>
      )}
      {profileOpen && <VoiceConciergeProfileDialog onClose={() => setProfileOpen(false)} />}
    </span>
  )
}
