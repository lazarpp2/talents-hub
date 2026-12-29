import { useCallback, useEffect, useState } from 'react'
import MonthlyComparison from '../components/MonthlyComparison.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import styles from './DashboardPage.module.css'

function Card({ title, muted = false, children }) {
  return (
    <div className={muted ? `${styles.card} ${styles.soon}` : styles.card}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {children}
    </div>
  )
}

function Figure({ label, note, valueClass, children }) {
  return (
    <div className={styles.figure}>
      <dt className={styles.label}>
        {label}
        {note && <span className={styles.note}>{note}</span>}
      </dt>
      <dd className={valueClass}>{children}</dd>
    </div>
  )
}

function CountFigure({ label, note, value }) {
  return <Figure label={label} note={note} valueClass={styles.count}>{value}</Figure>
}

// One line per currency: different currencies are never added together.
function MoneyFigure({ label, totals }) {
  const lines = totals.length > 0 ? totals : [{ currency: null, amount: 0 }]
  return (
    <Figure label={label} valueClass={styles.money}>
      {lines.map(({ currency, amount }) => (
        <span key={String(currency)} className={amount < 0 ? `${styles.line} ${styles.negative}` : styles.line}>
          {formatMoney(amount, currency)}
        </span>
      ))}
    </Figure>
  )
}

export default function DashboardPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setData(await request('/api/dashboard'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Dashboard'
    load()
  }, [load])

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!data) return <p className={styles.muted}>Loading highlights…</p>

    const { clients, brands, available_revenue: revenue } = data
    return (
      <section className={styles.highlights} aria-labelledby="highlights-title">
        <h2 className={styles.heading} id="highlights-title">Highlights</h2>
        <div className={styles.grid}>
          <Card title="Clients">
            <dl className={styles.figures}>
              <CountFigure label="Active Clients" value={clients.active} />
              <CountFigure label="New Clients" note="This month" value={clients.new} />
            </dl>
          </Card>
          <Card title="Brands">
            <dl className={styles.figures}>
              <CountFigure label="Active Brands" value={brands.active} />
              <CountFigure label="New Brands" note="This month" value={brands.new} />
            </dl>
          </Card>
          <Card title="Available Revenue">
            <dl className={styles.figures}>
              <MoneyFigure label="Clients" totals={revenue.clients} />
              <MoneyFigure label="Talents" totals={revenue.talents} />
            </dl>
          </Card>
          <Card title="Pending Payments" muted>
            <p className={styles.muted}>Coming soon</p>
          </Card>
        </div>
      </section>
    )
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Dashboard</h1>
      {renderContent()}
      <MonthlyComparison />
    </div>
  )
}
