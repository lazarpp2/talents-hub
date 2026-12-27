import styles from '../pages/InvoicingPage.module.css'

// A tab that is not built yet: text only, so it cannot be focused or followed.
export default function SoonTab({ children }) {
  return (
    <span className={`${styles.tab} ${styles.disabled}`} aria-disabled="true">
      {children}
      <small className={styles.soon}>Soon</small>
    </span>
  )
}
