import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid, setBudget } from './api'
import { Questions } from './Questions'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, monthLabel, thisMonth, useLoad } from './ui'

const whole = (n: number) => formatMoney(Math.round(n))

// "What is happening in my account now": how much she can take, and the money of the month in three lines.
// How much the business earned (hours, orders, profit) is the profit tab, not here.
export function MonthView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [showDraw, setShowDraw] = useState(false)
  const current = month === thisMonth()
  const changed = () => {
    reload()
    onChanged()
  }

  return (
    <div>
      <MonthNav month={month} onChange={setMonth} />
      {current && <Questions reloadKey={reloadKey} onChanged={onChanged} />}
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <DrawCard data={data} onDraw={() => setShowDraw(true)} />
          <MoneyCard data={data} onChange={reload} />
          <MarketingCard month={month} data={data} onSaved={reload} />
          <Attention data={data} />
          <Draws month={month} reloadKey={reloadKey} onChange={changed} />
        </>
      )}

      {showDraw && data && (
        <DrawSheet
          suggested={data.draw.leftToDraw}
          onClose={() => setShowDraw(false)}
          onSaved={() => {
            setShowDraw(false)
            changed()
          }}
        />
      )}
    </div>
  )
}

// One answer: how much she can take now. Once the salary is taken, it shrinks to a single quiet line.
function DrawCard({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const d = data.draw

  if (d.salary <= 0) {
    return (
      <Card>
        <Muted>עוד אין החודש הזמנות עם שעות עבודה, אז עוד אין משכורת לחשב.</Muted>
      </Card>
    )
  }

  if (d.leftToDraw <= 0 && d.alreadyDrawn > 0) {
    return (
      <Card style={{ background: 'var(--success-bg)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 16 }}>משכת {whole(d.alreadyDrawn)} החודש ✓</span>
        <button type="button" style={linkButtonStyle} onClick={onDraw}>
          משכתי עוד
        </button>
      </Card>
    )
  }

  const partial = d.canPay < d.salary - 1
  return (
    <div style={{ background: d.leftToDraw > 0 ? 'var(--success-bg)' : 'var(--warning-bg)', borderRadius: 16, padding: 16, marginBottom: 12 }}>
      <div style={{ fontSize: 15 }}>אפשר למשוך עכשיו</div>
      <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25 }}>{whole(d.leftToDraw)}</div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
        מתוך משכורת {whole(d.salary)}
        {d.alreadyDrawn > 0 ? ` · משכת ${whole(d.alreadyDrawn)}` : ''}
      </div>
      {partial && <div style={{ fontSize: 14, marginTop: 4 }}>הכסף של החודש מכסה {whole(d.canPay)} מהמשכורת.</div>}
      <button type="button" style={{ ...secondaryButtonStyle, marginTop: 10 }} onClick={onDraw}>
        משכתי
      </button>
    </div>
  )
}

// The month's money in four lines; the details of "set aside" open on demand.
function MoneyCard({ data, onChange }: { data: Month; onChange: () => void }) {
  const d = data.draw
  const [open, setOpen] = useState(false)
  const setAside = d.vatToSetAside + d.recurringStillDue + d.marketingPlanned + d.safetyBuffer
  const due = formatOrderDate(data.account.vatDueDate).slice(0, 5)

  return (
    <Card>
      <Row label="נכנס" value={<span style={{ color: 'var(--success)' }}>{whole(d.received - d.refunded)}</span>} />
      <Row label="יצא" value={whole(-d.paid)} />
      <Row label="בצד (מע״מ, קבועים, שיווק)" value={whole(-setAside)} />
      <div style={{ background: 'var(--canvas)', borderRadius: 8, padding: '6px 10px', margin: '6px 0 2px' }}>
        <Row label="פנוי" value={whole(d.freeForSalary)} strong />
      </div>
      <button type="button" style={linkButtonStyle} onClick={() => setOpen((o) => !o)}>
        {open ? 'הסתרת הפירוט ▴' : 'פירוט ▾'}
      </button>
      {open && (
        <div style={{ marginTop: 4 }}>
          <Row label={`מע״מ (לתשלום עד ${due})`} value={whole(-d.vatToSetAside)} />
          <Row label="תשלומים קבועים שעוד ירדו" value={whole(-d.recurringStillDue)} />
          {data.recurring.map((o) => (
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
          <Row label="שיווק שעוד מתוכנן" value={whole(-d.marketingPlanned)} />
          {d.safetyBuffer > 0 && <Row label="כרית ביטחון" value={whole(-d.safetyBuffer)} />}
          <Muted>
            רק הכסף של החודש נספר. תשלום מע״מ על תקופה קודמת לא יורד כאן, כי שמת אותו בצד בחודשים הקודמים.
            {data.vat.expensesWithUnknownVat > 0 ? ` ${data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע, אז המע״מ משוער.` : ''}
          </Muted>
        </div>
      )}
    </Card>
  )
}

// This month's marketing against its budget, and next month's budget with a suggestion from expected sales.
function MarketingCard({ month, data, onSaved }: { month: string; data: Month; onSaved: () => void }) {
  const m = data.marketing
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

  const basis = `${m.percent}% מהמכירות ${m.fromLastYear ? `של ${monthLabel(m.nextMonth)} בשנה שעברה` : 'של 3 החודשים האחרונים (ממוצע)'}`

  return (
    <>
      <SectionTitle>שיווק</SectionTitle>
      <Card>
        {m.budget !== null ? (
          <>
            <Row label={monthLabel(month)} value={`${whole(m.spent)} מתוך ${whole(m.budget)}`} />
            <div style={{ height: 8, background: 'var(--canvas)', borderRadius: 4, margin: '4px 0 8px' }}>
              <div style={{ width: `${used * 100}%`, height: 8, borderRadius: 4, background: used >= 1 ? 'var(--danger)' : '#b7b1ee' }} />
            </div>
          </>
        ) : (
          <Row
            label={monthLabel(month)}
            value={
              <button type="button" style={linkButtonStyle} onClick={() => edit(month, m.suggestedBudget)}>
                {m.spent > 0 ? `הוצא ${whole(m.spent)} · ` : ''}לקבוע תקציב
              </button>
            }
          />
        )}
        <Row
          label={monthLabel(m.nextMonth)}
          value={
            <button type="button" style={linkButtonStyle} onClick={() => edit(m.nextMonth, m.nextBudget ?? m.nextSuggested)}>
              {m.nextBudget !== null ? `${whole(m.nextBudget)} · לשנות` : m.nextSuggested !== null ? `הצעה ${whole(m.nextSuggested)} · לקבוע` : 'לקבוע'}
            </button>
          }
        />
        {m.nextBudget === null && m.nextSuggested !== null && <Muted>ההצעה: {basis}.</Muted>}
        {m.budget !== null && editing === null && (
          <button type="button" style={{ ...linkButtonStyle, marginTop: 4 }} onClick={() => edit(month, m.budget)}>
            לשנות את התקציב של {monthLabel(month)}
          </button>
        )}
        {editing && (
          <div style={{ marginTop: 8 }}>
            <label style={fieldLabelStyle}>תקציב ל{monthLabel(editing)}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} autoFocus />
              <button type="button" style={primaryButtonStyle} onClick={() => void save()}>
                שמירה
              </button>
              <button type="button" style={secondaryButtonStyle} onClick={() => setEditing(null)}>
                ביטול
              </button>
            </div>
            <ErrorText>{error}</ErrorText>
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
              {formatOrderDate(d.date)} {d.fromBank ? <Muted>· מהבנק</Muted> : null}
            </span>
            <span>{formatMoney(d.amount)}</span>
            <button
              type="button"
              style={linkButtonStyle}
              onClick={() =>
                void deleteDraw(d.id).then(() => {
                  reload()
                  onChange()
                })
              }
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
    <Sheet title="משכתי משכורת" onClose={onClose}>
      <label style={fieldLabelStyle}>תאריך</label>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={fieldInputStyle} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>סכום</label>
      <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
      <Muted>אם ההעברה כבר הופיעה בבנק, היא מתחברת לכאן לבד ולא נספרת פעמיים.</Muted>
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
    </Sheet>
  )
}
