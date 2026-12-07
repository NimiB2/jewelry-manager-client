import { useState } from 'react'
import { formatOrderDate, todayIso } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { navigate } from '../shell/useRoute'
import { addDraw, deleteDraw, getDraws, getMonth, markRecurringPaid, setBudget } from './api'
import { Questions } from './Questions'
import { BUCKET_NAMES } from './types'
import type { Month } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, Sheet, monthBounds, monthLabel, thisMonth, useLoad } from './ui'

// The month as she wants to see it: a question if there is one, how much is hers, and where the money went.
// Calm words, round numbers, no minus signs; the details are one tap away for whoever wants them.
export function MonthView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const [month, setMonth] = useState(thisMonth())
  const { data, error, reload } = useLoad(() => getMonth(month), [month, reloadKey])
  const [showDraw, setShowDraw] = useState(false)
  const [details, setDetails] = useState(false)
  const current = month === thisMonth()

  return (
    <div>
      <MonthNav month={month} onChange={setMonth} />
      {current && <Questions reloadKey={reloadKey} onChanged={onChanged} />}
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <Greeting data={data} current={current} />
          <Hers data={data} onDraw={() => setShowDraw(true)} />
          <WhereItWent data={data} />
          <MarketingLine month={month} data={data} onSaved={reload} />

          <button type="button" style={{ ...linkButtonStyle, fontSize: 15, margin: '12px 0' }} onClick={() => setDetails((d) => !d)}>
            {details ? 'פחות פרטים' : 'עוד פרטים על החודש'}
          </button>
          {details && <Details month={month} data={data} reloadKey={reloadKey} onChange={reload} />}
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

function Greeting({ data, current }: { data: Month; current: boolean }) {
  const orders = data.ordersSold === 0 ? 'עוד לא נכנסו הזמנות' : data.ordersSold === 1 ? 'נכנסה הזמנה אחת' : `נכנסו ${data.ordersSold} הזמנות`
  return (
    <div style={{ margin: '4px 2px 14px' }}>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>{current ? `${monthLabel(data.month)} עד עכשיו` : monthLabel(data.month)}</div>
      <div style={{ fontSize: 18, fontWeight: 600 }}>
        {data.profit > 0 ? 'חודש טוב. ' : ''}
        {orders}.
      </div>
    </div>
  )
}

function Hers({ data, onDraw }: { data: Month; onDraw: () => void }) {
  const d = data.draw
  const nothingYet = d.safeToDraw <= 0
  return (
    <div style={{ background: nothingYet ? 'var(--canvas)' : 'var(--success-bg)', borderRadius: 16, padding: 18, textAlign: 'center', marginBottom: 16 }}>
      {nothingYet ? (
        <>
          <div style={{ fontSize: 16 }}>החודש עוד אין מה למשוך</div>
          <div style={{ fontSize: 14, color: 'var(--text-muted)', marginTop: 4 }}>הכסף שנכנס כבר מכסה את ההוצאות. זה ישתנה כשייכנסו עוד הזמנות.</div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 15, color: 'var(--success)' }}>את יכולה למשוך לעצמך</div>
          <div style={{ fontSize: 38, fontWeight: 700, color: 'var(--success)', lineHeight: 1.25 }}>{formatMoney(Math.floor(d.safeToDraw))}</div>
          <div style={{ fontSize: 14, color: 'var(--success)' }}>ובעסק נשאר {formatMoney(Math.round(d.staysInBusiness))}</div>
        </>
      )}
      <button type="button" style={{ ...secondaryButtonStyle, marginTop: 12 }} onClick={onDraw}>
        משכתי משכורת
      </button>
      {d.alreadyDrawn > 0 && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>כבר משכת החודש {formatMoney(d.alreadyDrawn)}</div>}
    </div>
  )
}

// One bar instead of a table: every shekel that came in, and where it went.
function WhereItWent({ data }: { data: Month }) {
  const d = data.draw
  const total = d.received - d.refunded
  if (total <= 0) return <Card><Muted>עוד לא נכנס כסף החודש.</Muted></Card>

  const parts = [
    { label: 'שילמת על חומרים ועל העסק', value: d.paid, color: '#b9b7ae' },
    { label: 'מע״מ ששמנו בצד בשבילך', value: d.vatToSetAside, color: '#f5c77a' },
    { label: 'תשלומים קבועים שעוד יגיעו', value: d.recurringStillDue, color: '#cdc9f5' },
    { label: 'כבר משכת', value: d.alreadyDrawn, color: '#9fc4ec' },
    { label: 'נשאר בעסק', value: Math.max(0, d.staysInBusiness - d.vatToSetAside - d.recurringStillDue), color: '#e3e1da' },
    { label: 'שלך', value: d.safeToDraw, color: '#6fcfaa', strong: true },
  ].filter((p) => p.value > 0.5)
  const sum = parts.reduce((a, p) => a + p.value, 0) || 1

  return (
    <Card>
      <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 8 }}>מכל {formatMoney(Math.round(total))} שנכנסו החודש:</div>
      <div style={{ display: 'flex', height: 22, borderRadius: 11, overflow: 'hidden', marginBottom: 12 }}>
        {parts.map((p) => (
          <div key={p.label} style={{ width: `${(p.value / sum) * 100}%`, background: p.color }} />
        ))}
      </div>
      {parts.map((p) => (
        <div key={p.label} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 15, fontWeight: p.strong ? 700 : 400 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: p.color, flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{p.label}</span>
          <span>{formatMoney(Math.round(p.value))}</span>
        </div>
      ))}
    </Card>
  )
}

function MarketingLine({ month, data, onSaved }: { month: string; data: Month; onSaved: () => void }) {
  const m = data.marketing
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState('')
  if (m.budget === null && !editing) return null

  async function save() {
    if (amount === '' || Number(amount) < 0) return
    await setBudget(month, Number(amount))
    setEditing(false)
    onSaved()
  }

  const used = m.budget && m.budget > 0 ? Math.min(1, m.spent / m.budget) : 0
  return (
    <Card>
      {editing ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="תקציב שיווק" style={fieldInputStyle} />
          <button type="button" style={primaryButtonStyle} onClick={() => void save()}>
            שמירה
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => { setAmount(String(m.budget ?? '')); setEditing(true) }} style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer' }}>
          <div style={{ fontSize: 15 }}>
            שיווק: {(m.remaining ?? 0) >= 0 ? `נשארו עוד ${formatMoney(Math.round(m.remaining ?? 0))}` : `עברת את התקציב ב-${formatMoney(Math.round(-(m.remaining ?? 0)))}`}
          </div>
          <div style={{ height: 8, background: 'var(--canvas)', borderRadius: 4, marginTop: 6 }}>
            <div style={{ width: `${used * 100}%`, height: 8, borderRadius: 4, background: used >= 1 ? 'var(--danger)' : '#b7b1ee' }} />
          </div>
        </button>
      )}
    </Card>
  )
}

// Everything else about the month, for whoever wants to look.
function Details({ month, data, reloadKey, onChange }: { month: string; data: Month; reloadKey: number; onChange: () => void }) {
  return (
    <>
      <SectionTitle>הכנסות</SectionTitle>
      <Card>
        <Row label={`נמכר (${data.ordersSold} הזמנות)`} value={formatMoney(data.sold)} />
        <Row label="נכנס בפועל" value={formatMoney(data.received)} />
        {data.refunded > 0 && <Row label="הוחזר ללקוחות" value={formatMoney(data.refunded)} />}
        <SoldOrders data={data} />
      </Card>

      <SectionTitle>לאן הלך הכסף</SectionTitle>
      <Card>
        {data.buckets.map((b) => (
          <BucketRow key={b.bucket} bucket={b} />
        ))}
        <Row label="רווח החודש (בלי מע״מ)" value={formatMoney(data.profit)} strong />
        {data.vat.expensesWithUnknownVat > 0 && <Muted>{data.vat.expensesWithUnknownVat} הוצאות בלי מע״מ ידוע, אז המע״מ כאן משוער.</Muted>}
      </Card>

      {(data.material.expected > 0 || data.material.actual > 0) && (
        <>
          <SectionTitle>עלות חומר</SectionTitle>
          <Card>
            <Row label="צפוי לפי ההזמנות" value={formatMoney(data.material.expected)} />
            <Row label="נקנה בפועל" value={formatMoney(data.material.actual)} />
          </Card>
        </>
      )}

      {data.recurring.length > 0 && (
        <>
          <SectionTitle>תשלומים קבועים</SectionTitle>
          <Card>
            {data.recurring.map((o) => (
              <div key={o.chargeId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1 }}>
                  <div>{o.description}</div>
                  <Muted>
                    {formatOrderDate(o.dueDate)} · {o.state === 'ARRIVED' ? 'שולם' : o.state === 'MISSING' ? 'לא הגיע' : 'עוד יגיע'}
                  </Muted>
                </div>
                <span>{formatMoney(o.actualAmount ?? o.expectedAmount)}</span>
                {o.state !== 'ARRIVED' && o.paidOutsideBank && (
                  <button type="button" style={{ ...secondaryButtonStyle, minHeight: 34 }} onClick={() => void markRecurringPaid(o.chargeId, o.dueDate, null).then(onChange)}>
                    שולם
                  </button>
                )}
              </div>
            ))}
          </Card>
        </>
      )}

      <Draws month={month} reloadKey={reloadKey} onChange={onChange} />
      <button type="button" style={linkButtonStyle} onClick={() => navigate('/finances/expenses')}>
        לכל ההוצאות
      </button>
    </>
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
