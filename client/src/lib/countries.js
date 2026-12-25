import { COUNTRY_CODES } from '../../../shared/countries.js'

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

export function countryName(code) {
  return regionNames.of(code)
}

export const COUNTRIES = COUNTRY_CODES
  .map(code => ({ code, name: countryName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name))
