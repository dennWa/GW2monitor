import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  X,
  Scale,
  Trash2,
} from 'lucide-react'
import { Item, Money } from './ui'
import { matchTrades } from './matching.mjs'
import './trades.css'

const tabs = {
  resale: 'Wiederverkäufe',
  buys: 'Käufe',
  sells: 'Verkäufe',
  openSells: 'Angebote',
  openBuys: 'Kaufaufträge',
}
const labels = {
  buys: 'Gekauft',
  sells: 'Verkauft',
  openSells: 'Im Verkauf',
  openBuys: 'Bestellt',
}
const pageSize = 30
const formatDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })
const count = (n) => n.toLocaleString('de-DE')

function localTime(iso) {
  const d = iso ? new Date(iso) : new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}

function TradeForm({ initial, tab, items, onSave, onClose }) {
  const modal = useRef(null)
  const defaultType = tab === 'sells' || tab === 'openSells' ? tab : 'buys'
  const [type, setType] = useState(initial?.type || defaultType)
  const [id, setId] = useState(initial?.item_id)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [created, setCreated] = useState(() => localTime(initial?.created))
  const [purchased, setPurchased] = useState(() => localTime(initial?.purchased))
  const price = initial?.price || 0
  useEffect(() => {
    const node = modal.current
    node.showModal()
    return () => node.close()
  }, [])

  const options = useMemo(() => {
    const term = query.trim().toLowerCase()
    const result = []
    if (term) {
      for (const item of items.values()) {
        if (item.id === Number(term) || item.name.toLowerCase().includes(term)) result.push(item)
        if (result.length === 8) break
      }
    }
    return result
  }, [items, query])

  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.target)
    const copper =
      Number(form.get('gold')) * 10000 + Number(form.get('silver')) * 100 + Number(form.get('copper'))
    if (!id) return setError('Bitte wähle einen Gegenstand aus der Liste aus.')
    if (!copper) return setError('Bitte gib einen Stückpreis ein.')
    const start = new Date(created)
    const end = type === 'sells' ? new Date(purchased) : start
    if (end < start) return setError('Der Verkauf liegt vor dem Einstellen.')
    if (end > new Date()) return setError('Der Zeitpunkt liegt in der Zukunft.')
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      item_id: id,
      type,
      price: copper,
      quantity: Number(form.get('quantity')),
      created: start.toISOString(),
      purchased: type === 'openSells' ? undefined : end.toISOString(),
    })
  }

  return (
    <dialog ref={modal} className="trade-modal" onCancel={onClose} aria-labelledby="trade-title">
      <form onSubmit={submit}>
        <div className="trade-flex">
          <h2 id="trade-title">{initial ? 'Trade bearbeiten' : 'Trade hinzufügen'}</h2>
          <button type="button" className="trade-icon" aria-label="Schließen" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <label>
          Vorgang
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="buys">Kauf</option>
            <option value="openSells">Verkaufsangebot</option>
            <option value="sells">Verkauf</option>
          </select>
        </label>
        {id ? (
          <div className="trade-flex trade-picked">
            <span>{items.get(id)?.name || 'ID ' + id}</span>
            <button
              type="button"
              className="trade-action"
              onClick={() => {
                setId(null)
                setQuery('')
              }}
            >
              Ändern
            </button>
          </div>
        ) : (
          <div>
            <label>
              Gegenstand
              <input
                className="input"
                placeholder="Name oder ID suchen"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {query.trim() && (
              <div className="trade-options">
                {options.map((item) => (
                  <button key={item.id} type="button" onClick={() => setId(item.id)}>
                    {item.name} <span className="muted">#{item.id}</span>
                  </button>
                ))}
                {!options.length && <span className="muted">Nichts gefunden</span>}
              </div>
            )}
          </div>
        )}
        <div className="trade-form-row">
          <label>
            Menge
            <input
              className="input"
              type="number"
              name="quantity"
              required
              min={1}
              max={1000000}
              defaultValue={initial?.quantity || 1}
            />
          </label>
          <label>
            {type === 'buys' ? 'Gekauft am' : 'Eingestellt am'}
            <input
              className="input"
              type="datetime-local"
              step="1"
              required
              value={created}
              onChange={(e) => setCreated(e.target.value)}
            />
          </label>
        </div>
        {type === 'sells' && (
          <label>
            Verkauft am
            <input
              className="input"
              type="datetime-local"
              step="1"
              required
              value={purchased}
              onChange={(e) => setPurchased(e.target.value)}
            />
          </label>
        )}
        <fieldset>
          <legend>Stückpreis vor Gebühren</legend>
          <div className="trade-form-row">
            <label>
              Gold
              <input
                className="input"
                type="number"
                min={0}
                max={100000}
                name="gold"
                defaultValue={Math.floor(price / 10000)}
              />
            </label>
            <label>
              Silber
              <input
                className="input"
                type="number"
                min={0}
                max={99}
                name="silver"
                defaultValue={Math.floor(price / 100) % 100}
              />
            </label>
            <label>
              Kupfer
              <input
                className="input"
                type="number"
                min={0}
                max={99}
                name="copper"
                defaultValue={price % 100}
              />
            </label>
          </div>
        </fieldset>
        {error && (
          <span role="alert" className="negative">
            {error}
          </span>
        )}
        <button className="button primary">{initial ? 'Änderungen speichern' : 'Trade speichern'}</button>
      </form>
    </dialog>
  )
}

function Details({ row, onLimit, onEdit, onRemove }) {
  const [confirm, setConfirm] = useState(false)
  const isSale = row.type === 'sells' || row.type === 'openSells'
  return (
    <div className="trade-detail">
      {row.matches.length > 0 && (
        <div className="trade-matches">
          <strong>{isSale ? 'Zugeordnete Käufe' : 'Zugeordnete Verkäufe und Angebote'}</strong>
          {row.matches.map(({ trade, count: amount }) => (
            <div key={trade.key}>
              <span>
                {labels[trade.type]} · {formatDate.format(trade.displayTime)}
              </span>
              <span>
                {count(amount)} × <Money value={trade.price} />
              </span>
            </div>
          ))}
          {isSale && (
            <div>
              <span>{row.type === 'sells' ? 'Gebühren' : 'Erwartete Gebühren'}</span>
              <Money value={row.fees} />
            </div>
          )}
        </div>
      )}
      {row.allowed > row.matched && (
        <span className="muted">
          {count(row.allowed - row.matched)} Stück{' '}
          {isSale ? 'ohne passenden Kauf' : 'ohne Verkaufsangebot oder Verkauf'}
        </span>
      )}
      <div className="trade-flex">
        <form
          className="trade-limit"
          key={row.allowed}
          onSubmit={(event) => {
            event.preventDefault()
            onLimit(Number(new FormData(event.currentTarget).get('allowed')))
          }}
        >
          <label>
            Berücksichtigen{' '}
            <input
              className="input"
              type="number"
              min={0}
              max={row.quantity}
              defaultValue={row.allowed}
              name="allowed"
              required
            />{' '}
            von {count(row.quantity)}
          </label>
          <button className="button">Übernehmen</button>
        </form>
        <div className="trade-controls">
          <button className="trade-action" onClick={() => onLimit(row.allowed ? 0 : row.quantity)}>
            {row.allowed ? 'Ausschließen' : 'Einbeziehen'}
          </button>
          {row.isManual && (
            <>
              <button className="trade-action" onClick={onEdit}>
                Bearbeiten
              </button>
              {confirm ? (
                <>
                  <button className="trade-action negative" onClick={onRemove}>
                    Endgültig löschen
                  </button>
                  <button className="trade-action" onClick={() => setConfirm(false)}>
                    Abbrechen
                  </button>
                </>
              ) : (
                <button
                  className="trade-icon"
                  onClick={() => setConfirm(true)}
                  aria-label="Manuellen Trade löschen"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Trades({ account, settings, update, items }) {
  const ledger = settings.trades
  const [tab, setTab] = useState('resale')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState({ field: 'displayTime', direction: -1 })
  const [expanded, setExpanded] = useState('')
  const [page, setPage] = useState(0)
  const [form, setForm] = useState(null)
  const { rows, totals } = useMemo(() => matchTrades(account, ledger), [account, ledger])
  const saleTab = tab === 'resale' || tab === 'sells' || tab === 'openSells'
  const showMatch = tab !== 'openBuys'
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    const result = rows.filter((row) => {
      if (tab === 'resale') {
        if (!row.matched || !['sells', 'openSells'].includes(row.type)) return false
      } else if (row.type !== tab) return false
      if (filter === 'unmatched' && row.matched >= row.allowed) return false
      if (filter === 'excluded' && row.allowed === row.quantity) return false
      if (filter === 'manual' && !row.isManual) return false
      if (['sells', 'openSells'].includes(filter) && row.type !== filter) return false
      return (
        !term || row.item_id === Number(term) || items.get(row.item_id)?.name.toLowerCase().includes(term)
      )
    })
    return result.sort((a, b) => {
      if (sort.field === 'name') {
        const name = (row) => items.get(row.item_id)?.name || ''
        return sort.direction * name(a).localeCompare(name(b), 'de')
      }
      return sort.direction * ((a[sort.field] ?? 0) - (b[sort.field] ?? 0))
    })
  }, [rows, items, query, tab, filter, sort])
  const last = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const current = Math.min(page, last)
  const start = current * pageSize

  function selectTab(next) {
    setTab(next)
    setSort({ field: 'displayTime', direction: -1 })
    setExpanded('')
    setFilter('all')
    setPage(0)
  }

  function applyLimit(row, value) {
    const limits = { ...ledger?.limits }
    if (value === row.quantity) delete limits[row.key]
    else limits[row.key] = value
    update({ trades: { ...ledger, limits } })
    if (!value && tab === 'resale') selectTab(row.type)
  }

  function changeManual(record, remove = false) {
    const manual = (ledger?.manual || []).filter((t) => t.id !== record.id)
    if (!remove) manual.push(record)
    const limits = { ...ledger?.limits }
    delete limits['manual/' + record.id]
    update({ trades: { manual, limits } })
    setForm(null)
    if (!remove) {
      selectTab(record.type)
      setQuery('')
    }
  }

  function column(field, title) {
    const active = sort.field === field
    const Icon = !active ? ArrowUpDown : sort.direction === 1 ? ArrowUp : ArrowDown
    return (
      <th aria-sort={active ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'}>
        <button
          onClick={() => {
            setSort({ field, direction: active ? -sort.direction : field === 'name' ? 1 : -1 })
            setPage(0)
          }}
        >
          {title} <Icon size={13} />
        </button>
      </th>
    )
  }

  return (
    <div className="trades">
      <div className="trade-stats">
        <div className="panel">
          <span>Umsatz</span>
          <strong>
            <Money value={totals.revenue} />
          </strong>
        </div>
        <div className="panel">
          <span>Gewinn nach Gebühren</span>
          <strong className={totals.profit < 0 ? 'negative' : 'positive'}>
            <Money value={totals.profit} />
          </strong>
        </div>
        <div className="panel">
          <span>Weiterverkauft</span>
          <strong>{count(totals.sold)} Stück</strong>
        </div>
        <div className="panel">
          <span>Im Verkauf</span>
          <strong>{count(totals.listed)} Stück</strong>
        </div>
      </div>
      <details className="trade-notes">
        <summary>Wie werden Wiederverkäufe geschätzt?</summary>
        <p>
          Die GW2-API liefert die Gegenstandsart und die Aufträge. Einzelne Exemplare derselben Art sind nicht
          unterscheidbar. Beim Einstellen ordnen wir zuerst die ältesten verfügbaren Käufe dieser Art zu
          (FIFO). Ein Kaufauftrag zählt erst bei Lieferung.
        </p>
        <p>
          Umsatz und Gewinn zählen nur verkaufte Mengen mit passendem Einkauf in den geladenen Daten. Vom
          Umsatz gehen Einkaufspreis, 5 % Einstellgebühr und 10 % Verkaufsgebühr ab. Gebühren sind gerundet
          und bei Teilmengen anteilig geschätzt. Stornogebühren fehlen in der API. Offene Angebote zeigen den
          möglichen Gewinn.
        </p>
        <p>
          Prüfe die Zuordnung über den Pfeil am Zeilenende. Du kannst Stückzahlen begrenzen oder Einträge aus
          der Berechnung ausschließen. Korrekturen bleiben lokal. Fehlende Käufe kannst du mit ihrem
          ursprünglichen Datum nachtragen.
        </p>
      </details>
      <section className="panel trade-list">
        <div className="trade-tabs">
          {Object.entries(tabs).map(([key, title]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => selectTab(key)}>
              {title}
            </button>
          ))}
        </div>
        <div className="trade-tools">
          <label className="trade-search">
            <Search size={16} />
            <input
              className="input"
              type="search"
              aria-label="Trades durchsuchen"
              placeholder="Name oder ID suchen"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </label>
          {showMatch && (
            <select
              className="input"
              value={filter}
              aria-label="Trades filtern"
              onChange={(e) => {
                setFilter(e.target.value)
                setPage(0)
              }}
            >
              <option value="all">Alle Einträge</option>
              {tab === 'resale' ? (
                <>
                  <option value="sells">Verkauft</option>
                  <option value="openSells">Im Verkauf</option>
                </>
              ) : (
                <>
                  <option value="unmatched">Ohne volle Zuordnung</option>
                  <option value="excluded">Ganz oder teils ausgeschlossen</option>
                </>
              )}
              <option value="manual">Manuell erfasst</option>
            </select>
          )}
          <button className="button primary" onClick={() => setForm({})}>
            <Plus size={16} /> Trade hinzufügen
          </button>
        </div>
        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {column('name', 'Gegenstand')}
                  {column('displayTime', 'Datum')}
                  <th>Status</th>
                  {column('quantity', 'Menge')}
                  {column('price', 'Stückpreis')}
                  {showMatch && column('matched', 'Zugeordnet')}
                  {saleTab && column('profit', tab === 'openSells' ? 'Mögl. Gewinn' : 'Gewinn')}
                  {showMatch && <th />}
                </tr>
              </thead>
              <tbody>
                {filtered.slice(start, start + pageSize).map((row) => {
                  const open = expanded === row.key
                  return (
                    <React.Fragment key={row.key}>
                      <tr>
                        <td>
                          <Item id={row.item_id} />
                          {row.isManual && <small className="muted">Manuell</small>}
                        </td>
                        <td>{formatDate.format(row.displayTime)}</td>
                        <td>
                          {labels[row.type]}
                          {row.allowed < row.quantity && (
                            <small className="muted">
                              {row.allowed ? 'Teils ausgeschlossen' : 'Ausgeschlossen'}
                            </small>
                          )}
                        </td>
                        <td>{count(row.quantity)}</td>
                        <td>
                          <Money value={row.price} />
                        </td>
                        {showMatch && <td>{count(row.matched)}</td>}
                        {saleTab && (
                          <td className={row.profit < 0 ? 'negative' : 'positive'}>
                            {row.matched ? (
                              <>
                                <Money value={row.profit} />
                                {row.type === 'openSells' && <small className="muted">Erwartet</small>}
                              </>
                            ) : (
                              <span className="muted">–</span>
                            )}
                          </td>
                        )}
                        {showMatch && (
                          <td>
                            <button
                              className="trade-icon"
                              aria-label="Zuordnung und Korrekturen"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? '' : row.key)}
                            >
                              <ChevronRight size={18} />
                            </button>
                          </td>
                        )}
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={saleTab ? 8 : 7}>
                            <Details
                              row={row}
                              onLimit={(value) => applyLimit(row, value)}
                              onEdit={() => setForm({ initial: row })}
                              onRemove={() => changeManual(row, true)}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="trade-empty">
            <Scale size={32} strokeWidth={1.4} />
            <h2>{query || filter !== 'all' ? 'Keine Treffer' : 'Noch keine ' + tabs[tab]}</h2>
            <p className="muted">
              {query || filter !== 'all'
                ? 'Ändere die Suche oder den Filter.'
                : !account
                  ? 'Verbinde deinen API-Schlüssel mit Handelszugriff oder trage deine Trades manuell ein.'
                  : tab === 'resale'
                    ? 'Hier erscheinen Angebote und Verkäufe, sobald sie zu früheren Käufen passen.'
                    : 'Für diese Ansicht liegen noch keine Handelsdaten vor.'}
            </p>
          </div>
        )}
        {last > 0 && (
          <div className="trade-pager">
            <button
              className="trade-icon"
              aria-label="Vorige Seite"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            {count(start + 1)}–{count(Math.min(start + pageSize, filtered.length))} von{' '}
            {count(filtered.length)}
            <button
              className="trade-icon"
              aria-label="Nächste Seite"
              disabled={current === last}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </section>
      {form && (
        <TradeForm
          initial={form.initial}
          tab={tab}
          items={items}
          onSave={changeManual}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  )
}
