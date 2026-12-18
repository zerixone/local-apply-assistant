import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildNotices } from './notices.mjs'

const require = createRequire(import.meta.url)
const JSZip = createRequire(require.resolve('mammoth'))('jszip')
const root = resolve('.output/chrome-mv3')
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
const expected = ['activeTab', 'contextMenus', 'scripting', 'sidePanel', 'storage']
if (manifest.manifest_version !== 3 || manifest.version !== pkg.version ||
    manifest.host_permissions?.length || manifest.optional_host_permissions?.length ||
    manifest.content_scripts?.length || manifest.permissions.slice().sort().join() !== expected.join()) {
  throw Error('Review extension version and permissions before packaging')
}

// Fail on unknown files instead of publishing a whole working directory.
const allowed = /^(?:manifest\.json|(?:options|sidepanel)\.html|background\.js|content-scripts\/fill\.js|icon\/(?:plane\.svg|(?:16|32|48|128)\.png)|(?:assets|chunks)\/[\w.-]+\.(?:css|m?js)|cmaps\/(?:LICENSE|[\w.-]+\.bcmap)|standard_fonts\/(?:LICENSE_[A-Z]+|[\w.-]+\.(?:ttf|pfb)))$/
const files = new Map()
function collect(prefix = '') {
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const name = prefix + entry.name
    if (entry.isDirectory()) collect(name + '/')
    else if (entry.isFile() && allowed.test(name)) files.set(name, readFileSync(join(root, name)))
    else throw Error('Unexpected release file: ' + name)
  }
}
collect()
for (const name of ['options.html', 'sidepanel.html', 'background.js', 'content-scripts/fill.js',
  'icon/128.png', 'cmaps/LICENSE', 'standard_fonts/LICENSE_FOXIT', 'standard_fonts/LICENSE_LIBERATION']) {
  if (!files.has(name)) throw Error('Missing release file: ' + name)
}
files.set('THIRD_PARTY_NOTICES.txt', Buffer.from(buildNotices()))
const zip = new JSZip()
for (const name of Array.from(files.keys()).sort()) {
  zip.file(name, files.get(name), { date: new Date('2000-01-01T00:00:00Z'), createFolders: false })
}
const dest = resolve('dist', pkg.name + '-' + pkg.version + '-chrome-edge.zip')
mkdirSync('dist', { recursive: true })
writeFileSync(dest, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
const verified = await JSZip.loadAsync(readFileSync(dest), { checkCRC32: true })
for (const [name, data] of files) {
  if (!(await verified.file(name).async('nodebuffer')).equals(data)) throw Error('Packaging error: ' + name)
}
console.log('Verified', files.size, 'files in', dest)
