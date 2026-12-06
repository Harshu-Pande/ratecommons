// Server entry for the build-time prerender (scripts/prerender.mjs): renders one route to HTML, waiting for lazy pages.
import { StrictMode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { StaticRouter } from 'react-router'
import App from './App'
export { setPageData } from './site/pagedata'
export { buildCost } from './site/cost'

export async function render(url) {
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter location={url}><App /></StaticRouter>
    </StrictMode>,
  )
  let html = ''
  for await (const chunk of prelude) html += chunk
  return html
}
