# Security

Blocknet Command Hub is a non-custodial reader and quote page. It is not an exchange, a custodian, or a token issuer.

## What the app never does

- It never asks for, stores, or transmits a private key or a seed phrase. Signing happens inside the visitor's wallet.
- Swap routes do not submit a transaction themselves. Solana swaps are Jupiter order transactions signed in the visitor's wallet. EVM swaps are the LI.FI `transactionRequest` returned for an allowlisted pair, or for a same-chain token the visitor already named. Native Bitcoin quotes are the LI.FI PSBT, shown unchanged. The hub does not edit or broadcast that PSBT.
- The token creator is also signed in the visitor's wallet. Solana creation uses standard Token program instructions. The mint keypair is generated in the browser and is not uploaded. EVM creation deploys the bytecode in `lib/evm/fixed-supply-erc20.json`, compiled from `contracts/FixedSupplyERC20.sol`. That contract mints a fixed supply to the deployer and has no owner and no mint function. The page does not invent a gas price. The wallet shows it.
- It refuses an EVM quote whose calldata is an ERC-20 `approve` with an unlimited allowance (selector `095ea7b3` and a max-sized amount). A normal swap or a finite approval can still be signed in the wallet. Read the wallet prompt before confirming.
- It does not send an integrator fee to a placeholder, a zero address, or a known stablecoin mint. When `NEXT_PUBLIC_EVM_FEE_WALLET` is empty, EVM quotes use the published recipient `0xf13a411b288a584D6A4181903857Ba971232D6E3`. A rejected override quotes at 0% with the badge `0% fee — integrator wallet not configured yet`. `NEXT_PUBLIC_SOL_FEE_WALLET` stays empty until a Jupiter referral account is set, and those Solana quotes stay at 0%.
- It discards a quote when a fee was requested and the upstream response does not echo that exact recipient. The page does not claim a 1.00% fee for a transaction that dropped it.
- Jupiter referral fees below 50 bps are not sent. Jupiter's minimum would reject them.
- Bitcoin and other non-EVM source quotes do not attach the EVM fee wallet. Those quotes stay at 0% with a label that says so.
- A price preview does not send the connected wallet. The address is added only when the visitor clicks Build and sign, because that request is what asks Jupiter or LI.FI for a transaction. Native BTC still needs that wallet on the build request, because LI.FI prices it from the wallet's own UTXOs.
- Visitors cannot choose the upstream host or the fee recipient. Catalog quotes use a fixed asset list. A token-page quote accepts one validated SPL mint or EVM address and prices it only against that chain's native coin or USDC. The request does not accept an arbitrary RPC URL.
- A lister or payer address is stored only after the server checks a wallet signature for that exact listing or payment. A typed address is not proof. A category other than Other, a description, or a website is stored only when that signature covers those exact fields. A listing with no signature is filed under Other with no description and no website. A later signature can fill that blank row once. After the row has a lister, description, or website, another save returns 409 and leaves it unchanged. A payment hash without a matching signature is rejected and nothing is saved. After a valid signature, a payment the chain does not show still saves the listing without the boost. The community listing table stops at 500 rows. A listed-token swap quote reads decimals from the token contract and does not use a decimals value sent by the browser.
- Listing text is stored as plain text. Control characters and angle brackets are stripped. A website must be `https` with no userinfo. The server re-reads the token before the first save and does not trust a name sent by the browser when the chain or a market feed already has one. A second save for the same chain and address returns 409 and leaves the stored category, description, website, safety report, and lister unchanged. Verify is limited to 12 writes a minute and listing saves to 6. The optional boost is 0.005 SOL to `hBamFv4w33vxdRY2HrsqeK39GKUtge8APzGpnyqAMWd` or 0.0005 ETH to `0xf13a411b288a584D6A4181903857Ba971232D6E3`. That Solana address is a plain transfer recipient. It is not placed in `NEXT_PUBLIC_SOL_FEE_WALLET`.
- Boost, featured, and launch-kit payments are claimed once per chain. EVM hashes are stored lowercase and Solana signatures are stored unchanged. A reused hash returns 409. The marketing treasury addresses are separate from these fee wallets.
- `GET /api/v1/pairs`, `GET /api/v1/tickers`, and `GET /api/v1/orderbook` are read-only. They share a 60-request minute limit and the 45-second market cache. `BNT_USDT` depth comes from SafeTrade. Every other order book is empty. The routes do not fill in a price or a ladder.

## Cache and upstream load

Public market, pool, node, chain, overview, and `/api/v1` routes each have their own per-visitor limit. A request with no client IP is placed in one of 32 slots for that route, so it does not share a bucket with a different route. The slots are a hash of the user agent and language, capped so a rotating header cannot create unlimited keys. Public market, pool, node, and chain routes keep a server-side fresh window of 45 seconds. `?refresh=1` is ignored. A failed read is remembered for 12 seconds so a burst of errors does not retry immediately. Swap quotes are cached for 20 seconds per pair, amount, wallet, and fee recipient. That cache keeps at most 64 entries and drops the least recently used. At most 32 quote lookups run at once. Upstream quote calls are spaced at least 1.5 seconds apart. `GET /api/dex/quote` and `GET /api/dex/quote/listed` allow 20 requests per minute per client address, and `POST /api/dex/execute` allows 8. Listing checks allow 12 and listing saves allow 6. Public aggregator reads allow 60. The address table itself keeps at most 2,000 entries. The client address is `x-real-ip` when that header is one IP, otherwise the last hop of `x-forwarded-for`.

On-chain reads use fixed hosts: Solana mainnet-beta, Ethereum `ethereum.reth.rs`, Base `mainnet.base.org`, Arbitrum `arb1.arbitrum.io`, Dexscreener, and GeckoTerminal. The token address is the only visitor-controlled part of those URLs, and it is checked before the request. Dexscreener images are not rendered.

## Browser headers

Responses set:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `X-Frame-Options: DENY`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Powered-By` is disabled

Each document response also sets `Content-Security-Policy`. The policy is built per request with a nonce. `script-src` is `'self'`, that nonce, and `'strict-dynamic'`. It does not allow `'unsafe-inline'` or `'unsafe-eval'`. Next.js reads the nonce from the request policy and stamps its scripts. `style-src` allows same-origin stylesheets and the same nonce. `style-src-attr` allows inline style attributes because the depth and share bars set their width that way. `connect-src` and `frame-src` allow this origin plus WalletConnect and Reown hosts, and the public RPCs the wallet modal uses. `frame-ancestors` is `'none'`. `upgrade-insecure-requests` is added only on HTTPS. Phantom and other injected wallets run as browser extensions, which apply their provider outside this page policy.

## Dependency review

`npm audit` reports findings in transitive packages pulled in by the wallet libraries. Those findings are not silenced and `npm audit fix --force` is not part of the build. Review `package-lock.json` before you deploy your own copy.

## Disclosure

Report a vulnerability through a GitHub security advisory on [lookedhomy/blocknet-command-hub](https://github.com/lookedhomy/blocknet-command-hub), or open a public issue if the repository has no private advisory yet. Please include the file, the request that shows the problem, and whether a quote or a signature is involved. Do not send a seed phrase or a private key.

This project has no security contact email. Do not invent one.
