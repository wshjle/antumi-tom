import type { VoiceConciergeMode } from '@antumi/protocol'

// Electron's globalShortcut only reports key-down and OS key-repeat events (no key-up).
// In push-to-talk mode we treat the first trigger as hold-start, absorb subsequent key-repeat
// triggers while held (never toggling back and forth), and fire hold-end once triggers stop.
export const PTT_HOLD_INITIAL_MS = 700
export const PTT_HOLD_REPEAT_MS = 220
export const CONTINUOUS_BURST_INITIAL_MS = 650
export const CONTINUOUS_BURST_REPEAT_MS = 220

export type VoiceShortcutControllerHandlers = {
  getMode: () => VoiceConciergeMode
  onHoldStart: () => void
  onHoldEnd: () => void
  onContinuousToggle: () => void
}

export type VoiceShortcutController = {
  trigger: () => void
  cancel: () => void
  isHolding: () => boolean
}

export function createVoiceShortcutController(
  handlers: VoiceShortcutControllerHandlers
): VoiceShortcutController {
  let holding = false
  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let continuousBurst = false
  let continuousTimer: ReturnType<typeof setTimeout> | null = null

  const clearHoldTimer = () => {
    if (holdTimer !== null) {
      clearTimeout(holdTimer)
      holdTimer = null
    }
  }

  const clearContinuousTimer = () => {
    if (continuousTimer !== null) {
      clearTimeout(continuousTimer)
      continuousTimer = null
    }
  }

  const releaseHold = () => {
    clearHoldTimer()
    if (!holding) return
    holding = false
    handlers.onHoldEnd()
  }

  const trigger = () => {
    const mode = handlers.getMode()
    if (mode === 'push-to-talk') {
      clearContinuousTimer()
      continuousBurst = false
      if (!holding) {
        holding = true
        handlers.onHoldStart()
        clearHoldTimer()
        holdTimer = setTimeout(releaseHold, PTT_HOLD_INITIAL_MS)
      } else {
        // OS key-repeat confirms the key is still held down; refresh release watchdog.
        clearHoldTimer()
        holdTimer = setTimeout(releaseHold, PTT_HOLD_REPEAT_MS)
      }
      return
    }

    // Continuous mode: toggle once on initial press and suppress OS key-repeat bursts.
    if (holding) releaseHold()
    if (!continuousBurst) {
      continuousBurst = true
      handlers.onContinuousToggle()
      clearContinuousTimer()
      continuousTimer = setTimeout(() => {
        continuousTimer = null
        continuousBurst = false
      }, CONTINUOUS_BURST_INITIAL_MS)
    } else {
      clearContinuousTimer()
      continuousTimer = setTimeout(() => {
        continuousTimer = null
        continuousBurst = false
      }, CONTINUOUS_BURST_REPEAT_MS)
    }
  }

  const cancel = () => {
    clearHoldTimer()
    clearContinuousTimer()
    continuousBurst = false
    if (holding) {
      holding = false
      handlers.onHoldEnd()
    }
  }

  return {
    trigger,
    cancel,
    isHolding: () => holding
  }
}
