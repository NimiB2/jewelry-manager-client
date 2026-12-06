import { useState } from 'react'
import { subItemsOf } from '../shell/navItems'
import { SubNav } from '../shell/SubNav'
import type { BooksView } from '../shell/useRoute'
import { AccountantView } from './AccountantView'
import { CheckView } from './CheckView'
import { ExpensesView } from './ExpensesView'
import { InboxView } from './InboxView'
import { MonthView } from './MonthView'
import { ReceiptUpload } from './ReceiptUpload'
import { RecurringView } from './RecurringView'
import { SuppliersView } from './SuppliersView'

// The books: one screen per question she has, and one main action (a new receipt) on all of them.
export function BooksPage({ view }: { view: BooksView }) {
  // Any change anywhere refreshes the view that is open, so the numbers never go stale.
  const [reloadKey, setReloadKey] = useState(0)
  const changed = () => setReloadKey((k) => k + 1)

  return (
    <div className="screen" style={{ paddingBottom: 90 }}>
      <h1 style={{ margin: '0 0 8px' }}>כספים</h1>
      <SubNav items={subItemsOf('finances', { page: 'finances', view })} />
      <div style={{ marginTop: 10 }}>
        {view === 'month' && <MonthView reloadKey={reloadKey} />}
        {view === 'expenses' && <ExpensesView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'inbox' && <InboxView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'recurring' && <RecurringView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'suppliers' && <SuppliersView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'accountant' && <AccountantView reloadKey={reloadKey} onChanged={changed} />}
        {view === 'check' && <CheckView />}
      </div>
      {view !== 'check' && <ReceiptUpload onDone={changed} />}
    </div>
  )
}
