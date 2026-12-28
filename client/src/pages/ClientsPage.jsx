import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ClientFilters, { EMPTY_FILTERS } from '../components/ClientFilters.jsx'
import ClientFormDialog from '../components/ClientFormDialog.jsx'
import ClientStatusDialog from '../components/ClientStatusDialog.jsx'
import ClientsTable from '../components/ClientsTable.jsx'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import NewDealDialog from '../components/NewDealDialog.jsx'
import { request } from '../lib/api.js'
import styles from './ClientsPage.module.css'

// An empty filter matches everything. Filters combine with AND.
function matches(client, { type, country, deal_model, crypto }) {
  return (
    (!type || client.type === type) &&
    (!country || client.main_geo === country) &&
    (!deal_model || client.deal_model === deal_model) &&
    (!crypto || client.crypto_brands === (crypto === 'yes'))
  )
}

export default function ClientsPage() {
  const [clients, setClients] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [error, setError] = useState('')
  // The number of the open Add dialog, or null. Each opening gets a new one.
  const [adding, setAdding] = useState(null)
  const addCount = useRef(0)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  // The client whose status is being changed, or null.
  const [editingStatus, setEditingStatus] = useState(null)
  // The client a deal is being created for, or null.
  const [dealClient, setDealClient] = useState(null)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setError('')
    try {
      setClients(await request('/api/clients'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Clients'
    load()
  }, [load])

  // Stopped and Fraud clients are not listed here.
  const active = clients?.filter(client => client.status === 'client')

  // An edit, delete or status change can remove the last client of the filtered country. Its option
  // goes with it, so the select would show "All" while still filtering.
  if (filters.country && active && !active.some(client => client.main_geo === filters.country)) {
    setFilters({ ...filters, country: '' })
  }

  const visible = active?.filter(client => matches(client, filters))

  // The new client goes first, as the server would list it, with no filter hiding it.
  function handleCreated(client, dialog) {
    setClients(current => [client, ...current])
    setFilters(EMPTY_FILTERS)
    setAdding(current => (current === dialog ? null : current))
  }

  // All of these close only their own dialog: a request can finish after that
  // dialog was cancelled and another one opened.
  function handleSaved(saved) {
    setClients(current => current.map(client => (client.id === saved.id ? saved : client)))
    setEditing(current => (current?.id === saved.id ? null : current))
  }

  function handleStatusSaved(saved) {
    setClients(current => current.map(client => (client.id === saved.id ? saved : client)))
    setEditingStatus(current => (current?.id === saved.id ? null : current))
  }

  function handleDeleted(id) {
    setClients(current => current.filter(client => client.id !== id))
    setDeleting(current => (current?.id === id ? null : current))
  }

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!clients) return <p className={styles.muted}>Loading clients…</p>
    if (active.length === 0) return <p className={styles.muted}>No clients yet.</p>
    return (
      <>
        <ClientFilters clients={active} filters={filters} onChange={setFilters} />
        {visible.length === 0
          ? <p className={styles.muted}>No clients match these filters.</p>
          : (
            <ClientsTable
              clients={visible}
              onNewDeal={setDealClient}
              onEditStatus={setEditingStatus}
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          )}
      </>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Clients</h2>
          {visible && (
            <p className={styles.muted}>{visible.length} {visible.length === 1 ? 'client' : 'clients'}</p>
          )}
        </div>
        {clients && (
          <button className={styles.addButton} type="button" onClick={() => setAdding(++addCount.current)}>
            Add client
          </button>
        )}
      </div>
      {renderContent()}
      {adding && (
        <ClientFormDialog
          key={adding}
          onClose={() => setAdding(null)}
          onSaved={client => handleCreated(client, adding)}
        />
      )}
      {editing && (
        <ClientFormDialog
          key={editing.id}
          client={editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
      {editingStatus && (
        <ClientStatusDialog
          key={editingStatus.id}
          client={editingStatus}
          onClose={() => setEditingStatus(null)}
          onSaved={handleStatusSaved}
        />
      )}
      {dealClient && (
        <NewDealDialog
          key={dealClient.id}
          client={dealClient}
          onClose={() => setDealClient(null)}
          onCreated={() => navigate('/app/brands/deals')}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          title="Delete client"
          path={`/api/clients/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          Delete {deleting.username} ({deleting.streamer})? Their payment details are deleted too. This cannot be undone.
        </ConfirmDeleteDialog>
      )}
    </div>
  )
}
