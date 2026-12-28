import { Link } from 'react-router-dom'
import CountryFlag from './CountryFlag.jsx'
import ownStyles from './ClientStatusTable.module.css'
import styles from './ClientsTable.module.css'

export default function ClientStatusTable({ clients, onEdit }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Username (Streamer)</th>
            <th scope="col">Main GEO</th>
            <th scope="col">Channel</th>
            <th scope="col">Reason</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {clients.map(client => {
            const name = `${client.username} (${client.streamer})`
            return (
              <tr key={client.id}>
                <td>
                  <Link
                    className={`${styles.link} ${styles.truncate}`}
                    to={`/app/clients/${client.id}`}
                    title={name}
                  >
                    {name}
                  </Link>
                </td>
                <td><CountryFlag code={client.main_geo} /></td>
                <td>
                  <a className={styles.link} href={client.channel_url} target="_blank" rel="noopener noreferrer">
                    View channel
                  </a>
                </td>
                {/* The limits are on a block: browsers may ignore a min or max width on a cell. */}
                <td><div className={ownStyles.reason}>{client.status_reason}</div></td>
                <td>
                  <button
                    className={styles.button}
                    type="button"
                    onClick={() => onEdit(client)}
                    aria-label={`Edit status of ${client.username}`}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
