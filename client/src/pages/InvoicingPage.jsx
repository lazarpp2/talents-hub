import { NavLink, Outlet } from 'react-router-dom'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

// A tab that is not built yet: text only, so it cannot be focused or followed.
function SoonTab({ children }) {
  return (
    <span className={`${styles.tab} ${styles.disabled}`} aria-disabled="true">
      {children}
      <small className={styles.soon}>Soon</small>
    </span>
  )
}

export default function InvoicingPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>AFF Invoicing</h1>
      <nav className={styles.tabs} aria-label="AFF Invoicing">
        <NavLink to="/app/invoicing/fix-fees" className={tabClass}>Fix Fees</NavLink>
        <NavLink to="/app/invoicing/month-closure" className={tabClass}>Month Closure</NavLink>
        <SoonTab>Streamer Fees</SoonTab>
        <NavLink to="/app/invoicing/for-invoices" className={tabClass}>For Invoices</NavLink>
        <NavLink to="/app/invoicing/invoices" className={tabClass}>Invoices</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
