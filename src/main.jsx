import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Store,
  ArrowLeftRight,
  BookOpen,
  Backpack,
  Bell,
  KeyRound,
  Search,
  ExternalLink,
  X,
  RefreshCw,
  UserRound,
  LogOut,
} from 'lucide-react'
import { UI, Modal, Tooltip, ContextMenu, Details, date } from './ui'
import {
  identify,
  items,
  quotesMap,
  has,
  read,
  write,
  loadTrades,
  refreshMarket,
  missingItems,
  addSample,
  buildHistory,
  bundledTime,
} from './api'
import { AlarmForm, useAlarms } from './Alarms'
import Market from './Market'
import Trades from './Trades'
import Recipes from './Recipes'
import Inventory from './Inventory'
import AccountLogin from './AccountLogin'
import './style.css'

const pages = [
  ['market', 'Handelsposten', Store],
  ['trades', 'Meine Trades', ArrowLeftRight],
  ['recipes', 'Rezepte', BookOpen],
  ['inventory', 'Inventar', Backpack],
]
function Connection({ profile, login, logout, close }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [remember, setRemember] = useState(true)
  async function submit(event) {
    event.preventDefault()
    const key = event.currentTarget.token.value.trim()
    if (!key) return setError('Gib deinen API-Schlüssel ein.')
    setSaving(true)
    try {
      const account = await identify(key)
      await login(account, key, remember)
    } catch (e) {
      setError(e instanceof TypeError ? 'ArenaNet nicht erreichbar. Bitte Verbindung prüfen.' : e.message)
      setSaving(false)
    }
  }
  return (
    <Modal
      title={profile ? 'API-Verbindung' : 'GW2-API verbinden'}
      close={() => {
        if (!saving) close()
      }}
    >
      {profile && (
        <div className="connection">
          <strong>{profile.name}</strong>
          <p>{profile.permissions.join(' · ')}</p>
          <button className="button" disabled={saving} onClick={logout}>
            <LogOut />
            Trennen und Schlüssel vergessen
          </button>
        </div>
      )}
      <form className="form" onSubmit={submit}>
        <p>
          Erstelle bei ArenaNet einen Schlüssel mit <b>account</b>, <b>tradingpost</b>, <b>inventories</b> und{' '}
          <b>characters</b> für Handel, Bank und Charaktere.
        </p>
        <a target="_blank" rel="noreferrer" href="https://account.arena.net/applications">
          API-Schlüssel erstellen <ExternalLink />
        </a>
        <label>
          {profile ? 'Neuer ' : ''}API-Schlüssel
          <input
            type="password"
            className="input"
            placeholder="Schlüssel einfügen"
            name="token"
            autoComplete="off"
            required
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Schlüssel auf diesem Gerät speichern
        </label>
        <small>
          Der Schlüssel geht ausschließlich an ArenaNet. Handelsdaten und Inventar bleiben lokal im Browser
          verfügbar. Ein gespeicherter Schlüssel liegt unverschlüsselt im Browserprofil.
        </small>
        {error && (
          <span className="negative" role="alert">
            {error}
          </span>
        )}
        <button disabled={saving} className="button primary">
          <KeyRound />
          {saving ? 'Verbinde …' : 'Verbinden'}
        </button>
      </form>
    </Modal>
  )
}

function App({ session, initialMarket, archive, storageError }) {
  const [profile, setProfile] = useState(session?.profile)
  const [token, setToken] = useState(session?.token)
  const [account, setAccount] = useState(archive)
  const [tab, setTab] = useState('market')
  const [page, setPage] = useState('market')
  const [query, setQuery] = useState('')
  const [ingredient, setIngredient] = useState(null)
  const [tip, hover] = useState(null)
  const [menu, showMenu] = useState(null)
  const [modal, setModal] = useState()
  const [toast, setToast] = useState('')
  const [tradeStatus, setTradeStatus] = useState('')
  const [progress, setProgress] = useState(null)
  const [failed, setFailed] = useState(false)
  const [market, setMarket] = useState(initialMarket)
  const [prices, setPrices] = useState(() => quotesMap(initialMarket.rows))
  const [settings, setSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('gw2-monitor') || '{}')
    } catch {
      return {}
    }
  })
  const scope = profile?.id || 'guest'
  const personal = { ...settings, trades: settings.ledgers?.[scope], source: settings.sources?.[scope] }
  const input = useRef()
  const timer = useRef()
  const syncing = useRef(false)
  const tradeRun = useRef(0)
  const notify = useCallback((message) => {
    clearTimeout(timer.current)
    setToast(message)
    timer.current = setTimeout(() => setToast(''), 4600)
  }, [])
  const storageFail = () =>
    notify('Browser-Speicher nicht verfügbar. Änderungen sind nur für diese Sitzung aktiv.')
  function update(patch) {
    setSettings((prev) => {
      if ('trades' in patch) return { ...prev, ledgers: { ...prev.ledgers, [scope]: patch.trades } }
      if ('source' in patch) return { ...prev, sources: { ...prev.sources, [scope]: patch.source } }
      return { ...prev, ...patch }
    })
  }
  useEffect(() => {
    try {
      localStorage.setItem('gw2-monitor', JSON.stringify(settings))
    } catch {
      storageFail()
    }
  }, [settings])
  const applyPrices = (rows) =>
    setPrices((prev) => {
      const next = new Map(prev)
      for (const row of rows) next.set(row.id, row)
      return next
    })
  useAlarms(settings, update, notify, applyPrices)
  const history = useMemo(() => buildHistory(market.samples), [market.samples])
  const series = useCallback(
    (id, period) => {
      const points = (history.get(id) || []).filter(
        ([time]) => time >= market.time - period && time <= market.time,
      )
      const row = prices.get(id)
      if (row && points.at(-1)?.[0] !== market.time)
        points.push([market.time, row.sells.unit_price, row.buys.quantity])
      return points
    },
    [prices, history, market.time],
  )
  async function loadItems(ids) {
    try {
      const extra = await missingItems(ids)
      if (extra.length) {
        applyPrices([])
        await write('extras', [...((await read('extras')) || []), ...extra])
      }
    } catch {
      /* Missing item IDs retain a searchable ID label. */
    }
  }
  async function refresh() {
    if (syncing.current) return
    syncing.current = true
    setProgress(0)
    try {
      const rows = await refreshMarket(setProgress)
      const time = Date.now()
      const current = { rows, time, samples: addSample(market.samples, rows, time) }
      setPrices(quotesMap(rows))
      setMarket(current)
      setFailed(false)
      write('market', current).catch(storageFail)
      loadItems(rows.map((r) => r.id))
    } catch {
      setFailed(true)
      notify('Markt nicht erreichbar. Der gespeicherte Stand bleibt verfügbar.')
    } finally {
      syncing.current = false
      setProgress(null)
    }
  }
  useEffect(() => {
    function check() {
      if (!document.hidden && Math.abs(Date.now() - market.time) > 1200000) refresh()
    }
    check()
    const interval = setInterval(check, 1200000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
    }
  }, [market])
  async function syncTrades() {
    if (!token || !has(profile, 'tradingpost')) return
    const run = ++tradeRun.current
    setTradeStatus('Lade Transaktionen …')
    try {
      const result = await loadTrades(token, account)
      if (tradeRun.current !== run) return
      setAccount(result)
      setTradeStatus('')
      write('trades:' + profile.id, result).catch(storageFail)
      loadItems([...result.buys, ...result.sells].map((r) => r.item_id))
    } catch {
      if (tradeRun.current === run)
        setTradeStatus('Aktualisierung fehlgeschlagen. Verbindung und Schlüssel prüfen.')
    }
  }
  useEffect(() => {
    setTradeStatus('')
    syncTrades()
    return () => {
      tradeRun.current++
    }
  }, [profile, token])
  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) syncTrades()
    }, 300000)
    return () => clearInterval(interval)
  }, [account, profile, token])
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') {
        showMenu(null)
        hover(null)
      }
      if (
        e.key === '/' &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
        !document.querySelector('dialog[open]') &&
        input.current
      ) {
        e.preventDefault()
        input.current.focus()
      }
    }
    const hide = () => {
      showMenu(null)
      hover(null)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])
  function close() {
    setModal(null)
  }
  function connect() {
    setModal({ type: 'api' })
  }
  async function login(profile, key, remember) {
    const saved = await read('trades:' + profile.id).catch(() => null)
    await write('session', { profile, token: remember ? key : null }).catch(storageFail)
    setAccount(saved)
    setProfile(profile)
    setToken(key)
    close()
    notify('Verbunden mit ' + profile.name)
  }
  async function logout() {
    try {
      await write('session', undefined)
    } catch {
      return notify('Schlüssel konnte nicht aus dem Browserspeicher entfernt werden.')
    }
    setAccount(null)
    setToken(null)
    setProfile(null)
    close()
  }
  function navigate(target, sub = 'market', id = null) {
    setPage(target)
    setTab(sub)
    setQuery('')
    setIngredient(id)
    close()
    hover(null)
    showMenu(null)
    window.scrollTo(0, 0)
  }
  const openItem = (id, slot) => setModal({ type: 'details', id, slot })
  const recipesFor = (id) => navigate('recipes', 'market', id)
  const alarm = (id, entry) => setModal({ type: 'alarm', initial: entry || { id } })
  const title = pages.find(([key]) => key === page)[1]
  const isMarket = page === 'market'
  const unread = settings.alerts?.some((a) => a.unread)
  const shared = { account, settings: personal, update, items, prices, openItem }
  return (
    <UI.Provider value={{ ...shared, showMenu, hover, recipesFor, alarm, notify, series }}>
      <header className="top">
        <div className="shell">
          <button className="brand" onClick={() => navigate('market')}>
            <img alt="" src="./assets/crest.svg" />
            <span>
              GW2 <em>Monitor</em>
            </span>
          </button>
          <nav>
            {pages.map(([key, label, Icon]) => (
              <button key={key} className={page === key ? 'current' : ''} onClick={() => navigate(key)}>
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="user-area">
            <button
              className="icon-btn alerts-icon"
              title="Preisalarme"
              aria-label="Preisalarme öffnen"
              onClick={() => navigate('market', 'alerts')}
            >
              <Bell />
              {unread && <i />}
            </button>
            <span className="divider" />
            <button
              className="button api"
              onClick={connect}
              title={profile?.name || 'API verbinden'}
              aria-label={profile?.name || 'API verbinden'}
            >
              {profile ? <UserRound /> : <KeyRound />}
              <span>{profile?.name || 'API verbinden'}</span>
            </button>
            <AccountLogin />
          </div>
        </div>
      </header>
      <div className={'hero' + (isMarket ? '' : ' short')}>
        <div className="shell">
          <h1>{title}</h1>
          {isMarket && (
            <label className="search">
              <Search />
              <input
                ref={input}
                placeholder="Gegenstände suchen …"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button aria-label="Suche löschen" onClick={() => setQuery('')}>
                  <X />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </label>
          )}
        </div>
      </div>
      <main className="shell">
        {storageError && (
          <p className="negative">
            Lokaler Browserspeicher ist blockiert. Aktiviere ihn zum dauerhaften Speichern.
          </p>
        )}
        {isMarket && (
          <Market {...{ tab, setTab, query, setQuery, refresh, progress, time: market.time, failed }} />
        )}
        {page === 'recipes' && (
          <Recipes
            key={ingredient}
            {...shared}
            recipes={window.crafts}
            ingredientId={ingredient}
            clearIngredient={() => setIngredient(null)}
          />
        )}
        {page === 'trades' && (
          <>
            <div className="sync-row muted">
              {!has(profile, 'tradingpost')
                ? 'Für den automatischen Abgleich benötigt dein API-Schlüssel „tradingpost“.'
                : [account && 'Stand ' + date(account.updated), tradeStatus || (!token && 'Offline')]
                    .filter(Boolean)
                    .join(' · ')}
              {has(profile, 'tradingpost') && token ? (
                <button className="button" onClick={syncTrades}>
                  <RefreshCw />
                  Aktualisieren
                </button>
              ) : (
                <button className="button" onClick={connect}>
                  <KeyRound />
                  API verbinden
                </button>
              )}
            </div>
            <Trades key={scope} {...shared} />
          </>
        )}
        {page === 'inventory' && <Inventory key={scope} {...{ profile, token, connect, loadItems }} />}
      </main>
      <footer className="shell">
        GW2 Monitor · Fanprojekt{' '}
        <span>
          Guild Wars 2 und Gegenstandsgrafiken © ArenaNet · Marktdaten von ArenaNet und{' '}
          <a href="https://www.gw2bltc.com" target="_blank" rel="noreferrer">
            GW2BLTC
          </a>
        </span>
      </footer>
      {tip && !modal && !menu && <Tooltip key={tip.id} tip={tip} />}
      {menu && <ContextMenu menu={menu} close={() => showMenu(null)} />}
      {modal?.type === 'details' && <Details key={modal.id} {...modal} close={close} />}
      {modal?.type === 'api' && <Connection {...{ profile, login, logout, close }} />}
      {modal?.type === 'alarm' && <AlarmForm initial={modal.initial} close={close} />}
      {toast && (
        <div className="toast panel" role="status">
          {toast}
        </div>
      )}
    </UI.Provider>
  )
}

async function start() {
  let session,
    archive,
    market,
    storageError = false
  try {
    const state = await Promise.all([read('session'), read('market'), read('extras')])
    session = state[0]
    market = state[1]
    for (const item of state[2] || []) items.set(item.id, item)
    if (session) archive = await read('trades:' + session.profile.id)
  } catch {
    storageError = true
  }
  if (!market || market.time < bundledTime)
    market = {
      rows: window.quotes,
      time: bundledTime,
      samples: addSample(market?.samples || [], window.quotes, bundledTime),
    }
  createRoot(document.querySelector('#root')).render(
    <App session={session} archive={archive} initialMarket={market} storageError={storageError} />,
  )
}
start()
