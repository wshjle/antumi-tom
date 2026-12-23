import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { ChatPermissionMode, DEFAULT_ACCOUNT, agentDescriptor } from '@antumi/protocol'
import {
  perform,
  refreshEnvironment,
  setSettingsOpen,
  useAccountsSupported,
  useAgentProxySupported,
  useCore,
  useMcpServersSupported
} from '../core-store'
import { getLocale, t, useLocale } from '../i18n'
import { setPreference, usePreferences } from '../preferences'
import {
  setVoiceConciergeMode,
  startVoiceConcierge,
  stopVoiceConcierge,
  toggleVoiceConcierge,
  toggleVoiceConciergeMute
} from '../voice-concierge-audio'
import { useVoiceConcierge } from '../voice-concierge-store'
import { AuroraStatusRow } from './AuroraStatusRow'
import { CopyButton } from './CopyButton'
import { AgentIcon, BookIcon, BookmarkIcon, PlugIcon, RefreshIcon, SlidersIcon, SparkIcon } from './icons'
import { Segmented, SettingsGroup, SettingsRow } from './SettingsControls'
import { VoiceConciergeTtsTab } from './VoiceConciergeTtsTab'
import './voice-concierge.css'

type SettingsTab = 'general' | 'voice' | 'memory' | 'dictionary'

function CodexConnectionGroup() {
  const state = useVoiceConcierge((s) => s.state)
  const profile = useVoiceConcierge((s) => s.profile)
  const codexEnv = useCore((s) => s.environment?.checks.find((check) => check.tool === 'codex'))
  const accounts = useCore((s) => s.accounts)
  const accountsSupported = useAccountsSupported()
  const proxySupported = useAgentProxySupported()
  const [checking, setChecking] = useState(false)

  const codexEnvMeta = agentDescriptor('codex', getLocale()).environment
  const cliInstalled = state.codex?.cliInstalled ?? (codexEnv ? codexEnv.status !== 'missing' : null)
  const cliVersion = state.codex?.cliVersion ?? codexEnv?.version ?? null
  const cliPath = state.codex?.cliPath ?? codexEnv?.path ?? null
  const authType = state.codex?.authType ?? (state.available ? 'chatgpt' : null)

  // VoiceConciergeService always reads Codex's default home (~/.codex or $CODEX_HOME).
  const defaultCodexAccount = accounts?.accounts.find((a) => a.agent === 'codex' && a.id === DEFAULT_ACCOUNT)
    ?? accounts?.accounts.find((a) => a.agent === 'codex' && a.signedIn)
  const accountSummary = [defaultCodexAccount?.email, defaultCodexAccount?.plan].filter(Boolean).join(' · ')

  const active = state.status === 'active'
  const starting = state.status === 'starting'
  const activityText = state.muted
    ? t('VoiceConcierge.standby')
    : state.activity === 'speaking'
      ? t('VoiceConcierge.speaking')
      : state.activity === 'thinking'
        ? t('VoiceConcierge.thinking')
        : t('VoiceConcierge.listening')

  const overallPill: { text: string; level?: 'ok' | 'warning' | 'danger' } = active
    ? { text: `${t('VoiceConcierge.statusConnected')} · ${activityText}`, level: 'ok' }
    : starting
      ? { text: t('VoiceConcierge.starting'), level: 'warning' }
      : state.status === 'error'
        ? { text: t('VoiceConcierge.statusError'), level: 'danger' }
        : !state.available
          ? { text: t('VoiceConcierge.statusUnavailable'), level: 'danger' }
          : { text: t('VoiceConcierge.statusReady'), level: 'ok' }

  const cliPill: { text: string; level?: 'ok' | 'warning' | 'danger' } = cliInstalled === true
    ? { text: t('InstalledAgentsSettings.installed'), level: 'ok' }
    : cliInstalled === false
      ? { text: t('AgentPicker.notInstalled'), level: 'danger' }
      : { text: t('VoiceConcierge.codexNotChecked') }

  const authPill: { text: string; level?: 'ok' | 'warning' | 'danger' } = authType === 'chatgpt'
    ? { text: t('VoiceConcierge.codexAuthChatgpt'), level: 'ok' }
    : authType === 'api-key'
      ? { text: t('VoiceConcierge.codexAuthApiKey'), level: 'warning' }
      : authType === 'none'
        ? { text: t('VoiceConcierge.codexAuthNone'), level: 'danger' }
        : { text: t('VoiceConcierge.statusUnavailable'), level: 'warning' }

  const activeTtsLabel = profile.tts.engine === 'volcengine' && profile.tts.volcengine.hasSecret
    ? t('VoiceConcierge.engineVolcengine')
    : t('VoiceConcierge.engineCodex')

  const recheck = async () => {
    if (checking) return
    setChecking(true)
    try {
      await refreshEnvironment()
      const fresh = await perform((rpc) => rpc.call('voiceConcierge.status', {}))
      if (fresh) useVoiceConcierge.getState().applyState(fresh)
    } finally {
      setChecking(false)
    }
  }

  return (
    <SettingsGroup title={t('VoiceConcierge.codexSectionTitle')} icon={<AgentIcon agent="codex" />}>
      <SettingsRow
        label={
          <span className="voice-concierge-row-head">
            <span>{t('VoiceConcierge.connectionStatusLabel')}</span>
            <span className="environment-pill" data-level={overallPill.level}>{overallPill.text}</span>
          </span>
        }
        description={
          <>
            <span>{t('VoiceConcierge.connectionStatusDescription', { engine: activeTtsLabel })}</span>
            {state.error && (
              <div className="voice-concierge-diag-callout" role="alert">
                <p className="voice-concierge-error">{state.error}</p>
                {proxySupported && (
                  <button type="button" className="button ghost" onClick={() => setSettingsOpen(true, 'agent-proxy')}>
                    {t('VoiceConcierge.checkProxy')}
                  </button>
                )}
              </div>
            )}
            {!state.error && !state.available && state.unavailableReason && (
              <p className="voice-concierge-error voice-concierge-diag-note" role="status">{state.unavailableReason}</p>
            )}
          </>
        }
        control={() => (
          <div className="voice-concierge-status-actions">
            <button
              type="button"
              className="button ghost voice-concierge-recheck-btn"
              disabled={checking}
              onClick={() => void recheck()}
            >
              <RefreshIcon />
              {checking ? t('InstalledAgentsSettings.scanning') : t('VoiceConcierge.recheck')}
            </button>
            {active && (
              <button
                type="button"
                className="button"
                onClick={() => { void toggleVoiceConciergeMute() }}
              >
                {state.muted ? t('VoiceConcierge.unmuteShort') : t('VoiceConcierge.muteShort')}
              </button>
            )}
            <button
              type="button"
              className={active || starting || !state.available ? 'button' : 'button primary'}
              disabled={!state.available && !active && !starting}
              onClick={() => { void toggleVoiceConcierge() }}
            >
              {active || starting ? t('VoiceConcierge.stop') : t('VoiceConcierge.start')}
            </button>
          </div>
        )}
      />

      <SettingsRow
        label={
          <span className="voice-concierge-row-head">
            <span>Codex CLI</span>
            {cliVersion && <span className="agent-row-version mono">{cliVersion}</span>}
            <span className="environment-pill" data-level={cliPill.level}>{cliPill.text}</span>
          </span>
        }
        description={
          cliInstalled === false ? (
            <>
              <span>{t('VoiceConcierge.codexCliMissingHint')}</span>
              <span className="environment-fix">
                <span>{t('InstalledAgentsSettings.install')}</span>
                <code>{codexEnvMeta.install}</code>
                <CopyButton text={codexEnvMeta.install} label={t('InstalledAgentsSettings.copyCommand')} />
              </span>
            </>
          ) : cliInstalled === true ? (
            cliPath ? <span className="mono">{cliPath}</span> : t('VoiceConcierge.codexCliReady')
          ) : (
            t('VoiceConcierge.codexCliChecking')
          )
        }
        control={() => (
          <button type="button" className="button ghost" onClick={() => setSettingsOpen(true, 'agents')}>
            {t('VoiceConcierge.openExternalAgents')}
          </button>
        )}
      />

      <SettingsRow
        label={
          <span className="voice-concierge-row-head">
            <span>{t('VoiceConcierge.codexAuthLabel')}</span>
            <span className="environment-pill" data-level={authPill.level}>{authPill.text}</span>
          </span>
        }
        description={
          authType === 'chatgpt' ? (
            accountSummary
              ? `${accountSummary} · ${t('VoiceConcierge.codexAuthReady')}`
              : t('VoiceConcierge.codexAuthReady')
          ) : authType === 'api-key' ? (
            <>
              <span>{t('VoiceConcierge.codexAuthApiKeyHint')}</span>
              <span className="environment-fix">
                <span>{t('InstalledAgentsSettings.signIn')}</span>
                <code>{codexEnvMeta.signIn}</code>
                <CopyButton text={codexEnvMeta.signIn} label={t('InstalledAgentsSettings.copyCommand')} />
              </span>
            </>
          ) : (
            <>
              <span>{t('VoiceConcierge.codexAuthMissingHint')}</span>
              <span className="environment-fix">
                <span>{t('InstalledAgentsSettings.signIn')}</span>
                <code>{codexEnvMeta.signIn}</code>
                <CopyButton text={codexEnvMeta.signIn} label={t('InstalledAgentsSettings.copyCommand')} />
              </span>
            </>
          )
        }
        control={() => (
          <button
            type="button"
            className="button ghost"
            onClick={() => setSettingsOpen(true, accountsSupported ? 'accounts' : 'agents')}
          >
            {accountsSupported ? t('VoiceConcierge.openAccounts') : t('VoiceConcierge.openExternalAgents')}
          </button>
        )}
      />
    </SettingsGroup>
  )
}

export function VoiceConciergeSettings() {
  useLocale((s) => s.locale)
  const tabsId = useId()
  const state = useVoiceConcierge((s) => s.state)
  const profile = useVoiceConcierge((s) => s.profile)
  const shortcutRegistered = useVoiceConcierge((s) => s.shortcutRegistered)
  const shortcutError = useVoiceConcierge((s) => s.shortcutError)
  const prefMode = usePreferences((s) => s.voiceConciergeMode)
  const prefShortcut = usePreferences((s) => s.voiceConciergeShortcut)
  const mcpSupported = useMcpServersSupported()
  const allMcpServers = useCore((s) => s.mcpServers)
  const codexMcpServers = allMcpServers.filter((entry) => entry.enabled && entry.agents.includes('codex'))

  const [tab, setTab] = useState<SettingsTab>('general')
  const [shortcutDraft, setShortcutDraft] = useState(prefShortcut)
  const [memoryDraft, setMemoryDraft] = useState('')
  const [termDraft, setTermDraft] = useState('')
  const [aliasesDraft, setAliasesDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [instructionsDraft, setInstructionsDraft] = useState(profile.instructions)
  const [defaultPermissionMode, setDefaultPermissionMode] = useState<ChatPermissionMode>(profile.defaultPermissionMode)
  const [savedNotice, setSavedNotice] = useState(false)
  const [permSavedNotice, setPermSavedNotice] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void perform((rpc) => rpc.call('voiceConcierge.status', {})).then((fresh) => {
      if (fresh) useVoiceConcierge.getState().applyState(fresh)
    })
    void perform((rpc) => rpc.call('voiceConcierge.profile', {})).then((fresh) => {
      if (fresh) {
        useVoiceConcierge.getState().applyProfile(fresh)
        setInstructionsDraft(fresh.instructions)
        setDefaultPermissionMode(fresh.defaultPermissionMode)
      }
    })
  }, [])

  useEffect(() => {
    setShortcutDraft(prefShortcut)
  }, [prefShortcut])

  useEffect(() => {
    setInstructionsDraft(profile.instructions)
    setDefaultPermissionMode(profile.defaultPermissionMode)
  }, [profile.instructions, profile.defaultPermissionMode])

  const active = state.status === 'active'
  const activeMode = active ? state.mode : prefMode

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

  const changeDefaultPermission = async (next: ChatPermissionMode) => {
    setDefaultPermissionMode(next)
    setError(null)
    try {
      const updated = await perform((rpc) => rpc.call('voiceConcierge.setInstructions', {
        instructions: profile.instructions,
        defaultPermissionMode: next
      }))
      if (updated) {
        setPermSavedNotice(true)
        setTimeout(() => setPermSavedNotice(false), 1600)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const saveMcpServers = async (next: string[] | null) => {
    setError(null)
    try {
      await perform((rpc) => rpc.call('voiceConcierge.setMcpServers', { mcpServers: next }))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const toggleMcpServer = (name: string) => {
    const current = profile.mcpServers ?? codexMcpServers.map((s) => s.name)
    const next = current.includes(name)
      ? current.filter((item) => item !== name)
      : [...current, name]
    void saveMcpServers(next)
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

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'general', label: t('VoiceConcierge.tabGeneral') },
    { id: 'voice', label: t('VoiceConcierge.tabVoice') },
    { id: 'memory', label: t('VoiceConcierge.tabMemory', { count: profile.memories.length }) },
    { id: 'dictionary', label: t('VoiceConcierge.tabDictionary', { count: profile.dictionary.length }) }
  ]

  const onTabsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const idx = tabs.findIndex((item) => item.id === tab)
    let next = idx
    switch (event.key) {
      case 'ArrowLeft': next = (idx - 1 + tabs.length) % tabs.length; break
      case 'ArrowRight': next = (idx + 1) % tabs.length; break
      case 'Home': next = 0; break
      case 'End': next = tabs.length - 1; break
      default: return
    }
    const target = tabs[next]
    if (!target) return
    event.preventDefault()
    setTab(target.id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div className="voice-concierge-settings">
      <CodexConnectionGroup />

      <div
        className="segmented voice-concierge-settings-tabs"
        role="tablist"
        aria-label={t('VoiceConcierge.settingsTitle')}
        onKeyDown={onTabsKey}
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            id={`${tabsId}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`${tabsId}-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => { setTab(item.id); setError(null) }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <p className="voice-concierge-error" role="alert">{error}</p>}

      {tab === 'general' && (
        <div id={`${tabsId}-panel-general`} role="tabpanel" aria-labelledby={`${tabsId}-tab-general`} className="voice-concierge-tabpanel">
          <SettingsGroup title={t('VoiceConcierge.callSectionTitle')} icon={<SlidersIcon />}>
            <SettingsRow
              label={t('VoiceConcierge.modeLabel')}
              description={activeMode === 'continuous'
                ? t('VoiceConcierge.modeHintContinuous')
                : t('VoiceConcierge.modeHintPushToTalk')}
              control={(labelId) => (
                <Segmented
                  labelId={labelId}
                  value={activeMode}
                  options={[
                    { value: 'continuous', label: t('VoiceConcierge.modeContinuous') },
                    { value: 'push-to-talk', label: t('VoiceConcierge.modePushToTalk') }
                  ]}
                  onChange={(next) => { void setVoiceConciergeMode(next) }}
                />
              )}
            />
            <SettingsRow
              label={t('VoiceConcierge.shortcutTitle')}
              description={
                shortcutError
                  ? <span className="voice-concierge-inline-error">{shortcutError}</span>
                  : shortcutRegistered
                    ? t('VoiceConcierge.shortcutActive', { key: shortcutRegistered })
                    : t('VoiceConcierge.shortcutDescription')
              }
              control={(labelId) => (
                <div className="voice-concierge-shortcut-control">
                  <input
                    type="text"
                    aria-labelledby={labelId}
                    className="input voice-concierge-shortcut-input"
                    value={shortcutDraft}
                    placeholder={t('VoiceConcierge.shortcutPlaceholder')}
                    onChange={(e) => setShortcutDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setPreference('voiceConciergeShortcut', shortcutDraft.trim())
                    }}
                  />
                  <button
                    type="button"
                    className="button"
                    onClick={() => setPreference('voiceConciergeShortcut', shortcutDraft.trim())}
                  >
                    {t('VoiceConcierge.shortcutApply')}
                  </button>
                  {prefShortcut && (
                    <button
                      type="button"
                      className="button ghost"
                      onClick={() => { setShortcutDraft(''); setPreference('voiceConciergeShortcut', '') }}
                    >
                      {t('VoiceConcierge.shortcutClear')}
                    </button>
                  )}
                </div>
              )}
            />
            <SettingsRow
              label={t('VoiceConcierge.defaultPermissionLabel')}
              description={permSavedNotice ? t('VoiceConcierge.saved') : t('VoiceConcierge.defaultPermissionHint')}
              control={(labelId) => (
                <select
                  aria-labelledby={labelId}
                  className="input voice-concierge-perm-select"
                  value={defaultPermissionMode}
                  onChange={(e) => {
                    const parsed = ChatPermissionMode.safeParse(e.target.value)
                    if (parsed.success) void changeDefaultPermission(parsed.data)
                  }}
                >
                  <option value="bypass">{t('VoiceConcierge.permBypass')}</option>
                  <option value="acceptEdits">{t('VoiceConcierge.permAcceptEdits')}</option>
                  <option value="ask">{t('VoiceConcierge.permAsk')}</option>
                  <option value="plan">{t('VoiceConcierge.permPlan')}</option>
                </select>
              )}
            />
          </SettingsGroup>

          {mcpSupported && (
            <SettingsGroup title={t('VoiceConcierge.mcpSectionTitle')} icon={<PlugIcon />}>
              <AuroraStatusRow
                onRestartVoice={async () => {
                  await stopVoiceConcierge()
                  await startVoiceConcierge()
                }}
              />
              <SettingsRow
                label={t('VoiceConcierge.mcpModeLabel')}
                description={profile.mcpServers === null ? t('VoiceConcierge.mcpModeAllHint') : t('VoiceConcierge.mcpModeCustomHint')}
                control={(labelId) => (
                  <div className="voice-concierge-status-actions">
                    <Segmented
                      labelId={labelId}
                      value={profile.mcpServers === null ? 'all' : 'custom'}
                      options={[
                        { value: 'all', label: t('VoiceConcierge.mcpModeAll') },
                        { value: 'custom', label: t('VoiceConcierge.mcpModeCustom') }
                      ]}
                      onChange={(mode) => {
                        if (mode === 'all') void saveMcpServers(null)
                        else void saveMcpServers(codexMcpServers.map((s) => s.name))
                      }}
                    />
                    <button type="button" className="button ghost" onClick={() => setSettingsOpen(true, 'mcp')}>
                      {t('VoiceConcierge.mcpManage')}
                    </button>
                  </div>
                )}
              />
              <div className="voice-concierge-group-body">
                {codexMcpServers.length === 0 ? (
                  <p className="voice-concierge-empty">{t('VoiceConcierge.mcpEmpty')}</p>
                ) : (
                  <div className="voice-concierge-status-actions" style={{ flexWrap: 'wrap' }}>
                    {codexMcpServers.map((entry) => {
                      const mounted = profile.mcpServers === null || profile.mcpServers.includes(entry.name)
                      return (
                        <button
                          key={entry.name}
                          type="button"
                          className={mounted ? 'button primary' : 'button ghost'}
                          disabled={profile.mcpServers === null}
                          onClick={() => toggleMcpServer(entry.name)}
                        >
                          {mounted ? '✓ ' : ''}{entry.name}
                        </button>
                      )
                    })}
                  </div>
                )}
                {active && <p className="voice-concierge-hint">{t('VoiceConcierge.mcpRestartHint')}</p>}
              </div>
            </SettingsGroup>
          )}

          <SettingsGroup title={t('VoiceConcierge.tabPersona')} icon={<SparkIcon />}>
            <div className="voice-concierge-group-body">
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
                <button type="button" className="button primary" disabled={busy} onClick={() => void saveInstructions()}>
                  {t('VoiceConcierge.save')}
                </button>
              </div>
            </div>
          </SettingsGroup>
        </div>
      )}

      {tab === 'voice' && (
        <div id={`${tabsId}-panel-voice`} role="tabpanel" aria-labelledby={`${tabsId}-tab-voice`} className="voice-concierge-tabpanel">
          <VoiceConciergeTtsTab profile={profile} onError={setError} />
        </div>
      )}

      {tab === 'memory' && (
        <div id={`${tabsId}-panel-memory`} role="tabpanel" aria-labelledby={`${tabsId}-tab-memory`} className="voice-concierge-tabpanel">
          <SettingsGroup title={t('VoiceConcierge.memorySectionTitle')} icon={<BookmarkIcon />}>
            <div className="voice-concierge-group-body">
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
                <button type="button" className="button primary" disabled={busy || !memoryDraft.trim()} onClick={() => void addMemory()}>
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
                  <button type="button" className="button ghost" disabled={busy} onClick={() => void clearMemories()}>
                    {t('VoiceConcierge.memoryClear')}
                  </button>
                </div>
              )}
            </div>
          </SettingsGroup>
        </div>
      )}

      {tab === 'dictionary' && (
        <div id={`${tabsId}-panel-dictionary`} role="tabpanel" aria-labelledby={`${tabsId}-tab-dictionary`} className="voice-concierge-tabpanel">
          <SettingsGroup title={t('VoiceConcierge.dictSectionTitle')} icon={<BookIcon />}>
            <div className="voice-concierge-group-body">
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
                  <button type="button" className="button primary" disabled={busy || !termDraft.trim()} onClick={() => void addDictionaryEntry()}>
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
          </SettingsGroup>
        </div>
      )}
    </div>
  )
}
