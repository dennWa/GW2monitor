import React, { Fragment, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Search,
  X,
} from 'lucide-react'
import { Money, Item } from './ui'
import { net } from './fees.mjs'
import './recipes.css'

const professions = {
  Homesteader: 'Heimstätte',
  Artificer: 'Konstrukteur',
  Chef: 'Küchenmeister',
  Leatherworker: 'Lederer',
  Armorsmith: 'Rüstungsschmied',
  Tailor: 'Schneider',
  Scribe: 'Schreiber',
  Weaponsmith: 'Waffenschmied',
  Huntsman: 'Waidmann',
  Jeweler: 'Juwelier',
}
const columns = [
  ['name', 'Ergebnis'],
  ['cost', 'Zutatenkosten'],
  ['revenue', 'Nettoerlös'],
  ['profit', 'Gewinn'],
  ['roi', 'Rendite'],
]
const pageSize = 25
const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 })
const number = new Intl.NumberFormat('de-DE')
const names = new Intl.Collator('de')

// The GW2 API supports both item_id and typed ingredients (including currencies).
function getIngredient(ingredient) {
  const { type = 'Item', count } = ingredient
  const id = ingredient.item_id ?? ingredient.id
  if (type === 'Item' && id) return { id, count }
  const label = type === 'Currency' ? 'Währung' : 'Gildenaufwertung'
  return { label: label + ' #' + (id ?? ingredient.upgrade_id), count }
}

function indexRecipe(recipe, items) {
  const id = recipe.output_item_id
  const name = items.get(id)?.name || '#' + id
  const ingredients = recipe.ingredients.map(getIngredient)
  for (const extra of recipe.guild_ingredients ?? []) {
    ingredients.push(getIngredient({ ...extra, type: 'GuildUpgrade' }))
  }
  const search = [name, id]
  for (const ingredient of ingredients) {
    search.push(ingredient.id, items.get(ingredient.id)?.name)
  }
  return {
    id: recipe.id,
    output: id,
    count: recipe.output_item_count,
    name,
    disciplines: recipe.disciplines,
    rating: recipe.min_rating,
    ingredients,
    search: search.join(' ').toLowerCase(),
  }
}

function unitPrice(prices, id, side) {
  const quote = prices.get(id)?.[side]
  return quote?.unit_price > 0 && quote.quantity > 0 ? quote.unit_price : null
}

function calculate(recipe, prices, buySide, sellSide) {
  let cost = 0
  let shortSupply = false
  for (const { id, count } of recipe.ingredients) {
    const price = unitPrice(prices, id, buySide)
    if (price == null) {
      cost = null
      break
    }
    if (buySide === 'sells' && prices.get(id).sells.quantity < count) {
      shortSupply = true
      cost = null
      break
    }
    cost += price * count
  }
  if (!recipe.ingredients.length) cost = null
  const price = unitPrice(prices, recipe.output, sellSide)
  const shortDemand = sellSide === 'buys' && prices.get(recipe.output)?.buys?.quantity < recipe.count
  const gross = price == null || shortDemand ? null : price * recipe.count
  const revenue = gross == null ? null : net(gross)
  const profit = cost == null || revenue == null ? null : revenue - cost
  const roi = profit == null || !cost ? null : profit / cost
  return { ...recipe, cost, gross, revenue, profit, roi, shortSupply, shortDemand }
}

function compare(a, b, field, direction) {
  if (a[field] == null) return b[field] == null ? 0 : 1
  if (b[field] == null) return -1
  const difference = field === 'name' ? names.compare(a.name, b.name) : a[field] - b[field]
  return difference * direction
}

function Price({ value }) {
  return value == null ? (
    <span className="muted" title="Kein Marktpreis verfügbar">
      –
    </span>
  ) : (
    <Money value={value} />
  )
}

function Details({ row, prices, buySide, sellSide }) {
  const fees = row.gross == null ? null : row.gross - row.revenue
  const unit = unitPrice(prices, row.output, sellSide)
  return (
    <div className="recipe-details">
      <section>
        <h3>Zutaten pro Herstellung</h3>
        {row.ingredients.map(({ id, count, label }, index) => {
          const price = unitPrice(prices, id, buySide)
          return (
            <div className="recipe-material" key={index}>
              <span>{number.format(count)} ×</span>
              <div>{id ? <Item id={id} /> : label}</div>
              <span className="muted">
                je <Price value={price} />
              </span>
              <strong>
                <Price value={price == null ? null : price * count} />
              </strong>
            </div>
          )
        })}
        <div className="recipe-sum">
          <span>Zutatenkosten</span>
          <Price value={row.cost} />
        </div>
      </section>
      <section>
        <h3>Verkauf von {number.format(row.count)} Stück</h3>
        <div className="recipe-sum">
          <span>Stückpreis</span>
          <Price value={unit} />
        </div>
        <div className="recipe-sum">
          <span>Bruttoerlös</span>
          <Price value={row.gross} />
        </div>
        <div className="recipe-sum">
          <span>Gebühren (5 % + 10 %)</span>
          <Price value={fees} />
        </div>
        <div className="recipe-sum">
          <span>Nettoerlös</span>
          <Price value={row.revenue} />
        </div>
      </section>
      {row.shortSupply && (
        <p className="muted">Die angebotene Menge einer Zutat reicht für eine Herstellung nicht aus.</p>
      )}
      {row.shortDemand && (
        <p className="muted">Es gibt zu wenige Kaufaufträge für den Sofortverkauf der gesamten Menge.</p>
      )}
      {row.profit == null && !row.shortSupply && !row.shortDemand && (
        <p className="muted">
          Für das Ergebnis oder mindestens eine Zutat fehlt ein Preis beim gewählten Handelsweg. Der Gewinn
          ist deshalb unbekannt.
        </p>
      )}
    </div>
  )
}

export default function Recipes({ ingredientId, clearIngredient, recipes, items, prices }) {
  const index = useMemo(() => recipes.map((recipe) => indexRecipe(recipe, items)), [recipes, items])
  // A new context-menu selection should always start with all matching recipes.
  return <RecipeList key={ingredientId ?? 'all'} {...{ ingredientId, clearIngredient, index, prices }} />
}

function RecipeList({ ingredientId, clearIngredient, index, prices }) {
  const [query, setQuery] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('')
  const [buySide, setBuySide] = useState('sells')
  const [sellSide, setSellSide] = useState('buys')
  const [sort, setSort] = useState({ field: 'profit', direction: -1 })
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState(null)

  const calculations = useMemo(() => {
    const selected =
      ingredientId == null
        ? index
        : index.filter((row) => row.ingredients.some((item) => item.id === ingredientId))
    return selected.map((row) => calculate(row, prices, buySide, sellSide))
  }, [index, ingredientId, prices, buySide, sellSide])

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return calculations
      .filter((row) => {
        if (discipline && !row.disciplines.includes(discipline)) return false
        if (level && row.rating > Number(level)) return false
        if (status === 'profit' && !(row.profit > 0)) return false
        if (status === 'available' && row.profit == null) return false
        if (status === 'missing' && row.profit != null) return false
        return row.search.includes(term)
      })
      .sort((a, b) => compare(a, b, sort.field, sort.direction))
  }, [calculations, query, discipline, level, status, sort])

  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pages)
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function change(setValue) {
    return (event) => {
      setValue(event.target.value)
      setPage(1)
    }
  }

  function sortBy(field) {
    const direction = sort.field === field ? -sort.direction : field === 'name' ? 1 : -1
    setSort({ field, direction })
    setPage(1)
  }

  function changePage(next) {
    setPage(next)
    document.getElementById('recipe-results')?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="recipes">
      {ingredientId != null && (
        <div className="recipe-context panel">
          <span className="muted">Rezepte mit</span>
          <Item id={ingredientId} />
          <button type="button" className="button" onClick={clearIngredient}>
            <X size={15} /> Alle Rezepte
          </button>
        </div>
      )}
      <div className="recipe-filters">
        <label className="recipe-search">
          <Search size={17} />
          <input
            type="search"
            className="input"
            placeholder="Ergebnis oder Zutat suchen"
            aria-label="Ergebnis oder Zutat suchen"
            value={query}
            onChange={change(setQuery)}
          />
        </label>
        <select
          className="input"
          aria-label="Handwerksberuf"
          value={discipline}
          onChange={change(setDiscipline)}
        >
          <option value="">Alle Berufe</option>
          {Object.entries(professions).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <input
          className="input"
          type="number"
          min="0"
          max="500"
          placeholder="Max. Stufe"
          aria-label="Maximale Handwerksstufe"
          value={level}
          onChange={change(setLevel)}
        />
        <select className="input" aria-label="Rentabilität" value={status} onChange={change(setStatus)}>
          <option value="">Alle Rezepte</option>
          <option value="profit">Mit Gewinn</option>
          <option value="available">Mit allen Preisen</option>
          <option value="missing">Gewinn unbekannt</option>
        </select>
      </div>
      <section className="panel recipe-results" id="recipe-results">
        <div className="recipe-tools">
          <h2>
            {number.format(rows.length)} {rows.length === 1 ? 'Rezept' : 'Rezepte'}
          </h2>
          <label>
            Zutaten
            <select className="input" value={buySide} onChange={change(setBuySide)}>
              <option value="sells">Sofort kaufen</option>
              <option value="buys">Kaufauftrag</option>
            </select>
          </label>
          <label>
            Ergebnis
            <select className="input" value={sellSide} onChange={change(setSellSide)}>
              <option value="buys">Sofort verkaufen</option>
              <option value="sells">Anbieten</option>
            </select>
          </label>
        </div>
        <p className="recipe-note muted">
          <Info size={15} /> Schätzung pro Herstellung zu den besten Stückpreisen, abzüglich Handelsgebühren.
          Verfügbare Mengen und Ausführungen können abweichen.
        </p>
        <div className="recipe-mobile-sort">
          <label>
            Sortierung
            <select className="input" value={sort.field} onChange={(event) => sortBy(event.target.value)}>
              {columns.map(([field, label]) => (
                <option key={field} value={field}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="button" aria-label="Sortierrichtung umkehren" onClick={() => sortBy(sort.field)}>
            {sort.direction === 1 ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map(([field, label]) => {
                  const sorted = sort.field === field
                  const Icon = !sorted ? ArrowUpDown : sort.direction === 1 ? ArrowUp : ArrowDown
                  return (
                    <th
                      key={field}
                      aria-sort={!sorted ? 'none' : sort.direction === 1 ? 'ascending' : 'descending'}
                    >
                      <button onClick={() => sortBy(field)}>
                        {label} <Icon size={13} />
                      </button>
                    </th>
                  )
                })}
                <th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const isOpen = expanded === row.id
                const color = row.profit > 0 ? 'positive' : row.profit < 0 ? 'negative' : 'muted'
                return (
                  <Fragment key={row.id}>
                    <tr className={'recipe-row' + (isOpen ? ' recipe-open' : '')}>
                      <td>
                        <div className="recipe-output">
                          <Item id={row.output} />
                          {row.count > 1 && <span>× {number.format(row.count)}</span>}
                        </div>
                        <div className="recipe-discipline muted">
                          {row.disciplines.map((id) => professions[id] ?? id).join(', ') || 'Beruf unbekannt'}{' '}
                          · Stufe {row.rating}
                        </div>
                      </td>
                      <td data-caption="Zutatenkosten">
                        <Price value={row.cost} />
                      </td>
                      <td data-caption="Nettoerlös">
                        <Price value={row.revenue} />
                      </td>
                      <td data-caption="Gewinn" className={color}>
                        <Price value={row.profit} />
                      </td>
                      <td data-caption="Rendite" className={color}>
                        {row.roi == null ? '–' : percent.format(row.roi)}
                      </td>
                      <td>
                        <button
                          className="recipe-expand"
                          aria-label={'Zutaten für ' + row.name}
                          title="Zutaten und Erlös"
                          aria-expanded={isOpen}
                          onClick={() => setExpanded(isOpen ? null : row.id)}
                        >
                          <ChevronDown size={18} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td className="recipe-details-cell" colSpan={6}>
                          <Details {...{ row, prices, buySide, sellSide }} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="recipe-empty muted">
            {calculations.length
              ? 'Für diese Filter wurden keine Rezepte gefunden.'
              : 'Keine passenden Handwerksrezepte im Katalog.'}
          </p>
        )}
        {pages > 1 && (
          <nav className="recipe-pages" aria-label="Rezeptseiten">
            <button
              className="button"
              aria-label="Vorherige Rezeptseite"
              disabled={currentPage === 1}
              onClick={() => changePage(currentPage - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              Seite {number.format(currentPage)} von {number.format(pages)}
            </span>
            <button
              className="button"
              aria-label="Nächste Rezeptseite"
              disabled={currentPage === pages}
              onClick={() => changePage(currentPage + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </section>
    </div>
  )
}
