import { useMemo, useState } from 'react'
import { fieldInputStyle } from '../products/productStyles'
import type { Supplier } from './types'
import { compareNames } from './ui'

type Props = {
  suppliers: Supplier[]
  supplierId: string | null
  name: string
  onChange: (value: { supplierId: string | null; name: string }) => void
}

// Pick a supplier from her list (by any of its spellings), or type a new one. A new name is never a
// silent duplicate: the server checks it against every known spelling, and an unknown one waits in the
// inbox to be confirmed or merged.
export function SupplierPicker({ suppliers, supplierId, name, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const text = name.trim().toLowerCase()

  const exact = suppliers.find((s) => s.id === supplierId)

  const matches = useMemo(() => {
    const byName = (a: Supplier, b: Supplier) => compareNames(a.name, b.name)
    // Nothing typed, or a supplier already chosen: her whole list, A to Z (old suppliers only when searched).
    if (showAll || text.length === 0 || exact) return suppliers.filter((s) => !s.isArchived).sort(byName)
    return suppliers
      .filter((s) => s.name.toLowerCase().includes(text) || s.aliases.some((a) => a.toLowerCase().includes(text)))
      .sort(byName)
  }, [suppliers, text, exact, showAll])

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={name}
          onChange={(e) => {
            onChange({ supplierId: null, name: e.target.value })
            setShowAll(false)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="חיפוש ספק"
          aria-label="ספק"
          style={fieldInputStyle}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setShowAll(true)
            setOpen((o) => !o || !showAll)
          }}
          style={allButtonStyle}
        >
          כל הספקים ▾
        </button>
      </div>
      {!exact && text.length > 0 && !matches.some((s) => s.name.toLowerCase() === text) && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>ספק חדש: יופיע בתיבה לאישור או לאיחוד</div>
      )}
      {open && matches.length > 0 && (
        <div style={listStyle}>
          {matches.map((s) => (
            <button
              key={s.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange({ supplierId: s.id, name: s.name })
                setShowAll(false)
                setOpen(false)
              }}
              style={itemStyle}
            >
              {s.name}
              {s.isProvisional && <span style={{ color: 'var(--warning)', fontSize: 12 }}> · חדש</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const allButtonStyle: React.CSSProperties = {
  whiteSpace: 'nowrap',
  padding: '0 10px',
  border: '1px solid var(--border)',
  borderRadius: 8,
  background: 'var(--surface)',
  color: 'var(--text)',
  fontSize: 14,
  cursor: 'pointer',
}

const listStyle: React.CSSProperties = {
  position: 'absolute',
  insetInline: 0,
  top: '100%',
  zIndex: 5,
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  boxShadow: 'var(--shadow)',
  maxHeight: 300,
  overflowY: 'auto',
}

const itemStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'right',
  padding: '10px 12px',
  border: 'none',
  borderBottom: '1px solid var(--border)',
  background: 'transparent',
  color: 'var(--text)',
  fontSize: 15,
  cursor: 'pointer',
}
