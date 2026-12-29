import test from 'node:test'
import assert from 'node:assert/strict'
import { matchTrades } from './matching.mjs'

const purchase = {
  id: 1,
  item_id: 19721,
  quantity: 250,
  price: 100,
  created: '2026-01-01',
  purchased: '2026-01-02',
}
const listing = { id: 2, item_id: 19721, quantity: 150, price: 200, created: '2026-01-03' }
const sale = { ...listing, quantity: 100, purchased: '2026-01-05' }

test('a partial sale and its remaining listing allocate the same purchase only once', () => {
  const account = { buys: [purchase], sells: [sale], openSells: [listing] }
  const { totals, rows } = matchTrades(account)
  assert.deepEqual(totals, { sold: 100, listed: 150, revenue: 20000, fees: 3000, profit: 7000 })
  assert.equal(rows[0].matched, 250)
  assert.equal(
    matchTrades({ ...account, sells: [{ ...sale, quantity: 250 }], openSells: [] }).totals.sold,
    250,
  )
})

test('only available purchases of the correct item qualify when a listing is created', () => {
  const { totals } = matchTrades({
    buys: [
      { ...purchase, item_id: 123 },
      { ...purchase, purchased: '2026-01-04' },
    ],
    openBuys: [purchase],
    sells: [sale],
  })
  assert.equal(totals.sold, 0)
  assert.equal(totals.revenue, 0)
})

test('FIFO uses delivery order, prorates partial fees and respects local corrections', () => {
  const account = { buys: [{ ...purchase, quantity: 20 }], sells: [sale], openSells: [listing] }
  const manual = [{ ...purchase, id: 'm', type: 'buys', quantity: 40, price: 170, purchased: '2026-01-01' }]
  const { rows, totals } = matchTrades(account, { manual })
  assert.deepEqual(totals, { sold: 60, listed: 0, revenue: 12000, fees: 1800, profit: 1400 })
  const saleKey = rows.find((row) => row.type === 'sells').key
  const corrected = matchTrades(account, { manual, limits: { [saleKey]: 25 } })
  assert.equal(corrected.totals.profit, 0)
  assert.equal(corrected.totals.listed, 35)
  const excluded = matchTrades(account, { manual, limits: { 'manual/m': 0 } })
  assert.equal(excluded.totals.sold, 20)
})

test('fills sharing an order ID can be excluded separately', () => {
  const account = { buys: [purchase], sells: [sale, sale] }
  const { rows, totals } = matchTrades(account)
  assert.equal(totals.sold, 200)
  assert.equal(matchTrades(account, { limits: { [rows[1].key]: 0 } }).totals.sold, 100)
})
