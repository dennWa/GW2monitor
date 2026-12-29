import React, { useMemo, useState } from 'react'
import {
  LayoutGrid,
  ChartNoAxesCombined,
  Star,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowDownUp,
  Sword,
  Shield,
  Diamond,
  Hammer,
  FlaskConical,
  Package,
  Backpack,
  Layers3,
  Box,
  SlidersHorizontal,
  CircleDollarSign,
  ArrowUp,
  ArrowDown,
  List,
  RefreshCw,
  PawPrint,
  ShoppingBag,
  X,
} from 'lucide-react'
import { items, day } from './api'
import { net } from './fees.mjs'
import {
  useUI,
  Item,
  Money,
  StarButton,
  BellButton,
  Spark,
  rarity,
  types,
  subtypes as subtypeNames,
  number,
  percent,
  tone,
  nameOf,
  date,
} from './ui'
import { Alarms } from './Alarms'

const categories = [
  ['', 'Alle Kategorien', LayoutGrid],
  ['Weapon', 'Waffen', Sword],
  ['Armor', 'Rüstungen', Shield],
  ['Trinket', 'Schmuck', Diamond],
  ['CraftingMaterial', 'Handwerksmaterial', Hammer],
  ['Consumable', 'Verbrauchsgüter', FlaskConical],
  ['UpgradeComponent', 'Aufwertungen', Layers3],
  ['Container', 'Behälter', Package],
  ['Bag', 'Taschen', Backpack],
  ['MiniPet', 'Miniaturen', PawPrint],
  ['Trophy', 'Trophäen', CircleDollarSign],
  ['other', 'Sonstiges', Box],
]
const tabs = [
  ['market', 'Marktübersicht', ShoppingBag],
  ['trends', 'Trends', ChartNoAxesCombined],
  ['favorites', 'Favoriten', Star],
  ['alerts', 'Preisalarme', Bell],
]
const featured = new Map(window.featured.map((id, i) => [id, i]))
const sortFields = [
  ['name', 'Gegenstand'],
  ['buy', 'Kaufpreis', 'Höchstes Kaufgebot'],
  ['sell', 'Verkaufspreis', 'Niedrigstes Verkaufsangebot'],
  ['demand', 'Nachfrage', 'Stückzahl aller offenen Kaufaufträge'],
  ['margin', 'Marge', 'Gewinn im Verhältnis zum Kaufpreis nach 5 % Angebots- und 10 % Verkaufsgebühr'],
  ['change', 'Verlauf', 'Änderung des Verkaufspreises'],
]
const numPage = 25
const defaults = {
  category: '',
  rarity: '',
  min: '',
  max: '',
  profit: false,
  demand: '',
  price: '',
  returnMin: '',
  subtype: '',
}

function matches(row, filter) {
  const item = items.get(row.id)
  const category = filter.category
  if (category === 'other' ? categories.some(([k]) => k === item?.type) : category && item?.type !== category)
    return false
  if (filter.rarity && item?.rarity !== filter.rarity) return false
  if (filter.subtype && item?.details?.type !== filter.subtype) return false
  if ((filter.min && item?.level < filter.min) || (filter.max && item?.level > filter.max)) return false
  if ((filter.profit && !(row.profit > 0)) || (filter.demand && row.demand < filter.demand)) return false
  if (filter.price && (!row.sell || row.sell > filter.price * 10000)) return false
  if (filter.returnMin && (row.margin == null || row.margin < filter.returnMin)) return false
  return true
}

function compare(a, b, field, direction) {
  if (a[field] == null) return b[field] == null ? 0 : 1
  if (b[field] == null) return -1
  if (field === 'name') return direction * a.name.localeCompare(b.name, 'de')
  return direction * (a[field] - b[field])
}

export default function Market({ query, setQuery, tab, setTab, refresh, progress, time, failed }) {
  const { prices, settings, update, series, openItem } = useUI()
  const [sort, setSort] = useState(null)
  const [page, setPage] = useState(0)
  const [expand, setExpand] = useState(false)
  const [period, setPeriod] = useState(7)
  const [filter, setFilter] = useState(defaults)
  const trends = tab === 'trends'
  const grid = settings.grid
  const days = period * day
  const field = sort?.field || (trends ? 'growth' : 'rank')
  const direction = sort?.direction || (trends ? -1 : 1)
  const adjust = (patch) => {
    setFilter({ ...filter, ...patch })
    setPage(0)
  }
  const category = (category) => adjust({ category, subtype: '' })
  const clear = () => {
    setFilter(defaults)
    setQuery('')
    setSort(null)
    setPage(0)
  }
  const order = (key) => {
    setSort({ field: key, direction: field === key ? -direction : key === 'name' ? 1 : -1 })
    setPage(0)
  }
  const fields = trends
    ? [
        ...sortFields.slice(0, 4),
        ['growth', 'Δ Bedarf', 'Veränderung der offenen Kaufmenge'],
        ...sortFields.slice(4),
      ]
    : sortFields
  const rows = useMemo(
    () =>
      Array.from(prices.values(), ({ id, buys, sells }) => {
        const buy = buys.unit_price || null,
          sell = sells.unit_price || null
        const profit = buy && sell ? net(sell) - buy : null
        const margin = profit === null ? null : (profit * 100) / buy
        return {
          id,
          buy,
          sell,
          profit,
          margin,
          name: nameOf(id),
          demand: buys.quantity,
          supply: sells.quantity,
          rank: featured.get(id) ?? 1000000000 - buys.quantity,
        }
      }),
    [prices],
  )
  const subtypes = useMemo(
    () =>
      [
        ...new Set(
          rows
            .map(({ id }) => items.get(id))
            .filter((x) => x?.type === filter.category)
            .map((x) => x?.details?.type)
            .filter(Boolean),
        ),
      ].sort(),
    [rows, filter.category],
  )
  const result = useMemo(() => {
    const favorites = new Set(settings.favorites)
    const term = query.toLowerCase().trim()
    const out = []
    for (const row of rows) {
      if (tab === 'favorites' && !favorites.has(row.id)) continue
      if (term && !row.name.toLowerCase().includes(term) && String(row.id) !== term) continue
      if (!matches(row, filter)) continue
      if (trends || field === 'change' || field === 'growth') {
        const points = series(row.id, days)
        const first = points[0]
        if (trends && points.length < 2) continue
        out.push({
          ...row,
          growth: points.length > 1 && first[2] ? (row.demand / first[2] - 1) * 100 : null,
          change: points.length > 1 && first[1] && row.sell ? (row.sell / first[1] - 1) * 100 : null,
        })
      } else out.push(row)
    }
    return out.sort((a, b) => compare(a, b, field, direction))
  }, [rows, tab, filter, field, direction, settings.favorites, query, days, series, trends])
  const pages = Math.ceil(result.length / numPage)
  const index = Math.max(0, Math.min(page, pages - 1))
  const visible = result.slice(index * numPage, (index + 1) * numPage)
  const pagination = (next) => {
    setPage(next)
    document.querySelector('.market-tabs')?.scrollIntoView()
  }
  React.useEffect(() => setPage(0), [query, tab])
  const active = Object.keys(defaults).some((k) => filter[k] !== defaults[k])
  const extra = Object.keys(defaults).some(
    (k) => !['category', 'rarity'].includes(k) && filter[k] !== defaults[k],
  )
  const when = new Date(time)
  const stamp =
    when.toDateString() === new Date().toDateString()
      ? when.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr'
      : date(time)
  const sortBy = (
    <select aria-label="Sortierung" className="input" value={field} onChange={(e) => order(e.target.value)}>
      <option value="rank">Empfohlen</option>
      {[...fields, ['profit', 'Gewinn'], ['supply', 'Angebot']].map(([key, title]) => (
        <option key={key} value={key}>
          {title}
        </option>
      ))}
    </select>
  )
  return (
    <>
      <div className="market-tabs">
        <div className="tabs">
          {tabs.map(([key, title, Icon]) => (
            <button
              key={key}
              className={tab === key ? 'active' : ''}
              onClick={() => {
                setTab(key)
                clear()
              }}
            >
              <Icon />
              {title}
            </button>
          ))}
        </div>
        <button
          className="status"
          onClick={refresh}
          disabled={progress !== null}
          title={'Preise aktualisieren · Datenstand ' + date(time)}
        >
          <i className={failed || Date.now() - time > 3600000 ? 'stale' : ''} />
          {progress !== null ? 'Lade Markt · ' + progress + ' %' : (failed ? 'Offline · ' : 'Stand ') + stamp}
          <RefreshCw className={progress !== null ? 'spin' : ''} />
        </button>
      </div>
      {tab === 'alerts' ? (
        <Alarms query={query} />
      ) : (
        <div className="market-body">
          <aside className="categories panel">
            <h2>Kategorien</h2>
            {categories.map(([key, label, Icon]) => (
              <button
                key={key}
                className={key === filter.category ? 'selected' : ''}
                onClick={() => category(key)}
              >
                <Icon />
                {label}
                {filter.category === key && <ChevronRight className="end" />}
              </button>
            ))}
          </aside>
          <section className="results">
            <div className="toolbar">
              <div className="select-wrap mobile-cat">
                <select
                  aria-label="Kategorie"
                  className="input"
                  value={filter.category}
                  onChange={(e) => category(e.target.value)}
                >
                  {categories.map(([id, label]) => (
                    <option value={id} key={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              <div className="select-wrap">
                <select
                  className={'input ' + filter.rarity}
                  value={filter.rarity}
                  aria-label="Seltenheit"
                  onChange={(e) => adjust({ rarity: e.target.value })}
                >
                  <option value="">Alle Seltenheiten</option>
                  {Object.entries(rarity).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              <button
                className={'button ' + (expand || extra ? 'active' : '')}
                onClick={() => setExpand(!expand)}
              >
                <SlidersHorizontal />
                Filter
              </button>
              {active && (
                <button className="icon-btn" title="Zurücksetzen" onClick={clear}>
                  <X />
                </button>
              )}
              {trends && (
                <select
                  aria-label="Zeitraum"
                  className="input"
                  value={period}
                  onChange={(e) => setPeriod(Number(e.target.value))}
                >
                  <option value={1}>24 Std.</option>
                  <option value={7}>7 Tage</option>
                </select>
              )}
              <span className="total muted">{number(result.length)} Treffer</span>
              <div className="toggle">
                {[
                  [false, List, 'Liste'],
                  [true, LayoutGrid, 'Raster'],
                ].map(([mode, Icon, label]) => (
                  <button
                    key={label}
                    aria-label={label}
                    title={label}
                    className={!!grid === mode ? 'selected' : ''}
                    onClick={() => update({ grid: mode })}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </div>
            {(expand || grid) && (
              <div className="filterbar panel">
                <label>
                  Sortieren nach
                  <div>
                    {sortBy}
                    <button className="icon-btn" onClick={() => order(field)} aria-label="Richtung umkehren">
                      <ArrowDownUp />
                    </button>
                  </div>
                </label>
                {expand && (
                  <>
                    {subtypes.length > 0 && (
                      <label>
                        Untertyp
                        <select
                          className="input"
                          value={filter.subtype}
                          onChange={(e) => adjust({ subtype: e.target.value })}
                        >
                          <option value="">Alle</option>
                          {subtypes.map((k) => (
                            <option value={k} key={k}>
                              {subtypeNames[k] || k}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {[
                      ['min', 'Ab Stufe'],
                      ['max', 'Bis Stufe'],
                      ['price', 'Max. Preis (Gold)'],
                      ['demand', 'Min. Nachfrage'],
                      ['returnMin', 'Min. Marge (%)'],
                    ].map(([key, title]) => (
                      <label key={key}>
                        {title}
                        <input
                          type="number"
                          step="any"
                          min={key === 'returnMin' ? undefined : 0}
                          placeholder="–"
                          className="input"
                          value={filter[key]}
                          onChange={(e) => adjust({ [key]: e.target.value })}
                        />
                      </label>
                    ))}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={filter.profit}
                        onChange={(e) => adjust({ profit: e.target.checked })}
                      />
                      Nur mit Gewinn
                    </label>
                  </>
                )}
              </div>
            )}
            {trends && (
              <p className="muted hint">
                Δ Bedarf zeigt die Änderung der offenen Kaufmenge seit dem ersten Messpunkt im Zeitraum.
                Einbezogen sind Gegenstände mit mindestens zwei Messpunkten.
              </p>
            )}
            {visible.length === 0 ? (
              <div className="panel empty">
                <h2>
                  {tab === 'favorites' && !settings.favorites?.length
                    ? 'Noch keine Favoriten'
                    : 'Keine Treffer'}
                </h2>
                {tab === 'favorites' && !settings.favorites?.length ? (
                  <p>Markiere Gegenstände mit dem Stern.</p>
                ) : (
                  <button className="button" onClick={clear}>
                    Filter zurücksetzen
                  </button>
                )}
              </div>
            ) : grid ? (
              <div className="card-grid">
                {visible.map((r) => (
                  <div key={r.id} className="panel market-card">
                    <Item id={r.id} sub={types[items.get(r.id)?.type]} />
                    <div className="facts">
                      <span>Kaufpreis</span>
                      <Money value={r.buy} />
                    </div>
                    <div className="facts">
                      <span>Verkaufspreis</span>
                      <Money value={r.sell} />
                    </div>
                    <div className="facts">
                      <span>Marge</span>
                      <span className={tone(r.margin)}>{percent(r.margin)}</span>
                    </div>
                    {trends && (
                      <div className="facts">
                        <span>Δ Bedarf</span>
                        <span className={tone(r.growth)}>{percent(r.growth)}</span>
                      </div>
                    )}
                    <div className="card-actions">
                      <Spark points={series(r.id, days)} />
                      <StarButton id={r.id} />
                      <BellButton id={r.id} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="table-wrap panel market-table">
                <table>
                  <thead>
                    <tr>
                      {fields.map(([id, label, tip]) => (
                        <th key={id} title={tip}>
                          <button onClick={() => order(id)} className={field === id ? 'accent' : ''}>
                            {label}
                            {id === 'change' ? (period === 7 ? ' (7T)' : ' (24h)') : ''}
                            {field === id ? direction === 1 ? <ArrowUp /> : <ArrowDown /> : <ArrowDownUp />}
                          </button>
                        </th>
                      ))}
                      <th aria-label="Aktionen" />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => {
                      const item = items.get(row.id)
                      const points = series(row.id, days)
                      return (
                        <tr key={row.id} onClick={() => openItem(row.id)}>
                          <td>
                            <Item id={row.id} sub={types[item?.type] || item?.type} />
                          </td>
                          <td data-field="Kaufpreis">
                            <Money value={row.buy} />
                          </td>
                          <td data-field="Verkaufspreis">
                            <Money value={row.sell} />
                          </td>
                          <td data-field="Nachfrage" title={'Angebot: ' + number(row.supply)}>
                            {number(row.demand)}
                          </td>
                          {trends && (
                            <td data-field="Δ Bedarf" className={tone(row.growth)}>
                              {percent(row.growth)}
                            </td>
                          )}
                          <td
                            data-field="Marge"
                            className={tone(row.margin)}
                            title={
                              row.profit != null ? 'Gewinn pro Stück: ' + number(row.profit) + ' Kupfer' : ''
                            }
                          >
                            {percent(row.margin)}
                          </td>
                          <td className="chart-cell">
                            <Spark points={points} />
                          </td>
                          <td>
                            <div className="row-actions">
                              <StarButton id={row.id} />
                              <BellButton id={row.id} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {pages > 1 && (
              <div className="pager">
                <button
                  className="button"
                  disabled={!index}
                  onClick={() => pagination(index - 1)}
                  aria-label="Vorige Seite"
                >
                  <ChevronLeft />
                </button>
                Seite {number(index + 1)} von {number(pages)}
                <button
                  className="button"
                  disabled={index + 1 === pages}
                  onClick={() => pagination(index + 1)}
                  aria-label="Nächste Seite"
                >
                  <ChevronRight />
                </button>
              </div>
            )}
            <p className="muted hint">
              Kaufpreis = höchstes Gebot · Verkaufspreis = günstigstes Angebot · Marge nach geschätzten
              Gebühren (5 % + 10 %). Preisverlauf aus lokalen Messpunkten und GW2BLTC-Startdaten.
            </p>
          </section>
        </div>
      )}
    </>
  )
}
