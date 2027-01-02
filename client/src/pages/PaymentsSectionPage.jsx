import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function PaymentsSectionPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Payments</h1>
      <nav className={styles.tabs} aria-label="Payments">
        <NavLink to="/app/payments/invoices" className={tabClass}>Invoices</NavLink>
        <NavLink to="/app/payments/sent" className={tabClass}>Sent</NavLink>
        <NavLink to="/app/payments/received" className={tabClass}>Received</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
