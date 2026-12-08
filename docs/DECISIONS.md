# Decisions and lessons

The design doc is the blueprint; this file records where reality changed it.
Newest first. One entry per lesson: what we saw, what we changed.

## 2026-12-08: why ChatGPT says "URL is not accessible via this tool"
- ChatGPT's browser refused every ratecommons.org URL (even robots.txt) while GitHub worked. Cloudflare AI Crawl Control
  (dashboard > AI Crawl Control > Security/Metrics) showed all real OpenAI requests (ChatGPT-User, OAI-SearchBot, GPTBot)
  allowed and answered 200/301. The 7 "unsuccessful ChatGPT-User" requests were a scanner using that name to probe for
  /.env, /.git/HEAD, backup.sql.gz (all 404). So nothing on our side blocks OpenAI; ChatGPT only opens URLs already in
  its own search index, and OAI-SearchBot had visited 4 times. Fix = time + indexing signals, not server changes.
- Bing had the homepage indexed but had read the sitemap on 12/6 (17 URLs). 97 key URLs submitted by hand (daily quota
  100) and IndexNow re-pinged with all 1,327.
- Added og:image (/og.png, 1200x630), twitter summary_large_image, /favicon.ico, apple-touch-icon; meta descriptions are
  clipped to 160 characters (seo.js clip(); Bing flagged the homepage's 167).
- Glama already lists the server (copied from the MCP Registry). Smithery no longer takes self-submissions. Claude's
  connector directory needs Harshu signed in to claude.ai in the browser; ChatGPT's needs OpenAI identity verification.

## 2026-12-06 (night): cost guides, tool pages, Bing, IndexNow, MCP Registry
- /cost pages: one static page per (service, state) plus a page per service and an index, prerendered from
  carecompass/src/data/cost/<ST>.json. Those files come from the cost-stats workflow (scripts/state-stats.mjs), which runs
  the site's own priceAt() over the cleaned shop/v2 offers, so a /cost page and /care always agree. Refresh after a
  `sites clean`: dispatch cost-stats, download its "cost-stats" artifact into src/data/cost/, commit, then
  `node scripts/indexnow.mjs`. 1,291 pages on 2026-12-06.
- Launch gate (src/site/cost.js GATE): >=100 places, >=50 tax IDs, >=3 insurers with >=5 places each, <30% placeholder
  prices. Deliberately stricter than the audit's floor (20/10/2/50%), which would give ~2,350 pages; a new domain should
  not be judged on thin pages. Relax step by step once Search Console shows >85% of /cost indexed.
- Hugging Face rate-limits busy runners: a stats job that fetches thousands of files must back off up to a minute and,
  if a file still fails, mark that service `incomplete` (kept off the site) instead of failing the state.
- Each page's data is embedded as <script id="page-data"> outside #root for hydration; in-site navigation fetches
  /cost-data/*.json. 404.html is marked data-nf so it renders fresh instead of hydrating against another route.
- Names of single clinicians (credential suffixes) are never listed in "lowest prices"; that list appears only for
  imaging and labs.
- /tools/<tool> pages (src/site/tools.js is now the one tool list for Explorer, AI page and seo.js).
- Bing Webmaster Tools: imported from Search Console (Harshu's Google sign-in), sitemap submitted. IndexNow key file
  public/<32 hex>.txt; first ping returned 403 SiteVerificationNotCompleted, a retry hours later returned 200.
- MCP Registry: published org.ratecommons/ratecommons 1.0.0 (server.json at the repo root) by DNS auth: TXT record
  `v=MCPv1; k=ed25519; p=...` on ratecommons.org, then POST /v0/auth/dns and /v0/publish from a short Python script (the
  mcp-publisher binary was not run here). The private key was deleted afterwards; to publish a new version, make a new
  key, replace that TXT record, and repeat.

## 2026-12-06: www cutover to the Cloudflare Worker is done; how to roll back
- www.ratecommons.org is a custom domain of the Worker "ratecommons" (Cloudflare account dashboard, Workers & Pages).
  The old DNS-only `CNAME www → harshu-pande-ratecommons-api.hf.space` was deleted to attach it.
  Rollback: remove the Worker's custom domain, re-add that CNAME (DNS only); the Space still has www as its custom domain.
- The apex ratecommons.org stays an A record with Cloudflare's redirect rule to www. A GET redirects fine, but a POST to
  ratecommons.org/mcp is redirected too, and MCP clients do not follow it: always give out https://www.ratecommons.org/mcp.
- Workers Builds: leave the dashboard build command empty (wrangler.jsonc's build.command runs the build) and the watch
  paths at carecompass/* and wrangler.jsonc. A root "npm run build" made the builder pip-install the Python project and fail.
- Saving a Space variable rebuilds the Space by itself; no separate factory rebuild is needed to release RC_CODE_REF.
- Google Search Console: domain property ratecommons.org (TXT record in Cloudflare DNS), sitemap submitted 2026-12-06.
- Open: Cloudflare injects its analytics beacon (static.cloudflareinsights.com) and our CSP blocks it; turn the zone's
  Web Analytics / RUM injection off rather than allowing it, since the site promises no tracking.

## 2026-12-05 (late): search engines could not index the site; www moves to a Cloudflare Worker with prerendered pages
- Nobody found RateCommons in Google or AI answers. Live checks: every response from www.ratecommons.org (HF Space
  custom domain) carried `Link: <https://huggingface.co/spaces/Harshu-Pande/ratecommons-api>; rel="canonical"`, which
  HF adds after the app responds (also on custom domains; no override). /robots.txt, /sitemap.xml and /llms.txt returned
  the SPA index.html (200), unknown paths returned 200 (soft 404), raw HTML was a 1.2 KB empty React shell (AI crawlers do
  not run JavaScript), one meta description on every page, no JSON-LD.
- A Cloudflare Transform Rule cannot strip that header: www is a DNS-only CNAME to hf.space (no cf-ray), so its traffic
  never passes through Cloudflare. Lesson: check `cf-ray` before planning any Cloudflare rule for a host.
- Fix: the Worker `ratecommons` (wrangler.jsonc at the repo root, Workers Builds on push) serves the site from static
  assets and passes /api/*, /mcp, /gradio_api/*, /data/shop/*, /.well-known/* to harshu-pande-ratecommons-api.hf.space
  (dropping HF's Link header). Static asset requests are free and unmetered; only proxied calls and 404s run the script.
  The bare domain also goes to the Worker, so a POST to ratecommons.org/mcp is proxied instead of 301-ed (it had been
  broken again: the 2026-11-13 apex Worker was gone).
- Prerender: `npm run build` = vite build + SSR build of src/entry-server.jsx + scripts/prerender.mjs, which renders every
  route in src/site/seo.js with react-dom/static (waits for lazy pages) into dist/<path>.html with its own title,
  description, canonical, robots and JSON-LD; plus 404.html, sitemap.xml, llms.txt. main.jsx hydrates. No browser in
  the build, so it runs on Workers Builds and in the Space's Docker build alike. cloud/server/main.py serves the same
  layout (path.html, real 404s, legacy 301s) for when the Space serves the site.
- Data: the 2026-11-25 `shop all` wrote shop/v1 only (no `prefix=shop/v2`, no `sites clean`), so /care stayed on the
  2026-11-10 release. A full `sites clean` (all states + META) re-run on 2026-12-05. Lesson: after a shop rebuild, run
  `sites clean` and check shop/v2/meta/version.json changed.

## 2026-11-13: hospital files in the MCP/API; ratecommons.org/mcp broke behind the www redirect
- MCP clients saved with `https://ratecommons.org/mcp` failed after the move to Cloudflare: the apex answers 301 to
  www, and a 301 turns the POST into a GET. Fix: a Cloudflare Worker on `ratecommons.org/*` proxies /mcp, /api/*,
  /.well-known/* to www and 301s the rest (the apex redirect rule must go: redirect rules run before Workers).
- Hospital serving pack (`hospack.py`, hospitals.yml `pack`): 3,219 files -> 895M payer/plan rate rows (CPT, HCPCS,
  MS-DRG, APR-DRG, APC; duplicate items collapsed) in 4,096 files by md5(code)[:3] (12.8 GB, max 15 MB), plus
  per-hospital gross/cash charges, hospitals.parquet (3,155 hospitals, 2,452 with a CCN) and codes.parquet (299k
  codes). Map 30 min on 48 runners, reduce 20 min on 32. Payer text -> carrier + program (commercial, Medicare
  Advantage, Medicaid, Medicare, Tricare, VA, workers' comp, self-pay) by regex; percent-of-charges rows get a dollar
  estimate from the item's gross charge.
- Lessons: `gh run cancel` on a queued run did not stop it; both runs wrote the same part names, so the reduce mixed
  them. `pack` now starts by deleting the previous parts. CSV report jsons keep the header under `header` (626 files
  had no name/state until read from there); free-text addresses need state+ZIP and state-name patterns.
- Licensing: hospital descriptions are often CPT short descriptors. The serving pack and the server withhold text
  for CPT-shaped codes, revenue codes and APR-DRG (same rule as licensing.py). The dataset ratecommons/hospitals
  (published 2026-11-10) still carries the descriptions as published; re-publishing it redacted is open.
- Tools: hospital_prices, hospital_market, search_hospitals, hospital_vs_insurer; hospital rows in code_info,
  data_status and run_sql (rc_hospitals, rc_hospital_rates, rc_hospital_charges); MCP initialize returns routing
  instructions (hospital files for facility/cash/MA/Medicaid prices, insurer files for professional rates).
  hospital_vs_insurer prices the insurer's percent-of-charges rows with the hospital's own gross charge: Barnes-Jewish
  70553, Aetna 61.4% x $4,629 = $2,842 vs the hospital file's $2,361 median (0.83).

## 2026-11-24: a part whose waves were dropped after the merge counts as done (the pipeline stood still 2 weeks)
- After the UHC merge, clean() dropped UHC's reduced output (dropped.json), parts included. The chain then found
  `uhc 2026-10 part=1 1-12` not done (no part folder) and dispatched it; merge_inputs refused (dropped.json), the run
  failed three times, and the orchestrator stopped every payer from 2026-11-10 16:53 UTC, with BCBS waves 6-8
  (BSCA, BCBS AZ) mapped and waiting. Nobody looked for two weeks (sessions paused).
- part_done now also holds when every wave of the part's range is in dropped.json. Lesson: anything clean() deletes
  must still read as done to the chain, or the chain redoes it; a stop "until someone looks" needs someone looking,
  so the pipeline session's check-ins must not lapse while work is queued.

## 2026-11-10: UHC 2026-10 merged; undated file names take the plan's month; BSCA and BCBS AZ start
- `reduce uhc 2026-10 all merge` (30 min from 7 parts) published 6,159 files, 2.59B rate facts, 78 GB. Against the
  plan: 6,763 files - 603 withdrawn (409) - 1 lost: `Oxford_eviCore_in-network-rates.json` has no date in its name,
  so `release_of` filed it under the month it was mapped in (2026-11) and it left the release. `plan()` now gives
  undated names the plan's most common month. UHC joins DROP_REDUCED: its parts go once the merge is published.
- Storage decision (c) starts: Blue Shield of California and BCBS Arizona as bcbs waves 5-8 (48 shards, 34-81,
  release=2026-10; their files are now dated November), first wave from a map request, the rest by the orchestrator
  from the stored plan; then the bcbs re-merge. At ~2 waves per 4 h it should finish well inside November.

## 2026-11-10 (night): hospital files nationally; they, not insurer files, carry most facility fees
- hospitals.yml parsed 3,227 of 3,516 discovered files (JSON v2/v3, tall and wide CSV, zips; BOM and cp1252 handled;
  191 URLs 404, 31 are HTML pages, ~80 parse errors). Files attach to hospitals by type_2_npi -> NPPES address -> site
  CCN (2,273 files), else by EIN, else by the street addresses in the file header (+192 files): 2,242 hospitals,
  459k facility-fee rows for the catalog codes. Files whose NPIs span more than three hospitals are not attached.
- Triangulation, imaging codes (70450, 70553, 74177, 71046, 76700, 72148), hospital file (EIN in file name) vs the
  insurer file's institutional rows for the same TIN and code:
  - UHC: 205 of 6,604 hospital x code pairs (3%) have any institutional rate in UHC's file (UHC pays hospitals by
    category, and only part 1 of UHC is loaded); of 199 dollar pairs, 37% agree within 3%, 58% within 15%.
  - Aetna: 1,711 of 6,513 (26%) present, 1,462 of them percent of charges; of 834 dollar pairs, 11% within 3%, 24% within 15%.
  - Cigna: 1,082 of 5,690 (19%) present; of 1,074 dollar pairs, 27% within 3%, 53% within 15%.
  So insurer files give a usable facility fee for a small minority of hospital x code pairs, and where both exist
  they often disagree (the hospital's figure is one plan's median; the insurer's is all products together). Rules:
  hospital-file fees fill gaps; a claims-backed hospital figure (median allowed with a count) hides an insurer row
  more than 25% off; insurer percent-of-charges rows become dollars with the hospital's own gross charge.

## 2026-11-09 (evening): patient places must be real care sites; hospital price files supply facility fees
- Audit (project doc `claude/ratecommons-patient-data-audit-2026-11-09.md`): 73-90% of imaging places in six metros had no
  evidence of a scanner; 6-10 of the 10 cheapest head-CT/MRI results were teleradiologists' homes, dental, palliative-care
  or hearing offices. Cause: places were NPPES addresses of a group's clinicians, and radiologists could bill "global".
  Only 5-8% of Missouri TINs with a 70450 rate have any clinician who billed 70450 to Medicare.
- `sites.py` builds a national registry (shop/sites/): a site needs an organizational source (POS hospital file, iQIES
  ASC/FQHC/RHC/rehab, Medicare enrollment supplier types such as IDTF/ASC/lab/clinic, a patient-care organization NPI,
  or a DAC group location with 2+ clinicians). Lone clinician addresses are never sites; places whose only
  organizations are hospice, home health, dialysis, nursing homes, pharmacies, DME or transport are not sites; VA is out.
  Spellings of one address merge on house number + first street word + ZIP.
- Equipment services need evidence at the site: Medicare technical-component claims (non-facility, allowed > 1.5x the
  26 amount) by an NPI working there, counted only at sites in the ZIP Medicare lists for that NPI (otherwise a
  radiologist's other addresses inherit the scanner); POS hospital service flags; OPPS imaging APC volume; acute
  hospitals are "likely" for CT/X-ray/US. Nationally: CT 8,665 sites, MRI 8,093, mammography 6,258.
- `shop-clean` rewrites shop/v1 offers to shop/v2 onto sites (sites.yml). A "global" professional rate paid only in
  facility settings is the physician's fee, so it becomes role "pro". St. Louis head CT: 165 places -> 21, all
  hospitals or imaging centers.
- Second pass: an imaging rate at a site also needs Medicare billing of the code family by that group's clinicians
  there (or be the hospital's own institutional contract). Without it St. Louis UHC head CT still listed Temple Faculty
  Practice Plan (PA) and Pro Physicians Clinic (TX) fee schedules at SSM and West County addresses. Military, VA and IHS
  clinics are dropped (Luke AFB's 56th Medical Group was in a random sample of CT sites).
- Spot check, 12 random non-hospital CT sites nationally: 11 are real CT providers on the web (Focus MedCare Baytown,
  JFK Advanced Medical Imaging Old Bridge, Northwest Imaging Shreveport, MercyOne Indianola Imaging, ...); the miss was
  the military clinic. A larger, automated precision check is still to do.
- Hospital files: cms-hpt.txt crawl seeded from DoltHub's 2023 list and Wikidata found 4,242 locations / 3,516 files
  on 1,200 domains (about 70% of hospitals). BJC/SSM publish JSON v3, Mercy a 4 GB tall CSV in a zip. Files carry
  Medicare Advantage and (Mercy) Medicaid plans and, since 2026, claim counts. A St. Louis pilot (src/ticdata/data/
  hospital_fees.json) adds the hospital's facility fee when the insurer's file has no dollar amount; the app labels it.
  Name matching of locations to CCNs is unreliable across states ("Texas Health" matched "Texas County"): attach by
  the file's type_2_npi -> NPPES address -> site instead.

## 2026-11-09: the query engine leaves Vercel functions; same queries cost 2-4x less CPU
- Vercel Hobby paused-risk: Fluid Active CPU 4h 28m of 4h in the rolling 30 days, all on `ratecommons-cloud`; Nov 7
  alone was 2h 24m from ~380 requests. A Hobby pause covers every project on the team, the window is rolling, and
  Hobby gets one manual unblock. Nov 7 keeps the window over 4 h until ~Dec 7, so Vercel functions cannot carry queries.
- Root causes, measured (local, CPU seconds): Aetna 99214 MO distribution 42 of the 45-49 CPU-s of an all-payer
  question, because 2 GB memory forced 9 slices that each re-read and re-hashed all 5.7M national price rows; cold
  instances loaded all five payers' metadata (3-5 CPU-s, 26 s on Vercel) and the website calls data_status on load;
  run_sql with rc_rates(..., 'US') runs up to 255 joins.
- Fixes (answers byte-identical on 99214 MO all, 70553 MO all, Aetna 99213 TX): price filters pushed below the
  provider expansion (`price_where`), price rows hashed once into a table when slicing, (network set, product) numbering
  precomputed per payer, payers loaded only when asked about. 99214 MO all: 49 -> 24 CPU-s at Vercel sizes, 11 CPU-s
  unsliced; 70553: 17 -> 5; Aetna 99213 TX: 67 -> 19.
- Serving: one persistent server (cloud/server/, Hugging Face Docker Space, PRO) with a 30 GB cache, 9 GB DuckDB
  memory, queries in worker threads (3 at a time), a result cache, warm metadata at start, and GET /api/status
  (CDN-cacheable). Vercel keeps the static site and plain rewrites, which cost no function CPU.
- Live 2026-11-09 15:15 CT: Space `Harshu-Pande/ratecommons-api` (https://harshu-pande-ratecommons-api.hf.space,
  HF PRO, CPU Basic 2 vCPU / 16 GB / 50 GB). Docker Spaces need PRO, so it is under Harshu's account, not the org. It
  builds this repo at the Space variable `RC_CODE_REF` (cloud/server/space.Dockerfile; to release: set the variable to
  the commit, then Factory rebuild). It also serves the whole website, so ratecommons.org can point at it if Vercel
  pauses the team.
- Vercel project route "API and MCP to the query server" (first rule on `ratecommons-cloud`) rewrites /api/tool*,
  /api/tools, /api/health, /api/status, /mcp and /gradio_api/mcp/ to the Space for every host: the cloud function gets
  no requests. The website itself is still the carecompass deployment (its builds have failed since Nov 3; production
  is e5b3dfb). Warm-cache timings on the Space: 99214/99215/70551 MO all payers 4-12 s; a repeat is 0.25 s.

## 2026-11-05: helpers get work from a board file, not from messages
- Harshu wants to change a helper's work daily (UHC files one day, Molina or the website the next) without asking the
  helper, and without spending the helper's Claude usage on coordination. So a helper's fork runs one scheduled
  workflow (`worker`, every 15 min, no AI) that reads `workers/<user>.yml` on main and starts each new item once.
  Compute items run `workers/kinds/<kind>.sh` on the fork's runners; AI items run Claude Code in the fork on the
  helper's subscription (claude-code-action with CLAUDE_CODE_OAUTH_TOKEN, Sonnet, --max-turns, ai_per_day cap).
- Every run checks out Harshu's main, so forks never need syncing (a fork's GITHUB_TOKEN cannot push workflow
  changes anyway). Run names are item ids, so the fork's own run list is the only state; removing an item cancels
  its compute. AI results leave as a patch artifact, reviewed and landed by Harshu's sessions: helpers need no push
  rights, and nothing of theirs reaches main unreviewed.
- Public repositories pay no Actions minutes; a second account adds concurrent runners (20 free, 40 with Pro).

## 2026-11-03 (evening): patient tool build slices every large join by provider group
- With the group slices in the offers step and the clinician step, Michigan and Oklahoma build (Michigan now shows
  Blue Cross in Detroit, Ann Arbor and Grand Rapids). Florida and California still filled the 88 GB disk one step
  earlier, where provider sets meet their groups (`psg`): Aetna's pli join before DISTINCT. That step now runs in
  hash slices of the group too (`RC_SHOP_PSG_ROWS`, 40M join rows each), with a salted second hash for the offers
  slices inside it. Rule: any shop step that multiplies provider sets by groups runs in group slices.
- Slicing alone was too slow: California's Aetna step re-read the provider parquet once per slice (547 slices,
  5.5 h, cut off). The build now reads those tables once into DuckDB and uses fewer, larger slices (300M join rows
  for provider-set pairs, 20M rows for offers) and logs each phase's seconds: California Aetna took 12 min for the
  pairs and 81 min for offers (2,083 slices); the whole state 2.4 h. Every state now builds (NY, TX and FL ran
  on the slower version, 2.5 to 3.9 h each).
- The BCBS serve pack with every Blue company's main network (643M facts) ran out of time twice: first at 300
  minutes, then at GitHub's 6-hour maximum even after the rate step was sliced by code (prefilter alone 2.2 h).
  North Carolina's (11.9 GB) and Michigan's (6.3 GB) main families are three quarters of the other companies'
  size, so "other" families are now capped at 2 GB (10 GB budget): 18 more Blue companies get every code; North
  Carolina and Michigan need a pack of their own (multi-pack support, or a bigger machine).
- The cap barely shrank the pack (639M facts; North Carolina and Michigan fell back to smaller families), so the
  size is mostly breadth (239 main network ids), not those two files. With the rate step sliced, the pack then
  filled the disk twice in the provider steps (848M provider-set rows, 1.07B group-NPI rows). Fixes: pg_npi is
  written one state at a time, and the pack deletes each temporary source fact file once its rates are written.
  The pack then built in 1 h 41 min (804M rate rows; disk peaked under 116 GB). Note: ubuntu-latest runners here
  have no second disk; /mnt is on the same 145 GB disk, so RC_DUCK_TEMP=/mnt/duck changes nothing there.
- **Mistake, caught after release:** the rate slices were cut by `hash(code_id)`, and one billing code can carry
  several code_ids (descriptions), so a code landed in several rate files. The cloud pack wrote one file per code
  per part and moved each part's file over the last: BCBS 99213 kept 4,195 of its rows, and codes.parquet listed
  the code four times. Fixes: serving slices by `hash(billing_code_type, billing_code)`; the cloud pack merges a
  code's file when it already exists and sums index rows per file. Rule: any change to how rate files are split
  must keep a billing code whole, and a cloud pack is checked by comparing code_rows with the serving pack's
  rate_rows and opening one common code before it is called done.

## 2026-11-03: UHC part 1 is in the apps; main networks for every Blue company and every Anthem state; the patient tool had been failing most states
- **Serving packs from a merged part.** `serve uhc:part-1` packs `reduced/2026-10/uhc/part-1` from the work bucket
  (prefilter streams it like a release): the 62 common codes for all 864 networks, every code for 20 main networks
  (the largest file of each of the 20 products posted most often; employer files are near-copies). 806M facts kept;
  cloud pack 13 GB, 19,520 codes. The cloud meta carries `source`, and data_status / the website mark the payer as
  partial ("through part-1"). Repeat per part as the pipeline merges them.
- **UHC products are network families.** UMR posts one file per employer plan; with a product per file, one price in
  hundreds of files became hundreds of rows and the 1.7 GB app function ran out of memory. Products are now the family
  named in the file (Choice Plus, Options PPO, Select Plus, ..., or "employer direct-contract networks (UMR)");
  labels stay per file and `network=` still finds an employer plan. Display only, never identity.
- **Main networks.** BCBS: RC_BCBS_MAIN_PLANS gains `other:1`, the largest home family of each Blue company that
  posts its own files (company from the file address), capped at 13 GB per family and 45 GB in total; EyeMed is left
  out. Anthem: the largest own network of each of its 15 states (was 5 overall, one a BlueCard file), same size.
- **The patient tool's 'shop all' failed 26-29 states on every run since 2026-10-29** (CA, TX, FL, NY, MI, NC, IL,
  ...: DuckDB spilled ~90 GB in the offers step once Aetna's every-code pack made 96M catalog rate rows), and those
  states kept older offer files, which is why Michigan never showed BCBS. The run itself reported success. Offers are
  now built from distinct (provider set, price, product-set id) rows, joined to groups in hash slices of the group.
  Rule: a shop run must fail when a state fails, and its per-state errors must be read, not just its conclusion.
- The website's coverage table said "common services only" for payers whose main networks have every code; it now
  shows both (data_status `main_networks`, `common_codes`, `partial`).

## 2026-11-10: UHC's October release closes without 603 files UHC withdrew (409 Conflict)
- From 2026-11-10 ~07:40 UTC every download of the remaining October files (shards 996-1002, wave 84) answers
  "409 Conflict" from mrfstorage.uhc.com within a second; November has replaced them. Map runs of those shards failed
  fast and each run's next step dispatched them again, every ~15 min.
- The 603 files (of 787 in those shards; 8.9% of the plan's 6,763) are listed in ops/unavailable.txt as withdrawn, so
  the shards count as mapped; wave 84 reduces the 184 files that were fetched. Shards 1003-1023 of the plan hold no
  files, so waves 85-86 are dropped and part 7 covers waves 73-84. The October release therefore has ~6,160 files;
  the 603 are missing (no published rate), not guessed. They are November's to collect, in a November release.
- Lesson: a monthly payer's release must be mapped within its month; at ~1.5 h per wave UHC needed ~6 days and
  ran into the next month's rotation on the last wave.

## 2026-11-04: the multi-block step of a fact slice is cut by its fan-out (UHC wave 22 out of memory)
- UHC wave 22's reduce lost 11 of 16 fact parts to DuckDB "Out of Memory" (6.5 GB) twice, on normal runners. Its facts
  repeat across blocks (part 3: 706M fact rows, 31M facts, 31.15M of them in several of 3,488 blocks over 72
  networks), and `CREATE TABLE multi AS SELECT DISTINCT fact_id, net ... JOIN bnet` fans every fact row out to its
  block's networks; DISTINCT over BLOB keys does not spill. Slices were sized by input rows only (15M).
- Each slice now measures nets per block (from bnet) and runs the multi step in sub-slices of about RC_MULTI_PAIRS
  (30M) joined rows, by `(hash(fact_id) // k) % m`; each fact still lands in one sub-slice. Tested: sub-slices give
  the same facts and network sets. Wave 22's facts were re-run fresh (a re-run of failed jobs uses the old commit).

## 2026-11-04: a failed reduce dispatches the orchestrator itself (workflow_run does not fire for bot-started runs)
- The `workflow_run` trigger added earlier today never fired: GitHub creates no workflow_run for runs started with
  the workflows' own token (every orchestrator-dispatched run), and the schedule fired only every 5-8 h for days.
- reduce.yml's `after-failure` job (needs: reduce, if: failure()) dispatches orchestrate.yml with `after_run`; that
  pass waits (up to 10 min) for the failed run to end, then re-runs its failed jobs. Successes already chain through
  the `next` jobs, so every reduce end now leads to an orchestrator pass.

## 2026-11-04: the orchestrator also runs when a map or reduce run ends (`workflow_run`), not only on cron
- GitHub's cron fired the orchestrator at 02:13 UTC and then not once until after 11:40, even after the schedule was
  tightened to every 15 minutes; UHC waves 19 and 20 each sat ~2 h failed, waiting for their automatic re-run.
- orchestrate.yml now also triggers on `workflow_run` (map, reduce; completed): every run's end, success or failure,
  starts one orchestrator pass, and a failed run is complete by then, so `rerun-failed-jobs` works. Cron stays as a
  backstop; the concurrency group keeps passes one at a time.

## 2026-11-03: a map chunk Hugging Face cannot serve is deleted and re-mapped (UHC shard 206 chunk 02)
- The per-file retries showed every failure of UHC wave 18 was one chunk: `map/2026-10/uhc/shard-206-02/rate_fact/*`
  (one UMR file, 12.6 GB) fails "CAS ... error decoding response body" on every try, from runners and from a Claude
  session alike, while its metas.json reads. The earlier note calling it transient was wrong.
- `BAD_CHUNKS` lists such chunks; clean() deletes the chunk and its shard's status file once, so the shard counts as
  unmapped and start_maps re-maps it (a resumed run parses only that chunk's file, into a new chunk number).
  Re-uploading the same bytes in place was rejected: storage deduplicates content and could relink the broken data.
- While a wave's shards are re-mapped the orchestrator does not re-run the wave's failed reduce jobs (they would read
  the wave without the chunk); the chain reduces it again once the shard is back. `ticdata reduce --wave` itself now
  refuses a wave that is not ready, because a re-run of failed jobs skips the args job's check.

## 2026-11-03: bucket downloads fall back to one file at a time (UHC wave 18, CAS "error decoding response body")
- UHC wave 18's reduce lost fact parts 1, 3, 5, 7, 9, 13 (attempt 1) and 1, 3, 5, 9, 13 (attempt 2) to
  `download_bucket_files` raising "File reconstruction error: CAS Client Error: Format error: I/O error: error decoding
  response body" on normal runners; part 7 passing on attempt 2 shows it is transient, but each fact part fetches
  ~39 GB in 200-file batches and four quick retries (45 s in all) were not enough.
- `_fetch` now tries a batch three times, then fetches its files one at a time, each with six tries and backoff up to
  5 minutes (and a fresh OIDC token), so one broken transfer costs one file. Wave 18's facts were re-run as a fresh
  run (a re-run of failed jobs would use the old commit).

## 2026-11-03: ratecommons.org is one public website; the patient tool lives at /care
- The whole site (home, /care patient tool, /explore, /ai, /data, /coverage, /methodology, /privacy, /about, /for/*)
  is the Vite app in `carecompass/` (Vercel project `carecompass`). The CareCompass name is retired; it is all RateCommons.
- Domains could not be moved between Vercel projects from here, so ratecommons.org stays on `ratecommons-cloud` and a
  project route rewrites every path except `api/tool*`, `api/health`, `mcp`, `gradio_api` to
  carecompass-health.vercel.app. The site's own vercel.json proxies `/api/tool*`, `/api/tools`, `/mcp` back to the cloud
  app, so both hosts serve the same thing. Slow tools (provider_rates about 3 min) still finish through both proxies.
- Old addresses: care.ratecommons.org/.me -> ratecommons.org/care/<path> (308, query kept); ratecommons-cloud.vercel.app
  non-API pages -> ratecommons.org. Old patient paths (/results, /your-rights, ...) redirect inside the app.
- Privacy is enforced by construction: fonts and the OCR engine (tesseract worker, core, eng traineddata copied to
  public/ocr at build) are self-hosted; patient price files come through `/data/shop/*` -> `api/shopdata.js`, which
  streams from the HF bucket (15 MB files pass; CDN-cached a day), so the browser contacts only our host. The map is
  opt-in (Esri tiles). CSP `connect-src 'self'`. Verified with Playwright: only ratecommons.org is contacted until the
  map is shown, and a card scan runs fully on-device.
- The carecompass project's Git auto-deploys had stopped (no deploy since 10-28) and a plain redeploy built from the repo
  root and failed (`vite: command not found`). Deploying with `rootDirectory: carecompass` fixed it; if a push to main
  does not deploy, redeploy with that setting.
- Wording: we say "we never receive your health information", not "HIPAA protected" (we are not a covered entity);
  the privacy page explains why.

## 2026-11-03: a failed reduce is re-run up to twice (small runners hit about one UHC job per wave)
- Wave 14 lost a fact part to a lost runner and wave 17 one to a small runner (`/dev/mapper/cow-root`, 32 GB free,
  "No space left"); each was fixed by the orchestrator's automatic re-run. With ~31 jobs per wave, a single re-run
  landing on a small runner again would stop UHC every ~16 waves; two re-runs (run_attempt < 3) make that rare.

## 2026-11-02: Custom domains: ratecommons.org is the main address; Namecheap's "HTTPS ON" breaks Vercel
- ratecommons.org (Explorer, MCP at /mcp) and care.ratecommons.org (CareCompass) are live on Vercel; www.ratecommons.org
  redirects to the apex. ratecommons.me, www.ratecommons.me and care.ratecommons.me 308-redirect to the .org addresses,
  path kept, through Vercel project routes (no code change). The old vercel.app addresses still work.
- DNS lives at Namecheap: A `@` 216.198.79.1, CNAME `www` cname.vercel-dns.com, CNAME `care` the project-specific
  vercel-dns-017.com target from `get_domain_config`.
- Namecheap's per-record "HTTPS ON" switch puts Namecheap's own CDN proxy in front (the apex resolved to a CloudFront IP,
  not Vercel's), and its phone-width "Add Host Record" pop-up always asks for that proxy and fails with "An unknown
  error occurred". Every record must have HTTPS off; add records from the desktop-width table row, not the pop-up.
- Vercel issued certificates 5 to 15 minutes after each record went live.

## 2026-11-02: Blue plans' own files are named by their publisher's address, not by file name
- In the first pack with the 28 Blue companies, 3,216 of BCBS's 4,183 networks (Florida Blue, BCBS NC, Michigan,
  Excellus, Premera, Wellmark, Capital, Horizon, Highmark-hosted plans, Independence, ...) carried names with no Blue
  plan code, so the labeler returned "bcbs" and product mode merged them all into one product called "bcbs".
- Product mode now also reads source_file.url; `_rc.BLUE_HOSTS` maps publisher hosts to companies (Highmark's
  mrfdata.hmhs.com by plan-code folder), and Excellus's one-file-per-employer-group names group by plan family.
  4,183 networks -> 763 products. Packs now carry each product's label (network.parquet `product`, cloud meta
  `networks[].product`), so the app and CareCompass use it instead of relabelling from file names alone.
- Labels are display text only; identity stays TIN + NPIs and network_id.

## 2026-11-02: BCBS with 28 more Blue companies is served; three app-lane lessons
- The BCBS serve pack (4,183 networks grouped into 391 products, 122 main networks, 312M rate rows, 1.03B pg_npi rows,
  17.8 GB) built after pg_state was split into 8 hash slices; its cloud pack built without further changes.
- Some BCBS main networks publish no employer plan names, so `len(plan_names)` is NULL and formatting it crashed
  every BCBS `lookup_rates` call. Main-network labels now coalesce to 0 and drop the plan count when it is 0.
- `gh workflow run` fails from Claude sessions (GraphQL is blocked); dispatch through REST:
  `gh api -X POST repos/Harshu-Pande/ratecommons/actions/workflows/<wf>.yml/dispatches -f ref=main -f 'inputs[request]=...'`.
- Pushing app code does not release it: the Vercel project `ratecommons-cloud` is not git-connected. Set `RC_CODE_REF`
  to the commit and redeploy. The Vercel connector can lose its grant to team `atticusfinch`; `authorize_team_access`
  gives a one-time consent link the user approves.

## 2026-11-02: a payer's map runs use one stored plan for the whole release (UHC posted November mid-release)
- UHC posted its November files on 2026-11-01. Map runs planned from the live index each time, so the run started
  after wave 13 planned November files: they went to map/2026-11/uhc (release from the file names), shard numbers
  meant different files, and the orchestrator, waiting for October shards, dispatched again (waves 14-15, November).
- A runner probe (`ticdata probe-plan`) showed the October files are still served (200, 9-15 GB each), and every
  1,024-shard UHC plan stored since 2026-10-27 is identical. `MAP_PLANS` pins UHC to the 2026-10-30 plan (map.yml
  `plan` dispatch input), so October finishes as one release; November is a later release from its own plan.
- `STRAY_MAPS` lists map output to delete that no waves.txt release uses (uhc 2026-11), cleaned by clean().
- UHC's download endpoint answers a `Range: bytes=0-0` request with the whole file: a probe without `stream=True`
  read 15 GB files into memory and took two runners down.

## 2026-11-02: storage decision applied: merged payers drop their waves, UHC merges in parts, list tables shrink
- (a) `DROP_REDUCED = {"aetna", "anthem"}`: once a payer's merge is published (merge_done with its file count),
  `clean()` writes `reduced/<release>/<payer>/dropped.json` (files per wave, read back before anything goes) and
  deletes the payer's reduced waves (~0.54 TB). wave_done and merge_done read the counts from it; a merge of such a
  payer refuses to run (its waves must be reduced again first). BCBS keeps its waves: more Blues merge into it.
- (b) `uhc 2026-10 part=P a-b` (waves.txt, after wave b) merges reduced waves a-b into `reduced/.../part-P` in wave
  format: facts keep their set keys; network sets keep keys and flag the ones the part merged (`merged`), which a
  later merge uses as keys but does not publish. Any merge reads a complete part (every table + waves.json) in place
  of its waves and ignores incomplete parts, so a wave is never read twice (XOR keys would cancel); clean() then
  deletes the waves a complete part holds. Tested: parts (also a part of parts) + waves merge to exactly the one-shot
  merge's facts and network sets. Seven UHC parts of ~12 waves. Open risk: UHC's final merge reads all seven parts per
  fact job (~75 GB at Aetna's dedup ratio), close to a runner's 104 GB; it needs batched fact download like
  `_fetch_split_facts` before then.
- (c) Blue Shield of California and BCBS Arizona wait for the UHC merge (comment in waves.txt).
- Found on the way: streamed writers (`dedup_stream`, `concat_parquet`) wrote one row group per 500-row batch without
  dictionary pages; Aetna's merged provider_set is 481.5 GB for 137.6 GB of wave inputs. `RowGroupWriter` gathers 50k
  rows (or 256 MB) per row group, dictionary + zstd 6: one 1.1 GB Aetna part rewrites to 0.445 GB (444 MB RSS).
  Published Aetna (481 GB) and BCBS (175 GB) provider sets keep the old encoding until re-merged or re-encoded.

## 2026-11-02: a failed reduce is re-run once by the orchestrator; GitHub Pro maps two UHC waves at a time
- UHC wave 12's reduce (run 41139945672, 2026-10-30) lost fact parts 4, 5 and 10 to "No space left on device" in
  `_fetch_split_facts`. Their runners were a smaller kind (`/dev/mapper/cow-root`, 72 GB, 32 GB free) where every
  other job had the usual 145 GB root with 104 GB free. The orchestrator stops after a failed reduce, so UHC stood
  still from Friday night to Monday.
- The orchestrator now re-runs a failed reduce run's failed jobs once (`rerun-failed-jobs`, run_attempt 1 only); a
  second failure still stops it for a person. Wave 12's three jobs were re-run by hand on 2026-11-02.
- GitHub Pro raised the job limit from 20 to 40. A UHC wave maps in ~3.5 h and reduces in ~1.75 h, so mapping was
  the bottleneck: each orchestrator map run now takes the next two waves (MAP_WAVES_PER_RUN, 24 shards) with map
  max-parallel 24, and reduce max-parallel is 14; 2 slots stay free for orchestrate and the app lane.

## 2026-10-30: wave reduces split provider_set across 8 jobs; the code table is reduced with pyarrow
- Blue batch 1's wave 4 reduce (shards 28-33) failed in two dims jobs. `dims-code`: DuckDB ran out of 6.5 GB on
  BCBS Michigan's code rows (their bundle text is 9.7 GB decoded). `dims-provider_set`: the runner was lost after an
  hour; the wave's provider sets are 100 GB compressed (single map files up to 24.7 GB: BCN HMO, North Carolina),
  and one job's sliced copy could not fit in 104 GB of disk.
- `code` joins the streamed tables: downloaded and hash-sliced in batches (`FETCH_SPLIT`), first row per code_id with
  pyarrow, concatenated to one `code.parquet` (layout unchanged) and redacted as before. Wave reduces now split
  provider_set into 8 share jobs as merges do (`dims-provider_set.Nof8`, `reduce_dims(share=)`); a small wave pays
  seven extra short jobs. Only the failed wave's dims were re-run (`bcbs 2026-10 dims wave=4 28-33`).

## 2026-10-30: code text is redacted and gathered in streamed batches (BCBS Michigan bundles)
- Blue batch 1's shard 29 (BCBS Michigan Blue Care Network HMO, three 6.3 GB files) lost its runner twice, each time
  just after the Rust parser finished the first file (21.5 GB of JSON, parser peak 6.6 GB). Reproduced locally:
  that file's `code` table is 977k rows whose `bundle` text is 9.7 GB in memory (234 MB compressed, one row group).
  `redact_code_file` read it whole and turned it into Python rows (11.5 GB before the copy); the chunk upload then
  read every file's private `code_text` whole again.
- `redact_code_file` now streams 2,000-row batches to a new file and replaces the old one (peak 371 MB on that table,
  176 s), and the chunk's `code_text` is gathered with `concat_parquet` (streamed, `file_key` added as a constant).
  Lesson: a table that is small on disk can be huge decoded; anything reading a whole map output table must stream.

## 2026-10-30: files a publisher withdrew are listed by hand in ops/unavailable.txt, not skipped automatically
- Blue batch 1's resumed shard 33 parsed everything but 40 files, all refused by the publisher: CareFirst's own
  `690_048` files answer 403 to runners and to us (its index still lists them), Arkansas BCBS removed its September
  blobs (404; its index answered empty on 2026-10-30), and Horizon's index lists two 2022 files its hub does not have.
- A shard with failed files stays unmapped (status file), so the wave would wait forever. Skipping 4xx downloads
  automatically was rejected: a UHC 403 can be an expired signed link that a re-plan fixes, and a silent skip there
  would lose data. Instead `ops/unavailable.txt` lists `<payer> <file name>  # reason`, added only after checking the
  URL by hand; `wave-ready` and the orchestrator ignore those names when they are a shard's only failures. Retry the
  listed files in a later batch when the site recovers, then remove their lines.

## 2026-10-30: shards resume, stop before the job limit, and can be balanced by file count
- Blue batch 1's last shard got 3,251 files of 5.8 GB (Excellus' 2,556 small `.json.zip` files among them): the plan
  balances bytes, but each file costs ~7 s (download, Python parser for zip). It parsed 2,675 in 5 hours and was
  heading for the 350-minute job limit, after which a plain re-run would have started from zero.
- `run_shard` now resumes: files already in this shard's uploaded chunks (their metas.json) are skipped and new chunks
  are numbered after the existing ones. A time budget (`TIC_SHARD_BUDGET_MIN`, 320) stops starting files before the
  job limit; unstarted files go in the status file as failed, so the shard stays unmapped until a re-run finishes it.
- `plan --file-mb N` (map-request word `perfile=N`) adds a per-file cost when balancing. Opt-in: a re-plan of a payer
  must keep the shard contents of plans already mapped (UHC's 1,024 shards).
- map-request words after the 4th are now `key=value` in any order, and `plan=<path in the ops dataset>` reuses a stored
  plan as is, so retrying shards of a `match=` plan keeps exactly the files they had.

## 2026-10-29: BCBS IL/TX and Anthem get every code for main networks; wide lists split per state
- BCBS main networks: every TN home family + the 3 largest IL (PPO, Blue Options, TraditionalBlue) and TX (Blue
  Choice PPO, Blue Essentials, ParPlan) home families (RC_BCBS_MAIN_PLANS). Pack: 309M rate rows, 644M set -> list
  links, 17 GB; 22,821 codes in the app. Two OOM fixes: group states from distinct (group, state) pairs (serving.py);
  the per-group display summary as its own step with 2 threads per state (cloudpack.py).
- Anthem: every code for its 5 largest families (29,340 codes). Its lists are wide (Indiana: 2,731 lists of >5,000
  groups hold 2/3 of the rows), so states over 2M list -> group rows are split: narrow lists per code bucket
  (plipg/<t>/<b>.parquet) + one file per wide list (biglist/<pli>.parquet, index biglists.parquet). The app fetches
  only the lists a question uses (Indiana 99213: 3.5 s; it failed before on a 706 MB file).
- market_distribution falls back to every place of service when no office-setting rate is published (Anthem prices
  27447 only for facility places of service).

## 2026-10-29: the reduce chain blocks per payer; a merge is redone when its waves hold more files
- A wave waiting for its shards used to stop the whole chain: BCBS wave 4 (other Blue companies, added after the BCBS
  merge) would have stalled every UHC wave, or waited behind 86 of them at the end of waves.txt. Now a payer waiting
  for shards, or a merge waiting for its waves, only skips that payer's later lines.
- `merge_done` also compares the release's files (rows of source_file.parquet) with the files of its waves (each wave's
  metas.json), so the added wave re-merges BCBS; Aetna 6,229/6,229, Anthem 1,002/1,002, BCBS 1,911/1,911 today.
  AUTO_PACK then rebuilds serve -> cloud -> shop after that newer merge. bcbs joins `STATUS_REQUIRED`.

## 2026-10-29: the other Blue companies' own networks: where they are, and how little is new
- Research (index host, reachability, distinct own files and gzip size of the fully insured indexes, measured from a Claude
  session on 2026-10-29; self-funded employer indexes repeat the same networks):

  | Company (BLUE_OWN key) | Index host / kind | New files | GB |
  | --- | --- | --- | --- |
  | Blue Shield of California (bsca) | HealthSparq `latest_metadata.json` | 939 | 1,520 |
  | BCBS Arizona (bcbsaz) | HealthSparq | 508 | 1,219 |
  | Blue Cross NC (bcbsnc) | `mrfmftprod.bcbsnc.com/.../non-aso/<date>_..._index.json` (dated) | 10 | 38.5 |
  | BCBS Michigan (bcbsm) | Sapphire hub `tocs/<YYYYMM>/<YYYY-MM-01>_<slug>_index.json` | 10 | 18.4 |
  | Horizon NJ (horizon) | Sapphire hub | 52 | 12.3 |
  | Florida Blue (floridablue) | CloudFront TOCs (static) | 16 | 6.7 |
  | BCBS MN (bcbsmn) | `mktg.bluecrossmn.com/mrf/<year>/<month>-01_..._index.json` | 342 | 4.0 |
  | BCBS Louisiana (bcbsla) | Sapphire hub | 16 | 3.7 |
  | Premera (premera) | HealthSparq | 41 | 3.6 |
  | Excellus (excellus) | HealthSparq (TOCs only; files are `.json.zip`) | 2,562 | 2.3 |
  | BCBS OK/NM/MT (bcbsok, bcbsnm, bcbsmt) | HCSC landing pages, Azure blob TOCs | 18 | 1.3 |
  | Blue KC, IBX (QCC/KHPE/IAC), BCBS ND, WY, CareFirst, Highmark PA/BSPA/DE/WV/WNY/NENY, AL, AR, Wellmark, Capital, NE | Sapphire / GCS monthly / Highmark hub / scrape / HealthSparq | ~800 | ~4 |
  | BCBS Mississippi (bcbsms) | static TOC | 0 | 0 |

- Highmark's hub (`mrfdata.hmhs.com`, a static page whose script builds `files/<code>/<st>/inbound/local/<YYYY-MM>-01_
  <name>_index.json`) also lists NE, AZ, ID, FL, MN, LA and IBC NA under `363/pa`: Highmark-administered alliance products,
  not those companies' networks; left out. HealthSparq looked session-only in its web app (API "User object was not found
  in the session"), but its public egress `<insurer>-egress.nophi.kyruushsq.com/prd/mrf/<INSURER>/<BRAND>/
  latest_metadata.json` (the path Aetna's discovery uses) answers for all seven Blues there; no sign-in needed.
- A Blue company's BlueCard files (`<YYYY-MM>_<plan>_<prefix>_in-network-rates`) are its own networks as the other Blues see
  them, and HCSC's listing already has 941 of them: Highmark PA's index lists 796 files, 782 of them already ours. So most
  of each company's "own networks" were in the release already; the new data is its local products (~100 GB, BSCA and
  AZ aside) plus the few BlueCard names HCSC does not list (CareFirst 35, AL 29, Highmark PA 14). Rule in `bcbs()`: skip a
  name already listed, skip BlueCard names of another month (several indexes already list November's), keep the rest.
- Not reached from a Claude session, retried from a runner: BCBS Massachusetts (TLS fails through the session proxy),
  BCBS Kansas (`mrf.secure.bcbsks.com` answers 403), Regence (landing page 404 to this client). Not located yet: BCBS SC
  (myhealthtoolkit app), Vermont (`bluecrossvt.org/documents/toc-json`), Rhode Island, HMSA, Blue Cross of Idaho.
- Two companies list different files under one name (Highmark PA / Blue Shield PA, 59 names); since a map key comes from
  the name, the second gets the company in front (`listed_name` keeps the original). HCSC's Illinois page linked a dated
  index that 404s (2026-10-23); `_hcsc_index_urls` now falls back to the newest index of that name from the last 14 days.
- `match=by:<company>` plans every file one company lists. Planned as bcbs shards 28-33 with `release=2026-10` (some
  companies date their files 2026-11-01; the release is the month we collect).

## 2026-10-29: big fact parts are downloaded and sliced in batches
- UHC wave 3's reduce lost 14 of 16 fact runners to a full disk ("No space left on device" even for the runner's
  own log): ~44 GB of map facts per part (wave 1: ~32 GB), downloaded whole and then copied into hash slices, so
  ~88 GB sat on the runner's 104 GB at once.
- A fact part over 20 GB (`RC_BATCH_SPLIT_BYTES`) is now fetched in ~12 GB batches; each batch is sliced into
  `fact_split-XX` (DuckDB `FILENAME_PATTERN 'b<n>_{uuid}'`, so batches append) and deleted before the next.
  The slice count comes from the first batch's rows per byte plus 10%. Same wave output (test).
- The batched split was not enough: the re-run still filled the disk inside the per-slice loop, because the
  sliced input (~44 GB) stayed until the end for one query (the networks of each set's representative fact) while
  the merged facts grew beside it. Merged facts now keep `blk` (their block, when they have one) and multi-block
  facts' (fact, net) pairs go to `multi_dir`; members come from those, and each slice is deleted once processed.

## 2026-10-28 (night): the app's rate query narrows hop by hop, with integer keys, in price slices for heavy codes
- With Aetna's every-code pack, office visits in Texas (5.5M price rows, 34M set -> list links in the state) and head
  CT in Tennessee ran the 1.7 GB function out of memory: the query expanded sets to groups before narrowing.
- `_rows` now goes prices -> lists -> groups with DISTINCT at each hop, a price as a 64-bit hash of its fields and a
  product as a small int (fields joined back at the end), and codes with more than RC_SLICE_ROWS (600k) price rows
  run in price slices (pid % n) into a shared table. Live: Aetna 99213 TX by product 86 s cold, 70450 TN 18 s,
  BCBS TN 99213 ~1 s. A plain DuckDB TEMP table is per connection; the app's cursors each are one, so it is a table.

## 2026-10-28 (evening): main-network packs per payer; Anthem's provider lists are too wide for the app layout
- Main networks are whole network families (every part file with the same app label): BCBS TN posts Network S as
  32 files, each its own network id; picking the "20 largest networks" had picked 20 parts of S and P.
- BCBS: every code for Tennessee's 7 home networks (IL/TX home networks: 1 billion set -> list links, a runner's disk
  is too small; they need a split build). Aetna: every code for its 20 main file groups (45 GB serving pack, 391M
  rate rows, 797M set -> list links). Anthem: lists average 1,139 groups (9.7 billion list -> group links in the
  release); with 20 main families the pack's list -> group table was ~2.2B rows and filled the disk; with 5 it built
  (769M rows) but the cloud pack's per-state plipg files reached 706 MB (IN), more than a Vercel function's /tmp.
  Anthem is back on the common-services pack until plipg gets a layout a query can read in pieces.
- The app refuses any file over 150 MB (RC_FILE_MB) and always removes partial downloads: one oversized file had
  filled /tmp and broke every query on that instance.

## 2026-10-28: a broken single-GET download resumes with Range; the orchestrator re-maps only missing shards
- UHC wave 3, shard 32: a 15 GB UMR file broke after 9.3 GB and 45 minutes (`ChunkedEncodingError`,
  IncompleteRead) on the single-GET path, which had no retry. It now resumes from the bytes on disk with a Range
  request (or starts over if the server answers 200), up to 5 tries; the result records `resumes`.
- The orchestrator then re-ran all 12 shards of the wave for that one file. `start_maps` now dispatches only the
  wave's unmapped shards.

## 2026-10-28: a UHC shard is mapped only when its run wrote its status file; reduce refuses unfinished waves
- The orchestrator dispatched UHC wave 3's reduce (run 40770018611) while the wave's map was still running: every chunk
  of a shard uploads its own metas.json, and `mapped_shards` counted a shard as mapped once its first chunk landed.
  Reduced, the wave would have been missing most files, and `clean()` would then have deleted their map output.
- For payers in `pipeline.STATUS_REQUIRED` (uhc), a shard counts only when `shard-NNN-status.json` (written at the end
  of each shard run) exists with no failures. The reduce workflow's args job runs `ticdata wave-ready` for wave
  requests and stops before any reduce job when a shard is unfinished.

## 2026-10-28: wave outputs are not sorted; the sliced copy is freed before the last write
- UHC wave 1 (12 shards, ~32 GB of map facts per part): 9 of 16 fact parts filled the runner's 104 GB of disk in the
  final `COPY ... ORDER BY` (DuckDB spill: "max_temp_directory_size"), with the sliced input copy, the merged facts
  and the sort spill on disk at once. Wave outputs are read only by the merge, which sorts, so they are written
  unsorted; and the sliced copy is deleted once network sets are resolved.

## 2026-10-28: serving packs for the big payers hold common services only, streamed from the release
- The BCBS serving pack ran out of disk (110 GB release on one runner). Measured from Parquet footers: BCBS has
  3.7 billion provider set -> list links (5M sets) and 940M facts; Aetna 41.8 billion links (207M sets), 2.94B facts
  and 9.7B network-set entries. A full per-state pack of either does not fit free runners or storage.
- CareCompass's 62 codes plus CSTM-ALL (flat all-services contracts) are ~0.5% of the facts: ~24M links for BCBS,
  ~320M for Aetna. `serve_jobs.prefilter` streams the release one file at a time (download, keep matching rows,
  delete) into a small release folder; `build_pack` runs on it unchanged. Cigna stays a full pack (FULL_PACK).
- The pack records `code_subset`; the cloud pack copies it into meta.json, and the app adds a note whenever a
  payer's pack lacks an asked code, so it never reads as "no published rate". Full packs for the big payers need
  a distributed build (per state or per code slice) and a storage budget; not done yet.

## 2026-10-28: big merges are sliced: fact parts by fact_id hash, provider_set across 8 jobs
- Aetna's merge (16 waves) failed in every fact part: DuckDB's `GROUP BY fact_id` over ~9.5 GB of wave facts per
  part ran out of 6.5 GB. `merge_part_local` now cuts a part into hash slices of fact_id (~600 MB each,
  `RC_MERGE_SLICE_BYTES`); every row of a fact is in one slice, so each slice merges alone, then one sorted COPY
  writes the part. Same facts and network sets (test). Each slice needs its own temp file name: DuckDB applied a
  reused file's Parquet statistics to its new content ("perfect hash aggregate ... statistics corrupt").
- dims-provider_set lost its runner after an hour: Aetna's wave provider sets are 137.6 GB, past one runner's disk.
  A merge now runs `dims-provider_set.<j>of8` jobs; each downloads every input in batches but keeps only slices
  i % 8 == j. Streamed batches are sized to ~64 MB of rows instead of 500 rows.
- The sliced fact merge still ran out of memory resolving network sets: merged set keys recur in every slice and
  their member lists were aggregated per slice. Now each slice only records (merged key -> wave keys) for one
  fact per key; those mappings are deduplicated and resolved into member lists in hash slices of the key
  (`RC_SET_SLICE_ROWS`, 2M), and facts join a narrow key -> ns_id table.
- Note: a network is a file's content identity, so byte-identical files in two waves would fail the merge's
  set check (loudly); not seen so far.

## 2026-10-28: every bucket download takes a fresh OIDC token
- Aetna wave 16 dims-price_term: the streamed split ran ~80 minutes (it refreshes its own token), then
  `reduce_dims` fetched the metas with the job's first token: 401 Unauthorized. `reduce._fetch` now exchanges
  a fresh token per 200-file batch when running on OIDC (the merge path had the same gap).
- The same split moved price_term 500 rows at a time (a size meant for BCBS provider sets): 83 minutes for one
  wave, so a 16-wave merge would pass the 300-minute job limit. Only provider_set/provider_list stream with
  pyarrow now; price_term/price_list split in 50k-row batches and are deduplicated per slice with DuckDB.

## 2026-10-28: single-file dims (provider_group, code) are joined from their slices with pyarrow
- BCBS wave 3 (HCSC's own networks): dims-provider_group deduplicated its slices, then ran DuckDB out of memory
  (6.5 GB) in the COPY that joins them into one `provider_group.parquet`. The join now streams through
  `consolidate.concat_parquet` (20k-row batches); same rows.

## 2026-10-28: packs start only after a successful merge run, and again after a newer one
- The failed bcbs merge (dims-provider_set OOM) had published rate_fact and source_file, which was all
  `merge_done` checked, so the orchestrator started `serve bcbs:dataset` on an incomplete release (07:35 UTC).
- `merge_done` now needs every merged table (provider_set, provider_list, price_list, price_term too).
  `packs()` follows the newest `reduce <payer> <release> all merge` run: it must have succeeded (or be the run
  calling the orchestrator from its last job), and serve/cloud must be newer than it, so a re-merge is packed again.

## 2026-10-28: HCSC's own networks belong to release 2026-10 (their file names say 2026-09); merge streams list dims
- 1,142 HCSC files (IL/TX own networks, 15.6 GB) are named `2026-09-12_...` (13 `-14`, 3 `-15`) but listed as
  current in October's index. `release_of` filed them under `map/2026-09/bcbs/`, so the 2026-10 waves and merge
  left them out (found by comparing the plan with the waves' metas.json). `ticdata plan --release` and a 7th
  map-request word `release=YYYY-MM` now stamp a release on planned files; they are re-mapped as bcbs shards 24-27
  (wave 3). The old `map/2026-09/bcbs/` output (60 chunk folders) is left for a clean-up step, not deleted by hand.
  Next month: HCSC's names will again lag the listing month.
- The bcbs merge's dims-provider_set ran DuckDB out of memory: the merge path used the DuckDB split, not the
  streamed one. Merge dims of list tables now go through `_fetch_split` + `dedup_stream` like the waves.

## 2026-10-28: a shard with a failed file is not "mapped"; each shard run writes shard-NNN-status.json
- Anthem shard 2 counted as mapped (its chunks had metas.json) although `NY_HXSQMEDDORC.json.gz` (5 GB) had failed
  in the Rust core: its wave would have been reduced without that file. Found by comparing the stored plan with
  every chunk's metas.json (shards 1 and 2 only; shard 70's nameless 2.8 KB index page parses as an empty file).
- `run_shard` now writes `map/<release>/<payer>/shard-NNN-status.json` (`{"files", "failed": [names]}`), rewritten
  by every run of the shard; `orchestrate.mapped_shards` leaves out shards whose status lists failures, and
  `parse-shard` exits non-zero so the job shows red. Rust failures record `rust_exit` (negative = signal).

## 2026-10-28: streamed dims dedup casts IDs to plain binary (Rust and Python map files mix)
- BCBS wave 1 dims (after the numpy fix): provider_set, provider_list and price_list failed in `dedup_stream`:
  `pa.unify_schemas` cannot merge the Rust core's `fixed_size_binary[16]` IDs with parse.py's `binary` (files that
  fell back to Python). DuckDB had read both as BLOB. dedup_stream now unifies on `binary`, inside lists too
  (DuckDB's `hash()` slices both types the same way); test `tests/test_reduce_stream.py`.

## 2026-10-28: the Rust core's reference pass flushes provider lists by id count, and holds each reference's ids once
- Anthem shard 1 (three NY files, `NY_HX*MED*.json.gz`, 5 GB gzip each) died in the Rust core at ~240 s, max RSS
  15 GB of 16, before any rate was written: 17 GB of provider_references (~48k groups, each reference listing
  thousands of them). RSS climbed ~0.4 GB per GB of references and spiked by ~8 GB whenever the main thread sent
  its batch of 20,000 provider lists to the writer (no size cap there, unlike the workers' 2M-id cap).
- The reference pass now sends provider lists every 2M ids (`TIC_PLI_BATCH_IDS`, counted as `ref_pli_batches`),
  and the lookup map and the provider_reference rows share one `Arc` of each reference's ids instead of two copies.
  Same tables and IDs (parity test with small batches); retry anthem shard 1.
- The retry still failed. Run locally under a 12 GB cap, the core aborted at the end of the file: provider_reference
  was written as one Arrow batch of every reference's ids. It is now written in batches of ~2M ids as well.

## 2026-10-28: list dimension reduce (provider_set, provider_list, price_list, price_term) is streamed with pyarrow
- BCBS wave 1: dims-provider_set and dims-provider_list ran DuckDB out of memory (6.5 GiB) in the hash-split COPY;
  BlueCard provider sets hold thousands of list ids per row.
- `split_stream` now slices each downloaded batch 500 rows at a time (slice = DuckDB `hash(key) % k` on the key
  column alone, so slices match the old ones) and `dedup_stream` keeps the first row per key within a slice,
  holding only that slice's keys in memory.
- Runners have no numpy (only what `pip install -e .` pulls): the streaming code uses pyarrow.compute and DuckDB's
  `.arrow()` only. Test new runner code in a venv with the pinned DuckDB and without numpy. Same output as `DISTINCT ON (key)`, since IDs are content hashes.

## 2026-10-28: chunk consolidation streams file_block and provider_reference too
- Anthem retry: 13 of 18 shards parsed every file, then ran out of DuckDB memory (7.4 GiB) in the chunk's
  `SELECT *, file_key ... UNION ALL` of provider_reference (Anthem references carry very wide NPI lists).
- Both tables now go through `concat_parquet` (pyarrow, batch by batch) with the file_key added per input file;
  same columns and order as before. The provider_group fallback (when DISTINCT runs out of memory) streams too.

## 2026-10-28: BCBS of Tennessee's own files come from its CloudFront index, added as shards 20-23
- bcbst.com/tcr links two directories on `d7k0rj9u1dp84.cloudfront.net`: `non_aso_directory.json` (one index,
  "BCBST Fully Insured" + individual/group EHB plans) and `aso_directory.json` (one index per self-funded employer).
- The fully insured index lists BCBST's own networks as `TCR_Output_JSON/<net>/<date>_890_<prefix>_in-network-rates_
  NNNN_of_NN.json.gz` (Network S 58A0, P 58B0, E 58M0, L 58Q0, Behavioral Health, Medical Dental, Teladoc; 116 files,
  2.8 GB) and every Blue plan's BlueCard files, but for next month (2026-11). Those BlueCard files are skipped: the
  release takes BlueCard files from HCSC's listing of the same month. Networks S and P are also BlueCard files
  890_58A0/B0; both copies are kept (the reduce dedups identical facts; labels say which is which).
- A GitHub runner's CloudFront edge served a stale `non_aso_directory.json` naming the 2026-09-27 index, which
  answers 403. Discovery now fetches the directory with a cache-buster, checks the named index, and otherwise probes
  `TCR_TOC_Output/NON-ASO/<date>_bcbst_index.json` for the last 10 days.
- Files found after a payer's map are planned on their own (`match=`) with `base=N`, so they get new shard folders
  (shard-020..023) instead of overwriting the mapped ones; waves.txt gets a wave for them before the merge.

## 2026-10-27

- **BCBS BlueCard provider sets are enormous: dims are concatenated with pyarrow, streaming.** BCBS North
  Carolina's 7.3 GB file yields 100,125 provider sets averaging 4,232 provider lists (max 102,890): 424M ids,
  a 4.6 GB `provider_set.parquet` from one file. DuckDB's COPY of it ran out of 7.4 GB even with byte-sized
  row groups. `consolidate.concat_parquet` copies a single input as is and streams several with pyarrow
  (`pre_buffer=False`, 1 MB buffers, no dictionary): 1.6 GB peak instead of 5.8 GB for reading alone.

- **BCBS BlueCard files end with a few bytes that are not gzip.** BCBS North Carolina's 7.3 GB BlueCard file is
  three gzip members (19.7 MB header/providers, 30.2 GB of rates, 2 bytes `]}`) followed by 8 stray bytes.
  `gzip -t` accepts it; flate2's `MultiGzDecoder` failed with UnexpectedEof after 42 GB of JSON. The Rust
  reader now walks members itself and stops at non-gzip trailing bytes, reported as `gzip_trailing_bytes`.
  After that panic the Python fallback ran on the same 30 GB file and took the runner down ~10 minutes
  later, so files over 2 GB no longer fall back to Python after a Rust failure (only zip input does).
- **Anthem chunk consolidation ran out of DuckDB memory (5.5 GB of 6) on its first shards**, after every file
  parsed. Consolidation now uses 2 threads, 8 GB, 250k-row groups, and keeps provider_group duplicates
  (the reduce dedups them) if the DISTINCT still runs out. map.yml `range` accepts a list ("0,1,8,12-14")
  to retry only failed shards.

- **New payers run hands-off to the app.** Payers `bcbs` and `anthem` have datasets (`ratecommons/bcbs`,
  `ratecommons/anthem`, trusted publisher set) and wave lines; once a merge lands, the orchestrator starts the
  serving pack, then the cloud pack (`prefix=serve/v2`), then a CareCompass rebuild (`AUTO_PACK`).
  CareCompass and the cloud app list a payer only when its cloud pack exists (`shop._published`,
  `payers_loaded`). Map runs now have one concurrency lane per dispatched payer plus one for pushed requests,
  so a request for one payer no longer cancels another payer's map. First BCBS shards parsed cleanly with the
  Rust core (BCBS Texas BlueCard 2 GB in 86 s).

- **Blue Cross Blue Shield: one BlueCard file per Blue plan network covers the country for 0.12 TB.** Every Blue
  plan's index lists, besides its own networks, the BlueCard files of all Blue plans:
  `<YYYY-MM>_<plan code>_<network prefix>_in-network-rates[_k_of_n].json.gz` on `<plan>.mrf.bcbs.com`
  (CloudFront, signed about a month). BCBS Illinois' index (32 MB, Azure blob `.../toc/`) names 113 such
  networks of 56 Blue plans, 0.12 TB in all (Anthem Indiana 30 GB, BCBS North Carolina 19 GB, BCBS Tennessee
  `890_58A0/B0/D0` 0.95 GB each, BCBS Texas `400_59C0/H0` 2 GB each). The same file name is listed by every
  Blue plan under its own subdomain, so files are keyed by name and fetched once. HCSC's own networks (IL, TX)
  add 1,143 files but only ~6 GB. Payer `bcbs` = HCSC IL/TX indexes; payer `anthem` = Anthem's index.
- **Anthem's index is 11.4 GB gzip of one JSON line; streamed with a regex in 8 minutes.** It repeats the same
  files once per employer (43.1M location references): 708 distinct own in-network files on Anthem's S3
  (`<ST>_<network code>MED<suffix>.json.gz`, ~0.8 TB, up to 5.3 GB each) and 294 BlueCard files that HCSC's
  index does not list (more networks per Blue plan, e.g. CareFirst BlueEssential). Descriptions name the
  BlueCard network ("BCBS Tennessee, Inc. : Network P") and are kept as labels. BCBS Tennessee's own
  index is not linked from its site; its networks come through BlueCard for now.

- **UHC flows map -> reduce -> delete, wave by wave (bucket has ~7.8 TB free).** The 256-shard map run
  would have written ~20 TB. Now `ops/waves.txt` lists 86 UHC waves of 12 shards (~1 TB of map output each);
  the orchestrator (`PIPELINE` in `ops/orchestrate.py`) starts a wave's map run itself (map.yml `range`
  input) when no map run is going and fewer than 2 mapped waves wait for reduce, and deletes every finished
  wave's map output (Aetna's too: 7,318 files of waves 1-9 at once). It runs on cron and at the end of
  every map and reduce run (cron alone fired once in ten hours). map.yml now cancels a running map when a new
  one starts, which only happens when a person pushes a map request over it. Reduced waves are small
  (Aetna: 18-47 GB per wave).

- **Full UHC map started (2026-10-27 evening).** Facts are content-hashed, so the reduce already stores a fact
  shared by many near-copy files once (with its network set); the real cost is parsing ~2,300 runner-hours.
  Plan: 1,024 shards (~90 GB gzip, ~2 h each) in size order, biggest first, run as four map runs of 256
  shards (`uhc 1024 0 0-255`, then 256-511, ...). Files with the same gzip trailer CRC32 + ISIZE (identical
  decompressed content, 555 of 6,824 files) are parsed once; the plan records `duplicates` {file: parsed twin}
  so their plan membership can be attached at merge. Old probe map folders (shards 0-7) are overwritten, not
  deleted; any leftover probe chunk holds facts of the same files, so reduce dedups them. Watch: map output
  is ~1 GB per GB gzip; reduce waves for UHC must be sized before the first wave line goes in `waves.txt`.

- **UHC products share most of their price facts (bottom-k sketch, k=20,000, 6 product files).** Normalized
  price facts of the mapped parts: Choice Plus C2 is 99% contained in a 0L Choice Plus file; two 0L/Select Plus
  TPA files have Jaccard 0.83; the Behavioral Health P3 file is 91% inside a 0L file; every small file is 68-99%
  inside some bigger one, while pairs of different networks overlap 36-64%. So storing each file as "its base +
  added facts - removed facts" (base = the most-containing file by sketch) should cut stored facts by well over
  half; whole-file dedup (4 TB of 93.8 TB) cannot. Next: fact-level store with per-file membership.

- **CareCompass v2 data: places, qualified clinicians, and Medicare evidence (`shop.py`).** The patient app needs
  prices per place, not per contract, and contracts carry no addresses. A place is a normalized practice address
  (street without suite/floor + ZIP5) from NPPES and Medicare's clinician directory. A contract's price shows at a
  place when one of its clinicians *whose specialty does that care* practices there (radiologists for readings,
  therapists for therapy...). This drops "ghost" rates (NPs and counselors carrying a group's CT fee schedule).
  Badges: confirmed (a qualified clinician billed the code or its 4-character family to Medicare), likely
  (qualified, no Medicare record: common in pediatrics), hidden (outside 0.15x-15x of the state's Medicare PFS),
  percentage (no dollar amount). Hospitals' reading groups come from CMS facility affiliations (radiologist ->
  CCN). Flat all-services contracts (UHC $200 per diem urgent care) are kept as a `FLAT` visit price.
- **No OR in big join conditions.** `JOIN ... ON a.code = b.code OR b.code = 'FLAT'` made DuckDB fall back to a
  nested-loop join and spilled 10 GB of temp files for one state. Flat contracts now join through a separate
  `qx` table (`UNION ALL` of per-code rows and one `FLAT` row per group/place/procedure).
- **Place x contract joins run one procedure at a time.** Tennessee's offers are 5-14M rows per payer before
  grouping (largest groups have 1,200 places); a single `GROUP BY ALL` with list columns ran out of 4 GB.
  Looping over the 56 procedures and inserting keeps each step small.
- **data.cms.gov rejects a browser-like User-Agent from our hosts (403)**; the default `requests` UA works.

- **The wave orchestrator now reads the bucket, not run history.** It found mapped shards by scanning the
  last 10 map runs' job names: UHC experiments pushed Aetna's map runs out of that window and mixed payers,
  and one failed page (HTTP 502) killed it. Mapped shards are now the shard folders with a `metas.json`
  in the work bucket. It also stopped the chain after any earlier failed run, even when called from a
  later successful one; a successful run now continues. Aetna's plan has 248 shards (0-247), not 252.

- **Cloud pack v2: provider sets split by code prefix.** A query needs only the provider sets priced for its
  codes, but `state/<ST>/pspli.parquet` held all of them (Aetna TX: 127 MB, 54.6M rows, for 3 networks;
  one code touches ~10k of 980k sets). Per-code files would total 5x the rows (275M for TX); per
  3-character code prefix they total 1.8x (98M) with the largest file ~1.4M rows. v2 writes
  `state/<ST>/pspli/<TYPE>/<key[:3]>.parquet` (+ `_cstm_all`), flagged by `"pspli": "bucket3"` in meta.json,
  under `serve/v2/` (built beside v1, then the app's `RC_DATA_URL` was switched). Aetna TX 70450
  distribution: 5.5 s cold with a 37 MB cache, where v1 needed the 127 MB file.

- **UHC near-copies are not byte copies; exact dedup saves only 4 TB.** Findings from `uhc_probe.py`:
  - UHC files are single-member gzip (no member starts in the last 1 MB of 6,775 of 6,824 files), so the
    gzip trailer's CRC32 + ISIZE fingerprints the whole decompressed file. 6,824 files give 6,269 distinct
    fingerprints: whole-file duplicates exist (C0 x47, P3 x30, C2 x17, C1 x13, dental and NDC files), but
    the representative set is still 89.8 TB of 93.8 TB.
  - The 465 "0L" (Choice Plus) UMR files have 459 distinct fingerprints. Their provider_references put a
    per-file `network_name` (the employer/plan label) in every record, number `provider_group_id`
    differently and list records in a different order; in the first 512 MB, about 75% of records are equal
    once the number and label are removed.
  - Grouping by product code and near-equal size gives 1,268 groups whose largest members total 11.8 TB.
    Mapping two 0L files (the generic HealthSCOPE Choice Plus file and HealthSCOPE's Tenet-in-Michigan
    variant, ~297 GB of JSON each, 19 min to parse on one runner) and comparing content-hashed facts
    (`uhc-compare`): 521.3M and 518.9M distinct (code, provider set, price list) facts, 518.8M shared.
    The variant lacks 2.5M (0.5%) of the generic file's facts and adds 0.16M, 44,650 of them the same code
    and provider set at another price (a carve-out). So near-copies are not copies: skipping them would
    drop real contract differences. Plan: parse every file once (unavoidable for exactness; ~20 min per
    15 GB file, ~2,000 runner-hours for UHC), but store each file as an exact delta (added and removed
    facts, new dimension rows) against its most similar already-stored file, chosen by a bottom-k sketch
    of its facts (`uhc-sketch`). Next measurement: similarity across product codes (0L, 58, TC, C0, SEL,
    P3, NXDT, C2), which decides whether a few bases can serve all 1,268 groups.
  - The earlier probe hung because it treated the first gzip member as the whole file
    (`decompressobj` stops at a member end); and UHC's Cloudflare front answers a first Range request with
    the whole 15 GB (`r.content` on it killed the runner). Both fixed.

- **Aetna provider_set dims outgrew a runner's disk, and the orchestrator did not notice.** Waves 6 and 7
  failed in `dims-provider_set` with "No space left on device" even with 105 GB free: the job held every
  downloaded input plus a full hash-sliced copy. `reduce_dims` now downloads the big list tables
  (`DIM_SLICES`) in batches of `RC_SPLIT_BATCH_BYTES` (12 GB), appends each batch to the sliced copy as
  zstd, and deletes the batch, so peak disk is about one copy. With that fix the job ran past an hour, and its upload
  then failed with 401: the GitHub OIDC exchange gives a one-hour Hugging Face token and the job fetched it
  once at the start. Uploads and later download batches now ask `token_for` again (it caches until expiry). The orchestrator called wave 7 "done"
  because it checked only rate_fact, code and metas; it now also requires every dims table.
- **AI clients cache tool lists; custom SQL is back, sandboxed.** ChatGPT kept calling `run_sql` from the old
  Mac app ("unknown tool run_sql"); re-adding the connector refreshes the list. The cloud app's `run_sql` takes
  any one DuckDB SELECT. Data comes in through table functions (`rc_rates`, `rc_rates_by_product`,
  `rc_medicare`, `rc_codes`, `rc_products`, `rc_groups`, `rc_group_npis`, `rc_nppes`, `rc_code_file`) that the
  engine resolves first: it fetches the needed small files and, for `rc_rates`, writes one Parquet per
  payer x state into a scratch folder. The user's query then runs on a fresh DuckDB with
  `allowed_directories` = cache + scratch, `enable_external_access=false`, `lock_configuration=true`, one
  SELECT statement only (checked by DuckDB's own parser), 1.1 GB memory, an interrupt at the time budget.
  No pyarrow (not on Vercel). `rc_rates` collapses payer products by default: Cigna CA for 4 codes was
  ~5.7M product-level rows and ran out of memory; without products it is 0.76M rows in 1.2 s. The user's
  "top radiology groups nationally on the 10 most common CPTs" runs on Vercel in 78 s (0.93M rows, every
  state). Function limit raised to 300 s.
- **The app runs in the cloud; the Mac is out of the loop.** Pre-joining rates to providers is not an
  option (a Cigna sample: one sixteenth of the codes in Missouri alone is 32.8 million provider-level
  rows, about 30 billion for all of Cigna). Instead `cloudpack.py` re-cuts each serving pack into small
  files in the public work bucket (`serve/v1/`): one Parquet per billing code (price fields inline, dense
  integer ids; most under 1 MB), five per state (set -> list, list -> group, group display, group -> NPI,
  group -> network), shared NPPES by state, an NPI -> state index and Medicare. Sizes: Cigna 75,130 files
  / 4.0 GB, Aetna (3 networks) 100,954 / 3.9 GB, UHC (2 files) 19,352 / 7.1 GB; builds 10-26 minutes.
- **Serverless app (`cloud/`)**: FastAPI on Vercel (`ratecommons-cloud.vercel.app`; the old
  `ratecommons-atticusfinch.vercel.app` now rewrites to it, MCP at `/mcp` and the old `/gradio_api/mcp/`).
  It fetches only the files a question needs from the bucket, caches them on the instance, and joins them
  with DuckDB. MCP is a small stateless JSON-RPC handler (no SSE). The deployed `api/index.py` is a loader
  that pulls `cloud/api/*` from GitHub at the commit in env `RC_CODE_REF`, so a release is: push, set the
  env var, redeploy. Measured from outside: 0.3-6.5 s per tool call (cold files), 1-3 s warm.
- **Vercel traps**: a Python project auto-detected as "fastapi" ignored `api/` and 404ed everything (set
  framework to null and use `api/index.py` + rewrites); `/:path*` rewrites drop trailing slashes.
- **UHC is 7,316 in-network files, 93.8 TB gzip** (mostly 15 GB files: 4,558 UMR files of ~14.9 GB,
  465 files of network "0L" at 15.0-15.1 GB). They look like near-copies; full parsing would be ~2 PB of
  JSON, so the plan is to fingerprint and cluster first and parse one representative per cluster.

## 2026-10-22

- **National Aetna by choosing networks, not states.** Facts of a few networks reference far fewer provider
  sets than all 140: three networks (Open Access Managed Choice, Tenet's Choice POS II) nationally give
  143,812,830 set -> list rows and a 5.9 GB pack, built in under 5 minutes (target
  `aetna:wave-1::Choice_60178,TENET`; serve targets are split on whitespace, so name fragments without spaces).
- **AI clients timed out (ChatGPT, 5-6 minutes).** Causes: Gradio ran one tool call at a time (queue
  concurrency now 6); a `billing_code IN (...)` list does not prune the code-sorted row groups, so
  multi-code lookups scanned whole rate tables (now one equality scan per code, UNION ALL); provider
  lookups now start from the provider's groups -> lists -> sets. New tool `provider_rates` (one provider,
  many codes, one call) and a `modifier` option (26/TC) on `market_distribution`. Through the Vercel
  gateway on the Mac, cold: 15 radiology codes for one NPI 13.5 s (was 70 s+), 5 urgent-care codes for one
  TIN 11.3 s, TC distribution 5.1 s. Running the three payers in parallel was slower on the 8 GB Mac.
- **Stable address without paid hosting.** Tailscale Funnel did not work out on Harshu's Mac. A Vercel
  function (`gateway/`) is the fixed front door and forwards to the Mac's Cloudflare quick tunnel, whose
  address it reads from HMAC-signed notes on an ntfy.sh topic (`space/tunnel.py`). App and tunnel are
  launchd agents, so a dead battery only means "offline" until the Mac is back. Two traps: Vercel's
  `/:path*` rewrite drops trailing slashes (MCP lives at `/gradio_api/mcp/`), and forwarding
  x-forwarded-host makes Gradio's MCP server call itself through the gateway (404 on queue/join).
- **Serving packs for interactive questions (`serving.py`, `serve.yml`).** The release tables
  are normalized for storage; "this code, in this state" needs another layout: rates (fact x
  price term) sorted by code in 50k-row groups, provider set -> list split by state, group ->
  NPI split by state (geography from NPPES by NPI and IRS exempt-org by EIN, never names),
  plus group -> network membership. Cigna's pack: 400,911,894 rate rows, 8.1 GB.
- **Aetna's provider sets are enormous.** Wave 1 explodes to 2,479,951,868 provider-set ->
  list rows for the sets its facts use; the pack ran a runner out of disk. Packs take an
  optional state list (`aetna:wave-1:MO,IL,KS`): only groups practicing there, their lists,
  and the facts of sets that reach them.
- **Hugging Face no longer hosts Gradio/Docker Spaces free** (402: PRO for users, Team for
  orgs; static Spaces stay free). The app (`space/`) runs on Harshu's Mac for now behind a
  Cloudflare quick tunnel (`~/ratecommons-app/start.sh`), with a 10 GB free-disk floor.
  Public hosting later means either PRO or re-cutting packs into small per-state/per-code
  files a serverless front end can fetch.
- **UHC first subset**: map accepts `match=` name filters; the UHIC Choice Plus C2 and
  Options PPO P3 files (15 GB gzip each) mapped to 28 GB and reduced into `ratecommons/uhc`
  (rate_fact 14.1 GB).
- **Medicare PFS**: PPRRVU columns are fixed by CMS (0 HCPCS, 1 MOD, 5 work, 6 NF PE, 8 F PE,
  10 MP, 25 CF); header detection by text failed because "HCPCS" itself looks like a code.
  State amounts use the mean locality GPCI of the state; 99213 national $95.19 (CF 33.4009).

- **Cigna dataset history is left as is (Harshu's call).** The current tables carry no
  licensed descriptor text; yesterday's first code table remains only in the dataset's git
  history. Not squashed.
- **Overnight check-in (09:36 UTC).** Map run for shards 40-251: 109 of 212 shards done, 0
  failed, 12 running. Reduce waves 3 (shards 24-39: 5.69 billion map fact rows to 79,590,344
  facts, 6.5 GB) and 4 (shards 40-55, dispatched by the orchestrator: 6.07 billion to
  93,049,737, 7.4 GB) succeeded. Reduced so far: 40.6 GB for waves 1-4 (751 files).
- **Overnight orchestration without a chat session.** `orchestrate.yml` runs every 30 minutes:
  it dispatches the next reduce wave from `ops/waves.txt` once every shard of the wave has a
  successful map job, then the merge once every wave is in `reduced/`. It waits while a
  reduce runs and stops after a failed reduce until someone looks. `reduce.yml` accepts a
  full request line as a workflow_dispatch input. (The GitHub REST API is reachable from
  this environment now; GraphQL is not.)
- **Aetna waves reduce well.** Wave 1 (shards 0-7, 143 files): 4.62 billion map fact rows to
  242,692,818 distinct facts (19x), 17.6 GB reduced. Wave 2 (shards 8-23, 304 files): 6.08
  billion to 127,100,097 (48x), 9.1 GB, about 10 minutes per part. Fixes on the way: facts are
  grouped in hash slices of about 15 million rows after one streaming split pass (BLOB and
  VARCHAR aggregate states do not spill), DuckDB at 7 GB and 2 threads, dimension slices
  sized to about 300 MB. Waves of about 16 shards keep each reduce job's input near 25 GB.
- **Aetna wave 1 mapped: 143 of 143 files, shards 0-7 (the largest files).** 3.29 TB of JSON,
  5,043,986,639 negotiated rates, 261 GB of gzip in; 140 GB of map output (0.54x the gzip
  size, down from 1.3x before shard-level dimension seen-sets), so all of Aetna should need
  about 4.3 TB of shuffle space, inside the 7.8 TB limit. 35-45 minutes per 33 GB shard on
  one runner. Peak RSS 14 GB on the 14-file shard (DuckDB in the consolidation step now
  capped at 6 GB). Wave 2 (shards 8-39) launched while wave 1 reduces.

## 2026-10-21

- **Aetna wave 1, first try: parsing fine, consolidation ran out of disk.** All 8 jobs parsed
  their files (about 115 s per 2.3 GB file, RSS under 5 GB) but failed at the end: 14 files'
  outputs (about 42 GB) plus DuckDB's temp space for `DISTINCT ON` filled the 44 GB left.
  Now: the files of a shard share dimension seen-sets (`TIC_SEEN_DIMS`, like seen-blocks),
  so a later file does not rewrite price terms, lists, sets or codes an earlier one wrote;
  consolidation is a streaming concatenation with no dedup; and a chunk is flushed at 12 GB
  of staged output as well as at 25 files.
- **Cigna 2026-10 republished from the Rust re-map and verified again.** Blocks mode:
  1,242,508,174 map fact rows (down from 1,928,514,784 thanks to per-shard block dedup)
  reduce to 304,777,863 facts (68,421 more than the first release, from the provider-list
  `ps_id`); 130,324 provider lists, 1,659,804 provider sets. `verify` on the national OAP
  file: 103,603,271 facts, zero defects in every check including provider lists.
- **Aetna is mapped in waves because its map output would not fit Hugging Face's 7.8 TB.**
  The first real Aetna chunk (3 files, 2.2 GB gzip, 40 GB of JSON) produced 2.86 GB of map
  output, so all 8 TB of Aetna would leave about 10 TB of shuffle files. The map request takes
  a shard range (`aetna 252 0 0-59`); a wave is reduced and measured before the next starts,
  and its map outputs can be deleted once its reduce is published. Org usage before Aetna:
  0.13 TB public, 0.07 GB private. Measured on GitHub: about 19.5 GB of JSON per Aetna file,
  0.11 GB/s per runner before the provider-set changes (about 0.2 GB/s after), RSS 4 GB, and
  32% of the second file's records were blocks already written by the first.
- **Provider sets are stored as lists of provider lists (design change).** On Aetna a
  negotiated rate's provider set names about 1,800 provider groups, and 3,000 records
  produced 52,814 distinct sets: 1.54 GB of Parquet, 15 s of writer time, and the memory
  blow-up that killed the first Aetna jobs (exit 143 at 15 GB RSS). The design's identity is
  kept (`ps_id` = hash of the flattened, sorted group list) but the set is stored as the
  provider lists it was built from: new table `provider_list` (`pli_id` = hash of one
  reference's sorted group list, `pg_ids`), and `provider_set` holds `pli_ids`. Same 3,000
  records: 4.1 MB + 10.5 MB, writer time 0.2 s. Python and Rust match. Cigna's first
  release used the flat form; it is re-mapped with the Rust core so every payer has one schema.
- **`ps_id` hashes the set's provider lists, not its flattened groups.** Flattening meant
  touching about 2,000 group IDs for each of 53,570 new Aetna sets in 3,000 records (105
  million IDs, 4.6 s of 11.3 s of worker time). `ps_id` is now the hash of the sorted,
  distinct `pli_ids` (0.19 s). Trade-off: two sets with the same groups split differently
  across references get different IDs, so a few identical sets may not merge; the data is
  never wrong. Lists are written once per distinct reference in the references pass. With a
  fast path for place-of-service lists, the same Aetna sample runs in 6.8 s instead of 12.8 s.
- **Aetna jobs died after about a minute with exit code 143** (GitHub's runner kills the job
  under memory pressure), before any file finished. Likely cause: the Rust core queued up to
  256 whole records for its workers, and Aetna records can be very large. In-flight records
  are now bounded by bytes (768 MB, `TIC_INFLIGHT_MB`), the price-term and price-list seen
  sets are capped at 60 million IDs each, the record cache at 10 million records, and the
  core prints progress (JSON read, records, biggest record, provider groups, RSS) to the job
  log every 15 s so a killed job still shows how far it got.
- **Cigna 2026-10 verified end to end.** `verify` re-parsed the national OAP file (Rust core)
  and compared it with the published release: all 103,603,247 of its facts are published
  with its network in their set, no published fact claims that network without being in the
  file, and every price term, price list, provider set, provider group and code ID is
  published. Zero defects.
- **NPPES 2026-10 loaded** from NBER's copy of the CMS zip (`npi_raw_202610.zip`, files dated
  2026-10-11): 9,852,180 NPIs (330 columns), 1,274,332 practice locations, 864,775 other
  names, 608,236 endpoints. The weekly and deactivation files still need the CMS page.
- **Map outputs are uploaded per chunk of a shard, not per file.** Per-file folders meant
  about 25 objects per file: 155,000 for Aetna, and every reduce job would fetch about
  19,000 of them, against Hugging Face's few-large-files guidance and download rate limits.
  A shard now uploads one folder per 25 files (`map/<release>/<payer>/shard-NNN-CC/`):
  `metas.json`, `file_block` and `provider_reference` with a `file_key` column, dims distinct
  by ID, and 16 fact parts. Reduce reads both layouts (Cigna stays per file).
- **Byte-identical records are not parsed twice in a shard.** Near-duplicate files repeat
  most in_network records byte for byte. When two files carry the same provider_references
  (hashed in order as `refs_hash`), an identical record resolves identically, so the Rust
  core keys each record by xxh3-128(refs_hash + record bytes) and keeps, per shard, what a
  full parse produced (block, code, partition, counts, layout). A repeat costs one hash: only
  its `file_block` row is written. Records that raised any flag are never cached, so flag
  counts stay exact; a cached block whose facts were not written in this shard is parsed in
  full. Mid Cigna file mapped twice: second pass 3.1 s against 16.8 s, identical file_block.
- **Rust core speedups from a callgrind profile:** mimalloc, Fx hashing for maps keyed by
  hashes, no allocation per flag event, and the "several amounts" check reusing per-price
  hashes. Worker instructions down 24% on a small Cigna file.
- **GitHub Actions concurrency capped at 12 jobs (was 20) for map and reduce.** The design
  asks to keep it well below the 20-job cap to stay clear of the terms' gray zone. Measured
  cost: Aetna at about 0.25 GB/s of JSON per runner and 12 runners is roughly a day of wall
  time, so per-runner speed (and skipping byte-identical records across near-duplicate files)
  matters more than more runners.
- **Licensed code text was published by mistake, and is now split off before upload.**
  Cigna puts CPT short descriptors (AMA copyright) in `name` and `description` for
  94,234 of 116,566 codes; the first code table on `ratecommons/cigna` and the per-file
  map outputs in the public work bucket carried them. The design's rule is "publish code
  numbers, never republish CPT descriptions". `licensing.py` now withholds text for CPT
  (any 5-character CPT-shaped code, whatever the type label), CDT, revenue codes and the
  proprietary DRG groupers, including descriptions inside `bundle`; HCPCS Level II,
  MS-DRG, ICD, APC, HIPPS, NDC and payer-defined codes keep their text. To keep "discard
  no data", the raw text goes to a new private bucket `ratecommons/restricted` (map:
  `map/<release>/<payer>/<file>/code_text.parquet`; reduce:
  `release/<payer>/<release>/code_text.parquet`) before the redacted table is uploaded,
  and `code_id` is unchanged (it hashes the raw text). Rows carry `text_withheld`.
  The 124 Cigna map outputs and the published code table were rewritten; the old
  version still sits in the dataset's git history until the history is squashed.
- **NPPES: the CMS download page stayed "down for maintenance until further notice".**
  The NBER mirror (data.nber.org/npi/zip/) keeps byte copies of the CMS monthly and
  weekly source zips (newest processed month listed: August 2026). The loader now falls
  back to the newest monthly zip there and records the mirror URL as the source.
- **Reduce: list aggregates over 120 million rows ran out of temp disk (81 GB free).**
  `list(DISTINCT network_id ORDER BY network_id)` per fact makes DuckDB buffer every
  input row for the ordered aggregate. Network sets are now grouped by fixed-size,
  order-free keys: `bit_xor` of the two 64-bit halves of each member network ID plus
  the member count, over distinct (fact, network) pairs. The published `ns_id` is
  unchanged (md5 over the sorted network IDs), computed once per set from one
  representative fact, and every set is checked to have as many members as its key
  says. In blocks mode a fact found in one block takes the block's set directly; only
  facts found in several blocks are exploded to (fact, network) pairs.
- **First full map run: Cigna October 2026, 124 of 124 files parsed, 0 failures.**
  1,928,514,784 negotiated rates in 30,297,670 billing-code records, from 1,237,558
  provider references. 17.6 runner-hours on 40 shards (about 78 minutes wall time at
  20 at a time). The largest files (1.6-1.8 GB, about 35 GB of JSON, 105-120 million
  rates each) took 45-75 minutes and peaked at 10.1 GB of memory, inside the 16 GB
  runners. Every file uses `provider_references`; versions 2.0.1 (122) and 2.0.0 (2).
  Flags seen: 2,960,698 price lists with several amounts under identical terms,
  260,368 provider groups with a stray `0` among real NPIs, 183,295 duplicate groups,
  17,328 unresolved provider references, 5,028 TINs needing trimming, 1,731 placeholder
  amounts ($0.01 or less). The six `localplus` / `az-localflex` variants each carry
  116-120 million rates and almost the same counts: near-duplicates, as the Duplicate
  files tab predicted.
- **Experiment E7: the Rust core on Cigna's national OAP file (34.7 GB of JSON).**
  zlib-rs inflated it at 1.9 GB/s on one GitHub core (18 s), faster than rapidgzip;
  the byte-level splitter ran at 0.69 GB/s; splitting plus a naive serde_json `Value`
  parse on 3 threads ran at 0.30 GB/s (117 s) against 2,850 s for Python v0, about 24x.
  Counts match Python exactly (66,734 references, 1,781,542 records, 104,870,647 rates).
  Decompression is not a bottleneck anywhere; the parser is, and typed parsing should
  move Rust well past 0.3 GB/s.
- **Experiment E2b: download whole files, and use cores for files, not inside a file.**
  On a GitHub runner, 8 parallel 64 MB range windows downloaded at 255 MB/s (Cigna
  national OAP, 1.59 GB in 6 s) and 281 MB/s (UHC P3, 15.5 GB in 55 s), about 2.5x
  one stream. rapidgzip on the local file gave 0.83 GB/s of JSON with 1 thread and
  0.67 GB/s with 4 (UHC P3: 306 GB of JSON in 6.4 min). Parallel decompression does
  not pay on these files, so the plan is: whole-file download, one decompression
  thread per file, several files per machine. UHC P3 is 306 GB of JSON (19.7:1).
- **Parser v0 (Python) runs at about 10-13 MB/s of JSON** after caching and is for
  Cigna only (about 0.5 TB of JSON). Aetna (about 72 TB of JSON) and UHC need the
  Rust core; its target is to parse at decompression speed, about 0.8 GB/s per file.
- **Parse memory.** rapidgzip's chunk cache cost about 2 GB per open file, so the
  Python parser reads gzip with zlib (the parser, not inflate, is the bottleneck).
  Price terms and price lists stream to disk with bounded "recently seen" sets;
  a 62 MB Cigna file now peaks at 2.3 GB (was 4.6 GB).
- **Identity sources loaded** to `datasets/ratecommons/identity`: Doctors and Clinicians
  (3,630,233 rows, release 2026-10) and IRS exempt organizations (1,975,975 rows).
- **NPPES bulk download was down for maintenance (07:14 UTC).** `NPI_Files.html`
  said "This site will be down for maintenance until further notice" and the October
  zip returned 404 (a cached copy of the page still listed it). Track C started with
  Doctors and Clinicians and the IRS exempt-organization file; the NPPES loader
  falls back to the documented file name pattern and is retried daily.
- **`run.yml` failures must fail the job.** A `ticdata ... | tee` pipeline reported
  success after a crash; the step now sets `pipefail`.
- **Kaggle's exit country changes from session to session; probe it, never assume it.**
  The two runs launched from here exited in France and the Netherlands, and could
  reach only UHC. The first run launched from GitHub exited in the US (Atlanta) and
  reached all three payers: UHC 101 MB/s, Aetna 308 MB/s, Cigna 117 MB/s. Rule:
  every worker checks its exit country and which payers it can reach before taking
  work, and only takes jobs for those payers. The UHC/UMR-only routing below was
  correct for those sessions, but it is not a fixed property of Kaggle.
- **GitHub Actions runner, measured (first smoke run).** 4 vCPU AMD EPYC 9V45,
  16.4 GB RAM, 91 GB free disk (not 14 GB), egress US (Dallas). All three payers
  reachable: 64 MB-window reads at 116 MB/s (UHC), 488 MB/s (Aetna), 93 MB/s
  (Cigna). Cigna's national-oap file (1.59 GB, 34.7 GB of JSON, ratio 21.8)
  streamed and decompressed in 51 s.
- **Streaming through Python wastes rapidgzip.** Over our HTTP file object, 4-thread
  rapidgzip gave 0.68-0.72 GB/s of JSON, the same as single-thread zlib on the
  same bytes (0.74 GB/s). Every block crosses the Python file object under the GIL.
  First experiment on day 1: download whole files to local disk (91 GB free), then
  rapidgzip the local file. This is also the design doc's full-download-first rule.
- **No long-lived Hugging Face token in GitHub.** Workflows use Hugging Face Trusted
  Publishers: the job's GitHub OIDC token is exchanged for a one-hour token scoped to
  one dataset or bucket (`hfio.token_for`). `raw-manifests`, `ops` and the `work`
  bucket each trust `Harshu-Pande/ratecommons` on branch `main` (set in each
  resource's Hugging Face settings). A new dataset or bucket needs the same entry.
  An `HF_TOKEN` secret, if ever added, still takes precedence.
- **Agents start runs by committing, and read results from Hugging Face.** The
  session's GitHub access cannot call the Actions API (dispatch, secrets, run
  logs). So each workflow also runs on a push that edits its `ops/*-request.txt`
  file, and every job writes its reports to `datasets/ratecommons/ops`.
- **Workers are routed by what they can reach, not just by CPU.** The first Kaggle
  run (4 vCPU, 32.9 GB RAM, egress in Europe: CloudFront POP `CDG50`) showed:
  - UHC works: 80.5 MB/s from `mrfstorage.uhc.com`, faster than our US test box.
  - Cigna is geo-blocked: CloudFront answers 403 "configured to block access from
    your country" for the table of contents and every file behind it.
  - Aetna is unreachable: Kaggle's resolver returns `127.0.0.1` for
    `mrf.healthsparq.com`, so the connection is refused.
  So Kaggle takes UHC and UMR (the 89 TB bulk, all on UHC's host), and Cigna and
  Aetna go to US-based workers (GitHub Actions).
- **Kaggle benchmark (UHC P3 file, 4 vCPU).** rapidgzip produced 20.1 GB of JSON
  from 1.07 GB compressed in 61 s: 0.33 GB/s of JSON, ratio 18.7. Download alone ran
  at 84 MB/s, so decompression, not the network, is the limit (about 18 MB/s of
  compressed input). Each Kaggle session has 1.1 TB of free scratch disk (20.9 GB
  in `/kaggle/working`), so downloading whole files first is practical there.
  Consequence: UMR cannot be fully decompressed by brute force (about 1.7 PB of
  JSON); the tail-fingerprint dedup before download, and later the Rust splitter,
  carry the plan. Every report now records the
  worker's exit country (`machine().egress`) so this is checked, not assumed.
- **Lightning AI and Modal are out for now.** Lightning is not accepting new
  accounts; Modal requires a card. Neither is in the plan until that changes.
- **No `If-Range` on range requests.** Aetna's BunnyCDN reports ETag
  `"6ac42905-426438df"` (mtime-size), while a response that came from its Google
  Cloud origin reported `"-CI6x1vb2o5cDEAE="` for the same file. An `If-Range` the
  origin does not recognise turns a range request into a full-file `200`. Object
  identity is now checked by the total size in `Content-Range` (and the gzip tail
  fingerprint), never by ETag.
- **Never read a `200` body when a range was asked for.** UHC's Cloudflare front
  answered 6,209 of 7,312 first tail requests with the whole file; the second request
  returns `206`. `net.fetch_range` closes the connection at once and retries; the
  tests in `tests/test_net.py` simulate exactly this server.
- **One name, one config file.** Every Hugging Face repo and bucket name comes from
  `project.toml` so the project can be renamed without code changes.
- **Daily raw-manifest archive starts before any parsing.** Payers keep no history,
  so the indexes are archived from day 0; only changed sources are committed.
- **Workers report to Hugging Face, not to chat.** Every job writes JSON reports to
  `datasets/ratecommons/ops`, readable from any session.
