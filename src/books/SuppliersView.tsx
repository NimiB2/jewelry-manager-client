import { useEffect, useState } from 'react'
import { formatOrderDate } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import {
  archiveSupplier,
  confirmSupplier,
  createSupplier,
  deleteSupplier,
  getCategories,
  getSimilarSuppliers,
  getSuppliers,
  markSuppliersDifferent,
  mergeSuppliers,
  updateSupplier,
} from './api'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, Supplier } from './types'
import { Card, ErrorText, Muted, Sheet, compareNames, useLoad } from './ui'

// One name per supplier. Similar names are suggested one group at a time; any two can also be joined by hand.
export function SuppliersView() {
  const { data, error, reload } = useLoad(() => getSuppliers(), [])
  const similar = useLoad(() => getSimilarSuppliers(), [])
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [merging, setMerging] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [target, setTarget] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [showOld, setShowOld] = useState(false)

  async function act(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      reload()
      similar.reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  const text = filter.trim().toLowerCase()
  const all = data ?? []
  // A to Z, like a phone book: easier to find a name than by how much she bought.
  const shown = all
    .filter((s) => !text || s.name.toLowerCase().includes(text) || s.aliases.some((a) => a.toLowerCase().includes(text)))
    .sort((a, b) => compareNames(a.name, b.name))
  const picked = all.filter((s) => chosen.includes(s.id))
  // A search looks in the old ones too; otherwise they wait folded at the bottom.
  const active = shown.filter((s) => !s.isArchived)
  const old = shown.filter((s) => s.isArchived)
  const oldOpen = showOld || text.length > 0

  function toggle(id: string) {
    setChosen((c) => {
      const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]
      if (!next.includes(target)) setTarget(next[0] ?? '')
      return next
    })
  }

  return (
    <div>
      <ErrorText>{error ?? actionError}</ErrorText>
      {similar.data && similar.data.length > 0 && <Cleanup groups={similar.data} act={act} />}

      <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="חיפוש ספק" style={fieldInputStyle} />
        {!merging && (
          <button type="button" style={secondaryButtonStyle} onClick={() => setMerging(true)}>
            איחוד ידני
          </button>
        )}
      </div>

      {merging && (
        <Card style={{ background: 'var(--accent-bg)' }}>
          <div style={{ fontSize: 15 }}>סמני בתוך הרשימה את הספקים שהם אותו ספק.</div>
          {picked.length >= 2 && (
            <div style={{ marginTop: 8 }}>
              <label style={fieldLabelStyle}>השם שיישאר</label>
              <select value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
                {picked.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button
              type="button"
              style={primaryButtonStyle}
              disabled={picked.length < 2}
              onClick={() =>
                void act(async () => {
                  await mergeSuppliers(target, chosen.filter((id) => id !== target))
                  setMerging(false)
                  setChosen([])
                })
              }
            >
              {picked.length < 2 ? 'צריך לסמן לפחות שניים' : `לאחד ${picked.length} ספקים`}
            </button>
            <button type="button" style={secondaryButtonStyle} onClick={() => { setMerging(false); setChosen([]) }}>
              ביטול
            </button>
          </div>
        </Card>
      )}

      {active.map((s) => (
        <Card key={s.id} onClick={() => (merging ? toggle(s.id) : setEditing(s))} style={merging && chosen.includes(s.id) ? { outline: '2px solid var(--accent)' } : undefined}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            {merging && <input type="checkbox" readOnly checked={chosen.includes(s.id)} aria-label={`סימון ${s.name}`} />}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600 }}>
                {s.name}
                {s.isProvisional && <span style={{ color: 'var(--warning)', fontSize: 12 }}> · חדש</span>}
              </div>
              <Muted>
                {s.expenseCount} הוצאות
                {s.lastExpenseDate ? ` · אחרונה ${formatOrderDate(s.lastExpenseDate)}` : ''}
                {s.defaultCategoryName ? ` · ${s.defaultCategoryName}` : ''}
              </Muted>
            </div>
            <div style={{ whiteSpace: 'nowrap' }}>{formatMoney(s.expenseTotal)}</div>
          </div>
          {s.isProvisional && !merging && (
            <button
              type="button"
              style={{ ...linkButtonStyle, marginTop: 4 }}
              onClick={(e) => {
                e.stopPropagation()
                void act(() => confirmSupplier(s.id))
              }}
            >
              לאשר כספק חדש
            </button>
          )}
        </Card>
      ))}
      {!merging && (
        <button type="button" style={{ ...linkButtonStyle, marginTop: 6 }} onClick={() => setEditing('new')}>
          + ספק חדש
        </button>
      )}

      {old.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <button type="button" style={oldHeaderStyle} onClick={() => setShowOld((o) => !o)} aria-expanded={oldOpen}>
            <span>ספקים ישנים ({old.length})</span>
            <span>{oldOpen ? '▴' : '▾'}</span>
          </button>
          {oldOpen &&
            old.map((s) => (
              <Card key={s.id} onClick={() => setEditing(s)} style={{ opacity: 0.75 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{s.name}</div>
                    <Muted>
                      {s.expenseCount} הוצאות
                      {s.lastExpenseDate ? ` · אחרונה ${formatOrderDate(s.lastExpenseDate)}` : ''}
                    </Muted>
                  </div>
                  <button
                    type="button"
                    style={linkButtonStyle}
                    onClick={(e) => {
                      e.stopPropagation()
                      void act(() => archiveSupplier(s.id, false))
                    }}
                  >
                    להחזיר
                  </button>
                </div>
              </Card>
            ))}
        </div>
      )}

      {editing && (
        <SupplierSheet
          supplier={editing === 'new' ? null : editing}
          suppliers={all}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
            similar.reload()
          }}
        />
      )}
    </div>
  )
}

// The one-time cleanup: one group of look-alike names at a time, two big answers. "Different" is remembered.
function Cleanup({ groups, act }: { groups: Supplier[][]; act: (a: () => Promise<unknown>) => Promise<void> }) {
  const [started, setStarted] = useState(false)
  const [skipped, setSkipped] = useState<string[]>([])
  const keyOf = (g: Supplier[]) => g.map((s) => s.id).sort().join('|')
  const ordered = [...groups.filter((g) => !skipped.includes(keyOf(g))), ...groups.filter((g) => skipped.includes(keyOf(g)))]
  const group = ordered[0]
  const [keep, setKeep] = useState('')
  const keepId = group.some((s) => s.id === keep) ? keep : [...group].sort((a, b) => b.expenseCount - a.expenseCount)[0].id

  if (!started) {
    return (
      <Card style={{ background: 'var(--warning-bg)' }}>
        <div style={{ fontSize: 16 }}>יש {groups.length} קבוצות של שמות שאולי הם אותו ספק.</div>
        <button type="button" style={{ ...primaryButtonStyle, marginTop: 8 }} onClick={() => setStarted(true)}>
          לעבור עליהן
        </button>
      </Card>
    )
  }

  return (
    <Card style={{ background: 'var(--warning-bg)' }}>
      <Muted>{groups.length === 1 ? 'הקבוצה האחרונה' : `נשארו ${groups.length} קבוצות`}</Muted>
      <div style={{ fontSize: 17, fontWeight: 600, margin: '4px 0 8px' }}>אלה אותו ספק?</div>
      {group.map((s) => (
        <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', borderRadius: 8, padding: 10, marginBottom: 6 }}>
          <input type="radio" name="keep" checked={keepId === s.id} onChange={() => setKeep(s.id)} />
          <span style={{ flex: 1 }}>{s.name}</span>
          <Muted>{s.expenseCount} הוצאות</Muted>
        </label>
      ))}
      <Muted>השם המסומן הוא השם שיישאר.</Muted>
      <button
        type="button"
        style={{ ...primaryButtonStyle, width: '100%', marginTop: 10 }}
        onClick={() => void act(() => mergeSuppliers(keepId, group.filter((s) => s.id !== keepId).map((s) => s.id)))}
      >
        כן, לאחד
      </button>
      <button type="button" style={{ ...secondaryButtonStyle, width: '100%', marginTop: 6 }} onClick={() => void act(() => markSuppliersDifferent(group.map((s) => s.id)))}>
        לא, ספקים שונים
      </button>
      {ordered.length > 1 && (
        <button type="button" style={{ ...linkButtonStyle, marginTop: 6 }} onClick={() => setSkipped((s) => [...s, keyOf(group)])}>
          אחר כך
        </button>
      )}
    </Card>
  )
}

function SupplierSheet({ supplier, suppliers, onClose, onSaved }: { supplier: Supplier | null; suppliers: Supplier[]; onClose: () => void; onSaved: () => void }) {
  const [sameAs, setSameAs] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState(supplier?.name ?? '')
  const [taxId, setTaxId] = useState(supplier?.taxId ?? '')
  const [categoryId, setCategoryId] = useState(supplier?.defaultCategoryId ?? '')
  const [receiptExpected, setReceiptExpected] = useState(supplier?.receiptExpected ?? true)
  const [ignoreCharges, setIgnoreCharges] = useState(supplier?.ignoreCharges ?? false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void getCategories().then(setCategories)
  }, [])

  async function save() {
    const body = { name: name.trim(), taxId: taxId.trim() || null, defaultCategoryId: categoryId || null, receiptExpected, ignoreCharges }
    if (!body.name) return setError('צריך שם')
    try {
      if (supplier) await updateSupplier(supplier.id, body)
      else await createSupplier(body)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'השמירה נכשלה')
    }
  }

  return (
    <Sheet title={supplier ? supplier.name : 'ספק חדש'} onClose={onClose}>
      <label style={fieldLabelStyle}>שם</label>
      <input value={name} onChange={(e) => setName(e.target.value)} style={fieldInputStyle} maxLength={100} />
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>ח.פ. / עוסק מורשה</label>
      <input inputMode="numeric" value={taxId} onChange={(e) => setTaxId(e.target.value)} style={fieldInputStyle} />
      <Muted>כשהמספר מופיע בקבלה, הספק מזוהה בוודאות.</Muted>
      <label style={{ ...fieldLabelStyle, marginTop: 10 }}>קטגוריה רגילה</label>
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} style={{ ...selectStyle, width: '100%' }}>
        <option value="">בלי</option>
        {BUCKETS.map((b) => (
          <optgroup key={b} label={BUCKET_NAMES[b]}>
            {categories
              .filter((c) => c.bucket === b)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <label style={checkStyle}>
        <input type="checkbox" checked={!receiptExpected} onChange={(e) => setReceiptExpected(!e.target.checked)} /> אין ממנו קבלות (עמלות, מיסים)
      </label>
      <label style={checkStyle}>
        <input type="checkbox" checked={ignoreCharges} onChange={(e) => setIgnoreCharges(e.target.checked)} /> החיובים שלו הם לא הוצאה (העברות שלי)
      </label>
      {supplier && supplier.aliases.length > 0 && (
        <>
          <label style={{ ...fieldLabelStyle, marginTop: 12 }}>שמות נוספים שמזוהים כספק הזה</label>
          <Muted>{supplier.aliases.join(' · ')}</Muted>
        </>
      )}
      <ErrorText>{error}</ErrorText>
      <button type="button" style={{ ...primaryButtonStyle, width: '100%', marginTop: 12 }} onClick={() => void save()}>
        שמירה
      </button>
      {supplier && (
        <>
          <label style={{ ...fieldLabelStyle, marginTop: 16 }}>זה אותו ספק כמו...</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={sameAs} onChange={(e) => setSameAs(e.target.value)} style={{ ...selectStyle, flex: 1 }}>
              <option value="">בחירת ספק</option>
              {suppliers
                .filter((s) => s.id !== supplier.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              style={secondaryButtonStyle}
              disabled={!sameAs}
              onClick={() => void mergeSuppliers(sameAs, [supplier.id]).then(onSaved).catch((e) => setError(e.message))}
            >
              לחבר
            </button>
          </div>
          <Muted>ההוצאות שלו יעברו לספק שנבחר, והשם הזה יישמר ככינוי שלו.</Muted>
        </>
      )}
      {supplier && (
        <button
          type="button"
          style={{ ...secondaryButtonStyle, width: '100%', marginTop: 16 }}
          onClick={() => void archiveSupplier(supplier.id, !supplier.isArchived).then(onSaved).catch((e) => setError(e.message))}
        >
          {supplier.isArchived ? 'להחזיר לספקים הפעילים' : 'להעביר לספקים ישנים'}
        </button>
      )}
      {supplier && !supplier.isArchived && <Muted>ספק ישן נשאר עם כל ההוצאות שלו, רק יורד לתחתית הרשימה. אם תגיע ממנו קבלה חדשה, הוא יחזור לבד.</Muted>}
      {supplier && supplier.expenseCount === 0 && (
        <button type="button" style={{ ...linkButtonStyle, color: 'var(--danger)', marginTop: 10 }} onClick={() => void deleteSupplier(supplier.id).then(onSaved).catch((e) => setError(e.message))}>
          מחיקת הספק
        </button>
      )}
    </Sheet>
  )
}

const oldHeaderStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  width: '100%',
  padding: '10px 4px',
  background: 'none',
  border: 'none',
  borderTop: '1px solid var(--border)',
  color: 'var(--text-muted)',
  fontSize: 15,
  fontWeight: 600,
  cursor: 'pointer',
}

const checkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 14 }
