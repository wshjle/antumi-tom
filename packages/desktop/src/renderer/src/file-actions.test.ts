import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, RpcRequest, type RpcConnection } from '@antumi/protocol'
import { ALL_TABS, receiveAllBrowserTabs, useBrowserTabs } from './browser-state'
import { useCore } from './core-store'
import { backendAccess } from './desktop-bridge'
import { showChatFile } from './file-actions'
import { fileScopeKey, useFileTabs } from './file-tabs'

const conversationId = '11111111-1111-4111-8111-111111111111'
const scope = { conversationId, roots: ['/first', '/other'] }
const reference = { path: './reports/compare.html', line: null }
const file = { path: '/other/My #1/reports/compare.html', kind: 'file', root: '/other', relative: 'My #1/reports/compare.html' }
const url = 'file:///other/My%20%231/reports/compare.html'
const tab = { id: '22222222-2222-4222-8222-222222222222', conversationId, url, title: 'Report', loading: false, active: true, userDriving: false, agentActing: false, viewport: null, createdAt: 1 }

function connect(responses: Record<string, unknown>, features = ['file-preview', 'browser', 'scoped-agent-previews']) {
  const sent: ReturnType<typeof RpcRequest.parse>[] = []
  const client = createRpcClient((frame) => {
    const request = RpcRequest.parse(JSON.parse(frame))
    sent.push(request)
    const response = request.method in responses ? { result: responses[request.method] } : { error: { code: -1, message: 'unavailable' } }
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, ...response }))
  })
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return sent
}

beforeEach(async () => {
  vi.stubGlobal('window', { antumi: { browserShow: vi.fn() } })
  await backendAccess()
  useCore.setState(useCore.getInitialState(), true)
  useBrowserTabs.setState({}, true)
  useFileTabs.setState({}, true)
})
afterEach(() => vi.unstubAllGlobals())

describe('HTML links in chat replies', () => {
  it('opens the resolved file in its own conversation even when another chat has it open', async () => {
    const other = { ...tab, url: url + '?view=pair#root', conversationId: null, id: '33333333-3333-4333-8333-333333333333' }
    const sent = connect({ 'files.resolve': file, 'previews.check': { external: false }, 'browser.watchAll': [other], 'browser.newTab': tab })
    await showChatFile(scope, { ...reference, pageSuffix: '?view=pair#root' }, 'link')
    expect(sent.map(({ method, params }) => [method, params])).toEqual([
      ['files.resolve', { conversationId, path: reference.path }],
      ['previews.check', { conversationId, path: file.path }],
      ['browser.watchAll', {}],
      ['browser.newTab', { conversationId, url: url + '?view=pair#root' }]
    ])
    receiveAllBrowserTabs([other, tab])
    expect(useBrowserTabs.getState()[ALL_TABS]?.selectedId).toBe(tab.id)
    expect(useCore.getState()).toMatchObject({ error: null, browserPanelOpen: true, filesPanelOpen: false })
  })

  it('reloads the tab after the page changes its hash and focuses a detached browser', async () => {
    const sendPanelCommand = vi.fn()
    vi.stubGlobal('window', { antumi: { sendPanelCommand, browserShow: vi.fn() } })
    useCore.setState({ panelWindows: ['browser'] })
    const sent = connect({ 'files.resolve': file, 'previews.check': { external: false }, 'browser.watchAll': [{ ...tab, url: url + '#walk' }], 'browser.userNavigate': tab })
    await showChatFile(scope, reference, 'link')
    expect(sent.at(-1)).toMatchObject({ method: 'browser.userNavigate', params: { tabId: tab.id, to: { history: 'reload' } } })
    expect(sendPanelCommand).toHaveBeenCalledWith('browser', { type: 'focus-tab', tabId: tab.id })
  })

  it.each([
    { name: 'a directory', found: { ...file, kind: 'directory' } },
    { name: 'a denied preview', found: file },
    { name: 'an external grant', found: file, access: { external: true } },
    { name: 'an older core', found: file, features: ['file-preview'] },
    { name: 'an unavailable browser', found: file, access: { external: false } }
  ])('keeps the files panel available for $name', async ({ found, access, features }) => {
    const sent = connect({ 'files.resolve': found, ...(access && { 'previews.check': access }) }, features)
    await showChatFile(scope, reference, 'link')
    expect(sent.some((request) => request.method === 'browser.newTab')).toBe(false)
    const tabs = useFileTabs.getState()[fileScopeKey(scope)]
    expect(tabs?.active).toBe(file.path)
    expect(tabs?.tabs[0]?.preview).toBe(found.kind === 'file' && !features)
  })

  it('uses the scoped preview instead of a desktop file URL for a server path', async () => {
    const sendPanelCommand = vi.fn()
    vi.stubGlobal('window', { antumi: { browserShow: vi.fn(), sendPanelCommand, backendAccess: async () => ({ where: { kind: 'ssh', host: 'server' }, filesHere: false }) } })
    useCore.setState({ panelWindows: ['files'] })
    const sent = connect({ 'files.resolve': file })
    await showChatFile(scope, { ...reference, pageSuffix: '#walk' }, 'link')
    expect(sent.map((request) => request.method)).toEqual(['files.resolve'])
    expect(sendPanelCommand).toHaveBeenCalledWith('files', { type: 'open-file', scope, file, line: null, pageSuffix: '#walk' })
  })

  it('opens HTML source for inline code or a line reference', async () => {
    const sent = connect({ 'files.resolve': file })
    await showChatFile(scope, reference)
    await showChatFile(scope, { ...reference, line: 7 }, 'link')
    expect(sent.map((request) => request.method)).toEqual(['files.resolve', 'files.resolve'])
    expect(useFileTabs.getState()[fileScopeKey(scope)]?.tabs[0]).toMatchObject({ preview: false, line: 7 })
  })

  it('reports a missing file before opening any panel', async () => {
    const sent = connect({ 'files.resolve': null })
    await showChatFile(scope, reference, 'link')
    expect(sent).toHaveLength(1)
    expect(useCore.getState().error).toContain(reference.path)
    expect(useCore.getState().browserPanelOpen).toBe(false)
  })
})
