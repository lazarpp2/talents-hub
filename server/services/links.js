const MAX_LINK_LENGTH = 500
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i

export const isBlank = input =>
  input === undefined || input === null || (typeof input === 'string' && input.trim() === '')

// The result becomes a clickable link, so only http and https may get through:
// never javascript:, data: and the like. Returns null when the input is not a link.
export function normalizeLink(input) {
  if (typeof input !== 'string') return null
  const text = input.trim()
  if (text.length > MAX_LINK_LENGTH) return null
  try {
    const url = new URL(HAS_SCHEME.test(text) ? text : `https://${text}`)
    const isWeb = url.protocol === 'http:' || url.protocol === 'https:'
    // A username or password means an email address was typed, or the real host is hidden.
    if (url.username || url.password) return null
    // Encoding can lengthen a link. What is stored must pass this check again on edit.
    if (url.href.length > MAX_LINK_LENGTH) return null
    return isWeb && url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}
