// One table of every public page: its title, description and structured data. The build (scripts/prerender.mjs)
// writes these into each page's static HTML, the sitemap and llms.txt; usePageTitle keeps them in step in the browser.
export const SITE = 'https://www.ratecommons.org'
export const BRAND = 'RateCommons'
export const TAGLINE = 'Free, open data on what US health insurers and hospitals actually pay.'
export const LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
export const GITHUB = 'https://github.com/Harshu-Pande/ratecommons'
export const HF = 'https://huggingface.co/ratecommons'
export const MCP = `${SITE}/mcp`
import { TOOLS } from './tools.js'

const ORG = {
  '@type': 'Organization',
  '@id': `${SITE}/#org`,
  name: BRAND,
  url: SITE,
  logo: `${SITE}/favicon.svg`,
  description: TAGLINE,
  sameAs: [GITHUB, HF],
  publishingPrinciples: `${SITE}/methodology`,
}

const PAYERS = [
  ['cigna', 'Cigna'], ['aetna', 'Aetna'], ['anthem', 'Anthem'], ['bcbs', 'Blue Cross Blue Shield companies'],
  ['uhc', 'UnitedHealthcare'],
]

function dataset(slug, name, description) {
  return {
    '@type': 'Dataset',
    name,
    description,
    url: `${SITE}/data`,
    sameAs: `https://huggingface.co/datasets/ratecommons/${slug}`,
    license: LICENSE,
    isAccessibleForFree: true,
    creator: { '@id': `${SITE}/#org` },
    publisher: { '@id': `${SITE}/#org` },
    spatialCoverage: 'United States',
    temporalCoverage: '2026-10/..',
    keywords: ['Transparency in Coverage', 'negotiated rates', 'health insurance prices', 'price transparency', 'Parquet'],
    measurementTechnique: 'Parsed and deduplicated from the machine-readable files insurers publish under the federal Transparency in Coverage rule (45 CFR 147.212); raw values kept beside normalized ones',
    distribution: [{
      '@type': 'DataDownload',
      encodingFormat: 'application/vnd.apache.parquet',
      contentUrl: `https://huggingface.co/datasets/ratecommons/${slug}`,
    }],
  }
}

const app = (name, url, description) => ({
  '@type': 'WebApplication',
  name,
  url,
  description,
  applicationCategory: 'HealthApplication',
  operatingSystem: 'Any (web browser)',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  publisher: { '@id': `${SITE}/#org` },
})

// path -> { title (without the brand suffix), description, h (optional heading for llms.txt), ld (extra JSON-LD) }
export const PAGES = {
  '/': {
    title: 'Free health insurance negotiated rates and prices',
    full: 'RateCommons: free health insurance negotiated rates and prices',
    description: 'What US health insurers actually pay doctors and hospitals, free for everyone. Check a price, compare negotiated rates, download the data or ask your AI.',
    ld: [ORG, {
      '@type': 'WebSite', '@id': `${SITE}/#site`, name: BRAND, url: SITE, description: TAGLINE,
      publisher: { '@id': `${SITE}/#org` }, inLanguage: 'en-US',
    }],
  },
  '/care': {
    title: 'Check a price for your care',
    description: 'Compare what your insurance plan pays for an MRI, CT scan, office visit or test near you. Free and private: nothing you enter leaves your device.',
    ld: [app('RateCommons price checker', `${SITE}/care`, 'Compare negotiated prices for common care by ZIP code and insurance plan.')],
  },
  '/care/results': {
    title: 'Prices near you',
    description: 'Negotiated prices for your care at places near you, by insurance plan, with an estimate of what you would pay after your deductible and coinsurance.',
    noindex: true,
  },
  '/care/choose-a-plan': {
    title: 'Choosing the right health plan',
    description: 'A plain-English guide to picking a health plan: premiums, deductibles, coinsurance, networks and how to compare plans for the care you expect to need.',
  },
  '/care/your-rights': {
    title: 'Your rights as a patient: price protections',
    description: 'Federal protections every patient should know: good faith estimates, the No Surprises Act, price transparency rules and how to dispute a bill.',
  },
  '/care/resources': {
    title: 'Help paying for medical care',
    description: 'Tools that lower what you pay for care: hospital financial assistance, cash prices, payment plans, community health centers and prescription savings.',
  },
  '/care/how-prices-work': {
    title: 'How patient prices work',
    description: 'Why the same scan or visit costs different amounts: negotiated rates, facility and professional fees, deductibles and coinsurance, explained simply.',
  },
  '/explore': {
    title: 'Explore negotiated rates by code, insurer and provider',
    description: 'Look up negotiated rates by billing code, state, insurer, network or provider, compare them with Medicare, and download the results. Free, no account.',
    ld: [app('RateCommons Explorer', `${SITE}/explore`, 'Fifteen tools over insurer and hospital price data: rate lookups, market distributions, provider benchmarks, Medicare comparisons and SQL.')],
  },
  '/for/providers': {
    title: 'For providers and hospitals: benchmark your rates',
    description: 'Benchmark your negotiated rates against your market and Medicare, code by code and insurer by insurer, before your next contract negotiation. Free.',
  },
  '/for/employers': {
    title: 'For employers: see the rates behind your plan',
    description: 'Self-funded employers and benefits teams: find your plan’s networks, compare what they pay for common care, and rank high-value providers. Free.',
  },
  '/for/researchers': {
    title: 'For researchers: free negotiated-rate data in Parquet',
    description: 'Download billions of deduplicated US insurer negotiated rates as Parquet, query them with DuckDB, and cite a fixed monthly release. Methods are open.',
  },
  '/for/developers': {
    title: 'For developers: free health price API and MCP server',
    description: 'A free JSON API and Model Context Protocol server over US insurer and hospital prices. Fifteen tools, plain HTTPS, no key and no sign-up.',
  },
  '/ai': {
    title: 'Ask your AI about health prices (free MCP server)',
    description: 'Connect Claude, ChatGPT or any MCP client to RateCommons in one step and ask about negotiated rates, Medicare comparisons and hospital prices in plain English.',
  },
  '/data': {
    title: 'Free Transparency in Coverage data download (Parquet)',
    description: 'Download every in-network rate from Cigna, Aetna, Anthem, Blue Cross Blue Shield and UnitedHealthcare, plus hospital price files, as free Parquet.',
    ld: [
      { '@type': 'DataCatalog', name: 'RateCommons open health price data', url: `${SITE}/data`, publisher: { '@id': `${SITE}/#org` }, license: LICENSE },
      ...PAYERS.map(([slug, name]) => dataset(slug, `RateCommons: ${name} in-network negotiated rates`,
        `Every in-network negotiated rate ${name} published under the federal Transparency in Coverage rule, parsed, deduplicated across files and stored as Parquet with provider (TIN/NPI), network and source-file provenance.`)),
      dataset('hospitals', 'RateCommons: US hospital price files',
        'Standard charges published by about 3,200 US hospitals under the Hospital Price Transparency rule (45 CFR Part 180), normalized to Parquet: gross, cash and payer-specific negotiated charges by code.'),
    ],
  },
  '/coverage': {
    title: 'Data coverage: insurers, networks and freshness',
    description: 'Which insurers, networks, codes and hospitals RateCommons covers today, when each was last refreshed, and what is still missing.',
  },
  '/methodology': {
    title: 'Methodology: how insurer price files become prices',
    description: 'How RateCommons parses insurer and hospital price files, what a negotiated rate means, how we compare with Medicare, and the known limits.',
  },
  '/privacy': {
    title: 'Privacy: nothing you enter is collected',
    description: 'RateCommons collects no personal data. Price checks run on your own device, there are no accounts, ads, trackers or third-party scripts.',
  },
  '/about': {
    title: 'About RateCommons',
    description: 'RateCommons is a free, independent project started in St. Louis that turns the price files insurers must publish into tools anyone can use.',
  },
}

// meta descriptions stay within the ~160 characters search engines show: cut at a sentence end, else at a word
export function clip(d, n = 160) {
  if (d.length <= n) return d
  const cut = d.slice(0, n - 1)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '))
  return end > 80 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

// one page per data tool (src/site/Tools.jsx), and the list
PAGES['/tools'] = {
  title: 'Free tools for health insurance price data',
  description: `${TOOLS.length} free tools for insurer and hospital price data: negotiated rates, provider comparisons, Medicare benchmarks, hospital files and SQL.`,
  ld: [app('RateCommons tools', `${SITE}/tools`, 'Free tools for US health insurer and hospital price transparency data.')],
}
for (const t of TOOLS) {
  PAGES[`/tools/${t.name.replace(/_/g, '-')}`] = {
    title: `${t.title}: free health price tool`,
    description: clip(`${t.blurb} Free, no account: in the browser, by API or from an AI assistant.`),
    ld: [app(t.title, `${SITE}/tools/${t.name.replace(/_/g, '-')}`, t.blurb)],
  }
}

export const NOT_FOUND = {
  title: 'Page not found',
  description: 'This page does not exist on RateCommons. Check a price for your care, explore negotiated rates or download the data instead.',
  noindex: true,
}

export function pageFor(pathname) {
  const p = (pathname || '/').replace(/\/+$/, '') || '/'
  return PAGES[p] ? { path: p, ...PAGES[p] } : null
}

export function fullTitle(page) {
  if (!page) return `${NOT_FOUND.title} | ${BRAND}`
  return page.full || `${page.title} | ${BRAND}`
}

export function jsonLd(page) {
  if (!page?.ld?.length) return null
  return { '@context': 'https://schema.org', '@graph': page.ld }
}
