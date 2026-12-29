import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function OurInvoicesPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Our Invoices</h1>
      <nav className={styles.tabs} aria-label="Our Invoices">
        <NavLink to="/app/our-invoices/revenue" className={tabClass}>Revenue</NavLink>
        <NavLink to="/app/our-invoices/fix-fees" className={tabClass}>Fix Fees</NavLink>
        <NavLink to="/app/our-invoices/accumulated" className={tabClass}>Accumulated Revenue</NavLink>
        <NavLink to="/app/our-invoices/invoices" className={tabClass}>Invoices</NavLink>
        <NavLink to="/app/our-invoices/sent" className={tabClass}>Sent</NavLink>
        <NavLink to="/app/our-invoices/received" className={tabClass}>Received</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
