import { useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_VOLCENGINE_HTTP_ENDPOINT,
  DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT,
  DEFAULT_VOLCENGINE_TTS3_MODEL_ID,
  DEFAULT_VOLCENGINE_TTS3_SPEAKER,
  DEFAULT_VOLCENGINE_TTS3_WS_ENDPOINT,
  DEFAULT_VOLCENGINE_TTS_ENDPOINT,
  VOLCENGINE_LANGUAGE_PRESETS,
  VOLCENGINE_RESOURCE_PRESETS,
  VOLCENGINE_SPEAKER_PRESETS,
  VoiceConciergeTtsEngine,
  VolcengineAuthMode,
  isVolcengineTts3Resource,
  type CodexVoiceOption,
  type VoiceConciergeProfile
} from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { t, useLocale } from '../i18n'
import { playPreviewBase64, playPreviewUrl, stopPreviewAudio } from '../voice-concierge-audio'
import { useVoiceConcierge } from '../voice-concierge-store'

const LEGACY_DEFAULT_ENDPOINTS = new Set([DEFAULT_VOLCENGINE_TTS_ENDPOINT, DEFAULT_VOLCENGINE_HTTP_ENDPOINT])
const TTS3_DEFAULT_ENDPOINTS = new Set([DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT, DEFAULT_VOLCENGINE_TTS3_WS_ENDPOINT])

function normalizeResourceId(raw: string): string {
  return raw.trim().toLowerCase() === 'seed-tts-3.0' ? DEFAULT_VOLCENGINE_TTS3_MODEL_ID : raw
}

function speakerSeriesOf(speakerId: string): 'seed-tts-3.0' | 'seed-tts-2.0' | 'seed-tts-1.0' | null {
  return VOLCENGINE_SPEAKER_PRESETS.find((p) => p.id === speakerId)?.series ?? null
}

export function VoiceConciergeTtsTab({
  profile,
  onError
}: {
  profile: VoiceConciergeProfile
  onError(message: string | null): void
}) {
  useLocale((s) => s.locale)
  const conciergeState = useVoiceConcierge((s) => s.state)
  const conciergeStatus = conciergeState.status
  const codexAvailable = conciergeState.available

  const initialResourceId = normalizeResourceId(profile.tts.volcengine.resourceId)
  const [engine, setEngine] = useState<VoiceConciergeTtsEngine>(profile.tts.engine)
  const [authMode, setAuthMode] = useState<VolcengineAuthMode>(profile.tts.volcengine.authMode)
  const [appId, setAppId] = useState(profile.tts.volcengine.appId)
  const [secretDraft, setSecretDraft] = useState('')
  const [resourceId, setResourceId] = useState(initialResourceId)
  const [customResourceOpen, setCustomResourceOpen] = useState(
    !VOLCENGINE_RESOURCE_PRESETS.some((p) => p.id === initialResourceId)
  )
  const [speaker, setSpeaker] = useState(profile.tts.volcengine.speaker)
  const [languageCode, setLanguageCode] = useState(profile.tts.volcengine.languageCode)
  const [styleInstruction, setStyleInstruction] = useState(profile.tts.volcengine.styleInstruction)
  const [speechRate, setSpeechRate] = useState(profile.tts.volcengine.speechRate)
  const [endpoint, setEndpoint] = useState(profile.tts.volcengine.endpoint)
  const [speakerQuery, setSpeakerQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [codexQuery, setCodexQuery] = useState('')

  const [codexVoices, setCodexVoices] = useState<CodexVoiceOption[]>([])
  const [codexSelected, setCodexSelected] = useState<string | null>(null)
  const [loadingCodexVoices, setLoadingCodexVoices] = useState(false)

  const [busy, setBusy] = useState(false)
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const [playingSampleId, setPlayingSampleId] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    const normalizedRes = normalizeResourceId(profile.tts.volcengine.resourceId)
    setEngine(profile.tts.engine)
    setAuthMode(profile.tts.volcengine.authMode)
    setAppId(profile.tts.volcengine.appId)
    setResourceId(normalizedRes)
    setCustomResourceOpen(!VOLCENGINE_RESOURCE_PRESETS.some((p) => p.id === normalizedRes))
    setSpeaker(profile.tts.volcengine.speaker)
    setLanguageCode(profile.tts.volcengine.languageCode)
    setStyleInstruction(profile.tts.volcengine.styleInstruction)
    setSpeechRate(profile.tts.volcengine.speechRate)
    setEndpoint(profile.tts.volcengine.endpoint)
  }, [profile.tts])

  const isTts3 = isVolcengineTts3Resource(resourceId)
  const effectiveAuthMode: VolcengineAuthMode = isTts3 ? 'api-key' : authMode

  const switchModelPreset = (nextId: string) => {
    setCustomResourceOpen(false)
    setResourceId(nextId)
    setCategoryFilter('all')
    setTestResult(null)
    const nextIsTts3 = isVolcengineTts3Resource(nextId)
    const curSeries = speakerSeriesOf(speaker)
    if (nextIsTts3) {
      setAuthMode('api-key')
      if (!endpoint.trim() || LEGACY_DEFAULT_ENDPOINTS.has(endpoint.trim())) {
        setEndpoint(DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT)
      }
      if (curSeries !== null && curSeries !== 'seed-tts-3.0') {
        setSpeaker(DEFAULT_VOLCENGINE_TTS3_SPEAKER)
      }
      return
    }
    if (!endpoint.trim() || TTS3_DEFAULT_ENDPOINTS.has(endpoint.trim())) {
      setEndpoint(DEFAULT_VOLCENGINE_TTS_ENDPOINT)
    }
    if (nextId === 'seed-tts-2.0' && curSeries !== null && curSeries !== 'seed-tts-2.0') {
      setSpeaker('zh_female_vv_uranus_bigtts')
    } else if (nextId === 'seed-tts-1.0' && curSeries !== null && curSeries !== 'seed-tts-1.0') {
      setSpeaker('zh_female_tianmeitaozi_mars_bigtts')
    }
  }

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
    if (engine === 'codex' && codexAvailable && codexVoices.length === 0 && !loadingCodexVoices) {
      void loadCodexVoices()
    }
  }, [engine, codexAvailable])

  const seriesVolcSpeakers = useMemo(() => {
    const activeSeries = isTts3
      ? 'seed-tts-3.0'
      : resourceId === 'seed-tts-2.0'
        ? 'seed-tts-2.0'
        : resourceId === 'seed-tts-1.0'
          ? 'seed-tts-1.0'
          : null
    return activeSeries
      ? VOLCENGINE_SPEAKER_PRESETS.filter((item) => item.series === activeSeries)
      : VOLCENGINE_SPEAKER_PRESETS
  }, [resourceId, isTts3])

  const volcCategories = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of seriesVolcSpeakers) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count }))
  }, [seriesVolcSpeakers])

  const filteredVolcSpeakers = useMemo(() => {
    const q = speakerQuery.trim().toLowerCase()
    return seriesVolcSpeakers.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q)
        || item.id.toLowerCase().includes(q)
        || item.style.toLowerCase().includes(q)
        || item.category.toLowerCase().includes(q)
      )
    })
  }, [seriesVolcSpeakers, categoryFilter, speakerQuery])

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
    const fallbackEndpoint = isTts3 ? DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT : DEFAULT_VOLCENGINE_TTS_ENDPOINT
    const fallbackSpeaker = isTts3 ? DEFAULT_VOLCENGINE_TTS3_SPEAKER : 'zh_female_vv_uranus_bigtts'
    try {
      const updated = await perform((rpc) => rpc.call('voiceConcierge.setTtsSettings', {
        engine,
        volcengine: {
          authMode: effectiveAuthMode,
          appId: appId.trim(),
          ...(clearSecret ? { clearSecret: true } : secretDraft.trim() ? { secret: secretDraft.trim() } : {}),
          resourceId: resourceId.trim() || DEFAULT_VOLCENGINE_TTS3_MODEL_ID,
          speaker: speaker.trim() || fallbackSpeaker,
          languageCode: languageCode.trim() || 'auto',
          styleInstruction: styleInstruction.trim(),
          speechRate,
          endpoint: endpoint.trim() || fallbackEndpoint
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

  const previewSample = (id: string, url: string) => {
    if (playingSampleId === id) {
      stopPreviewAudio()
      setPlayingSampleId(null)
      return
    }
    setPlayingSampleId(id)
    playPreviewUrl(url, () => {
      setPlayingSampleId((cur) => (cur === id ? null : cur))
    })
  }

  const testVolcengine = async (targetSpeaker: string, tag: string) => {
    if (previewingId) return
    const rpc = useCore.getState().rpc
    if (!rpc) {
      setTestResult({ ok: false, message: t('coreStore.notConnectedToAntumiCore') })
      return
    }
    setPlayingSampleId(null)
    setPreviewingId(tag)
    setTestResult(null)
    onError(null)
    const startedAt = Date.now()
    const fallbackEndpoint = isTts3 ? DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT : DEFAULT_VOLCENGINE_TTS_ENDPOINT
    try {
      const res = await rpc.call('voiceConcierge.previewTts', {
        speaker: targetSpeaker,
        resourceId: resourceId.trim() || DEFAULT_VOLCENGINE_TTS3_MODEL_ID,
        languageCode: languageCode.trim() || 'auto',
        styleInstruction: styleInstruction.trim(),
        speechRate,
        authMode: effectiveAuthMode,
        appId: appId.trim(),
        ...(secretDraft.trim() ? { secret: secretDraft.trim() } : {}),
        endpoint: endpoint.trim() || fallbackEndpoint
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
  const canTestApi = Boolean(secretDraft.trim() || hasSavedSecret) && (effectiveAuthMode === 'api-key' || Boolean(appId.trim()))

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
          {!codexAvailable && (
            <p className="voice-concierge-error" role="status">
              {conciergeState.unavailableReason ?? t('VoiceConcierge.codexVoicesUnavailable')}
            </p>
          )}
          <div className="voice-concierge-form-row">
            <input
              type="text"
              className="voice-concierge-field"
              value={codexQuery}
              placeholder={t('VoiceConcierge.searchVoicePlaceholder')}
              onChange={(e) => setCodexQuery(e.target.value)}
            />
            <button
              type="button"
              className="voice-concierge-shortcut-btn"
              disabled={!codexAvailable || loadingCodexVoices}
              onClick={() => void loadCodexVoices()}
            >
              {loadingCodexVoices ? t('VoiceConcierge.loading') : t('VoiceConcierge.refreshVoices')}
            </button>
          </div>
          {!codexAvailable ? (
            <p className="voice-concierge-empty">{t('VoiceConcierge.codexVoicesUnavailableHint')}</p>
          ) : loadingCodexVoices && codexVoices.length === 0 ? (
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
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcResourceId')}</span>
                <select
                  className="voice-concierge-field"
                  value={customResourceOpen ? '__custom__' : resourceId}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setCustomResourceOpen(true)
                    } else {
                      switchModelPreset(e.target.value)
                    }
                  }}
                >
                  {VOLCENGINE_RESOURCE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                  <option value="__custom__">{t('VoiceConcierge.customValue')}</option>
                </select>
              </label>

              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcAuthMode')}</span>
                <select
                  className="voice-concierge-field"
                  value={effectiveAuthMode}
                  disabled={isTts3}
                  onChange={(e) => {
                    const parsed = VolcengineAuthMode.safeParse(e.target.value)
                    if (parsed.success) setAuthMode(parsed.data)
                  }}
                >
                  <option value="api-key">{t('VoiceConcierge.volcAuthApiKey')}</option>
                  {!isTts3 && <option value="app-access">{t('VoiceConcierge.volcAuthAppAccess')}</option>}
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
                  placeholder="doubao-seed-tts-3.0 / seed-tts-2.0"
                  onChange={(e) => setResourceId(e.target.value)}
                />
              </label>
            )}

            {effectiveAuthMode === 'app-access' && (
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">AppID (X-Api-App-Id)</span>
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
                {effectiveAuthMode === 'api-key' ? 'API Key (X-Api-Key)' : 'Access Token (X-Api-Access-Key)'}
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
                      placeholder={isTts3 ? DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT : DEFAULT_VOLCENGINE_TTS_ENDPOINT}
                      onChange={(e) => setEndpoint(e.target.value)}
                    />
                    {isTts3 ? (
                      <>
                        <button
                          type="button"
                          className="voice-concierge-shortcut-btn"
                          title={DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT}
                          onClick={() => setEndpoint(DEFAULT_VOLCENGINE_TTS3_HTTP_ENDPOINT)}
                        >
                          3.0 HTTP
                        </button>
                        <button
                          type="button"
                          className="voice-concierge-shortcut-btn"
                          title={DEFAULT_VOLCENGINE_TTS3_WS_ENDPOINT}
                          onClick={() => setEndpoint(DEFAULT_VOLCENGINE_TTS3_WS_ENDPOINT)}
                        >
                          3.0 WS
                        </button>
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                </label>
              </div>
            </details>
          </div>

          <div className="voice-concierge-card">
            <div className="voice-concierge-card-title">
              {t('VoiceConcierge.volcSpeakerCardTitle')} · {filteredVolcSpeakers.length}/{seriesVolcSpeakers.length}
            </div>

            {isTts3 && (
              <div className="voice-concierge-form-grid">
                <label className="voice-concierge-field-group">
                  <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcDialectLabel')}</span>
                  <select
                    className="voice-concierge-field"
                    value={languageCode}
                    onChange={(e) => setLanguageCode(e.target.value)}
                  >
                    <optgroup label={t('VoiceConcierge.volcLangGroupDefault')}>
                      {VOLCENGINE_LANGUAGE_PRESETS.filter((p) => p.group === 'auto').map((p) => (
                        <option key={p.code} value={p.code}>{p.label}</option>
                      ))}
                    </optgroup>
                    <optgroup label={t('VoiceConcierge.volcLangGroupDialects')}>
                      {VOLCENGINE_LANGUAGE_PRESETS.filter((p) => p.group === 'dialect').map((p) => (
                        <option key={p.code} value={p.code}>{p.label}</option>
                      ))}
                    </optgroup>
                    <optgroup label={t('VoiceConcierge.volcLangGroupForeign')}>
                      {VOLCENGINE_LANGUAGE_PRESETS.filter((p) => p.group === 'language').map((p) => (
                        <option key={p.code} value={p.code}>{p.label}</option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="voice-concierge-field-group">
                  <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcStyleInstructionLabel')}</span>
                  <input
                    type="text"
                    className="voice-concierge-field"
                    value={styleInstruction}
                    placeholder={t('VoiceConcierge.volcStyleInstructionPlaceholder')}
                    onChange={(e) => setStyleInstruction(e.target.value)}
                  />
                </label>
              </div>
            )}

            <div className="voice-concierge-form-grid">
              <label className="voice-concierge-field-group">
                <span className="voice-concierge-shortcut-label">{t('VoiceConcierge.volcSpeakerCustom')}</span>
                <input
                  type="text"
                  className="voice-concierge-field"
                  value={speaker}
                  placeholder={isTts3 ? 'multi_female_tuanzi_v3_uranus_bigtts / S_xxx' : 'zh_female_vv_uranus_bigtts / S_xxx'}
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

            {volcCategories.length > 1 && (
              <div className="voice-concierge-category-bar" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === 'all'}
                  className="voice-concierge-category-pill"
                  onClick={() => setCategoryFilter('all')}
                >
                  {t('VoiceConcierge.allCategories')} ({seriesVolcSpeakers.length})
                </button>
                {volcCategories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    role="tab"
                    aria-selected={categoryFilter === cat.name}
                    className="voice-concierge-category-pill"
                    onClick={() => setCategoryFilter(cat.name)}
                  >
                    {cat.name} ({cat.count})
                  </button>
                ))}
              </div>
            )}

            <div className="voice-concierge-voice-grid">
              {filteredVolcSpeakers.map((preset) => {
                const selected = speaker === preset.id
                return (
                  <div key={preset.id} className="voice-concierge-voice-row" data-selected={selected ? 'true' : undefined}>
                    <button type="button" className="voice-concierge-voice-pick" onClick={() => setSpeaker(preset.id)}>
                      <span className="voice-concierge-voice-name">
                        <strong>{preset.name}</strong>
                        <span className="voice-concierge-voice-tag">
                          {preset.series === 'seed-tts-3.0' ? '3.0' : preset.series === 'seed-tts-2.0' ? '2.0' : '1.0'}
                        </span>
                        {selected && <span className="voice-concierge-voice-tag" data-active="true">{t('VoiceConcierge.voiceSelected')}</span>}
                      </span>
                      <span className="voice-concierge-voice-desc" title={`${preset.style} · ${preset.id}`}>{preset.style}</span>
                    </button>
                    <button
                      type="button"
                      className="voice-concierge-shortcut-btn"
                      disabled={(!canTestApi && !preset.previewUrl) || previewingId !== null}
                      onClick={() => {
                        if (canTestApi) {
                          void testVolcengine(preset.id, preset.id)
                        } else if (preset.previewUrl) {
                          previewSample(preset.id, preset.previewUrl)
                        }
                      }}
                    >
                      {previewingId === preset.id
                        ? '…'
                        : playingSampleId === preset.id
                          ? t('VoiceConcierge.stopPreview')
                          : t('VoiceConcierge.preview')}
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
