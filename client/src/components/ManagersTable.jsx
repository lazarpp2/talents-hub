import { FaTrash } from 'react-icons/fa6'
import styles from './ManagersTable.module.css'

const STATUS_LABELS = { active: 'Active', invited: 'Invited', expired: 'Invite expired' }

export default function ManagersTable({ managers, renewingId, onRenew, onDelete }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Email</th>
            <th scope="col">Status</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {managers.map(manager => (
            <tr key={manager.id}>
              <td><span className={styles.truncate} title={manager.name}>{manager.name}</span></td>
              <td><span className={styles.truncate} title={manager.email}>{manager.email}</span></td>
              <td>{STATUS_LABELS[manager.status]}</td>
              <td>
                <div className={styles.actions}>
                  {manager.status !== 'active' && (
                    <button
                      className={styles.button}
                      type="button"
                      onClick={() => onRenew(manager)}
                      disabled={renewingId !== null}
                      aria-label={`New link for ${manager.name}`}
                    >
                      New link
                    </button>
                  )}
                  <button
                    className={styles.iconButton}
                    type="button"
                    onClick={() => onDelete(manager)}
                    aria-label={`Delete ${manager.name}`}
                    title={`Delete ${manager.name}`}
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
