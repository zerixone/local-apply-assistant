import type { PDFDocumentProxy } from 'pdfjs-dist'

export type Bounds = { x: number; y: number; w: number; h: number }
export type Line = { text: string; page: number; box?: Bounds; fontSize?: number; font?: string }
export type DocumentSource = { lines: Line[]; pdf?: PDFDocumentProxy }

type Fragment = Bounds & { text: string; font: string }

/** PDF object order can be radically different from the visual reading order.
 * Match text runs by baseline, not by rounded Y (the same row may have
 * different font metrics), then preserve column gaps as tabs. */
export function orderRows(runs: Fragment[], width: number, height: number, page: number): Line[] {
  const rows: Fragment[][] = []
  for (const run of runs.sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1)
    if (row && Math.abs(row[0].y - run.y) <= Math.max(1, Math.min(run.h, row[0].h) * .42)) row.push(run)
    else rows.push([run])
  }
  return rows.map(parts => {
    parts.sort((a, b) => a.x - b.x)
    const left = parts[0].x
    const top = Math.min(...parts.map(r => r.y - r.h))
    const bottom = Math.max(...parts.map(r => r.y + r.h * .22))
    const right = Math.max(...parts.map(r => r.x + r.w))
    const largest = parts.reduce((a,b) => a.h >= b.h ? a : b)
    const text = parts.map((r,i) => {
      if (!i) return r.text
      const prev = parts[i - 1]
      const gap = r.x - prev.x - prev.w
      return (gap > r.h * 1.15 ? '\t' : gap > r.h * .16 ? ' ' : '') + r.text
    }).join('')
    return { text, page, fontSize: largest.h, font: largest.font, box: {
      x: left / width, y: top / height, w: (right - left) / width, h: (bottom - top) / height,
    } }
  })
}

export async function extractPdf(pdf: PDFDocumentProxy): Promise<Line[]> {
  const lines: Line[] = []
  for (let page = 1; page <= pdf.numPages; page++) {
    const p = await pdf.getPage(page)
    const view = p.getViewport({scale: 1})
    const runs: Fragment[] = []
    for (const t of (await p.getTextContent()).items) {
      if (!('str' in t) || !t.str.trim()) continue
      const [x, y] = view.convertToViewportPoint(t.transform[4], t.transform[5])
      runs.push({ x, y, w: t.width, h: t.height || Math.abs(t.transform[3]), font: t.fontName, text: t.str.trim() })
    }
    lines.push(...orderRows(runs, view.width, view.height, page))
  }
  return lines
}

export function textLines(raw: string): Line[] {
  return raw.split(/[\n\r\u2028\u2029]+/).map(s => s.trim()).filter(Boolean).map(text => ({text, page: 1}))
}

export async function loadSource(file: File, signal?: AbortSignal): Promise<DocumentSource> {
  const data = await file.arrayBuffer()
  signal?.throwIfAborted()
  if (/\.docx$/i.test(file.name)) {
    // Use plain text only; never render untrusted Word markup or load external resources.
    const mammoth = await import('mammoth')
    const result = await mammoth.extractRawText({ arrayBuffer: data })
    return { lines: textLines(result.value) }
  }
  if (!/\.pdf$/i.test(file.name)) throw Error('请选择 PDF 或 DOCX 文件，旧版 Word 请先另存为 DOCX。')
  const [js, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  js.GlobalWorkerOptions.workerSrc = worker.default
  signal?.throwIfAborted()
  const task = js.getDocument({
    data, useWasm: false,
    cMapUrl: new URL('/cmaps/', location.href).href, cMapPacked: true,
    standardFontDataUrl: new URL('/standard_fonts/', location.href).href
  })
  signal?.addEventListener('abort', () => { void task.destroy() }, { once: true })
  try {
    const pdf = await task.promise
    return {pdf, lines: await extractPdf(pdf)}
  } catch (e) {
    if (!signal?.aborted) await task.destroy()
    if (e instanceof Error && e.name === 'PasswordException') throw Error('文档已加密，请选择解除密码后的副本。')
    throw e
  }
}
