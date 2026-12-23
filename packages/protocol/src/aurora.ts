import { z } from 'zod'

export const AuroraControlTier = z.enum(['isolated', 'direct', 'full'])
export type AuroraControlTier = z.infer<typeof AuroraControlTier>

export const AuroraGatewayStatus = z.enum(['connected', 'gateway-idle', 'gateway-disabled', 'not-found'])
export type AuroraGatewayStatus = z.infer<typeof AuroraGatewayStatus>

// auto: Antumi auto-registered and manages the built-in `aurora` MCP server.
// manual: User manually configured an Aurora MCP server (preserved without duplication).
// disabled: Existing Aurora MCP server is disabled or not assigned to Codex.
// dismissed: User explicitly deleted the auto-registered `aurora` MCP server.
// missing: Not registered yet (Aurora gateway not enabled or not detected).
export const AuroraMcpState = z.enum(['auto', 'manual', 'disabled', 'dismissed', 'missing'])
export type AuroraMcpState = z.infer<typeof AuroraMcpState>

export const AuroraInstanceSummary = z.object({
  instance: z.string(),
  project: z.string(),
  projectName: z.string(),
  pid: z.number().int().nullable(),
  tier: AuroraControlTier.nullable(),
  readOnly: z.boolean(),
  actions: z.array(z.string())
})
export type AuroraInstanceSummary = z.infer<typeof AuroraInstanceSummary>

export const AuroraIntegrationState = z.object({
  status: AuroraGatewayStatus,
  mcpState: AuroraMcpState,
  mcpServerName: z.string().nullable(),
  controlDir: z.string(),
  instances: z.array(AuroraInstanceSummary),
  voiceMounted: z.boolean(),
  voiceExcludedBySelection: z.boolean(),
  needsVoiceRestart: z.boolean(),
  checkedAt: z.number().int()
})
export type AuroraIntegrationState = z.infer<typeof AuroraIntegrationState>
