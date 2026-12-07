const money = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 })

// The minus is always on the left of the number and the shekel sign on its right ("-1,500 ₪"). The
// left-to-right isolate keeps that order inside Hebrew text, whatever surrounds it.
export function formatMoney(value: number): string {
  return `⁦${value < 0 ? '-' : ''}${money.format(Math.abs(value))} ₪⁩`
}

export function formatPercent(rate: number): string {
  return `${money.format(Math.round(rate * 1000) / 10)}%`
}
