import { useState } from 'react'
import { subItemsOf } from '../shell/navItems'
import { SubNav } from '../shell/SubNav'
import type { BooksView } from '../shell/useRoute'
import { EarningsView } from './EarningsView'
import { ExpensesView } from './ExpensesView'
import { MonthView } from './MonthView'
import { ReceiptUpload } from './ReceiptUpload'
import { ReportsView } from './ReportsView'

const settingsLinkStyle: React.CSSProperties = {
  padding: '6px 12px',
  border: '1px solid var(--border)',
  borderRadius: 18,
  background: 'var(--surface)',
  color: 'var(--text-muted)',
  fontSize: 14,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
}

// The books: three screens and one main action (a new receipt) on all of them. Everything that is set once
// lives in Settings ← כספים.
export function BooksPage({ view }: { view: BooksView }) {
  // Any change anywhere refreshes the view that is open, so the numbers never go stale.
  const [reloadKey, setReloadKey] = useState(0)
  const changed = () => setReloadKey((k) => k + 1)

  return (
    <div className="screen" style={{ paddingBottom: 90 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h1 style={{ margin: '0 0 8px' }}>כספים</h1>
        <a href="#/settings?tab=finances" style={settingsLinkStyle}>
          ⚙ הגדרות כספים
        </a>
      </div>
      <SubNav items={subItemsOf('finances', { page: 'finances', view })} />
      <div style={{ marginTop: 10 }}>
        {view === 'month' && <MonthView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'expenses' && <ExpensesView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'earnings' && <EarningsView reloadKey={reloadKey} />}
        {view === 'reports' && <ReportsView reloadKey={reloadKey} />}
      </div>
      <ReceiptUpload onDone={changed} />
    </div>
  )
}
