import type { VoiceConciergeMode } from '@antumi/protocol'
import { perform } from './core-store'
import { onVoiceShortcutTriggered, requestVoiceMicPermission, setVoiceGlobalShortcut } from './desktop-bridge'
import { setPreference, usePreferences } from './preferences'
import {
  onVoiceConciergeSdp,
  onVoiceConciergeTranscript,
  onVoiceConciergeTtsAudio,
  onVoiceConciergeTtsClear,
  useVoiceConcierge,
  type VoiceConciergeTtsAudioChunk
} from './voice-concierge-store'
import { createVoiceShortcutController } from './voice-shortcut-hold'

// Main-window WebRTC audio host for the global voice concierge.
// Keeps the microphone stream, RTCPeerConnection, echo-cancelled remote audio playback, and
// global shortcut / push-to-talk state alive regardless of whether the desktop pet window is open.

const ICE_GATHER_TIMEOUT_MS = 2000
const PTT_AUTO_MUTE_DELAY_MS = 1000

let pc: RTCPeerConnection | null = null
let localStream: MediaStream | null = null
let remoteAudio: HTMLAudioElement | null = null
let audioCtx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let levelTimer: ReturnType<typeof setInterval> | null = null
let pttAutoMuteTimer: ReturnType<typeof setTimeout> | null = null
let pttHoldActive = false
let startPendingTalk = false
let startingLocal = false

// Sequential playback queue for external TTS (Volcengine Seed-TTS) with instant barge-in clear.
const ttsQueue: VoiceConciergeTtsAudioChunk[] = []
let ttsCurrentAudio: HTMLAudioElement | null = null
let ttsCurrentUrl: string | null = null
let previewAudio: HTMLAudioElement | null = null
let previewObjectUrl: string | null = null

function base64ToBlobUrl(mimeType: string, base64: string): string {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }))
}

function clearTtsPlayback(): void {
  ttsQueue.length = 0
  if (ttsCurrentAudio) {
    ttsCurrentAudio.onended = null
    ttsCurrentAudio.onerror = null
    ttsCurrentAudio.pause()
    ttsCurrentAudio.src = ''
    ttsCurrentAudio = null
  }
  if (ttsCurrentUrl) {
    URL.revokeObjectURL(ttsCurrentUrl)
    ttsCurrentUrl = null
  }
}

function pumpTtsPlayback(): void {
  if (ttsCurrentAudio || ttsQueue.length === 0) return
  const next = ttsQueue.shift()!
  const url = base64ToBlobUrl(next.mimeType, next.audioBase64)
  const el = new Audio(url)
  ttsCurrentAudio = el
  ttsCurrentUrl = url
  const finish = () => {
    if (ttsCurrentAudio !== el) return
    ttsCurrentAudio = null
    if (ttsCurrentUrl === url) {
      URL.revokeObjectURL(url)
      ttsCurrentUrl = null
    }
    pumpTtsPlayback()
  }
  el.onended = finish
  el.onerror = finish
  void el.play().catch(finish)
}

function enqueueTtsPlayback(chunk: VoiceConciergeTtsAudioChunk): void {
  ttsQueue.push(chunk)
  ttsQueue.sort((a, b) => a.seq - b.seq)
  pumpTtsPlayback()
}

export function stopPreviewAudio(): void {
  if (previewAudio) {
    previewAudio.pause()
    previewAudio.src = ''
    previewAudio = null
  }
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl)
    previewObjectUrl = null
  }
}

export function playPreviewBase64(mimeType: string, audioBase64: string): void {
  stopPreviewAudio()
  const url = base64ToBlobUrl(mimeType, audioBase64)
  previewObjectUrl = url
  const el = new Audio(url)
  previewAudio = el
  el.onended = () => { if (previewAudio === el) stopPreviewAudio() }
  el.onerror = () => { if (previewAudio === el) stopPreviewAudio() }
  void el.play().catch(() => stopPreviewAudio())
}

export function playPreviewUrl(url: string, onEnd?: () => void): void {
  stopPreviewAudio()
  const el = new Audio(url)
  previewAudio = el
  const finish = () => {
    if (previewAudio === el) stopPreviewAudio()
    onEnd?.()
  }
  el.onended = finish
  el.onerror = finish
  void el.play().catch(finish)
}

function clearPttTimer(): void {
  if (pttAutoMuteTimer) {
    clearTimeout(pttAutoMuteTimer)
    pttAutoMuteTimer = null
  }
}

function shouldMuteCodexRemoteAudio(): boolean {
  const tts = useVoiceConcierge.getState().profile.tts
  return tts.engine === 'volcengine' && tts.volcengine.hasSecret
}

function syncRemoteAudioMute(): void {
  if (!remoteAudio) return
  const muted = shouldMuteCodexRemoteAudio()
  remoteAudio.muted = muted
  remoteAudio.volume = muted ? 0 : 1
}

function setLocalTrackEnabled(enabled: boolean): void {
  if (!localStream) return
  for (const track of localStream.getAudioTracks()) {
    track.enabled = enabled
  }
}

function startLevelMeter(stream: MediaStream): void {
  stopLevelMeter()
  try {
    const AudioCtor = window.AudioContext
    if (!AudioCtor) return
    audioCtx = new AudioCtor()
    const source = audioCtx.createMediaStreamSource(stream)
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)
    const data = new Uint8Array(analyser.frequencyBinCount)
    levelTimer = setInterval(() => {
      const store = useVoiceConcierge.getState()
      if (!analyser || store.state.muted || store.state.status !== 'active') {
        if (store.micLevel !== 0) store.setMicLevel(0)
        return
      }
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) {
        const v = (data[i]! - 128) / 128
        sum += v * v
      }
      const rms = Math.min(1, Math.sqrt(sum / data.length) * 4)
      store.setMicLevel(rms)
    }, 80)
  } catch {
    // Metering is decorative; ignore AudioContext restrictions.
  }
}

function stopLevelMeter(): void {
  if (levelTimer) {
    clearInterval(levelTimer)
    levelTimer = null
  }
  analyser = null
  if (audioCtx) {
    void audioCtx.close().catch(() => {})
    audioCtx = null
  }
  useVoiceConcierge.getState().setMicLevel(0)
}

function teardownWebRtc(): void {
  clearPttTimer()
  clearTtsPlayback()
  pttHoldActive = false
  startPendingTalk = false
  stopLevelMeter()
  if (pc) {
    pc.ontrack = null
    pc.onconnectionstatechange = null
    try { pc.close() } catch { /* ignore */ }
    pc = null
  }
  if (localStream) {
    for (const track of localStream.getTracks()) track.stop()
    localStream = null
  }
  if (remoteAudio) {
    remoteAudio.pause()
    remoteAudio.srcObject = null
    remoteAudio.remove()
    remoteAudio = null
  }
}

async function waitForIceGathering(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === 'complete') return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      peer.removeEventListener('icegatheringstatechange', onChange)
      resolve()
    }, ICE_GATHER_TIMEOUT_MS)
    const onChange = () => {
      if (peer.iceGatheringState === 'complete') {
        clearTimeout(timer)
        peer.removeEventListener('icegatheringstatechange', onChange)
        resolve()
      }
    }
    peer.addEventListener('icegatheringstatechange', onChange)
  })
}

async function applyRemoteSdp(sdp: string): Promise<void> {
  if (!pc) return
  try {
    await pc.setRemoteDescription({ type: 'answer', sdp })
  } catch (error) {
    console.error('[antumi] failed to apply voice concierge SDP answer', error)
    await stopVoiceConcierge()
  }
}

export async function startVoiceConcierge(options?: { mode?: VoiceConciergeMode; talkImmediately?: boolean }): Promise<boolean> {
  if (startingLocal) return false
  const store = useVoiceConcierge.getState()
  if (!store.supported) return false
  startingLocal = true
  try {
    const mode = options?.mode ?? usePreferences.getState().voiceConciergeMode
    const shouldStartMuted = mode === 'push-to-talk' && !options?.talkImmediately
    startPendingTalk = Boolean(options?.talkImmediately && mode === 'push-to-talk')

    const micAccess = await requestVoiceMicPermission()
    if (!micAccess.granted) {
      useVoiceConcierge.getState().applyState({
        ...useVoiceConcierge.getState().state,
        status: 'error',
        error: '麦克风权限未授权，请在系统设置 → 隐私与安全性 → 麦克风 中允许 Antumi'
      })
      return false
    }

    const keepHold = pttHoldActive
    teardownWebRtc()
    pttHoldActive = keepHold
    startPendingTalk = Boolean(options?.talkImmediately && mode === 'push-to-talk' && !keepHold)

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    })
    localStream = stream
    setLocalTrackEnabled(!shouldStartMuted)
    startLevelMeter(stream)

    const peer = new RTCPeerConnection()
    pc = peer
    for (const track of stream.getAudioTracks()) {
      peer.addTrack(track, stream)
    }
    // Codex app-server expects the oai-events data channel in the WebRTC offer.
    peer.createDataChannel('oai-events')

    const audioEl = document.createElement('audio')
    audioEl.autoplay = true
    audioEl.style.display = 'none'
    document.body.appendChild(audioEl)
    remoteAudio = audioEl
    syncRemoteAudioMute()
    peer.ontrack = (event) => {
      if (remoteAudio && event.streams[0]) {
        remoteAudio.srcObject = event.streams[0]
        syncRemoteAudioMute()
        void remoteAudio.play().catch(() => {})
      }
    }
    peer.onconnectionstatechange = () => {
      if (peer !== pc) return
      if (peer.connectionState === 'failed' || peer.connectionState === 'closed') {
        void stopVoiceConcierge()
      }
    }

    const offer = await peer.createOffer()
    await peer.setLocalDescription(offer)
    await waitForIceGathering(peer)
    const offerSdp = peer.localDescription?.sdp
    if (!offerSdp) {
      teardownWebRtc()
      return false
    }

    const started = await perform((rpc) => rpc.call('voiceConcierge.start', {
      sdp: offerSdp,
      mode,
      muted: shouldStartMuted
    }))
    if (!started) {
      teardownWebRtc()
      return false
    }
    useVoiceConcierge.getState().applyState(started)
    return true
  } catch (error) {
    teardownWebRtc()
    const message = error instanceof Error ? error.message : '无法启动语音管家'
    useVoiceConcierge.getState().applyState({
      ...useVoiceConcierge.getState().state,
      status: 'error',
      error: message
    })
    return false
  } finally {
    startingLocal = false
  }
}

export async function stopVoiceConcierge(): Promise<void> {
  teardownWebRtc()
  const next = await perform((rpc) => rpc.call('voiceConcierge.stop', {}))
  if (next) useVoiceConcierge.getState().applyState(next)
}

export async function setVoiceConciergeMuted(muted: boolean): Promise<void> {
  clearPttTimer()
  setLocalTrackEnabled(!muted)
  const next = await perform((rpc) => rpc.call('voiceConcierge.setMuted', { muted }))
  if (next) useVoiceConcierge.getState().applyState(next)
}

export async function toggleVoiceConciergeMute(): Promise<void> {
  const current = useVoiceConcierge.getState().state
  if (current.status !== 'active' && current.status !== 'starting') {
    await startVoiceConcierge({ talkImmediately: true })
    return
  }
  await setVoiceConciergeMuted(!current.muted)
}

export async function toggleVoiceConcierge(): Promise<void> {
  const status = useVoiceConcierge.getState().state.status
  if (status === 'active' || status === 'starting') {
    await stopVoiceConcierge()
  } else {
    await startVoiceConcierge()
  }
}

export async function setVoiceConciergeMode(mode: VoiceConciergeMode): Promise<void> {
  setPreference('voiceConciergeMode', mode)
  const status = useVoiceConcierge.getState().state.status
  if (status === 'active' || status === 'starting') {
    if (mode === 'push-to-talk') {
      setLocalTrackEnabled(false)
    } else {
      setLocalTrackEnabled(true)
    }
    const next = await perform((rpc) => rpc.call('voiceConcierge.setMode', { mode }))
    if (next) useVoiceConcierge.getState().applyState(next)
    if (mode === 'continuous') {
      await setVoiceConciergeMuted(false)
    }
  }
}

// Press-and-hold PTT helpers for UI buttons and global hold-to-talk shortcut.
export function beginPushToTalkHold(): void {
  const state = useVoiceConcierge.getState().state
  pttHoldActive = true
  startPendingTalk = false
  clearPttTimer()
  if (state.status === 'off' || state.status === 'error') {
    void startVoiceConcierge({ mode: 'push-to-talk', talkImmediately: true }).then((ok) => {
      if (ok && !pttHoldActive && useVoiceConcierge.getState().state.mode === 'push-to-talk') {
        void setVoiceConciergeMuted(true)
      }
    })
    return
  }
  if (state.status === 'active' && state.muted) {
    void setVoiceConciergeMuted(false)
  } else if (state.status === 'active') {
    setLocalTrackEnabled(true)
  }
}

export function endPushToTalkHold(): void {
  if (!pttHoldActive) return
  pttHoldActive = false
  const state = useVoiceConcierge.getState().state
  if ((state.status === 'active' || state.status === 'starting') && state.mode === 'push-to-talk') {
    void setVoiceConciergeMuted(true)
  }
}

const shortcutController = createVoiceShortcutController({
  getMode: () => usePreferences.getState().voiceConciergeMode,
  onHoldStart: () => {
    beginPushToTalkHold()
  },
  onHoldEnd: () => {
    endPushToTalkHold()
  },
  onContinuousToggle: () => {
    const state = useVoiceConcierge.getState().state
    if (state.status === 'off' || state.status === 'error') {
      void startVoiceConcierge({ mode: 'continuous', talkImmediately: true })
      return
    }
    if (state.status === 'active') {
      void setVoiceConciergeMuted(!state.muted)
    }
  }
})

async function syncGlobalShortcut(accelerator: string): Promise<void> {
  const trimmed = accelerator.trim()
  if (!trimmed) {
    await setVoiceGlobalShortcut(null)
    useVoiceConcierge.getState().setShortcutStatus(null, null)
    return
  }
  const result = await setVoiceGlobalShortcut(trimmed)
  if (result.ok) {
    useVoiceConcierge.getState().setShortcutStatus(result.accelerator, null)
    return
  }
  // If the default Alt+Space is taken by the OS/launcher, fall back once to Cmd/Ctrl+Shift+V.
  if (trimmed === 'Alt+Space') {
    const fallback = await setVoiceGlobalShortcut('CommandOrControl+Shift+V')
    if (fallback.ok) {
      setPreference('voiceConciergeShortcut', 'CommandOrControl+Shift+V')
      useVoiceConcierge.getState().setShortcutStatus(fallback.accelerator, null)
      return
    }
  }
  useVoiceConcierge.getState().setShortcutStatus(null, result.error ?? '快捷键注册失败')
}

export function startVoiceConciergeHost(): () => void {
  const unsubSdp = onVoiceConciergeSdp((payload) => {
    void applyRemoteSdp(payload.sdp)
  })
  const unsubTtsAudio = onVoiceConciergeTtsAudio((chunk) => {
    enqueueTtsPlayback(chunk)
  })
  const unsubTtsClear = onVoiceConciergeTtsClear(() => {
    clearTtsPlayback()
  })

  const unsubTranscript = onVoiceConciergeTranscript((transcript) => {
    const state = useVoiceConcierge.getState().state
    if (
      state.status === 'active'
      && state.mode === 'push-to-talk'
      && !state.muted
      && !pttHoldActive
      && startPendingTalk
      && transcript.role === 'user'
      && transcript.done
    ) {
      clearPttTimer()
      pttAutoMuteTimer = setTimeout(() => {
        pttAutoMuteTimer = null
        startPendingTalk = false
        if (useVoiceConcierge.getState().state.mode === 'push-to-talk' && !pttHoldActive) {
          void setVoiceConciergeMuted(true)
        }
      }, PTT_AUTO_MUTE_DELAY_MS)
    }
  })

  const unsubState = useVoiceConcierge.subscribe((next, prev) => {
    if (next.state.status === 'off' && prev.state.status !== 'off' && pc) {
      teardownWebRtc()
    }
    if (next.state.muted !== prev.state.muted) {
      setLocalTrackEnabled(!next.state.muted)
    }
    if (next.profile.tts !== prev.profile.tts) {
      syncRemoteAudioMute()
      if (!shouldMuteCodexRemoteAudio()) clearTtsPlayback()
    }
  })

  const unsubShortcut = onVoiceShortcutTriggered(() => {
    shortcutController.trigger()
  })

  let lastShortcut = usePreferences.getState().voiceConciergeShortcut
  void syncGlobalShortcut(lastShortcut)
  const unsubPrefs = usePreferences.subscribe((next) => {
    if (next.voiceConciergeShortcut !== lastShortcut) {
      lastShortcut = next.voiceConciergeShortcut
      void syncGlobalShortcut(lastShortcut)
    }
  })

  return () => {
    unsubSdp()
    unsubTtsAudio()
    unsubTtsClear()
    unsubTranscript()
    unsubState()
    unsubShortcut()
    unsubPrefs()
    shortcutController.cancel()
    teardownWebRtc()
    stopPreviewAudio()
    void setVoiceGlobalShortcut(null)
  }
}
