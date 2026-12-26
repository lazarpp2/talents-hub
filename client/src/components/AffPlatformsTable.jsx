import styles from './AffPlatformsTable.module.css'

const displayUrl = url => url.replace(/^https?:\/\//i, '').replace(/\/$/, '')

export default function AffPlatformsTable({ platforms }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">API Documentation</th>
          </tr>
        </thead>
        <tbody>
          {platforms.map(platform => (
            <tr key={platform.id}>
              <td><span className={styles.truncate} title={platform.name}>{platform.name}</span></td>
              <td>
                {platform.api_docs_url ? (
                  <a
                    className={`${styles.link} ${styles.truncate}`}
                    href={platform.api_docs_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={platform.api_docs_url}
                  >
                    {displayUrl(platform.api_docs_url)}
                  </a>
                ) : <span className={styles.muted}>—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
