import { useState } from 'react'
import { CLIENT_STATUSES, labelFor } from '../../../shared/clientOptions.js'
import styles from './ClientSelect.module.css'

const clientName = client => `${client.username} (${client.streamer})`

// value is the chosen client's id, or null.
export default function ClientSelect({ id, clients, value, onChange }) {
  const [search, setSearch] = useState('')

  const query = search.trim().toLowerCase()
  const matches = clients.filter(({ username, streamer }) =>
    username.toLowerCase().includes(query) || streamer.toLowerCase().includes(query))
  const chosen = clients.find(client => client.id === value)

  return (
    <div className={styles.select}>
      {chosen && <p className={styles.selected}>Selected: {clientName(chosen)}</p>}
      <input
        id={id}
        className={styles.input}
        type="text"
        placeholder="Search clients"
        autoComplete="off"
        value={search}
        onChange={event => setSearch(event.target.value)}
        // Enter would otherwise submit the surrounding form.
        onKeyDown={event => {
          if (event.key === 'Enter') event.preventDefault()
        }}
      />
      <div className={styles.list} role="radiogroup" aria-label="Client">
        {matches.length === 0 && <p className={styles.empty}>No clients found</p>}
        {matches.map(client => (
          // Not required: the search can hide the chosen radio, which would block the form.
          <label key={client.id} className={styles.option}>
            <input
              type="radio"
              name="client"
              checked={value === client.id}
              onChange={() => onChange(client.id)}
            />
            <span className={styles.name}>
              {clientName(client)}
              {client.status !== 'client' && (
                <span className={styles.status}> {labelFor(CLIENT_STATUSES, client.status)}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
