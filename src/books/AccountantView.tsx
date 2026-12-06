import { useEffect, useRef, useState } from 'react'
import { monthName } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { chipStyle, selectStyle } from '../finances/styles'
import { navigate } from '../shell/useRoute'
import {
  createCategory,
  deleteCategory,
  downloadFile,
  getBooksSettings,
  getCategories,
  getVatPeriods,
  saveBooksSettings,
  syncRiseUp,
  updateCategory,
  uploadStatement,
} from './api'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Bucket, Category } from './types'
import { Card, ErrorText, Muted, Row, SectionTitle, thisMonth, useLoad } from './ui'

// What goes to the accountant, the VAT of each period, the bank and card files, and the settings of the books.
export function AccountantView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const periods = useLoad(() => getVatPeriods(year), [year, reloadKey])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function download(from: string, to: string, key: string) {
    setBusy(key)
    setError(null)
    try {
      await downloadFile(`/books/export?from=${from}&to=${to}`, `ספרים_${from}_${to}.zip`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההורדה נכשלה')
    } finally {
      setBusy(null)
    }
  }

  const label = (from: string, to: string) => {
    const a = Number(from.slice(5, 7))
    const b = Number(to.slice(5, 7))
    return a === b ? monthName(a) : `${monthName(a)}–${monthName(b)}`
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {[year - 1, year, year + 1].map((y) => (
          <button key={y} type="button" style={chipStyle(y === year)} onClick={() => setYear(y)}>
            {y}
          </button>
        ))}
      </div>
      <ErrorText>{error ?? periods.error}</ErrorText>

      <Card>
        <Row label={`חבילה שנתית ${year}`} value="" strong />
        <Muted>כל הקבלות, גיליון הוצאות עם מע״מ, מכירות, תקבולים, מה חסר וסיכום. נפתח באקסל.</Muted>
        <div style={{ marginTop: 8 }}>
          <button type="button" style={primaryButtonStyle} disabled={busy !== null} onClick={() => void download(`${year}-01-01`, `${year}-12-31`, 'year')}>
            {busy === 'year' ? 'מכין...' : 'הורדה'}
          </button>
        </div>
      </Card>

      <SectionTitle>דוחות מע״מ (הערכה)</SectionTitle>
      {periods.data?.map((p) => (
        <Card key={p.period}>
          <Row label={<strong>{label(p.from, p.to)}</strong>} value={p.isOpen ? <Muted>תקופה פתוחה</Muted> : ''} />
          <Row label="מע״מ על מכירות" value={formatMoney(p.vatOnSales)} />
          <Row label="מע״מ על הוצאות" value={formatMoney(-p.vatOnPurchases)} />
          <Row label="לתשלום" value={formatMoney(p.owed)} />
          <Row label="שולם" value={formatMoney(p.paid)} />
          <Row label="נשאר" value={formatMoney(p.balance)} strong />
          {p.expensesWithUnknownVat > 0 && <Muted>{p.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע. כדאי להשלים קבלות לפני הדיווח.</Muted>}
          <div style={{ marginTop: 8 }}>
            <button type="button" style={secondaryButtonStyle} disabled={busy !== null} onClick={() => void download(p.from, p.to, p.period)}>
              {busy === p.period ? 'מכין...' : 'חבילה לרואה החשבון'}
            </button>
          </div>
        </Card>
      ))}
      <Muted>תשלום מע״מ נרשם כהוצאה בקטגוריית "תשלום מע״מ", והוא נסגר מול התקופה שלו.</Muted>

      <Bank onDone={onChanged} />
      <BooksSettingsCard />
      <Categories reloadKey={reloadKey} />

      <div style={{ marginTop: 20 }}>
        <button type="button" style={linkButtonStyle} onClick={() => navigate('/finances/check')}>
          בדיקת המעבר לספרים החדשים
        </button>
      </div>
    </div>
  )
}

function Bank({ onDone }: { onDone: () => void }) {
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
      <SectionTitle>בנק ואשראי</SectionTitle>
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

function BooksSettingsCard() {
  const [months, setMonths] = useState(2)
  const [buffer, setBuffer] = useState('0')
  const [rate, setRate] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getBooksSettings().then((s) => {
      setMonths(s.vatReportingMonths)
      setBuffer(String(s.safetyBuffer))
      setRate(s.vatRatePercent)
    })
  }, [])

  async function save() {
    setSaved(false)
    try {
      await saveBooksSettings({ vatReportingMonths: months, safetyBuffer: Number(buffer) || 0 })
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <>
      <SectionTitle>הגדרות</SectionTitle>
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
        <ErrorText>{error}</ErrorText>
        <button type="button" style={{ ...primaryButtonStyle, marginTop: 10 }} onClick={() => void save()}>
          {saved ? 'נשמר ✓' : 'שמירה'}
        </button>
      </Card>
    </>
  )
}

function Categories({ reloadKey }: { reloadKey: number }) {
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
      <SectionTitle>קטגוריות</SectionTitle>
      <Card>
        <Muted>כל קטגוריה שייכת לאחד מארבעת הסעיפים, וכך המסך יודע להפריד בין עלות הזמנות, ניהול העסק, שיווק ורשויות.</Muted>
        <ErrorText>{error ?? actionError}</ErrorText>
        {data?.map((c) => (
          <CategoryRow key={c.id} category={c} onSave={(body) => void act(() => updateCategory(c.id, body))} onDelete={() => void act(() => deleteCategory(c.id))} />
        ))}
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

function CategoryRow({ category, onSave, onDelete }: { category: Category; onSave: (b: { name: string; bucket: Bucket; isVatPayment: boolean }) => void; onDelete: () => void }) {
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

