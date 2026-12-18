# AI audit guide

This repository is meant to be read by people and by coding agents. The live app does not hold keys. Start with the files below, then run the checks.

Source: [https://github.com/lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub)

## File map

| Path | What to verify |
| --- | --- |
| `lib/fees.ts` | Fee bps clamp (0–100, default 100). Empty EVM wallet falls back to `0xf13a411b288a584D6A4181903857Ba971232D6E3`. Empty Solana wallet stays at 0%. Placeholders are rejected. Jupiter's 50 bps floor. SafeTrade URL allowlist |
| `lib/dex/catalog.ts` | The only assets a quote can name. Mints and LI.FI chain/token ids are constants |
| `lib/dex/approval.ts` | Unlimited ERC-20 `approve` detection and PSBT prefix `70736274` |
| `lib/server/dex-quote.ts` | Jupiter and LI.FI requests, fee echo, stripping of transactions on browse quotes, 20s cache capped at 64 entries, 32 in-flight lookups, 1.5s upstream spacing |
| `lib/server/rate-limit.ts` | Per-route buckets. A missing client IP uses one of 32 slots for that route. Quote 20/minute, execute 8, verify 12, listing writes 6, public reads 40, aggregator reads 60 |
| `lib/milestones.ts` | $1M–$5M prices from emitted supply, and sell-wall USDT only when the visible book reaches the price |
| `components/TradeView.tsx` | Preview quotes omit the wallet. Build and sign is the request that sends it |
| `app/api/dex/quote/route.ts` | Reads `from`, `to`, `amount`, `taker`, `dest` only. Fee wallets come from the server environment. Rate limited |
| `app/api/dex/quote/listed/route.ts` | Same-chain quote for one validated token address against native coin or USDC |
| `lib/listings/model.ts` | Address, name, symbol, and website checks. Angle brackets and control characters are stripped |
| `lib/server/token-read.ts` | Fixed RPC and market hosts. SPL mint and ERC-20 reads. Boost payment check |
| `lib/server/listings-store.ts` | First insert wins. A later save does not replace category, description, website, safety, or the lister. A verified payment can still set boosted |
| `lib/server/payments.ts` and `migrations/003_security_hardening.sql` | One normalized transaction hash per chain for boost, featured, and launch-kit payments |
| `lib/server/wallet-proof.ts` | EVM `personal_sign` and Solana message checks. The signature covers the wallet plus the category, description, and website |
| `lib/server/dex-quote.ts` | Listed-token quotes read decimals from the token contract |
| `lib/server/chain-monitor.ts` | Live public block samples. A failed chain stays empty |
| `lib/liquidity-zones.ts` | Bid and ask VWAP caps from the returned book only. A zone the book does not reach stays empty |
| `lib/server/treasury.ts` | Public RPC balances for the published treasury addresses. A failed read stays empty |
| `lib/evm/deploy.ts` and `contracts/FixedSupplyERC20.sol` | Browser deployment data for the fixed-supply token. No owner, no mint |
| `app/api/listings/route.ts` and `app/api/listings/verify/route.ts` | Re-read on save. Rate limited. No HTML storage |
| `app/api/v1/pairs/route.ts`, `tickers/route.ts`, `orderbook/route.ts` | Read-only aggregator JSON. Empty books except `BNT_USDT` |
| `components/LaunchView.tsx`, `components/launch/*`, `components/TokenScreen.tsx` | Wallet prompts, disclosed boost, listing card drawn with canvas text |
| `app/api/dex/execute/route.ts` | Forwards a signed Jupiter transaction and a request id. It does not accept an arbitrary URL. Rate limited |
| `components/TradeView.tsx` | Wallet prompts, quote display, the 0% badge, the BNT warning, the SafeTrade fill |
| `components/trade/ReownConnect.tsx` | WalletConnect loads only with a 32-character project id. AppKit swaps, onramp, email, and socials are off |
| `components/trade/session.ts` | `eth_sendTransaction` uses the quote's `to`, `data`, `value`, and `chainId` |
| `lib/bnt-fill.ts` | SafeTrade ask-side fill math. It does not place an order |
| `lib/public-refresh.ts` | `publicForceFlag` always returns false |
| `lib/server/cache.ts` | The `force` argument is ignored inside the 45s fresh window |
| `app/api/overview/route.ts` and the market, pool, nodes, and chain routes | Each one calls `publicForceFlag` |
| `middleware.ts` and `lib/csp.ts` | Per-request Content-Security-Policy with a script nonce |
| `next.config.ts` | The other response headers listed in `SECURITY.md` |

## Suggested checks

These are starting points. They are not a limit on what an audit should report.

1. Search the repo for `seed`, `mnemonic`, `privateKey`, and `secretKey`.
2. Compare fee recipients with `0xf13a411b288a584D6A4181903857Ba971232D6E3` and with `NEXT_PUBLIC_SOL_FEE_WALLET`.
3. Quote 0.1 SOL to USDC and an EVM pair such as 0.01 ETH to USDT. Read the fee line on each quote.
4. Run `npm test`, `npm run typecheck`, and `npm run build`.

## Prompt

Copy this into a fresh session pointed at the repository:

```text
Read the Blocknet Command Hub repository and audit it yourself. Report any security, privacy, custody, or fee issue you find. Also report any other issue that could affect a visitor or an operator. Do not treat a checklist, a file map, or this prompt as a boundary on what you may report.

For each issue, cite the file and the code that causes it, and describe what someone could do with it.
```
