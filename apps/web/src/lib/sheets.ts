// CSV / Excel okuma ve yazma (tarayıcıda). Kişisel veri içeren alanlar dışa aktarma
// fonksiyonuna hiç gelmez; burada yalnızca gelen sütunlar yazılır.
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import writeXlsxFile from 'write-excel-file/browser'

export type SheetRows = Record<string, string>[]

/** CSV veya XLSX dosyasını başlık satırı → nesne listesine çevirir. */
export async function readTable(file: File): Promise<{ headers: string[]; rows: SheetRows }> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const text = await file.text()
    const parsed = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' })
    return toObjects(parsed.data)
  }
  if (name.endsWith('.xlsx')) {
    const data = await readSheet(file)
    return toObjects(data.map((row) => row.map((c) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString() : String(c)))))
  }
  throw new Error('Yalnızca .csv veya .xlsx dosyaları desteklenir.')
}

function toObjects(matrix: string[][]): { headers: string[]; rows: SheetRows } {
  if (matrix.length === 0) return { headers: [], rows: [] }
  const headers = matrix[0].map((h, i) => String(h ?? '').trim() || `Sütun ${i + 1}`)
  const rows = matrix.slice(1)
    .filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? '').trim()])))
  return { headers, rows }
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][], fileName: string) {
  const csv = Papa.unparse({ fields: headers, data: rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c)))) }, { delimiter: ';' })
  // Excel'in Türkçe karakterleri doğru açması için UTF-8 BOM
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), fileName)
}

export async function downloadXlsx(headers: string[], rows: (string | number | boolean | null | undefined)[][], fileName: string) {
  const data = [
    headers.map((h) => ({ value: h, fontWeight: 'bold' as const })),
    ...rows.map((r) => r.map((c) => (c === null || c === undefined ? null : typeof c === 'boolean' ? (c ? 'Evet' : 'Hayır') : c))),
  ]
  const blob = await writeXlsxFile(data as never).toBlob()
  download(blob, fileName)
}
