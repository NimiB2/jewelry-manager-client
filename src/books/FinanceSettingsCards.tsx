import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { DragHandle, useDragReorder } from '../settings/useDragReorder'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import {
  createCategory,
  deleteCategory,
  getBooksSettings,
  getCategories,
  getFreshStart,
  applyFreshStart,
  reorderCategories,
  saveBooksSettings,
  syncRiseUp,
  updateCategory,
  uploadStatement,
} from './api'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Bucket, Category } from './types'
import { Card, ErrorText, Muted, Row, shiftMonth, thisMonth, useLoad } from './ui'

// The finance settings: set once, used rarely. They live in Settings ← כספים, not on the daily screen.

export function Bank({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<'BANK' | 'CARD'>('CARD')
  const [month, setMonth] = useState(thisMonth())
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function upload(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    setError(null)
    try {
      const r = await uploadStatement(file, source)
      setMessage(`${r.added} שורות חדשות. ${r.autoMatched} התחברו לבד, ${r.pending} מחכות בתיבה.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההעלאה נכשלה')
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  // From the chosen month up to this one, a month at a time (RiseUp gives one month per call).
  async function sync() {
    setError(null)
    const months: string[] = []
    for (let m = month; m <= thisMonth(); m = shiftMonth(m, 1)) months.push(m)
    let added = 0
    let matched = 0
    let pending = 0
    try {
      for (const [index, m] of months.entries()) {
        setMessage(`מושך מרייזאפ... חודש ${index + 1} מתוך ${months.length}`)
        const r = await syncRiseUp(m)
        added += r.added
        matched += r.autoMatched
        pending += r.pending
      }
      setMessage(`רייזאפ: ${added} תנועות חדשות. ${matched} התחברו לבד, ${pending} מחכות בתיבה.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הסנכרון נכשל')
    }
  }

  return (
    <>
      <Card>
        <Muted>רייזאפ מסתנכרן לבד כל יום. כדי למשוך עבר: בוחרים חודש התחלה, והכל עד היום נמשך. עדיף מקור אחד: רייזאפ, או קבצים מהבנק ומהאשראי, לא שניהם.</Muted>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ ...fieldInputStyle, maxWidth: 170 }} />
          <button type="button" style={secondaryButtonStyle} onClick={() => void sync()}>
            למשוך מהחודש הזה עד היום
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
          <select value={source} onChange={(e) => setSource(e.target.value as 'BANK' | 'CARD')} style={selectStyle}>
            <option value="CARD">כרטיס אשראי</option>
            <option value="BANK">חשבון בנק</option>
          </select>
          <input ref={input} type="file" accept=".csv,.xlsx,.xls" hidden onChange={(e) => void upload(e.target.files)} />
          <button type="button" style={secondaryButtonStyle} onClick={() => input.current?.click()}>
            העלאת קובץ
          </button>
        </div>
        {message && <p style={{ fontSize: 14, color: 'var(--success)' }}>{message}</p>}
        <ErrorText>{error}</ErrorText>
      </Card>
    </>
  )
}

// A clean start: only the expenses with a receipt stay; the bank lines go and come back from one import.
export function FreshStartCard() {
  const { data, error, reload } = useLoad(() => getFreshStart(), [])
  const [confirming, setConfirming] = useState(false)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)

  async function run() {
    setRunning(true)
    setRunError(null)
    try {
      await applyFreshStart()
      setConfirming(false)
      reload()
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Card>
      <ErrorText>{error ?? runError}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <Row label="הוצאות עם קבלה (נשארות)" value={data.expensesKept} strong />
          <Row label="קבלות (כולן נשארות)" value={data.receipts} />
          <Row label="הוצאות בלי קבלה (יימחקו)" value={data.expensesRemoved} />
          <Row label="שורות מהבנק, מהאשראי ומרייזאפ (יימחקו)" value={data.chargesRemoved} />
          <Muted>
            ספקים, קטגוריות, תשלומים קבועים, משיכות משכורת והכנסות לא משתנים. אחרי זה מושכים מרייזאפ מחודש ההתחלה, והחיובים מתחברים לקבלות ולתשלומים
            הקבועים מחדש.
            {data.lastRun ? ` בוצע לאחרונה: ${new Date(data.lastRun).toLocaleDateString('he-IL')}.` : ''}
          </Muted>
          {data.expensesRemoved + data.chargesRemoved > 0 && !confirming && (
            <button type="button" style={{ ...secondaryButtonStyle, width: '100%', marginTop: 10 }} onClick={() => setConfirming(true)}>
              להתחיל נקי
            </button>
          )}
          {confirming && (
            <div style={{ background: 'var(--danger-bg)', borderRadius: 10, padding: 10, marginTop: 10 }}>
              <div style={{ fontSize: 15 }}>
                {data.expensesRemoved} הוצאות בלי קבלה ו-{data.chargesRemoved} שורות בנק יימחקו. אי אפשר לבטל את זה מהמסך.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" style={{ ...primaryButtonStyle, flex: 1, background: 'var(--danger)' }} disabled={running} onClick={() => void run()}>
                  {running ? 'מוחק...' : 'כן, למחוק ולהתחיל נקי'}
                </button>
                <button type="button" style={secondaryButtonStyle} disabled={running} onClick={() => setConfirming(false)}>
                  ביטול
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

export function BooksSettingsCard() {
  const [months, setMonths] = useState(2)
  const [buffer, setBuffer] = useState('0')
  const [percent, setPercent] = useState('8')
  const [rate, setRate] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getBooksSettings().then((s) => {
      setMonths(s.vatReportingMonths)
      setBuffer(String(s.safetyBuffer))
      setPercent(String(s.marketingPercent))
      setRate(s.vatRatePercent)
    })
  }, [])

  async function save() {
    setSaved(false)
    try {
      await saveBooksSettings({ vatReportingMonths: months, safetyBuffer: Number(buffer) || 0, marketingPercent: Math.min(100, Math.max(0, Number(percent) || 0)) })
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <>
      <Card>
        <Row label="שיעור מע״מ" value={rate === null ? '' : `${rate}%`} />
        <Muted>נלקח מהגדרות התמחור.</Muted>
        <label style={{ ...fieldLabelStyle, marginTop: 10 }}>דיווח מע״מ</label>
        <select value={months} onChange={(e) => setMonths(Number(e.target.value))} style={{ ...selectStyle, width: '100%' }}>
          <option value={2}>כל חודשיים</option>
          <option value={1}>כל חודש</option>
        </select>
        <label style={{ ...fieldLabelStyle, marginTop: 10 }}>כרית ביטחון (סכום שתמיד נשאר בחשבון)</label>
        <input inputMode="decimal" value={buffer} onChange={(e) => setBuffer(e.target.value)} style={fieldInputStyle} />
        <label style={{ ...fieldLabelStyle, marginTop: 10 }}>תקציב שיווק מוצע (% מהמכירות הצפויות)</label>
        <input inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} style={fieldInputStyle} />
        <Muted>המכירות הצפויות: אותו חודש בשנה שעברה, או הממוצע של 3 החודשים האחרונים.</Muted>
        <ErrorText>{error}</ErrorText>
        <button type="button" style={{ ...primaryButtonStyle, marginTop: 10 }} onClick={() => void save()}>
          {saved ? 'נשמר ✓' : 'שמירה'}
        </button>
      </Card>
    </>
  )
}

export function Categories({ reloadKey }: { reloadKey: number }) {
  const { data, error, reload } = useLoad(() => getCategories(), [reloadKey])
  const [newName, setNewName] = useState('')
  const [newBucket, setNewBucket] = useState<Bucket>('OPERATIONS')
  const [actionError, setActionError] = useState<string | null>(null)

  async function act(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  return (
    <>
      <Card>
        <Muted>כל קטגוריה שייכת לאחד הסעיפים, וכך המסך יודע להפריד בין עלות הזמנות, ניהול העסק, שיווק, ציוד ורשויות. אפשר לגרור ⠿ כדי לשנות סדר.</Muted>
        <ErrorText>{error ?? actionError}</ErrorText>
        {data &&
          SECTIONS.map((section) => {
            const group = (bucket: Bucket) => (
              <BucketGroup
                key={`${bucket}-${data.map((c) => c.id + c.bucket).join()}`}
                bucket={bucket}
                categories={data.filter((c) => c.bucket === bucket)}
                onReorder={(ids) =>
                  // The order is saved for all of them at once: this group's new order, the others as they were.
                  void act(() => reorderCategories(BUCKETS.flatMap((b) => (b === bucket ? ids : data.filter((c) => c.bucket === b).map((c) => c.id)))))
                }
                onSave={(id, body) => void act(() => updateCategory(id, body))}
                onDelete={(id) => void act(() => deleteCategory(id))}
              />
            )
            if (typeof section === 'string') return group(section)
            return (
              <div key={section.title} style={{ marginTop: 16, border: '1px solid var(--border)', borderRadius: 12, padding: '10px 12px', background: 'var(--canvas)' }}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{section.title}</div>
                <Muted>כולל שני סעיפים: {section.buckets.map((b) => BUCKET_NAMES[b]).join(' ו')}</Muted>
                {section.buckets.map(group)}
              </div>
            )
          })}
        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="קטגוריה חדשה" style={fieldInputStyle} />
          <select value={newBucket} onChange={(e) => setNewBucket(e.target.value as Bucket)} style={selectStyle}>
            {BUCKETS.map((b) => (
              <option key={b} value={b}>
                {BUCKET_NAMES[b]}
              </option>
            ))}
          </select>
          <button
            type="button"
            style={secondaryButtonStyle}
            onClick={() =>
              newName.trim() &&
              void act(async () => {
                await createCategory({ name: newName.trim(), bucket: newBucket, isVatPayment: false })
                setNewName('')
              })
            }
          >
            הוספה
          </button>
        </div>
      </Card>
    </>
  )
}

// How the sections are shown. "הוצאות שוטפות" only gathers two sections on screen; it is not a section of its own.
const SECTIONS: (Bucket | { title: string; buckets: Bucket[] })[] = [
  'ORDER_COSTS',
  { title: 'הוצאות שוטפות', buckets: ['OPERATIONS', 'AUTHORITIES'] },
  'MARKETING',
  'EQUIPMENT',
]

type CategoryBody = { name: string; bucket: Bucket; isVatPayment: boolean }

// One of the four sections, its categories in her order. Dragging a row saves the new order when she lets go.
function BucketGroup({
  bucket,
  categories,
  onReorder,
  onSave,
  onDelete,
}: {
  bucket: Bucket
  categories: Category[]
  onReorder: (ids: string[]) => void
  onSave: (id: string, body: CategoryBody) => void
  onDelete: (id: string) => void
}) {
  const [items, setItems] = useState(categories)
  const latest = useRef(items)
  latest.current = items
  const reorder = useDragReorder(setItems)

  function handle(index: number) {
    const props = reorder.handleProps(index)
    return {
      ...props,
      onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
        props.onPointerUp(e)
        const ids = latest.current.map((c) => c.id)
        if (ids.join() !== categories.map((c) => c.id).join()) onReorder(ids)
      },
    }
  }

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{BUCKET_NAMES[bucket]}</div>
      {items.length === 0 && <Muted>אין קטגוריות</Muted>}
      {items.map((c, index) => (
        <div key={c.id} ref={reorder.rowRef(index)} style={{ ...reorder.rowStyle(index), display: 'flex', alignItems: 'center' }}>
          {items.length > 1 && <DragHandle {...handle(index)} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <CategoryRow category={c} onSave={(body) => onSave(c.id, body)} onDelete={() => onDelete(c.id)} />
          </div>
        </div>
      ))}
    </div>
  )
}

function CategoryRow({ category, onSave, onDelete }: { category: Category; onSave: (b: CategoryBody) => void; onDelete: () => void }) {
  const [name, setName] = useState(category.name)
  const [bucket, setBucket] = useState(category.bucket)
  const changed = name.trim() !== category.name || bucket !== category.bucket

  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
      <input value={name} onChange={(e) => setName(e.target.value)} style={{ ...fieldInputStyle, minHeight: 38 }} />
      <select value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)} style={{ ...selectStyle, minHeight: 38 }} disabled={category.isVatPayment}>
        {BUCKETS.map((b) => (
          <option key={b} value={b}>
            {BUCKET_NAMES[b]}
          </option>
        ))}
      </select>
      {changed ? (
        <button type="button" style={linkButtonStyle} onClick={() => onSave({ name: name.trim(), bucket, isVatPayment: category.isVatPayment })}>
          שמירה
        </button>
      ) : (
        <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 48 }}>{category.isVatPayment ? 'מע״מ' : `${category.expenseCount}`}</span>
      )}
      {!category.isVatPayment && category.expenseCount === 0 && (
        <button type="button" style={{ ...linkButtonStyle, color: 'var(--danger)' }} onClick={onDelete} aria-label={`מחיקת ${category.name}`}>
          ✕
        </button>
      )}
    </div>
  )
}

