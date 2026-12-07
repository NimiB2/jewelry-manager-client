// The books, as the server sends them. Enum values arrive in UPPER_SNAKE_CASE.

export type Bucket = 'ORDER_COSTS' | 'OPERATIONS' | 'MARKETING' | 'EQUIPMENT' | 'AUTHORITIES'

export const BUCKETS: Bucket[] = ['ORDER_COSTS', 'OPERATIONS', 'MARKETING', 'EQUIPMENT', 'AUTHORITIES']

export const BUCKET_NAMES: Record<Bucket, string> = {
  ORDER_COSTS: 'עלות הזמנות',
  OPERATIONS: 'ניהול העסק',
  MARKETING: 'שיווק וקידום',
  EQUIPMENT: 'ציוד והשקעות',
  AUTHORITIES: 'מיסים ורשויות',
}

export type ExpenseStatus = 'COMPLETE' | 'MISSING_RECEIPT' | 'AWAITING_CHARGE' | 'MISSING_BOTH' | 'NEEDS_REVIEW'

export const STATUS_NAMES: Record<ExpenseStatus, string> = {
  COMPLETE: 'הכל מסודר',
  MISSING_RECEIPT: 'חסרה קבלה',
  AWAITING_CHARGE: 'עוד לא ירד מהחשבון',
  MISSING_BOTH: 'חסרה קבלה',
  NEEDS_REVIEW: 'אולי כפולה',
}

export type IntakeOutcome = 'CREATED' | 'ATTACHED' | 'DUPLICATE' | 'NEEDS_DETAILS'

export type ExpenseDocument = { id: string; fileName: string; contentType: string; amount: number; documentNumber: string | null }

export type ExpenseCharge = {
  lineId: string
  date: string
  amount: number
  linkedAmount: number
  description: string
  source: 'BANK' | 'CARD'
  installmentNumber: number | null
  installmentTotal: number | null
}

export type Expense = {
  id: string
  date: string
  amount: number
  vatAmount: number | null
  description: string
  notes: string | null
  supplierId: string | null
  supplierName: string | null
  supplierIsProvisional: boolean
  categoryId: string | null
  categoryName: string | null
  bucket: Bucket | null
  isVatPayment: boolean
  vatPeriod: string | null
  orderId: string | null
  orderNumber: number | null
  expectedChargeId: string | null
  noReceiptNeeded: boolean
  paidOutsideBank: boolean
  possibleDuplicateOfId: string | null
  status: ExpenseStatus
  // How much of the amount the linked charges paid so far (installments, a deposit).
  charged: number
  documents: ExpenseDocument[]
  charges: ExpenseCharge[]
  createdAt: string
}

export type IntakeResult = { outcome: IntakeOutcome; expense: Expense | null; documentId: string | null; message: string }

export type ExpenseList = { items: Expense[]; total: number; count: number }

export type SaveExpense = {
  date: string
  amount: number
  description: string | null
  vatAmount: number | null
  supplierId: string | null
  supplierName: string | null
  categoryId: string | null
  orderId: string | null
  notes: string | null
  noReceiptNeeded: boolean
  paidOutsideBank: boolean
  vatPeriod: string | null
  expectedChargeId: string | null
  force?: boolean
}

export type Supplier = {
  id: string
  name: string
  taxId: string | null
  defaultCategoryId: string | null
  defaultCategoryName: string | null
  receiptExpected: boolean
  ignoreCharges: boolean
  isProvisional: boolean
  isArchived: boolean
  expenseCount: number
  expenseTotal: number
  lastExpenseDate: string | null
  aliases: string[]
}

export type Category = { id: string; name: string; bucket: Bucket; isVatPayment: boolean; sortOrder: number; expenseCount: number }

export type OccurrenceState = 'ARRIVED' | 'UPCOMING' | 'MISSING'

export type Occurrence = {
  chargeId: string
  description: string
  expectedAmount: number
  dueDate: string
  state: OccurrenceState
  expenseId: string | null
  actualAmount: number | null
  paidOutsideBank: boolean
}

export type RecurringCharge = {
  id: string
  description: string
  amount: number
  everyMonths: number
  dayOfMonth: number
  startDate: string
  supplierId: string | null
  supplierName: string | null
  categoryId: string | null
  categoryName: string | null
  tolerancePercent: number
  noReceiptNeeded: boolean
  paidOutsideBank: boolean
  isActive: boolean
  nextDue: string | null
}

export type CategoryTotal = { categoryId: string | null; name: string; total: number; count: number }
export type BucketTotal = { bucket: Bucket; total: number; vat: number; count: number; categories: CategoryTotal[] }

export type Month = {
  month: string
  sold: number
  ordersSold: number
  received: number
  refunded: number
  expenses: number
  buckets: BucketTotal[]
  vatPaymentsThisMonth: number
  profit: number
  vat: { rate: number; onSales: number; onExpenses: number; owed: number; expensesWithUnknownVat: number }
  recurring: Occurrence[]
  drawn: number
  draw: {
    received: number
    refunded: number
    paid: number
    vatToSetAside: number
    recurringStillDue: number
    marketingPlanned: number
    safetyBuffer: number
    freeForSalary: number
    salary: number
    canPay: number
    alreadyDrawn: number
    leftToDraw: number
  }
  marketing: {
    budget: number | null
    spent: number
    remaining: number | null
    suggestedBudget: number | null
    nextMonth: string
    nextBudget: number | null
    nextSuggested: number | null
    percent: number
    fromLastYear: boolean
  }
  material: { expected: number; actual: number; ordersWithoutExpectation: number }
  soldOrders: { incomeId: string; orderId: string | null; orderNumber: number | null; customer: string | null; description: string; date: string; amount: number; received: number }[]
  storeOrderAlerts: number
  // Her salary by the hours of the month's orders.
  salary: { amount: number; hours: number; rate: number }
  account: { recurringPaid: number; recurringTotal: number; missingReceipts: number; ordersNotFullyPaid: number; vatDueDate: string; vatPeriod: string }
}

export type Earnings = {
  period: string
  from: string
  to: string
  salary: number
  hours: number
  rate: number
  orders: { orderId: string; number: number; customer: string | null; hours: number; rate: number; salary: number }[]
  sales: number
  vatOnSales: number
  orderCosts: number
  operationsCosts: number
  marketingCosts: number
  equipmentCosts: number
  profitBeforeSalary: number
  taxAdvances: number
  profitAfterSalary: number
  salesPerHour: number | null
  previous: { sales: number; salary: number; profitBeforeSalary: number } | null
}

export type VatPeriod = {
  period: string
  from: string
  to: string
  sales: number
  vatOnSales: number
  purchases: number
  vatOnPurchases: number
  owed: number
  paid: number
  balance: number
  expensesWithUnknownVat: number
  isOpen: boolean
}

export type InboxKind =
  | 'CHARGE'
  | 'RECEIPT_NEEDS_DETAILS'
  | 'MISSING_RECEIPT'
  | 'AWAITING_CHARGE'
  | 'NEW_SUPPLIER'
  | 'POSSIBLE_DUPLICATE'
  | 'RECURRING_MISSING'
  | 'MARKETING_BUDGET'
  | 'VAT_PERIOD_DUE'
  | 'DELETED_ORDER_WITH_PAYMENT'
  | 'OLDER_CHARGES'
  | 'CHARGE_GROUP'

export type InboxItem = {
  kind: InboxKind
  key: string
  title: string
  detail: string | null
  amount: number | null
  date: string | null
  lineId: string | null
  expenseId: string | null
  documentId: string | null
  supplierId: string | null
  chargeId: string | null
  orderId: string | null
  period: string | null
  candidates: Expense[] | null
  // A group of charges of one name: all of them, answered at once.
  lineIds?: string[] | null
}

export type Draw = { id: string; date: string; amount: number; note: string | null; fromBank: boolean }

export type BooksSettings = { vatRatePercent: number; vatReportingMonths: number; safetyBuffer: number; marketingPercent: number }

export type MigrationStatus = {
  ran: boolean
  ranAt: string | null
  summary: string | null
  legacyExpenses: number
  legacyExpensesWithFile: number
  documentsFromLegacy: number
  expensesFromLegacy: number
  documentsTotal: number
  documentsWithoutHash: number
  documentsNotRead: number
  filesOnDisk: number
  filesMissing: number
  filesNotInBooks: number
  missingFiles: string[]
}

export type PaymentKind = 'DEPOSIT' | 'PARTIAL' | 'FULL' | 'REFUND'
export type PaymentMethod = 'CARD' | 'BIT' | 'TRANSFER' | 'CASH' | 'STORE' | 'OTHER'

export const KIND_NAMES: Record<PaymentKind, string> = { DEPOSIT: 'מקדמה', PARTIAL: 'תשלום חלקי', FULL: 'תשלום מלא', REFUND: 'החזר' }
export const METHOD_NAMES: Record<PaymentMethod, string> = {
  CARD: 'אשראי',
  BIT: 'ביט',
  TRANSFER: 'העברה',
  CASH: 'מזומן',
  STORE: 'חנות אונליין',
  OTHER: 'אחר',
}

export type Payment = {
  id: string
  orderId: string | null
  orderLabel: string
  date: string
  amount: number
  kind: PaymentKind
  method: PaymentMethod
  note: string | null
  isAutomatic: boolean
}

export type OrderPayments = { orderId: string; finalAmount: number; received: number; refunded: number; balance: number; payments: Payment[] }

export type TidyPreview = {
  years: { year: number; expenses: number; noCategory: number; noSupplier: number; missingReceipt: number; noCharge: number; openCharges: number }[]
  provisionalSuppliers: number
  flaggedDuplicates: number
  actions: {
    categoryFills: number
    supplierDefaults: number
    chargeLinks: number
    transferLinks: number
    merges: number
    expensesFromCharges: number
    ignoredCharges: number
    chargesUnknownPayee: number
    chargesAmbiguous: number
  }
}

export type TidyResult = {
  categoriesFilled: number
  suppliersLearned: number
  chargesLinked: number
  merged: number
  expensesFromCharges: number
  chargesIgnored: number
  skipped: number
  leftAsQuestions: number
}

export type FreshStart = { expensesKept: number; expensesRemoved: number; chargesRemoved: number; receipts: number; lastRun: string | null }
