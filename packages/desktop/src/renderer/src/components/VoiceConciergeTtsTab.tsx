import { useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_VOLCENGINE_HTTP_ENDPOINT,
  DEFAULT_VOLCENGINE_TTS_ENDPOINT,
  VOLCENGINE_RESOURCE_PRESETS,
  VOLCENGINE_SPEAKER_PRESETS,
  VoiceConciergeTtsEngine,
  VolcengineAuthMode,
  type CodexVoiceOption,
  type VoiceConciergeProfile
} from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { t, useLocale } from '../i18n'
import { playPreviewBase64, playPreviewUrl, stopPreviewAudio } from '../voice-concierge-audio'
import { useVoiceConcierge } from '../voice-concierge-store'

export function VoiceConciergeTtsTab({
  profile,
  onError
}: {
  profile: VoiceConciergeProfile
  onError(message: string | null): void
}) {
  useLocale((s) => s.locale)
  const conciergeStatus = useVoiceConcierge((s) => s.state.status)

  const [engine, setEngine] = useState<VoiceConciergeTtsEngine>(profile.tts.engine)
  const [authMode, setAuthMode] = useState<VolcengineAuthMode>(profile.tts.volcengine.authMode)
  const [appId, setAppId] = useState(profile.tts.volcengine.appId)
  const [secretDraft, setSecretDraft] = useState('')
  const [resourceId, setResourceId] = useState(profile.tts.volcengine.resourceId)
  const [customResourceOpen, setCustomResourceOpen] = useState(
    !VOLCENGINE_RESOURCE_PRESETS.some((p) => p.id === profile.tts.volcengine.resourceId)
  )
  const [speaker, setSpeaker] = useState(profile.tts.volcengine.speaker)
  const [speechRate, setSpeechRate] = useState(profile.tts.volcengine.speechRate)
  const [endpoint, setEndpoint] = useState(profile.tts.volcengine.endpoint)
  const [speakerQuery, setSpeakerQuery] = useState('')
  const [codexQuery, setCodexQuery] = useState('')

  const [codexVoices, setCodexVoices] = useState<CodexVoiceOption[]>([])
  const [codexSelected, setCodexSelected] = useState<string | null>(null)
  const [loadingCodexVoices, setLoadingCodexVoices] = useState(false)

  const [busy, setBusy] = useState(false)
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    setEngine(profile.tts.engine)
    setAuthMode(profile.tts.volcengine.authMode)
    setAppId(profile.tts.volcengine.appId)
    setResourceId(profile.tts.volcengine.resourceId)
    setCustomResourceOpen(!VOLCENGINE_RESOURCE_PRESETS.some((p) => p.id === profile.tts.volcengine.resourceId))
    setSpeaker(profile.tts.volcengine.speaker)
    setSpeechRate(profile.tts.volcengine.speechRate)
    setEndpoint(profile.tts.volcengine.endpoint)
  }, [profile.tts])

  useEffect(() => () => stopPreviewAudio(), [])

  const loadCodexVoices = async () => {
    setLoadingCodexVoices(true)
    onError(null)
    try {
      const res = await perform((rpc) => rpc.call('voiceConcierge.codexVoices', {}))
      if (res) {
        setCodexSelected(res.selected)
        setCodexVoices(res.voices)
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingCodexVoices(false)
    }
  }

  useEffect(() => {
    if (engine === 'codex' && codexVoices.length === 0 && !loadingCodexVoices) {
      void loadCodexVoices()
    }
  }, [engine])

  const filteredVolcSpeakers = useMemo(() => {
    const q = speakerQuery.trim().toLowerCase()
    const preferSeries = resourceId.includes('1.0') ? 'seed-tts-1.0' : 'seed-tts-2.0'
    return [...VOLCENGINE_SPEAKER_PRESETS]
      .filter((item) => !q || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q) || item.style.toLowerCase().includes(q))
      .sort((a, b) => Number(b.series === preferSeries) - Number(a.series === preferSeries))
  }, [speakerQuery, resourceId])

  const filteredCodexVoices = useMemo(() => {
    const q = codexQuery.trim().toLowerCase()
    return codexVoices.filter((v) =>
      !q || v.name.toLowerCase().includes(q) || v.voice.toLowerCase().includes(q)
      || (v.description ?? '').toLowerCase().includes(q)
      || (v.accent ?? '').toLowerCase().includes(q)
    )
  }, [codexVoices, codexQuery])

  const saveSettings = async (clearSecret = false) => {
    if (busy) return
    setBusy(true)
    onError(null)
    try {
      const updated = await perform((rpc) => rpc.call('voiceConcierge.setTtsSettings', {
        engine,
        volcengine: {
          authMode,
          appId: appId.trim(),
          ...(clearSecret ? { clearSecret: true } : secretDraft.trim() ? { secret: secretDraft.trim() } : {}),
          resourceId: resourceId.trim() || 'seed-tts-2.0',
          speaker: speaker.trim() || 'zh_female_vv_uranus_bigtts',
          speechRate,
          endpoint: endpoint.trim() || DEFAULT_VOLCENGINE_TTS_ENDPOINT
        }
      }))
      if (updated) {
        useVoiceConcierge.getState().applyProfile(updated)
        setSecretDraft('')
        setSavedNotice(
          conciergeStatus === 'active'
            ? t('VoiceConcierge.ttsSavedRestartHint')
            : t('VoiceConcierge.saved')
        )
        setTimeout(() => setSavedNotice(null), 2600)
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const pickCodexVoice = async (voiceId: string) => {
    if (busy) return
    setBusy(true)
    onError(null)
    try {
      const res = await perform((rpc) => rpc.call('voiceConcierge.setCodexVoice', { voice: voiceId }))
      if (res) {
        setCodexSelected(res.selected)
        if (engine !== 'codex') setEngine('codex')
        setSavedNotice(t('VoiceConcierge.saved'))
        setTimeout(() => setSavedNotice(null), 1800)
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const testVolcengine = async (targetSpeaker: string, tag: string) => {
    if (previewingId) return
    const rpc = useCore.getState().rpc
    if (!rpc) {
      setTestResult({ ok: false, message: t('coreStore.notConnectedToAntumiCore') })
      return
    }
    setPreviewingId(tag)
    setTestResult(null)
    onError(null)
    const startedAt = Date.now()
    try {
      const res = await rpc.call('voiceConcierge.previewTts', {
        speaker: targetSpeaker,
        resourceId: resourceId.trim() || 'seed-tts-2.0',
        speechRate,
        authMode,
        appId: appId.trim(),
        ...(secretDraft.trim() ? { secret: secretDraft.trim() } : {}),
        endpoint: endpoint.trim() || DEFAULT_VOLCENGINE_TTS_ENDPOINT
      })
      const ms = Date.now() - startedAt
      playPreviewBase64(res.mimeType, res.audioBase64)
      setTestResult({ ok: true, message: t('VoiceConcierge.testSuccess', { ms: String(ms) }) })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setTestResult({ ok: false, message })
    } finally {
      setPreviewingId(null)
    }
  }

  const hasSavedSecret = profile.tts.volcengine.hasSecret
  const canTestApi = Boolean(secretDraft.trim() || hasSavedSecret) && (authMode === 'api-key' || Boolean(appId.trim()))

  return (
    <div className="voice-concierge-pane">
      <div className="voice-concierge-engine-grid" role="radiogroup" aria-label={t('VoiceConcierge.ttsEngineTitle')}>
        <button
          type="button"
          role="radio"
          aria-checked={engine === 'codex'}
          className="voice-concierge-engine-card"
          onClick={() => setEngine('codex')}
        >
          <strong>{t('VoiceConcierge.engineCodex')}</strong>
          <span>{t('VoiceConcierge.engineCodexHint')}</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={engine === 'volcengine'}
          className="voice-concierge-engine-card"
          onClick={() => setEngine('volcengine')}
        >
          <strong>{t('VoiceConcierge.engineVolcengine')}</strong>
          <span>{t('VoiceConcierge.engineVolcengineHint')}</span>
        </button>
      </div>

      {engine === 'codex' ? (
        <div className="voice-concierge-card">
          <div className="voice-concierge-form-row">
            <input
              type="text"
              className="voice-concierge-field"
              value={codexQuery}
              placeholder={t('VoiceConcierge.searchVoicePlaceholder')}
              onChange={(e) => setCodexQuery(e.target.value)}
            />
            <button type="button" className="voice-concierge-shortcut-btn" disabled={loadingCodexVoices} onClick={() => void loadCodexVoices()}>
              {loadingCodexVoices ? t('VoiceConcierge.loading') : t('VoiceConcierge.refreshVoices')}
            </button>
          </div>
          {loadingCodexVoices && codexVoices.length === 0 ? (
            <p className="voice-concierge-empty">{t('VoiceConcierge.loading')}</p>
          ) : filteredCodexVoices.length === 0 ? (
            <p className="voice-concierge-empty">{t('VoiceConcierge.noVoicesFound')}</p>
          ) : (
            <div className="voice-concierge-voice-grid">
              {filteredCodexVoices.map((item) => {
                const selected = codexSelected === item.voice
                return (
                  <div key={item.voice} className="voice-concierge-voice-row" data-selected={selected ? 'true' : undefined}>
                    <button type="button" className="voice-concierge-voice-pick" onClick={() => void pickCodexVoice(item.voice)}>
                      <span className="voice-concierge-voice-name">
                        <strong>{item.name || item.voice}</strong>
                        {item.accent && <span className="voice-concierge-voice-tag">{item.accent}</span>}
                        {selected && <span className="voice-concierge-voice-tag" data-active="true">{t('VoiceConcierge.voiceSelected')}</span>}
                      </span>
                      {item.description && <span className="voice-concierge-voice-desc">{item.description}</span>}
                    </button>
                    {item.previewUrl && (
                      <button
                        type="button"
                        className="voice-concierge-shortcut-btn"
                        onClick={() => playPreviewUrl(item.previewUrl!)}
                      >
                        {t('VoiceConcierge.preview')}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          <div className="voice-concierge-dialog-footer">
            {savedNotice && <span className="voice-concierge-hint">{savedNotice}</span>}
            <button type="button" className="voice-concierge-primary-btn" disabled={busy} onClick={() => void saveSettings()}>
              {t('VoiceConcierge.useCodexEngine')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="voice-concierge-card">
            <div className="voice-concierge-card-title">{t('VoiceConcierge.volcApiCardTitle')}</div>
            <p className="voice-concierge-pane-hint">{t('VoiceConcierge.volcHint')}</p>

            <div className="voice-concierge-form-grid">
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcAuthMode')}</span>
                <select
                  className="voice-concierge-field"
                  value={authMode}
                  onChange={(e) => {
                    const parsed = VolcengineAuthMode.safeParse(e.target.value)
                    if (parsed.success) setAuthMode(parsed.data)
                  }}
                >
                  <option value="api-key">{t('VoiceConcierge.volcAuthApiKey')}</option>
                  <option value="app-access">{t('VoiceConcierge.volcAuthAppAccess')}</option>
                </select>
              </label>

              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcResourceId')}</span>
                <select
                  className="voice-concierge-field"
                  value={customResourceOpen ? '__custom__' : resourceId}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomResourceOpen(true)
                    } else {
                      setCustomResourceOpen(false)
                      setResourceId(e.target.value)
                    }
                  }}
                >
                  {VOLCENGINE_RESOURCE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                  <option value="__custom__">{t('VoiceConcierge.customValue')}</option>
                </select>
              </label>
            </div>

            {customResourceOpen && (
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcCustomResource')}</span>
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={resourceId}
                  placeholder="seed-tts-2.0 / seed-tts-3.0"
                  onChange={(e) => setResourceId(e.target.value)}
                />
              </label>
            )}

            {authMode === 'app-access' && (
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">AppID (X-Api-App-Key)</span>
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={appId}
                  placeholder="例如 1234567890"
                  onChange={(e) => setAppId(e.target.value)}
                />
              </label>
            )}

            <label className="voice-concierge-field-group">
              <span className="voice-concierge-shortcut-label">
                {authMode === 'api-key' ? 'API Key (X-Api-Key)' : 'Access Token (X-Api-Access-Key)'}
                {hasSavedSecret ? ` · ${t('VoiceConcierge.secretSaved')}` : ''}
              </span>
              <div className="voice-concierge-form-row">
                <input
                  type="password"
                  className="voice-concierge-field"
                  value={secretDraft}
                  placeholder={hasSavedSecret ? t('VoiceConcierge.secretKeepPlaceholder') : t('VoiceConcierge.secretEnterPlaceholder')}
                  onChange={(e) => setSecretDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="voice-concierge-test-btn"
                  disabled={!canTestApi || previewingId !== null}
                  onClick={() => void testVolcengine(speaker, '__api__')}
                >
                  {previewingId === '__api__' ? t('VoiceConcierge.testingApi') : t('VoiceConcierge.testApi')}
                </button>
                {hasSavedSecret && (
                  <button type="button" className="voice-concierge-shortcut-btn" disabled={busy} onClick={() => void saveSettings(true)}>
                    {t('VoiceConcierge.clearSecret')}
                  </button>
                )}
              </div>
            </label>

            {testResult && (
              <p className={testResult.ok ? 'voice-concierge-success' : 'voice-concierge-error'}>
                {testResult.message}
              </p>
            )}

            <details className="voice-concierge-advanced">
              <summary>{t('VoiceConcierge.advancedOptions')}</summary>
              <div className="voice-concierge-advanced-body">
                <label className="voice-concierge-field-group">
                  <span className="voice-concierge-shortcut-label">
                    {t('VoiceConcierge.volcSpeechRate', { rate: speechRate > 0 ? `+${speechRate}` : String(speechRate) })}
                  </span>
                  <input
                    type="range"
                    min={-50}
                    max={100}
                    step={5}
                    value={speechRate}
                    onChange={(e) => setSpeechRate(Number(e.target.value))}
                  />
                </label>

                <label className="voice-concierge-field-group">
                  <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcEndpoint')}</span>
                  <div className="voice-concierge-form-row">
                    <input
                      type="text"
                      className="voice-concierge-field"
                      value={endpoint}
                      placeholder={DEFAULT_VOLCENGINE_TTS_ENDPOINT}
                      onChange={(e) => setEndpoint(e.target.value)}
                    />
                    <button
                      type="button"
                      className="voice-concierge-shortcut-btn"
                      title={DEFAULT_VOLCENGINE_TTS_ENDPOINT}
                      onClick={() => setEndpoint(DEFAULT_VOLCENGINE_TTS_ENDPOINT)}
                    >
                      WS V3
                    </button>
                    <button
                      type="button"
                      className="voice-concierge-shortcut-btn"
                      title={DEFAULT_VOLCENGINE_HTTP_ENDPOINT}
                      onClick={() => setEndpoint(DEFAULT_VOLCENGINE_HTTP_ENDPOINT)}
                    >
                      HTTP V3
                    </button>
                  </div>
                </label>
              </div>
            </details>
          </div>

          <div className="voice-concierge-card">
            <div className="voice-concierge-card-title">{t('VoiceConcierge.volcSpeakerCardTitle')}</div>
            <div className="voice-concierge-form-grid">
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcSpeakerCustom')}</span>
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={speaker}
                  placeholder="zh_female_vv_uranus_bigtts / S_xxx"
                  onChange={(e) => setSpeaker(e.target.value)}
                />
              </label>
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.filterVoicesLabel')}</span>
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={speakerQuery}
                  placeholder={t('VoiceConcierge.searchVoicePlaceholder')}
                  onChange={(e) => setSpeakerQuery(e.target.value)}
                />
              </label>
            </div>

            <div className="voice-concierge-voice-grid">
              {filteredVolcSpeakers.map((preset) => {
                const selected = speaker === preset.id
                return (
                  <div key={preset.id} className="voice-concierge-voice-row" data-selected={selected ? 'true' : undefined}>
                    <button type="button" className="voice-concierge-voice-pick" onClick={() => setSpeaker(preset.id)}>
                      <span className="voice-concierge-voice-name">
                        <strong>{preset.name}</strong>
                        <span className="voice-concierge-voice-tag">{preset.series === 'seed-tts-2.0' ? '2.0/3.0' : '1.0'}</span>
                        {selected && <span className="voice-concierge-voice-tag" data-active="true">{t('VoiceConcierge.voiceSelected')}</span>}
                      </span>
                      <span className="voice-concierge-voice-desc" title={`${preset.style} · ${preset.id}`}>{preset.style}</span>
                    </button>
                    <button
                      type="button"
                      className="voice-concierge-shortcut-btn"
                      disabled={!canTestApi || previewingId !== null}
                      onClick={() => void testVolcengine(preset.id, preset.id)}
                    >
                      {previewingId === preset.id ? '…' : t('VoiceConcierge.preview')}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="voice-concierge-dialog-footer">
            {savedNotice && <span className="voice-concierge-hint">{savedNotice}</span>}
            <button
              type="button"
              className="voice-concierge-shortcut-btn"
              disabled={!canTestApi || previewingId !== null}
              onClick={() => void testVolcengine(speaker, '__api__')}
            >
              {previewingId === '__api__' ? t('VoiceConcierge.testingApi') : t('VoiceConcierge.testAndPreview')}
            </button>
            <button type="button" className="voice-concierge-primary-btn" disabled={busy} onClick={() => void saveSettings()}>
              {t('VoiceConcierge.save')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
