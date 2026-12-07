import { useMemo, useState } from 'react'
import { fieldInputStyle } from '../products/productStyles'
import type { Supplier } from './types'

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
  const text = name.trim().toLowerCase()

  const matches = useMemo(() => {
    // Old suppliers stay out of the way until she types their name.
    if (text.length === 0) return suppliers.filter((s) => !s.isArchived).slice(0, 8)
    return suppliers
      .filter((s) => s.name.toLowerCase().includes(text) || s.aliases.some((a) => a.toLowerCase().includes(text)))
      .slice(0, 8)
  }, [suppliers, text])

  const exact = suppliers.find((s) => s.id === supplierId)

  return (
    <div style={{ position: 'relative' }}>
      <input
        value={name}
        onChange={(e) => {
          onChange({ supplierId: null, name: e.target.value })
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="שם הספק"
        aria-label="ספק"
        style={fieldInputStyle}
      />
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

const listStyle: React.CSSProperties = {
  position: 'absolute',
  insetInline: 0,
  top: '100%',
  zIndex: 5,
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  boxShadow: 'var(--shadow)',
  maxHeight: 240,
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
