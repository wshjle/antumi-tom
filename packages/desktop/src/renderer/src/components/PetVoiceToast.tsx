import { useEffect, useState } from 'react'
import type { VoiceConciergeAction, VoiceConciergeTranscript } from '@antumi/protocol'
import { t } from '../i18n'
import { useVoiceConcierge } from '../voice-concierge-store'
import { CloseIcon, MicIcon } from './icons'
import './pet-companion.css'
import './voice-concierge.css'

const BUBBLE_TTL_MS = 8000

// Returns the latest voice transcript or dispatch action worth surfacing in the pet bubble,
// auto-expiring shortly after speech finishes so the bubble never blocks the desktop permanently.
export function usePetVoiceBubble(): {
  transcript: VoiceConciergeTranscript | null
  action: VoiceConciergeAction | null
  dismiss: () => void
} {
  const status = useVoiceConcierge((s) => s.state.status)
  const transcript = useVoiceConcierge((s) => s.state.transcript)
  const lastAction = useVoiceConcierge((s) => s.state.lastAction)
  const [dismissedAt, setDismissedAt] = useState(0)
  const [tick, setTick] = useState(0)

  const latestAt = Math.max(transcript?.at ?? 0, lastAction?.at ?? 0)
  const streaming = Boolean(transcript && !transcript.done)

  useEffect(() => {
    if (status !== 'active' || streaming || latestAt === 0 || latestAt <= dismissedAt) return
    const remaining = latestAt + BUBBLE_TTL_MS - Date.now()
    if (remaining <= 0) return
    const timer = setTimeout(() => setTick((n) => n + 1), remaining + 50)
    return () => clearTimeout(timer)
  }, [status, streaming, latestAt, dismissedAt, tick])

  if (status !== 'active' || latestAt === 0 || latestAt <= dismissedAt) {
    return { transcript: null, action: null, dismiss: () => {} }
  }
  const fresh = streaming || Date.now() - latestAt < BUBBLE_TTL_MS
  if (!fresh) return { transcript: null, action: null, dismiss: () => {} }

  const activeTranscript = transcript && transcript.text.trim() && transcript.at > dismissedAt ? transcript : null
  const activeAction = lastAction && lastAction.at > dismissedAt && Date.now() - lastAction.at < BUBBLE_TTL_MS ? lastAction : null
  if (!activeTranscript && !activeAction) return { transcript: null, action: null, dismiss: () => {} }

  return {
    transcript: activeTranscript,
    action: activeAction,
    dismiss: () => setDismissedAt(Date.now())
  }
}

export function PetVoiceToast({
  transcript,
  action,
  onOpenTarget,
  onDismiss
}: {
  transcript: VoiceConciergeTranscript | null
  action: VoiceConciergeAction | null
  onOpenTarget(target: { kind: 'conversation' | 'task'; id: string }): void
  onDismiss(): void
}) {
  const roleLabel = transcript
    ? (transcript.role === 'user' ? t('VoiceConcierge.userRole') : t('VoiceConcierge.assistantRole'))
    : t('VoiceConcierge.label')
  const body = transcript?.text.trim() || action?.summary || ''

  return (
    <div className="pet-event-toast" role="status" data-kind="completed" data-pet-interactive>
      <span className="pet-event-icon" aria-hidden="true"><MicIcon /></span>
      <div className="pet-event-content pet-voice-bubble">
        <span className="pet-voice-bubble-role">{roleLabel}</span>
        {body && <span className="pet-event-body">{body}</span>}
        {action?.target && (
          <button
            type="button"
            className="pet-voice-bubble-action"
            onClick={() => { if (action.target) onOpenTarget(action.target) }}
          >
            {action.summary}
          </button>
        )}
      </div>
      <button
        type="button"
        className="pet-bubble-dismiss"
        aria-label={t('Pet.dismiss')}
        title={t('Pet.dismiss')}
        onClick={onDismiss}
      >
        <CloseIcon />
      </button>
    </div>
  )
}
