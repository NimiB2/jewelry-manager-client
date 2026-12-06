import { useEffect, useRef, useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import { navigate } from '../shell/useRoute'
import {
  addPayment,
  chargeAsDraw,
  chargeAsExpense,
  completeDocument,
  confirmSupplier,
  dismissDocument,
  getCategories,
  getExpense,
  getInbox,
  getSuppliers,
  ignoreCharge,
  ignoreOlder,
  linkChargeTo,
  markRecurringPaid,
  mergeInto,
  mergeSuppliers,
  notDuplicate,
  openDocument,
  setBudget,
  uploadReceiptTo,
} from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { SupplierPicker } from './SupplierPicker'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, Expense, InboxItem, Supplier } from './types'
import { Card, ErrorText, Muted, Sheet, useLoad } from './ui'

// The one place she decides. Everything the system could settle by itself is not here.
export function InboxView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const { data, error, reload } = useLoad(() => getInbox(), [reloadKey])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [charge, setCharge] = useState<InboxItem | null>(null)
  const [receipt, setReceipt] = useState<InboxItem | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    void getSuppliers().then(setSuppliers)
    void getCategories().then(setCategories)
  }, [reloadKey])

  function done() {
    reload()
    onChanged()
    void getSuppliers().then(setSuppliers)
  }

  async function act(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      done()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  const openExpense = (id: string) => void getExpense(id).then(setEditing)

  return (
    <div>
      <ErrorText>{error}</ErrorText>
      <ErrorText>{actionError}</ErrorText>
      {data && data.items.length === 0 && (
        <Card style={{ textAlign: 'center', padding: 24 }}>
          <div style={{ fontSize: 28 }}>✓</div>
          <div style={{ fontWeight: 700 }}>הכל מסודר</div>
          <Muted>אין כרגע שום דבר שמחכה להחלטה.</Muted>
        </Card>
      )}
      {data?.items.map((item) => (
        <Card key={item.key}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{item.title}</div>
              <Muted>
                {item.detail}
                {item.date ? ` · ${formatOrderDate(item.date)}` : ''}
              </Muted>
            </div>
            {item.amount !== null && <div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(item.amount)}</div>}
          </div>
          <div style={actionsStyle}>
            <Actions
              item={item}
              suppliers={suppliers}
              act={act}
              openExpense={openExpense}
              onCharge={() => setCharge(item)}
              onReceipt={() => setReceipt(item)}
            />
          </div>
        </Card>
      ))}

      {editing && (
        <ExpenseEditor
          expense={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            done()
          }}
        />
      )}
      {charge && (
        <ChargeSheet
          item={charge}
          suppliers={suppliers}
          categories={categories}
          onClose={() => setCharge(null)}
          onSaved={() => {
            setCharge(null)
            done()
          }}
        />
      )}
      {receipt && (
        <ReceiptDetailsSheet
          item={receipt}
          suppliers={suppliers}
          categories={categories}
          onClose={() => setReceipt(null)}
          onSaved={() => {
            setReceipt(null)
            done()
          }}
        />
      )}
    </div>
  )
}

type ActionsProps = {
  item: InboxItem
  suppliers: Supplier[]
  act: (action: () => Promise<unknown>) => Promise<void>
  openExpense: (id: string) => void
  onCharge: () => void
  onReceipt: () => void
}

function Actions({ item, suppliers, act, openExpense, onCharge, onReceipt }: ActionsProps) {
  const [always, setAlways] = useState(false)
  const [target, setTarget] = useState('')
  const [budget, setBudgetValue] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  switch (item.kind) {
    case 'CHARGE':
      return (
        <>
          {item.candidates?.map((c) => (
            <button key={c.id} type="button" style={secondaryButtonStyle} onClick={() => void act(() => linkChargeTo(item.lineId!, c.id))}>
              זו {c.supplierName ?? c.description} ({formatOrderDate(c.date)})
            </button>
          ))}
          <button type="button" style={primaryButtonStyle} onClick={onCharge}>
            מה זה?
          </button>
          <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => chargeAsDraw(item.lineId!))}>
            משיכת משכורת
          </button>
          <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => ignoreCharge(item.lineId!, always))}>
            לא הוצאה
          </button>
          <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> תמיד לגורם הזה
          </label>
        </>
      )
    case 'OLDER_CHARGES':
      return (
        <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => ignoreOlder(item.date!))}>
          לסמן את כולם כלא רלוונטיים
        </button>
      )
    case 'RECEIPT_NEEDS_DETAILS':
      return (
        <>
          <button type="button" style={secondaryButtonStyle} onClick={() => void openDocument(item.documentId!)}>
            צפייה
          </button>
          <button type="button" style={primaryButtonStyle} onClick={onReceipt}>
            השלמת פרטים
          </button>
          <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => dismissDocument(item.documentId!))}>
            לא צריך
          </button>
        </>
      )
    case 'MISSING_RECEIPT':
      return (
        <>
          <input
            ref={fileInput}
            type="file"
            accept="image/*,application/pdf"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void act(() => uploadReceiptTo(item.expenseId!, file))
            }}
          />
          <button type="button" style={primaryButtonStyle} onClick={() => fileInput.current?.click()}>
            צירוף קבלה
          </button>
          <button type="button" style={secondaryButtonStyle} onClick={() => openExpense(item.expenseId!)}>
            פתיחה
          </button>
        </>
      )
    case 'AWAITING_CHARGE':
      return (
        <button type="button" style={secondaryButtonStyle} onClick={() => openExpense(item.expenseId!)}>
          פתיחה (אפשר לסמן ששולם במזומן)
        </button>
      )
    case 'NEW_SUPPLIER':
      return (
        <>
          <button type="button" style={primaryButtonStyle} onClick={() => void act(() => confirmSupplier(item.supplierId!))}>
            ספק חדש, לאשר
          </button>
          <select value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...selectStyle, minWidth: 160 }} aria-label="איחוד עם ספק קיים">
            <option value="">זה ספק קיים...</option>
            {suppliers
              .filter((s) => s.id !== item.supplierId && !s.isProvisional)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
          {target && (
            <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => mergeSuppliers(target, [item.supplierId!]))}>
              לאחד
            </button>
          )}
        </>
      )
    case 'POSSIBLE_DUPLICATE': {
      const other = item.candidates?.[0]
      return (
        <>
          {other && (
            <Muted style={{ width: '100%' }}>
              דומה ל: {other.supplierName ?? other.description} · {formatMoney(other.amount)} · {formatOrderDate(other.date)}
            </Muted>
          )}
          {other && (
            <button type="button" style={primaryButtonStyle} onClick={() => void act(() => mergeInto(item.expenseId!, other.id))}>
              אותה הוצאה, לאחד
            </button>
          )}
          <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => notDuplicate(item.expenseId!))}>
            הוצאות שונות
          </button>
        </>
      )
    }
    case 'RECURRING_MISSING':
      return (
        <>
          <button type="button" style={primaryButtonStyle} onClick={() => void act(() => markRecurringPaid(item.chargeId!, item.date!, null))}>
            שולם
          </button>
          <button type="button" style={secondaryButtonStyle} onClick={() => navigate('/finances/recurring')}>
            לקבועות
          </button>
        </>
      )
    case 'MARKETING_BUDGET':
      return (
        <>
          <input inputMode="decimal" value={budget} onChange={(e) => setBudgetValue(e.target.value)} placeholder="סכום" style={{ ...fieldInputStyle, maxWidth: 140 }} />
          <button type="button" style={primaryButtonStyle} onClick={() => Number(budget) >= 0 && budget !== '' && void act(() => setBudget(item.period!, Number(budget)))}>
            שמירה
          </button>
        </>
      )
    case 'VAT_PERIOD_DUE':
      return (
        <button type="button" style={secondaryButtonStyle} onClick={() => navigate('/finances/accountant')}>
          לדוח המע״מ
        </button>
      )
    case 'DELETED_ORDER_WITH_PAYMENT':
      return (
        <>
          <button
            type="button"
            style={primaryButtonStyle}
            onClick={() => void act(() => addPayment(item.orderId!, { date: todayIso(), amount: item.amount!, kind: 'REFUND', method: 'OTHER', note: 'החזר על הזמנה שנמחקה' }))}
          >
            הכסף הוחזר ללקוחה
          </button>
        </>
      )
    default:
      return null
  }
}

function CategorySelect({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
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
  )
}

// "What is this charge?": a supplier (picked or new), a category, and whether it ever has a receipt.
function ChargeSheet({ item, suppliers, categories, onClose, onSaved }: { item: InboxItem; suppliers: Supplier[]; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [supplier, setSupplier] = useState<{ supplierId: string | null; name: string }>({ supplierId: null, name: item.title })
  const [categoryId, setCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [noReceipt, setNoReceipt] = useState(false)
  const [always, setAlways] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const chosen = suppliers.find((s) => s.id === supplier.supplierId)
    if (chosen?.defaultCategoryId && !categoryId) setCategoryId(chosen.defaultCategoryId)
  }, [supplier, suppliers, categoryId])

  async function save() {
    try {
      await chargeAsExpense(item.lineId!, {
        supplierId: supplier.supplierId,
        supplierName: supplier.supplierId ? null : supplier.name.trim() || null,
        categoryId: categoryId || null,
        description: description.trim() || null,
        noReceiptNeeded: noReceipt,
        supplierNeedsNoReceipt: always,
        orderId: null,
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title={`${item.title} · ${formatMoney(item.amount ?? 0)}`} onClose={onClose}>
      <label style={fieldLabelStyle}>ספק</label>
      <SupplierPicker suppliers={suppliers} supplierId={supplier.supplierId} name={supplier.name} onChange={setSupplier} />
      <Muted>השם בבנק יישמר לספק, והחיוב הבא שלו יזוהה לבד.</Muted>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>קטגוריה</label>
      <CategorySelect categories={categories} value={categoryId} onChange={setCategoryId} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>מה זה (לא חובה)</label>
      <input value={description} onChange={(e) => setDescription(e.target.value)} style={fieldInputStyle} />
      <label style={{ display: 'flex', gap: 8, marginTop: 10, fontSize: 14 }}>
        <input type="checkbox" checked={noReceipt} onChange={(e) => setNoReceipt(e.target.checked)} /> אין קבלה לחיוב הזה
      </label>
      <label style={{ display: 'flex', gap: 8, marginTop: 6, fontSize: 14 }}>
        <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> לספק הזה אף פעם אין קבלה (עמלות, מיסים)
      </label>
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה כהוצאה
      </button>
      <button type="button" style={{ ...linkButtonStyle, marginTop: 8 }} onClick={onClose}>
        ביטול
      </button>
    </Sheet>
  )
}

// A receipt the reader could not read: she types what is on it, and it becomes an expense.
function ReceiptDetailsSheet({ item, suppliers, categories, onClose, onSaved }: { item: InboxItem; suppliers: Supplier[]; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(item.date ?? todayIso())
  const [amount, setAmount] = useState(item.amount ? String(item.amount) : '')
  const [vat, setVat] = useState('')
  const [supplier, setSupplier] = useState<{ supplierId: string | null; name: string }>({ supplierId: null, name: item.title.includes('.') ? '' : item.title })
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const value = Number(amount)
    if (!(value > 0)) return setError('צריך סכום')
    try {
      await completeDocument(item.documentId!, {
        date,
        amount: value,
        description: null,
        vatAmount: vat === '' ? null : Number(vat),
        supplierId: supplier.supplierId,
        supplierName: supplier.supplierId ? null : supplier.name.trim() || null,
        categoryId: categoryId || null,
        orderId: null,
        notes: null,
        noReceiptNeeded: false,
        paidOutsideBank: false,
        vatPeriod: null,
        expectedChargeId: null,
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title="פרטי הקבלה" onClose={onClose}>
      <button type="button" style={linkButtonStyle} onClick={() => void openDocument(item.documentId!)}>
        לצפייה בקבלה
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
        <div>
          <label style={fieldLabelStyle}>תאריך</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
        </div>
        <div>
          <label style={fieldLabelStyle}>סכום כולל מע״מ</label>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
        </div>
      </div>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>מע״מ (כמו בקבלה)</label>
      <input inputMode="decimal" value={vat} onChange={(e) => setVat(e.target.value)} style={fieldInputStyle} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>ספק</label>
      <SupplierPicker suppliers={suppliers} supplierId={supplier.supplierId} name={supplier.name} onChange={setSupplier} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>קטגוריה</label>
      <CategorySelect categories={categories} value={categoryId} onChange={setCategoryId} />
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
    </Sheet>
  )
}

const actionsStyle: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }
