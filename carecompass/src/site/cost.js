// The /cost pages: what insurers have agreed to pay for a common service, by state. Built from per-state statistics
// (scripts/state-stats.mjs -> src/data/cost/<ST>.json, computed with the same priceAt() that /care uses) by
// scripts/prerender.mjs, which writes one static page per (service, state) that passes the data gate, plus a page per
// service and an index. The browser gets each page's data from the page itself (#page-data) or /cost-data/*.json.
import procedures from '../data/procedures.json'
import { SITE, BRAND } from './seo'

export const PAYER_NAME = { aetna: 'Aetna', anthem: 'Anthem', bcbs: 'Blue Cross Blue Shield', cigna: 'Cigna', uhc: 'UnitedHealthcare' }
export const PROC = Object.fromEntries(procedures.map((p) => [p.id, p]))

export const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}
export const stateSlug = (st) => STATES[st].toLowerCase().replace(/[^a-z]+/g, '-')

// The data gate: a page only exists where the numbers stand on enough independent evidence. Launch gate (2026-12-06):
// strict, about 1,200 pages, so a new domain is not judged on thin pages. Once Search Console shows most of them
// indexed (>85%), relax toward the floor from the audit: { places: 20, tins: 10, payers: 2, payerMin: 3, placeholder: 0.5 }.
export const GATE = { places: 100, tins: 50, payers: 3, payerMin: 5, placeholder: 0.3 }
export function passes(s) {
  if (!s || s.incomplete) return false
  const payers = Object.values(s.payers || {}).filter((p) => p.n >= GATE.payerMin).length
  return s.places >= GATE.places && s.tins >= GATE.tins && payers >= GATE.payers && s.placeholder < GATE.placeholder
}

// "Brain MRI" -> "brain MRI", "CMP blood test" stays; "a"/"an" by the first letter (every short name here follows it)
export const lc = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)
export const art = (s) => (/^[aeiou]/i.test(s) ? 'an' : 'a')
// in a sentence, "a therapy (60 min)" reads badly: services with a bracket in the short name use the full name
const phrase = (p) => (p.kind !== 'imaging' && p.short.includes('(') ? p.name : p.short)
export const aShort = (p) => `${art(phrase(p))} ${lc(phrase(p))}`
const IMAGING_NOTE = ' Hospital prices include a separate facility fee, so they run above this office rate.'

export const money = (x) => (x == null ? '—' : x >= 20 ? `$${Math.round(x).toLocaleString('en-US')}` : `$${x.toFixed(2)}`)
const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b)
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null
}

export { setPageData, getPageData, dataUrl } from './pagedata'

// Names that are a single clinician (not a facility or a company) are left out of the "lowest prices" lists
const PERSON = /\b(LCSW|LICSW|LPC|LPCC|LCPC|LMFT|LMHC|LMSW|MSW|MD|DO|PHD|PSYD|NP|FNP|PMHNP|APRN|PA-?C|DPT|PT|DC|RN|CRNP|LCMHC|LP|LCADC)\b/i
const FACILITY_PROC = (p) => p.kind === 'imaging' || p.cat === 'Lab'

function stateTitle(p, st) { return `${p.short} cost in ${STATES[st]}` }

function faq(qa) {
  return { '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }
}
function crumbs(items) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })) }
}

/** Everything the build needs: { [path]: { path, title, description, full, ld, data } } */
export function buildCost(byState, medicare, release) {
  const pages = {}
  const ok = {} // proc -> st -> stats
  for (const [st, f] of Object.entries(byState)) {
    if (!STATES[st]) continue
    for (const [pid, s] of Object.entries(f.procs || {})) {
      if (PROC[pid] && passes(s)) (ok[pid] ||= {})[st] = s
    }
  }
  const mcrFor = (p, st) => medicare?.pfs?.[st]?.[p.codes[0]] ?? null
  const procIds = procedures.map((p) => p.id).filter((id) => Object.keys(ok[id] || {}).length >= 3)

  for (const pid of procIds) {
    const p = PROC[pid]
    const states = Object.entries(ok[pid]).map(([st, s]) => ({ st, slug: stateSlug(st), name: STATES[st], med: s.all.med, places: s.places }))
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const { st, slug } of states) {
      const s = ok[pid][st]
      const mcr = mcrFor(p, st)
      const payers = Object.entries(s.payers).filter(([, x]) => x.n >= GATE.payerMin).sort((a, b) => a[1].med - b[1].med)
      const low = FACILITY_PROC(p) ? (s.low || []).filter((x) => !PERSON.test(x.n)).slice(0, 6) : []
      const others = procedures.filter((q) => q.id !== pid && ok[q.id]?.[st] && procIds.includes(q.id))
        .sort((a, b) => (b.cat === p.cat) - (a.cat === p.cat)).slice(0, 10)
        .map((q) => ({ id: q.id, short: q.short, med: ok[q.id][st].all.med }))
      const near = states.filter((x) => x.st !== st).sort((a, b) => b.places - a.places).slice(0, 12)
      const path = `/cost/${pid}/${slug}`
      const title = stateTitle(p, st)
      const code = p.codes[0]
      const description = `What insurers pay for ${aShort(p)} (code ${code}) at ${s.places.toLocaleString('en-US')} places in ${STATES[st]}: typically ${money(s.all.med)}, most between ${money(s.all.p25)} and ${money(s.all.p75)}. Compare ${payers.map(([k]) => PAYER_NAME[k]).join(', ')}${mcr ? ' and Medicare' : ''}.`
      const qa = [
        [`How much does ${aShort(p)} cost in ${STATES[st]} with insurance?`,
          `Across ${s.places.toLocaleString('en-US')} places in ${STATES[st]} with published prices, insurers' negotiated price for ${aShort(p)} (code ${code}) is typically ${money(s.all.med)}; half fall between ${money(s.all.p25)} and ${money(s.all.p75)}. That is the total the plan and patient pay together; your share depends on your deductible, coinsurance or copay.`],
        [`Which insurer pays the least for ${aShort(p)} in ${STATES[st]}?`,
          `In the published data, ${PAYER_NAME[payers[0][0]]} has the lowest typical price (${money(payers[0][1].med)}) and ${PAYER_NAME[payers[payers.length - 1][0]]} the highest (${money(payers[payers.length - 1][1].med)}). Prices vary more between places than between insurers, so compare the place too.`],
      ]
      if (mcr) qa.push([`How does that compare with Medicare in ${STATES[st]}?`,
        `Original Medicare's ${medicare.year} rate for code ${code} in ${STATES[st]} is ${money(mcr)} (physician fee schedule, office setting), so the typical commercial price is about ${Math.round((s.all.med / mcr) * 100)}% of Medicare.${p.kind === 'imaging' ? IMAGING_NOTE : ''}`])
      qa.push(['Where do these prices come from?',
        `From the machine-readable files that insurers must publish under the federal Transparency in Coverage rule${release ? ` (data as of ${release})` : ''}, matched to real places by ${BRAND}. They are contract prices, not bills; a missing price means no published price, not out of network.`])
      pages[path] = {
        path, title, full: `${title} (2026 insurer prices) | ${BRAND}`, description,
        ld: [crumbs([['Cost guides', '/cost'], [p.short, `/cost/${pid}`], [STATES[st], path]]), faq(qa)],
        data: { kind: 'state', proc: pid, st, stats: { ...s, low }, mcr, mcrYear: medicare?.year, payers: payers.map(([k, x]) => ({ payer: k, ...x })),
          others, near, qa, release },
      }
    }
    const nat = median(states.map((x) => x.med))
    const path = `/cost/${pid}`
    pages[path] = {
      path, title: `${p.short} cost by state`, full: `${p.short} cost by state (2026 insurer prices) | ${BRAND}`,
      description: `What insurers pay for ${aShort(p)} (code ${p.codes[0]}) in ${states.length} states, from their published price files: typical ${money(nat)} across states. Pick a state to compare insurers, cities and Medicare.`,
      ld: [crumbs([['Cost guides', '/cost'], [p.short, path]])],
      data: { kind: 'proc', proc: pid, states: states.map((x) => ({ ...x, mcr: mcrFor(p, x.st) })), nat, release },
    }
  }
  const index = procIds.map((pid) => {
    const p = PROC[pid]
    const meds = Object.values(ok[pid]).map((s) => s.all.med)
    return { id: pid, short: p.short, cat: p.cat, n: meds.length, med: median(meds) }
  })
  pages['/cost'] = {
    path: '/cost', title: 'What medical care costs, by state', full: `What medical care costs, by state: insurer prices for ${index.length} services | ${BRAND}`,
    description: `Typical negotiated prices for ${index.length} common services (scans, visits, therapy, labs and more) in every state with enough data, from the price files US insurers must publish. Free, no sign-up.`,
    ld: [crumbs([['Cost guides', '/cost']])],
    data: { kind: 'index', procs: index, release },
  }
  return pages
}
