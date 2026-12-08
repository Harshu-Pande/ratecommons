// Build step after `vite build` and the SSR build: writes a complete static HTML file for every public page, so search
// engines and AI crawlers that do not run JavaScript read the real page. Also writes sitemap.xml, llms.txt and 404.html.
// The browser then hydrates the same markup (src/main.jsx), so people see the same page with no flash.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const ssr = join(root, 'dist-ssr', 'entry-server.js')

const { render, setPageData, buildCost } = await import(pathToFileURL(ssr).href)
const seo = await import(pathToFileURL(join(root, 'src', 'site', 'seo.js')).href)
const { SITE, BRAND, TAGLINE, PAGES, NOT_FOUND, MCP, GITHUB, HF, fullTitle, jsonLd } = seo

const template = readFileSync(join(dist, 'index.html'), 'utf8')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function head(page, path) {
  const meta = page || NOT_FOUND
  const title = fullTitle(page)
  const url = page ? `${SITE}${path === '/' ? '/' : path}` : null
  const ld = jsonLd(page)
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}" />`,
    `<meta name="robots" content="${meta.noindex || !page ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />`,
    url ? `<link rel="canonical" href="${url}" />` : '',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    url ? `<meta property="og:url" content="${url}" />` : '',
    `<meta property="og:image" content="${SITE}/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="RateCommons: what US health insurers actually pay, open to everyone." />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${SITE}/og.png" />`,
    ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : '',
  ].filter(Boolean).join('\n    ')
}

function page(html, page, path, data) {
  let out = template
  // drop the template's generic head tags; ours replace them
  out = out.replace(/\s*<title>[\s\S]*?<\/title>/, '')
  out = out.replace(/\s*<meta name="description"[^>]*>/, '')
  out = out.replace(/\s*<meta property="og:[^"]+"[^>]*>/g, '')
  out = out.replace('</head>', `    ${head(page, path)}\n  </head>`)
  if (!out.includes('<div id="root"></div>')) throw new Error('index.html has no empty #root to fill')
  const embed = data ? `\n    <script id="page-data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : ''
  return out.replace('<div id="root"></div>', `<div id="root">${html}</div>${embed}`)
}

function fileFor(path) {
  if (path === '/') return join(dist, 'index.html')
  return join(dist, `${path.slice(1)}.html`) // served at /path (no trailing slash) by Cloudflare and the Space
}

const written = []
for (const path of Object.keys(PAGES)) {
  const html = await render(path)
  if (!html || html.length < 200) throw new Error(`prerender of ${path} came back empty`)
  const f = fileFor(path)
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, page(html, { path, ...PAGES[path] }, path))
  written.push(path)
}
// cost guides (/cost/...): generated from src/data/cost/<ST>.json (scripts/state-stats.mjs via the cost-stats workflow)
const costDir = join(root, 'src', 'data', 'cost')
const costPaths = []
if (existsSync(costDir)) {
  const byState = {}
  for (const f of readdirSync(costDir)) if (/^[A-Z]{2}\.json$/.test(f)) byState[f.slice(0, 2)] = JSON.parse(readFileSync(join(costDir, f), 'utf8'))
  const rd = (f) => (existsSync(join(costDir, f)) ? JSON.parse(readFileSync(join(costDir, f), 'utf8')) : null)
  const pages = buildCost(byState, rd('medicare.json'), rd('release.json')?.release)
  for (const [path, pg] of Object.entries(pages)) {
    setPageData(path, pg)
    const html = await render(path)
    if (!html || html.length < 200) throw new Error(`prerender of ${path} came back empty`)
    const f = fileFor(path)
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, page(html, pg, path, pg))
    const jf = join(dist, `cost-data${path === '/cost' ? '/index' : path.slice(5)}.json`)
    mkdirSync(dirname(jf), { recursive: true })
    writeFileSync(jf, JSON.stringify(pg))
    costPaths.push(path)
  }
}

// 404 page (served with status 404 by the Worker and the Space)
// marked so the browser renders it fresh: under /cost the client router shows its own "no data" page, not this markup
writeFileSync(join(dist, '404.html'), page(await render('/this-page-does-not-exist'), null, null).replace('<div id="root">', '<div id="root" data-nf="1">'))

// sitemap: indexable pages only
const today = new Date().toISOString().slice(0, 10)
const urls = written.filter((p) => !PAGES[p].noindex).map((p) =>
  `  <url><loc>${SITE}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod></url>`)
  .concat(costPaths.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`))
writeFileSync(join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`)

// llms.txt: a short map of the site for AI agents (https://llmstxt.org)
const line = (p) => `- [${PAGES[p].title}](${SITE}${p === '/' ? '/' : p}): ${PAGES[p].description}`
const llms = `# ${BRAND}

> ${TAGLINE} RateCommons parses the machine-readable files that US health insurers must publish under the federal Transparency in Coverage rule, plus hospital price files, and makes them free to search, download and query. No account, no API key, no tracking.

Coverage: Cigna, Aetna, Anthem, Blue Cross Blue Shield companies and UnitedHealthcare negotiated rates, about 3,200 hospital price files, and Medicare benchmarks. Negotiated rates are contract rates insurers publish; they are not a patient's bill or out-of-pocket cost. A missing rate means "no published rate", not "out of network". Licensed CPT descriptor text is not included; code numbers are.

## Use it from an AI assistant
- MCP server (streamable HTTP, no key): ${MCP}
- JSON API: POST ${SITE}/api/tool/<name>; tool list and schemas at ${SITE}/api/tools
- Setup guide: ${SITE}/ai

## Pages
${['/', '/care', '/explore', '/ai', '/data', '/coverage', '/methodology', '/for/providers', '/for/employers', '/for/researchers', '/for/developers', '/care/your-rights', '/care/how-prices-work', '/privacy', '/about'].filter((p) => PAGES[p]).map(line).join('\n')}

## Cost guides
${costPaths.length ? `- [What medical care costs, by state](${SITE}/cost): typical insurer-negotiated prices for common services in each state with enough data (${costPaths.length - 1} pages), with insurer, city and Medicare comparisons.` : ''}

## Data and code
- Datasets (Parquet, CC BY 4.0): ${HF}
- Source code (Apache-2.0): ${GITHUB}
- Cite as: RateCommons, ${SITE}, with the release month you used.
`
writeFileSync(join(dist, 'llms.txt'), llms)

if (!existsSync(join(dist, 'robots.txt'))) throw new Error('public/robots.txt missing from the build')
console.log(`prerendered ${written.length} pages + ${costPaths.length} cost pages + 404.html, sitemap (${urls.length} urls), llms.txt`)
