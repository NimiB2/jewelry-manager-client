import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { DragHandle, useDragReorder } from '../settings/useDragReorder'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import {
  createCategory,
  deleteCategory,
  getBooksSettings,
  getCategories,
  reorderCategories,
  saveBooksSettings,
  syncRiseUp,
  updateCategory,
  uploadStatement,
} from './api'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Bucket, Category } from './types'
import { Card, ErrorText, Muted, Row, thisMonth, useLoad } from './ui'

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

  async function sync() {
    setError(null)
    try {
      const r = await syncRiseUp(month)
      setMessage(`רייזאפ: ${r.added} תנועות חדשות. ${r.autoMatched} התחברו לבד, ${r.pending} מחכות בתיבה.`)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הסנכרון נכשל')
    }
  }

  return (
    <>
      <Card>
        <Muted>רייזאפ מסתנכרן לבד כל יום. אפשר גם למשוך חודש עכשיו, או להעלות קובץ מהבנק.</Muted>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ ...fieldInputStyle, maxWidth: 170 }} />
          <button type="button" style={secondaryButtonStyle} onClick={() => void sync()}>
            משיכה מרייזאפ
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

