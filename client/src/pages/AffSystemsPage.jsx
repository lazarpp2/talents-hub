import { useEffect } from 'react'
import styles from './AffSystemsPage.module.css'

export default function AffSystemsPage() {
  useEffect(() => {
    document.title = 'Talents Hub — Aff Systems'
  }, [])

  return (
    <>
      <h2 className={styles.title}>Aff Systems</h2>
      <p className={styles.text}>Coming soon.</p>
    </>
  )
}
