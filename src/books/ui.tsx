import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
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

// Previous / next month, with the month's name in between: the earlier month is on the left, like a calendar line.
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, margin: '4px 0 12px' }}>
      {/* The page is right-to-left, so the first button sits on the right: the next month. */}
      <button type="button" onClick={() => onChange(shiftMonth(month, 1))} style={arrowStyle} aria-label="החודש הבא" title="החודש הבא">
        ›
      </button>
      <div style={{ minWidth: 130, textAlign: 'center' }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>{monthLabel(month)}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
          <span>הבא</span>
          <span>קודם</span>
        </div>
      </div>
      <button type="button" onClick={() => onChange(shiftMonth(month, -1))} style={arrowStyle} aria-label="החודש הקודם" title="החודש הקודם">
        ‹
      </button>
    </div>
  )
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

// A panel that slides over the screen (from the bottom on a phone). Closing never loses saved data.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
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
    </div>
  )
}

const overlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.35)',
  zIndex: 60,
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
}

const sheetStyle: CSSProperties = {
  background: 'var(--bg)',
  width: '100%',
  maxWidth: 560,
  maxHeight: '92vh',
  overflowY: 'auto',
  borderRadius: '16px 16px 0 0',
  padding: '16px 16px 28px',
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
