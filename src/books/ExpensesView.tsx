import { useState } from 'react'
import { formatOrderDate } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, secondaryButtonStyle } from '../products/productStyles'
import { chipStyle } from '../finances/styles'
import { listExpenses } from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { BUCKET_NAMES } from './types'
import type { Expense, ExpenseStatus } from './types'
import { Card, ErrorText, MonthNav, Muted, StatusPill, monthBounds, thisMonth, useLoad } from './ui'

const filters: { value: ExpenseStatus | ''; label: string }[] = [
  { value: '', label: 'הכל' },
  { value: 'MISSING_RECEIPT', label: 'חסרה קבלה' },
  { value: 'AWAITING_CHARGE', label: 'מחכה לחיוב' },
  { value: 'NEEDS_REVIEW', label: 'אולי כפולה' },
]

export function ExpensesView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const [status, setStatus] = useState<ExpenseStatus | ''>('')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const { from, to } = monthBounds(month)
  const { data, error, reload } = useLoad(
    () => listExpenses(search.trim().length >= 2 ? { q: search.trim(), status } : { from, to, status }),
    [month, status, search, reloadKey],
  )

  return (
    <div>
      {search.trim().length < 2 && <MonthNav month={month} onChange={setMonth} />}
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="חיפוש ספק או תיאור (כל התקופות)" style={{ ...fieldInputStyle, marginBottom: 8 }} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {filters.map((f) => (
          <button key={f.value} type="button" style={chipStyle(status === f.value)} onClick={() => setStatus(f.value)}>
            {f.label}
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      {data && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 2px 8px' }}>
            <Muted>
              {data.count} הוצאות · {formatMoney(data.total)}
            </Muted>
            <button type="button" style={secondaryButtonStyle} onClick={() => setEditing('new')}>
              + הקלדה ידנית
            </button>
          </div>
          {data.items.length === 0 && <Muted>אין הוצאות כאן.</Muted>}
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
                  <StatusPill status={e.status} />
                </div>
              </div>
            </Card>
          ))}
        </>
      )}
      {editing && (
        <ExpenseEditor
          expense={editing === 'new' ? null : editing}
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
