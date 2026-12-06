// Tell IndexNow search engines (Bing, Yandex, Seznam, Naver...; Bing feeds ChatGPT search) about every URL in the live
// sitemap, after a deploy that adds or changes pages:   node scripts/indexnow.mjs
// The key is public by design: it is the file public/<key>.txt, which proves we control the site.
import { readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = 'https://www.ratecommons.org'
const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const key = readdirSync(pub).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, -4)
if (!key) throw new Error('no IndexNow key file in public/')
const xml = await (await fetch(`${SITE}/sitemap.xml`)).text()
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
for (let i = 0; i < urls.length; i += 10000) {
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation: `${SITE}/${key}.txt`, urlList: urls.slice(i, i + 10000) }),
  })
  console.log(`IndexNow: ${Math.min(urls.length - i, 10000)} urls -> HTTP ${r.status} ${await r.text()}`)
}
