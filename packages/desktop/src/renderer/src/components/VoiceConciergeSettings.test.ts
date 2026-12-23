import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { INITIAL_VOICE_CONCIERGE_PROFILE, INITIAL_VOICE_CONCIERGE_STATE, useVoiceConcierge } from '../voice-concierge-store'
import { SettingsPage } from './SettingsPage'
import { VoiceConciergeSettings } from './VoiceConciergeSettings'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return {
    ...zustand,
    create: <T>() => (initializer: StateCreator<T>) => {
      const store = zustand.create(initializer)
      return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
    }
  }
})

const send = vi.fn()
const connection = (features: readonly string[]): RpcConnection => ({
  ...createRpcClient(send),
  features,
  close() {},
  closed: Promise.resolve()
})

beforeEach(() => {
  send.mockClear()
  const rpc = connection(['voice-concierge', 'agent-accounts', 'agent-proxy'])
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useVoiceConcierge.setState({
    ...useVoiceConcierge.getInitialState(),
    supported: true,
    state: INITIAL_VOICE_CONCIERGE_STATE,
    profile: INITIAL_VOICE_CONCIERGE_PROFILE
  }, true)
  setLocale('zh-CN')
})

describe('VoiceConciergeSettings', () => {
  it('places Voice assistant right below External agents in SettingsPage', () => {
    useCore.setState({ settingsSection: 'voice-concierge' })
    const html = renderToStaticMarkup(createElement(SettingsPage))
    const externalAgentsIdx = html.indexOf('外部智能体')
    const voiceAssistantIdx = html.indexOf('语音助手')
    const accountsIdx = html.indexOf('账号')
    expect(externalAgentsIdx).toBeGreaterThan(-1)
    expect(voiceAssistantIdx).toBeGreaterThan(externalAgentsIdx)
    expect(accountsIdx).toBeGreaterThan(voiceAssistantIdx)
    expect(html).toContain('Codex 连接状态')
  })

  it('shows install guidance when Codex CLI is missing', () => {
    useVoiceConcierge.setState({
      state: {
        ...INITIAL_VOICE_CONCIERGE_STATE,
        available: false,
        unavailableReason: '未检测到 Codex CLI，请先安装并登录 Codex（ChatGPT 账号）',
        codex: { cliInstalled: false, cliVersion: null, cliPath: null, authType: 'none' }
      }
    })
    const html = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(html).toContain('未就绪')
    expect(html).toContain('未安装')
    expect(html).toContain('npm install -g @openai/codex')
    expect(html).toContain('管理外部智能体')
  })

  it('explains why API key mode cannot start realtime voice and offers codex login', () => {
    useVoiceConcierge.setState({
      state: {
        ...INITIAL_VOICE_CONCIERGE_STATE,
        available: false,
        unavailableReason: '实时语音管家（WebRTC）当前需要 Codex 使用 ChatGPT 账号登录',
        codex: { cliInstalled: true, cliVersion: '0.156.1', cliPath: '/usr/local/bin/codex', authType: 'api-key' }
      }
    })
    const html = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(html).toContain('已安装')
    expect(html).toContain('0.156.1')
    expect(html).toContain('仅 API Key')
    expect(html).toContain('codex login')
    expect(html).toContain('管理账号')
  })

  it('shows ready status and signed-in Codex account details when ChatGPT auth is present', () => {
    useCore.setState({
      accounts: {
        accounts: [{ id: 'default', agent: 'codex', label: 'default', email: 'alice@example.com', plan: 'Plus', signedIn: true, createdAt: 1 }],
        active: { codex: 'default' },
        autoSwitch: false
      }
    })
    useVoiceConcierge.setState({
      state: {
        ...INITIAL_VOICE_CONCIERGE_STATE,
        available: true,
        unavailableReason: null,
        codex: { cliInstalled: true, cliVersion: '0.156.1', cliPath: '/usr/local/bin/codex', authType: 'chatgpt' }
      }
    })
    const html = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(html).toContain('已就绪')
    expect(html).toContain('ChatGPT 已登录')
    expect(html).toContain('alice@example.com · Plus')
    expect(html).toContain('开启语音管家')
  })

  it('surfaces realtime connection errors and offers proxy settings jump', () => {
    useVoiceConcierge.setState({
      state: {
        ...INITIAL_VOICE_CONCIERGE_STATE,
        available: true,
        status: 'error',
        error: 'WebRTC ICE failed',
        codex: { cliInstalled: true, cliVersion: '0.156.1', cliPath: '/usr/local/bin/codex', authType: 'chatgpt' }
      }
    })
    const html = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(html).toContain('连接出错')
    expect(html).toContain('WebRTC ICE failed')
    expect(html).toContain('检查代理设置')
  })

  it('shows Aurora Studio auto-bridge status, clear hints when undetected, and re-detect / restore / reconnect controls', () => {
    const rpc = connection(['voice-concierge', 'mcp-servers', 'aurora-integration'])
    useCore.setState({
      ...useCore.getInitialState(),
      connection: 'connected',
      rpc,
      aurora: {
        status: 'not-found',
        mcpState: 'missing',
        mcpServerName: null,
        controlDir: '/tmp/aurora/control',
        instances: [],
        voiceMounted: false,
        voiceExcludedBySelection: false,
        needsVoiceRestart: false,
        checkedAt: 1
      }
    }, true)
    const missingHtml = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(missingHtml).toContain('Aurora Studio 网关')
    expect(missingHtml).toContain('未检测到')
    expect(missingHtml).toContain('常驻本机控制网关')
    expect(missingHtml).toContain('重新检测')

    useCore.setState({
      aurora: {
        status: 'connected',
        mcpState: 'auto',
        mcpServerName: 'aurora',
        controlDir: '/tmp/aurora/control',
        instances: [{
          instance: 'a'.repeat(32),
          project: '/tmp/SkylineRPG',
          projectName: 'SkylineRPG',
          pid: 1234,
          tier: 'direct',
          readOnly: false,
          actions: ['windows.list']
        }],
        voiceMounted: true,
        voiceExcludedBySelection: false,
        needsVoiceRestart: false,
        checkedAt: 2
      }
    })
    const connectedHtml = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(connectedHtml).toContain('已连接 · SkylineRPG')
    expect(connectedHtml).toContain('L1 直连控制')

    useCore.setState({
      aurora: {
        status: 'connected',
        mcpState: 'auto',
        mcpServerName: 'aurora',
        controlDir: '/tmp/aurora/control',
        instances: [{
          instance: 'a'.repeat(32),
          project: '/tmp/SkylineRPG',
          projectName: 'SkylineRPG',
          pid: 1234,
          tier: 'direct',
          readOnly: false,
          actions: ['windows.list']
        }],
        voiceMounted: false,
        voiceExcludedBySelection: false,
        needsVoiceRestart: true,
        checkedAt: 3
      }
    })
    const restartHtml = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(restartHtml).toContain('待重连语音生效')
    expect(restartHtml).toContain('重连语音生效')

    useCore.setState({
      aurora: {
        status: 'connected',
        mcpState: 'dismissed',
        mcpServerName: null,
        controlDir: '/tmp/aurora/control',
        instances: [],
        voiceMounted: false,
        voiceExcludedBySelection: false,
        needsVoiceRestart: false,
        checkedAt: 4
      }
    })
    const dismissedHtml = renderToStaticMarkup(createElement(VoiceConciergeSettings))
    expect(dismissedHtml).toContain('已取消自动接入')
    expect(dismissedHtml).toContain('恢复自动接入')
  })
})
