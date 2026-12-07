import { apiFetch, apiJson } from '../api'
import type {
  BooksSettings,
  Category,
  Draw,
  Earnings,
  Expense,
  ExpenseList,
  IntakeResult,
  InboxItem,
  MigrationStatus,
  TidyPreview,
  FreshStart,
  TidyResult,
  Month,
  Occurrence,
  OrderPayments,
  PaymentKind,
  PaymentMethod,
  RecurringCharge,
  SaveExpense,
  Supplier,
  VatPeriod,
  Bucket,
} from './types'

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) })

async function failIfNotOk(response: Response): Promise<void> {
  if (response.ok) return
  let message = `HTTP ${response.status}`
  try {
    const body = await response.json()
    message = body?.error ?? body?.title ?? message
  } catch {
    // keep the status-code message
  }
  throw new Error(message)
}

// ── The month ──
export const getMonth = (month: string) => apiJson<Month>(`/books/month/${month}`)
export const getEarnings = (year: number, month: number | null) =>
  apiJson<Earnings>(`/books/earnings/${year}${month ? `?month=${month}` : ''}`)
export const getVatPeriods = (year: number) => apiJson<VatPeriod[]>(`/books/vat/${year}`)
export const setBudget = (month: string, amount: number) => apiJson<void>(`/books/budget/${month}`, put({ amount }))
export const getBooksSettings = () => apiJson<BooksSettings>('/books/settings')
export const saveBooksSettings = (s: { vatReportingMonths: number; safetyBuffer: number; marketingPercent: number }) => apiJson<BooksSettings>('/books/settings', put(s))
export const getDraws = (from: string, to: string) => apiJson<Draw[]>(`/books/draws?from=${from}&to=${to}`)
export const addDraw = (d: { date: string; amount: number; note: string | null }) => apiJson<Draw>('/books/draws', post(d))
export const deleteDraw = (id: string) => apiJson<void>(`/books/draws/${id}`, { method: 'DELETE' })

// ── Inbox ──
export const getInbox = () => apiJson<{ items: InboxItem[]; count: number }>('/books/inbox')
export const chargeAsExpense = (
  lineId: string,
  body: { supplierId: string | null; supplierName: string | null; categoryId: string | null; description: string | null; noReceiptNeeded: boolean; supplierNeedsNoReceipt: boolean; orderId: string | null },
) => apiJson<Expense>(`/books/charges/${lineId}/expense`, post(body))
export const linkChargeTo = (lineId: string, expenseId: string) => apiJson<Expense>(`/books/charges/${lineId}/link/${expenseId}`, post())
export const ignoreCharge = (lineId: string, alwaysForThisPayee: boolean) => apiJson<void>(`/books/charges/${lineId}/ignore`, post({ alwaysForThisPayee }))
type ChargeAsExpenseBody = Parameters<typeof chargeAsExpense>[1]
export const chargesAsExpenses = (lineIds: string[], expense: ChargeAsExpenseBody) =>
  apiJson<{ done: number }>('/books/charges/group/expense', post({ lineIds, expense }))
export const ignoreCharges = (lineIds: string[], alwaysForThisPayee: boolean) => apiJson<void>('/books/charges/group/ignore', post({ lineIds, alwaysForThisPayee }))
export const noReceipt = (expenseId: string, alwaysForThisPayee: boolean) =>
  apiJson<void>(`/books/expenses/${expenseId}/no-receipt`, post({ alwaysForThisPayee }))
export const notBusiness = (expenseId: string, alwaysForThisPayee: boolean) =>
  apiJson<void>(`/books/expenses/${expenseId}/not-business`, post({ alwaysForThisPayee }))
export const chargeAsDraw = (lineId: string) => apiJson<void>(`/books/charges/${lineId}/draw`, post())
export const ignoreOlder = (before: string) => apiJson<{ ignored: number }>('/books/charges/ignore-older', post({ before }))

// ── Expenses ──
export function listExpenses(q: { from?: string; to?: string; status?: string; bucket?: Bucket; supplierId?: string; q?: string }) {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(q)) if (v) params.set(k, v)
  return apiJson<ExpenseList>(`/expenses?${params}`)
}
export const getExpense = (id: string) => apiJson<Expense>(`/expenses/${id}`)
export const createExpense = (e: SaveExpense) => apiJson<IntakeResult>('/expenses', post(e))
export const updateExpense = (id: string, e: SaveExpense) => apiJson<Expense>(`/expenses/${id}`, put(e))
export const deleteExpense = (id: string) => apiJson<void>(`/expenses/${id}`, { method: 'DELETE' })
export const unlinkDocument = (id: string, documentId: string) => apiJson<Expense>(`/expenses/${id}/documents/${documentId}`, { method: 'DELETE' })
export const unlinkCharge = (id: string, lineId: string) => apiJson<Expense>(`/expenses/${id}/charges/${lineId}`, { method: 'DELETE' })
export const notDuplicate = (id: string) => apiJson<Expense>(`/expenses/${id}/not-duplicate`, post())
export const mergeInto = (id: string, keepId: string) => apiJson<Expense>(`/expenses/${id}/merge`, post({ keepId }))

export async function uploadReceiptTo(expenseId: string, file: File): Promise<IntakeResult> {
  const body = new FormData()
  body.append('file', file)
  const response = await apiFetch(`/expenses/${expenseId}/receipt`, { method: 'POST', body })
  await failIfNotOk(response)
  return response.json()
}

// "New receipt": every file is placed in the books by itself.
export async function uploadReceipts(files: File[]): Promise<IntakeResult[]> {
  const body = new FormData()
  for (const file of files) body.append('files', file)
  const response = await apiFetch('/documents', { method: 'POST', body })
  await failIfNotOk(response)
  return response.json()
}

export const completeDocument = (documentId: string, e: SaveExpense) => apiJson<IntakeResult>(`/documents/${documentId}/expense`, post(e))
export const dismissDocument = (documentId: string) => apiJson<void>(`/documents/${documentId}/dismiss`, post())

// The file is private: fetched with the sign-in token and shown from a temporary local address.
export async function openDocument(documentId: string): Promise<void> {
  // The window is opened first, inside the tap, so a phone's pop-up blocker lets it through.
  const win = window.open('', '_blank')
  try {
    const response = await apiFetch(`/documents/${documentId}/file`)
    await failIfNotOk(response)
    const url = URL.createObjectURL(await response.blob())
    if (win) win.location.href = url
    else window.location.href = url
  } catch (err) {
    win?.close()
    throw err
  }
}

export async function downloadFile(path: string, fileName: string): Promise<void> {
  const response = await apiFetch(path)
  await failIfNotOk(response)
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

// ── Suppliers and categories ──
export const getSuppliers = () => apiJson<Supplier[]>('/suppliers')
export const getSimilarSuppliers = () => apiJson<Supplier[][]>('/suppliers/similar')
export type SaveSupplier = { name: string; taxId: string | null; defaultCategoryId: string | null; receiptExpected: boolean; ignoreCharges: boolean }
export const createSupplier = (s: SaveSupplier) => apiJson<Supplier>('/suppliers', post(s))
export const updateSupplier = (id: string, s: SaveSupplier) => apiJson<Supplier>(`/suppliers/${id}`, put(s))
export const archiveSupplier = (id: string, archived: boolean) => apiJson<void>(`/suppliers/${id}/archive`, post({ archived }))
export const confirmSupplier = (id: string) => apiJson<void>(`/suppliers/${id}/confirm`, post())
export const mergeSuppliers = (targetId: string, sourceIds: string[]) => apiJson<Supplier>('/suppliers/merge', post({ targetId, sourceIds }))
export const markSuppliersDifferent = (ids: string[]) => apiJson<void>('/suppliers/different', post({ ids }))
export const deleteSupplier = (id: string) => apiJson<void>(`/suppliers/${id}`, { method: 'DELETE' })

export const getCategories = () => apiJson<Category[]>('/categories')
export const createCategory = (c: { name: string; bucket: Bucket; isVatPayment: boolean }) => apiJson<Category>('/categories', post(c))
export const reorderCategories = (ids: string[]) => apiJson<void>('/categories/order', put({ ids }))
export const updateCategory = (id: string, c: { name: string; bucket: Bucket; isVatPayment: boolean }) => apiJson<Category>(`/categories/${id}`, put(c))
export const deleteCategory = (id: string) => apiJson<void>(`/categories/${id}`, { method: 'DELETE' })

// ── Recurring ──
export type SaveRecurring = {
  description: string
  amount: number
  everyMonths: number
  dayOfMonth: number
  startDate: string
  supplierId: string | null
  supplierName: string | null
  categoryId: string | null
  tolerancePercent: number
  noReceiptNeeded: boolean
  paidOutsideBank: boolean
  isActive: boolean
}
export const getRecurring = () => apiJson<RecurringCharge[]>('/recurring')
export const getRecurringMonth = (month: string) => apiJson<Occurrence[]>(`/recurring/month/${month}`)
export const createRecurring = (r: SaveRecurring) => apiJson<RecurringCharge>('/recurring', post(r))
export const updateRecurring = (id: string, r: SaveRecurring) => apiJson<RecurringCharge>(`/recurring/${id}`, put(r))
export const deleteRecurring = (id: string) => apiJson<void>(`/recurring/${id}`, { method: 'DELETE' })
export const markRecurringPaid = (id: string, dueDate: string, amount: number | null) =>
  apiJson<IntakeResult>(`/recurring/${id}/paid`, post({ dueDate, amount }))

// ── Payments ──
export const getOrderPayments = (orderId: string) => apiJson<OrderPayments>(`/orders/${orderId}/payments`)
export const addPayment = (orderId: string, p: { date: string; amount: number; kind: PaymentKind; method: PaymentMethod; note: string | null }) =>
  apiJson<OrderPayments>(`/orders/${orderId}/payments`, post(p))
export const payRest = (orderId: string, date: string, method: PaymentMethod) => apiJson<OrderPayments>(`/orders/${orderId}/payments/rest`, post({ date, method }))
export const deletePayment = (id: string) => apiJson<void>(`/payments/${id}`, { method: 'DELETE' })

// ── Bank ──
export type UploadResult = { fileId: string; fileWasAlreadyUploaded: boolean; added: number; alreadyKnown: number; cardSettlements: number; autoIgnored: number; pending: number; autoMatched: number }
export async function uploadStatement(file: File, source: 'BANK' | 'CARD'): Promise<UploadResult> {
  const body = new FormData()
  body.append('file', file)
  body.append('source', source)
  const response = await apiFetch('/statements/upload', { method: 'POST', body })
  await failIfNotOk(response)
  return response.json()
}
export const syncRiseUp = (month: string) =>
  apiJson<{ added: number; alreadyKnown: number; ignored: number; pending: number; autoMatched: number }>(`/riseup/sync?month=${month}`, post())

// ── The move to the new books ──
export const getFreshStart = () => apiJson<FreshStart>('/books/fresh-start')
export const applyFreshStart = () => apiJson<FreshStart>('/books/fresh-start/apply', post())
export const getTidyPreview = () => apiJson<TidyPreview>('/books/tidy')
export const applyTidy = () => apiJson<TidyResult>('/books/tidy/apply', post())
export const getMigration = () => apiJson<MigrationStatus>('/books/migration')
export const runMigration = () => apiJson<MigrationStatus>('/books/migration/run', post())
export const adoptFiles = () => apiJson<MigrationStatus>('/books/migration/adopt-files', post())
export const reReadReceipts = (max: number) => apiJson<{ read: number }>(`/books/migration/reread?max=${max}`, post())
