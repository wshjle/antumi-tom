import { z } from 'zod'
import { create } from 'zustand'

const STORAGE_KEY = 'antumi.pet-dismissed-failures'
const MAX_STORED = 200
const StoredKeys = z.array(z.string())

function load(): string[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const parsed = StoredKeys.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'))
    return parsed.success ? parsed.data.slice(-MAX_STORED) : []
  } catch {
    return []
  }
}

function save(keys: readonly string[]): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys.slice(-MAX_STORED)))
  } catch {
    // Storage full or blocked: the dismissal still holds for this session.
  }
}

// Failures the user already inspected or cleared from the pet HUD, synced across windows via localStorage.
export const usePetDismissedFailures = create<{ keys: readonly string[]; dismissed: ReadonlySet<string> }>()(() => {
  const keys = load()
  return { keys, dismissed: new Set(keys) }
})

export function dismissPetFailures(incoming: readonly string[]): void {
  if (incoming.length === 0) return
  const current = usePetDismissedFailures.getState()
  const fresh = incoming.filter((key) => key.length > 0 && !current.dismissed.has(key))
  if (fresh.length === 0) return
  const keys = [...current.keys, ...fresh].slice(-MAX_STORED)
  usePetDismissedFailures.setState({ keys, dismissed: new Set(keys) })
  save(keys)
}

export function followPetDismissedFailures(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    const keys = load()
    usePetDismissedFailures.setState({ keys, dismissed: new Set(keys) })
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}
