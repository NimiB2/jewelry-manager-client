import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid, setBudget } from './api'
import { IncomeSheet } from './IncomeSheet'
import { Questions } from './Questions'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, monthLabel, shiftMonth, thisMonth, useLoad } from './ui'

const whole = (n: number) => formatMoney(Math.round(n))
const hoursFormat = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 })

// "What is happening in my account now": how much she can take, what came in and went out, and what is set
// aside. How much the business earned is the next tab (salary and profit).
export function MonthView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [showDraw, setShowDraw] = useState(false)
  const [addingIncome, setAddingIncome] = useState(false)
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
          <SalaryMath data={data} onChange={reload} />
          <MarketingCard month={month} data={data} onSaved={reload} />
          <button type="button" style={{ ...secondaryButtonStyle, width: '100%', marginBottom: 12 }} onClick={() => setAddingIncome(true)}>
            + הוספת הכנסה
          </button>
          <Attention data={data} />
          <Draws month={month} reloadKey={reloadKey} onChange={reload} />
        </>
      )}

      {addingIncome && (
        <IncomeSheet
          onClose={() => setAddingIncome(false)}
          onSaved={() => {
            setAddingIncome(false)
            reload()
            onChanged()
          }}
        />
      )}
      {showDraw && data && (
        <DrawSheet
          suggested={data.draw.leftToDraw}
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

// "Can the business pay my salary this month?", answered by this month's money only, with a bar like the analysis.
function CanDraw({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const d = data.draw
  const full = d.salary > 0 && d.canPay >= d.salary - 1
  const covered = d.salary > 0 ? Math.min(1, d.canPay / d.salary) : 0

  return (
    <div style={{ background: full ? 'var(--success-bg)' : 'var(--warning-bg)', borderRadius: 16, padding: 16, marginBottom: 12 }}>
      <div style={{ fontSize: 15 }}>המשכורת שלך החודש</div>
      <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25 }}>{whole(d.salary)}</div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
        {data.salary.hours > 0 ? `${hoursFormat.format(data.salary.hours)} שעות × ${whole(data.salary.rate)} לשעה` : 'עוד אין הזמנות עם שעות עבודה החודש'}
      </div>
      {d.salary > 0 && (
        <>
          <div style={{ height: 10, background: 'var(--surface)', borderRadius: 5, margin: '10px 0 6px' }}>
            <div style={{ width: `${covered * 100}%`, height: 10, borderRadius: 5, background: full ? 'var(--success)' : 'var(--warning)' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
            <span>{full ? 'העסק יכול לשלם את כל המשכורת' : 'העסק יכול לשלם חלק מהמשכורת'}</span>
            <span>
              {whole(d.canPay)} מתוך {whole(d.salary)}
            </span>
          </div>
        </>
      )}
      {d.alreadyDrawn > 0 && (
        <div style={{ fontSize: 14, marginTop: 6 }}>
          כבר משכת {whole(d.alreadyDrawn)}
          {d.leftToDraw > 0 ? ` · נשאר למשוך ${whole(d.leftToDraw)}` : ' ✓'}
        </div>
      )}
      <button type="button" style={{ ...secondaryButtonStyle, marginTop: 10 }} onClick={onDraw}>
        משכתי משכורת
      </button>
    </div>
  )
}

// The calculation in the agreed order, always visible: what came in, what went out, what is not hers or is
// still to go, what is free; then the salary against it.
function SalaryMath({ data, onChange }: { data: Month; onChange: () => void }) {
  const d = data.draw
  const [open, setOpen] = useState(false)
  const due = formatOrderDate(data.account.vatDueDate).slice(0, 5)

  return (
    <>
      <SectionTitle>איך זה חושב</SectionTitle>
      <Card>
        <Row label="נכנס החודש" value={<span style={{ color: 'var(--success)' }}>{whole(d.received - d.refunded)}</span>} />
        <Row label="יצא החודש" value={whole(-d.paid)} />
        <Row label={`מע״מ לשים בצד (לתשלום עד ${due})`} value={whole(-d.vatToSetAside)} />
        <button type="button" onClick={() => setOpen((o) => !o)} style={{ all: 'unset', display: 'block', width: '100%', cursor: data.recurring.length ? 'pointer' : 'default' }}>
          <Row label={`${data.recurring.length ? (open ? '▾ ' : '◂ ') : ''}תשלומים קבועים שעוד ירדו החודש`} value={whole(-d.recurringStillDue)} />
        </button>
        {open &&
          data.recurring.map((o) => (
            <div key={o.chargeId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', paddingInlineStart: 16, fontSize: 14 }}>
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
        {d.marketingPlanned > 0 && <Row label="שיווק שעוד מתוכנן החודש" value={whole(-d.marketingPlanned)} />}
        {d.safetyBuffer > 0 && <Row label="כרית ביטחון" value={whole(-d.safetyBuffer)} />}
        <div style={{ background: 'var(--canvas)', borderRadius: 8, padding: '6px 10px', margin: '6px 0' }}>
          <Row label="כסף פנוי למשכורת" value={whole(d.freeForSalary)} strong />
        </div>
        <Row label="המשכורת" value={whole(d.salary)} />
        <Row label="כבר משכת החודש" value={whole(-d.alreadyDrawn)} />
        <div style={{ background: d.leftToDraw > 0 ? 'var(--success-bg)' : 'var(--canvas)', borderRadius: 8, padding: '6px 10px', marginTop: 6 }}>
          <Row label="נשאר למשוך" value={whole(d.leftToDraw)} strong />
        </div>
        <Muted>
          רק הכסף של החודש נספר. תשלום מע״מ על תקופה קודמת לא יורד כאן, כי שמת אותו בצד בחודשים הקודמים.
          {data.vat.expensesWithUnknownVat > 0 ? ` ${data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע, אז המע״מ משוער.` : ''}
        </Muted>
      </Card>
    </>
  )
}

// The marketing budget of the month on screen, and the one for next month, set right here.
function MarketingCard({ month, data, onSaved }: { month: string; data: Month; onSaved: () => void }) {
  const m = data.marketing
  const next = shiftMonth(month, 1)
  const [editing, setEditing] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const used = m.budget && m.budget > 0 ? Math.min(1, m.spent / m.budget) : 0

  function edit(target: string, start: number | null) {
    setEditing(target)
    setAmount(start === null ? '' : String(start))
    setError(null)
  }

  async function save() {
    if (amount === '' || Number(amount) < 0) return setError('צריך סכום')
    try {
      await setBudget(editing!, Number(amount))
      setEditing(null)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <>
      <SectionTitle>שיווק</SectionTitle>
      <Card>
        {m.budget !== null ? (
          <>
            <Row label={`תקציב ${monthLabel(month)}`} value={whole(m.budget)} />
            <Row label="הוצא" value={whole(m.spent)} />
            <div style={{ height: 8, background: 'var(--canvas)', borderRadius: 4, margin: '6px 0' }}>
              <div style={{ width: `${used * 100}%`, height: 8, borderRadius: 4, background: used >= 1 ? 'var(--danger)' : '#b7b1ee' }} />
            </div>
            <Row label="נשאר" value={whole(m.remaining ?? 0)} strong />
          </>
        ) : (
          <Muted>לא נקבע תקציב שיווק ל{monthLabel(month)}.{m.spent > 0 ? ` הוצא ${whole(m.spent)}.` : ''}</Muted>
        )}
        {editing ? (
          <div style={{ marginTop: 8 }}>
            <label style={fieldLabelStyle}>תקציב ל{monthLabel(editing)}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
              <button type="button" style={primaryButtonStyle} onClick={() => void save()}>
                שמירה
              </button>
              <button type="button" style={secondaryButtonStyle} onClick={() => setEditing(null)}>
                ביטול
              </button>
            </div>
            <ErrorText>{error}</ErrorText>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" style={secondaryButtonStyle} onClick={() => edit(month, m.budget ?? m.suggestedBudget)}>
              {m.budget === null ? 'לקבוע לחודש הזה' : 'לשנות'}
            </button>
            <button type="button" style={secondaryButtonStyle} onClick={() => edit(next, m.budget ?? m.suggestedBudget)}>
              לקבוע ל{monthLabel(next)}
            </button>
          </div>
        )}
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
