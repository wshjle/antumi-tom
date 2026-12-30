import { describe, expect, it } from 'vitest'
import { antigravityAgyCliDialect, antigravityDialect } from './antigravity-dialect'

const network = '⚠ There was a network issue connecting to the server, please try again.'
const location = '⚠ FAILED_PRECONDITION (code 400): User location is not supported for the API use.'
const model = '⚠ failed to construct executor: plan model not specified; you must specify a valid model'
const gateway = 'Agent execution error: model unreachable: Error 502, Message: Bad Gateway: Failed to connect to backend API, Status: 502 Bad Gateway'
const stream = 'Agent execution error: generation failed: invalid stream chunk: HTTP/1.0 502 Bad Gateway\r\nServer: proxy\r\nDate: today\r\n\r\nprivate proxy response'

describe('Antigravity reconnect errors', () => {
  it.each([
    [network, '连接失败', antigravityAgyCliDialect],
    [location, '地区', antigravityAgyCliDialect],
    [model, '模型', antigravityAgyCliDialect],
    [gateway, '连接失败', antigravityDialect],
    [stream, '连接失败', antigravityDialect]
  ] as const)('keeps text before the warning %s', (warning, reason, dialect) => {
    const error = dialect.providerError?.(`已完成第一步。\r\n\r\n${warning}\n`)
    expect(error).toMatchObject({
      rest: '已完成第一步。', reconnect: true, summary: expect.stringContaining(reason), detail: expect.stringContaining('不会自动重发')
    })
    expect(error?.detail).not.toContain('private proxy response')
    expect(dialect.providerError?.(warning)).toMatchObject({ rest: '' })
  })

  it.each([
    '我会检查网络。\n⚠ 连接失败，请检查代理。',
    '⚠ timeout',
    '⚠ RESOURCE_EXHAUSTED (code 429): quota exceeded',
    '⚠ FAILED_PRECONDITION (code 400): terms not accepted',
    `> ${network}`,
    `${location}\n已恢复。`,
    `\`\`\`text\n${model}\n\`\`\``,
    `\`\`\`\n${stream}\n\`\`\``,
    `${gateway}\n已恢复。`,
    'Agent execution error: command timed out',
    'Agent execution error: invalid stream chunk: HTTP/1.0 502 Bad Gateway\n已恢复。',
    'Agent execution error: model unreachable: Error 401, Message: Unauthorized',
    'Agent execution error: model unreachable: Error 429, Message: RESOURCE_EXHAUSTED',
    'Error: network error: ECONNRESET',
    'session/prompt: TLS handshake timeout'
  ])('leaves replies and unrelated errors alone (%s)', (text) => {
    expect(antigravityAgyCliDialect.providerError?.(text)).toBeNull()
    expect(antigravityDialect.providerError?.(text)).toBeNull()
  })

  it.each([
    'dial tcp: lookup example.invalid: no such host',
    'failed to read session: host not found',
    'getaddrinfo ENOTFOUND example.invalid',
    'Client network socket disconnected before secure TLS connection was established',
    'net/http: TLS handshake timeout',
    'connect ECONNREFUSED http://user:private@proxy.invalid',
    'connection reset by peer',
    'rpc error: code = DeadlineExceeded desc = context deadline exceeded',
    'Request timed out',
    'HTTP 502',
    '504 Gateway Timeout'
  ])('also recognises transport errors in RPC failures (%s)', (message) => {
    for (const dialect of [antigravityAgyCliDialect, antigravityDialect]) {
      const error = dialect.reconnectError?.(message)
      expect(error?.summary).toContain('连接失败')
      expect(error?.detail).toContain('自动重连')
      expect(JSON.stringify(error)).not.toContain('private')
    }
  })

  it.each(['session not found', 'invalid_grant', 'quota exceeded', 'RESOURCE_EXHAUSTED: retry timeout', 'UNAUTHENTICATED: request timed out'])('does not reconnect on %s', (message) => {
    expect(antigravityAgyCliDialect.reconnectError?.(message)).toBeNull()
  })
})
