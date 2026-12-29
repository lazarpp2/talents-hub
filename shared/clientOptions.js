export const DEAL_MODELS = [
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'fix_fee', label: 'Fix Fee' },
  { value: 'both', label: 'Both' },
]
export const CLIENT_TYPES = [
  { value: 'pay_per_stream', label: 'Pay Per Stream' },
  { value: 'monthly', label: 'Monthly' },
]
export const PAYMENT_TYPES = [
  { value: 'bank', label: 'Bank' },
  { value: 'crypto', label: 'Crypto' },
]
// The currency a payment requested from a client is in, by PAYMENT_TYPES value.
export const CLIENT_FEE_CURRENCIES = { bank: 'EUR', crypto: 'USD' }
export const CLIENT_STATUSES = [
  { value: 'client', label: 'Client' },
  { value: 'stopped', label: 'Stopped' },
  { value: 'fraud', label: 'Fraud' },
]
export const BRAND_CURRENCIES = [
  { value: 'USD', label: 'USD' },
  { value: 'EUR', label: 'EUR' },
]
export const PAYMENT_RECIPIENTS = [
  { value: 'talents', label: 'Talents' },
  { value: 'streamer', label: 'Streamer' },
]
// Who takes a deal's revenue from the brand.
export const REVENUE_RECIPIENTS = [
  { value: 'talents', label: 'Talents' },
  { value: 'client', label: 'Client' },
]
export const labelFor = (options, value) =>
  options.find(option => option.value === value)?.label ?? value
