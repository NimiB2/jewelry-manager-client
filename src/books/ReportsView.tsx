import { useState } from 'react'
import { apiJson } from '../api'
import { monthName } from '../orders/dates'
import { formatMoney } from '../products/format'
import { cardStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from "../products/productStyles"
import { selectStyle } from '../finances/styles'
import { AnalysisPage } from '../finances/AnalysisPage'
import { downloadFile, getVatPeriods } from './api'
import type { VatPeriod } from './types'
import { Card, ErrorText, Muted, Row, SectionTitle, useLoad } from './ui'

type Analysis = {
  totals: { income: number; expenses: number; salary: number }
}

// What goes to the accountant (one tap per period), and a short look at how the business is doing.
export function ReportsView({ reloadKey }: { reloadKey: number }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const periods = useLoad(() => getVatPeriods(year), [year, reloadKey])
  const analysis = useLoad(() => apiJson<Analysis>(`/finances/analysis?year=${year}`), [year, reloadKey])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [other, setOther] = useState("")
  const [showAnalysis, setShowAnalysis] = useState(false)

  async function download(from: string, to: string, key: string) {
    setBusy(key)
    setError(null)
    try {
      await downloadFile(`/books/export?from=${from}&to=${to}`, `לרואה החשבון_${from}_${to}.zip`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "ההורדה נכשלה")
    } finally {
      setBusy(null)
    }
  }

  if (showAnalysis) return <AnalysisPage embedded onBack={() => setShowAnalysis(false)} />

  // The period to send now: the last one that ended (or the open one, early in the year).
  const list = periods.data ?? []
  const closed = list.filter((p) => !p.isOpen)
  const now = closed.length > 0 ? closed[closed.length - 1] : list[0]
  const chosen = list.find((p) => p.period === other)
  const t = analysis.data?.totals

  return (
    <div>
      <SectionTitle>לרואה החשבון</SectionTitle>
      <ErrorText>{error ?? periods.error}</ErrorText>

      {/* Year, the period to send now, and any other period, on one row (it wraps on a narrow phone). */}
      <div style={{ display: "flex", gap: 8, alignItems: "stretch", flexWrap: "wrap", marginBottom: 6 }}>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ ...selectStyle, width: 100 }} aria-label="שנה">
          {[new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {now && (
          <div style={{ ...cardStyle, flex: "2 1 260px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{label(now)}</div>
              <Muted>{summary(now)}</Muted>
            </div>
            <button type="button" style={{ ...primaryButtonStyle, minHeight: 40 }} disabled={busy !== null} onClick={() => void download(now.from, now.to, now.period)}>
              {busy === now.period ? "מכין..." : "הורדה"}
            </button>
          </div>
        )}
        <select value={other} onChange={(e) => setOther(e.target.value)} style={{ ...selectStyle, flex: "1 1 160px" }} aria-label="תקופה אחרת">
          <option value="">תקופה אחרת...</option>
          {list
            .filter((p) => p !== now)
            .map((p) => (
              <option key={p.period} value={p.period}>
                {label(p)}
              </option>
            ))}
        </select>
      </div>
      {now && <VatLines period={now} />}
      {chosen && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span>
              {label(chosen)} <Muted>· {chosen.balance <= 1 && !chosen.isOpen ? "שולם ✓" : summary(chosen)}</Muted>
            </span>
            <button type="button" style={secondaryButtonStyle} disabled={busy !== null} onClick={() => void download(chosen.from, chosen.to, chosen.period)}>
              {busy === chosen.period ? "מכין..." : "הורדה"}
            </button>
          </div>
        </Card>
      )}

      {t && (
        <>
          <SectionTitle>{year} במבט אחד</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
            <Stat label="נכנס" value={whole(t.income)} />
            <Stat label="יצא" value={whole(t.expenses)} />
            <Stat label="רווח" value={whole(t.income - t.expenses)} />
            <Stat label="משכורות (לפי שעות)" value={whole(t.salary)} />
          </div>
        </>
      )}

      <Card style={{ marginTop: 6 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>כל שנת {year} לרואה החשבון</div>
            <Muted>כל הקבלות והרשימות של השנה, לדוח השנתי</Muted>
          </div>
          <button type="button" style={secondaryButtonStyle} disabled={busy !== null} onClick={() => void download(`${year}-01-01`, `${year}-12-31`, "year")}>
            {busy === "year" ? "מכין..." : "הורדת השנה"}
          </button>
        </div>
      </Card>

      <button type="button" onClick={() => setShowAnalysis(true)} style={analysisCardStyle}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>ניתוח מפורט ›</div>
        <div style={{ fontSize: 14, marginTop: 2 }}>מה הכי נמכר, לאן הולך הכסף, והשוואה לחודש הקודם</div>
      </button>
    </div>
  )
}

const whole = (n: number) => formatMoney(Math.round(n))

const analysisCardStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  textAlign: "right",
  padding: 16,
  borderRadius: 12,
  border: "1px solid var(--accent)",
  background: "var(--accent-bg)",
  color: "var(--accent)",
  cursor: "pointer",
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
