import { net } from './fees.mjs'

const sourceTypes = ['buys', 'sells', 'openSells', 'openBuys']

function prepareTransactions(account, { manual = [], limits = {} }) {
  const rows = []
  const seen = new Map()
  function append(type, transaction, isManual) {
    const { id, item_id, price, quantity, created, purchased } = transaction
    // A completed purchase enters stock on delivery. A sale commits stock
    // when listed, even if it is only fulfilled much later.
    const time = Date.parse(type === 'buys' ? purchased || created : created || purchased)
    if (!Number.isFinite(time) || !Number.isInteger(item_id) || !(quantity > 0) || !(price > 0)) return

    // One listing can appear both in the history and in the current offers.
    // Multiple fills can share an order ID, even in the same second.
    // Keep an open listing's key stable when its remaining quantity drops.
    const fillSize = purchased ? quantity : ''
    const source = [type, id, item_id, price, created, purchased, fillSize].join('/')
    const occurrence = seen.get(source) || 0
    seen.set(source, occurrence + 1)
    const key = isManual ? 'manual/' + id : source + '/' + occurrence
    const allowed = Math.max(0, Math.min(quantity, limits[key] ?? quantity))
    rows.push({
      ...transaction,
      type,
      time,
      key,
      allowed,
      isManual,
      displayTime: Date.parse(purchased || created),
      matched: 0,
      cost: 0,
      matches: [],
    })
  }
  for (const type of sourceTypes) {
    for (const transaction of account?.[type] || []) append(type, transaction, false)
  }
  for (const transaction of manual) append(transaction.type, transaction, true)
  return rows
}

export function matchTrades(account, ledger = {}) {
  const rows = prepareTransactions(account, ledger)
  // Give filled quantities priority over the remainder of the same listing.
  rows.sort(
    (a, b) =>
      a.time - b.time ||
      sourceTypes.indexOf(a.type) - sourceTypes.indexOf(b.type) ||
      a.displayTime - b.displayTime ||
      a.key.localeCompare(b.key),
  )

  const inventory = new Map()
  const totals = { revenue: 0, profit: 0, fees: 0, sold: 0, listed: 0 }
  for (const row of rows) {
    if (row.type === 'openBuys' || !row.allowed) continue
    if (row.type === 'buys') {
      if (!inventory.has(row.item_id)) inventory.set(row.item_id, { lots: [], cursor: 0 })
      inventory.get(row.item_id).lots.push(row)
      continue
    }

    const stock = inventory.get(row.item_id)
    if (!stock) continue
    while (row.matched < row.allowed && stock.cursor < stock.lots.length) {
      const buy = stock.lots[stock.cursor]
      const count = Math.min(row.allowed - row.matched, buy.allowed - buy.matched)
      buy.matched += count
      row.matched += count
      row.cost += count * buy.price
      buy.matches.push({ trade: row, count })
      row.matches.push({ trade: buy, count })
      if (buy.matched === buy.allowed) stock.cursor++
    }
    if (!row.matched) continue
    row.revenue = row.price * row.matched
    const gross = row.price * row.quantity
    const fees = gross - net(gross)
    row.fees = Math.round((fees * row.matched) / row.quantity)
    row.profit = row.revenue - row.fees - row.cost
    if (row.type === 'sells') {
      totals.sold += row.matched
      totals.revenue += row.revenue
      totals.fees += row.fees
      totals.profit += row.profit
    } else {
      totals.listed += row.matched
    }
  }
  return { rows, totals }
}
