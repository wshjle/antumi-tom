import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { localPageImage } from './local-page-image'

describe('images linked from local pages', () => {
  let root: string
  let page: string
  const url = (file: string) => pathToFileURL(path.join(root, file)).href
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'antumi-report-'))
    await mkdir(path.join(root, 'report/screens'), { recursive: true })
    for (const file of ['report/index.html', 'report/screens/#1 图.PNG', 'outside.png']) await writeFile(path.join(root, file), '')
    page = url('report/index.html') + '#walk'
  })
  afterEach(async () => { await rm(root, { recursive: true, force: true }) })

  it('only accepts local images within the report directory', async () => {
    const image = url('report/screens/#1 图.PNG')
    expect(await localPageImage(page, image)).toBe(true)
    expect(await localPageImage('https://example.org/report.html', image)).toBe(false)
    for (const target of [url('outside.png'), url('report/missing.png'), page, 'file://host/share/a.png', 'javascript:alert(1)']) {
      expect(await localPageImage(page, target)).toBe(false)
    }
  })

  it('rejects a linked directory that leaves the report', async () => {
    await symlink(root, path.join(root, 'report/link'), process.platform === 'win32' ? 'junction' : 'dir')
    expect(await localPageImage(page, url('report/link/outside.png'))).toBe(false)
  })
})
