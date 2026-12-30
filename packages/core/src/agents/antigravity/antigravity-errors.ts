const NETWORK = 'There was a network issue connecting to the server, please try again.'
const LOCATION = 'User location is not supported for the API use'
const MODEL = 'failed to construct executor: plan model not specified; you must specify a valid model'
const SERVER_ERROR = 'Agent execution error: '
const ACCOUNT_ERROR = /\b(?:unauthenticated|unauthorized|invalid_grant|permission_denied|resource_exhausted|quota|rate limit(?:ed)?|401|403|407|429)\b/i
const NETWORK_CODE = /\b(?:ECONNRESET|ECONNREFUSED|ECONNABORTED|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EPIPE|DEADLINE_EXCEEDED)\b/i
const CONNECTION_ERROR = /\b(?:connection (?:reset|refused|lost|closed|aborted)|failed to connect|network (?:error|is unreachable|unreachable)|broken pipe|socket hang up|no such host|host not found|DNS (?:lookup|resolution) failed|TLS handshake|TLS connection)\b/i
const TIMEOUT = /^(?:timeout(?:error)?|timed out)\b|\b(?:deadline exceeded|(?:connect(?:ion)?|request|network|i\/o|socket|read|write|transport|gateway|handshake) (?:timeout|timed out))\b/im
const GATEWAY_ERROR = /\b(?:(?:HTTP(?:\/\d(?:\.\d)?)?|Error|Status:|code) 50[234]|502 Bad Gateway|503 Service Unavailable|504 Gateway Timeout)\b/i

function failure(summary: string) {
  return {
    summary,
    detail: `${summary}。请检查网络和代理，下次发送时会自动重连。上一条消息不会自动重发，重试前请确认哪些操作已完成。`
  }
}

// RPC errors can include URLs and HTTP response bodies. Keep those out of the notice.
export function antigravityReconnectError(message: string) {
  if (ACCOUNT_ERROR.test(message)) return null
  if (message.includes(LOCATION)) return failure('Antigravity 拒绝了来自当前地区的请求')
  if (message.includes('plan model not specified')) return failure('Antigravity 未能加载可用模型')
  if (message.includes(NETWORK) || NETWORK_CODE.test(message) || CONNECTION_ERROR.test(message) || TIMEOUT.test(message) || GATEWAY_ERROR.test(message)) {
    return failure('Antigravity 连接失败，本轮未完成')
  }
  return null
}

// Both backends can return end_turn after writing an error as ordinary assistant text.
export function antigravityProviderError(text: string) {
  const end = text.trimEnd()
  let start = end.lastIndexOf('\n') + 1
  const warning = /^⚠\uFE0F? (.+)$/.exec(end.slice(start))?.[1]
  let message: string
  if (warning) {
    if (warning !== NETWORK && warning !== `FAILED_PRECONDITION (code 400): ${LOCATION}.` && warning !== MODEL) return null
    message = warning
  } else {
    start = end.lastIndexOf(SERVER_ERROR)
    if (start < 0 || (start > 0 && end[start - 1] !== '\n')) return null
    const tail = end.slice(start + SERVER_ERROR.length)
    const lineEnd = tail.indexOf('\n')
    message = lineEnd < 0 ? tail : tail.slice(0, lineEnd)
    // The standalone server sometimes appends the entire proxy response, including its headers.
    if (lineEnd >= 0 && (!/invalid stream chunk: HTTP\/\S+ 50[234]\b[^\n]*\n(?:[\w-]+:|\r?\n)/i.test(tail) || /^[ \t]*(?:```|~~~)/m.test(tail))) return null
  }
  const error = antigravityReconnectError(message)
  return error && { ...error, rest: end.slice(0, start).trimEnd(), reconnect: true as const }
}
