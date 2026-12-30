import React, { useContext, createContext, useState, useEffect, useRef } from 'react'
import { Box, X, Star, Bell, BookOpen, Info } from 'lucide-react'
import { items, craftUses, request, day } from './api'
import { net } from './fees.mjs'

export const UI = createContext(null)
export const useUI = () => useContext(UI)
export const rarity = {
  Junk: 'Schrott',
  Basic: 'Einfach',
  Fine: 'Edel',
  Masterwork: 'Meisterwerk',
  Rare: 'Selten',
  Exotic: 'Exotisch',
  Ascended: 'Aufgestiegen',
  Legendary: 'Legendär',
}
export const types = {
  Weapon: 'Waffe',
  Armor: 'Rüstung',
  Trinket: 'Schmuck',
  Back: 'Rückengegenstand',
  Bag: 'Tasche',
  CraftingMaterial: 'Handwerksmaterial',
  Consumable: 'Verbrauchsgegenstand',
  Container: 'Behälter',
  Gizmo: 'Gegenstand',
  MiniPet: 'Miniatur',
  Tool: 'Werkzeug',
  Gathering: 'Sammelwerkzeug',
  Trophy: 'Trophäe',
  UpgradeComponent: 'Aufwertung',
  Trait: 'Eigenschaft',
  Key: 'Schlüssel',
  Relic: 'Relikt',
}
export const subtypes = {
  Coat: 'Brustschutz',
  Boots: 'Stiefel',
  Helm: 'Helm',
  Shoulders: 'Schultern',
  Gloves: 'Handschuhe',
  Leggings: 'Beinschutz',
  HelmAquatic: 'Atemgerät',
  Booze: 'Getränk',
  Food: 'Nahrung',
  Utility: 'Hilfsmittel',
  Unlock: 'Freischaltung',
  GiftBox: 'Geschenkbox',
  Amulet: 'Amulett',
  Accessory: 'Accessoire',
  Ring: 'Ring',
  Staff: 'Stab',
  Trident: 'Dreizack',
  Scepter: 'Zepter',
  Focus: 'Fokus',
  ShortBow: 'Kurzbogen',
  Warhorn: 'Kriegshorn',
  Torch: 'Fackel',
  LongBow: 'Langbogen',
  Pistol: 'Pistole',
  Rifle: 'Gewehr',
  Speargun: 'Harpunenschleuder',
  Dagger: 'Dolch',
  Sword: 'Schwert',
  Mace: 'Streitkolben',
  Shield: 'Schild',
  Axe: 'Axt',
  Greatsword: 'Großschwert',
  Hammer: 'Hammer',
  Harpoon: 'Speer',
  Salvage: 'Wiederverwertung',
  Gem: 'Edelstein',
  Sigil: 'Sigill',
  Rune: 'Rune',
  Transmutation: 'Transmutation',
  Generic: 'Allgemein',
  Default: 'Standard',
  OpenUI: 'Auswahl',
}
export const number = (n) => n.toLocaleString('de-DE')
export const percent = (n) =>
  n == null ? '–' : (n > 0 ? '+' : '') + n.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %'
export const tone = (n) => (n > 0 ? 'positive' : n < 0 ? 'negative' : 'muted')
export const date = (time) =>
  new Date(time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
export const nameOf = (id) => items.get(id)?.name || 'Gegenstand #' + id
const offline = new Set(window.localIcons)
export function Money({ value }) {
  if (!Number.isFinite(value)) return <span className="muted">–</span>
  const n = Math.round(Math.abs(value))
  const parts = [Math.floor(n / 10000), Math.floor(n / 100) % 100, n % 100]
  const labels = ['Gold', 'Silber', 'Kupfer']
  return (
    <span className="money">
      {value < 0 && '−'}
      {parts.map(
        (part, i) =>
          (part > 0 || (!n && i === 2)) && (
            <span key={i}>
              {number(part)}
              <i className={'coin c' + i} role="img" aria-label={labels[i]} title={labels[i]} />
            </span>
          ),
      )}
    </span>
  )
}
export function Art({ id }) {
  const item = items.get(id)
  const [failed, setFailed] = useState(false)
  const url = offline.has(id) ? './data/icons/' + id + '.png' : item?.icon
  return (
    <span className={'art ' + (item?.rarity || '')}>
      {url && !failed ? (
        <img alt="" src={url} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Box size={20} />
      )}
    </span>
  )
}

export function Item({ id, sub, compact = false, count, slot }) {
  const { openItem, showMenu, hover } = useUI()
  const item = items.get(id)
  return (
    <button
      type="button"
      className={'item' + (compact ? ' compact' : '')}
      aria-label={nameOf(id)}
      onClick={(e) => {
        e.stopPropagation()
        hover(null)
        openItem(id, slot)
      }}
      onMouseEnter={(e) => hover({ id, x: e.clientX, y: e.clientY, slot })}
      onMouseLeave={() => hover(null)}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        hover(null)
        showMenu({ id, x: e.clientX, y: e.clientY })
      }}
    >
      <Art key={id} id={id} />
      {count > 1 && <b className="stack">{number(count)}</b>}
      {!compact && (
        <span className="item-text">
          <span className={item?.rarity}>{nameOf(id)}</span>
          {sub && <small>{sub}</small>}
        </span>
      )}
    </button>
  )
}

export function Modal({ title, close, children, wide = false, className = '' }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className={['modal', wide && 'wide', className].filter(Boolean).join(' ')}
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={close} aria-label="Schließen">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function StarButton({ id }) {
  const { settings, update } = useUI()
  const ids = settings.favorites || []
  const active = ids.includes(id)
  const title = active ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen'
  return (
    <button
      className={'icon-btn ' + (active ? 'accent' : '')}
      aria-label={title}
      title={title}
      onClick={(e) => {
        e.stopPropagation()
        update({ favorites: active ? ids.filter((n) => n !== id) : [...ids, id] })
      }}
    >
      <Star fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}

export function BellButton({ id }) {
  const { settings, alarm } = useUI()
  const active = settings.alerts?.some((a) => a.id === id)
  return (
    <button
      className={'icon-btn ' + (active ? 'accent' : '')}
      aria-label="Preisalarm"
      title="Preisalarm"
      onClick={(e) => {
        e.stopPropagation()
        alarm(id)
      }}
    >
      <Bell />
    </button>
  )
}

const attributeLabels = {
  Power: 'Kraft',
  Precision: 'Präzision',
  Toughness: 'Zähigkeit',
  Vitality: 'Vitalität',
  CritDamage: 'Wildheit',
  ConditionDamage: 'Zustandsschaden',
  Healing: 'Heilkraft',
  BoonDuration: 'Konzentration',
  ConditionDuration: 'Fachkenntnis',
}
function utility(item, price, uses) {
  if (!item.name) return ['?', 'Unbekannt', 'Gegenstandsdaten fehlen. Vor dem Verkauf prüfen.']
  if (['Legendary', 'Ascended'].includes(item.rarity) || price >= 1000000)
    return [5, 'Sehr wertvoll', 'Behalten und Verwendung prüfen.']
  if (item.flags?.includes('DeleteWarning'))
    return [4, 'Besonderer Gegenstand', 'Vor dem Zerstören oder Verkaufen Verwendung prüfen.']
  if (price >= 10000 || uses >= 100 || item.rarity === 'Exotic')
    return [4, 'Wertvoll', 'Vor dem Verkauf Preis und Rezepte prüfen.']
  if (uses || price >= 1000 || item.rarity === 'Rare')
    return [3, 'Nützlich', uses ? 'Wird für Handwerk benötigt.' : 'Verkauf oder Wiederverwertung prüfen.']
  if (item.rarity === 'Junk') return [1, 'Schrott', 'Beim Händler abgeben.']
  if (item.flags?.some((f) => ['AccountBound', 'SoulbindOnAcquire'].includes(f)))
    return [3, 'Gebunden', 'Freischaltungen und Verwendung prüfen.']
  return [2, 'Geringer Marktwert', 'Eigenbedarf prüfen.']
}
function Description({ id, slot }) {
  const { prices } = useUI()
  const item = items.get(id) || { id }
  const price = prices.get(id)?.sells.unit_price
  const uses = craftUses.get(id) || 0
  const [rank, label, advice] = utility(item, price, uses)
  const details = item.details || {}
  return (
    <div className="description">
      <div className="intro">
        <Art id={id} />
        <div>
          <h3 className={item.rarity}>{nameOf(id)}</h3>
          <span className="muted">
            {[
              rarity[item.rarity],
              subtypes[details.type] || types[item.type] || item.type,
              item.level > 0 ? 'Stufe ' + item.level : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      </div>
      {details.defense > 0 && <div>Verteidigung +{details.defense}</div>}
      {details.min_power > 0 && (
        <div>
          Waffenstärke {details.min_power} – {details.max_power}
        </div>
      )}
      {(slot?.stats?.attributes
        ? Object.entries(slot.stats.attributes).map(([attribute, modifier]) => ({ attribute, modifier }))
        : details.infix_upgrade?.attributes
      )?.map(({ attribute, modifier }) => (
        <div className="positive" key={attribute}>
          +{modifier} {attributeLabels[attribute] || attribute}
        </div>
      ))}
      {item.description && <p>{item.description}</p>}
      {slot?.binding && (
        <p>Gebunden · {slot.bound_to || (slot.binding === 'Account' ? 'Account' : 'Charakter')}</p>
      )}
      {[...(slot?.upgrades || []), ...(slot?.infusions || [])].map((n, i) => (
        <div key={i} className="accent">
          {nameOf(n)}
        </div>
      ))}
      <div className="facts">
        <span>Rezepte als Zutat</span>
        <strong>{uses}</strong>
      </div>
      {item.vendor_value > 0 && !item.flags?.includes('NoSell') && (
        <div className="facts">
          <span>Händlerwert</span>
          <Money value={item.vendor_value} />
        </div>
      )}
      <div className="facts">
        <span>Verkaufspreis</span>
        {price ? <Money value={price} /> : <span>–</span>}
      </div>
      <div className="rating">
        <strong>
          {rank}/5 · {label}
        </strong>
        <div>{advice}</div>
        <small>Einschätzung nach Preis, Seltenheit und Rezepten</small>
      </div>
    </div>
  )
}
export function Tooltip({ tip }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 260)
    return () => clearTimeout(timer)
  }, [])
  if (!visible) return null
  return (
    <aside
      className="tooltip panel"
      style={{
        left: tip.x + 370 < innerWidth ? tip.x + 20 : Math.max(4, tip.x - 360),
        top: Math.max(6, Math.min(innerHeight - 455, tip.y - 85)),
      }}
    >
      <Description {...tip} />
    </aside>
  )
}

export function Spark({ points, large = false }) {
  const uid = React.useId()
  const raw = points.map((p) => p[1]).filter(Boolean)
  const values =
    large || raw.length < 41
      ? raw
      : Array.from({ length: 40 }, (_, i) => raw[Math.round((i * (raw.length - 1)) / 39)])
  if (values.length < 2)
    return <span className="muted">{large ? 'Noch zu wenige lokale Messpunkte' : '–'}</span>
  const low = Math.min(...values),
    high = Math.max(...values)
  const width = large ? 450 : 96
  const height = large ? 100 : 32
  const path = values
    .map((v, i) =>
      [
        (i * width) / (values.length - 1),
        low === high ? height / 2 : height - 3 - ((height - 6) * (v - low)) / (high - low),
      ].join(','),
    )
    .join(' ')
  return (
    <svg
      className={'spark ' + tone(values.at(-1) - values[0])}
      viewBox={'0 0 ' + width + ' ' + height}
      preserveAspectRatio="none"
      aria-label="Verlauf des Verkaufspreises"
    >
      <defs>
        <linearGradient id={uid} x2="0" y2="100%">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={'0,' + height + ' ' + path + ' ' + width + ',' + height} fill={'url(#' + uid + ')'} />
      <polyline
        points={path}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ContextMenu({ menu, close }) {
  const { openItem, recipesFor, alarm, prices } = useUI()
  const { id } = menu
  return (
    <div
      className="context-bg"
      onClick={close}
      onContextMenu={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div
        className="panel context"
        style={{ left: Math.min(menu.x, innerWidth - 224), top: Math.min(menu.y, innerHeight - 172) }}
      >
        <button onClick={() => openItem(id)}>
          <Info />
          Details
        </button>
        <button onClick={() => recipesFor(id)}>
          <BookOpen />
          Rezepte
        </button>
        {prices.has(id) && (
          <button onClick={() => alarm(id)}>
            <Bell />
            Preisalarm
          </button>
        )}
      </div>
    </div>
  )
}

export function Details({ id, slot, close }) {
  const { prices, recipesFor, alarm, series } = useUI()
  const quote = prices.get(id)
  const [book, setBook] = useState()
  useEffect(() => {
    if (quote)
      request('commerce/listings/' + id)
        .then(({ data }) => setBook(data))
        .catch(() => setBook(null))
  }, [id, !!quote])
  const points = series(id, 7 * day)
  const ask = quote?.sells.unit_price
  return (
    <Modal title={'Gegenstand #' + id} close={close} wide>
      <Description id={id} slot={slot} />
      {quote && (
        <div className="details-market">
          <div className="facts">
            <span>Stückerlös nach Gebühren</span>
            <Money value={ask ? net(ask) : null} />
          </div>
          {points.filter((p) => p[1]).length > 1 && (
            <>
              <h3>Verkaufspreis · 7 Tage</h3>
              <div className="range">
                <span>
                  Tief <Money value={Math.min(...points.map((p) => p[1]).filter(Boolean))} />
                </span>
                <span>
                  Hoch <Money value={Math.max(...points.map((p) => p[1]))} />
                </span>
              </div>
              <Spark points={points} large />
              <div className="facts">
                <small>{date(points[0][0])}</small>
                <small>{date(points.at(-1)[0])}</small>
              </div>
            </>
          )}
          <div className="book">
            {['buys', 'sells'].map((side, i) => (
              <div key={side}>
                <h3>{i ? 'Verkaufsangebote' : 'Kaufaufträge'}</h3>
                {book?.[side]?.slice(0, 5).map((row) => (
                  <div key={row.unit_price} className="facts">
                    <span>{number(row.quantity)} ×</span>
                    <Money value={row.unit_price} />
                  </div>
                ))}
                {book && !book[side].length && 'Keine Einträge'}
              </div>
            ))}
          </div>
          {!book && <small>{book === null ? 'Orderbuch offline' : 'Orderbuch wird geladen …'}</small>}
        </div>
      )}
      <div className="actions">
        <button className="button" onClick={() => recipesFor(id)}>
          <BookOpen />
          Rezepte
        </button>
        {quote && (
          <>
            <StarButton id={id} />
            <button className="button primary" onClick={() => alarm(id)}>
              <Bell />
              Preisalarm
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
