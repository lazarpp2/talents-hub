import { NavLink, Outlet } from 'react-router-dom'
import styles from './ConfigurationsPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function ConfigurationsPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Configurations</h1>
      <nav className={styles.tabs} aria-label="Configurations">
        <NavLink to="/app/configurations/managers" className={tabClass}>Managers</NavLink>
        <NavLink to="/app/configurations/aff-systems" className={tabClass}>Aff Systems</NavLink>
        <NavLink to="/app/configurations/payment-details" className={tabClass}>Payment Details</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
