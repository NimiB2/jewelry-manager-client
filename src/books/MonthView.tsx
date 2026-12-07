import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid } from './api'
import { Questions } from './Questions'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, thisMonth, useLoad } from './ui'

const whole = (n: number) => formatMoney(Math.round(n))

// "What is happening in my account now": how much she can take, what came in and went out, and what is set
// aside. How much the business earned is the next tab (salary and profit).
export function MonthView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [showDraw, setShowDraw] = useState(false)
  const current = month === thisMonth()

  return (
    <div>
      <MonthNav month={month} onChange={setMonth} />
      {current && <Questions reloadKey={reloadKey} onChanged={onChanged} />}
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <CanDraw data={data} onDraw={() => setShowDraw(true)} />
          <Account data={data} onChange={reload} />
          <SetAside data={data} />
          <Attention data={data} />
          <Draws month={month} reloadKey={reloadKey} onChange={reload} />
        </>
      )}

      {showDraw && data && (
        <DrawSheet
          suggested={Math.min(data.salary.amount || data.draw.safeToDraw, data.draw.safeToDraw)}
          onClose={() => setShowDraw(false)}
          onSaved={() => {
            setShowDraw(false)
            reload()
          }}
        />
      )}
    </div>
  )
}

// How much she can take this month: her salary when the account has it, with a bar for how much of it is covered.
function CanDraw({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const salary = data.salary.amount
  const free = Math.max(0, data.draw.safeToDraw)
  const covered = salary > 0 ? Math.min(1, free / salary) : free > 0 ? 1 : 0
  const full = salary > 0 && free >= salary - 1
  const amount = salary > 0 ? Math.min(salary, free) : free

  return (
    <div style={{ background: full || (salary === 0 && free > 0) ? 'var(--success-bg)' : 'var(--warning-bg)', borderRadius: 16, padding: 16, marginBottom: 12 }}>
      <div style={{ fontSize: 15 }}>אפשר למשוך החודש</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 34, fontWeight: 700 }}>{whole(amount)}</span>
        {salary > 0 && <span style={{ fontSize: 14 }}>{full ? 'המשכורת המלאה ✓' : `מתוך משכורת של ${whole(salary)}`}</span>}
      </div>
      <div style={{ height: 10, background: 'var(--surface)', borderRadius: 5, margin: '8px 0' }}>
        <div style={{ width: `${covered * 100}%`, height: 10, borderRadius: 5, background: full ? 'var(--success)' : 'var(--warning)' }} />
      </div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
        {full && free - salary > 50
          ? `ויש עוד ${whole(free - salary)} פנויים אם תצטרכי`
          : !full && salary > 0
            ? 'השאר יתפנה כשייכנסו עוד תשלומים'
            : salary === 0 && free <= 0
              ? 'כרגע אין כסף פנוי למשיכה'
              : ''}
      </div>
      {data.draw.alreadyDrawn > 0 && <div style={{ fontSize: 14, marginTop: 4 }}>כבר משכת החודש {whole(data.draw.alreadyDrawn)}</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button type="button" style={secondaryButtonStyle} onClick={onDraw}>
          משכתי משכורת
        </button>
        <button type="button" style={{ ...linkButtonStyle, fontSize: 14 }} onClick={() => navigate('/finances/earnings')}>
          איך חושבה המשכורת ›
        </button>
      </div>
    </div>
  )
}

// The account in plain lines: in, out (and how much of it was the regular payments), what she took, what is left.
function Account({ data, onChange }: { data: Month; onChange: () => void }) {
  const d = data.draw
  const a = data.account
  const [open, setOpen] = useState(false)
  const balance = d.received - d.refunded - d.paid - d.alreadyDrawn

  return (
    <>
      <SectionTitle>מה קרה בחשבון</SectionTitle>
      <Card>
        <Row label="נכנס לחשבון" value={<span style={{ color: 'var(--success)' }}>{whole(d.received - d.refunded)}</span>} />
        <Row label="ירד מהחשבון" value={whole(d.paid)} />
        {a.recurringTotal > 0 && (
          <button type="button" onClick={() => setOpen((o) => !o)} style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer', paddingInlineStart: 14 }}>
            <Row label={<Muted>{open ? '▾' : '◂'} מזה תשלומים קבועים</Muted>} value={<Muted>{whole(a.recurringPaid)}</Muted>} />
          </button>
        )}
        {open &&
          data.recurring.map((o) => (
            <div key={o.chargeId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0 4px', paddingInlineStart: 28, fontSize: 14 }}>
              <span style={{ flex: 1 }}>
                {o.description} <Muted>· {formatOrderDate(o.dueDate)} · {o.state === 'ARRIVED' ? 'ירד ✓' : o.state === 'MISSING' ? 'לא ירד' : 'עוד יירד'}</Muted>
              </span>
              <span>{whole(o.actualAmount ?? o.expectedAmount)}</span>
              {o.state !== 'ARRIVED' && o.paidOutsideBank && (
                <button type="button" style={{ ...secondaryButtonStyle, minHeight: 32 }} onClick={() => void markRecurringPaid(o.chargeId, o.dueDate, null).then(onChange)}>
                  שולם
                </button>
              )}
            </div>
          ))}
        <Row label="משכת לעצמך" value={whole(d.alreadyDrawn)} />
        <div style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 6 }}>
          <Row label="יתרה מהחודש" value={whole(balance)} strong />
        </div>
      </Card>
    </>
  )
}

function SetAside({ data }: { data: Month }) {
  const d = data.draw
  const due = formatOrderDate(data.account.vatDueDate).slice(0, 5)
  return (
    <>
      <SectionTitle>שמים בצד מהיתרה</SectionTitle>
      <Card style={{ background: 'var(--warning-bg)' }}>
        <Row label={`מע״מ (לתשלום עד ${due})`} value={whole(d.vatToSetAside)} />
        <Row label="תשלומים קבועים שעוד ירדו" value={whole(d.recurringStillDue)} />
        {d.safetyBuffer > 0 && <Row label="כרית ביטחון" value={whole(d.safetyBuffer)} />}
        {data.vat.expensesWithUnknownVat > 0 && <Muted>{data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע, אז המע״מ משוער.</Muted>}
      </Card>
    </>
  )
}

function Attention({ data }: { data: Month }) {
  const a = data.account
  if (a.missingReceipts === 0 && a.ordersNotFullyPaid === 0 && data.storeOrderAlerts === 0) return null
  const line = (text: string, action: string, go: () => void) => (
    <button type="button" onClick={go} style={{ all: 'unset', display: 'flex', width: '100%', justifyContent: 'space-between', padding: '6px 0', cursor: 'pointer', fontSize: 15 }}>
      <span>{text}</span>
      <span style={{ color: 'var(--accent)' }}>{action} ›</span>
    </button>
  )
  return (
    <>
      <SectionTitle>צריך לשים לב</SectionTitle>
      <Card>
        {a.missingReceipts > 0 && line(`${a.missingReceipts} הוצאות בלי קבלה`, 'לטפל', () => navigate('/finances/expenses'))}
        {a.ordersNotFullyPaid > 0 && line(`${a.ordersNotFullyPaid} הזמנות שעוד לא שולמו במלואן`, 'לראות', () => navigate('/orders'))}
        {data.storeOrderAlerts > 0 && line(`${data.storeOrderAlerts} הזמנות שהשתנו בחנות`, 'לראות', () => navigate('/orders'))}
      </Card>
    </>
  )
}

function Draws({ month, reloadKey, onChange }: { month: string; reloadKey: number; onChange: () => void }) {
  const { from, to } = monthBounds(month)
  const { data, reload } = useLoad(() => getDraws(from, to), [month, reloadKey])
  if (!data || data.length === 0) return null
  return (
    <>
      <SectionTitle>משיכות החודש</SectionTitle>
      <Card>
        {data.map((d) => (
          <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
            <span style={{ flex: 1 }}>
              {formatOrderDate(d.date)} {d.note ? <Muted>· {d.note}</Muted> : null}
            </span>
            <span>{formatMoney(d.amount)}</span>
            <button
              type="button"
              style={linkButtonStyle}
              onClick={() => void deleteDraw(d.id).then(() => {
                reload()
                onChange()
              })}
            >
              מחיקה
            </button>
          </div>
        ))}
      </Card>
    </>
  )
}

function DrawSheet({ suggested, onClose, onSaved }: { suggested: number; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(todayIso())
  const [amount, setAmount] = useState(suggested > 0 ? String(Math.floor(suggested)) : '')
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const value = Number(amount)
    if (!(value > 0)) return setError('צריך סכום')
    try {
      await addDraw({ date, amount: value, note: null })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title="משיכת משכורת" onClose={onClose}>
      <label style={fieldLabelStyle}>תאריך</label>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>סכום</label>
      <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
      <Muted>אם המשיכה הייתה העברה מהבנק, אפשר גם לסמן אותה ישר מהתיבה.</Muted>
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
    </Sheet>
  )
}
