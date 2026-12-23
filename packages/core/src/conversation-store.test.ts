import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConversationStore } from './conversation-store'
import { TaskStore } from './task-store'

describe('ConversationStore while another writer holds the database', () => {
  let root: string
  let database: string
  let tasks: TaskStore
  let store: ConversationStore

  beforeEach(() => {
    vi.useFakeTimers()
    root = mkdtempSync(path.join(os.tmpdir(), 'antumi-store-'))
    database = path.join(root, 'antumi.db')
    tasks = new TaskStore(database)
    store = new ConversationStore(database)
  })

  afterEach(() => {
    store.close()
    tasks.close()
    vi.useRealTimers()
    rmSync(root, { recursive: true, force: true })
  })

  function locked<T>(work: () => T): T {
    const lock = new DatabaseSync(database)
    lock.exec('BEGIN IMMEDIATE')
    try {
      return work()
    } finally {
      lock.exec('COMMIT')
      lock.close()
    }
  }

  const settled = () => vi.advanceTimersByTime(1_000)

  it('retries chat options saved during a lock instead of throwing', () => {
    const id = store.create('claude', root, []).id
    locked(() => {
      store.setChatOptions(id, { permissionMode: 'acceptEdits' })
      expect(store.chatOptions(id).permissionMode).toBe('acceptEdits')
    })
    settled()
    expect(store.chatOptions(id).permissionMode).toBe('acceptEdits')
  })

  it('retries a stage context saved during a lock', () => {
    const conversation = store.create('claude', root, [])
    const stage = store.startStage(conversation.id, 'claude', null, 0)
    expect(store.missingContextStages().map((each) => each.id)).toContain(stage.id)
    locked(() => {
      expect(store.setStageContext(stage.id, { used: 1_000, window: 200_000 })).toBe(true)
      expect(store.missingContextStages().map((each) => each.id)).toContain(stage.id)
    })
    settled()
    expect(store.missingContextStages().map((each) => each.id)).not.toContain(stage.id)
  })

  it('keeps a stage context written after the lock is released', () => {
    const conversation = store.create('claude', root, [])
    const stage = store.startStage(conversation.id, 'claude', null, 0)
    const lock = new DatabaseSync(database)
    lock.exec('BEGIN IMMEDIATE')
    expect(store.setStageContext(stage.id, { used: 1_000, window: 200_000 })).toBe(true)
    lock.exec('COMMIT')
    lock.close()
    expect(store.setStageContext(stage.id, { used: 5_000, window: 200_000 })).toBe(true)
    settled()
    expect(store.get(conversation.id)?.context).toEqual({ used: 5_000, window: 200_000 })
  })
})
