import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  MAX_VOICE_CONCIERGE_DICTIONARY,
  MAX_VOICE_CONCIERGE_MEMORIES,
  VoiceConciergeProfile,
  type ChatPermissionMode,
  type VoiceConciergeDictionaryEntry,
  type VoiceConciergeMemory
} from '@antumi/protocol'
import { Rejection } from './rejection'

const EMPTY_PROFILE: VoiceConciergeProfile = {
  memories: [],
  dictionary: [],
  instructions: '',
  defaultPermissionMode: 'bypass'
}

function dedupeAliases(aliases: readonly string[] | undefined): string[] {
  if (!aliases?.length) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of aliases) {
    const clean = raw.trim()
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(clean)
  }
  return out.slice(0, 20)
}

export class VoiceConciergeStore {
  private readonly file: string
  private data: VoiceConciergeProfile

  constructor(home: string) {
    this.file = path.join(home, 'voice-concierge.json')
    this.data = this.loadSync()
  }

  profile(): VoiceConciergeProfile {
    return {
      memories: this.data.memories.map((m) => ({ ...m })),
      dictionary: this.data.dictionary.map((d) => ({ ...d, aliases: [...d.aliases] })),
      instructions: this.data.instructions,
      defaultPermissionMode: this.data.defaultPermissionMode
    }
  }

  async saveMemory(input: { id?: string; text: string }): Promise<VoiceConciergeMemory> {
    const text = input.text.trim()
    if (!text) throw new Rejection('invalid-memory', '记忆内容不能为空')
    const now = Date.now()
    const existing = input.id
      ? this.data.memories.find((m) => m.id === input.id)
      : this.data.memories.find((m) => m.text.toLowerCase() === text.toLowerCase())
    if (existing) {
      const updated: VoiceConciergeMemory = { ...existing, text, updatedAt: now }
      this.data = {
        ...this.data,
        memories: [updated, ...this.data.memories.filter((m) => m.id !== existing.id)]
      }
      await this.persist()
      return updated
    }
    if (this.data.memories.length >= MAX_VOICE_CONCIERGE_MEMORIES) {
      throw new Rejection('memory-limit-reached', `语音管家记忆最多保存 ${MAX_VOICE_CONCIERGE_MEMORIES} 条，请先清理旧条目`)
    }
    const created: VoiceConciergeMemory = { id: randomUUID(), text, createdAt: now, updatedAt: now }
    this.data = { ...this.data, memories: [created, ...this.data.memories] }
    await this.persist()
    return created
  }

  async removeMemory(id: string): Promise<boolean> {
    const next = this.data.memories.filter((m) => m.id !== id)
    if (next.length === this.data.memories.length) return false
    this.data = { ...this.data, memories: next }
    await this.persist()
    return true
  }

  async clearMemories(): Promise<void> {
    if (this.data.memories.length === 0) return
    this.data = { ...this.data, memories: [] }
    await this.persist()
  }

  async saveDictionaryEntry(input: {
    id?: string
    term: string
    aliases?: readonly string[]
    note?: string
  }): Promise<VoiceConciergeDictionaryEntry> {
    const term = input.term.trim()
    if (!term) throw new Rejection('invalid-dictionary-term', '词条不能为空')
    const now = Date.now()
    const aliases = dedupeAliases(input.aliases)
    const note = input.note?.trim() || undefined
    const existing = input.id
      ? this.data.dictionary.find((d) => d.id === input.id)
      : this.data.dictionary.find((d) => d.term.toLowerCase() === term.toLowerCase())
    if (existing) {
      const mergedAliases = input.id
        ? aliases
        : dedupeAliases([...existing.aliases, ...aliases])
      const updated: VoiceConciergeDictionaryEntry = {
        ...existing,
        term,
        aliases: mergedAliases,
        ...(note !== undefined ? { note } : existing.note ? { note: existing.note } : {}),
        updatedAt: now
      }
      this.data = {
        ...this.data,
        dictionary: [updated, ...this.data.dictionary.filter((d) => d.id !== existing.id)]
      }
      await this.persist()
      return updated
    }
    if (this.data.dictionary.length >= MAX_VOICE_CONCIERGE_DICTIONARY) {
      throw new Rejection('dictionary-limit-reached', `语音词典最多保存 ${MAX_VOICE_CONCIERGE_DICTIONARY} 个词条`)
    }
    const created: VoiceConciergeDictionaryEntry = {
      id: randomUUID(),
      term,
      aliases,
      ...(note ? { note } : {}),
      createdAt: now,
      updatedAt: now
    }
    this.data = { ...this.data, dictionary: [created, ...this.data.dictionary] }
    await this.persist()
    return created
  }

  async removeDictionaryEntry(id: string): Promise<boolean> {
    const next = this.data.dictionary.filter((d) => d.id !== id)
    if (next.length === this.data.dictionary.length) return false
    this.data = { ...this.data, dictionary: next }
    await this.persist()
    return true
  }

  async setInstructions(instructions: string, defaultPermissionMode?: ChatPermissionMode): Promise<VoiceConciergeProfile> {
    this.data = {
      ...this.data,
      instructions: instructions.trim().slice(0, 2000),
      ...(defaultPermissionMode ? { defaultPermissionMode } : {})
    }
    await this.persist()
    return this.profile()
  }

  private loadSync(): VoiceConciergeProfile {
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'))
      const parsed = VoiceConciergeProfile.safeParse(raw)
      return parsed.success ? parsed.data : { ...EMPTY_PROFILE }
    } catch {
      return { ...EMPTY_PROFILE }
    }
  }

  private async persist(): Promise<void> {
    await writeFile(this.file, `${JSON.stringify(this.data, null, 2)}\n`, { mode: 0o600 })
  }
}
