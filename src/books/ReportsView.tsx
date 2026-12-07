import { useState } from 'react'
import { apiJson } from '../api'
import { monthName } from '../orders/dates'
import { formatMoney } from '../products/format'
import { linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { chipStyle } from '../finances/styles'
import { navigate } from '../shell/useRoute'
import { downloadFile, getVatPeriods } from './api'
import type { VatPeriod } from './types'
import { Card, ErrorText, Muted, Row, SectionTitle, useLoad } from './ui'

type Analysis = {
  totals: { income: number; expenses: number; orders: number; averageOrder: number }
  trend: { year: number; month: number; income: number; expenses: number }[]
}

// What goes to the accountant (one tap per period), and a short look at how the business is doing.
export function ReportsView({ reloadKey }: { reloadKey: number }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const periods = useLoad(() => getVatPeriods(year), [year, reloadKey])
  const analysis = useLoad(() => apiJson<Analysis>(`/finances/analysis?year=${year}`), [year, reloadKey])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function download(from: string, to: string, key: string) {
    setBusy(key)
    setError(null)
    try {
      await downloadFile(`/books/export?from=${from}&to=${to}`, `לרואה החשבון_${from}_${to}.zip`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההורדה נכשלה')
    } finally {
      setBusy(null)
    }
  }

  // The period to send now: the last one that ended (or the open one, early in the year).
  const list = periods.data ?? []
  const closed = list.filter((p) => !p.isOpen)
  const now = closed.length > 0 ? closed[closed.length - 1] : list[0]
  const others = list.filter((p) => p !== now && (!p.isOpen || p.sales > 0)).reverse()

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {[year - 1, year].map((y) => (
          <button key={y} type="button" style={chipStyle(y === year)} onClick={() => setYear(y)}>
            {y}
          </button>
        ))}
      </div>
      <ErrorText>{error ?? periods.error}</ErrorText>

      <SectionTitle>לרואה החשבון</SectionTitle>
      {now && (
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{label(now)}</div>
              <Muted>{summary(now)}</Muted>
            </div>
            <button type="button" style={primaryButtonStyle} disabled={busy !== null} onClick={() => void download(now.from, now.to, now.period)}>
              {busy === now.period ? 'מכין...' : 'הורדה'}
            </button>
          </div>
          <VatLines period={now} />
        </Card>
      )}
      {others.map((p) => (
        <Card key={p.period}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>
              {label(p)} <Muted>· {p.balance <= 1 && !p.isOpen ? 'שולם ✓' : summary(p)}</Muted>
            </span>
            <button type="button" style={linkButtonStyle} disabled={busy !== null} onClick={() => void download(p.from, p.to, p.period)}>
              {busy === p.period ? 'מכין...' : 'הורדה'}
            </button>
          </div>
        </Card>
      ))}
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>כל שנת {year}</span>
          <button type="button" style={secondaryButtonStyle} disabled={busy !== null} onClick={() => void download(`${year}-01-01`, `${year}-12-31`, 'year')}>
            {busy === 'year' ? 'מכין...' : 'הורדה'}
          </button>
        </div>
        <Muted>בחבילה: כל הקבלות, ורשימות שנפתחות באקסל.</Muted>
      </Card>

      {analysis.data && (
        <>
          <SectionTitle>איך העסק הולך</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <Stat label={`רווח ב-${year}`} value={formatMoney(Math.round(analysis.data.totals.income - analysis.data.totals.expenses))} />
            <Stat label="ממוצע להזמנה" value={formatMoney(Math.round(analysis.data.totals.averageOrder))} />
          </div>
          <Bars trend={analysis.data.trend} />
          <button type="button" style={{ ...linkButtonStyle, marginTop: 8 }} onClick={() => navigate('/finances/analysis')}>
            לניתוח המלא
          </button>
        </>
      )}
    </div>
  )
}

function label(p: VatPeriod) {
  const a = Number(p.from.slice(5, 7))
  const b = Number(p.to.slice(5, 7))
  return a === b ? monthName(a) : `${monthName(a)}–${monthName(b)}`
}

function summary(p: VatPeriod) {
  const parts = [`מע״מ לתשלום ${formatMoney(Math.max(0, Math.round(p.balance)))}`]
  if (p.expensesWithUnknownVat > 0) parts.push(`${p.expensesWithUnknownVat} בלי מע״מ ידוע`)
  return parts.join(' · ')
}

function VatLines({ period }: { period: VatPeriod }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" style={linkButtonStyle} onClick={() => setOpen((o) => !o)}>
        {open ? 'הסתרה' : 'איך חושב המע״מ?'}
      </button>
      {open && (
        <div>
          <Row label="מע״מ על המכירות" value={formatMoney(period.vatOnSales)} />
          <Row label="מע״מ על ההוצאות (מהקבלות)" value={formatMoney(period.vatOnPurchases)} />
          <Row label="שולם כבר" value={formatMoney(period.paid)} />
          <Row label="נשאר לשלם (הערכה)" value={formatMoney(Math.max(0, period.balance))} strong />
          <Muted>תשלום מע״מ נרשם כהוצאה בקטגוריה "תשלום מע״מ" והוא נסגר מול התקופה שלו.</Muted>
        </div>
      )}
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: 'var(--canvas)', borderRadius: 10, padding: 12 }}>
      <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  )
}

// Profit of the last six months as plain bars; the latest one is darker.
function Bars({ trend }: { trend: Analysis['trend'] }) {
  const profits = trend.map((t) => t.income - t.expenses)
  const max = Math.max(1, ...profits.map((p) => Math.abs(p)))
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90 }}>
        {trend.map((t, i) => (
          <div key={`${t.year}-${t.month}`} style={{ flex: 1, textAlign: 'center' }}>
            <div
              title={formatMoney(Math.round(profits[i]))}
              style={{
                height: `${Math.max(4, (Math.max(0, profits[i]) / max) * 80)}px`,
                background: i === trend.length - 1 ? 'var(--accent)' : 'var(--accent-bg)',
                borderRadius: '4px 4px 0 0',
              }}
            />
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{monthName(t.month).slice(0, 3)}</div>
          </div>
        ))}
      </div>
      <Muted>רווח בכל חודש</Muted>
    </Card>
  )
}
