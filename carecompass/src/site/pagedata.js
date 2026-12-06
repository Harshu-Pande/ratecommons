// Data for generated pages (/cost/...): set by the prerender on the server; in the browser read from the page's
// #page-data script, or fetched by the page from /cost-data/*.json when the visitor arrives by an in-site link.
const REG = new Map()
export const setPageData = (path, v) => REG.set(path, v)
export function getPageData(path) {
  if (REG.has(path)) return REG.get(path)
  if (typeof document !== 'undefined') {
    const el = document.getElementById('page-data')
    if (el) {
      try {
        const v = JSON.parse(el.textContent)
        if (v.path === path) { REG.set(path, v); return v }
      } catch { /* fall through to a fetch */ }
    }
  }
  return null
}
export const dataUrl = (path) => `/cost-data${path === '/cost' ? '/index' : path.slice('/cost'.length)}.json`

