/**
 * Creates responsive WebP versions of the storefront images in public/assets
 * (banners, categories, occasions, collections, products) and writes
 * src/config/image-manifest.json, which SmartImage uses for srcset, width and height.
 *
 * Original files are never modified or deleted. For every image `name.ext` it writes
 *   name-480.webp, name-800.webp, name-1200.webp, name-1920.webp  (only sizes smaller than the original)
 * Re-run after adding or replacing images:  npm run optimize:images
 */
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'public')
// sharp is installed for the API server; reuse it rather than adding it to the client bundle deps.
const require = createRequire(join(root, '..', 'server', 'package.json'))
const sharp = require('sharp')

const FOLDERS = ['banners', 'categories', 'occasions', 'collections', 'products']
const WIDTHS = [480, 800, 1200, 1920]
const VARIANT = /-(\d+)\.webp$/
const manifest = {}

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

let before = 0
let after = 0
for (const folder of FOLDERS) {
  const dir = join(publicDir, 'assets', folder)
  if (!existsSync(dir)) continue
  for (const file of walk(dir)) {
    const ext = extname(file).toLowerCase()
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext) || VARIANT.test(file)) continue
    const meta = await sharp(file).metadata()
    const width = meta.autoOrient?.width ?? meta.width
    const height = meta.autoOrient?.height ?? meta.height
    const base = file.slice(0, -ext.length)
    const widths = WIDTHS.filter((w) => w < width)
    if (!widths.length || width <= 1920) widths.push(Math.min(width, 1920))
    const uniq = [...new Set(widths)]
    for (const w of uniq) {
      const out = `${base}-${w}.webp`
      if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs) {
        await sharp(file).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 5 }).toFile(out)
      }
    }
    const url = '/' + relative(publicDir, file).split('\\').join('/')
    manifest[url] = { w: width, h: height, widths: uniq }
    before += statSync(file).size
    after += statSync(`${base}-${uniq.at(-1)}.webp`).size
    console.log(`  ${url}  ${width}x${height}  ->  ${uniq.join(', ')}w`)
  }
}

writeFileSync(join(root, 'src/config/image-manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
const mb = (b) => (b / 1048576).toFixed(1) + ' MB'
console.log(`\n${Object.keys(manifest).length} images. Largest-size total: ${mb(before)} -> ${mb(after)}`)
