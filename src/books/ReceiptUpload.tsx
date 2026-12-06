import { useRef, useState } from 'react'
import { formatMoney } from '../products/format'
import { uploadReceipts } from './api'
import type { IntakeResult } from './types'
import { Sheet } from './ui'

const outcomeText: Record<IntakeResult['outcome'], string> = {
  CREATED: 'נוצרה הוצאה',
  ATTACHED: 'צורפה להוצאה קיימת',
  DUPLICATE: 'כבר במערכת',
  NEEDS_DETAILS: 'מחכה לפרטים בתיבה',
}

// The main action of the books: photograph or pick receipts, and forget them. Each one is read and placed by itself.
export function ReceiptUpload({ onDone }: { onDone: () => void }) {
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

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => void send(e.target.files)}
      />
      <button type="button" onClick={() => input.current?.click()} disabled={busy} style={fabStyle} aria-label="קבלה חדשה">
        {busy ? 'קורא...' : '+ קבלה חדשה'}
      </button>
      {error && (
        <Sheet title="ההעלאה נכשלה" onClose={() => setError(null)}>
          <p>{error}</p>
        </Sheet>
      )}
      {results && (
        <Sheet title={results.length === 1 ? 'הקבלה נקלטה' : `${results.length} קבלות נקלטו`} onClose={() => setResults(null)}>
          {results.map((r, i) => (
            <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 600 }}>
                {r.expense ? `${r.expense.supplierName ?? r.expense.description} · ${formatMoney(r.expense.amount)}` : 'קבלה'}
              </div>
              <div style={{ fontSize: 13, color: r.outcome === 'DUPLICATE' ? 'var(--warning)' : 'var(--text-muted)' }}>
                {outcomeText[r.outcome]}. {r.message}
              </div>
            </div>
          ))}
        </Sheet>
      )}
    </>
  )
}

const fabStyle: React.CSSProperties = {
  position: 'fixed',
  insetInlineStart: 16,
  bottom: 84,
  zIndex: 40,
  minHeight: 52,
  padding: '0 20px',
  borderRadius: 26,
  border: 'none',
  background: 'var(--accent)',
  color: 'var(--accent-contrast)',
  fontSize: 16,
  fontWeight: 700,
  boxShadow: 'var(--shadow)',
  cursor: 'pointer',
}
