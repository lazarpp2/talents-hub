export const PERIODS = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_year', label: 'This year' },
  { value: 'custom', label: 'Custom' },
]

// The local day. toISOString is UTC, so near midnight it gives the wrong one.
export function toDateString(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// { start, end } of a quick period, both inclusive. Not used for 'custom'.
export function periodRange(value, today = new Date()) {
  const year = today.getFullYear()
  const month = today.getMonth()
  let start = new Date(year, month, 1)
  let end = today
  if (value === 'last_month') {
    // Month -1 is the previous December, and day 0 is the last day of the month before.
    start = new Date(year, month - 1, 1)
    end = new Date(year, month, 0)
  } else if (value === 'this_year') {
    start = new Date(year, 0, 1)
  }
  return { start: toDateString(start), end: toDateString(end) }
}

// '2026-11' → 'November 2026'. Built from local parts: new Date('2026-11') is UTC and can give the
// month before.
export function formatMonth(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

// { start: '2026-12-01', end: '2026-12-29' } → '1 – 29 Dec'. Both dates are in one month. Built from
// local parts, as in formatMonth.
export function formatDayRange({ start, end }) {
  const [, , startDay] = start.split('-').map(Number)
  const [year, month, endDay] = end.split('-').map(Number)
  const last = new Date(year, month - 1, endDay).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return startDay === endDay ? last : `${startDay} – ${last}`
}
