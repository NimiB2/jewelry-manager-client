import { useState } from 'react'
import { primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { adoptFiles, applyTidy, getMigration, getTidyPreview, reReadReceipts, runMigration } from './api'
import type { MigrationStatus, TidyResult } from './types'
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
      <TidyPreviewCard />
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

// How messy the books are, year by year, and what the automatic tidy-up would do. Only a look: nothing changes.
function TidyPreviewCard() {
  const { data, error, reload } = useLoad(() => getTidyPreview(), [])
  const [confirming, setConfirming] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<TidyResult | null>(null)
  const [runError, setRunError] = useState<string | null>(null)

  async function run() {
    setRunning(true)
    setRunError(null)
    try {
      setResult(await applyTidy())
      setConfirming(false)
      reload()
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'הסידור נכשל')
    } finally {
      setRunning(false)
    }
  }

  if (error) return <ErrorText>{error}</ErrorText>
  if (!data) return <Muted>סופר...</Muted>
  const a = data.actions
  const anything = a.categoryFills + a.supplierDefaults + a.chargeLinks + a.transferLinks + a.merges + a.expensesFromCharges + a.ignoredCharges > 0

  return (
    <>
      <SectionTitle>מצב ההוצאות לפי שנה</SectionTitle>
      <Card>
        {data.years.map((y) => (
          <div key={y.year} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontWeight: 700 }}>
              {y.year} · {y.expenses} הוצאות
            </div>
            <Muted>
              {y.noCategory} בלי קטגוריה · {y.noSupplier} בלי ספק · {y.missingReceipt} בלי קבלה · {y.noCharge} בלי חיוב בבנק · {y.openCharges} חיובים פתוחים
            </Muted>
          </div>
        ))}
        <Muted>
          {data.provisionalSuppliers} ספקים חדשים שמחכים לאישור · {data.flaggedDuplicates} הוצאות שסומנו כאולי כפולות
        </Muted>
      </Card>

      <SectionTitle>מה הסידור האוטומטי יעשה</SectionTitle>
      <Card>
        <Row label="הוצאות שיקבלו קטגוריה" value={a.categoryFills} />
        <Row label="ספקים שיקבלו קטגוריה רגילה" value={a.supplierDefaults} />
        <Row label="חיובים שיתחברו להוצאה שלהם" value={a.chargeLinks} />
        <Row label="העברות ביט ופייבוקס שיתחברו לפי סכום ותאריך" value={a.transferLinks} />
        <Row label="הוצאות כפולות שיתאחדו" value={a.merges} />
        <Row label="חיובים של ספק מוכר שיהפכו להוצאה" value={a.expensesFromCharges} />
        <Row label="חיובים של העברות שלך שיסומנו" value={a.ignoredCharges} />
        <div style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 6 }}>
          <Row label="יישארו שאלה: חיובים בלי ספק מוכר" value={a.chargesUnknownPayee} />
          <Row label="יישארו שאלה: חיובים עם יותר מהתאמה אחת" value={a.chargesAmbiguous} />
        </div>
        <Muted>שום ספק חדש לא נוצר ושום קבלה לא נמחקת. מה שלא בטוח נשאר שאלה בתיבה.</Muted>
        {result && (
          <p style={{ fontSize: 14, color: 'var(--success)' }}>
            סודר ✓ {result.categoriesFilled} קטגוריות · {result.chargesLinked} חיובים חוברו · {result.merged} כפולות אוחדו · {result.expensesFromCharges} הוצאות מחיובים
            {result.skipped > 0 ? ` · ${result.skipped} דולגו` : ''}
          </p>
        )}
        <ErrorText>{runError}</ErrorText>
        {anything && !confirming && (
          <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 10 }} onClick={() => setConfirming(true)}>
            לסדר עכשיו
          </button>
        )}
        {confirming && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" style={{ ...primaryButtonStyle, flex: 1 }} disabled={running} onClick={() => void run()}>
              {running ? 'מסדר...' : 'כן, לסדר'}
            </button>
            <button type="button" style={secondaryButtonStyle} disabled={running} onClick={() => setConfirming(false)}>
              ביטול
            </button>
          </div>
        )}
      </Card>
    </>
  )
}
