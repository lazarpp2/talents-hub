import { useEffect } from 'react'
import styles from './ComingSoonPage.module.css'

export default function ComingSoonPage() {
  useEffect(() => {
    document.title = 'Talents Hub — Coming soon'
  }, [])

  return (
    <main className={styles.page}>
      <div>
        <h1 className={styles.title}>Talents Hub</h1>
        <p className={styles.text}>Coming soon.</p>
      </div>
    </main>
  )
}
