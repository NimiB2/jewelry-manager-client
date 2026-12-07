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
  chargesAsExpenses,
  completeDocument,
  createExpense,
  confirmSupplier,
  dismissDocument,
  getCategories,
  getExpense,
  getInbox,
  getSuppliers,
  ignoreCharge,
  ignoreCharges,
  ignoreOlder,
  linkChargeTo,
  markRecurringPaid,
  mergeInto,
  mergeSuppliers,
  noReceipt,
  notBusiness,
  notDuplicate,
  openDocument,
  setBudget,
  uploadReceiptTo,
} from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { SupplierPicker } from './SupplierPicker'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, Expense, InboxItem, Supplier } from './types'
import { ErrorText, Muted, Sheet, useLoad } from './ui'

// What only she can decide, one question at a time, in plain words. With nothing to ask, it is not shown at all.
export function Questions({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const { data, reload } = useLoad(() => getInbox(), [reloadKey])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [charge, setCharge] = useState<InboxItem | null>(null)
  const [receipt, setReceipt] = useState<InboxItem | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getSuppliers().then(setSuppliers)
    void getCategories().then(setCategories)
  }, [reloadKey])

  function done() {
    setError(null)
    reload()
    onChanged()
    void getSuppliers().then(setSuppliers)
  }

  async function act(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
      done()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'זה לא הצליח, אפשר לנסות שוב')
    }
  }

  if (!data || data.items.length === 0) return null

  // Skipped questions go to the end of the line, so the next one shows.
  const ordered = [...data.items.filter((i) => !skipped.includes(i.key)), ...data.items.filter((i) => skipped.includes(i.key))]
  const item = ordered[0]
  const rest = ordered.length - 1

  return (
    <div style={boxStyle}>
      <div style={{ color: 'var(--warning)', fontWeight: 600, marginBottom: 8 }}>{ordered.length === 1 ? 'שאלה אחת קטנה' : 'כמה שאלות קטנות'}</div>
      <div style={questionStyle}>
        <Question
          key={item.key}
          item={item}
          suppliers={suppliers}
          categories={categories}
          act={act}
          openExpense={(id) => void getExpense(id).then(setEditing)}
          onCharge={() => setCharge(item)}
          onReceipt={() => setReceipt(item)}
        />
        <ErrorText>{error}</ErrorText>
        {ordered.length > 1 && (
          <button type="button" style={{ ...linkButtonStyle, marginTop: 6 }} onClick={() => setSkipped((s) => [...s.filter((k) => k !== item.key), item.key])}>
            אחר כך
          </button>
        )}
      </div>
      {rest > 0 && <div style={{ fontSize: 13, color: 'var(--warning)', marginTop: 8, textAlign: 'center' }}>ועוד {rest} אחרי זו</div>}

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

type QuestionProps = {
  item: InboxItem
  suppliers: Supplier[]
  categories: Category[]
  act: (action: () => Promise<unknown>) => Promise<void>
  openExpense: (id: string) => void
  onCharge: () => void
  onReceipt: () => void
}

const money = (n: number | null) => formatMoney(n ?? 0)

function Question({ item, suppliers, categories, act, openExpense, onCharge, onReceipt }: QuestionProps) {
  const [always, setAlways] = useState(false)
  const [vatPaid, setVatPaid] = useState<{ date: string; amount: string } | null>(null)
  const [target, setTarget] = useState('')
  const [budget, setBudgetValue] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const date = item.date ? formatOrderDate(item.date) : ''

  switch (item.kind) {
    case 'CHARGE':
      return (
        <>
          <Ask text={`ראיתי חיוב של ${money(item.amount)} מ"${item.title}"`} sub={`${date} · מה זה היה?`} />
          {item.candidates?.map((c) => (
            <Choice key={c.id} primary hint="מחבר את החיוב להוצאה שכבר רשומה" onClick={() => void act(() => linkChargeTo(item.lineId!, c.id))}>
              {c.supplierName ?? c.description} · {money(c.amount)} · {formatOrderDate(c.date)}
              {c.documents.length > 0 ? ' · יש קבלה' : ''}
            </Choice>
          ))}
          <Choice primary={!item.candidates?.length} hint="קנית משהו לעסק: בוחרים ספק וקטגוריה" onClick={onCharge}>
            הוצאה של העסק
          </Choice>
          <Choice hint="העברת לעצמך כסף מהעסק" onClick={() => void act(() => chargeAsDraw(item.lineId!))}>
            משכורת שמשכתי
          </Choice>
          <Choice hint="משהו פרטי, או העברה בין חשבונות" onClick={() => void act(() => ignoreCharge(item.lineId!, always))}>
            לא קשור להוצאות
          </Choice>
          <label style={checkStyle}>
            <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> "לא קשור" גם לחיובים הבאים בשם הזה
          </label>
        </>
      )
    case 'CHARGE_GROUP':
      return (
        <>
          <Ask text={`${item.lineIds?.length ?? 0} חיובים מ"${item.title}"`} sub={`${item.detail ?? ''} · ביחד ${money(item.amount)}`} />
          <Choice primary hint="כולם הוצאות של העסק: בוחרים פעם אחת ספק וקטגוריה" onClick={onCharge}>
            הוצאות של העסק
          </Choice>
          <Choice hint="כולם פרטיים או לא קשורים לעסק" onClick={() => void act(() => ignoreCharges(item.lineIds!, always))}>
            לא קשור להוצאות
          </Choice>
          <label style={checkStyle}>
            <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> "לא קשור" גם לחיובים הבאים בשם הזה
          </label>
        </>
      )
    case 'OLDER_CHARGES':
      return (
        <>
          <Ask text={item.title} sub="מלפני שהתחלנו לסדר את הספרים." />
          <Choice primary onClick={() => void act(() => ignoreOlder(item.date!))}>
            לא צריך אותם, לסמן את כולם
          </Choice>
        </>
      )
    case 'RECEIPT_NEEDS_DETAILS':
      return (
        <>
          <Ask text="לא הצלחתי לקרוא קבלה" sub="אפשר להסתכל עליה ולכתוב את הסכום." />
          <Choice primary onClick={onReceipt}>
            להשלים את הפרטים
          </Choice>
          <Choice onClick={() => void openDocument(item.documentId!)}>להסתכל על הקבלה</Choice>
          <Choice onClick={() => void act(() => dismissDocument(item.documentId!))}>לא צריך אותה</Choice>
        </>
      )
    case 'MISSING_RECEIPT':
      return (
        <>
          <Ask text={`חסרה קבלה ל"${item.title}"`} sub={`${money(item.amount)} · ${date}`} />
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
          <Choice primary hint="יש לך קבלה: מצלמים או בוחרים קובץ" onClick={() => fileInput.current?.click()}>
            לצלם או לצרף קבלה
          </Choice>
          <Choice hint="הוצאה של העסק שאין עליה קבלה (ביטוח, עמלה, מס)" onClick={() => void act(() => noReceipt(item.expenseId!, always))}>
            אין לזה קבלה
          </Choice>
          <Choice hint="משהו פרטי שירד מהחשבון: יוצא מההוצאות" onClick={() => void act(() => notBusiness(item.expenseId!, always))}>
            זה לא של העסק
          </Choice>
          <label style={checkStyle}>
            <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> התשובה נכונה גם לחיובים הבאים של הספק הזה
          </label>
        </>
      )
    case 'AWAITING_CHARGE':
      return (
        <>
          <Ask text={`התשלום ל"${item.title}" עוד לא הופיע בבנק`} sub={`${money(item.amount)} · ${date}`} />
          <Choice primary onClick={() => openExpense(item.expenseId!)}>
            שילמתי במזומן או בדרך אחרת
          </Choice>
        </>
      )
    case 'NEW_SUPPLIER':
      return (
        <>
          <Ask text={`ספק חדש: "${item.title}"`} sub="הוא חדש, או שהוא ספק שכבר יש לך?" />
          <Choice primary onClick={() => void act(() => confirmSupplier(item.supplierId!))}>
            ספק חדש
          </Choice>
          <select value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...selectStyle, width: '100%', marginTop: 6 }} aria-label="ספק קיים">
            <option value="">זה ספק שכבר יש לי...</option>
            {suppliers
              .filter((s) => s.id !== item.supplierId && !s.isProvisional)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
          {target && (
            <Choice onClick={() => void act(() => mergeSuppliers(target, [item.supplierId!]))}>לחבר אליו</Choice>
          )}
        </>
      )
    case 'POSSIBLE_DUPLICATE': {
      const other = item.candidates?.[0]
      return (
        <>
          <Ask text="נראה שאותה הוצאה נרשמה פעמיים" sub={`${item.title} · ${money(item.amount)}${other ? ` · וגם ${formatOrderDate(other.date)}` : ''}`} />
          {other && (
            <Choice primary onClick={() => void act(() => mergeInto(item.expenseId!, other.id))}>
              נכון, להשאיר אחת
            </Choice>
          )}
          <Choice onClick={() => void act(() => notDuplicate(item.expenseId!))}>אלה שתי הוצאות שונות</Choice>
        </>
      )
    }
    case 'RECURRING_MISSING':
      return (
        <>
          <Ask text={`"${item.title}" לא הגיע`} sub={`בדרך כלל ${money(item.amount)} ב-${date}`} />
          <Choice primary onClick={() => void act(() => markRecurringPaid(item.chargeId!, item.date!, null))}>
            שילמתי
          </Choice>
        </>
      )
    case 'MARKETING_BUDGET':
      return (
        <>
          <Ask text="כמה תרצי להוציא על שיווק החודש?" sub="אכתוב לך כמה נשאר כל הזמן." />
          <div style={{ display: 'flex', gap: 8 }}>
            <input inputMode="decimal" value={budget} onChange={(e) => setBudgetValue(e.target.value)} placeholder="סכום" style={fieldInputStyle} />
            <button type="button" style={primaryButtonStyle} onClick={() => budget !== '' && Number(budget) >= 0 && void act(() => setBudget(item.period!, Number(budget)))}>
              שמירה
            </button>
          </div>
        </>
      )
    case 'VAT_PERIOD_DUE':
      return (
        <>
          <Ask text={`${item.title}: לשלם בערך ${money(item.amount)}`} sub="הערכה. הסכום המדויק אצל רואה החשבון." />
          {!vatPaid && (
            <Choice
              primary
              hint="רושם את התשלום, והתקופה נסגרת"
              onClick={() => setVatPaid({ date: todayIso(), amount: item.amount ? String(Math.round(item.amount * 100) / 100) : '' })}
            >
              שילמתי
            </Choice>
          )}
          {vatPaid && (
            <div style={{ marginTop: 6 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="date" value={vatPaid.date} onChange={(e) => setVatPaid({ ...vatPaid, date: e.target.value })} style={fieldInputStyle} aria-label="תאריך התשלום" />
                <input inputMode="decimal" value={vatPaid.amount} onChange={(e) => setVatPaid({ ...vatPaid, amount: e.target.value })} style={fieldInputStyle} aria-label="כמה שילמת" />
              </div>
              <Muted>כמה שילמת בפועל ומתי. כשהחיוב יגיע מהבנק, הוא יתחבר לכאן לבד.</Muted>
              <Choice
                primary
                onClick={() => {
                  const amount = Number(vatPaid.amount)
                  const vatCategory = categories.find((c) => c.isVatPayment)
                  if (!(amount > 0) || !vatCategory) return
                  void act(() =>
                    createExpense({
                      date: vatPaid.date,
                      amount,
                      description: `תשלום ${item.title}`,
                      vatAmount: null,
                      supplierId: null,
                      supplierName: null,
                      categoryId: vatCategory.id,
                      orderId: null,
                      notes: null,
                      noReceiptNeeded: true,
                      paidOutsideBank: false,
                      vatPeriod: item.period,
                      expectedChargeId: null,
                    }),
                  )
                }}
              >
                שמירה
              </Choice>
            </div>
          )}
          <Choice hint="להוריד את החבילה לרואה החשבון" onClick={() => navigate('/finances/reports')}>
            לדוחות
          </Choice>
        </>
      )
    case 'DELETED_ORDER_WITH_PAYMENT':
      return (
        <>
          <Ask text={`${item.title} נמחקה`} sub={`אבל התקבל עליה ${money(item.amount)}. הכסף הוחזר?`} />
          <Choice
            primary
            onClick={() => void act(() => addPayment(item.orderId!, { date: todayIso(), amount: item.amount!, kind: 'REFUND', method: 'OTHER', note: 'החזר על הזמנה שנמחקה' }))}
          >
            כן, הכסף הוחזר
          </Choice>
          <Choice onClick={() => navigate(`/orders/${item.orderId}`)}>לפתוח את ההזמנה</Choice>
        </>
      )
    default:
      return null
  }
}

function Ask({ text, sub }: { text: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{text}</div>
      {sub && <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>{sub}</div>}
    </div>
  )
}

// A big answer button, with one short line under it saying what it does.
function Choice({ children, onClick, primary, hint }: { children: React.ReactNode; onClick: () => void; primary?: boolean; hint?: string }) {
  return (
    <div style={{ marginTop: 6 }}>
      <button type="button" onClick={onClick} style={{ ...(primary ? primaryButtonStyle : secondaryButtonStyle), width: '100%', minHeight: 48 }}>
        {children}
      </button>
      {hint && <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', marginTop: 2 }}>{hint}</div>}
    </div>
  )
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
  // The bank's text is not a supplier name ("PAYBOX"), so she picks from her list; a new one only on purpose.
  const [supplier, setSupplier] = useState<{ supplierId: string | null; name: string }>({ supplierId: null, name: '' })
  const [newOnPurpose, setNewOnPurpose] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [noReceipt, setNoReceipt] = useState(false)
  const [always, setAlways] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const chosen = suppliers.find((s) => s.id === supplier.supplierId)
    if (chosen?.defaultCategoryId && !categoryId) setCategoryId(chosen.defaultCategoryId)
  }, [supplier, suppliers, categoryId])

  const typedNew = !supplier.supplierId && supplier.name.trim().length > 0

  async function save() {
    if (typedNew && !newOnPurpose) return setError('בחר ספק מהרשימה, או סמן שזה באמת ספק חדש')
    try {
      const body = {
        supplierId: supplier.supplierId,
        supplierName: supplier.supplierId ? null : supplier.name.trim() || null,
        categoryId: categoryId || null,
        description: description.trim() || null,
        noReceiptNeeded: noReceipt,
        supplierNeedsNoReceipt: always,
        orderId: null,
      }
      if (item.lineIds?.length) await chargesAsExpenses(item.lineIds, body)
      else await chargeAsExpense(item.lineId!, body)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title={item.lineIds?.length ? `${item.lineIds.length} חיובים מ${item.title}` : `${item.title} · ${formatMoney(item.amount ?? 0)}`} onClose={onClose}>
      <label style={fieldLabelStyle}>ספק</label>
      <Muted>בבנק כתוב: {item.title}</Muted>
      <SupplierPicker
        suppliers={suppliers}
        supplierId={supplier.supplierId}
        name={supplier.name}
        onChange={(s) => {
          setSupplier(s)
          setNewOnPurpose(false)
          setError(null)
        }}
      />
      {typedNew && (
        <label style={{ display: 'flex', gap: 8, marginTop: 6, fontSize: 14 }}>
          <input type="checkbox" checked={newOnPurpose} onChange={(e) => setNewOnPurpose(e.target.checked)} /> זה ספק חדש שעוד לא ברשימה
        </label>
      )}
      <Muted>השם בבנק יישמר לספק, והחיוב הבא שלו יזוהה לבד (חוץ מביט ופייבוקס).</Muted>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>קטגוריה</label>
      <CategorySelect categories={categories} value={categoryId} onChange={setCategoryId} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>מה זה (לא חובה)</label>
      <input value={description} onChange={(e) => setDescription(e.target.value)} style={fieldInputStyle} />
      <label style={{ display: 'flex', gap: 8, marginTop: 10, fontSize: 14 }}>
        <input type="checkbox" checked={noReceipt} onChange={(e) => setNoReceipt(e.target.checked)} /> {item.lineIds?.length ? 'אין קבלות לחיובים האלה' : 'אין קבלה לחיוב הזה'}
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

const boxStyle: React.CSSProperties = { border: '1px solid var(--warning)', background: 'var(--warning-bg)', borderRadius: 14, padding: 12, marginBottom: 14 }
const questionStyle: React.CSSProperties = { background: 'var(--surface)', borderRadius: 10, padding: 12 }
const checkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 13, color: 'var(--text-muted)' }
