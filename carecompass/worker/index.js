// Cloudflare Worker in front of www.ratecommons.org. Static pages (prerendered HTML, assets, robots.txt, sitemap.xml,
// llms.txt) come straight from Workers static assets and never run this script. This script runs only for:
//   - the data service and AI connector paths, which it passes through to the Hugging Face Space (the query engine);
//   - the bare domain ratecommons.org, which it sends to www (keeping the path), except connector/API calls, which a
//     301 would break (a POST turned into a GET), so those are passed through as on www;
//   - anything else that is not a file: the 404 page, with status 404.
const SPACE = 'https://harshu-pande-ratecommons-api.hf.space'
const PASS = [/^\/api\//, /^\/mcp\/?$/, /^\/mcp\//, /^\/gradio_api\//, /^\/data\/shop\//, /^\/\.well-known\//]

const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob: https://server.arcgisonline.com; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
}

async function pass(request, url) {
  const target = new URL(url.pathname + url.search, SPACE)
  const headers = new Headers(request.headers)
  headers.delete('host')
  // the Space must not see forwarded-host headers (its MCP server calls itself at its own root URL)
  for (const h of ['x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-for', 'cf-connecting-ip']) headers.delete(h)
  const init = { method: request.method, headers, redirect: 'manual' }
  if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body
  const res = await fetch(target, init)
  const out = new Response(res.body, res)
  out.headers.delete('link') // Hugging Face adds a canonical pointing at the Space page
  return out
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (PASS.some((re) => re.test(url.pathname))) return pass(request, url)
    if (url.hostname === 'ratecommons.org') {
      return Response.redirect(`https://www.ratecommons.org${url.pathname}${url.search}`, 301)
    }
    // not a file and not a service path: the site's 404 page
    const page = await env.ASSETS.fetch(new URL('/404.html', url))
    const res = new Response(page.body, { status: 404, headers: page.headers })
    for (const [k, v] of Object.entries(SECURITY)) res.headers.set(k, v)
    return res
  },
}
