import { useEffect, useState } from 'react'
import { formatOrderDate } from '../orders/dates'
import { formatMoney } from '../products/format'
import { fieldInputStyle, fieldLabelStyle, linkButtonStyle, primaryButtonStyle, secondaryButtonStyle } from '../products/productStyles'
import { selectStyle } from '../finances/styles'
import { confirmSupplier, createSupplier, deleteSupplier, getCategories, getSimilarSuppliers, getSuppliers, mergeSuppliers, updateSupplier } from './api'
import { BUCKETS, BUCKET_NAMES } from './types'
import type { Category, Supplier } from './types'
import { Card, ErrorText, Muted, SectionTitle, Sheet, useLoad } from './ui'

// One name per supplier. Similar names are only suggested; merging is always her decision.
export function SuppliersView({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const { data, error, reload } = useLoad(() => getSuppliers(), [reloadKey])
  const similar = useLoad(() => getSimilarSuppliers(), [reloadKey])
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function act(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      reload()
      similar.reload()
      onChanged()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'הפעולה נכשלה')
    }
  }

  const text = filter.trim().toLowerCase()
  const shown = (data ?? []).filter((s) => !text || s.name.toLowerCase().includes(text) || s.aliases.some((a) => a.toLowerCase().includes(text)))

  return (
    <div>
      <ErrorText>{error}</ErrorText>
      <ErrorText>{actionError}</ErrorText>
      {similar.data && similar.data.length > 0 && (
        <>
          <SectionTitle>אולי אותו ספק</SectionTitle>
          {similar.data.map((group) => (
            <MergeCard key={group.map((s) => s.id).join('|')} group={group} onMerge={(target, sources) => void act(() => mergeSuppliers(target, sources))} />
          ))}
        </>
      )}

      <SectionTitle action={<button type="button" style={secondaryButtonStyle} onClick={() => setEditing('new')}>+ ספק</button>}>
        הספקים ({data?.length ?? 0})
      </SectionTitle>
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="חיפוש" style={{ ...fieldInputStyle, marginBottom: 8 }} />
      {shown.map((s) => (
        <Card key={s.id} onClick={() => setEditing(s)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>
                {s.name}
                {s.isProvisional && <span style={{ color: 'var(--warning)', fontSize: 12 }}> · חדש, לאישור</span>}
              </div>
              <Muted>
                {s.expenseCount} הוצאות
                {s.lastExpenseDate ? ` · אחרונה ${formatOrderDate(s.lastExpenseDate)}` : ''}
                {s.defaultCategoryName ? ` · ${s.defaultCategoryName}` : ''}
                {!s.receiptExpected ? ' · בלי קבלות' : ''}
                {s.ignoreCharges ? ' · לא הוצאה' : ''}
              </Muted>
            </div>
            <div style={{ whiteSpace: 'nowrap' }}>{formatMoney(s.expenseTotal)}</div>
          </div>
          {s.isProvisional && (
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

      {editing && (
        <SupplierSheet
          supplier={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
            similar.reload()
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function MergeCard({ group, onMerge }: { group: Supplier[]; onMerge: (target: string, sources: string[]) => void }) {
  const [target, setTarget] = useState(group.slice().sort((a, b) => b.expenseCount - a.expenseCount)[0].id)
  const [chosen, setChosen] = useState<string[]>(group.map((s) => s.id))
  const sources = chosen.filter((id) => id !== target)

  return (
    <Card style={{ background: 'var(--warning-bg)' }}>
      {group.map((s) => (
        <label key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
          <input type="checkbox" checked={chosen.includes(s.id)} onChange={() => setChosen((c) => (c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]))} />
          <span style={{ flex: 1 }}>{s.name}</span>
          <Muted>{s.expenseCount} הוצאות</Muted>
        </label>
      ))}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <Muted>השם שיישאר:</Muted>
        <select value={target} onChange={(e) => setTarget(e.target.value)} style={selectStyle}>
          {group
            .filter((s) => chosen.includes(s.id))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
        <button type="button" style={primaryButtonStyle} disabled={sources.length === 0} onClick={() => onMerge(target, sources)}>
          איחוד
        </button>
      </div>
      <Muted>הכתיבות האחרות יישמרו ככינויים, כדי שיזוהו גם בעתיד.</Muted>
    </Card>
  )
}

function SupplierSheet({ supplier, onClose, onSaved }: { supplier: Supplier | null; onClose: () => void; onSaved: () => void }) {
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
      {supplier && supplier.expenseCount === 0 && (
        <button type="button" style={{ ...linkButtonStyle, color: 'var(--danger)', marginTop: 10 }} onClick={() => void deleteSupplier(supplier.id).then(onSaved).catch((e) => setError(e.message))}>
          מחיקת הספק
        </button>
      )}
    </Sheet>
  )
}

const checkStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 14 }
