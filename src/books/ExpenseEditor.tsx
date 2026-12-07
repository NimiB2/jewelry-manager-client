import { useEffect, useRef, useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import {
  createExpense,
  deleteExpense,
  getBooksSettings,
  getCategories,
  getSuppliers,
  mergeInto,
  notDuplicate,
  openDocument,
  unlinkCharge,
  unlinkDocument,
  updateExpense,
  uploadReceiptTo,
} from './api'
import { SupplierPicker } from './SupplierPicker'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, Expense, SaveExpense, Supplier } from './types'
import { ErrorText, Muted, Sheet, StatusPill } from './ui'

type Props = {
  expense: Expense | null
  onClose: () => void
  onSaved: () => void
}

// One expense: its details, its receipts and its bank charges. A new one goes through the same gate as a
// receipt or a charge, so a double of an existing payment is caught before it is saved.
export function ExpenseEditor({ expense, onClose, onSaved }: Props) {
  const [current, setCurrent] = useState<Expense | null>(expense)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [vatRate, setVatRate] = useState(0)

  const [date, setDate] = useState(expense?.date ?? todayIso())
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [vat, setVat] = useState(expense?.vatAmount != null ? String(expense.vatAmount) : '')
  const [vatTouched, setVatTouched] = useState(expense?.vatAmount != null)
  const [description, setDescription] = useState(expense?.description ?? '')
  const [supplier, setSupplier] = useState({ supplierId: expense?.supplierId ?? null, name: expense?.supplierName ?? '' })
  const [categoryId, setCategoryId] = useState(expense?.categoryId ?? '')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [noReceiptNeeded, setNoReceiptNeeded] = useState(expense?.noReceiptNeeded ?? false)
  const [paidOutsideBank, setPaidOutsideBank] = useState(expense?.paidOutsideBank ?? false)
  const [vatPeriod, setVatPeriod] = useState(expense?.vatPeriod ?? '')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicate, setDuplicate] = useState<Expense | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void getSuppliers().then(setSuppliers)
    void getCategories().then(setCategories)
    void getBooksSettings().then((s) => setVatRate(s.vatRatePercent / 100))
  }, [])

  // The VAT inside the amount, at her rate, until she types a VAT of her own (a receipt may show another one).
  useEffect(() => {
    if (vatTouched) return
    const value = Number(amount)
    setVat(value > 0 && vatRate > 0 ? String(Math.round((value * vatRate) / (1 + vatRate) * 100) / 100) : '')
  }, [amount, vatRate, vatTouched])

  const category = categories.find((c) => c.id === categoryId)
  const vatPayment = category?.isVatPayment ?? false

  function body(force = false): SaveExpense | null {
    const value = Number(amount)
    if (!(value > 0)) {
      setError('צריך סכום')
      return null
    }
    const vatValue = vat.trim() === '' || vatPayment ? null : Number(vat)
    return {
      date,
      amount: value,
      description: description.trim() || null,
      vatAmount: vatValue != null && Number.isFinite(vatValue) ? vatValue : null,
      supplierId: supplier.supplierId,
      supplierName: supplier.supplierId ? null : supplier.name.trim() || null,
      categoryId: categoryId || null,
      orderId: current?.orderId ?? null,
      notes: notes.trim() || null,
      noReceiptNeeded,
      paidOutsideBank,
      vatPeriod: vatPayment && vatPeriod ? vatPeriod : null,
      expectedChargeId: current?.expectedChargeId ?? null,
      force,
    }
  }

  async function save(force = false) {
    const payload = body(force)
    if (!payload) return
    setBusy(true)
    setError(null)
    try {
      if (current) {
        await updateExpense(current.id, payload)
      } else {
        const result = await createExpense(payload)
        if (result.outcome === 'DUPLICATE') {
          setDuplicate(result.expense)
          return
        }
      }
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    } finally {
      setBusy(false)
    }
  }

  async function act(action: () => Promise<Expense | void>) {
    setError(null)
    try {
      const updated = await action()
      if (updated) setCurrent(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  async function addReceipt(files: FileList | null) {
    if (!current || !files?.[0]) return
    await act(async () => {
      const result = await uploadReceiptTo(current.id, files[0])
      if (result.outcome === 'DUPLICATE') throw new Error(result.message)
      return result.expense ?? undefined
    })
    if (fileInput.current) fileInput.current.value = ''
  }

  return (
    <Sheet title={current ? 'הוצאה' : 'הוצאה חדשה'} onClose={onClose}>
      {current && (
        <div style={{ marginBottom: 10 }}>
          <StatusPill status={current.status} />
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div>
          <label style={fieldLabelStyle}>תאריך</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
        </div>
        <div>
          <label style={fieldLabelStyle}>סכום כולל מע״מ</label>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
        </div>
      </div>

      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>ספק</label>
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

      {vatPayment ? (
        <>
          <label style={{ ...fieldLabelStyle, marginTop: 10 }}>תקופת המע״מ שהתשלום סוגר (החודש הראשון)</label>
          <input type="month" value={vatPeriod} onChange={(e) => setVatPeriod(e.target.value)} style={fieldInputStyle} />
          <Muted>ריק: התקופה שהסתיימה לפני התשלום.</Muted>
        </>
      ) : (
        <>
          <label style={{ ...fieldLabelStyle, marginTop: 10 }}>מע״מ בתוך הסכום</label>
          <input
            inputMode="decimal"
            value={vat}
            onChange={(e) => {
              setVat(e.target.value)
              setVatTouched(true)
            }}
            style={fieldInputStyle}
          />
          <Muted>{vatTouched ? 'כמו שכתוב בקבלה.' : 'חושב לפי שיעור המע״מ. אפשר לתקן לפי הקבלה (0 אם אין מע״מ).'}</Muted>
        </>
      )}

      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>מה נקנה</label>
      <input value={description} onChange={(e) => setDescription(e.target.value)} style={fieldInputStyle} maxLength={300} />

      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>הערה</label>
      <input value={notes} onChange={(e) => setNotes(e.target.value)} style={fieldInputStyle} maxLength={1000} />

      <label style={checkStyle}>
        <input type="checkbox" checked={paidOutsideBank} onChange={(e) => setPaidOutsideBank(e.target.checked)} /> שולם במזומן או מחוץ לחשבון
      </label>
      <label style={checkStyle}>
        <input type="checkbox" checked={noReceiptNeeded} onChange={(e) => setNoReceiptNeeded(e.target.checked)} /> אין קבלה להוצאה הזו (עמלה, תשלום לרשויות)
      </label>
      {current?.orderNumber && <Muted>שייכת להזמנה {current.orderNumber}</Muted>}

      <ErrorText>{error}</ErrorText>
      {duplicate && (
        <div style={{ background: 'var(--warning-bg)', borderRadius: 8, padding: 10, margin: '8px 0' }}>
          <div style={{ fontWeight: 600 }}>כבר יש הוצאה כזו</div>
          <Muted>
            {duplicate.supplierName} · {formatMoney(duplicate.amount)} · {formatOrderDate(duplicate.date)}
          </Muted>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" style={secondaryButtonStyle} onClick={onClose}>
              נכון, זו אותה הוצאה
            </button>
            <button type="button" style={primaryButtonStyle} onClick={() => void save(true)}>
              זו הוצאה אחרת, לשמור
            </button>
          </div>
        </div>
      )}

      <button type="button" disabled={busy} style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        {busy ? 'שומר...' : 'שמירה'}
      </button>

      {current && (
        <>
          <h3 style={{ fontSize: 15, margin: '18px 0 6px' }}>קבלות</h3>
          {current.documents.length === 0 && <Muted>אין קבלה עדיין.</Muted>}
          {current.documents.map((d) => (
            <div key={d.id} style={evidenceRow}>
              <button type="button" style={{ ...linkButtonStyle, fontSize: 15 }} onClick={() => void openDocument(d.id).catch((e) => setError(e.message))}>
                {d.fileName}
                {d.documentNumber ? ` · ${d.documentNumber}` : ''}
              </button>
              <button type="button" style={linkButtonStyle} onClick={() => void act(() => unlinkDocument(current.id, d.id))}>
                ניתוק
              </button>
            </div>
          ))}
          <input ref={fileInput} type="file" accept="image/*,application/pdf" hidden onChange={(e) => void addReceipt(e.target.files)} />
          <button type="button" style={{ ...secondaryButtonStyle, marginTop: 6 }} onClick={() => fileInput.current?.click()}>
            + צירוף קבלה
          </button>

          <h3 style={{ fontSize: 15, margin: '18px 0 6px' }}>חיובים בבנק ובאשראי</h3>
          {current.charges.length > 0 && current.charged < current.amount - 0.01 && (
            <Muted>
              {installmentsText(current) ?? `שולמו ${formatMoney(current.charged)} מתוך ${formatMoney(current.amount)}`}. השאר יתחבר לבד כשיגיע.
            </Muted>
          )}
          {current.charges.length === 0 && <Muted>{current.paidOutsideBank ? 'שולמה מחוץ לחשבון.' : 'החיוב עוד לא הגיע. הוא יתחבר לבד כשיגיע.'}</Muted>}
          {current.charges.map((c) => (
            <div key={c.lineId} style={evidenceRow}>
              <span>
                {formatOrderDate(c.date)} · {c.description} · {formatMoney(c.linkedAmount)}
                {c.installmentNumber && c.installmentTotal ? ` · תשלום ${c.installmentNumber} מתוך ${c.installmentTotal}` : ''}
                <Muted> ({c.source === 'CARD' ? 'אשראי' : 'בנק'})</Muted>
              </span>
              <button type="button" style={linkButtonStyle} onClick={() => void act(() => unlinkCharge(current.id, c.lineId))}>
                ניתוק
              </button>
            </div>
          ))}

          {current.possibleDuplicateOfId && (
            <div style={{ background: 'var(--danger-bg)', borderRadius: 8, padding: 10, marginTop: 14 }}>
              <div style={{ fontWeight: 600 }}>אולי זו אותה הוצאה כמו אחרת</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button type="button" style={secondaryButtonStyle} onClick={() => void act(() => notDuplicate(current.id))}>
                  לא, היא אחרת
                </button>
                <button
                  type="button"
                  style={primaryButtonStyle}
                  onClick={() => void act(async () => {
                    await mergeInto(current.id, current.possibleDuplicateOfId!)
                    onSaved()
                  })}
                >
                  כן, לאחד אותן
                </button>
              </div>
            </div>
          )}

          <div style={{ marginTop: 20 }}>
            {!confirmDelete ? (
              <button type="button" style={{ ...linkButtonStyle, color: 'var(--danger)' }} onClick={() => setConfirmDelete(true)}>
                מחיקת ההוצאה
              </button>
            ) : (
              <div>
                <Muted>הקבלות נשארות שמורות. החיובים יחזרו לתיבה.</Muted>
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <button
                    type="button"
                    style={{ ...primaryButtonStyle, background: 'var(--danger)' }}
                    onClick={() => void act(async () => {
                      await deleteExpense(current.id)
                      onSaved()
                    })}
                  >
                    למחוק
                  </button>
                  <button type="button" style={secondaryButtonStyle} onClick={() => setConfirmDelete(false)}>
                    ביטול
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </Sheet>
  )
}

// "Paid 3 of 12" when the charges are installments.
function installmentsText(e: Expense): string | null {
  const total = e.charges.find((c) => c.installmentTotal)?.installmentTotal
  return total ? `שולמו ${e.charges.length} תשלומים מתוך ${total}` : null
}

const checkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 14 }
const evidenceRow: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 0' }
