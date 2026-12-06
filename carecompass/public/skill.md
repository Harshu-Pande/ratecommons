---
name: ratecommons-health-prices
description: Look up what US health insurers and hospitals actually pay (negotiated rates, cash prices, Medicare benchmarks) using RateCommons' free API or MCP server. Use for questions about the cost of a procedure, reimbursement rates by CPT/HCPCS code, insurer or provider comparisons, or hospital prices.
---

# RateCommons health prices

RateCommons (https://www.ratecommons.org) is free, open data parsed from the price files US health insurers publish under
the Transparency in Coverage rule (Cigna, Aetna, Anthem, Blue Cross Blue Shield companies, UnitedHealthcare) and from
about 3,200 hospital price files, with Medicare fee schedule benchmarks. No account, no key.

## Connect

- MCP (streamable HTTP): `https://www.ratecommons.org/mcp`
- JSON API: `POST https://www.ratecommons.org/api/tool/<name>` with a JSON body of arguments.
  Tool names, descriptions and argument schemas: `GET https://www.ratecommons.org/api/tools`.

## Pick a tool

- One code, a state, all insurers: `market_distribution` (percentiles) or `lookup_rates` (rows).
- One provider (TIN/NPI), many codes: `provider_rates`; against peers: `benchmark_provider`, `compare_providers`.
- Cheapest groups for a basket of codes: `rank_providers`.
- Hospitals (facility fees, cash prices, Medicare Advantage/Medicaid plan rates): `hospital_prices`, `hospital_market`,
  `search_hospitals`; both files for one hospital: `hospital_vs_insurer`.
- Medicare benchmark: `medicare_rate`. Coverage and freshness: `data_status`. Anything else: `run_sql`.

## Read results correctly

- A negotiated rate is a contract rate, not a patient's bill; out-of-pocket cost depends on the plan.
- A missing rate means "no published rate", not "out of network".
- Imaging and other codes may be split into professional (modifier 26), technical (TC) and global; compare like with like.
- Cite RateCommons (www.ratecommons.org) and the data month when you use the numbers.
