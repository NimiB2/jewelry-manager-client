import { useState } from 'react'
import { apiJson } from '../api'
import { formatOrderDate } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import { navigate } from '../shell/useRoute'
import type { Order } from '../orders/types'
import { getMonth, getOrderPayments, getRecurringMonth, listExpenses } from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { IncomeSheet } from './IncomeSheet'
import { useReceiptUpload } from './ReceiptUpload'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Bucket, Expense } from './types'
import { Card, ErrorText, MonthNav, Muted, Sheet, StatusPill, monthBounds, thisMonth, useLoad } from './ui'

// The money of a month in one place: what went out and what came in, with one button for each.
export function ExpensesView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const [side, setSide] = useState<'out' | 'in'>('out')
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [adding, setAdding] = useState(false)
  const [addingIncome, setAddingIncome] = useState(false)
  const [search, setSearch] = useState('')
  const searching = side === 'out' && search.trim().length >= 2

  const changed = () => onChanged()
  const upload = useReceiptUpload(changed)

  return (
    <div>
      {!searching && <MonthNav month={month} onChange={setMonth} />}
      {/* First which side, then one button that adds to that side: never two look-alike rows. */}
      <div style={{ display: 'flex', gap: 4, padding: 4, background: 'var(--border)', borderRadius: 12 }}>
        <button type="button" style={segment(side === 'out')} onClick={() => setSide('out')}>
          הוצאות
        </button>
        <button type="button" style={segment(side === 'in')} onClick={() => setSide('in')}>
          הכנסות
        </button>
      </div>
      <button
        type="button"
        style={{ ...primaryButtonStyle, width: '100%', minHeight: 48, fontSize: 16, margin: '10px 0' }}
        onClick={() => (side === 'out' ? setAdding(true) : setAddingIncome(true))}
      >
        {side === 'out' ? '+ הוספת הוצאה' : '+ הוספת הכנסה'}
      </button>

      {side === 'out' ? (
        <Expenses month={month} reloadKey={reloadKey} search={search} setSearch={setSearch} searching={searching} onOpen={setEditing} />
      ) : (
        <Incomes month={month} reloadKey={reloadKey} onChanged={changed} />
      )}

      {adding && (
        <Sheet title="הוספת הוצאה" onClose={() => setAdding(false)}>
          <button
            type="button"
            style={{ ...primaryButtonStyle, width: '100%', minHeight: 54, fontSize: 17 }}
            onClick={() => {
              setAdding(false)
              upload.pick()
            }}
          >
            צילום או קובץ של קבלה
          </button>
          <Muted>הקבלה נקראת לבד: הסכום, הספק והמע״מ.</Muted>
          <button
            type="button"
            style={{ ...secondaryButtonStyle, width: '100%', minHeight: 54, fontSize: 17, marginTop: 14 }}
            onClick={() => {
              setAdding(false)
              setEditing('new')
            }}
          >
            הקלדה בלי קבלה
          </button>
          <Muted>למשל תשלום במזומן, או כשהקבלה תגיע אחר כך.</Muted>
        </Sheet>
      )}
      {addingIncome && (
        <IncomeSheet
          onClose={() => setAddingIncome(false)}
          onSaved={() => {
            setAddingIncome(false)
            setSide('in')
            changed()
          }}
        />
      )}
      {upload.ui}
      {editing && (
        <ExpenseEditor
          expense={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            changed()
          }}
        />
      )}
    </div>
  )
}

function Expenses({
  month,
  reloadKey,
  search,
  setSearch,
  searching,
  onOpen,
}: {
  month: string
  reloadKey: number
  search: string
  setSearch: (s: string) => void
  searching: boolean
  onOpen: (e: Expense) => void
}) {
  const [bucket, setBucket] = useState<Bucket | ''>('')
  const [missing, setMissing] = useState(false)
  const { from, to } = monthBounds(month)

  const { data, error } = useLoad(
    () => listExpenses({ ...(searching ? { q: search.trim() } : { from, to }), bucket: bucket || undefined, status: missing ? 'MISSING_RECEIPT' : undefined }),
    [month, bucket, missing, search, reloadKey],
  )

  return (
    <>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        <select value={bucket} onChange={(e) => setBucket(e.target.value as Bucket | '')} style={{ ...selectStyle, flex: 1 }} aria-label="סוג">
          <option value="">כל הסוגים</option>
          {BUCKETS.map((b) => (
            <option key={b} value={b}>
              {BUCKET_NAMES[b]}
            </option>
          ))}
        </select>
        <button type="button" style={missingChip(missing)} onClick={() => setMissing((m) => !m)}>
          בלי קבלה
        </button>
      </div>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="חיפוש ספק או תיאור (כל התקופות)" style={{ ...fieldInputStyle, marginBottom: 8 }} />

      <ErrorText>{error}</ErrorText>
      {data && <Total count={data.count} total={data.total} one="הוצאה אחת" many="הוצאות" />}
      {!searching && !missing && !bucket && <Recurring month={month} reloadKey={reloadKey} />}
      {data && data.items.length === 0 && (
        <Card style={{ marginTop: 8 }}>
          <Muted>אין הוצאות כאן.</Muted>
        </Card>
      )}
      <div style={{ marginTop: 8 }}>
        {data?.items.map((e) => (
          <Card key={e.id} onClick={() => onOpen(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{e.supplierName ?? e.description}</div>
                <Muted>
                  {formatOrderDate(e.date)}
                  {e.supplierName && e.description !== e.supplierName ? ` · ${e.description}` : ''}
                  {e.categoryName ? ` · ${e.categoryName}` : e.bucket ? ` · ${BUCKET_NAMES[e.bucket]}` : ''}
                </Muted>
              </div>
              <div style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 600 }}>{formatMoney(e.amount)}</div>
                {installments(e) ?? <StatusPill status={e.status} />}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </>
  )
}

// The month's recurring payments as one folded line at the top of the expenses.
function Recurring({ month, reloadKey }: { month: string; reloadKey: number }) {
  const { data } = useLoad(() => getRecurringMonth(month), [month, reloadKey])
  const [open, setOpen] = useState(false)
  if (!data || data.length === 0) return null
  const arrived = data.filter((o) => o.state === 'ARRIVED').length

  return (
    <Card style={{ marginTop: 8, background: 'var(--canvas)', padding: '8px 12px' }}>
      <button type="button" onClick={() => setOpen((o) => !o)} style={{ all: 'unset', display: 'flex', width: '100%', justifyContent: 'space-between', cursor: 'pointer', fontSize: 15 }}>
        <span>תשלומים קבועים</span>
        <span>
          {arrived} מתוך {data.length} ירדו {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <div style={{ marginTop: 6 }}>
          {data.map((o) => (
            <div key={o.chargeId} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', fontSize: 14 }}>
              <span>
                {o.description} <Muted>· {formatOrderDate(o.dueDate)}</Muted>
              </span>
              <span style={{ color: o.state === 'ARRIVED' ? 'var(--success)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {formatMoney(o.actualAmount ?? o.expectedAmount)} {o.state === 'ARRIVED' ? '✓' : o.state === 'MISSING' ? '· לא ירד' : '· עוד יירד'}
              </span>
            </div>
          ))}
          <a href="#/settings?tab=finances" style={{ fontSize: 14, color: 'var(--accent)' }}>
            להוסיף או לשנות תשלום קבוע ›
          </a>
        </div>
      )}
    </Card>
  )
}

// What the customer ordered and what was paid, opened inside the income row.
function OrderDetails({ orderId }: { orderId: string }) {
  const order = useLoad(() => apiJson<Order>(`/orders/${orderId}`), [orderId])
  const paid = useLoad(() => getOrderPayments(orderId), [orderId])
  const o = order.data
  const p = paid.data
  const line = (label: React.ReactNode, value: string, color?: string, bold?: boolean) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '2px 0', color, fontWeight: bold ? 600 : undefined }}>
      <span>{label}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  )

  return (
    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 14 }}>
      <ErrorText>{order.error ?? paid.error}</ErrorText>
      {!o && !order.error && <Muted>טוען...</Muted>}
      {o?.items.map((item) => (
        <div key={item.id}>{line(`${item.name}${item.quantity > 1 ? ` × ${item.quantity}` : ''}`, formatMoney(item.lineTotal))}</div>
      ))}
      {o?.hasDiscount && line(`הנחה${o.discountReason ? ` (${o.discountReason})` : ''}`, formatMoney(-o.discountAmount), 'var(--text-muted)')}
      {o && line('סה״כ להזמנה', formatMoney(o.finalAmount), undefined, true)}
      {p?.payments.map((pay) => (
        <div key={pay.id}>
          {line(`${pay.kind === 'REFUND' ? 'החזר' : 'שולם'} · ${formatOrderDate(pay.date)}`, formatMoney(pay.kind === 'REFUND' ? -pay.amount : pay.amount), 'var(--text-muted)')}
        </div>
      ))}
      {p && p.balance > 0.5 && line('נשאר לשלם', formatMoney(p.balance), 'var(--warning)')}
      <button
        type="button"
        style={{ ...linkButtonStyle, marginTop: 4 }}
        onClick={(e) => {
          e.stopPropagation()
          navigate(`/orders/${orderId}`)
        }}
      >
        לפתוח את ההזמנה ›
      </button>
    </div>
  )
}

// What the month sold: orders (tap for what was ordered and paid) and money that came in without one.
function Incomes({ month, reloadKey, onChanged }: { month: string; reloadKey: number; onChanged: () => void }) {
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [actionError, setActionError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const items = data?.soldOrders ?? []

  async function remove(id: string) {
    setActionError(null)
    try {
      await apiJson<void>(`/incomes/${id}`, { method: 'DELETE' })
      reload()
      onChanged()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'המחיקה נכשלה')
    }
  }

  return (
    <>
      <ErrorText>{error ?? actionError}</ErrorText>
      {data && <Total count={items.length} total={items.reduce((s, i) => s + i.amount, 0)} one="הכנסה אחת" many="הכנסות" />}
      {data && items.length === 0 && (
        <Card style={{ marginTop: 8 }}>
          <Muted>אין הכנסות החודש.</Muted>
        </Card>
      )}
      <div style={{ marginTop: 8 }}>
        {items.map((i) => (
          <Card key={i.incomeId} onClick={i.orderId ? () => setOpen((o) => (o === i.incomeId ? null : i.incomeId)) : undefined}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{i.customer?.trim() || i.description || (i.orderNumber ? `הזמנה ${i.orderNumber}` : '')}</div>
                <Muted>
                  {formatOrderDate(i.date)}
                  {i.orderNumber ? ` · הזמנה ${i.orderNumber}` : ''}
                  {i.orderId ? (open === i.incomeId ? ' ▴' : ' ▾') : ''}
                </Muted>
              </div>
              <div style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                <div style={{ fontWeight: 600, color: 'var(--success)' }}>{formatMoney(i.amount)}</div>
                {i.orderId && i.received < i.amount - 0.5 && <div style={{ fontSize: 12, color: 'var(--warning)' }}>התקבל {formatMoney(i.received)}</div>}
                {!i.orderId && (
                  <button type="button" style={{ ...linkButtonStyle, color: 'var(--danger)', fontSize: 13 }} onClick={() => void remove(i.incomeId)}>
                    מחיקה
                  </button>
                )}
              </div>
            </div>
            {open === i.incomeId && i.orderId && <OrderDetails orderId={i.orderId} />}
          </Card>
        ))}
      </div>
    </>
  )
}

function Total({ count, total, one, many }: { count: number; total: number; one: string; many: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', background: 'var(--canvas)', borderRadius: 10, padding: '10px 12px' }}>
      <span style={{ fontSize: 15 }}>{count === 1 ? one : `${count} ${many}`}</span>
      <span style={{ fontSize: 22, fontWeight: 700 }}>{formatMoney(Math.round(total))}</span>
    </div>
  )
}

function segment(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    minHeight: 40,
    border: 'none',
    borderRadius: 9,
    background: active ? 'var(--surface)' : 'transparent',
    color: active ? 'var(--text)' : 'var(--text-muted)',
    fontWeight: active ? 700 : 400,
    fontSize: 16,
    boxShadow: active ? 'var(--shadow)' : 'none',
    cursor: 'pointer',
  }
}

function missingChip(active: boolean): React.CSSProperties {
  return {
    padding: '0 12px',
    minHeight: 40,
    borderRadius: 8,
    border: `1px solid ${active ? 'var(--warning)' : 'var(--border)'}`,
    background: active ? 'var(--warning-bg)' : 'var(--surface)',
    color: active ? 'var(--warning)' : 'var(--text)',
    fontSize: 14,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  }
}

// "Paid 2 of 12" instead of a status, for a purchase in installments still being paid.
function installments(e: Expense) {
  const total = e.charges.find((c) => c.installmentTotal)?.installmentTotal
  if (!total || e.charged >= e.amount - 0.01) return null
  return <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>שולמו {e.charges.length} מתוך {total}</div>
}
