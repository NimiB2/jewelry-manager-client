import { useState } from 'react'
import { addPayment, deletePayment, getOrderPayments, payRest } from '../books/api'
import { KIND_NAMES, METHOD_NAMES } from '../books/types'
import type { PaymentKind, PaymentMethod } from '../books/types'
import { useLoad } from '../books/ui'
import { selectStyle } from '../finances/styles'
import { formatMoney } from '../products/format'
import { cardStyle, fieldInputStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { formatOrderDate, todayIso } from './dates'

// What came in for this order: deposits, payments and refunds. The order says what was sold; this says
// what was received, which is what "how much can I draw" counts.
export function OrderPayments({ orderId }: { orderId: string }) {
  const { data, error, reload } = useLoad(() => getOrderPayments(orderId), [orderId])
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState('')
  const [kind, setKind] = useState<PaymentKind>('DEPOSIT')
  const [method, setMethod] = useState<PaymentMethod>('BIT')
  const [date, setDate] = useState(todayIso())
  const [actionError, setActionError] = useState<string | null>(null)

  async function act(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      setAdding(false)
      setAmount('')
      reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  return (
    <section style={cardStyle}>
      <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>תשלומים</h2>
      {(error ?? actionError) && <p style={{ color: 'var(--danger)', fontSize: 14 }}>{error ?? actionError}</p>}
      {data && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
            <span>התקבל</span>
            <span>{formatMoney(data.received - data.refunded)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 700 }}>
            <span>נשאר לתשלום</span>
            <span style={{ color: data.balance > 0 ? 'var(--warning)' : 'var(--success)' }}>{formatMoney(data.balance)}</span>
          </div>
          {data.payments.map((p) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '4px 0', borderTop: '1px solid var(--border)' }}>
              <span style={{ flex: 1 }}>
                {formatOrderDate(p.date)} · {KIND_NAMES[p.kind]} · {METHOD_NAMES[p.method]}
                {p.isAutomatic ? ' · נרשם אוטומטית' : ''}
              </span>
              <span>{formatMoney(p.kind === 'REFUND' ? -p.amount : p.amount)}</span>
              <button type="button" style={linkButtonStyle} onClick={() => void act(() => deletePayment(p.id))} aria-label="מחיקת התשלום">
                ✕
              </button>
            </div>
          ))}

          {!adding ? (
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {data.balance > 0 && (
                <button type="button" style={primaryButtonStyle} onClick={() => void act(() => payRest(orderId, todayIso(), method))}>
                  שולם הכל ({formatMoney(data.balance)})
                </button>
              )}
              <button type="button" style={secondaryButtonStyle} onClick={() => setAdding(true)}>
                + תשלום / מקדמה / החזר
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
              <select value={kind} onChange={(e) => setKind(e.target.value as PaymentKind)} style={selectStyle}>
                {(Object.keys(KIND_NAMES) as PaymentKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_NAMES[k]}
                  </option>
                ))}
              </select>
              <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} style={selectStyle}>
                {(Object.keys(METHOD_NAMES) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_NAMES[m]}
                  </option>
                ))}
              </select>
              <input inputMode="decimal" placeholder="סכום" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
              <button
                type="button"
                style={primaryButtonStyle}
                onClick={() => Number(amount) > 0 && void act(() => addPayment(orderId, { date, amount: Number(amount), kind, method, note: null }))}
              >
                שמירה
              </button>
              <button type="button" style={secondaryButtonStyle} onClick={() => setAdding(false)}>
                ביטול
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
