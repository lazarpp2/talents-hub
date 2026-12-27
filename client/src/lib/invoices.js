export function formatMoney(value, currency) {
  const amount = value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency === null ? amount : `${amount} ${currency}`
}

// The server's dates are UTC as 'YYYY-MM-DD HH:MM:SS'; this gives the local day.
export function formatDate(value) {
  return new Date(`${value.replace(' ', 'T')}Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
