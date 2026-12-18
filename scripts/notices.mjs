import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trim()

// Follow the installed dependency tree, including pnpm links. Some packages
// hide package.json behind "exports", so resolve its directory directly.
function locate(name, parent) {
  const paths = createRequire(parent).resolve.paths(name + '/package.json')
  const file = paths.map(dir => join(dir, name, 'package.json')).find(existsSync)
  if (!file) throw new Error('Missing npm dependency: ' + name)
  return realpathSync(file)
}

function licenseText(dir, pkg) {
  const files = readdirSync(dir).filter(name => /^(licen[cs]e|copying|notice|copyright)(\.(md|txt|markdown))?$/i.test(name)).sort()
  const parts = files.map(name => read(join(dir, name)))
  if (pkg.name === 'isarray' && !parts.length) {
    // Version 1.0.0 prints its full MIT grant only in the README.
    const license = read(join(dir, 'README.md')).split('## License\n')[1]
    if (license) parts.push(license.trim().replaceAll('&lt;', '<').replaceAll('&gt;', '>'))
  }
  if (pkg.name === 'jszip') {
    // Use the MIT option of JSZip's dual license.
    const mit = parts[0]?.match(/^The MIT License\n[^]*?(?=^GPL version 3\n)/m)?.[0]
    if (!mit) throw new Error('Review JSZip license options')
    parts[0] = mit.trim()
  }
  if (pkg.name === 'pako') {
    const zlib = read(join(dir, 'lib/zlib/deflate.js')).match(/^\/\/ \(C\)[^]*?source distribution\./m)?.[0]
    if (!zlib) throw new Error('Missing zlib notice in pako')
    parts.push(zlib.replace(/^\/\/ ?/gm, ''))
  }
  if (pkg.name === 'pdfjs-dist') {
    const credit = read(join(dir, 'build/pdf.mjs')).match(/Copyright [^\n]*Mozilla Foundation/)?.[0]
    if (!credit) throw new Error('Missing PDF.js attribution')
    parts.unshift(credit)
  }
  if (!parts.length) throw new Error('Missing license for ' + pkg.name)
  return parts.join('\n\n')
}

export function buildNotices() {
  const root = resolve('package.json')
  const entries = new Map()
  function add(name, parent) {
    const file = locate(name, parent)
    const pkg = JSON.parse(read(file))
    const id = pkg.name + '@' + pkg.version
    if (entries.has(id)) return
    entries.set(id, licenseText(dirname(file), pkg))
    // pdfjs-dist's optional native Canvas bindings are for Node.js only.
    for (const child of Object.keys(pkg.dependencies ?? {})) add(child, file)
  }
  for (const name of Object.keys(JSON.parse(read(root)).dependencies)) add(name, root)
  add('tailwindcss', root)

  // WXT runtime helpers ship without a LICENSE in these npm tarballs.
  // Retain their upstream metadata and include the standard MIT terms.
  const wxt = locate('wxt', root)
  const terms = read(join(dirname(locate('tailwindcss', root)), 'LICENSE')).match(/Permission is hereby granted[^]*/)?.[0]
  for (const file of [wxt, locate('@wxt-dev/browser', wxt)]) {
    const pkg = JSON.parse(read(file))
    if (pkg.license !== 'MIT' || !pkg.author?.name || !terms) throw new Error('Review WXT license')
    entries.set(pkg.name + '@' + pkg.version, [
      'Runtime helpers by ' + pkg.author.name + ' and contributors',
      'https://github.com/wxt-dev/wxt/blob/main/LICENSE', 'MIT License', '', terms,
    ].join('\n'))
  }

  const sections = [...entries.keys()].sort().map(key => '=== ' + key + ' ===\n\n' + entries.get(key))
  return [
    'Third-party notices',
    'Production dependencies and browser runtime helpers. Additional PDF.js asset licenses are included in cmaps/ and standard_fonts/.',
    ...sections,
  ].join('\n\n') + '\n'
}
