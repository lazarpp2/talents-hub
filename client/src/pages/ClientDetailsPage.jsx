import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { CLIENT_TYPES, DEAL_MODELS, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import ClientFormDialog from '../components/ClientFormDialog.jsx'
import CountryFlag from '../components/CountryFlag.jsx'
import styles from './ClientDetailsPage.module.css'

function Item({ label, children }) {
  return (
    <div className={styles.item}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children ?? <span className={styles.muted}>—</span>}</dd>
    </div>
  )
}

function externalLink(url) {
  if (!url) return null
  return (
    <a className={styles.link} href={url} target="_blank" rel="noopener noreferrer">
      {url}
    </a>
  )
}

export default function ClientDetailsPage() {
  const { client, onClientSaved } = useOutletContext()
  const [editing, setEditing] = useState(false)

  function handleSaved(saved) {
    onClientSaved(saved)
    setEditing(false)
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h2 className={styles.title}>Details</h2>
        <button className={styles.button} type="button" onClick={() => setEditing(true)}>Edit</button>
      </div>
      <dl className={styles.card}>
        <Item label="Username">{client.username}</Item>
        <Item label="Streamer">{client.streamer}</Item>
        <Item label="Telegram Contact">{client.telegram_contact}</Item>
        <Item label="Link to Channel">{externalLink(client.channel_url)}</Item>
        <Item label="Link to Instagram">{externalLink(client.instagram_url)}</Item>
        <Item label="Link to Discord">{externalLink(client.discord_url)}</Item>
        <Item label="Link to Telegram">{externalLink(client.telegram_url)}</Item>
        <Item label="Deal Model">{labelFor(DEAL_MODELS, client.deal_model)}</Item>
        <Item label="Type">{labelFor(CLIENT_TYPES, client.type)}</Item>
        <Item label="Crypto Brands">{client.crypto_brands ? 'Yes' : 'No'}</Item>
        <Item label="Payment Type">{labelFor(PAYMENT_TYPES, client.payment_type)}</Item>
        <Item label="Main GEO"><CountryFlag code={client.main_geo} /></Item>
        <Item label="Other GEOs">
          {client.other_geos.length > 0 ? (
            <span className={styles.countries}>
              {client.other_geos.map(code => <CountryFlag key={code} code={code} />)}
            </span>
          ) : null}
        </Item>
      </dl>
      {editing && (
        <ClientFormDialog client={client} onClose={() => setEditing(false)} onSaved={handleSaved} />
      )}
    </div>
  )
}
