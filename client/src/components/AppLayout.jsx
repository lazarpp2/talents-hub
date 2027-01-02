import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.jsx'
import styles from './AppLayout.module.css'

function linkClass({ isActive }) {
  return isActive ? `${styles.link} ${styles.active}` : styles.link
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  async function handleSignOut() {
    setError('')
    try {
      await logout()
      navigate('/login')
    } catch (err) {
      // The session cookie is still set, so say so instead of looking signed out.
      setError(err.message)
    }
  }

  return (
    <div className={styles.layout}>
      <div className={styles.sidebar}>
        <p className={styles.brand}>Talents Hub</p>
        <nav className={styles.nav} aria-label="Main">
          <NavLink to="/app" end className={linkClass}>Dashboard</NavLink>
          <NavLink to="/app/clients" className={linkClass}>Clients</NavLink>
          <NavLink to="/app/brands" end className={linkClass}>Brands</NavLink>
          <NavLink to="/app/brands/deals" className={state => `${linkClass(state)} ${styles.subLink}`}>
            Deals
          </NavLink>
          <NavLink to="/app/reports" className={linkClass}>Reports</NavLink>
          <NavLink to="/app/invoicing" className={linkClass}>AFF Invoicing</NavLink>
          <NavLink to="/app/our-invoices" className={linkClass}>Our Invoices</NavLink>
          <NavLink to="/app/revenue" className={linkClass}>Revenue</NavLink>
          <NavLink to="/app/fix-fees" className={linkClass}>Fix Fees</NavLink>
          <NavLink to="/app/payments" className={linkClass}>Payments</NavLink>
          <NavLink to="/app/talents" className={linkClass}>Talents $$$</NavLink>
        </nav>
        <div className={styles.bottom}>
          {user.role === 'admin' && (
            <nav className={styles.nav} aria-label="Settings">
              <NavLink to="/app/configurations" className={linkClass}>Configurations</NavLink>
            </nav>
          )}
          <div className={styles.account}>
            <p className={styles.email}>{user.email}</p>
            <button className={styles.button} type="button" onClick={handleSignOut}>Sign out</button>
            {error && <p className={styles.error} role="alert">{error}</p>}
          </div>
        </div>
      </div>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
