import { useState } from 'react'
import { formatOrderDate } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { chipStyle } from '../finances/styles'
import { getRecurringMonth, listExpenses } from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { useReceiptUpload } from './ReceiptUpload'
import { BUCKET_NAMES } from './types'
import type { Bucket, Expense } from './types'
import { Card, ErrorText, MonthNav, Muted, Sheet, StatusPill, monthBounds, thisMonth, useLoad } from './ui'

type Filter = { label: string; bucket?: Bucket; missing?: boolean }

const filters: Filter[] = [
  { label: 'הכל' },
  { label: 'עלות הזמנות', bucket: 'ORDER_COSTS' },
  { label: 'ניהול העסק', bucket: 'OPERATIONS' },
  { label: 'שיווק', bucket: 'MARKETING' },
  { label: 'ציוד', bucket: 'EQUIPMENT' },
  { label: 'מיסים', bucket: 'AUTHORITIES' },
  { label: 'חסרה קבלה', missing: true },
]

export function ExpensesView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const [filter, setFilter] = useState<Filter>(filters[0])
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [adding, setAdding] = useState(false)
  const [showRecurring, setShowRecurring] = useState(false)
  const { from, to } = monthBounds(month)
  const searching = search.trim().length >= 2

  const { data, error, reload } = useLoad(
    () => listExpenses({ ...(searching ? { q: search.trim() } : { from, to }), bucket: filter.bucket, status: filter.missing ? 'MISSING_RECEIPT' : undefined }),
    [month, filter, search, reloadKey],
  )
  const recurring = useLoad(() => getRecurringMonth(month), [month, reloadKey])
  const changed = () => {
    reload()
    recurring.reload()
    onChanged()
  }
  const upload = useReceiptUpload(changed)

  return (
    <div>
      {!searching && <MonthNav month={month} onChange={setMonth} />}
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', minHeight: 50, fontSize: 17 }} onClick={() => setAdding(true)}>
        + הוספת הוצאה
      </button>

      <div style={{ display: 'flex', gap: 4, margin: '10px 0 0', padding: 3, background: 'var(--canvas)', borderRadius: 10 }}>
        <button type="button" style={segment(!showRecurring)} onClick={() => setShowRecurring(false)}>
          הוצאות
        </button>
        <button type="button" style={segment(showRecurring)} onClick={() => setShowRecurring(true)}>
          תשלומים קבועים
        </button>
      </div>

      {showRecurring && (
        <div style={{ marginTop: 10 }}>
          {recurring.data && recurring.data.length === 0 && (
            <Card>
              <Muted>אין תשלומים קבועים החודש.</Muted>
            </Card>
          )}
          {recurring.data?.map((o) => (
            <Card key={o.chargeId} style={{ padding: '10px 12px', marginBottom: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span>
                  {o.description} <Muted>· {formatOrderDate(o.dueDate)}</Muted>
                </span>
                <span style={{ color: o.state === 'ARRIVED' ? 'var(--success)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {formatMoney(o.actualAmount ?? o.expectedAmount)} {o.state === 'ARRIVED' ? '✓ ירד' : o.state === 'MISSING' ? '· לא ירד' : '· עוד יירד'}
                </span>
              </div>
            </Card>
          ))}
          <a href="#/settings?tab=finances" style={{ fontSize: 14, color: 'var(--accent)' }}>
            להוסיף או לשנות תשלום קבוע ›
          </a>
        </div>
      )}

      {!showRecurring && (
        <>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="חיפוש ספק או תיאור (כל התקופות)" style={{ ...fieldInputStyle, margin: '10px 0 8px' }} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {filters.map((f) => (
          <button key={f.label} type="button" style={chipStyle(filter.label === f.label)} onClick={() => setFilter(f)}>
            {f.label}
          </button>
        ))}
      </div>

      <ErrorText>{error}</ErrorText>
      {data && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', background: 'var(--canvas)', borderRadius: 10, padding: '10px 12px' }}>
            <span style={{ fontSize: 15 }}>{data.count === 1 ? 'הוצאה אחת' : `${data.count} הוצאות`}</span>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{formatMoney(Math.round(data.total))}</span>
          </div>
          {data.items.length === 0 && (
            <Card style={{ marginTop: 8 }}>
              <Muted>אין הוצאות כאן.</Muted>
            </Card>
          )}
          <div style={{ marginTop: 8 }}>
            {data.items.map((e) => (
              <Card key={e.id} onClick={() => setEditing(e)}>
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
      )}

        </>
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

function segment(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    minHeight: 38,
    border: 'none',
    borderRadius: 8,
    background: active ? 'var(--surface)' : 'transparent',
    color: active ? 'var(--text)' : 'var(--text-muted)',
    fontWeight: active ? 600 : 400,
    fontSize: 15,
    cursor: 'pointer',
  }
}

// "Paid 2 of 12" instead of a status, for a purchase in installments still being paid.
function installments(e: Expense) {
  const total = e.charges.find((c) => c.installmentTotal)?.installmentTotal
  if (!total || e.charged >= e.amount - 0.01) return null
  return <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>שולמו {e.charges.length} מתוך {total}</div>
}
