import { useEffect } from 'react'
import styles from './DashboardPage.module.css'

export default function DashboardPage() {
  useEffect(() => {
    document.title = 'Talents Hub — Dashboard'
  }, [])

  return (
    <>
      <h1 className={styles.title}>Dashboard</h1>
      <p className={styles.text}>Your dashboard is coming soon.</p>
    </>
  )
}
