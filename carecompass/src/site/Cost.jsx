import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { PageHero } from './ui'
import { PROC, PAYER_NAME, STATES, GATE, aShort, money, getPageData, setPageData, dataUrl, stateSlug } from './cost'

const kindLabel = { hospital: 'Hospital', imaging: 'Imaging center', urgent: 'Urgent care', lab: 'Lab', clinic: 'Clinic' }
const tc = (s) => String(s || '').toLowerCase().replace(/(^|[\s\-/(&.,])([a-z])/g, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(Llc|Pc|Pllc|Pa|Lp|Inc|Mri|Ct|Us|Usa|Er|Ssm|Bjc|Hca)\b/g, (m) => m.toUpperCase())

/** The page's data: from the prerendered page, or fetched when the visitor arrives by a link inside the site. */
function usePageData() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, '') || '/'
  const [v, setV] = useState(() => getPageData(path))
  useEffect(() => {
    const have = getPageData(path)
    if (have) { setV(have); return undefined }
    let live = true
    setV(null)
    fetch(dataUrl(path)).then((r) => (r.ok ? r.json() : { missing: true })).catch(() => ({ missing: true })).then((x) => {
      if (!live) return
      if (!x.missing) setPageData(path, x)
      setV(x)
      window.dispatchEvent(new Event('rc-head'))
    })
    return () => { live = false }
  }, [path])
  return v
}

function Missing() {
  return (
    <PageHero kicker="Cost guides" title="We don't have enough data for this page yet."
      lead="A cost page only appears where enough places, groups and insurers publish prices. Try the price checker for your ZIP code instead.">
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/care" className="btn-primary">Check a price <ArrowRight className="h-4 w-4" /></Link>
        <Link to="/cost" className="btn-line">All cost guides</Link>
      </div>
    </PageHero>
  )
}

function Crumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="bg-canvas"><div className="wrap pt-6 text-sm text-ink-soft">
      {items.map(([name, to], i) => (
        <span key={to}>{i > 0 && <span className="mx-1.5">/</span>}{i < items.length - 1 ? <Link to={to} className="hover:text-ink">{name}</Link> : <span>{name}</span>}</span>
      ))}
    </div></nav>
  )
}

function Table({ head, rows, caption }) {
  return (
    <div className="my-5 overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-left text-[15px]">
        {caption && <caption className="mb-2 text-left text-sm text-ink-soft">{caption}</caption>}
        <thead><tr className="border-b border-line">{head.map((h, i) => <th key={i} scope="col" className={`py-2 pr-4 font-semibold ${i ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j} className="border-b border-line/60">{r.map((c, i) => <td key={i} className={`py-2 pr-4 ${i ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

const Source = ({ release }) => (
  <p className="mt-10 text-sm text-ink-soft">
    Source: insurers' Transparency in Coverage price files{release ? `, data as of ${release}` : ''}, matched to places by RateCommons with the same method as the <Link to="/care" className="underline">price checker</Link>. Prices are contract amounts (what the plan and patient pay together), not bills. Places count once per insurer.
    {' '}<Link to="/methodology" className="underline">Methods and limits</Link>.
  </p>
)

function StatePage({ d }) {
  const p = PROC[d.proc]
  const s = d.stats
  const name = STATES[d.st]
  const code = p.codes[0]
  return (
    <>
      <Crumbs items={[['Cost guides', '/cost'], [p.short, `/cost/${p.id}`], [name, '']]} />
      <PageHero kicker="Cost guide"
        title={`How much does ${aShort(p)} cost in ${name}?`}
        lead={`Typically ${money(s.all.med)} with insurance, from insurers' published prices at ${s.places.toLocaleString('en-US')} places in ${name}. Most fall between ${money(s.all.p25)} and ${money(s.all.p75)}.`}>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to={`/care/results?proc=${p.id}&payer=${d.payers[0].payer}`} className="btn-primary">Prices near my ZIP code <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/care/how-prices-work" className="btn-line">What I would pay</Link>
        </div>
      </PageHero>
      <div className="wrap py-12">
        <article className="prose-site max-w-3xl">
          <h2>By insurer</h2>
          <p>The price each insurer has agreed to pay for code {code} ({p.name}) in {name}. "Typical" is the middle price across places; the range covers the middle 80%.</p>
          <Table head={['Insurer', 'Places', 'Typical', 'Range (10th–90th)']}
            rows={d.payers.map((x) => [PAYER_NAME[x.payer], x.n.toLocaleString('en-US'), money(x.med), `${money(x.p10)} – ${money(x.p90)}`])} />
          {d.mcr && (
            <>
              <h2>Compared with Medicare</h2>
              <p>Original Medicare pays {money(d.mcr)} for code {code} in {name} ({d.mcrYear} physician fee schedule, office setting). The typical commercial price here is about <b>{Math.round((s.all.med / d.mcr) * 100)}% of Medicare</b>.{p.kind === 'imaging' ? ' Hospital prices include a separate facility fee, so they run above this office rate.' : ''}</p>
            </>
          )}
          {s.cities?.length > 1 && (
            <>
              <h2>By city</h2>
              <Table head={['City', 'Prices', 'Typical']} rows={s.cities.map((c) => [tc(c.city), c.n.toLocaleString('en-US'), money(c.med)])} />
            </>
          )}
          {s.low?.length > 0 && (
            <>
              <h2>Lowest confirmed prices we found</h2>
              <p>Places where a clinician billed this service to Medicare and the insurer's price is in a normal range. Confirm with the place before you go; prices change and our matching can be wrong.</p>
              <Table head={['Place', 'City', 'Insurer', 'Price']}
                rows={s.low.map((x) => [<>{tc(x.n)} <span className="text-ink-soft">· {kindLabel[x.kind] || 'Clinic'}</span></>, tc(x.c), PAYER_NAME[x.payer], money(x.total)])} />
            </>
          )}
          <h2>Common questions</h2>
          {d.qa.map(([q, a]) => (<div key={q}><h3>{q}</h3><p>{a}</p></div>))}
          {p.about && (<><h2>About this service</h2><p>{p.about}{p.time ? ` It usually takes ${p.time}.` : ''}</p></>)}
          {d.others?.length > 0 && (
            <>
              <h2>Other prices in {name}</h2>
              <ul>{d.others.map((o) => <li key={o.id}><Link to={`/cost/${o.id}/${stateSlug(d.st)}`}>{o.short}</Link>: typically {money(o.med)}</li>)}</ul>
            </>
          )}
          {d.near?.length > 0 && (
            <>
              <h2>{p.short} in other states</h2>
              <p>{d.near.map((x, i) => <span key={x.st}>{i > 0 && ' · '}<Link to={`/cost/${p.id}/${x.slug}`}>{x.name}</Link> {money(x.med)}</span>)}</p>
            </>
          )}
          <Source release={d.release} />
        </article>
      </div>
    </>
  )
}

function ProcPage({ d }) {
  const p = PROC[d.proc]
  return (
    <>
      <Crumbs items={[['Cost guides', '/cost'], [p.short, '']]} />
      <PageHero kicker="Cost guide" title={`${p.short}: what it costs in each state`}
        lead={`Insurers' published prices for code ${p.codes[0]} (${p.name}) in ${d.states.length} states. Across states, the typical price is ${money(d.nat)}.`}>
        <div className="mt-8"><Link to={`/care/results?proc=${p.id}`} className="btn-primary">Prices near my ZIP code <ArrowRight className="h-4 w-4" /></Link></div>
      </PageHero>
      <div className="wrap py-12">
        <article className="prose-site max-w-3xl">
          {p.about && <p>{p.about}{p.time ? ` It usually takes ${p.time}.` : ''}</p>}
          <Table head={['State', 'Places', 'Typical price', 'Medicare']}
            rows={d.states.map((x) => [<Link key={x.st} to={`/cost/${p.id}/${x.slug}`}>{x.name}</Link>, x.places.toLocaleString('en-US'), money(x.med), money(x.mcr)])} />
          <p className="text-sm text-ink-soft">{`States are listed when at least ${GATE.places} places, ${GATE.tins} provider groups and ${GATE.payers} insurers publish usable prices.`} Medicare is the state's physician fee schedule amount (office setting).</p>
          <Source release={d.release} />
        </article>
      </div>
    </>
  )
}

function IndexPage({ d }) {
  const cats = [...new Set(d.procs.map((x) => x.cat))]
  return (
    <>
      <PageHero kicker="Cost guides" title="What common care costs, state by state."
        lead={`Typical prices insurers have agreed to pay for ${d.procs.length} common services, from the price files they must publish by law. Pick a service, then a state, to compare insurers, cities and Medicare.`} />
      <div className="wrap py-12">
        <article className="prose-site max-w-3xl">
          {cats.map((c) => (
            <section key={c}>
              <h2>{c}</h2>
              <ul>{d.procs.filter((x) => x.cat === c).map((x) => <li key={x.id}><Link to={`/cost/${x.id}`}>{x.short}</Link>: typically {money(x.med)} across {x.n} states</li>)}</ul>
            </section>
          ))}
          <Source release={d.release} />
        </article>
      </div>
    </>
  )
}

export default function Cost() {
  const v = usePageData()
  if (!v) return <div className="wrap py-24 text-ink-soft">Loading…</div>
  if (v.missing || !v.data) return <Missing />
  const d = v.data
  if (d.kind === 'state') return <StatePage d={d} />
  if (d.kind === 'proc') return <ProcPage d={d} />
  return <IndexPage d={d} />
}
