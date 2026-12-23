import { randomUUID } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import WebSocket from 'ws'
import {
  DEFAULT_VOLCENGINE_HTTP_ENDPOINT,
  DEFAULT_VOLCENGINE_RESOURCE_ID,
  DEFAULT_VOLCENGINE_SPEAKER,
  DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT,
  DEFAULT_VOLCENGINE_TTS3_MODEL_ID,
  DEFAULT_VOLCENGINE_TTS_ENDPOINT,
  findVolcengineDialectLabel,
  isVolcengineTts3Resource,
  type VolcengineAuthMode
} from '@antumi/protocol'
import { Rejection } from './rejection'

export type VolcengineTtsRequest = {
  text: string
  speaker?: string
  resourceId?: string
  languageCode?: string
  styleInstruction?: string
  speechRate?: number
  authMode: VolcengineAuthMode
  appId?: string
  secret: string
  endpoint?: string
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  wsFactory?: (url: string, headers: Record<string, string>) => WebSocket
}

export type VolcengineTtsResult = {
  mimeType: string
  audioBase64: string
}

const REQUEST_TIMEOUT_MS = 18_000
const VOLCENGINE_DONE_CODE = 20000000

// Volcengine V3 bidirectional WebSocket binary protocol constants.
export const VOLC_EVENT = {
  StartConnection: 1,
  FinishConnection: 2,
  ConnectionStarted: 50,
  ConnectionFailed: 51,
  ConnectionFinished: 52,
  StartSession: 100,
  CancelSession: 101,
  FinishSession: 102,
  SessionStarted: 150,
  SessionCanceled: 151,
  SessionFinished: 152,
  SessionFailed: 153,
  TaskRequest: 200,
  TTSSentenceStart: 350,
  TTSSentenceEnd: 351,
  TTSResponse: 352
} as const

const MSG_FULL_CLIENT_REQUEST = 0x1
const MSG_FULL_SERVER_RESPONSE = 0x9
const MSG_AUDIO_ONLY_RESPONSE = 0xb
const MSG_ERROR = 0xf
const FLAG_WITH_EVENT = 0x4
const SERIALIZATION_JSON = 0x1
const COMPRESSION_GZIP = 0x1

function validateEndpoint(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Rejection('volcengine-tts-invalid-endpoint', '火山引擎 TTS 接口地址格式无效')
  }
  if (!['wss:', 'ws:', 'https:', 'http:'].includes(url.protocol)) {
    throw new Rejection('volcengine-tts-invalid-endpoint', '火山引擎 TTS 接口地址必须使用 wss/ws 或 https/http')
  }
  if (url.username || url.password) {
    throw new Rejection('volcengine-tts-invalid-endpoint', '接口地址中不能包含凭据')
  }
  return url
}

export function cleanForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~#>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Streams assistant transcript deltas into low-latency speakable sentences so TTS playback
// begins on the first clause instead of waiting for the entire reply to finish.
export class SentenceChunker {
  private buffer = ''

  push(delta: string): string[] {
    if (!delta) return []
    this.buffer += delta
    const out: string[] = []
    while (this.buffer.length > 0) {
      const hard = this.buffer.search(/[。！？!?\n；;]/)
      if (hard !== -1) {
        const piece = cleanForSpeech(this.buffer.slice(0, hard + 1))
        this.buffer = this.buffer.slice(hard + 1)
        if (piece) out.push(piece)
        continue
      }
      if (this.buffer.length >= 36) {
        const soft = this.buffer.slice(12).search(/[，,、：:]/)
        if (soft !== -1) {
          const cut = 12 + soft + 1
          const piece = cleanForSpeech(this.buffer.slice(0, cut))
          this.buffer = this.buffer.slice(cut)
          if (piece) out.push(piece)
          continue
        }
      }
      break
    }
    return out
  }

  flush(): string[] {
    const rest = cleanForSpeech(this.buffer)
    this.buffer = ''
    return rest ? [rest] : []
  }

  reset(): void {
    this.buffer = ''
  }
}

export function encodeVolcWsFrame(event: number, payload: Record<string, unknown>, sessionId?: string): Buffer {
  const header = Buffer.from([
    0x11, // protocol v1, header size 1 (4 bytes)
    (MSG_FULL_CLIENT_REQUEST << 4) | FLAG_WITH_EVENT,
    (SERIALIZATION_JSON << 4) | 0x0,
    0x00
  ])
  const eventBuf = Buffer.alloc(4)
  eventBuf.writeInt32BE(event, 0)
  const payloadBuf = Buffer.from(JSON.stringify(payload), 'utf8')
  const payloadLen = Buffer.alloc(4)
  payloadLen.writeUInt32BE(payloadBuf.length, 0)

  if (sessionId !== undefined) {
    const sidBuf = Buffer.from(sessionId, 'utf8')
    const sidLen = Buffer.alloc(4)
    sidLen.writeUInt32BE(sidBuf.length, 0)
    return Buffer.concat([header, eventBuf, sidLen, sidBuf, payloadLen, payloadBuf])
  }
  return Buffer.concat([header, eventBuf, payloadLen, payloadBuf])
}

export type DecodedVolcWsFrame =
  | { kind: 'error'; code: number; message: string }
  | { kind: 'audio'; event: number; sessionId?: string; audio: Buffer }
  | { kind: 'event'; event: number; id?: string; payload: unknown }

export function decodeVolcWsFrame(buf: Buffer): DecodedVolcWsFrame | null {
  if (buf.length < 4) return null
  const headerSize = (buf[0]! & 0x0f) * 4
  const msgType = (buf[1]! >> 4) & 0x0f
  const flags = buf[1]! & 0x0f
  const compression = buf[2]! & 0x0f
  let offset = headerSize

  const inflate = (raw: Buffer): Buffer => (compression === COMPRESSION_GZIP && raw.length > 0 ? gunzipSync(raw) : raw)

  if (msgType === MSG_ERROR) {
    if (buf.length < offset + 8) return { kind: 'error', code: -1, message: '未知二进制错误帧' }
    const code = buf.readUInt32BE(offset)
    const size = buf.readUInt32BE(offset + 4)
    const raw = buf.subarray(offset + 8, offset + 8 + size)
    const text = inflate(raw).toString('utf8')
    return { kind: 'error', code, message: text || `错误码 ${code}` }
  }

  let event = 0
  if (flags & FLAG_WITH_EVENT) {
    if (buf.length < offset + 4) return null
    event = buf.readInt32BE(offset)
    offset += 4
  }

  const readSized = (): Buffer | null => {
    if (buf.length < offset + 4) return null
    const len = buf.readUInt32BE(offset)
    offset += 4
    if (buf.length < offset + len) return null
    const slice = buf.subarray(offset, offset + len)
    offset += len
    return slice
  }

  // ConnectionStarted / ConnectionFinished carry connectionId; Session/TTS events carry sessionId.
  let id: string | undefined
  const hasIdPrefix = event !== VOLC_EVENT.ConnectionFailed && event !== 0
  if (hasIdPrefix && buf.length >= offset + 4) {
    const first = readSized()
    if (first === null) return null
    // When there are still bytes left for a payload, the first sized field is connectionId/sessionId.
    if (buf.length >= offset + 4) {
      id = first.toString('utf8')
    } else {
      // Only a single sized field exists (e.g. ConnectionFailed payload without connectionId).
      const payloadBuf = inflate(first)
      if (msgType === MSG_AUDIO_ONLY_RESPONSE) {
        return { kind: 'audio', event, audio: payloadBuf }
      }
      let payload: unknown = payloadBuf.toString('utf8')
      try { payload = JSON.parse(String(payload)) } catch { /* plain text */ }
      return { kind: 'event', event, payload }
    }
  }

  const rawPayload = readSized() ?? Buffer.alloc(0)
  const payloadBuf = inflate(rawPayload)
  if (msgType === MSG_AUDIO_ONLY_RESPONSE || event === VOLC_EVENT.TTSResponse) {
    return { kind: 'audio', event, ...(id ? { sessionId: id } : {}), audio: payloadBuf }
  }
  if (msgType === MSG_FULL_SERVER_RESPONSE) {
    let payload: unknown = payloadBuf.toString('utf8')
    if (payloadBuf.length > 0) {
      try { payload = JSON.parse(payloadBuf.toString('utf8')) } catch { /* keep string */ }
    }
    return { kind: 'event', event, ...(id ? { id } : {}), payload }
  }
  return null
}

function parseErrorPayload(payload: unknown): string {
  if (typeof payload === 'object' && payload !== null) {
    const record = payload as { message?: unknown; error?: unknown; status_text?: unknown }
    const msg = record.message ?? record.error ?? record.status_text
    if (typeof msg === 'string' && msg.trim()) return msg.trim()
  }
  if (typeof payload === 'string' && payload.trim()) return payload.trim()
  return JSON.stringify(payload)
}

async function synthesizeViaWebSocket(
  url: URL,
  text: string,
  speaker: string,
  resourceId: string,
  speechRate: number,
  req: VolcengineTtsRequest
): Promise<VolcengineTtsResult> {
  const headers: Record<string, string> = {
    'X-Api-Resource-Id': resourceId,
    'X-Api-Connect-Id': randomUUID()
  }
  if (req.authMode === 'api-key') {
    headers['X-Api-Key'] = req.secret.trim()
  } else {
    headers['X-Api-App-Id'] = req.appId?.trim() ?? ''
    headers['X-Api-Access-Key'] = req.secret.trim()
  }

  const ws = req.wsFactory ? req.wsFactory(url.toString(), headers) : new WebSocket(url.toString(), { headers })
  const sessionId = randomUUID()
  const chunks: Buffer[] = []

  return new Promise<VolcengineTtsResult>((resolve, reject) => {
    let settled = false
    const done = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      req.signal?.removeEventListener('abort', onAbort)
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(encodeVolcWsFrame(VOLC_EVENT.FinishConnection, {}))
        }
        ws.close()
      } catch { /* ignore */ }
      fn()
    }

    const onAbort = () => done(() => reject(new Rejection('volcengine-tts-aborted', '语音合成已取消')))
    if (req.signal?.aborted) {
      onAbort()
      return
    }
    req.signal?.addEventListener('abort', onAbort, { once: true })

    const timer = setTimeout(() => {
      done(() => reject(new Rejection('volcengine-tts-timeout', '火山引擎双向流式 TTS 请求超时')))
    }, REQUEST_TIMEOUT_MS)

    const audioParams = { format: 'mp3', sample_rate: 24000, speech_rate: speechRate }

    ws.on('open', () => {
      ws.send(encodeVolcWsFrame(VOLC_EVENT.StartConnection, {}))
    })

    ws.on('unexpected-response', (_req, res) => {
      const bodyChunks: Buffer[] = []
      res.on('data', (c: Buffer) => bodyChunks.push(c))
      res.on('end', () => {
        const detail = Buffer.concat(bodyChunks).toString('utf8').slice(0, 240)
        done(() => reject(new Rejection(
          'volcengine-tts-http-error',
          `火山引擎 WebSocket 鉴权失败 (HTTP ${res.statusCode ?? 0})${detail ? `：${detail}` : ''}`
        )))
      })
    })

    ws.on('error', (error) => {
      done(() => reject(new Rejection(
        'volcengine-tts-ws-error',
        `火山引擎 WebSocket 连接失败：${error instanceof Error ? error.message : String(error)}`
      )))
    })

    ws.on('message', (data) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer)
      const frame = decodeVolcWsFrame(buf)
      if (!frame) return
      if (frame.kind === 'error') {
        done(() => reject(new Rejection('volcengine-tts-api-error', `火山引擎 TTS 报错 (${frame.code})：${frame.message}`)))
        return
      }
      if (frame.kind === 'audio') {
        if (frame.audio.length > 0) chunks.push(frame.audio)
        return
      }
      switch (frame.event) {
        case VOLC_EVENT.ConnectionStarted:
          ws.send(encodeVolcWsFrame(VOLC_EVENT.StartSession, {
            user: { uid: 'antumi-voice-concierge' },
            event: VOLC_EVENT.StartSession,
            namespace: 'BidirectionalTTS',
            req_params: { speaker, audio_params: audioParams }
          }, sessionId))
          break
        case VOLC_EVENT.SessionStarted:
          ws.send(encodeVolcWsFrame(VOLC_EVENT.TaskRequest, {
            user: { uid: 'antumi-voice-concierge' },
            event: VOLC_EVENT.TaskRequest,
            namespace: 'BidirectionalTTS',
            req_params: { text, speaker, audio_params: audioParams }
          }, sessionId))
          ws.send(encodeVolcWsFrame(VOLC_EVENT.FinishSession, {}, sessionId))
          break
        case VOLC_EVENT.SessionFinished:
          if (chunks.length === 0) {
            done(() => reject(new Rejection('volcengine-tts-empty-audio', '火山引擎未返回音频数据，请检查音色 ID 与 Resource-Id 是否匹配')))
          } else {
            done(() => resolve({ mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }))
          }
          break
        case VOLC_EVENT.ConnectionFailed:
        case VOLC_EVENT.SessionFailed:
          done(() => reject(new Rejection(
            'volcengine-tts-api-error',
            `火山引擎 TTS 失败 (event ${frame.event})：${parseErrorPayload(frame.payload)}`
          )))
          break
      }
    })

    ws.on('close', (code, reason) => {
      if (settled) return
      if (chunks.length > 0) {
        done(() => resolve({ mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }))
      } else {
        const detail = reason.toString('utf8')
        done(() => reject(new Rejection('volcengine-tts-closed', `火山引擎连接提前关闭 (${code}${detail ? `: ${detail}` : ''})`)))
      }
    })
  })
}

async function synthesizeViaHttp(
  url: URL,
  text: string,
  speaker: string,
  resourceId: string,
  speechRate: number,
  req: VolcengineTtsRequest
): Promise<VolcengineTtsResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Resource-Id': resourceId,
    'X-Api-Request-Id': randomUUID()
  }
  if (req.authMode === 'api-key') {
    headers['X-Api-Key'] = req.secret.trim()
  } else {
    headers['X-Api-App-Id'] = req.appId?.trim() ?? ''
    headers['X-Api-Access-Key'] = req.secret.trim()
  }

  const body = JSON.stringify({
    user: { uid: 'antumi-voice-concierge' },
    req_params: {
      text,
      speaker,
      audio_params: {
        format: 'mp3',
        sample_rate: 24000,
        speech_rate: speechRate
      }
    }
  })

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(new Error('火山引擎语音合成请求超时')), REQUEST_TIMEOUT_MS)
  const onParentAbort = () => controller.abort(req.signal?.reason)
  req.signal?.addEventListener('abort', onParentAbort, { once: true })

  try {
    const fetchFn = req.fetchImpl ?? globalThis.fetch
    const response = await fetchFn(url.toString(), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal
    })

    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Rejection(
        'volcengine-tts-http-error',
        `火山引擎 TTS 请求失败 (HTTP ${response.status})${detail ? `：${detail.slice(0, 240)}` : ''}`
      )
    }

    if (contentType.toLowerCase().includes('audio/')) {
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length === 0) throw new Rejection('volcengine-tts-empty-audio', '火山引擎未返回音频数据')
      return { mimeType: contentType.split(';')[0]!.trim(), audioBase64: bytes.toString('base64') }
    }

    const rawText = await response.text()
    const chunks: Buffer[] = []
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let frame: { code?: number; message?: string; data?: string | null }
      try {
        frame = JSON.parse(trimmed) as { code?: number; message?: string; data?: string | null }
      } catch {
        continue
      }
      if (typeof frame.data === 'string' && frame.data.length > 0) {
        chunks.push(Buffer.from(frame.data, 'base64'))
      }
      if (frame.code !== undefined && frame.code !== 0 && frame.code !== VOLCENGINE_DONE_CODE) {
        throw new Rejection(
          'volcengine-tts-api-error',
          `火山引擎 TTS 报错 (code ${frame.code})：${frame.message || '请检查 Resource-Id、音色 ID 和凭据是否正确'}`
        )
      }
    }

    if (chunks.length === 0) {
      throw new Rejection('volcengine-tts-empty-audio', '火山引擎未返回音频片段，请检查音色与 Resource-Id 是否匹配')
    }
    return { mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }
  } finally {
    clearTimeout(timeout)
    req.signal?.removeEventListener('abort', onParentAbort)
  }
}

function speechRateToTts3Speed(speechRate: number): number {
  const raw = 1 + speechRate / 100
  return Math.max(0.5, Math.min(2.0, Math.round(raw * 100) / 100))
}

function resolveTts3ModelId(resourceId: string): string {
  const clean = resourceId.trim()
  if (!clean || clean.toLowerCase() === 'seed-tts-3.0') return DEFAULT_VOLCENGINE_TTS3_MODEL_ID
  return clean
}

function isTts3EndpointUrl(url: URL): boolean {
  return url.pathname.includes('/api/v3/text-to-speech') || url.hostname.endsWith('.volces.com')
}

function resolveTts3Endpoint(rawEndpoint: string, speaker: string): URL {
  const encodedVoice = encodeURIComponent(speaker)
  const replaced = rawEndpoint
    .replace(/\{voice_id\}/gi, encodedVoice)
    .replace(/%7Bvoice_id%7D/gi, encodedVoice)
  const url = validateEndpoint(replaced)
  const cleanPath = url.pathname.replace(/\/+$/, '')
  const defaultSuffix = url.protocol === 'ws:' || url.protocol === 'wss:' ? '/streaming-input' : '/streaming'
  if (cleanPath === '' || cleanPath === '/api/v3/text-to-speech') {
    url.pathname = `/api/v3/text-to-speech/${encodedVoice}${defaultSuffix}`
    return url
  }
  const match = /^(\/api\/v3\/text-to-speech\/)([^/]+)(\/(?:streaming|streaming-input))?$/.exec(cleanPath)
  if (match) {
    url.pathname = `${match[1]}${encodedVoice}${match[3] ?? defaultSuffix}`
  }
  return url
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function formatTts3Error(payload: unknown): string {
  if (isRecord(payload)) {
    const nested = isRecord(payload.error) ? payload.error : payload
    const code = typeof nested.code === 'string' || typeof nested.code === 'number' ? String(nested.code) : ''
    const message = typeof nested.message === 'string' && nested.message.trim()
      ? nested.message.trim()
      : typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : ''
    const param = typeof nested.param === 'string' && nested.param.trim() ? ` (${nested.param.trim()})` : ''
    if (code && message) return `${code}: ${message}${param}`
    if (message) return `${message}${param}`
  }
  if (typeof payload === 'string' && payload.trim()) {
    try {
      return formatTts3Error(JSON.parse(payload))
    } catch {
      return payload.trim().slice(0, 240)
    }
  }
  return '请检查 API Key、模型开通状态与 3.0 音色 ID 是否匹配'
}

function buildTts3VoiceSettings(
  speechRate: number,
  languageCode: string,
  styleInstruction: string,
  includeFidelityBoost: boolean
): Record<string, unknown> {
  const settings: Record<string, unknown> = {
    speed: speechRateToTts3Speed(speechRate)
  }
  if (includeFidelityBoost) settings.fidelity_boost = false
  const dialectLabel = findVolcengineDialectLabel(languageCode)
  const cleanInstruction = styleInstruction.trim()
  if (dialectLabel) {
    const combined = cleanInstruction ? `用${dialectLabel}说话，${cleanInstruction}` : `用${dialectLabel}自然说话`
    settings.instructions = [combined]
    settings.dialect_boost = true
  } else if (cleanInstruction) {
    settings.instructions = [cleanInstruction]
  }
  return settings
}

async function synthesizeViaTts3Http(
  url: URL,
  text: string,
  resourceId: string,
  languageCode: string,
  styleInstruction: string,
  speechRate: number,
  req: VolcengineTtsRequest
): Promise<VolcengineTtsResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Key': req.secret.trim(),
    'X-Request-Id': randomUUID()
  }

  const body = JSON.stringify({
    text,
    model_id: resolveTts3ModelId(resourceId),
    language_code: languageCode || 'auto',
    output_format: {
      format: 'mp3',
      sample_rate: 24000,
      bit_rate: 64000
    },
    voice_settings: buildTts3VoiceSettings(speechRate, languageCode, styleInstruction, true),
    enable_subtitle: false
  })

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(new Error('火山引擎 3.0 语音合成请求超时')), REQUEST_TIMEOUT_MS)
  const onParentAbort = () => controller.abort(req.signal?.reason)
  req.signal?.addEventListener('abort', onParentAbort, { once: true })

  try {
    const fetchFn = req.fetchImpl ?? globalThis.fetch
    const response = await fetchFn(url.toString(), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal
    })

    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Rejection(
        'volcengine-tts-http-error',
        `火山引擎 TTS 3.0 请求失败 (HTTP ${response.status})${detail ? `：${formatTts3Error(detail)}` : ''}`
      )
    }

    if (contentType.toLowerCase().includes('audio/')) {
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length === 0) throw new Rejection('volcengine-tts-empty-audio', '火山引擎未返回音频数据')
      return { mimeType: contentType.split(';')[0]!.trim(), audioBase64: bytes.toString('base64') }
    }

    const rawText = await response.text()
    const chunks: Buffer[] = []
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      let parsed: unknown
      try {
        parsed = JSON.parse(trimmed)
      } catch {
        continue
      }
      if (!isRecord(parsed)) continue
      if (parsed.event === 'error') {
        throw new Rejection('volcengine-tts-api-error', `火山引擎 TTS 3.0 报错：${formatTts3Error(parsed)}`)
      }
      if (parsed.event === 'audio' && typeof parsed.audio === 'string' && parsed.audio.length > 0) {
        chunks.push(Buffer.from(parsed.audio, 'base64'))
      }
    }

    if (chunks.length === 0) {
      throw new Rejection('volcengine-tts-empty-audio', '火山引擎 TTS 3.0 未返回音频片段，请检查是否使用 3.0 音色 ID')
    }
    return { mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }
  } finally {
    clearTimeout(timeout)
    req.signal?.removeEventListener('abort', onParentAbort)
  }
}

async function synthesizeViaTts3WebSocket(
  url: URL,
  text: string,
  resourceId: string,
  languageCode: string,
  styleInstruction: string,
  speechRate: number,
  req: VolcengineTtsRequest
): Promise<VolcengineTtsResult> {
  const headers: Record<string, string> = {
    'X-Api-Key': req.secret.trim(),
    'X-Request-Id': randomUUID()
  }
  const ws = req.wsFactory ? req.wsFactory(url.toString(), headers) : new WebSocket(url.toString(), { headers })
  const sessionId = randomUUID()
  const chunks: Buffer[] = []

  return new Promise<VolcengineTtsResult>((resolve, reject) => {
    let settled = false
    const done = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      req.signal?.removeEventListener('abort', onAbort)
      try {
        ws.close()
      } catch { /* ignore */ }
      fn()
    }

    const onAbort = () => done(() => reject(new Rejection('volcengine-tts-aborted', '语音合成已取消')))
    if (req.signal?.aborted) {
      onAbort()
      return
    }
    req.signal?.addEventListener('abort', onAbort, { once: true })

    const timer = setTimeout(() => {
      done(() => reject(new Rejection('volcengine-tts-timeout', '火山引擎 3.0 双向流式 TTS 请求超时')))
    }, REQUEST_TIMEOUT_MS)

    ws.on('open', () => {
      ws.send(JSON.stringify({
        event: 'init',
        session_id: sessionId,
        model_id: resolveTts3ModelId(resourceId),
        language_code: languageCode || 'auto',
        output_format: {
          format: 'mp3',
          sample_rate: 24000,
          bit_rate: 64000
        },
        voice_settings: buildTts3VoiceSettings(speechRate, languageCode, styleInstruction, false),
        enable_subtitle: false
      }))
    })

    ws.on('unexpected-response', (_req, res) => {
      const bodyChunks: Buffer[] = []
      res.on('data', (c: Buffer) => bodyChunks.push(c))
      res.on('end', () => {
        const detail = Buffer.concat(bodyChunks).toString('utf8')
        done(() => reject(new Rejection(
          'volcengine-tts-http-error',
          `火山引擎 TTS 3.0 WebSocket 鉴权失败 (HTTP ${res.statusCode ?? 0})${detail ? `：${formatTts3Error(detail)}` : ''}`
        )))
      })
    })

    ws.on('error', (error) => {
      done(() => reject(new Rejection(
        'volcengine-tts-ws-error',
        `火山引擎 TTS 3.0 WebSocket 连接失败：${error instanceof Error ? error.message : String(error)}`
      )))
    })

    ws.on('message', (data) => {
      const textMsg = typeof data === 'string'
        ? data
        : Buffer.isBuffer(data)
          ? data.toString('utf8')
          : Buffer.from(data as ArrayBuffer).toString('utf8')
      let parsed: unknown
      try {
        parsed = JSON.parse(textMsg)
      } catch {
        return
      }
      if (!isRecord(parsed)) return
      switch (parsed.event) {
        case 'ready':
          ws.send(JSON.stringify({ event: 'text', content: text }))
          ws.send(JSON.stringify({ event: 'close' }))
          break
        case 'audio':
          if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
            chunks.push(Buffer.from(parsed.audio, 'base64'))
          }
          break
        case 'final':
          if (parsed.reason && parsed.reason !== 'TTS_STREAM_FINAL_REASON_CLOSED' && parsed.is_final !== true) break
          if (chunks.length === 0) {
            done(() => reject(new Rejection('volcengine-tts-empty-audio', '火山引擎 TTS 3.0 未返回音频数据，请检查是否使用 3.0 音色 ID')))
          } else {
            done(() => resolve({ mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }))
          }
          break
        case 'error':
          done(() => reject(new Rejection('volcengine-tts-api-error', `火山引擎 TTS 3.0 报错：${formatTts3Error(parsed)}`)))
          break
      }
    })

    ws.on('close', (code, reason) => {
      if (settled) return
      if (chunks.length > 0) {
        done(() => resolve({ mimeType: 'audio/mpeg', audioBase64: Buffer.concat(chunks).toString('base64') }))
      } else {
        const detail = reason.toString('utf8')
        done(() => reject(new Rejection('volcengine-tts-closed', `火山引擎 TTS 3.0 连接提前关闭 (${code}${detail ? `: ${detail}` : ''})`)))
      }
    })
  })
}

export async function synthesizeVolcengineTts(req: VolcengineTtsRequest): Promise<VolcengineTtsResult> {
  const text = cleanForSpeech(req.text)
  if (!text) throw new Rejection('volcengine-tts-empty-text', '合成文本不能为空')
  const secret = req.secret.trim()
  if (!secret) throw new Rejection('volcengine-tts-no-secret', '请先配置火山引擎 API Key 或 Access Token')

  const resourceId = req.resourceId?.trim() || DEFAULT_VOLCENGINE_RESOURCE_ID
  const speaker = req.speaker?.trim() || DEFAULT_VOLCENGINE_SPEAKER
  const languageCode = req.languageCode?.trim() || 'auto'
  const styleInstruction = req.styleInstruction?.trim() || ''
  const speechRate = Math.max(-50, Math.min(100, Math.round(req.speechRate ?? 0)))
  const rawEndpoint = req.endpoint?.trim() || ''

  const wantsTts3Model = isVolcengineTts3Resource(resourceId)
  const isLegacyDefaultEndpoint = rawEndpoint === DEFAULT_VOLCENGINE_TTS_ENDPOINT || rawEndpoint === DEFAULT_VOLCENGINE_HTTP_ENDPOINT
  const effectiveRawEndpoint = rawEndpoint
    ? (wantsTts3Model && isLegacyDefaultEndpoint ? DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT : rawEndpoint)
    : (wantsTts3Model ? DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT : DEFAULT_VOLCENGINE_TTS_ENDPOINT)

  const preliminaryUrl = validateEndpoint(effectiveRawEndpoint.replace(/\{voice_id\}/gi, encodeURIComponent(speaker)))
  if (wantsTts3Model || isTts3EndpointUrl(preliminaryUrl)) {
    const tts3Url = resolveTts3Endpoint(effectiveRawEndpoint, speaker)
    if (tts3Url.protocol === 'wss:' || tts3Url.protocol === 'ws:') {
      return synthesizeViaTts3WebSocket(tts3Url, text, resourceId, languageCode, styleInstruction, speechRate, req)
    }
    return synthesizeViaTts3Http(tts3Url, text, resourceId, languageCode, styleInstruction, speechRate, req)
  }

  const appId = req.appId?.trim() ?? ''
  if (req.authMode === 'app-access' && !appId) {
    throw new Rejection('volcengine-tts-no-appid', '使用 AppID + Access Token 鉴权时必须填写 AppID')
  }
  if (preliminaryUrl.protocol === 'wss:' || preliminaryUrl.protocol === 'ws:') {
    return synthesizeViaWebSocket(preliminaryUrl, text, speaker, resourceId, speechRate, req)
  }
  return synthesizeViaHttp(preliminaryUrl, text, speaker, resourceId, speechRate, req)
}
