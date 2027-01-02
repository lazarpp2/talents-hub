import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function RevenueSectionPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Revenue</h1>
      <nav className={styles.tabs} aria-label="Revenue">
        <NavLink to="/app/revenue/month-closure" className={tabClass}>Month Closure</NavLink>
        <NavLink to="/app/revenue/accumulated" className={tabClass}>Accumulated Deals</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
