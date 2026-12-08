# Solana Token Radar Agent

**Track:** AI Agents · **Event:** CoinGecko × Superteam "Long Tail" Solana hackathon (theme: *learn from CoinGecko data and execute on Solana*)

*Built from Dec 1, 2026 for the Long Tail hackathon. Everything in this repository was built during the hackathon window.*

An agent that watches trending and newly created Solana DEX pools, checks every token against CoinGecko's onchain data **and** the Solana chain itself, filters out the risky ones, and writes a short plain-English daily brief. It ships with a dark local web UI.

## Screenshots

| Dashboard | Token drawer: Holder check |
|---|---|
| ![Dashboard](screens/06-holders-column.png) | ![Holder check](screens/05-holder-check-drawer.png) |

| Whale-heavy filter | Token detail (CoinGecko + Solana cross-check) |
|---|---|
| ![Whale-heavy filter](screens/07-whale-heavy-filter.png) | ![Token detail](screens/03-token-detail.png) |

## The agent loop

1. **Observe**: pull trending and new pools for the `solana` network from CoinGecko's onchain API.
2. **Verify**: for each token, read CoinGecko token info and top holders, then read the mint account directly from Solana RPC.
3. **Decide**: rule-based risk score 0-100. Every point maps to a visible flag with its source. Score >= 40 is *filtered*, 20-39 is *caution*, below 20 is *passed*.
4. **Report**: a rule-based plain-English brief (no LLM, no external key). It describes market structure only: no predictions, no advice.

## How CoinGecko API is used

CoinGecko data is the core of the product: it supplies the candidate pools and most of the signals in the risk score and the brief. Pro API (Analyst plan), base URL `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=1h` | trending pools, liquidity, volume, price change, buy/sell counts |
| `/onchain/networks/solana/new_pools?include=base_token,quote_token,dex` | freshly created pools |
| `/onchain/networks/solana/tokens/{mint}/info` | GT Score, holder count and distribution, mint/freeze flags, honeypot flag, developer holding, socials |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=20` | top 20 holder wallets with labels (LP wallets are labelled) and % of supply |

A key-free example of the first API call (request + trimmed response) is in [`samples/first-call.json`](samples/first-call.json). A sample brief is in [`samples/daily-brief-example.md`](samples/daily-brief-example.md).

## How Solana is used

Plain JSON-RPC against Solana mainnet (no SDK, no key needed on the public endpoint):

- `getMultipleAccounts` (`jsonParsed`): one batched call for all mints. Reads **mint authority**, **freeze authority**, **supply**, decimals, token program and **Token-2022 extensions** (permanent delegate, transfer hook, transfer fee, pausable, default-frozen).
- `getTokenLargestAccounts` (on demand / own RPC): largest token accounts as % of supply. Available from a button in the token drawer, and for every token if you set `SOLANA_RPC_URL`. The public `api.mainnet-beta.solana.com` endpoint rate-limits it heavily, so the UI shows a clear message when that happens.

Where the two meet: on-chain facts feed the score directly (active mint/freeze authority, dangerous Token-2022 extensions), CoinGecko's mint/freeze flags are **cross-checked** against the chain (a mismatch is flagged), and on-chain supply × pool price is shown next to CoinGecko's FDV.

## Risk score

Each flag adds points; the total is capped at 100. Examples (see `server/risk.js` for all):

| Signal | Source | Points |
|---|---|---|
| Mint authority still active | Solana RPC | 25 |
| Freeze authority active | Solana RPC | 20 |
| Token-2022 permanent delegate | Solana RPC | 30 |
| Pool liquidity < $10k / $10k-$50k | CoinGecko | 25 / 15 |
| Pool younger than 6 h | CoinGecko | 10 |
| Honeypot flag | CoinGecko | 60 |
| Whale-heavy holders (see Holder Check) | CoinGecko top holders | 20 (25 if severe) |

## Holder Check (new feature, built Dec 7, 2026)

Code: `server/holders.js`.

- Uses CoinGecko `top_holders?holders=20` plus `/info` (holder count, developer holding).
- **Raw top-10** = share of the 10 largest wallets, including LP/pool wallets. **Adjusted top-10** = the 10 largest wallets that are *not* labelled LP/pool/liquidity.
- Flags (thresholds picked from real scans of ~25 Solana tokens: healthy trending tokens had an adjusted top-10 of ~14-26% and a largest non-LP wallet of 2-7%):
  - **whale-heavy**: adjusted top-10 >= 40% **or** largest non-LP wallet >= 15% (+20 risk; +25 if >= 60% / >= 30%)
  - **elevated**: adjusted top-10 >= 30% **or** largest non-LP wallet >= 10% (+8 risk)
  - **developer holding** >= 10% (+10 risk)
- UI: Holders column and badge, "Whale-heavy" filter chip, a Holder check section in the token drawer (raw vs adjusted bars, top-20 stacked bar, LP wallets greyed and marked "excluded"), and a holder paragraph in the daily brief.
- Caveat: an unlabelled large wallet may be a vault, treasury or bridge custody, so a flag is a data signal, not a verdict. When one LP-labelled wallet holds nearly all of the supply, the adjusted share can look very low (for example a bridged token showed 100% raw and 0.3% adjusted).

## Run it

Needs Node 20+ and your own CoinGecko API key (Analyst plan / Pro API). No npm dependencies are required to run the app.

```bash
git clone <YOUR_REPO_URL> && cd token-radar
export COINGECKO_API_KEY=...        # or: cp .env.example .env  and fill it in (.env is git-ignored)
./run.sh                            # starts the UI in the background: http://127.0.0.1:4177
npm run brief                       # one-off scan, prints the brief to the terminal
bash scripts/first-call.sh          # saves a key-free "first API call" example to samples/
```

Stop it with `kill $(cat logs/server.pid)`. Optional env: `PORT` (default 4177), `SOLANA_RPC_URL` (your own Solana RPC). Logs go to `logs/server.log`, scans to `data/` (daily briefs in `data/briefs/`).

`scripts/screenshot.mjs` and the two video-recording scripts need `npm install` (playwright-core) plus a Chrome/Chromium binary; the recording scripts also expect a 1920x1080 Xvfb display on `:97`.

## Changelog

- **Dec 8, 2026**: README prepared for submission; `.gitignore` fixed so `.env.example` is included while every real `.env` file stays ignored.
- **Dec 7, 2026**: Holder Check feature (above). Footer now says `getTokenLargestAccounts` is on demand / own RPC. Name blocklist extended so crude token names are masked. Pool column folded into the token cell.
- **Dec 2-4, 2026**: first build: trending/new pools, token info, Solana RPC mint checks, risk score, daily brief, web UI.

## Safety

The API key is only read from the environment, only sent as a request header, and never logged, stored, returned by the API or rendered in the UI. `.env` is git-ignored. Nothing here is financial advice.

## Limitations

- Scoring is heuristic and can be wrong. Wrapped or bridged tokens (for example with a legitimate mint authority) can be flagged too.
- New pools often have no holder data yet; they show `n/a` and get no holder points.
- Public Solana RPC rate limits `getTokenLargestAccounts`.
- The brief is generated from templates, not by a language model.
- The web UI is a local app; there is no public deployment.
