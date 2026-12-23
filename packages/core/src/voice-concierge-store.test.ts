import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { VoiceConciergeStore } from './voice-concierge-store'

const dirs: string[] = []
function tempHome(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'antumi-vc-store-'))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

describe('VoiceConciergeStore', () => {
  it('persists memories, dictionary entries with merged aliases, and instructions across restarts', async () => {
    const home = tempHome()
    const store = new VoiceConciergeStore(home)

    const mem = await store.saveMemory({ text: '默认派活优先用 Claude Code' })
    expect(store.profile().memories).toHaveLength(1)

    await store.saveDictionaryEntry({ term: 'Antumi', aliases: ['安图米', '安图密'], note: '当前桌面应用名' })
    await store.saveDictionaryEntry({ term: 'antumi', aliases: ['安徒米'] })
    expect(store.profile().dictionary).toHaveLength(1)
    expect(store.profile().dictionary[0]?.aliases).toEqual(['安图米', '安图密', '安徒米'])

    await store.setInstructions('叫我老板，汇报尽量一句话说完')

    const reloaded = new VoiceConciergeStore(home)
    expect(reloaded.profile().memories[0]?.id).toBe(mem.id)
    expect(reloaded.profile().dictionary[0]?.term).toBe('antumi')
    expect(reloaded.profile().instructions).toBe('叫我老板，汇报尽量一句话说完')

    expect(await reloaded.removeMemory(mem.id)).toBe(true)
    expect(reloaded.profile().memories).toHaveLength(0)
  })
})
