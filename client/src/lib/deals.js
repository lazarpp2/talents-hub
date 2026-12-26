// How a deal's terms are written. null stays null, so the caller can show a dash; 0 is a real term.
export const formatNumber = value => (value === null ? null : value.toLocaleString('en-US'))
export const formatPercent = value => (value === null ? null : `${value}%`)
