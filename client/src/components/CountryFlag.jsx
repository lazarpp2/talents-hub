import { countryName } from '../lib/countries.js'

// An image, not an emoji: Windows does not draw flag emoji.
export default function CountryFlag({ code }) {
  return (
    <span title={countryName(code)}>
      <span className={`fi fi-${code.toLowerCase()}`} aria-hidden="true" /> {code}
    </span>
  )
}
