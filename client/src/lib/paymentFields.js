export const CRYPTO_FIELDS = [
  { name: 'currency', label: 'Currency', maxLength: 100 },
  { name: 'wallet', label: 'Wallet', maxLength: 255 },
  { name: 'network', label: 'Network', maxLength: 100 },
]

export const BANK_FIELDS = [
  { name: 'company', label: 'Company', maxLength: 100 },
  { name: 'iban', label: 'IBAN', maxLength: 100 },
  { name: 'address', label: 'Address', maxLength: 255, multiline: true },
  { name: 'tax_id', label: 'TAX ID', maxLength: 100 },
]

// One line naming a saved payment method. The wallet and IBAN are never shortened.
export function paymentMethodSummary(method) {
  const parts = method.type === 'crypto'
    ? [method.currency, method.network, method.wallet]
    : [method.company, method.iban]
  return parts.filter(part => part !== null).join(' · ')
}
