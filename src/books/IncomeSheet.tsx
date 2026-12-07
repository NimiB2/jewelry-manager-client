import { useState } from 'react'
import { apiJson } from '../api'
import { todayIso } from '../orders/dates'
import { fieldInputStyle, fieldLabelStyle, primaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import { ErrorText, Muted, Sheet } from './ui'

// Money that came in without an order (a market stall, a workshop). Order income is added by the order itself.
export function IncomeSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(todayIso())
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<'SALES' | 'OTHER'>('SALES')
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const value = Number(amount)
    if (!(value > 0)) return setError('צריך סכום')
    if (!description.trim()) return setError('צריך לכתוב ממה ההכנסה')
    try {
      await apiJson('/incomes', { method: 'POST', body: JSON.stringify({ date, amount: value, description: description.trim(), category }) })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title="הוספת הכנסה" onClose={onClose}>
      <Muted>הכנסה מהזמנה נכנסת לבד. כאן מוסיפים הכנסה אחרת, למשל מכירה ביריד או סדנה.</Muted>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
        <div>
          <label style={fieldLabelStyle}>תאריך</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
        </div>
        <div>
          <label style={fieldLabelStyle}>סכום (כולל מע״מ)</label>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
        </div>
      </div>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>ממה</label>
      <input value={description} onChange={(e) => setDescription(e.target.value)} style={fieldInputStyle} maxLength={300} placeholder="מכירה ביריד" />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>סוג</label>
      <select value={category} onChange={(e) => setCategory(e.target.value as 'SALES' | 'OTHER')} style={{ ...selectStyle, width: '100%' }}>
        <option value="SALES">מכירה</option>
        <option value="OTHER">אחר</option>
      </select>
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
    </Sheet>
  )
}
