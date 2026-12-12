import { AgentPreviewRef, isPreviewTool, PreviewInput } from '@antumi/protocol'
import { z } from 'zod'
import { clip } from '../../chat-items'

const Arguments = z.record(z.string(), z.unknown()).catch({})

export function codexToolArguments(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return {} }
  }
  return Arguments.parse(raw)
}

// The preview card reads the JSON back. Clipping it like a tool transcript loses the entire set.
export function codexToolInput(name: string, args: Record<string, unknown>): string | null {
  if (!Object.keys(args).length) return null
  if (isPreviewTool(name)) {
    const preview = PreviewInput.safeParse(args)
    if (preview.success) {
      const { path, files } = preview.data
      const paths = files?.map((file) => file.path) ?? [path]
      if (Boolean(path) !== Boolean(files) && paths.every((file) => AgentPreviewRef.shape.path.safeParse(file).success)) {
        return JSON.stringify(preview.data)
      }
    }
  }
  return clip(JSON.stringify(args, null, 2), 4000)
}
