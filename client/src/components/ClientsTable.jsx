import { FaCircleStop, FaDiscord, FaInstagram, FaPen, FaTelegram, FaTrash } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { CLIENT_TYPES, DEAL_MODELS, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import CountryFlag from './CountryFlag.jsx'
import styles from './ClientsTable.module.css'

const SOCIALS = [
  { key: 'discord_url', label: 'Discord', Icon: FaDiscord },
  { key: 'telegram_url', label: 'Telegram', Icon: FaTelegram },
  { key: 'instagram_url', label: 'Instagram', Icon: FaInstagram },
]

function Socials({ client }) {
  const links = SOCIALS.filter(({ key }) => client[key])
  if (links.length === 0) return <span className={styles.muted}>—</span>

  return (
    <div className={styles.socials}>
      {links.map(({ key, label, Icon }) => (
        <a
          key={key}
          className={styles.iconLink}
          href={client[key]}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          title={label}
        >
          <Icon aria-hidden="true" />
        </a>
      ))}
    </div>
  )
}

export default function ClientsTable({ clients, onNewDeal, onStop, onEdit, onDelete }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Username</th>
            <th scope="col">Streamer</th>
            <th scope="col">Main GEO</th>
            <th scope="col">Payment Type</th>
            <th scope="col">Deal Model</th>
            <th scope="col">Type</th>
            <th scope="col">Channel</th>
            <th scope="col">Socials</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {clients.map(client => (
            <tr key={client.id}>
              <td>
                <Link
                  className={`${styles.link} ${styles.truncate}`}
                  to={`/app/clients/${client.id}`}
                  title={client.username}
                >
                  {client.username}
                </Link>
              </td>
              <td><span className={styles.truncate} title={client.streamer}>{client.streamer}</span></td>
              <td><CountryFlag code={client.main_geo} /></td>
              <td>{labelFor(PAYMENT_TYPES, client.payment_type)}</td>
              <td>{labelFor(DEAL_MODELS, client.deal_model)}</td>
              <td>{labelFor(CLIENT_TYPES, client.type)}</td>
              <td>
                <a className={styles.link} href={client.channel_url} target="_blank" rel="noopener noreferrer">
                  View channel
                </a>
              </td>
              <td><Socials client={client} /></td>
              <td>
                <div className={styles.actions}>
                  <button
                    className={styles.button}
                    type="button"
                    onClick={() => onNewDeal(client)}
                    aria-label={`New Deal for ${client.username}`}
                  >
                    New Deal
                  </button>
                  <button
                    className={`${styles.button} ${styles.withIcon}`}
                    type="button"
                    onClick={() => onStop(client)}
                    aria-label={`Stop ${client.username}`}
                  >
                    <FaCircleStop aria-hidden="true" />
                    Stop
                  </button>
                  <button
                    className={styles.iconButton}
                    type="button"
                    onClick={() => onEdit(client)}
                    aria-label={`Edit ${client.username}`}
                    title={`Edit ${client.username}`}
                  >
                    <FaPen aria-hidden="true" />
                  </button>
                  <button
                    className={styles.iconButton}
                    type="button"
                    onClick={() => onDelete(client)}
                    aria-label={`Delete ${client.username}`}
                    title={`Delete ${client.username}`}
                  >
                    <FaTrash aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
