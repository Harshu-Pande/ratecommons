// Per-state price statistics for the /cost pages, computed with the site's own priceAt() over the cleaned patient
// offers (shop/v2), so a /cost page and /care agree. Run by .github/workflows/cost-stats.yml, one runner per state group:
//   node scripts/state-stats.mjs MO,KS out/
// Writes out/<STATE>.json: { state, procs: { <proc id>: stats } } (see summarize()).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const { priceAt, PROCS } = await import(pathToFileURL(join(process.cwd(), 'dist-stats', 'stats-entry.js')).href)
const BASE = process.env.SHOP_BASE || 'https://huggingface.co/buckets/ratecommons/work/resolve/shop/v2'
const PAYERS = ['aetna', 'anthem', 'bcbs', 'cigna', 'uhc']
const [states, outDir = 'out'] = [process.argv[2]?.split(',').filter(Boolean) || [], process.argv[3]]
mkdirSync(outDir, { recursive: true })

// A file that still fails after the retries (Hugging Face rate-limits busy runners) is skipped and its service is
// marked incomplete, which keeps it out of the /cost pages (see passes() in src/site/cost.js)
let failed = []
async function get(path, tries = 8) {
  let last = ''
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${BASE}/${path}`)
      if (r.status === 404) return null
      if (r.ok) return await r.json()
      last = `HTTP ${r.status}`
    } catch (e) { last = String(e?.cause?.code || e) }
    await new Promise((s) => setTimeout(s, Math.min(60000, 1000 * 2 ** i)))
  }
  console.log(JSON.stringify({ skipped: path, error: last }))
  failed.push(path)
  return null
}

async function pool(items, n, fn) {
  const out = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]) }
  }))
  return out
}

const q = (xs, p) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const x = (s.length - 1) * p, lo = Math.floor(x), hi = Math.ceil(x)
  return Math.round((s[lo] + (s[hi] - s[lo]) * (x - lo)) * 100) / 100
}
const spread = (xs) => ({ n: xs.length, p10: q(xs, 0.1), p25: q(xs, 0.25), med: q(xs, 0.5), p75: q(xs, 0.75), p90: q(xs, 0.9) })

function tinsOf(r) {
  const m = r.complete || r.facility || r.flat || r.base || r.reading
  return m?.tins || []
}

function summarize(places, proc, st) {
  const by = Object.fromEntries(PAYERS.map((p) => [p, []]))
  const tins = new Set()
  const priced = new Set()
  let tried = 0, placeholder = 0
  const best = []
  const cities = {}
  for (const pl of places) {
    for (const payer of PAYERS) {
      if (!(pl.o || []).some((o) => o[0] === payer)) continue
      tried++
      const r = priceAt(pl, proc, { payer, product: null, patient: 'returning' })
      if (!r || !r.total || r.partial || !['c', 'l'].includes(r.badge)) { placeholder++; continue }
      by[payer].push(r.total)
      priced.add(pl.k)
      for (const t of tinsOf(r)) if (t) tins.add(t)
      const c = (cities[pl.c] ||= [])
      c.push(r.total)
      if (r.badge === 'c') best.push({ n: pl.n, c: pl.c, z: pl.z, kind: pl.kind, payer, total: Math.round(r.total) })
    }
  }
  const all = Object.values(by).flat()
  const payers = Object.fromEntries(Object.entries(by).filter(([, xs]) => xs.length).map(([p, xs]) => [p, spread(xs)]))
  // lowest confirmed price per place (one row per place), cheapest first
  const seen = new Set()
  const low = best.sort((a, b) => a.total - b.total).filter((b) => !seen.has(b.n + b.c) && seen.add(b.n + b.c)).slice(0, 8)
  const topCities = Object.entries(cities).filter(([c, xs]) => c && xs.length >= 5)
    .sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([c, xs]) => ({ city: c, n: xs.length, med: q(xs, 0.5) }))
  return {
    places: priced.size, tins: tins.size, payers, all: spread(all),
    placeholder: tried ? Math.round((placeholder / tried) * 1000) / 1000 : 1, low, cities: topCities,
  }
}

const idx = await get('meta/zip3.json')
if (!idx) throw new Error('meta/zip3.json unavailable')
for (const st of states) {
  const t0 = Date.now()
  const z3s = Object.entries(idx).filter(([, v]) => v[3].includes(st)).map(([z]) => z)
  const procs = {}
  for (const proc of PROCS) {
    failed = []
    const files = await pool(z3s, 16, (z) => get(`offers/${proc.id}/${z}-${st}.json`))
    const places = []
    for (const f of files) if (f) for (const p of f.places) { p.g = f.g || {}; places.push(p) }
    if (!places.length) continue
    procs[proc.id] = summarize(places, proc, st)
    if (failed.length) procs[proc.id].incomplete = failed.length
  }
  writeFileSync(join(outDir, `${st}.json`), JSON.stringify({ state: st, built: new Date().toISOString(), procs }))
  console.log(JSON.stringify({ state: st, zip3: z3s.length, procs: Object.keys(procs).length, seconds: Math.round((Date.now() - t0) / 1000) }))
}
