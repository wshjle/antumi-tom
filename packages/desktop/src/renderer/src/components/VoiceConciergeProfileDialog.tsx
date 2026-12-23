import { useEffect, useId, useRef, useState } from 'react'
import { ChatPermissionMode } from '@antumi/protocol'
import { useOccludesBrowser } from '../browser-occlusion'
import { perform } from '../core-store'
import { t, useLocale } from '../i18n'
import { useVoiceConcierge } from '../voice-concierge-store'
import { CloseIcon } from './icons'
import { VoiceConciergeTtsTab } from './VoiceConciergeTtsTab'
import './voice-concierge.css'

type Tab = 'voice' | 'memory' | 'dictionary' | 'persona'

export function VoiceConciergeProfileDialog({ onClose }: { onClose(): void }) {
  useLocale((s) => s.locale)
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const profile = useVoiceConcierge((s) => s.profile)

  const [tab, setTab] = useState<Tab>('voice')
  const [memoryDraft, setMemoryDraft] = useState('')
  const [termDraft, setTermDraft] = useState('')
  const [aliasesDraft, setAliasesDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [instructionsDraft, setInstructionsDraft] = useState(profile.instructions)
  const [defaultPermissionMode, setDefaultPermissionMode] = useState<ChatPermissionMode>(profile.defaultPermissionMode)
  const [savedNotice, setSavedNotice] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    void perform((rpc) => rpc.call('voiceConcierge.profile', {})).then((fresh) => {
      if (fresh) {
        useVoiceConcierge.getState().applyProfile(fresh)
        setInstructionsDraft(fresh.instructions)
        setDefaultPermissionMode(fresh.defaultPermissionMode)
      }
    })
    return () => el?.close()
  }, [])

  useEffect(() => {
    setInstructionsDraft(profile.instructions)
    setDefaultPermissionMode(profile.defaultPermissionMode)
  }, [profile.instructions, profile.defaultPermissionMode])

  const addMemory = async () => {
    const text = memoryDraft.trim()
    if (!text || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await perform((rpc) => rpc.call('voiceConcierge.saveMemory', { text }))
      if (saved) setMemoryDraft('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const removeMemory = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      await perform((rpc) => rpc.call('voiceConcierge.removeMemory', { id }))
    } finally {
      setBusy(false)
    }
  }

  const clearMemories = async () => {
    if (busy || profile.memories.length === 0) return
    setBusy(true)
    try {
      await perform((rpc) => rpc.call('voiceConcierge.clearMemories', {}))
    } finally {
      setBusy(false)
    }
  }

  const addDictionaryEntry = async () => {
    const term = termDraft.trim()
    if (!term || busy) return
    const aliases = aliasesDraft
      .split(/[,，、;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const note = noteDraft.trim()
    setBusy(true)
    setError(null)
    try {
      const saved = await perform((rpc) => rpc.call('voiceConcierge.saveDictionaryEntry', {
        term,
        ...(aliases.length ? { aliases } : {}),
        ...(note ? { note } : {})
      }))
      if (saved) {
        setTermDraft('')
        setAliasesDraft('')
        setNoteDraft('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const removeDictionaryEntry = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      await perform((rpc) => rpc.call('voiceConcierge.removeDictionaryEntry', { id }))
    } finally {
      setBusy(false)
    }
  }

  const saveInstructions = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const updated = await perform((rpc) => rpc.call('voiceConcierge.setInstructions', {
        instructions: instructionsDraft,
        defaultPermissionMode
      }))
      if (updated) {
        setSavedNotice(true)
        setTimeout(() => setSavedNotice(false), 1800)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="modal voice-concierge-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="modal-body">
        <header className="modal-header">
          <h2 id={titleId}>{t('VoiceConcierge.profileTitle')}</h2>
          <button type="button" className="icon-button modal-close" aria-label={t('BackdropPicker.close')} onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        <div className="voice-concierge-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'voice'}
            className="voice-concierge-tab"
            onClick={() => setTab('voice')}
          >
            {t('VoiceConcierge.tabVoice')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'memory'}
            className="voice-concierge-tab"
            onClick={() => setTab('memory')}
          >
            {t('VoiceConcierge.tabMemory', { count: profile.memories.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dictionary'}
            className="voice-concierge-tab"
            onClick={() => setTab('dictionary')}
          >
            {t('VoiceConcierge.tabDictionary', { count: profile.dictionary.length })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'persona'}
            className="voice-concierge-tab"
            onClick={() => setTab('persona')}
          >
            {t('VoiceConcierge.tabPersona')}
          </button>
        </div>

        {error && <p className="voice-concierge-error">{error}</p>}

        <div className="voice-concierge-dialog-scroll">
        {tab === 'voice' && (
          <VoiceConciergeTtsTab profile={profile} onError={setError} />
        )}

        {tab === 'memory' && (
          <div className="voice-concierge-pane">
            <p className="voice-concierge-pane-hint">{t('VoiceConcierge.memoryHint')}</p>
            <div className="voice-concierge-form-row">
              <input
                type="text"
                className="voice-concierge-field"
                value={memoryDraft}
                placeholder={t('VoiceConcierge.memoryPlaceholder')}
                onChange={(e) => setMemoryDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void addMemory() }}
              />
              <button type="button" className="voice-concierge-primary-btn" disabled={busy || !memoryDraft.trim()} onClick={() => void addMemory()}>
                {t('VoiceConcierge.memoryAdd')}
              </button>
            </div>
            <div className="voice-concierge-list">
              {profile.memories.length === 0 ? (
                <p className="voice-concierge-empty">{t('VoiceConcierge.memoryEmpty')}</p>
              ) : profile.memories.map((item) => (
                <div key={item.id} className="voice-concierge-list-row">
                  <span className="voice-concierge-list-main">{item.text}</span>
                  <button type="button" className="voice-concierge-row-del" onClick={() => void removeMemory(item.id)}>
                    {t('VoiceConcierge.delete')}
                  </button>
                </div>
              ))}
            </div>
            {profile.memories.length > 0 && (
              <div className="voice-concierge-pane-footer">
                <button type="button" className="voice-concierge-shortcut-btn" disabled={busy} onClick={() => void clearMemories()}>
                  {t('VoiceConcierge.memoryClear')}
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'dictionary' && (
          <div className="voice-concierge-pane">
            <p className="voice-concierge-pane-hint">{t('VoiceConcierge.dictHint')}</p>
            <div className="voice-concierge-dict-form">
              <div className="voice-concierge-form-row">
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={termDraft}
                  placeholder={t('VoiceConcierge.dictTermPlaceholder')}
                  onChange={(e) => setTermDraft(e.target.value)}
                />
                <button type="button" className="voice-concierge-primary-btn" disabled={busy || !termDraft.trim()} onClick={() => void addDictionaryEntry()}>
                  {t('VoiceConcierge.dictAdd')}
                </button>
              </div>
              <div className="voice-concierge-form-row">
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={aliasesDraft}
                  placeholder={t('VoiceConcierge.dictAliasesPlaceholder')}
                  onChange={(e) => setAliasesDraft(e.target.value)}
                />
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={noteDraft}
                  placeholder={t('VoiceConcierge.dictNotePlaceholder')}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void addDictionaryEntry() }}
                />
              </div>
            </div>
            <div className="voice-concierge-list">
              {profile.dictionary.length === 0 ? (
                <p className="voice-concierge-empty">{t('VoiceConcierge.dictEmpty')}</p>
              ) : profile.dictionary.map((entry) => (
                <div key={entry.id} className="voice-concierge-list-row">
                  <div className="voice-concierge-list-main">
                    <strong>{entry.term}</strong>
                    {entry.aliases.length > 0 && (
                      <span className="voice-concierge-dict-aliases"> ({entry.aliases.join(' / ')})</span>
                    )}
                    {entry.note && <div className="voice-concierge-dict-note">{entry.note}</div>}
                  </div>
                  <button type="button" className="voice-concierge-row-del" onClick={() => void removeDictionaryEntry(entry.id)}>
                    {t('VoiceConcierge.delete')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'persona' && (
          <div className="voice-concierge-pane">
            <label className="voice-concierge-form-row" style={{ alignItems: 'center' }}>
              <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.defaultPermissionLabel')}</span>
              <select
                className="voice-concierge-field"
                value={defaultPermissionMode}
                onChange={(e) => {
                  const parsed = ChatPermissionMode.safeParse(e.target.value)
                  if (parsed.success) setDefaultPermissionMode(parsed.data)
                }}
              >
                <option value="bypass">{t('VoiceConcierge.permBypass')}</option>
                <option value="acceptEdits">{t('VoiceConcierge.permAcceptEdits')}</option>
                <option value="ask">{t('VoiceConcierge.permAsk')}</option>
                <option value="plan">{t('VoiceConcierge.permPlan')}</option>
              </select>
            </label>
            <p className="voice-concierge-pane-hint">{t('VoiceConcierge.personaHint')}</p>
            <textarea
              className="voice-concierge-textarea"
              rows={5}
              value={instructionsDraft}
              placeholder={t('VoiceConcierge.personaPlaceholder')}
              onChange={(e) => setInstructionsDraft(e.target.value)}
            />
            <div className="voice-concierge-pane-footer">
              {savedNotice && <span className="voice-concierge-hint">{t('VoiceConcierge.saved')}</span>}
              <button type="button" className="voice-concierge-primary-btn" disabled={busy} onClick={() => void saveInstructions()}>
                {t('VoiceConcierge.save')}
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </dialog>
  )
}
