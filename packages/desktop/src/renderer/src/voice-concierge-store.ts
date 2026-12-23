import { create } from 'zustand'
import type {
  VoiceConciergeAction,
  VoiceConciergeProfile,
  VoiceConciergeState,
  VoiceConciergeTranscript
} from '@antumi/protocol'

export type VoiceConciergeClientStore = {
  supported: boolean
  state: VoiceConciergeState
  profile: VoiceConciergeProfile
  micLevel: number
  shortcutRegistered: string | null
  shortcutError: string | null
  pendingSdp: { sdp: string; threadId: string } | null
  setSupported: (supported: boolean) => void
  applyState: (state: VoiceConciergeState) => void
  applyProfile: (profile: VoiceConciergeProfile) => void
  applyTranscript: (transcript: VoiceConciergeTranscript) => void
  applyAction: (action: VoiceConciergeAction) => void
  setPendingSdp: (payload: { sdp: string; threadId: string } | null) => void
  setMicLevel: (level: number) => void
  setShortcutStatus: (registered: string | null, error: string | null) => void
  reset: () => void
}

export const INITIAL_VOICE_CONCIERGE_PROFILE: VoiceConciergeProfile = {
  memories: [],
  dictionary: [],
  instructions: '',
  defaultPermissionMode: 'bypass'
}

export const INITIAL_VOICE_CONCIERGE_STATE: VoiceConciergeState = {
  available: false,
  unavailableReason: null,
  status: 'off',
  mode: 'continuous',
  muted: false,
  activity: 'idle',
  error: null,
  threadId: null,
  transcript: null,
  lastAction: null,
  recentActions: [],
  startedAt: null
}

const sdpListeners = new Set<(payload: { sdp: string; threadId: string }) => void>()
const transcriptListeners = new Set<(payload: VoiceConciergeTranscript) => void>()

export function onVoiceConciergeSdp(listener: (payload: { sdp: string; threadId: string }) => void): () => void {
  sdpListeners.add(listener)
  return () => sdpListeners.delete(listener)
}

export function onVoiceConciergeTranscript(listener: (payload: VoiceConciergeTranscript) => void): () => void {
  transcriptListeners.add(listener)
  return () => transcriptListeners.delete(listener)
}

export function emitVoiceConciergeSdp(payload: { sdp: string; threadId: string }): void {
  useVoiceConcierge.getState().setPendingSdp(payload)
  sdpListeners.forEach((listener) => listener(payload))
}

export function emitVoiceConciergeTranscript(payload: VoiceConciergeTranscript): void {
  useVoiceConcierge.getState().applyTranscript(payload)
  transcriptListeners.forEach((listener) => listener(payload))
}

export const useVoiceConcierge = create<VoiceConciergeClientStore>()((set) => ({
  supported: false,
  state: INITIAL_VOICE_CONCIERGE_STATE,
  profile: INITIAL_VOICE_CONCIERGE_PROFILE,
  micLevel: 0,
  shortcutRegistered: null,
  shortcutError: null,
  pendingSdp: null,
  setSupported: (supported) => set({ supported }),
  applyState: (state) => set({ state }),
  applyProfile: (profile) => set({ profile }),
  applyTranscript: (transcript) => set((prev) => ({
    state: {
      ...prev.state,
      transcript,
      activity: transcript.done
        ? (transcript.role === 'user' ? 'thinking' : (prev.state.muted ? 'idle' : 'listening'))
        : (transcript.role === 'assistant' ? 'speaking' : 'listening')
    }
  })),
  applyAction: (action) => set((prev) => ({
    state: {
      ...prev.state,
      lastAction: action,
      recentActions: [action, ...prev.state.recentActions.filter((item) => item.id !== action.id)].slice(0, 10)
    }
  })),
  setPendingSdp: (pendingSdp) => set({ pendingSdp }),
  setMicLevel: (micLevel) => set({ micLevel }),
  setShortcutStatus: (shortcutRegistered, shortcutError) => set({ shortcutRegistered, shortcutError }),
  reset: () => set({
    supported: false,
    state: INITIAL_VOICE_CONCIERGE_STATE,
    profile: INITIAL_VOICE_CONCIERGE_PROFILE,
    micLevel: 0,
    pendingSdp: null
  })
}))
