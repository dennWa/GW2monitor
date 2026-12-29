import React, { useEffect, useState } from 'react'
import { Bell, Plus, Trash2, Pencil, Check } from 'lucide-react'
import { Modal, Money, Item, useUI, nameOf, date } from './ui'
import { quoteBatch } from './api'

function desktop(body) {
  try {
    if (window.Notification?.permission === 'granted')
      new Notification('GW2 Monitor · Preisalarm', { body, icon: 'assets/crest.svg' })
  } catch {
    /* In-app alerts remain available on browsers without desktop support. */
  }
}

export function useAlarms(settings, update, notify, applyPrices) {
  const alerts = settings.alerts
  useEffect(() => {
    if (!alerts?.length) return
    let cancelled = false
    async function check() {
      const ids = [...new Set(alerts.map((a) => a.id))]
      const rows = []
      try {
        for (let i = 0; i < ids.length; i += 200) rows.push(...(await quoteBatch(ids.slice(i, i + 200))))
        if (cancelled) return
        applyPrices(rows)
        const next = alerts.map((a) => {
          const row = rows.find((p) => p.id === a.id)
          const buy = a.mode === 'buy'
          const current = (buy ? row?.sells : row?.buys)?.unit_price
          const hit = !!current && (buy ? current <= a.target : current >= a.target)
          if (hit && !a.hit) {
            const text = nameOf(a.id) + ' · ' + (buy ? 'Kaufpreis' : 'Verkaufspreis') + ' erreicht'
            desktop(text)
            notify(text)
            return { ...a, hit, triggered: Date.now(), unread: true }
          }
          return !hit && a.hit ? { ...a, hit: false } : a
        })
        if (next.some((a, i) => a !== alerts[i])) update({ alerts: next })
      } catch {
        if (!cancelled) notify('Preisalarme warten auf aktuelle GW2-Daten.')
      }
    }
    const timer = setTimeout(check, 500)
    const interval = setInterval(check, 180000)
    return () => {
      cancelled = true
      clearTimeout(timer)
      clearInterval(interval)
    }
  }, [alerts])
}

export function AlarmForm({ initial, close }) {
  const { prices, settings, update, notify } = useUI()
  const [id, setId] = useState(initial.id)
  const [term, setTerm] = useState('')
  const [mode, setMode] = useState(initial.mode || 'buy')
  const [error, setError] = useState('')
  const target = initial.target || 0
  const suggestions = []
  if (!id && term.trim())
    for (const n of prices.keys()) {
      if (nameOf(n).toLowerCase().includes(term.trim().toLowerCase()) || Number(term) === n)
        suggestions.push(n)
      if (suggestions.length === 8) break
    }
  function save(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const target = Number(values.get('g')) * 10000 + Number(values.get('s')) * 100 + Number(values.get('c'))
    if (!id || !target) return setError('Bitte Gegenstand und Zielpreis angeben.')
    const entry = { uid: initial.uid || crypto.randomUUID(), id, mode, target }
    const alerts = settings.alerts || []
    update({
      alerts: initial.uid ? alerts.map((a) => (a.uid === initial.uid ? entry : a)) : [entry, ...alerts],
    })
    close()
    notify('Preisalarm gespeichert')
  }
  const quote = prices.get(id)
  return (
    <Modal title={initial.uid ? 'Preisalarm bearbeiten' : 'Preisalarm erstellen'} close={close}>
      <form className="form" onSubmit={save}>
        {id ? (
          <div className="intro">
            <Item id={id} />
            <button type="button" className="link" onClick={() => setId(null)}>
              Ändern
            </button>
          </div>
        ) : (
          <>
            <input
              className="input"
              placeholder="Gegenstand suchen"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            {suggestions.map((n) => (
              <button type="button" key={n} className="button" onClick={() => setId(n)}>
                {nameOf(n)}
              </button>
            ))}
          </>
        )}
        <select
          className="input"
          aria-label="Alarmbedingung"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="buy">Kaufen · günstigstes Angebot ≤ Zielpreis</option>
          <option value="sell">Verkaufen · höchstes Gebot ≥ Zielpreis</option>
        </select>
        {quote && (
          <div className="facts">
            <span>Aktueller Stückpreis</span>
            <Money value={(mode === 'buy' ? quote.sells : quote.buys).unit_price || null} />
          </div>
        )}
        <div className="currencies">
          {['Gold', 'Silber', 'Kupfer'].map((name, i) => (
            <label key={name}>
              {name}
              <input
                type="number"
                className="input"
                min={0}
                max={i === 0 ? 1000000 : 99}
                defaultValue={Math.floor(target / [10000, 100, 1][i]) % (i === 0 ? 1000001 : 100)}
                name={['g', 's', 'c'][i]}
              />
            </label>
          ))}
        </div>
        <small>
          Die Seite prüft die Preise bei geöffnetem Tab alle drei Minuten. API-Cache und Browser können die
          Meldung verzögern.
        </small>
        {error && <span className="negative">{error}</span>}
        <button className="button primary">
          <Bell />
          Alarm speichern
        </button>
      </form>
    </Modal>
  )
}

export function Alarms({ query }) {
  const { settings, update, alarm, prices, notify } = useUI()
  const all = settings.alerts || []
  const filtered = all.filter((a) => nameOf(a.id).toLowerCase().includes(query.toLowerCase().trim()))
  const [permission, setPermission] = useState(window.Notification?.permission)
  async function enable() {
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result !== 'granted') notify('Browsermeldungen sind deaktiviert.')
    } catch {
      notify('Der Browser unterstützt nur Meldungen auf der Seite.')
    }
  }
  return (
    <section className="panel alarms">
      <div className="actions">
        <h2>Preisalarme</h2>
        {permission === 'default' && (
          <button className="button" onClick={enable}>
            <Bell />
            Desktop-Meldungen
          </button>
        )}
        {all.some((a) => a.unread) && (
          <button
            className="button"
            onClick={() => update({ alerts: all.map((a) => ({ ...a, unread: false })) })}
          >
            <Check />
            Gelesen
          </button>
        )}
        <button className="button primary" onClick={() => alarm()}>
          <Plus />
          Alarm erstellen
        </button>
      </div>
      <p className="muted">
        Die Prüfung erfolgt bei geöffneter Seite alle drei Minuten.{' '}
        {permission === 'granted' ? 'Desktop-Meldungen sind aktiv.' : 'Meldungen erscheinen auf der Seite.'}
      </p>
      {!filtered.length && (
        <div className="empty">
          {all.length
            ? 'Keine passenden Alarme'
            : 'Wähle die Glocke an einem Gegenstand, um deinen Zielpreis festzulegen.'}
        </div>
      )}
      {filtered.map((a) => {
        const quote = prices.get(a.id)
        return (
          <div key={a.uid} className="alarm-row">
            <Item id={a.id} />
            <div>
              {a.mode === 'buy' ? 'Kaufen ≤ ' : 'Verkaufen ≥ '}
              <Money value={a.target} />
            </div>
            <div>
              Aktuell <Money value={quote?.[a.mode === 'buy' ? 'sells' : 'buys'].unit_price || null} />
            </div>
            <div className={a.hit ? 'positive' : 'muted'}>
              {a.unread ? '● ' : ''}
              {a.hit ? 'Ziel erreicht' : 'Aktiv'}
              {a.triggered && <small>Zuletzt {date(a.triggered)}</small>}
            </div>
            <div>
              <button className="icon-btn" title="Bearbeiten" onClick={() => alarm(a.id, a)}>
                <Pencil />
              </button>
              <button
                className="icon-btn"
                title="Alarm löschen"
                onClick={() => update({ alerts: all.filter((other) => other !== a) })}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        )
      })}
    </section>
  )
}
