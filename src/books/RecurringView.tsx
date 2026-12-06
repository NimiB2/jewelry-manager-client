import { useEffect, useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import { createRecurring, deleteRecurring, getCategories, getRecurring, getSuppliers, updateRecurring } from './api'
import type { SaveRecurring } from './api'
import { SupplierPicker } from './SupplierPicker'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, RecurringCharge, Supplier } from './types'
import { Card, ErrorText, Muted, Sheet, useLoad } from './ui'

const every: Record<number, string> = { 1: 'כל חודש', 2: 'כל חודשיים', 3: 'כל רבעון', 6: 'כל חצי שנה', 12: 'פעם בשנה' }

// Charges that come back by themselves. They are only expected: the real charge from the bank becomes the
// expense of its month, so nothing is counted twice.
export function RecurringView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const { data, error, reload } = useLoad(() => getRecurring(), [reloadKey])
  const [editing, setEditing] = useState<RecurringCharge | 'new' | null>(null)

  return (
    <div>
      <Muted>
        הוצאה קבועה היא צפי בלבד. כשהחיוב מגיע מהבנק הוא הופך להוצאה של אותו חודש. אם לא הגיע, הוא מופיע בתיבה. מקדמות מס וביטוח לאומי מגדירים כאן.
      </Muted>
      <div style={{ margin: '10px 0' }}>
        <button type="button" style={secondaryButtonStyle} onClick={() => setEditing('new')}>
          + הוצאה קבועה
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
      {data?.map((c) => (
        <Card key={c.id} onClick={() => setEditing(c)} style={{ opacity: c.isActive ? 1 : 0.55 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{c.description}</div>
              <Muted>
                {every[c.everyMonths] ?? `כל ${c.everyMonths} חודשים`} · ב-{c.dayOfMonth} לחודש
                {c.supplierName ? ` · ${c.supplierName}` : ''}
                {c.nextDue ? ` · הבא: ${formatOrderDate(c.nextDue)}` : ''}
                {!c.isActive ? ' · מושהה' : ''}
              </Muted>
            </div>
            <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(c.amount)}</div>
          </div>
        </Card>
      ))}
      {editing && (
        <RecurringSheet
          charge={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function RecurringSheet({ charge, onClose, onSaved }: { charge: RecurringCharge | null; onClose: () => void; onSaved: () => void }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [description, setDescription] = useState(charge?.description ?? '')
  const [amount, setAmount] = useState(charge ? String(charge.amount) : '')
  const [everyMonths, setEveryMonths] = useState(charge?.everyMonths ?? 1)
  const [day, setDay] = useState(String(charge?.dayOfMonth ?? new Date().getDate()))
  const [start, setStart] = useState((charge?.startDate ?? todayIso()).slice(0, 7))
  const [supplier, setSupplier] = useState({ supplierId: charge?.supplierId ?? null, name: charge?.supplierName ?? '' })
  const [categoryId, setCategoryId] = useState(charge?.categoryId ?? '')
  const [noReceipt, setNoReceipt] = useState(charge?.noReceiptNeeded ?? false)
  const [outside, setOutside] = useState(charge?.paidOutsideBank ?? false)
  const [active, setActive] = useState(charge?.isActive ?? true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getSuppliers().then(setSuppliers)
    void getCategories().then(setCategories)
  }, [])

  async function save() {
    const value = Number(amount)
    if (!description.trim() || !(value > 0)) return setError('צריך תיאור וסכום')
    const body: SaveRecurring = {
      description: description.trim(),
      amount: value,
      everyMonths,
      dayOfMonth: Math.min(31, Math.max(1, Number(day) || 1)),
      startDate: `${start}-01`,
      supplierId: supplier.supplierId,
      supplierName: supplier.supplierId ? null : supplier.name.trim() || null,
      categoryId: categoryId || null,
      tolerancePercent: 10,
      noReceiptNeeded: noReceipt,
      paidOutsideBank: outside,
      isActive: active,
    }
    try {
      if (charge) await updateRecurring(charge.id, body)
      else await createRecurring(body)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title={charge ? 'הוצאה קבועה' : 'הוצאה קבועה חדשה'} onClose={onClose}>
      <label style={fieldLabelStyle}>תיאור</label>
      <input value={description} onChange={(e) => setDescription(e.target.value)} style={fieldInputStyle} placeholder="למשל: מקדמת מס הכנסה" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
        <div>
          <label style={fieldLabelStyle}>סכום משוער</label>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
        </div>
        <div>
          <label style={fieldLabelStyle}>יום בחודש</label>
          <input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} style={fieldInputStyle} />
        </div>
        <div>
          <label style={fieldLabelStyle}>תדירות</label>
          <select value={everyMonths} onChange={(e) => setEveryMonths(Number(e.target.value))} style={{ ...selectStyle, width: '100%' }}>
            {Object.entries(every).map(([n, label]) => (
              <option key={n} value={n}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={fieldLabelStyle}>מחודש</label>
          <input type="month" value={start} onChange={(e) => setStart(e.target.value)} style={fieldInputStyle} />
        </div>
      </div>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>ספק (השם שמופיע בבנק עוזר לזהות את החיוב)</label>
      <SupplierPicker suppliers={suppliers} supplierId={supplier.supplierId} name={supplier.name} onChange={setSupplier} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>קטגוריה</label>
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
        <option value="">בלי קטגוריה</option>
        {BUCKETS.map((b) => (
          <optgroup key={b} label={BUCKET_NAMES[b]}>
            {categories
              .filter((c) => c.bucket === b)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <label style={checkStyle}>
        <input type="checkbox" checked={noReceipt} onChange={(e) => setNoReceipt(e.target.checked)} /> אין לה קבלה (מיסים, ביטוח לאומי, עמלות)
      </label>
      <label style={checkStyle}>
        <input type="checkbox" checked={outside} onChange={(e) => setOutside(e.target.checked)} /> לא עוברת בחשבון המחובר (אסמן ששולמה)
      </label>
      <label style={checkStyle}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> פעילה
      </label>
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
      {charge && (
        <button
          type="button"
          style={{ ...linkButtonStyle, color: 'var(--danger)', marginTop: 10 }}
          onClick={() => void deleteRecurring(charge.id).then(onSaved).catch((e) => setError(e.message))}
        >
          מחיקה (ההוצאות שכבר נרשמו נשארות)
        </button>
      )}
    </Sheet>
  )
}

const checkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 14 }
