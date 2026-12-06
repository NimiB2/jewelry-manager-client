import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid, setBudget } from './api'
import { BUCKET_NAMES } from './types'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, thisMonth, useLoad } from './ui'

// The month at a glance: how much she can take, what came in, where the money went.
export function MonthView({ reloadKey }: { reloadKey: number }) {
  const [month, setMonth] = useState(thisMonth())
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [showDraw, setShowDraw] = useState(false)

  return (
    <div>
      <MonthNav month={month} onChange={setMonth} />
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <DrawCard data={data} onDraw={() => setShowDraw(true)} />

          {data.inboxCount > 0 && (
            <Card onClick={() => navigate('/finances/inbox')} style={{ background: 'var(--warning-bg)' }}>
              <Row label={<strong>דורש טיפול</strong>} value={<strong>{data.inboxCount}</strong>} />
              <Muted>דברים שהמערכת לא הצליחה לסדר לבד. לחיצה פותחת את הרשימה.</Muted>
            </Card>
          )}
          {data.storeOrderAlerts > 0 && (
            <Card onClick={() => navigate('/orders')} style={{ background: 'var(--warning-bg)' }}>
              <Row label="הזמנות שהשתנו בחנות" value={data.storeOrderAlerts} />
              <Muted>ההכנסה שלהן לא מתעדכנת לבד. כדאי לבדוק אותן.</Muted>
            </Card>
          )}

          <SectionTitle>הכנסות</SectionTitle>
          <Card>
            <Row label={`נמכר (${data.ordersSold} הזמנות)`} value={formatMoney(data.sold)} />
            <Row label="נכנס בפועל" value={formatMoney(data.received)} />
            {data.refunded > 0 && <Row label="הוחזר ללקוחות" value={formatMoney(-data.refunded)} />}
            <SoldOrders data={data} />
          </Card>

          <SectionTitle>הוצאות</SectionTitle>
          <Card>
            {data.buckets.map((b) => (
              <BucketRow key={b.bucket} bucket={b} />
            ))}
            <div style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 6 }}>
              <Row label="סה״כ הוצאות" value={formatMoney(data.expenses)} strong />
              {data.vatPaymentsThisMonth > 0 && <Row label={<Muted>תשלומי מע״מ (לא נספרים כהוצאה)</Muted>} value={formatMoney(data.vatPaymentsThisMonth)} />}
            </div>
            <button type="button" style={linkButtonStyle} onClick={() => navigate('/finances/expenses')}>
              לכל ההוצאות
            </button>
          </Card>

          <Card>
            <Row label="רווח החודש (בלי מע״מ)" value={formatMoney(data.profit)} strong />
          </Card>

          <Marketing month={month} data={data} onSaved={reload} />

          <SectionTitle action={<button type="button" style={linkButtonStyle} onClick={() => navigate('/finances/accountant')}>דוחות מע״מ</button>}>
            מע״מ החודש (הערכה)
          </SectionTitle>
          <Card>
            <Row label="מע״מ על המכירות" value={formatMoney(data.vat.onSales)} />
            <Row label="מע״מ על ההוצאות" value={formatMoney(-data.vat.onExpenses)} />
            <Row label="לשים בצד" value={formatMoney(Math.max(0, data.vat.owed))} strong />
            {data.vat.expensesWithUnknownVat > 0 && (
              <Muted>{data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע (חסרה קבלה או שלא נקראה). ההערכה נמוכה מהאמת.</Muted>
            )}
          </Card>

          {(data.material.expected > 0 || data.material.actual > 0) && (
            <>
              <SectionTitle>עלות חומר</SectionTitle>
              <Card>
                <Row label="צפוי לפי ההזמנות שנמכרו" value={formatMoney(data.material.expected)} />
                <Row label="נקנה בפועל (עלות הזמנות)" value={formatMoney(data.material.actual)} />
                {data.material.ordersWithoutExpectation > 0 && (
                  <Muted>{data.material.ordersWithoutExpectation} הזמנות בלי עלות צפויה (נוצרו לפני שהתחלנו לשמור אותה).</Muted>
                )}
              </Card>
            </>
          )}

          {data.recurring.length > 0 && (
            <>
              <SectionTitle action={<button type="button" style={linkButtonStyle} onClick={() => navigate('/finances/recurring')}>ניהול</button>}>
                הוצאות קבועות החודש
              </SectionTitle>
              <Card>
                {data.recurring.map((o) => (
                  <div key={o.chargeId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ flex: 1 }}>
                      <div>{o.description}</div>
                      <Muted>
                        {formatOrderDate(o.dueDate)} · {o.state === 'ARRIVED' ? 'הגיע' : o.state === 'MISSING' ? 'לא הגיע' : 'צפוי'}
                      </Muted>
                    </div>
                    <span>{formatMoney(o.actualAmount ?? o.expectedAmount)}</span>
                    {o.state !== 'ARRIVED' && o.paidOutsideBank && (
                      <button
                        type="button"
                        style={{ ...secondaryButtonStyle, minHeight: 34 }}
                        onClick={() => void markRecurringPaid(o.chargeId, o.dueDate, null).then(reload)}
                      >
                        שולם
                      </button>
                    )}
                  </div>
                ))}
              </Card>
            </>
          )}

          <Draws month={month} reloadKey={reloadKey} onChange={reload} />
        </>
      )}

      {showDraw && data && (
        <DrawSheet
          suggested={data.draw.safeToDraw}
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

function DrawCard({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const [open, setOpen] = useState(false)
  const d = data.draw
  return (
    <Card style={{ textAlign: 'center', padding: 18 }}>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>אפשר למשוך החודש (הערכה)</div>
      <div style={{ fontSize: 34, fontWeight: 800, color: d.safeToDraw > 0 ? 'var(--success)' : 'var(--text)', margin: '4px 0' }}>
        {formatMoney(d.safeToDraw)}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
        <button type="button" style={secondaryButtonStyle} onClick={() => setOpen((o) => !o)}>
          {open ? 'הסתרת הפירוט' : 'איך זה חושב?'}
        </button>
        <button type="button" style={primaryButtonStyle} onClick={onDraw}>
          רשמתי משיכה
        </button>
      </div>
      {open && (
        <div style={{ textAlign: 'right', marginTop: 12 }}>
          <Row label="נכנס החודש" value={formatMoney(d.received)} />
          {d.refunded > 0 && <Row label="החזרים ללקוחות" value={formatMoney(-d.refunded)} />}
          <Row label="הוצאות ששולמו" value={formatMoney(-d.paid)} />
          <Row label="מע״מ לשים בצד" value={formatMoney(-d.vatToSetAside)} />
          <Row label="קבועות שעוד יחויבו החודש" value={formatMoney(-d.recurringStillDue)} />
          <Row label="כבר נמשך" value={formatMoney(-d.alreadyDrawn)} />
          {d.safetyBuffer > 0 && <Row label="כרית ביטחון" value={formatMoney(-d.safetyBuffer)} />}
          <Row label="אפשר למשוך" value={formatMoney(d.safeToDraw)} strong />
          <Muted>ההערכה לא מחליפה את רואה החשבון. מקדמות מס וביטוח לאומי נכנסות כהוצאות קבועות.</Muted>
        </div>
      )}
    </Card>
  )
}

function BucketRow({ bucket }: { bucket: Month['buckets'][number] }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer' }}>
        <Row label={`${open ? '▾' : '▸'} ${BUCKET_NAMES[bucket.bucket]}`} value={formatMoney(bucket.total)} />
      </button>
      {open &&
        (bucket.categories.length === 0 ? (
          <Muted style={{ paddingInlineStart: 18 }}>אין הוצאות</Muted>
        ) : (
          bucket.categories.map((c) => (
            <div key={c.categoryId ?? 'none'} style={{ paddingInlineStart: 18 }}>
              <Row label={<Muted>{`${c.name} (${c.count})`}</Muted>} value={<Muted>{formatMoney(c.total)}</Muted>} />
            </div>
          ))
        ))}
    </div>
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

function Marketing({ month, data, onSaved }: { month: string; data: Month; onSaved: () => void }) {
  const m = data.marketing
  const [amount, setAmount] = useState(String(m.budget ?? m.suggestedBudget ?? ''))
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const value = Number(amount)
    if (!Number.isFinite(value) || value < 0) return setError('צריך סכום')
    try {
      await setBudget(month, value)
      setEditing(false)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  const used = m.budget && m.budget > 0 ? Math.min(1, m.spent / m.budget) : 0
  return (
    <>
      <SectionTitle>שיווק וקידום</SectionTitle>
      <Card>
        {m.budget === null || editing ? (
          <div>
            <label style={fieldLabelStyle}>תקציב השיווק לחודש הזה{m.suggestedBudget !== null && !editing ? ` (בחודש הקודם: ${formatMoney(m.suggestedBudget)})` : ''}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={fieldInputStyle} />
              <button type="button" style={primaryButtonStyle} onClick={() => void save()}>
                שמירה
              </button>
            </div>
            <ErrorText>{error}</ErrorText>
          </div>
        ) : (
          <>
            <Row label="תקציב" value={formatMoney(m.budget)} />
            <Row label="הוצא" value={formatMoney(m.spent)} />
            <div style={{ height: 8, background: 'var(--canvas)', borderRadius: 4, margin: '6px 0' }}>
              <div style={{ width: `${used * 100}%`, height: 8, borderRadius: 4, background: used >= 1 ? 'var(--danger)' : 'var(--accent)' }} />
            </div>
            <Row label="נשאר" value={formatMoney(m.remaining ?? 0)} strong />
            <button type="button" style={linkButtonStyle} onClick={() => setEditing(true)}>
              שינוי התקציב
            </button>
          </>
        )}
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
