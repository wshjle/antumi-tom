import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CONTINUOUS_BURST_INITIAL_MS,
  CONTINUOUS_BURST_REPEAT_MS,
  PTT_HOLD_INITIAL_MS,
  PTT_HOLD_REPEAT_MS,
  createVoiceShortcutController
} from './voice-shortcut-hold'

describe('voice-shortcut-hold', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps push-to-talk open while OS key-repeat fires and ends once released', () => {
    vi.useFakeTimers()
    const onHoldStart = vi.fn()
    const onHoldEnd = vi.fn()
    const onContinuousToggle = vi.fn()
    const ctrl = createVoiceShortcutController({
      getMode: () => 'push-to-talk',
      onHoldStart,
      onHoldEnd,
      onContinuousToggle
    })

    // Initial keydown starts hold.
    ctrl.trigger()
    expect(onHoldStart).toHaveBeenCalledTimes(1)
    expect(onHoldEnd).not.toHaveBeenCalled()
    expect(ctrl.isHolding()).toBe(true)

    // Simulate OS initial key-repeat delay (450ms) followed by 50ms repeats for 1 second.
    vi.advanceTimersByTime(450)
    for (let i = 0; i < 20; i++) {
      ctrl.trigger()
      vi.advanceTimersByTime(50)
    }
    expect(onHoldStart).toHaveBeenCalledTimes(1)
    expect(onHoldEnd).not.toHaveBeenCalled()
    expect(ctrl.isHolding()).toBe(true)

    // User releases the key; hold ends cleanly after PTT_HOLD_REPEAT_MS without flickering.
    vi.advanceTimersByTime(PTT_HOLD_REPEAT_MS)
    expect(onHoldEnd).toHaveBeenCalledTimes(1)
    expect(ctrl.isHolding()).toBe(false)
    expect(onContinuousToggle).not.toHaveBeenCalled()
  })

  it('releases a short push-to-talk press after initial timeout when no key-repeat arrives', () => {
    vi.useFakeTimers()
    const onHoldStart = vi.fn()
    const onHoldEnd = vi.fn()
    const ctrl = createVoiceShortcutController({
      getMode: () => 'push-to-talk',
      onHoldStart,
      onHoldEnd,
      onContinuousToggle: () => {}
    })

    ctrl.trigger()
    expect(onHoldStart).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(PTT_HOLD_INITIAL_MS - 1)
    expect(onHoldEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onHoldEnd).toHaveBeenCalledTimes(1)
    expect(ctrl.isHolding()).toBe(false)
  })

  it('suppresses OS key-repeat bursts in continuous mode so mute toggles only once per press', () => {
    vi.useFakeTimers()
    const onContinuousToggle = vi.fn()
    const ctrl = createVoiceShortcutController({
      getMode: () => 'continuous',
      onHoldStart: () => {},
      onHoldEnd: () => {},
      onContinuousToggle
    })

    ctrl.trigger()
    expect(onContinuousToggle).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(400)
    ctrl.trigger()
    vi.advanceTimersByTime(50)
    ctrl.trigger()
    expect(onContinuousToggle).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(CONTINUOUS_BURST_REPEAT_MS + 10)
    ctrl.trigger()
    expect(onContinuousToggle).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(CONTINUOUS_BURST_INITIAL_MS + 10)
    ctrl.trigger()
    expect(onContinuousToggle).toHaveBeenCalledTimes(3)
  })
})
