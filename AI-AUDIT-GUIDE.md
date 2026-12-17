# AI audit guide

This repository is meant to be read by people and by coding agents. The live app does not hold keys. Start with the files below, then run the checks.

Source: [https://github.com/lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub)

## File map

| Path | What to verify |
| --- | --- |
| `lib/fees.ts` | Fee bps clamp (0–100, default 100), wallet validation, 0% when a wallet is missing, Jupiter's 50 bps floor, SafeTrade URL allowlist |
| `lib/dex/catalog.ts` | The only assets a quote can name. Mints and LI.FI chain/token ids are constants |
| `lib/dex/approval.ts` | Unlimited ERC-20 `approve` detection and PSBT prefix `70736274` |
| `lib/server/dex-quote.ts` | Jupiter and LI.FI requests, fee echo, stripping of transactions on browse quotes, 20s cache, 1.5s upstream spacing |
| `app/api/dex/quote/route.ts` | Reads `from`, `to`, `amount`, `taker`, `dest` only. Fee wallets come from the server environment |
| `app/api/dex/execute/route.ts` | Forwards a signed Jupiter transaction and a request id. It does not accept an arbitrary URL |
| `components/TradeView.tsx` | Wallet prompts, quote display, the 0% badge, the BNT warning, the SafeTrade fill |
| `components/trade/ReownConnect.tsx` | WalletConnect loads only with a 32-character project id. AppKit swaps, onramp, email, and socials are off |
| `components/trade/session.ts` | `eth_sendTransaction` uses the quote's `to`, `data`, `value`, and `chainId` |
| `lib/bnt-fill.ts` | SafeTrade ask-side fill math. It does not place an order |
| `lib/public-refresh.ts` | `publicForceFlag` always returns false |
| `lib/server/cache.ts` | The `force` argument is ignored inside the 45s fresh window |
| `app/api/overview/route.ts` and the market, pool, nodes, and chain routes | Each one calls `publicForceFlag` |
| `next.config.ts` | The response headers listed in `SECURITY.md` |

## Checklist

1. Search the repo for `seed`, `mnemonic`, `privateKey`, and `secretKey`. Signing uses the injected provider or a wallet modal. No key material is read.
2. Confirm `NEXT_PUBLIC_EVM_FEE_WALLET` and `NEXT_PUBLIC_SOL_FEE_WALLET` are the only fee recipients, and that empty, placeholder, zero, and known-mint values produce `bps: 0`.
3. Confirm a Jupiter quote with a configured referral account throws when `referralAccount` in the response is different.
4. Confirm a LI.FI quote with a distribution fee throws when `feeCosts[].feeSplit.recipients[].walletAddress` does not contain that receiver.
5. Confirm Bitcoin quotes set `executable: false` and keep the PSBT data as returned.
6. Confirm `isUnlimitedErc20Approval` rejects max allowances and that the LI.FI path throws before returning that calldata.
7. Confirm quote URLs are `https://api.jup.ag/swap/v2/order` and `https://li.quest/v1/quote` plus catalog fields. There is no visitor-supplied host.
8. Confirm `?refresh=1` cannot skip the 45 second cache.
9. Quote 0.1 SOL to USDC with the fee wallets unset and read the badge `0% fee — integrator wallet not configured yet`.
10. Run `npm test`, `npm run typecheck`, and `npm run build`.

## Prompt

Copy this into a fresh session pointed at the repository:

```text
Audit the Blocknet Command Hub repository for custody and fee honesty. Read SECURITY.md and AI-AUDIT-GUIDE.md first, then lib/fees.ts, lib/dex/catalog.ts, lib/dex/approval.ts, lib/server/dex-quote.ts, app/api/dex/quote/route.ts, app/api/dex/execute/route.ts, components/TradeView.tsx, and lib/public-refresh.ts.

Report only issues you can point at in the code:
- any path that reads a private key or seed phrase
- any path that sends an integrator fee to an address other than NEXT_PUBLIC_EVM_FEE_WALLET or NEXT_PUBLIC_SOL_FEE_WALLET
- any path that shows a 1.00% fee when the upstream quote did not echo that recipient
- any path that broadcasts or rewrites a Bitcoin PSBT
- any path that submits an unlimited ERC-20 approval
- any path that lets a visitor choose the upstream URL
- any path that lets ?refresh=1 bypass the 45 second public cache

Quote the function and the condition. If a check holds, say which function makes it hold. Do not suggest a placeholder fee address.
```
