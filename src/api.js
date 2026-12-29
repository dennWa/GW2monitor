const base = 'https://api.guildwars2.com/v2/'
export const bundledTime = Date.parse(window.snapshotTime)
export const items = new Map(window.catalog.map((item) => [item.id, item]))
// Some commerce IDs are absent from /items even when queried individually.
const unnamed = new Set(window.quotes.filter((row) => !items.has(row.id)).map((row) => row.id))
export const quotesMap = (rows) => new Map(rows.map((row) => [row.id, row]))
export const craftUses = new Map()
for (const recipe of window.crafts) {
  for (const part of recipe.ingredients) {
    craftUses.set(part.item_id, (craftUses.get(part.item_id) || 0) + 1)
  }
}

const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('GW2Monitor', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('state')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
export async function read(key) {
  const db = await database
  return new Promise((resolve, reject) => {
    const req = db.transaction('state').objectStore('state').get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function write(key, value) {
  const db = await database
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite')
    if (value === undefined) tx.objectStore('state').delete(key)
    else tx.objectStore('state').put(value, key)
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
  })
}

export async function request(path, key) {
  // ArenaNet's OPTIONS endpoint rejects the Authorization preflight.
  // Use the supported simple GET, with no redirects or authenticated caching.
  const url = new URL(base + path)
  if (key) url.searchParams.set('access_token', key)
  const res = await fetch(url, {
    cache: key ? 'no-store' : 'default',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(24000),
  })
  if (!res.ok) {
    if ([400, 401, 403].includes(res.status)) throw Error('API-Schlüssel oder Berechtigungen prüfen.')
    if (res.status === 429) throw Error('API-Limit erreicht. Bitte später aktualisieren.')
    throw Error('GW2-API antwortet mit Fehler ' + res.status + '.')
  }
  return { data: await res.json(), pages: Number(res.headers.get('X-Page-Total')) }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function paged(path, key) {
  const all = []
  for (let page = 0; ; page++) {
    const { data, pages } = await request(path + '?page_size=200&page=' + page, key)
    all.push(...data)
    if (pages ? page + 1 >= pages : data.length < 200) break
    await delay(500)
  }
  return all
}

export async function identify(key) {
  const { data: token } = await request('tokeninfo', key)
  const { data } = await request('account', key)
  return { id: data.id, name: data.name, permissions: token.permissions }
}

export const has = (profile, ...permissions) => permissions.every((p) => profile?.permissions.includes(p))

// A listing can fill in several parts during the same second. Keep multiplicity
// within one response and merge repeated responses without counting sales twice.
export function mergeHistory(fresh, stored = []) {
  const id = (row) => [row.id, row.item_id, row.price, row.quantity, row.created, row.purchased].join('/')
  const seen = new Map()
  for (const row of fresh) seen.set(id(row), (seen.get(id(row)) || 0) + 1)
  return fresh.concat(
    stored.filter((row) => {
      const key = id(row)
      if (!seen.get(key)) return true
      seen.set(key, seen.get(key) - 1)
      return false
    }),
  )
}

export async function loadTrades(key, previous) {
  const [buys, sells, openBuys, openSells] = await Promise.all(
    ['history/buys', 'history/sells', 'current/buys', 'current/sells'].map((path) =>
      paged('commerce/transactions/' + path, key),
    ),
  )
  return {
    buys: mergeHistory(buys, previous?.buys),
    sells: mergeHistory(sells, previous?.sells),
    openBuys,
    openSells,
    updated: Date.now(),
  }
}

export async function quoteBatch(ids) {
  if (!ids.length) return []
  const path = 'commerce/prices?ids=' + ids.join(',')
  try {
    return (await request(path)).data
  } catch (error) {
    if (!navigator.onLine) throw error
    await delay(3500)
    return (await request(path)).data
  }
}

// Fetch the currently tradable IDs each run. Publish a new market snapshot
// atomically, so a failed page never removes the rest of the catalog.
export async function refreshMarket(progress) {
  const ids = (await request('commerce/prices')).data
  const rows = []
  for (let i = 0; i < ids.length; i += 800) {
    const batch = []
    for (let j = i; j < i + 800 && j < ids.length; j += 200) {
      batch.push(quoteBatch(ids.slice(j, j + 200)))
    }
    const result = await Promise.all(batch)
    rows.push(...result.flat())
    progress(Math.round((rows.length * 100) / ids.length))
    if (i + 800 < ids.length) await delay(830)
  }
  if (rows.length < ids.length * 0.99) throw Error('Marktdaten unvollständig.')
  return rows
}

export async function missingItems(ids) {
  const missing = [...new Set(ids.filter((id) => id && !items.has(id) && !unnamed.has(id)))]
  const result = []
  for (let i = 0; i < missing.length; i += 200) {
    const { data } = await request('items?lang=de&ids=' + missing.slice(i, i + 200).join(','))
    for (const item of data) {
      item.description = item.description?.replace(/<[^>]*>/g, '')
      items.set(item.id, item)
      result.push(item)
    }
  }
  return result
}

export const day = 86400000
export function addSample(samples, rows, time) {
  const result = samples.filter((sample) => time - sample.time <= 8 * day)
  if (time - result.at(-1)?.time < day / 12) return result
  const points = new Uint32Array(rows.length * 3)
  rows.forEach(({ id, sells, buys }, i) => {
    points.set([id, sells.unit_price, buys.quantity], i * 3)
  })
  result.push({ time, points })
  return result
}

export function buildHistory(samples) {
  const history = new Map(
    Object.entries(window.initialHistory).map(([id, points]) => [Number(id), [...points]]),
  )
  for (const sample of samples) {
    const { time, points } = sample
    for (let i = 0; i < points.length; i += 3) {
      const id = points[i]
      if (!history.has(id)) history.set(id, [])
      if (time > (history.get(id).at(-1)?.[0] || 0))
        history.get(id).push([time, points[i + 1], points[i + 2]])
    }
  }
  return history
}
