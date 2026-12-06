import { Link, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { PageHero, CodeBlock, MCP_URL } from './ui'
import { TOOLS, PROMPTS } from './tools.js'
import NotFound from '../pages/NotFound'

const slug = (n) => n.replace(/_/g, '-')
const BY_SLUG = Object.fromEntries(TOOLS.map((t) => [slug(t.name), t]))
const LABEL = {
  code: 'Billing code', codes: 'Billing codes', state: 'State', zip_prefix: 'ZIP prefix', limit: 'Row limit', group_by: 'Group by',
  place: 'Setting', provider: 'Provider (name, NPI or tax ID)', providers: 'Providers', specialty: 'Specialty', city: 'City',
  hospital: 'Hospital', query: 'Search', sql: 'SQL',
}
const WHO = {
  'Look up prices': 'Patients, employers, journalists and researchers who want to see what insurers actually pay.',
  'Compare and benchmark': 'Practices, provider groups and analysts preparing for contract talks or market studies.',
  'Hospital prices': 'Anyone comparing a hospital\'s own price file with what insurers publish for it.',
  'Networks and plans': 'Employers, brokers and patients checking which networks a plan or provider is in.',
  Advanced: 'Developers and researchers who want direct access to the full tables.',
}

const exploreUrl = (t) => `/explore?${new URLSearchParams({ tool: t.name, ...t.ex, run: '1' })}`

function ToolPage({ t }) {
  const body = JSON.stringify(t.ex)
  const others = TOOLS.filter((x) => x.group === t.group && x.name !== t.name)
  return (
    <>
      <PageHero kicker={`Free tool · ${t.group}`} title={t.title} lead={t.blurb}>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to={exploreUrl(t)} className="btn-primary">Run the example <ArrowRight className="h-4 w-4" /></Link>
          <Link to={`/explore?tool=${t.name}`} className="btn-line">Open with my own inputs</Link>
        </div>
      </PageHero>
      <div className="wrap py-12">
        <article className="prose-site max-w-3xl">
          <h2>Who it's for</h2>
          <p>{WHO[t.group]}</p>
          {Object.keys(t.ex).length > 0 && (
            <>
              <h2>Example inputs</h2>
              <ul>{Object.entries(t.ex).map(([k, v]) => <li key={k}><b>{LABEL[k] || k}</b>: {k === 'sql' ? <code>{v.split('\n')[0]}…</code> : v}</li>)}</ul>
            </>
          )}
          <h2>Ask an AI assistant</h2>
          <p>Connect Claude, ChatGPT or any MCP client to <code>{MCP_URL}</code> (no key; <Link to="/ai">setup guide</Link>), then ask, for example:</p>
          <blockquote>{PROMPTS[t.name]}</blockquote>
          <p>The assistant calls the <code>{t.name}</code> tool and answers from the published data, with a link back to the source.</p>
          <h2>Call it from code</h2>
          <CodeBlock label="curl" code={`curl -s https://www.ratecommons.org/api/tool/${t.name} \\\n  -H 'content-type: application/json' \\\n  -d '${body.replace(/'/g, "'\\''")}'`} />
          <p>Free, no key, no sign-up. All tools and their inputs: <a href="/api/tools">/api/tools</a>. The full data is also downloadable as Parquet from the <Link to="/data">data page</Link>.</p>
          <h2>Reading the results</h2>
          <p>Rates are what insurers have agreed to pay, as published in their Transparency in Coverage files; they are not bills or out-of-pocket costs. A missing rate means no published rate, not out of network. See <Link to="/methodology">methods and limits</Link>.</p>
          {others.length > 0 && (
            <>
              <h2>Related tools</h2>
              <ul>{others.map((o) => <li key={o.name}><Link to={`/tools/${slug(o.name)}`}>{o.title}</Link>: {o.blurb}</li>)}</ul>
            </>
          )}
        </article>
      </div>
    </>
  )
}

function ToolsIndex() {
  const groups = [...new Set(TOOLS.map((t) => t.group))]
  return (
    <>
      <PageHero kicker="Free tools" title="Tools for health insurance price data."
        lead={`${TOOLS.length} free tools over the prices US insurers and hospitals publish. Use them in the browser, by API, or from an AI assistant. No account, no key, no tracking.`}>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/explore" className="btn-primary">Open the Explorer <ArrowRight className="h-4 w-4" /></Link>
          <Link to="/cost" className="btn-line">Cost guides by state</Link>
        </div>
      </PageHero>
      <div className="wrap py-12">
        <article className="prose-site max-w-3xl">
          {groups.map((g) => (
            <section key={g}>
              <h2>{g}</h2>
              <ul>{TOOLS.filter((t) => t.group === g).map((t) => <li key={t.name}><Link to={`/tools/${slug(t.name)}`}>{t.title}</Link>: {t.blurb}</li>)}</ul>
            </section>
          ))}
        </article>
      </div>
    </>
  )
}

export default function Tools() {
  const { name } = useParams()
  if (!name) return <ToolsIndex />
  const t = BY_SLUG[name]
  return t ? <ToolPage t={t} /> : <NotFound />
}
