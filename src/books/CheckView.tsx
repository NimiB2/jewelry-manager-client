import { useState } from 'react'
import { primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { adoptFiles, getMigration, reReadReceipts, runMigration } from './api'
import type { MigrationStatus } from './types'
import { Card, ErrorText, Muted, Row, SectionTitle, useLoad } from './ui'

// The move from the first expenses model, checked from inside the app: every old receipt must be here.
export function CheckView() {
  const { data, error, reload } = useLoad(() => getMigration(), [])
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function act(action: () => Promise<MigrationStatus | { read: number }>) {
    setBusy(true)
    setActionError(null)
    try {
      const result = await action()
      if ('read' in result) setMessage(`${result.read} קבלות נקראו`)
      reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  const ok = data && data.ran && data.documentsFromLegacy === data.legacyExpensesWithFile && data.filesMissing === 0

  return (
    <div>
      <ErrorText>{error ?? actionError}</ErrorText>
      {data && (
        <>
          <Card style={{ background: ok ? 'var(--success-bg)' : 'var(--warning-bg)' }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{ok ? 'כל הקבלות עברו ✓' : data.ran ? 'יש מה לבדוק' : 'ההעברה עוד לא רצה'}</div>
            {data.ranAt && <Muted>רצה ב-{new Date(data.ranAt).toLocaleString('he-IL')}</Muted>}
          </Card>

          <SectionTitle>קבלות</SectionTitle>
          <Card>
            <Row label="הוצאות ישנות (נשארות כמו שהן)" value={data.legacyExpenses} />
            <Row label="מהן עם קובץ קבלה" value={data.legacyExpensesWithFile} />
            <Row label="קבלות שהועברו" value={data.documentsFromLegacy} strong />
            <Row label="הוצאות חדשות שנוצרו מהן" value={data.expensesFromLegacy} />
            <Row label="כל הקבלות בספרים" value={data.documentsTotal} />
          </Card>

          <SectionTitle>קבצים בדיסק</SectionTitle>
          <Card>
            <Row label="קבצים בדיסק" value={data.filesOnDisk} />
            <Row label="קבלות שהקובץ שלהן חסר" value={data.filesMissing} strong />
            <Row label="קבצים שאף קבלה לא מצביעה עליהם" value={data.filesNotInBooks} />
            <Row label="קבלות בלי סימן זיהוי (hash)" value={data.documentsWithoutHash} />
            {data.missingFiles.length > 0 && <Muted>חסרים: {data.missingFiles.join(', ')}</Muted>}
          </Card>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {!data.ran && (
              <button type="button" style={primaryButtonStyle} disabled={busy} onClick={() => void act(runMigration)}>
                להריץ את ההעברה
              </button>
            )}
            {data.ran && data.documentsWithoutHash > 0 && (
              <button type="button" style={secondaryButtonStyle} disabled={busy} onClick={() => void act(runMigration)}>
                {busy ? 'משלים...' : `להשלים ${data.documentsWithoutHash} סימני זיהוי`}
              </button>
            )}
            {data.filesNotInBooks > 0 && (
              <button type="button" style={secondaryButtonStyle} disabled={busy} onClick={() => void act(adoptFiles)}>
                לצרף את הקבצים העזובים לתיבה
              </button>
            )}
          </div>

          <SectionTitle>קריאה חוזרת של קבלות ישנות</SectionTitle>
          <Card>
            <Muted>
              הקבלות הישנות נשמרו בלי מע״מ, מספר חשבונית וח.פ. אפשר לקרוא אותן שוב עם הקורא האוטומטי, 10 בכל פעם (כל קבלה היא קריאה אחת בתשלום לשירות ה-AI).
              נותרו {data.documentsNotRead} שלא נקראו.
            </Muted>
            {message && <p style={{ fontSize: 14, color: 'var(--success)' }}>{message}</p>}
            <div style={{ marginTop: 8 }}>
              <button type="button" style={secondaryButtonStyle} disabled={busy || data.documentsNotRead === 0} onClick={() => void act(() => reReadReceipts(10))}>
                {busy ? 'קורא...' : 'לקרוא 10'}
              </button>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
