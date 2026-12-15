export class PdfPasswordError extends Error {
  wrong: boolean
  constructor(wrong: boolean) {
    super(wrong ? 'Wrong password' : 'Password needed')
    this.wrong = wrong
  }
}

/** Reads a PDF in the browser and returns its text, one line per row on the page. Nothing is uploaded. */
export async function pdfToText(file: File, password?: string): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const data = new Uint8Array(await file.arrayBuffer())
  const task = pdfjs.getDocument({ data, password })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') {
      throw new PdfPasswordError(Boolean(password))
    }
    throw e
  }
  const lines: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const content = await page.getTextContent()
    const rows = new Map<number, Array<{ x: number; s: string }>>()
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      const y = Math.round(item.transform[5] / 3)
      const row = rows.get(y) ?? []
      row.push({ x: item.transform[4], s: item.str })
      rows.set(y, row)
    }
    const ys = [...rows.keys()].sort((a, b) => b - a)
    for (const y of ys) {
      lines.push(
        rows
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((i) => i.s)
          .join(' '),
      )
    }
  }
  await task.destroy()
  return lines.join('\n')
}
