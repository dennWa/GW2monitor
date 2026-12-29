import React, { useEffect, useState } from 'react'
import { KeyRound, RefreshCw, Search, LayoutGrid, List } from 'lucide-react'
import { request, has, read, write, items } from './api'
import { useUI, Item, Money, date, rarity, nameOf } from './ui'

const banks = {
  'account/bank': 'Bank',
  'account/materials': 'Materiallager',
  'account/inventory': 'Geteilte Plätze',
}

export default function Inventory({ profile, token, connect, loadItems }) {
  const { prices, settings, update, notify } = useUI()
  const [characters, setCharacters] = useState([])
  const [bags, setBags] = useState()
  const [term, setTerm] = useState('')
  const [grade, setGrade] = useState('')
  const [order, setOrder] = useState('slot')
  const [reload, setReload] = useState(0)
  const [status, setStatus] = useState('')
  const source = settings.source || 'account/bank'
  const character = !banks[source]
  const canRead = has(profile, 'inventories')
  const canChars = has(profile, 'characters')
  const list = settings.inventoryList
  useEffect(() => {
    if (!canRead || !canChars) return
    let cancelled = false
    const key = 'characters:' + profile.id
    async function fetchNames() {
      const cached = await read(key)
      if (!cancelled && cached) setCharacters(cached)
      if (!token) return
      const { data } = await request('characters', token)
      if (!cancelled) setCharacters(data)
      await write(key, data)
    }
    fetchNames().catch(() => {
      if (!cancelled) notify('Charakterliste konnte nicht aktualisiert werden.')
    })
    return () => {
      cancelled = true
    }
  }, [token, profile, reload])
  useEffect(() => {
    if (!canRead) return
    let cancelled = false
    const key = 'inventory:' + profile.id + ':' + source
    setBags(null)
    setStatus('Lade Inventar …')
    async function load() {
      const cached = await read(key)
      if (cancelled) return
      setBags(cached)
      if (!token) return setStatus('Offline · Schlüssel zur Aktualisierung verbinden.')
      const path = character ? 'characters/' + encodeURIComponent(source) + '/inventory' : source
      const { data } = await request(path, token)
      const groups = character
        ? data.bags.filter(Boolean).map((b) => ({ id: b.id, entries: b.inventory }))
        : [
            {
              name: banks[source],
              entries: source === 'account/materials' ? data.filter((slot) => slot.count > 0) : data,
            },
          ]
      const snapshot = { groups, time: Date.now() }
      if (cancelled) return
      setBags(snapshot)
      setStatus('')
      await write(key, snapshot)
      await loadItems(groups.flatMap((g) => g.entries.map((e) => e?.id)))
    }
    load().catch(() => {
      if (!cancelled) setStatus('Abruf fehlgeschlagen. Verbindung und Schlüssel prüfen.')
    })
    return () => {
      cancelled = true
    }
  }, [source, profile, token, reload])
  if (!canRead)
    return (
      <div className="panel empty">
        <h2>Dein Inventar</h2>
        <p>
          Für Bank und Materiallager benötigt dein Schlüssel „inventories“, für Charaktere zusätzlich
          „characters“.
        </p>
        <button className="button primary" onClick={connect}>
          <KeyRound />
          API verbinden
        </button>
      </div>
    )
  const value = (entry) => (prices.get(entry.id)?.sells.unit_price || 0) * entry.count
  const filter = (e) =>
    e?.count > 0 &&
    (!grade || items.get(e.id)?.rarity === grade) &&
    nameOf(e.id).toLowerCase().includes(term.trim().toLowerCase())
  const groups = bags?.groups || []
  const all = groups.flatMap((g) => g.entries).filter(filter)
  const sorted = order !== 'slot' || term || grade || list
  const result = sorted
    ? [
        {
          name: banks[source] || source,
          entries: all.sort((a, b) => {
            if (order === 'value') return value(b) - value(a)
            if (order === 'name') return nameOf(a.id).localeCompare(nameOf(b.id), 'de')
            if (order === 'count') return b.count - a.count
            return 0
          }),
        },
      ]
    : groups
  return (
    <section className="inventory">
      <div className="toolbar">
        <select
          className="input"
          aria-label="Lagerort"
          value={source}
          onChange={(e) => update({ source: e.target.value })}
        >
          {Object.entries(banks).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
          {characters.map((name) => (
            <option key={name}>{name}</option>
          ))}
          {character && !characters.includes(source) && <option>{source}</option>}
        </select>
        <label className="input">
          <Search />
          <input placeholder="Inventar durchsuchen" value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <select
          className="input"
          aria-label="Seltenheit"
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
        >
          <option value="">Alle Seltenheiten</option>
          {Object.entries(rarity).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Sortierung"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="slot">Platz</option>
          <option value="name">Name</option>
          <option value="count">Menge</option>
          <option value="value">Marktwert</option>
        </select>
        <div className="toggle">
          <button
            className={!list ? 'selected' : ''}
            aria-label="Raster"
            onClick={() => update({ inventoryList: false })}
          >
            <LayoutGrid />
          </button>
          <button
            className={list ? 'selected' : ''}
            aria-label="Liste"
            onClick={() => update({ inventoryList: true })}
          >
            <List />
          </button>
        </div>
        <button className="button" onClick={() => (token ? setReload(reload + 1) : connect())}>
          <RefreshCw />
          Aktualisieren
        </button>
      </div>
      {!canChars && <p className="muted">Für die Charakterauswahl fehlt die Berechtigung „characters“.</p>}
      <p className="muted">
        {bags && 'Stand ' + date(bags.time) + ' · ' + all.length + ' Stapel '}
        {status}
      </p>
      {result.map(({ name, id, entries }, index) => (
        <div className="panel storage" key={index}>
          <h2>{name || nameOf(id)}</h2>
          {!entries.length && <span className="muted">Keine Gegenstände</span>}
          <div className={list ? 'storage-list' : 'slots'}>
            {entries.map((e, i) =>
              e?.count ? (
                list ? (
                  <div key={i} className="facts">
                    <Item id={e.id} slot={e} />
                    <span>× {e.count}</span>
                    <Money value={(!e.binding && value(e)) || null} />
                  </div>
                ) : (
                  <Item key={i} id={e.id} compact slot={e} count={e.count} />
                )
              ) : (
                <span className="empty-slot" key={i} />
              ),
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
