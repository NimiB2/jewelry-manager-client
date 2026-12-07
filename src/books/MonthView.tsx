import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid, setBudget } from './api'
import { Questions } from './Questions'
import { BUCKET_NAMES } from './types'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, thisMonth, useLoad } from './ui'

const hoursFormat = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 })
const whole = (n: number) => formatMoney(Math.round(n))

// The month in four plain questions: what is my salary, what came in, what went out, what is set aside.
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
          <Salary data={data} onDraw={() => setShowDraw(true)} />

          <SectionTitle>נכנס</SectionTitle>
          <Card>
            <Row label={data.ordersSold === 1 ? 'הזמנה אחת' : `${data.ordersSold} הזמנות`} value={whole(data.sold)} strong />
            {Math.round(data.received) !== Math.round(data.sold) && <Row label={<Muted>מזה נכנס כבר לחשבון</Muted>} value={<Muted>{whole(data.received)}</Muted>} />}
            {data.refunded > 0 && <Row label={<Muted>הוחזר ללקוחות</Muted>} value={<Muted>{whole(data.refunded)}</Muted>} />}
            <SoldOrders data={data} />
          </Card>

          <SectionTitle>יצא</SectionTitle>
          {data.buckets.map((b) => (
            <BucketCard key={b.bucket} month={month} data={data} bucket={b} onSaved={reload} />
          ))}
          <Card>
            <Row label="סה״כ יצא" value={whole(data.expenses)} strong />
          </Card>

          <SectionTitle>שמים בצד</SectionTitle>
          <Card>
            <Row label="מע״מ של החודש (הולך לרשויות)" value={whole(Math.max(0, data.vat.owed))} />
            <Row label="תשלומים קבועים שעוד יגיעו" value={whole(data.draw.recurringStillDue)} />
            {data.draw.safetyBuffer > 0 && <Row label="כרית ביטחון" value={whole(data.draw.safetyBuffer)} />}
            {data.vat.expensesWithUnknownVat > 0 && <Muted>{data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע, אז המע״מ משוער.</Muted>}
            <Recurring data={data} onChange={reload} />
          </Card>

          <Card>
            <Row label="רווח החודש (בלי מע״מ)" value={whole(data.profit)} strong />
          </Card>

          <Draws month={month} reloadKey={reloadKey} onChange={reload} />
        </>
      )}

      {showDraw && data && (
        <DrawSheet
          suggested={Math.min(data.salary.amount, data.draw.safeToDraw)}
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

// Her salary is what her hours earned. Underneath, in one line: is there money for it, and how much more there is.
function Salary({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const [open, setOpen] = useState(false)
  const s = data.salary
  const d = data.draw
  const free = d.safeToDraw
  const enough = free >= s.amount - 1
  const ok = enough && s.amount > 0

  return (
    <div style={{ background: ok ? 'var(--success-bg)' : 'var(--warning-bg)', borderRadius: 16, padding: 16, marginBottom: 6 }}>
      <div style={{ fontSize: 15, color: ok ? 'var(--success)' : 'var(--text)' }}>המשכורת שלך החודש</div>
      <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25, color: ok ? 'var(--success)' : 'var(--text)' }}>{whole(s.amount)}</div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
        {s.hours > 0 ? `על ${hoursFormat.format(s.hours)} שעות עבודה · ${whole(s.rate)} לשעה` : 'עוד אין הזמנות עם שעות עבודה החודש'}
      </div>

      <div style={{ borderTop: '1px solid var(--border)', marginTop: 10, paddingTop: 10, fontSize: 15 }}>
        {s.amount <= 0 ? (
          free > 0 ? <>אפשר למשוך עד {whole(free)}</> : <>כרגע אין כסף פנוי למשיכה</>
        ) : enough ? (
          <>
            יש בעסק מספיק כסף ✓
            {free - s.amount > 50 && <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>ואם תרצי, אפשר למשוך עד {whole(free)}</div>}
          </>
        ) : (
          <>
            כרגע יש כסף רק ל-{whole(Math.max(0, free))} מתוך המשכורת
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>השאר יתפנה כשייכנסו עוד תשלומים</div>
          </>
        )}
        {d.alreadyDrawn > 0 && <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>כבר משכת החודש {whole(d.alreadyDrawn)}</div>}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button type="button" style={secondaryButtonStyle} onClick={onDraw}>
          משכתי משכורת
        </button>
        <button type="button" style={{ ...linkButtonStyle, fontSize: 14 }} onClick={() => setOpen((o) => !o)}>
          {open ? 'הסתרה' : 'איך זה חושב?'}
        </button>
      </div>

      {open && (
        <div style={{ background: 'var(--surface)', borderRadius: 10, padding: 12, marginTop: 10, fontSize: 14, lineHeight: 1.7 }}>
          <div>
            <strong>המשכורת</strong> היא השעות שעבדת על ההזמנות של החודש, כפול התעריף לשעה שהמחירים בנויים עליו.
          </div>
          <div style={{ marginTop: 8 }}>
            <strong>כמה כסף פנוי:</strong> נכנס לחשבון {whole(d.received - d.refunded)}, יצא {whole(d.paid)}, שמנו בצד מע״מ {whole(d.vatToSetAside)}
            {d.recurringStillDue > 0 ? ` ותשלומים קבועים שעוד יגיעו ${whole(d.recurringStillDue)}` : ''}
            {d.alreadyDrawn > 0 ? `, וכבר משכת ${whole(d.alreadyDrawn)}` : ''}
            {d.safetyBuffer > 0 ? `, וכרית ביטחון ${whole(d.safetyBuffer)}` : ''}. מה שנשאר: {whole(free)}.
          </div>
          <div style={{ marginTop: 8, color: 'var(--text-muted)' }}>הערכה בלבד. מקדמות מס וביטוח לאומי נכנסות כתשלומים קבועים.</div>
        </div>
      )}
    </div>
  )
}

// One bucket: its total, and on a tap the categories inside it with their amounts.
function BucketCard({ month, data, bucket, onSaved }: { month: string; data: Month; bucket: Month['buckets'][number]; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const marketing = bucket.bucket === 'MARKETING'
  const orderCosts = bucket.bucket === 'ORDER_COSTS'
  const m = data.marketing

  return (
    <Card style={{ padding: '10px 12px', marginBottom: 6 }}>
      <button type="button" onClick={() => setOpen((o) => !o)} style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer' }} aria-expanded={open}>
        <Row
          label={
            <span>
              {open ? '▾' : '◂'} {BUCKET_NAMES[bucket.bucket]}
              {marketing && m.budget !== null && <Muted> · נשארו {whole(m.remaining ?? 0)}</Muted>}
            </span>
          }
          value={<strong>{whole(bucket.total)}</strong>}
        />
      </button>
      {open && (
        <div style={{ paddingInlineStart: 18, paddingTop: 4 }}>
          {bucket.categories.length === 0 && <Muted>אין הוצאות החודש</Muted>}
          {bucket.categories.map((c) => (
            <Row key={c.categoryId ?? 'none'} label={<Muted>{`${c.name} (${c.count})`}</Muted>} value={<Muted>{whole(c.total)}</Muted>} />
          ))}
          {orderCosts && data.material.expected > 0 && (
            <Row label={<Muted>לפי המחירון ההזמנות היו צריכות חומר ב-</Muted>} value={<Muted>{whole(data.material.expected)}</Muted>} />
          )}
          {marketing && <MarketingBudget month={month} data={data} onSaved={onSaved} />}
        </div>
      )}
    </Card>
  )
}

function MarketingBudget({ month, data, onSaved }: { month: string; data: Month; onSaved: () => void }) {
  const m = data.marketing
  const [amount, setAmount] = useState(String(m.budget ?? m.suggestedBudget ?? ''))
  async function save() {
    if (amount === '' || Number(amount) < 0) return
    await setBudget(month, Number(amount))
    onSaved()
  }
  return (
    <div style={{ marginTop: 8 }}>
      <label style={fieldLabelStyle}>תקציב שיווק לחודש</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
        <button type="button" style={primaryButtonStyle} onClick={() => void save()}>
          שמירה
        </button>
      </div>
    </div>
  )
}

function Recurring({ data, onChange }: { data: Month; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  if (data.recurring.length === 0) return null
  return (
    <>
      <button type="button" style={linkButtonStyle} onClick={() => setOpen((o) => !o)}>
        {open ? 'הסתרת התשלומים הקבועים' : `התשלומים הקבועים של החודש (${data.recurring.length})`}
      </button>
      {open &&
        data.recurring.map((o) => (
          <div key={o.chargeId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid var(--border)' }}>
            <div style={{ flex: 1 }}>
              <div>{o.description}</div>
              <Muted>
                {formatOrderDate(o.dueDate)} · {o.state === 'ARRIVED' ? 'ירד מהחשבון ✓' : o.state === 'MISSING' ? 'לא ירד' : 'עוד יירד'}
              </Muted>
            </div>
            <span>{whole(o.actualAmount ?? o.expectedAmount)}</span>
            {o.state !== 'ARRIVED' && o.paidOutsideBank && (
              <button type="button" style={{ ...secondaryButtonStyle, minHeight: 34 }} onClick={() => void markRecurringPaid(o.chargeId, o.dueDate, null).then(onChange)}>
                שולם
              </button>
            )}
          </div>
        ))}
    </>
  )
}

function SoldOrders({ data }: { data: Month }) {
  const [open, setOpen] = useState(false)
  if (data.soldOrders.length === 0) return null
  return (
    <>
      <button type="button" style={linkButtonStyle} onClick={() => setOpen((o) => !o)}>
        {open ? 'הסתרת ההזמנות' : 'ההזמנות של החודש'}
      </button>
      {open &&
        data.soldOrders.map((o) => (
          <div
            key={o.incomeId}
            onClick={() => o.orderId && navigate(`/orders/${o.orderId}`)}
            style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderTop: '1px solid var(--border)', cursor: o.orderId ? 'pointer' : undefined }}
          >
            <span>
              {o.description}
              <br />
              <Muted>
                {formatOrderDate(o.date)}
                {o.orderId && o.received < o.amount ? ` · נכנס ${formatMoney(o.received)}` : ''}
              </Muted>
            </span>
            <span>{formatMoney(o.amount)}</span>
          </div>
        ))}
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
