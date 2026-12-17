# Blocknet Command Hub

Community terminal for **Blocknet Privacy** (ticker **BNT** on SafeTrade). It is not Bancor (BNT) and not legacy Blocknet DX (BLOCK).

The hub shows a live BNT/USDT market, network and emission figures, a mining yield calculator, the Faraday upgrade countdown, and a directory of project links. It does not invent missing numbers. Each source is labeled with the time it was fetched, or marked stale when a refresh fails.

## Run

```bash
npm install
npm test
npm run typecheck
npm run build
npm start
```

Open the local URL `next start` prints.

## Data

Server routes proxy the upstreams and keep an in-memory cache of about 45 seconds:

- `GET /api/market` — SafeTrade ticker, depth, trades, daily k-line, and currency info
- `GET /api/pool` — bntpool stats and info
- `GET /api/nodes` — Blocknet Node Map stats
- `GET /api/chain` — Blocknet Explorer stats plus the latest block
- `GET /api/overview` — all of the above, plus implied market cap and daily emission

SafeTrade is requested with a browser User-Agent. If Cloudflare blocks that direct read, the server retries through the public Jina reader (`https://r.jina.ai/`) and accepts the body only when the relay's final URL matches the SafeTrade endpoint and the JSON matches the expected shape.

Implied market cap is emitted supply times last price. Daily emission in USD is 288 blocks (the 300-second target) times the block reward times last price.

## Trade

The Trade tab quotes allowlisted pairs without taking custody. Solana pairs use Jupiter's public order API. EVM and cross-chain pairs, including native BTC, use LI.FI. Quotes work before a wallet is connected. A transaction is built only after the matching wallet is connected, and the visitor signs it in that wallet.

The integrator fee defaults to 100 bps (1.00%) and is sent only when the matching public fee wallet is set. An empty wallet quotes at 0% and the quote shows `0% fee — integrator wallet not configured yet`. See `.env.example` and `SECURITY.md`.

Native Blocknet Privacy (BNT) is not part of those swap routes. The tab warns that BNT is its own chain, then offers a SOL, ETH, BTC, or USDC preset into USDT and a fill estimate against the live SafeTrade BNT/USDT asks. The order itself is placed on SafeTrade.

## Open source

The public source tree is published for review at [github.com/lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub). `AI-AUDIT-GUIDE.md` maps the wallet, quote, and fee files and includes a prompt for an outside audit. The header and footer link to that repository.

The emission curve is the schedule in `blocknetprivacy/core` `miner.go`: a monthly step every 8,640 blocks,

`reward(month) = (723.25093035 - 2) * exp(-0.75 * month / 12) + 2`

for months 0 through 47, then a permanent 2 BNT tail from month 48 (height 414,720). Rewards truncate to the atomic unit (1e-8 BNT). Height 0 emits nothing. Supply progress uses the chain's 100M target denominator. Summing the curve through the last pre-tail block is about 98.56M BNT.

Mining presets use Seine hashrates (EPYC Zen 5 97.1 H/s, M4 Max 30.9 H/s, Xeon 8488C 26.0 H/s). Watts in the comparison are labeled assumptions. The Faraday checklist is stored in the visitor's browser only.

IBM Plex and Syne are bundled as latin WOFF2 files under the SIL Open Font License. The license texts sit next to the font files.
