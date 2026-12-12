import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isPreviewImage, isPreviewPage } from '@antumi/protocol'

function insidePageFolder(page: string, image: string): boolean {
  const relative = path.relative(path.dirname(page), image)
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`)
}

// A local report may link its thumbnails to full-size images in its own folder.
// Never turn a web popup or a link out of that folder into a local navigation.
export async function localPageImage(page: string, target: string): Promise<boolean> {
  try {
    const from = new URL(page)
    const to = new URL(target)
    if (from.protocol !== 'file:' || to.protocol !== 'file:' || from.host || to.host) return false
    const file = fileURLToPath(from)
    const image = fileURLToPath(to)
    if (!isPreviewPage(file) || !isPreviewImage(image) || !insidePageFolder(file, image)) return false
    const [realPage, realImage] = await Promise.all([realpath(file), realpath(image)])
    return isPreviewImage(realImage) && insidePageFolder(realPage, realImage) && (await stat(realImage)).isFile()
  } catch {
    return false
  }
}
