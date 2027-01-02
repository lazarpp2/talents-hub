import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function TalentsSectionPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Talents $$$</h1>
      <nav className={styles.tabs} aria-label="Talents $$$">
        <NavLink to="/app/talents/balance-clients" className={tabClass}>Balance (Clients)</NavLink>
        <NavLink to="/app/talents/balance-brands" className={tabClass}>Balance (Brand)</NavLink>
        <NavLink to="/app/talents/requested" className={tabClass}>Requested</NavLink>
        <NavLink to="/app/talents/paid" className={tabClass}>Paid</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
