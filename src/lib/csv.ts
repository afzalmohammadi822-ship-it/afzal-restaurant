export interface CsvColumn<T> { label: string; value: (row: T) => string | number | null | undefined }

const cell = (v: string | number | null | undefined) => {
  if (v === null || v === undefined) return ''
  // Nombres au format français pour Excel (virgule décimale)
  const s = typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',') : v
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Génère et télécharge un fichier CSV lisible directement par Excel (séparateur « ; », UTF-8 avec BOM). */
export function downloadCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]) {
  const lines = [columns.map((c) => cell(c.label)).join(';'), ...rows.map((r) => columns.map((c) => cell(c.value(r))).join(';'))]
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
