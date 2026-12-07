import { useState } from 'react'
import { formatMoney } from '../products/format'
import { linkButtonStyle } from '../products/productStyles'
import { chipStyle } from '../finances/styles'
import { navigate } from '../shell/useRoute'
import { getEarnings } from './api'
import type { Earnings } from './types'
import { Card, ErrorText, MonthNav, Muted, Row, SectionTitle, thisMonth, useLoad } from './ui'

const whole = (n: number) => formatMoney(Math.round(n))
const hoursFormat = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 })

// "How much did I earn": the salary her hours earned, and the profit of the business before and after it.
// A month, or the whole year with one tap.
export function EarningsView({ reloadKey }: { reloadKey: number }) {
  const [month, setMonth] = useState(thisMonth())
  const [wholeYear, setWholeYear] = useState(false)
  const year = Number(month.slice(0, 4))
  const monthNumber = Number(month.slice(5, 7))
  const { data, error } = useLoad(() => getEarnings(year, wholeYear ? null : monthNumber), [month, wholeYear, reloadKey])
  const before = wholeYear ? 'לעומת השנה הקודמת' : 'לעומת החודש הקודם'

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        <button type="button" style={chipStyle(!wholeYear)} onClick={() => setWholeYear(false)}>
          חודש
        </button>
        <button type="button" style={chipStyle(wholeYear)} onClick={() => setWholeYear(true)}>
          כל {year}
        </button>
      </div>
      {!wholeYear && <MonthNav month={month} onChange={setMonth} />}
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Muted>טוען...</Muted>}
      {data && (
        <>
          <SalaryCard data={data} before={before} />
          <Profit data={data} />
          {data.previous && <Compare data={data} before={before} />}
        </>
      )}
    </div>
  )
}

function SalaryCard({ data, before }: { data: Earnings; before: string }) {
  const [open, setOpen] = useState(false)
  const change = data.previous ? data.salary - data.previous.salary : null
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ fontSize: 15, color: 'var(--text-muted)' }}>המשכורת שמגיעה לך</div>
      <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.25 }}>{whole(data.salary)}</div>
      <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
        {data.hours > 0 ? `${hoursFormat.format(data.hours)} שעות עבודה × ${whole(data.rate)} לשעה` : 'אין הזמנות עם שעות עבודה בתקופה'}
        {change !== null && Math.abs(change) >= 1 && (
          <span style={{ color: change > 0 ? 'var(--success)' : 'var(--danger)' }}>
            {' · '}
            {change > 0 ? '▲' : '▼'} {whole(Math.abs(change))} {before}
          </span>
        )}
      </div>
      {data.orders.length > 0 && (
        <>
          <button type="button" style={{ ...linkButtonStyle, fontSize: 14, marginTop: 6 }} onClick={() => setOpen((o) => !o)}>
            {open ? 'הסתרה' : `${data.orders.length} הזמנות ושעות ›`}
          </button>
          {open &&
            data.orders.map((o) => (
              <button
                key={o.orderId}
                type="button"
                onClick={() => navigate(`/orders/${o.orderId}`)}
                style={{ all: 'unset', display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderTop: '1px solid var(--border)', cursor: 'pointer', fontSize: 14 }}
              >
                <span>
                  הזמנה {o.number}
                  {o.customer ? ` · ${o.customer}` : ''}
                </span>
                <span style={{ whiteSpace: 'nowrap' }}>
                  <Muted>
                    {hoursFormat.format(o.hours)} ש׳ × {whole(o.rate)} ={' '}
                  </Muted>
                  {whole(o.salary)}
                </span>
              </button>
            ))}
        </>
      )}
    </Card>
  )
}

// The profit, line under line: sales, less the VAT that is not hers, less the costs, then the salary.
function Profit({ data }: { data: Earnings }) {
  const minus = (n: number) => `− ${whole(n)}`
  return (
    <>
      <SectionTitle>כמה העסק מרוויח</SectionTitle>
      <Card>
        <Row label="מכירות" value={whole(data.sales)} />
        <Row label={<span style={{ color: 'var(--warning)' }}>מע״מ (לא שלך, הולך לרשויות)</span>} value={<span style={{ color: 'var(--warning)' }}>{minus(data.vatOnSales)}</span>} />
        <Row label="עלות חומרים להזמנות" value={minus(data.orderCosts)} />
        <Row label="הוצאות העסק" value={minus(data.businessCosts)} />
        <div style={{ background: 'var(--canvas)', borderRadius: 8, padding: '6px 10px', margin: '6px 0' }}>
          <Row label="רווח לפני משכורת" value={whole(data.profitBeforeSalary)} strong />
        </div>
        <Row label="המשכורת שלך" value={minus(data.salary)} />
        <div style={{ background: data.profitAfterSalary >= 0 ? 'var(--success-bg)' : 'var(--danger-bg)', borderRadius: 8, padding: '6px 10px', marginTop: 6 }}>
          <Row label="נשאר לעסק" value={<span style={{ color: data.profitAfterSalary >= 0 ? 'var(--success)' : 'var(--danger)' }}>{whole(data.profitAfterSalary)}</span>} strong />
        </div>
        <Muted>הסכומים בלי מע״מ. מקדמות מס וביטוח לאומי משולמות מהרווח, ולכן הן לא כאן.</Muted>
      </Card>
    </>
  )
}

function Compare({ data, before }: { data: Earnings; before: string }) {
  const p = data.previous!
  const pct = (now: number, then: number) => (then === 0 ? null : Math.round(((now - then) / Math.abs(then)) * 100))
  const tile = (label: string, value: number | null, text?: string) => (
    <div style={{ background: 'var(--canvas)', borderRadius: 10, padding: 10, textAlign: 'center' }}>
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: value === null ? undefined : value >= 0 ? 'var(--success)' : 'var(--danger)' }}>
        {text ?? (value === null ? '—' : `${value >= 0 ? '▲' : '▼'} ${Math.abs(value)}%`)}
      </div>
    </div>
  )
  return (
    <>
      <SectionTitle>{before}</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {tile('מכירות', pct(data.sales, p.sales))}
        {tile('רווח', pct(data.profitBeforeSalary, p.profitBeforeSalary))}
        {tile('לשעת עבודה', null, data.salesPerHour === null ? '—' : whole(data.salesPerHour))}
      </div>
    </>
  )
}
