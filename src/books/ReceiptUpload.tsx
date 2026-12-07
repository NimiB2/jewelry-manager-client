import { useRef, useState, type ReactNode } from 'react'
import { formatMoney } from '../products/format'
import { uploadReceipts } from './api'
import type { IntakeResult } from './types'
import { Sheet } from './ui'

const outcomeText: Record<IntakeResult['outcome'], string> = {
  CREATED: 'נוצרה הוצאה',
  ATTACHED: 'צורפה להוצאה קיימת',
  DUPLICATE: 'כבר במערכת',
  NEEDS_DETAILS: 'מחכה לפרטים',
}

// Photograph or pick receipts and forget them: each one is read and placed by the server. Returns a function
// that opens the picker, and the sheets that report what happened, for any button that wants it.
export function useReceiptUpload(onDone: () => void): { pick: () => void; busy: boolean; ui: ReactNode } {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<IntakeResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function send(files: FileList | null) {
    if (!files || files.length === 0) return
    setBusy(true)
    setError(null)
    try {
      setResults(await uploadReceipts(Array.from(files).slice(0, 20)))
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const ui = (
    <>
      <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => void send(e.target.files)} />
      {error && (
        <Sheet title="ההעלאה נכשלה" onClose={() => setError(null)}>
          <p>{error}</p>
        </Sheet>
      )}
      {results && (
        <Sheet title={results.length === 1 ? 'הקבלה נקלטה' : `${results.length} קבלות נקלטו`} onClose={() => setResults(null)}>
          {results.map((r, i) => (
            <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 600 }}>{r.expense ? `${r.expense.supplierName ?? r.expense.description} · ${formatMoney(r.expense.amount)}` : 'קבלה'}</div>
              <div style={{ fontSize: 13, color: r.outcome === 'DUPLICATE' ? 'var(--warning)' : 'var(--text-muted)' }}>
                {outcomeText[r.outcome]}. {r.message}
              </div>
            </div>
          ))}
        </Sheet>
      )}
    </>
  )

  return { pick: () => input.current?.click(), busy, ui }
}

// A small round "+" in the corner of every finance screen: a new receipt, without covering the page.
export function ReceiptUpload({ onDone }: { onDone: () => void }) {
  const upload = useReceiptUpload(onDone)
  return (
    <>
      {upload.ui}
      <button type="button" onClick={upload.pick} disabled={upload.busy} style={fabStyle} aria-label="קבלה חדשה" title="קבלה חדשה">
        {upload.busy ? '…' : '+'}
      </button>
    </>
  )
}

const fabStyle: React.CSSProperties = {
  position: 'fixed',
  insetInlineEnd: 16,
  bottom: 84,
  zIndex: 40,
  width: 48,
  height: 48,
  borderRadius: 24,
  border: 'none',
  background: 'var(--accent)',
  color: 'var(--accent-contrast)',
  fontSize: 26,
  lineHeight: 1,
  boxShadow: 'var(--shadow)',
  cursor: 'pointer',
}
