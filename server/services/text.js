// Returns the trimmed text, null when blank, or undefined when it is not acceptable.
export function optionalText(input, maxLength) {
  const text = input ?? ''
  if (typeof text !== 'string' || text.trim().length > maxLength) return undefined
  return text.trim() || null
}
