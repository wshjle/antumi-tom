import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import type WebSocket from 'ws'
import {
  SentenceChunker,
  VOLC_EVENT,
  decodeVolcWsFrame,
  encodeVolcWsFrame,
  synthesizeVolcengineTts
} from './volcengine-tts'

function serverEventFrame(event: number, payload: Record<string, unknown>, id?: string): Buffer {
  const header = Buffer.from([0x11, (0x9 << 4) | 0x4, 0x10, 0x00])
  const eventBuf = Buffer.alloc(4)
  eventBuf.writeInt32BE(event, 0)
  const payloadBuf = Buffer.from(JSON.stringify(payload), 'utf8')
  const payloadLen = Buffer.alloc(4)
  payloadLen.writeUInt32BE(payloadBuf.length, 0)
  if (id !== undefined) {
    const idBuf = Buffer.from(id, 'utf8')
    const idLen = Buffer.alloc(4)
    idLen.writeUInt32BE(idBuf.length, 0)
    return Buffer.concat([header, eventBuf, idLen, idBuf, payloadLen, payloadBuf])
  }
  return Buffer.concat([header, eventBuf, payloadLen, payloadBuf])
}

function serverAudioFrame(sessionId: string, audio: Buffer): Buffer {
  const header = Buffer.from([0x11, (0xb << 4) | 0x4, 0x00, 0x00])
  const eventBuf = Buffer.alloc(4)
  eventBuf.writeInt32BE(VOLC_EVENT.TTSResponse, 0)
  const sidBuf = Buffer.from(sessionId, 'utf8')
  const sidLen = Buffer.alloc(4)
  sidLen.writeUInt32BE(sidBuf.length, 0)
  const audioLen = Buffer.alloc(4)
  audioLen.writeUInt32BE(audio.length, 0)
  return Buffer.concat([header, eventBuf, sidLen, sidBuf, audioLen, audio])
}

describe('volcengine-tts', () => {
  it('chunks streaming text on sentence boundaries and flushes remainder', () => {
    const chunker = new SentenceChunker()
    expect(chunker.push('你好，任务已')).toEqual([])
    expect(chunker.push('经完成了。现在')).toEqual(['你好，任务已经完成了。'])
    expect(chunker.push('还有 2 个文件等待验收！')).toEqual(['现在还有 2 个文件等待验收！'])
    expect(chunker.push('需要我打开吗')).toEqual([])
    expect(chunker.flush()).toEqual(['需要我打开吗'])
  })

  it('completes V3 bidirectional WebSocket handshake and collects binary audio frames', async () => {
    let capturedHeaders: Record<string, string> = {}
    const sentEvents: number[] = []

    const wsFactory = (_url: string, headers: Record<string, string>) => {
      capturedHeaders = headers
      const sock = new EventEmitter() as EventEmitter & { readyState: number; send: (buf: Buffer) => void; close: () => void }
      sock.readyState = 1
      sock.close = () => { sock.readyState = 3 }
      sock.send = (buf: Buffer) => {
        const event = buf.readInt32BE(4)
        sentEvents.push(event)
        if (event === VOLC_EVENT.StartConnection) {
          queueMicrotask(() => sock.emit('message', serverEventFrame(VOLC_EVENT.ConnectionStarted, {}, 'conn-1')))
        } else if (event === VOLC_EVENT.StartSession) {
          const sidLen = buf.readUInt32BE(8)
          const sid = buf.subarray(12, 12 + sidLen).toString('utf8')
          queueMicrotask(() => sock.emit('message', serverEventFrame(VOLC_EVENT.SessionStarted, {}, sid)))
        } else if (event === VOLC_EVENT.FinishSession) {
          const sidLen = buf.readUInt32BE(8)
          const sid = buf.subarray(12, 12 + sidLen).toString('utf8')
          queueMicrotask(() => {
            sock.emit('message', serverAudioFrame(sid, Buffer.from('ws-mp3-1')))
            sock.emit('message', serverAudioFrame(sid, Buffer.from('-ws-mp3-2')))
            sock.emit('message', serverEventFrame(VOLC_EVENT.SessionFinished, {}, sid))
          })
        }
      }
      queueMicrotask(() => sock.emit('open'))
      return sock as unknown as WebSocket
    }

    const result = await synthesizeVolcengineTts({
      text: '你好，双向流式测试。',
      authMode: 'app-access',
      appId: 'app-999',
      secret: 'tok-xyz',
      resourceId: 'seed-tts-2.0',
      speaker: 'zh_female_vv_uranus_bigtts',
      endpoint: 'wss://openspeech.bytedance.com/api/v3/tts/bidirection',
      wsFactory
    })

    expect(capturedHeaders['X-Api-App-Key']).toBe('app-999')
    expect(capturedHeaders['X-Api-Access-Key']).toBe('tok-xyz')
    expect(capturedHeaders['X-Api-Resource-Id']).toBe('seed-tts-2.0')
    expect(sentEvents).toEqual([
      VOLC_EVENT.StartConnection,
      VOLC_EVENT.StartSession,
      VOLC_EVENT.TaskRequest,
      VOLC_EVENT.FinishSession,
      VOLC_EVENT.FinishConnection
    ])
    expect(Buffer.from(result.audioBase64, 'base64').toString('utf8')).toBe('ws-mp3-1-ws-mp3-2')
  })

  it('encodes and decodes V3 binary frames cleanly', () => {
    const frame = encodeVolcWsFrame(VOLC_EVENT.StartSession, { test: 1 }, 'sid-abc')
    expect(frame.readInt32BE(4)).toBe(VOLC_EVENT.StartSession)
    const decoded = decodeVolcWsFrame(serverAudioFrame('sid-abc', Buffer.from('abc')))
    expect(decoded).toMatchObject({ kind: 'audio', event: VOLC_EVENT.TTSResponse, sessionId: 'sid-abc' })
  })

  it('also supports HTTP v3 unidirectional endpoint with API key headers', async () => {
    const part1 = Buffer.from('mp3-chunk-1').toString('base64')
    const ndjson = [
      JSON.stringify({ code: 0, message: '', data: part1 }),
      JSON.stringify({ code: 20000000, message: 'OK', data: null })
    ].join('\n')

    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>
      expect(headers['X-Api-Key']).toBe('volc-secret-key')
      expect(headers['X-Api-Resource-Id']).toBe('seed-tts-3.0')
      return new Response(ndjson, { status: 200, headers: { 'content-type': 'application/json' } })
    }) as unknown as typeof fetch

    const result = await synthesizeVolcengineTts({
      text: '你好，我是语音管家。',
      authMode: 'api-key',
      secret: 'volc-secret-key',
      resourceId: 'seed-tts-3.0',
      speaker: 'zh_female_vv_uranus_bigtts',
      endpoint: 'https://openspeech.bytedance.com/api/v3/tts/unidirectional',
      fetchImpl
    })

    expect(result.mimeType).toBe('audio/mpeg')
    expect(Buffer.from(result.audioBase64, 'base64').toString('utf8')).toBe('mp3-chunk-1')
  })
})
