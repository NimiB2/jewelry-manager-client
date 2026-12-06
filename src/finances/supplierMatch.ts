// Suppliers are typed (or read from an invoice) in many spellings: "X Ltd", "X", "x בע״מ". These helpers
// treat spellings that differ only in case, spacing, punctuation or a company suffix as the same supplier.

const COMPANY_SUFFIXES = new Set(['בע"מ', 'בע״מ', "בע'מ", 'בעמ', 'ltd', 'inc', 'llc'])

export function supplierKey(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && !COMPANY_SUFFIXES.has(w.replace(/^[.,]+|[.,]+$/g, '')))
    .join('')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

// The expense category a supplier is usually recorded under; '' when the supplier is new or unknown.
export function typeForSupplier(supplierTypes: Record<string, string>, supplier: string): string {
  const key = supplierKey(supplier)
  if (!key) return ''
  for (const [name, type] of Object.entries(supplierTypes)) {
    if (supplierKey(name) === key) return type
  }
  return ''
}

// Number of single-letter edits (add, drop, change) between two strings.
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

// Invoice reading garbles names by a letter or two, so a one-letter difference counts as the same supplier
// (only for longer names, where one letter is not a different word). One name inside the other counts too.
function looksSame(a: string, b: string): boolean {
  if (a === b || a.includes(b) || b.includes(a)) return true
  return Math.min(a.length, b.length) >= 5 && editDistance(a, b) <= 1
}

// Groups of listed suppliers that look like one supplier written differently.
export function similarSupplierGroups(names: string[]): string[][] {
  const keyed = names.map((name) => ({ name, key: supplierKey(name) })).filter((s) => s.key.length >= 3)
  const parent = keyed.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))

  for (let i = 0; i < keyed.length; i++) {
    for (let j = i + 1; j < keyed.length; j++) {
      if (looksSame(keyed[i].key, keyed[j].key)) parent[find(i)] = find(j)
    }
  }

  const groups = new Map<number, string[]>()
  keyed.forEach((s, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), s.name]))
  return [...groups.values()].filter((g) => g.length > 1)
}
