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
- `GET /api/chains` — latest Blocknet blocks beside public Solana, Ethereum, Base, and Arbitrum blocks
- `GET /api/overview` — all of the above, plus implied market cap and daily emission

SafeTrade is requested with a browser User-Agent. If Cloudflare blocks that direct read, the server retries through the public Jina reader (`https://r.jina.ai/`) and accepts the body only when the relay's final URL matches the SafeTrade endpoint and the JSON matches the expected shape.

Implied market cap is emitted supply times last price. Daily emission in USD is 288 blocks (the 300-second target) times the block reward times last price.

## Trade

The Trade tab quotes allowlisted pairs without taking custody. Solana pairs use Jupiter's public order API. EVM and cross-chain pairs, including native BTC, use LI.FI. Quotes work before a wallet is connected. A transaction is built only after the matching wallet is connected, and the visitor signs it in that wallet.

The integrator fee defaults to 100 bps (1.00%). EVM quotes use `0xf13a411b288a584D6A4181903857Ba971232D6E3` when `NEXT_PUBLIC_EVM_FEE_WALLET` is empty, and only after LI.FI echoes that address. Solana quotes stay at 0% until `NEXT_PUBLIC_SOL_FEE_WALLET` is a Jupiter referral account. See `.env.example` and `SECURITY.md`.

Native Blocknet Privacy (BNT) is not part of those swap routes. The tab warns that BNT is its own chain, then offers a SOL, ETH, BTC, or USDC preset into USDT and a fill estimate against the live SafeTrade BNT/USDT asks. The order itself is placed on SafeTrade.

## Launch & List

The Launch & List tab lets a connected wallet list an existing Solana SPL mint or an Ethereum, Base, or Arbitrum ERC-20. The server reads the mint or contract and a public market feed (Dexscreener, then GeckoTerminal when Dexscreener has no price). It stores the listing and opens `/token/[chain]/[address]`. A standard listing is free.

The same tab can create a token in the visitor's wallet:

- Solana uses Token program instructions (`initializeMint2`, an associated token account, `mintTo`, and optional authority revokes). The mint key is generated in the browser, partially signs the transaction, and is not sent to the server.
- Base, Ethereum, and Arbitrum deploy the fixed-supply bytecode compiled from `contracts/FixedSupplyERC20.sol`. The whole supply goes to the deployer. There is no owner and no mint function. The wallet shows the gas.

An optional boost is a separate transfer the visitor can leave unchecked: 0.005 SOL to `hBamFv4w33vxdRY2HrsqeK39GKUtge8APzGpnyqAMWd`, or 0.0005 ETH to `0xf13a411b288a584D6A4181903857Ba971232D6E3`. The Solana address is not a Jupiter referral account. Do not put it in `NEXT_PUBLIC_SOL_FEE_WALLET`.

Each token page shows live price, change, volume, liquidity, and FDV when a pool exists, and `—` when it does not. The swap widget quotes that token against the native coin or USDC on the same chain. Solana uses Jupiter. EVM uses LI.FI, with the same 1% integrator fee. Bid and ask ladders are shown only for the native BNT/USDT SafeTrade book. Other pages say there is no public order book and link to pool-seeding sites. A button draws a 1600×900 announcement card in the browser and copies a post that links back to the token page.

The Markets tab pins native BNT, then lists community tokens. Filters cover chain and the categories AI, PoW, Privacy, DeFi, and Other.

Listings persist in Postgres when `DATABASE_URL` is set (`cursor-app.json` declares that database). A local run without that variable uses embedded Postgres in `.pglite/` during development and memory during `next start`.

## Aggregator API

These routes are read-only, cached for about 45 seconds, and rate limited:

- `GET /api/v1/pairs` — active markets, including `BNT_USDT` and community listings
- `GET /api/v1/tickers` — CoinGecko-shaped tickers (`ticker_id`, `base_currency`, `target_currency`, `last_price`, `base_volume`, `target_volume`, `bid`, `ask`, `high`, `low`). A ticker is omitted when no live price was read
- `GET /api/v1/orderbook?ticker_id=BNT_USDT` — CoinGecko-shaped `bids` and `asks`. Other ticker ids return empty arrays. The hub does not invent depth for an AMM pool

The Markets tab links to the same routes.

## Road to $5M, mining commands, and Faraday

Implied spot market cap is emitted supply times the live SafeTrade last price. Bid-support and ask-clearing caps use the depth-weighted visible bid and ask books. The zone table includes the bid book, the top-of-book mid, and asks up to +10%, +25%, and +50%. A zone the returned book does not reach stays blank. Each of $1M, $2M, $3M, and $5M shows the BNT price that would produce that cap at today's emitted supply, and the progress of the live cap toward it. The sell-wall figures sum the visible SafeTrade asks up to +10%, +25%, +50%, and +100% from the last price. If the returned book does not reach that price, the cell stays `—`.

The mining tab keeps the published Seine CPU hashrates. Single GPU, multi-GPU, and Octominer presets start blank. Daily BNT at a market-cap milestone is today's estimated BNT times that milestone divided by today's emitted supply. The command box accepts a wallet or `ADDRESS?memo=MEMO` and prints seine's `--address` and `--payout-memo` flags for Linux, PowerShell, and a HiveOS flight sheet. The pool port is the live bntpool value when the feed has one, and otherwise the documented `bntpool.com:3333`. When bntpool is above half of reported network hashrate, the tab says so and links to other pools and the solo node.

The Faraday tab keeps the live countdown to height 103,680, the one-year window, a longer local checklist, and a 1600×900 countdown card drawn in the browser.

## Cross-chain monitor

The Cross-chain tab places the latest Blocknet blocks and SafeTrade prints beside live Solana, Ethereum, Base, and Arbitrum blocks from public RPCs. It is a monitor. Native BNT does not move onto those chains. A second save of the same token still returns 409. Naming a lister or payer, or saving a description, website, or category other than Other, requires a wallet signature over that exact text. A listing with no signature is filed under Other with no custom text, and one later signature can fill that blank row. The community list stops at 500 tokens. Listed-token quotes use the decimals read from the contract.

## Featured payments

The Treasury tab reads Ethereum, Base, Arbitrum, and Solana balances for the public marketing wallets. Those wallets are separate from the DEX fee wallet. The burn section shows the standard EVM address `0x000000000000000000000000000000000000dEaD` and does not invent a BNT burn figure. A second save of the same token returns 409. A boost, featured, or launch-kit transaction hash can be used once. The paying wallet also signs a message that includes that hash. A typed address is not accepted.

Launch and Markets show two optional prices: a featured slot of 0.01 SOL or 0.001 ETH, and a launch kit of 0.03 SOL or 0.003 ETH. Both pay the same public wallets as the listing boost. The server records the order only after the chain shows that transfer. A checked token can be marked boosted. The kit text is generated in the browser for the founder to copy. The hub does not file CoinGecko or MiningPoolStats forms.

## Open source

The public source tree is published for review at [github.com/lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub). `AI-AUDIT-GUIDE.md` maps the wallet, quote, and fee files and includes a prompt for an outside audit. The header and footer link to that repository.

The emission curve is the schedule in `blocknetprivacy/core` `miner.go`: a monthly step every 8,640 blocks,

`reward(month) = (723.25093035 - 2) * exp(-0.75 * month / 12) + 2`

for months 0 through 47, then a permanent 2 BNT tail from month 48 (height 414,720). Rewards truncate to the atomic unit (1e-8 BNT). Height 0 emits nothing. Supply progress uses the chain's 100M target denominator. Summing the curve through the last pre-tail block is about 98.56M BNT.

Mining presets use Seine hashrates (EPYC Zen 5 97.1 H/s, M4 Max 30.9 H/s, Xeon 8488C 26.0 H/s). Watts in the comparison are labeled assumptions. The Faraday checklist is stored in the visitor's browser only.

IBM Plex and Syne are bundled as latin WOFF2 files under the SIL Open Font License. The license texts sit next to the font files.
