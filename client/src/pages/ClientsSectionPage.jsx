import { NavLink, Outlet } from 'react-router-dom'
import SoonTab from '../components/SoonTab.jsx'
import styles from './InvoicingPage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function ClientsSectionPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Clients</h1>
      <nav className={styles.tabs} aria-label="Clients">
        <NavLink to="/app/clients" end className={tabClass}>Clients</NavLink>
        <SoonTab>Prospects</SoonTab>
        <NavLink to="/app/clients/fraud" className={tabClass}>Fraud</NavLink>
        <NavLink to="/app/clients/stopped" className={tabClass}>Stopped</NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
