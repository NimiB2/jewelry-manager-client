import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { monthName } from '../orders/dates'
import { cardStyle } from '../products/productStyles'
import type { ExpenseStatus } from './types'
import { STATUS_NAMES } from './types'

// Loads once and again on reload(); errors become a readable message.
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps)

  useEffect(() => {
    let alive = true
    setError(null)
    run()
      .then((value) => alive && setData(value))
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'הטעינה נכשלה'))
    return () => {
      alive = false
    }
  }, [run, tick])

  return { data, error, reload: () => setTick((t) => t + 1) }
}

export function thisMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${monthName(m)} ${y}`
}

export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` }
}

// The month and the year as two lists, like everywhere else in the app. With onWholeYear, the month list
// also offers the whole year.
export function MonthNav({
  month,
  onChange,
  wholeYear = false,
  onWholeYear,
}: {
  month: string
  onChange: (m: string) => void
  wholeYear?: boolean
  onWholeYear?: (whole: boolean) => void
}) {
  const [y, m] = month.split('-').map(Number)
  const now = new Date().getFullYear()
  const years = Array.from(new Set([now + 1, now, now - 1, now - 2, now - 3, y])).sort((a, b) => b - a)
  const set = (year: number, mon: number) => onChange(`${year}-${String(mon).padStart(2, '0')}`)

  return (
    <div style={{ display: 'flex', gap: 8, margin: '4px 0 12px' }}>
      <select
        value={wholeYear ? 0 : m}
        onChange={(e) => {
          const value = Number(e.target.value)
          if (value === 0) onWholeYear?.(true)
          else {
            onWholeYear?.(false)
            set(y, value)
          }
        }}
        style={{ ...periodSelectStyle, flex: 1 }}
        aria-label="חודש"
      >
        {onWholeYear && <option value={0}>כל השנה</option>}
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mon) => (
          <option key={mon} value={mon}>
            {monthName(mon)}
          </option>
        ))}
      </select>
      <select value={y} onChange={(e) => set(Number(e.target.value), m)} style={{ ...periodSelectStyle, width: 120 }} aria-label="שנה">
        {years.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  )
}

const periodSelectStyle: CSSProperties = {
  minHeight: 44,
  padding: '0 12px',
  border: '1px solid var(--border)',
  borderRadius: 10,
  background: 'var(--surface)',
  color: 'var(--text)',
  fontSize: 15,
}

const arrowStyle: CSSProperties = {
  width: 40,
  height: 40,
  borderRadius: 20,
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  fontSize: 22,
  lineHeight: 1,
  cursor: 'pointer',
  color: 'var(--text)',
}

export function Card({ children, style, onClick }: { children: ReactNode; style?: CSSProperties; onClick?: () => void }) {
  return (
    <div
      style={{ ...cardStyle, marginBottom: 10, cursor: onClick ? 'pointer' : undefined, ...style }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
    >
      {children}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '16px 2px 8px' }}>
      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{children}</h3>
      {action}
    </div>
  )
}

const statusColors: Record<ExpenseStatus, { fg: string; bg: string }> = {
  COMPLETE: { fg: 'var(--success)', bg: 'var(--success-bg)' },
  MISSING_RECEIPT: { fg: 'var(--warning)', bg: 'var(--warning-bg)' },
  AWAITING_CHARGE: { fg: 'var(--text-muted)', bg: 'var(--canvas)' },
  MISSING_BOTH: { fg: 'var(--warning)', bg: 'var(--warning-bg)' },
  NEEDS_REVIEW: { fg: 'var(--danger)', bg: 'var(--danger-bg)' },
}

export function StatusPill({ status }: { status: ExpenseStatus }) {
  const c = statusColors[status]
  return (
    <span style={{ display: 'inline-block', padding: '1px 8px', borderRadius: 10, fontSize: 12, fontWeight: 600, color: c.fg, background: c.bg }}>
      {STATUS_NAMES[status]}
    </span>
  )
}

// A window in the middle of the screen. It is drawn on the page itself (a portal), so nothing it sits inside
// can push it out of view. Closing never loses saved data.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div style={overlayStyle} onClick={onClose}>
      <div style={sheetStyle} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="סגירה" style={{ ...arrowStyle, width: 36, height: 36, fontSize: 18 }}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

const overlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.35)',
  zIndex: 60,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
}

const sheetStyle: CSSProperties = {
  background: 'var(--bg)',
  width: '100%',
  maxWidth: 560,
  maxHeight: '88vh',
  overflowY: 'auto',
  borderRadius: 16,
  padding: '16px 16px 24px',
  boxShadow: 'var(--shadow)',
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p style={{ color: 'var(--danger)', fontSize: 14, margin: '6px 0' }}>{children}</p> : null
}

export function Muted({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ color: 'var(--text-muted)', fontSize: 13, ...style }}>{children}</span>
}

export function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', fontSize: strong ? 16 : 14, fontWeight: strong ? 700 : 400 }}>
      <span>{label}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  )
}

// A to Z the way a person reads a list: quotes, spaces and signs at the start do not count, and case is ignored.
export function compareNames(a: string, b: string) {
  const plain = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '')
  return plain(a).localeCompare(plain(b), 'he', { sensitivity: 'base', numeric: true })
}
