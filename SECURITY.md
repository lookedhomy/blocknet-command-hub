# Security

Blocknet Command Hub is a non-custodial reader and quote page. It is not an exchange, a custodian, or a token issuer.

## What the app never does

- It never asks for, stores, or transmits a private key or a seed phrase. Signing happens inside the visitor's wallet.
- It does not deploy or call a custom smart contract written for this repository. Solana swaps are Jupiter order transactions. EVM swaps are the LI.FI `transactionRequest` returned for an allowlisted pair. Native Bitcoin quotes are the LI.FI PSBT, shown unchanged. The hub does not edit or broadcast that PSBT.
- It refuses an EVM quote whose calldata is an ERC-20 `approve` with an unlimited allowance (selector `095ea7b3` and a max-sized amount). A normal swap or a finite approval can still be signed in the wallet. Read the wallet prompt before confirming.
- It does not send an integrator fee to a placeholder, a zero address, a known stablecoin mint, or any address the operator did not set. If `NEXT_PUBLIC_EVM_FEE_WALLET` or `NEXT_PUBLIC_SOL_FEE_WALLET` is empty or rejected, that quote is built at 0% and the badge says `0% fee — integrator wallet not configured yet`.
- It discards a quote when a fee was requested and the upstream response does not echo that exact recipient. The page does not claim a 1.00% fee for a transaction that dropped it.
- Jupiter referral fees below 50 bps are not sent. Jupiter's minimum would reject them.
- Bitcoin and other non-EVM source quotes do not attach the EVM fee wallet. Those quotes stay at 0% with a label that says so.
- Visitors cannot choose the upstream URL, the fee recipient, or the token mint. Quote routes use a fixed asset catalog.

## Cache and upstream load

Public market, pool, node, and chain routes keep a server-side fresh window of 45 seconds. `?refresh=1` is ignored. A failed read is remembered for 12 seconds so a burst of errors does not retry immediately. Swap quotes are cached for 20 seconds per pair, amount, wallet, and fee recipient, and upstream quote calls are spaced at least 1.5 seconds apart.

## Browser headers

Responses set:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `X-Frame-Options: DENY`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Powered-By` is disabled

There is no strict `Content-Security-Policy`. Next.js and WalletConnect load scripts that a tight `script-src` would block, and a policy that pretends to lock those scripts down would be false. Treat the page as a public web app that talks to wallet extensions.

## Dependency review

`npm audit` reports findings in transitive packages pulled in by the wallet libraries. Those findings are not silenced and `npm audit fix --force` is not part of the build. Review `package-lock.json` before you deploy your own copy.

## Disclosure

Report a vulnerability through a GitHub security advisory on [lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub), or open a public issue if the repository has no private advisory yet. Please include the file, the request that shows the problem, and whether a quote or a signature is involved. Do not send a seed phrase or a private key.

This project has no security contact email. Do not invent one.
