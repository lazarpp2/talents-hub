import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function FixFeeSectionPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Fix Fees</h1>
      <nav className={styles.tabs} aria-label="Fix Fees">
        <NavLink to="/app/fix-fees/new-deals" className={tabClass}>New Deals</NavLink>
        <NavLink to="/app/fix-fees/accumulated" className={tabClass}>Accumulated Deals</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
