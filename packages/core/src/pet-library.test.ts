import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comparePetVersions, PetCatalog, PetLoopPose, petLoopFile, PetManifest, PetResourceData, type PetCatalogEntry } from '@antumi/protocol'
import rawManifest from '../../desktop/src/renderer/src/assets/pets/clay-manifest.json'
import catalog from '../../protocol/src/pet-catalog.json'
import { PetLibrary } from './pet-library'
import { petDigest, unpackPet, webpSize } from './pet-package'

function archive(entries: [string, Buffer][]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = []; let offset = 0
  for (const [name, bytes] of entries) {
    const filename = Buffer.from(name), header = Buffer.alloc(30), directory = Buffer.alloc(46)
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4)
    header.writeUInt32LE(bytes.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(filename.length, 26)
    directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6)
    directory.writeUInt32LE(bytes.length, 20); directory.writeUInt32LE(bytes.length, 24); directory.writeUInt16LE(filename.length, 28); directory.writeUInt32LE(offset, 42)
    parts.push(header, filename, bytes); central.push(directory, filename); offset += header.length + filename.length + bytes.length
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, directory, end])
}

describe('downloadable pet packages', () => {
  let root: string, library: PetLibrary, entry: PetCatalogEntry, bytes: Buffer, files: [string, Buffer][]
  let fetcher: ReturnType<typeof vi.fn<typeof fetch>>
  const changes: unknown[] = []
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'antumi-pets-'))
    const manifest = PetManifest.parse({ ...rawManifest, id: 'moss', rig: { ...rawManifest.rig, typing: undefined }, assets: { 'poses.webp': rawManifest.assets['poses.webp'], 'walk.webp': rawManifest.assets['walk.webp'], 'face.webp': rawManifest.assets['face.webp'] } })
    files = [['manifest.json', Buffer.from(JSON.stringify(manifest))]]
    for (const [name, source] of [['poses.webp', 'clay.webp'], ['walk.webp', 'clay-walk.webp'], ['face.webp', 'face-textures.webp']] as const) files.push([name, await readFile(new URL(`../../desktop/src/renderer/src/assets/pets/${source}`, import.meta.url))])
    bytes = archive(files)
    entry = { ...manifest, size: bytes.length, sha256: petDigest(bytes), url: 'https://github.com/flyhero/antumi-pets/releases/download/pets-v1.0.0/moss-1.0.0.zip', preview: catalog.pets[0]?.preview ?? '' }
    fetcher = vi.fn<typeof fetch>(async (url) => String(url).endsWith('catalog-v2.json') ? new Response(JSON.stringify({ format: 1, pets: [entry] })) : new Response(new Uint8Array(bytes)))
    changes.length = 0
    library = new PetLibrary(root, { fetch: fetcher, changed: (state) => changes.push(state) }); await library.load(); await library.list(true); fetcher.mockClear()
  })
  afterEach(async () => { await library.close(); await rm(root, { recursive: true, force: true }) })

  it('only downloads when selected, persists the install and restores it offline', async () => {
    expect(fetcher).not.toHaveBeenCalled()
    expect(library.state().installed).toEqual([])
    const result = await library.install('moss')
    expect(result.downloads).toEqual([])
    expect(result.installed.map((p) => p.id)).toEqual(['moss'])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect((await library.read('moss')).assets['walk.webp']).toBe(files[2]?.[1].toString('base64'))
    await library.install('moss'); expect(fetcher).toHaveBeenCalledTimes(1)
    const offline = new PetLibrary(root, { fetch: vi.fn().mockRejectedValue(new Error('offline')) }); await offline.load()
    expect((await offline.list(true)).installed.map((p) => p.id)).toEqual(['moss'])
    expect((await offline.read('moss')).manifest.id).toBe('moss')
    await offline.close()
  })

  it('installs and reads the local Lin Siyu pack with both breathing loops and its idle show', async () => {
    const local = new PetLibrary(root, { developmentDirectory: path.resolve(import.meta.dirname, '../../../community/pets/sumi') })
    await local.load(); await local.list(true); await local.install('sumi')
    expect((await local.list()).catalog.find((pet) => pet.id === 'sumi')?.interaction).toEqual({
      width: 52, height: 96, outlineColor: '#ffffff'
    })
    const resource = await local.read('sumi')
    expect(resource.manifest.rig.rest).toMatchObject({
      idle: { frames: 40, frameMs: 80 }, sit: { frames: 40, frameMs: 80 }, performances: [{ frames: 80, frameMs: 80 }]
    })
    expect(resource.manifest.atlasScale).toBe(2)
    expect(PetResourceData.safeParse(resource).success).toBe(true)
    for (const [name, width, height] of [
      ['poses.webp', 2048, 2048], ['walk.webp', 2048, 1536],
      ['face.webp', 576, 160], ['rest.webp', 5120, 8192]
    ] as const) {
      expect(webpSize(Buffer.from(resource.assets[name] ?? '', 'base64'))).toEqual({ width, height })
    }
    const version = resource.manifest.version
    for (const pose of PetLoopPose.options) {
      const loop = resource.manifest.poseLoops?.[pose]
      expect(loop).toMatchObject({ frames: pose === 'hang' ? 40 : 80, frameMs: 80 })
      const bytes = Buffer.from(await local.readLoop('sumi', version, pose), 'base64')
      expect(petDigest(bytes)).toBe(loop?.sha256)
      expect(resource.assets).not.toHaveProperty(petLoopFile(pose))
    }
    const performances = resource.manifest.poseLoops?.running?.performances
    expect(performances?.clips).toEqual([{ start: 0, frames: 40, frameMs: 80 }, { start: 40, frames: 52, frameMs: 80 }])
    const workShows = Buffer.from(await local.readLoop('sumi', version, 'running', true), 'base64')
    expect(webpSize(workShows)).toEqual({ width: 2464, height: 5928 })
    expect(petDigest(workShows)).toBe(performances?.sha256)
    await expect(local.readLoop('sumi', version, 'waiting', true)).rejects.toThrow()
    await expect(local.readLoop('sumi', '1.5.0', 'waiting')).rejects.toThrow()
    await writeFile(path.join(root, 'sumi', version, petLoopFile('hang')), Buffer.alloc(20))
    await expect(local.readLoop('sumi', version, 'hang')).rejects.toThrow()
    await local.close()
  })

  it('offers bundled Lin Siyu offline and preserves it across catalog refreshes', async () => {
    const bundledDirectory = path.resolve(import.meta.dirname, '../../../community/pets/sumi')
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('offline'))
    const bundled = new PetLibrary(root, { bundledDirectory, fetch })
    try {
      await bundled.load()
      const { catalog, bundled: included } = await bundled.list(true)
      expect(included).toEqual(['sumi'])
      const sumi = catalog.find((pet) => pet.id === 'sumi')
      expect(sumi?.version).toBe('1.8.1')
      expect(catalog.map((pet) => pet.id)).toContain('moss')
      fetch.mockResolvedValueOnce(new Response(JSON.stringify({ format: 1, pets: [entry, { ...sumi, version: '9.0.0' }] })))
      expect((await bundled.list(true)).catalog).toEqual([sumi, ...PetCatalog.parse({ format: 1, pets: [entry] }).pets])
      fetch.mockClear()
      await bundled.install('sumi')
      expect((await bundled.read('sumi')).manifest.version).toBe(sumi?.version)
      await bundled.remove('sumi')
      await bundled.install('sumi')
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      await bundled.close()
    }
  })

  it('rejects changed packages and preserves the previously installed pet', async () => {
    await library.install('moss')
    const newer = { ...entry, version: '1.0.1' }
    fetcher.mockImplementation(async (url) => String(url).endsWith('catalog-v2.json') ? new Response(JSON.stringify({ format: 1, pets: [newer] })) : new Response(new Uint8Array(bytes).fill(1)))
    await library.list(true)
    await expect(library.install('moss')).rejects.toMatchObject({ reason: 'pet-download-failed' })
    expect((await library.read('moss')).manifest.version).toBe('1.0.0')
    expect(library.state().downloads).toEqual([])
  })

  it('cancels a pending download and allows retry without a partial install', async () => {
    fetcher.mockImplementationOnce(async (_url, options) => {
      const signal = options?.signal
      return new Response(new ReadableStream({ start(controller) { signal?.addEventListener('abort', () => controller.error(new Error('cancelled')), { once: true }) } }))
    })
    const first = library.install('moss'), same = library.install('moss')
    expect(first).toBe(same)
    library.cancel('moss')
    await expect(first).rejects.toMatchObject({ reason: 'pet-cancelled' })
    expect(library.state().installed).toEqual([])
    expect((await library.install('moss')).installed).toHaveLength(1)
  })

  it('removes downloaded pets and protects the built-in pet', async () => {
    await library.install('moss'); expect((await library.remove('moss')).installed).toEqual([])
    await expect(library.read('moss')).rejects.toMatchObject({ reason: 'pet-not-installed' })
    await expect(library.remove('clay')).rejects.toMatchObject({ reason: 'pet-builtin' })
    await expect(library.install('clay')).rejects.toMatchObject({ reason: 'pet-builtin' })
  })

  it('rejects extra code, duplicate entries, traversal and missing images', async () => {
    const cases: [string, Buffer][][] = [[...files, ['main.js', Buffer.from('alert(1)')]], [...files, files[1] ?? ['poses.webp', Buffer.alloc(0)]], [...files, ['../outside', Buffer.alloc(0)]], files.slice(0, 3)]
    for (const entries of cases) {
      const data = archive(entries)
      await expect(unpackPet(data, { ...entry, size: data.length, sha256: petDigest(data) })).rejects.toThrow()
    }
  })

  async function typingPackage() {
    const manifest = PetManifest.parse({ ...rawManifest, id: 'moss', version: '1.1.0' })
    const entries: [string, Buffer][] = [['manifest.json', Buffer.from(JSON.stringify(manifest))], ...files.slice(1)]
    for (const [name, source] of [['typing.webp', 'clay-typing.webp'], ['typing-base.webp', 'clay-typing-base.webp']] as const) entries.push([name, await readFile(new URL(`../../desktop/src/renderer/src/assets/pets/${source}`, import.meta.url))])
    const data = archive(entries)
    return { manifest, entries, data, metadata: { ...entry, version: manifest.version, size: data.length, sha256: petDigest(data) } }
  }

  it('upgrades a legacy pet to optional typing assets and restores all textures offline', async () => {
    await library.install('moss')
    expect((await library.read('moss')).assets['typing.webp']).toBeUndefined()
    const next = await typingPackage()
    fetcher.mockImplementation(async (url) => String(url).endsWith('catalog-v2.json') ? new Response(JSON.stringify({ format: 1, pets: [next.metadata] })) : new Response(new Uint8Array(next.data)))
    await library.list(true); await library.install('moss')
    const loaded = await library.read('moss')
    expect(loaded.manifest.version).toBe('1.1.0')
    expect(loaded.manifest.rig.typing).toEqual(rawManifest.rig.typing)
    expect(loaded.assets['typing.webp']).toBe(next.entries[4]?.[1].toString('base64'))
    expect(loaded.assets['typing-base.webp']).toBe(next.entries[5]?.[1].toString('base64'))
    const offline = new PetLibrary(root)
    await offline.load()
    expect((await offline.read('moss')).assets).toEqual(loaded.assets)
    await offline.close()
  })

  it('rejects incomplete, undeclared, tampered and incorrectly sized typing images', async () => {
    const next = await typingPackage()
    const badSets = [next.entries.slice(0, -1), [...files, next.entries[4] ?? ['typing.webp', Buffer.alloc(0)]]]
    for (const entries of badSets) {
      const data = archive(entries)
      await expect(unpackPet(data, { ...next.metadata, size: data.length, sha256: petDigest(data) })).rejects.toThrow()
    }
    const wrong = files[1]?.[1] ?? Buffer.alloc(0)
    const manifest = { ...next.manifest, assets: { ...next.manifest.assets, 'typing.webp': { size: wrong.length, sha256: petDigest(wrong) } } }
    const entries: [string, Buffer][] = next.entries.map(([name, bytes]) => [name, name === 'manifest.json' ? Buffer.from(JSON.stringify(manifest)) : name === 'typing.webp' ? wrong : bytes])
    const data = archive(entries)
    await expect(unpackPet(data, { ...next.metadata, size: data.length, sha256: petDigest(data) })).rejects.toThrow('dimensions')
    const tampered = archive(next.entries.map(([name, bytes]) => [name, name === 'typing-base.webp' ? Buffer.alloc(bytes.length) : bytes]))
    await expect(unpackPet(tampered, { ...next.metadata, size: tampered.length, sha256: petDigest(tampered) })).rejects.toThrow('checksum')
  })

  it('validates metadata and image dimensions before decoding', async () => {
    expect(() => PetManifest.parse({ ...rawManifest, id: '../outside' })).toThrow()
    expect(() => PetManifest.parse({ ...rawManifest, rig: { ...rawManifest.rig, layout: { ...rawManifest.rig.layout, walkFloor: 1 } } })).toThrow()
    expect(() => PetCatalog.parse({ format: 1, pets: [entry, entry] })).toThrow()
    expect(webpSize(files[1]?.[1] ?? Buffer.alloc(0))).toEqual({ width: 1024, height: 1024 })
    expect(() => webpSize(Buffer.alloc(30))).toThrow()
    await expect(unpackPet(bytes, { ...entry, id: 'zip' })).rejects.toThrow('identity')
  })

  it('detects changed local assets and ignores corrupt registries safely', async () => {
    await library.install('moss')
    await writeFile(path.join(root, 'moss/1.0.0/walk.webp'), Buffer.alloc(30))
    await expect(library.read('moss')).rejects.toThrow()
    await writeFile(path.join(root, 'installed.json'), '{broken')
    const other = new PetLibrary(root); await other.load(); expect(other.state().installed).toEqual([])
    await other.close()
  })

  it('retains the catalog if a refresh points outside the resource repository', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ format: 1, pets: [{ ...entry, url: 'https://example.com/pet.zip' }] })))
    expect((await library.list(true)).catalog[0]?.url).toBe(entry.url)
  })

  it('rejects oversized preview dimensions before the renderer can decode them', async () => {
    const image = Buffer.from(entry.preview.split(',')[1] ?? '', 'base64')
    image.writeUInt32BE(32_768, 16)
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ format: 1, pets: [{ ...entry, id: 'huge', preview: `data:image/png;base64,${image.toString('base64')}` }] })))
    expect((await library.list(true)).catalog.map((p) => p.id)).toEqual(['moss'])
  })

  it('bounds incoming download bytes and leaves nothing installed on failure', async () => {
    fetcher.mockResolvedValueOnce(new Response('oversized', { headers: { 'content-length': String(entry.size + 1) } }))
    await expect(library.install('moss')).rejects.toMatchObject({ reason: 'pet-download-failed' })
    expect(library.state().installed).toEqual([])
    expect(library.state().downloads).toEqual([])
  })

  it('never downgrades an installed pet when a stale catalog is restored', async () => {
    const newerFiles: [string, Buffer][] = [['manifest.json', Buffer.from(JSON.stringify({ ...JSON.parse(files[0]?.[1].toString('utf8') ?? '{}'), version: '1.0.1' }))], ...files.slice(1)]
    const newerBytes = archive(newerFiles), newer = { ...entry, version: '1.0.1', size: newerBytes.length, sha256: petDigest(newerBytes) }
    fetcher.mockImplementation(async (url) => String(url).endsWith('catalog-v2.json') ? new Response(JSON.stringify({ format: 1, pets: [newer] })) : new Response(new Uint8Array(newerBytes)))
    await library.list(true); await library.install('moss')
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ format: 1, pets: [entry] })))
    await library.list(true); fetcher.mockClear()
    await library.install('moss')
    expect(fetcher).not.toHaveBeenCalled()
    expect((await library.read('moss')).manifest.version).toBe('1.0.1')
    expect(comparePetVersions('1.10.0', '1.9.9')).toBeGreaterThan(0)
  })
})
