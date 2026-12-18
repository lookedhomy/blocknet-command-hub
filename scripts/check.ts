import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { listingBookFull } from "../lib/chain-monitor";
import { parseEvmBlock, parseSolanaBlock } from "../lib/foreign-block";
import { fillAsks } from "../lib/bnt-fill";
import { isPsbtHex, isUnlimitedErc20Approval } from "../lib/dex/approval";
import { blockRewardBnt, emittedSupplyBnt, getBlockRewardAtomic, totalEmittedAtomic } from "../lib/emission";
import { contentSecurityPolicy } from "../lib/csp";
import { fixedSupplyDeployData } from "../lib/evm/deploy";
import { DEFAULT_EVM_FEE_WALLET, LISTING_FEE_SOL_WALLET, configuredFeeBps, evmFeeWallet, feePlan, integratorName, safeTradeUrl, solFeeWallet, walletConnectProjectId } from "../lib/fees";
import { decodeAbiText, decodeAbiUint } from "../lib/listings/abi";
import { parseSplMint } from "../lib/listings/mint";
import { normalizeAddress, plainText, tokenSymbol } from "../lib/listings/model";
import { quoteListed } from "../lib/server/dex-quote";
import { LruMap } from "../lib/server/lru";
import { liquidityReadout } from "../lib/liquidity-zones";
import { milestoneRows, sellWall } from "../lib/milestones";
import { normalizePaymentTx } from "../lib/payments";
import { minerCommands, parsePayout } from "../lib/miner-command";
import { clientAddress, routeBucket, slidingWindow } from "../lib/server/rate-limit";
import { summarizeBook } from "../lib/market-math";
import { dailyYield, projectYield } from "../lib/mining";
import { blockTxHashes, parseBlock, parseExplorerStats, parseTicker } from "../lib/parse";
import { signatureMatches } from "../lib/server/wallet-proof";
import { listingProofMessage } from "../lib/wallet-proof";
import { publicForceFlag } from "../lib/public-refresh";

const month9 = getBlockRewardAtomic(84144n);
assert.equal(month9.toString(), "41295639243");
assert.equal(blockRewardBnt(48 * 8640), 2);
assert.equal(getBlockRewardAtomic(0n).toString(), "72325093035");

const supplyAtomic = totalEmittedAtomic(84144n);
assert.equal(supplyAtomic.toString(), "4704107498480880");
assert.ok(Math.abs(emittedSupplyBnt(84144) - 47041074.9848088) < 1e-6);

const ticker = parseTicker({
  at: "1797544599",
  ticker: {
    buy: "0.014",
    sell: "0.0139",
    at: "1797544599",
    high: "0.0155",
    last: "0.0138",
    low: "0.0133",
    open: "0.0153",
    price_change_percent: "-9.80%",
    volume: "7586.393975",
    amount: "532800.64",
  },
});
assert.equal(ticker.price, 0.0138);
assert.equal(ticker.changePct, -9.8);
assert.equal(ticker.volumeBase, 532800.64);

const html = `
<div class="card"><div class="k">height</div><div class="big" id="stat-height">84144</div></div>
<div class="card"><div class="k">hashrate</div><div class="big">94231.00<small> H/s</small></div></div>
<div class="card"><div class="k">difficulty</div><div class="big" id="stat-difficulty">30017374</div></div>
<div class="card"><div class="k">avg block time</div><div class="big">305<small> s</small></div></div>
<div class="card"><div class="k">coins emitted</div><div class="big">47,041,074.98</div></div>
<div class="card"><div class="k">emission progress</div><div class="big">47.0411<small> %</small></div></div>
<div class="card"><div class="k">peers</div><div class="big">98</div></div>
<script>window.BN_STATS={points:[],gen: 1 ,height: 84144 };</script>`;
const stats = parseExplorerStats(html);
assert.equal(stats.height, 84144);
assert.equal(stats.emitted, 47041074.98);
assert.equal(stats.hashrate, 94231);

const book = summarizeBook(
  [
    { price: 90, amount: 5 },
    { price: 99, amount: 1 },
  ],
  [
    { price: 110, amount: 4 },
    { price: 101, amount: 2 },
  ],
);
assert.ok(book);
assert.equal(book.mid, 100);
assert.equal(book.bands[0]?.bidBase, 1);
assert.equal(book.bands[0]?.askBase, 2);
assert.equal(book.bands[1]?.bidBase, 6);
assert.equal(book.bands[1]?.askBase, 6);

const yieldNow = dailyYield({
  hashrate: 1000,
  watts: 1000,
  kwh: 0.1,
  feePct: 0,
  networkHashrate: 100000,
  price: 0.01,
  reward: 400,
});
assert.ok(yieldNow);
assert.ok(Math.abs(yieldNow.bntPerDay - 1152) < 1e-9);
assert.ok(Math.abs(yieldNow.powerUsd - 2.4) < 1e-9);
assert.ok(Math.abs((yieldNow.netUsd ?? 0) - 9.12) < 1e-9);
assert.ok(Math.abs((yieldNow.breakEven ?? 0) - 2.4 / 1152) < 1e-12);

const segments = projectYield(
  {
    hashrate: 100,
    watts: 0,
    kwh: 0,
    feePct: 0,
    networkHashrate: 100000,
    price: 0.01,
    reward: blockRewardBnt(84144),
  },
  84144,
  180,
);
const days = segments.reduce((sum, segment) => sum + segment.days, 0);
assert.ok(Math.abs(days - 180) < 1e-6);
assert.equal(segments[0]?.month, 9);
assert.ok(Math.abs((segments[0]?.reward ?? 0) - 412.95639243) < 1e-6);

assert.equal(publicForceFlag("1"), false);
assert.equal(publicForceFlag(null), false);

assert.equal(configuredFeeBps(undefined), 100);
assert.equal(configuredFeeBps(""), 100);
assert.equal(configuredFeeBps("abc"), 100);
assert.equal(configuredFeeBps("0"), 0);
assert.equal(configuredFeeBps("10000"), 100);

const evm = "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B";
const sol = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
assert.equal(evmFeeWallet(undefined), DEFAULT_EVM_FEE_WALLET);
assert.equal(evmFeeWallet(""), DEFAULT_EVM_FEE_WALLET);
assert.equal(evmFeeWallet("your-wallet"), null);
assert.equal(evmFeeWallet("0x0000000000000000000000000000000000000000"), null);
assert.equal(evmFeeWallet(evm), evm);
assert.equal(solFeeWallet(""), null);
assert.equal(solFeeWallet("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), null);
assert.equal(solFeeWallet(sol), sol);

const unset = feePlan("jupiter", {});
assert.equal(unset.bps, 0);
assert.equal(unset.label, "0% fee — integrator wallet not configured yet");

const jupiter = feePlan("jupiter", { solWallet: sol });
assert.equal(jupiter.bps, 100);
assert.equal(jupiter.recipient, sol);

const tooSmall = feePlan("jupiter", { feeBps: "10", solWallet: sol });
assert.equal(tooSmall.bps, 0);
assert.match(tooSmall.label, /50 bps/);

const evmPlan = feePlan("lifi-evm", { evmWallet: evm, feeBps: "100" });
assert.equal(evmPlan.bps, 100);
assert.equal(evmPlan.recipient, evm);
const fallbackFee = feePlan("lifi-evm", { feeBps: "100" });
assert.equal(fallbackFee.bps, 100);
assert.equal(fallbackFee.recipient, DEFAULT_EVM_FEE_WALLET);
assert.match(fallbackFee.label, /1\.00%/);
assert.equal(feePlan("lifi-evm", { evmWallet: "placeholder", feeBps: "100" }).bps, 0);
assert.equal(feePlan("lifi-evm", { evmWallet: "placeholder", feeBps: "100" }).label, "0% fee — integrator wallet not configured yet");
assert.match(feePlan("lifi-other", { evmWallet: evm }).label, /cannot pay the configured EVM fee wallet/);

assert.equal(integratorName("Not Valid"), "blocknet-command-hub");
assert.equal(integratorName("blocknet-command-hub"), "blocknet-command-hub");
assert.equal(safeTradeUrl("javascript:alert(1)"), "https://safetrade.com/crypto/bnt");
assert.equal(safeTradeUrl("https://evil.example/bnt"), "https://safetrade.com/crypto/bnt");
assert.equal(safeTradeUrl("https://safetrade.com/crypto/bnt"), "https://safetrade.com/crypto/bnt");
assert.equal(walletConnectProjectId("short"), null);
assert.equal(walletConnectProjectId("a".repeat(32)), "a".repeat(32));

const fill = fillAsks(
  [
    { price: 0.02, amount: 1000 },
    { price: 0.01, amount: 1000 },
  ],
  15,
);
assert.ok(fill);
assert.ok(Math.abs(fill.bnt - 1250) < 1e-9);
assert.ok(Math.abs((fill.averagePrice ?? 0) - 0.012) < 1e-12);
assert.ok(Math.abs((fill.impactPct ?? 0) - 20) < 1e-9);
const empty = fillAsks([], 10);
assert.ok(empty);
assert.equal(empty.bnt, 0);
assert.equal(empty.unfilledUsdt, 10);
assert.equal(fillAsks([{ price: 0.01, amount: 1 }], 0), null);

const unlimited = `0x095ea7b3${"0".repeat(64)}${"f".repeat(64)}`;
assert.equal(isUnlimitedErc20Approval(unlimited), true);
assert.equal(isUnlimitedErc20Approval(`0xa9059cbb${"0".repeat(64)}${"f".repeat(64)}`), false);
assert.equal(isUnlimitedErc20Approval(`0x095ea7b3${"0".repeat(64)}${"1".repeat(64)}`), false);
assert.equal(isPsbtHex("70736274abcd"), true);
assert.equal(isPsbtHex("0x70736274"), true);
assert.equal(isPsbtHex("deadbeef"), false);

const lru = new LruMap<string>(2);
lru.set("a", "1");
lru.set("b", "2");
assert.equal(lru.get("a"), "1");
lru.set("c", "3");
assert.equal(lru.get("b"), undefined);
assert.equal(lru.size, 2);

const windowKey = "quote:unit-window";
assert.equal(slidingWindow(windowKey, 2, 1_000, 1_000_000).allowed, true);
assert.equal(slidingWindow(windowKey, 2, 1_000, 1_000_010).allowed, true);
const blocked = slidingWindow(windowKey, 2, 1_000, 1_000_020);
assert.equal(blocked.allowed, false);
assert.ok(blocked.retryAfterSec >= 1);
assert.equal(slidingWindow(windowKey, 2, 1_000, 1_001_001).allowed, true);
assert.equal(clientAddress(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })), "5.6.7.8");
assert.equal(clientAddress(new Headers({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" })), "9.9.9.9");
assert.equal(clientAddress(new Headers()), "unknown");
const anonMarket = routeBucket(new Headers(), "market");
const anonPool = routeBucket(new Headers(), "pool");
assert.match(anonMarket, /^market:anon:\d+$/);
assert.notEqual(anonMarket, anonPool);
assert.equal(routeBucket(new Headers({ "x-real-ip": "1.2.3.4" }), "market"), "market:1.2.3.4");
assert.notEqual(routeBucket(new Headers({ "user-agent": "alpha" }), "dex-quote"), routeBucket(new Headers({ "user-agent": "beta" }), "dex-quote"));
assert.equal(routeBucket(new Headers({ "user-agent": "alpha" }), "dex-quote"), routeBucket(new Headers({ "user-agent": "alpha" }), "dex-quote"));

const caps = milestoneRows(1_000, 100);
assert.equal(caps.find((row) => row.cap === 1_000_000)?.price, 10_000);
const walls = sellWall([{ price: 1, amount: 10 }, { price: 1.2, amount: 10 }], 1);
assert.equal(walls[0]?.usdt, 10);
assert.equal(walls[1]?.usdt, null);
const deeper = sellWall([{ price: 1, amount: 10 }, { price: 1.2, amount: 10 }, { price: 1.3, amount: 1 }], 1);
assert.equal(deeper[1]?.usdt, 22);
assert.equal(deeper[3]?.usdt, null);
assert.equal(sellWall([], 1)[0]?.usdt, null);

const wallet = `B${"1".repeat(30)}`;
const payout = parsePayout(`${wallet}?memo=safe.1`);
assert.ok(payout);
assert.equal(payout?.memo, "safe.1");
assert.equal(parsePayout("not an address"), null);
assert.equal(parsePayout(`${wallet}?memo=bad memo`), null);
const commands = minerCommands(payout ?? { address: wallet, memo: "safe.1" }, null);
assert.match(commands.linux, /--address '/);
assert.match(commands.linux, /--payout-memo 'safe\.1'/);
assert.match(commands.powershell, /--payout-memo "safe\.1"/);
assert.equal(commands.portSource, "documented-default");
assert.equal(minerCommands({ address: wallet, memo: null }, 3333).portSource, "live");

const zones = liquidityReadout({
  bids: [{ price: 1, amount: 10 }, { price: 0.5, amount: 10 }],
  asks: [{ price: 1.1, amount: 10 }, { price: 1.2, amount: 10 }, { price: 1.3, amount: 5 }],
  last: 1,
  mid: 1.05,
  emitted: 1000,
});
assert.ok(zones.bidVwap !== null && Math.abs(zones.bidVwap - 0.75) < 1e-9);
assert.ok(zones.bidUsdt !== null && Math.abs(zones.bidUsdt - 15) < 1e-9);
assert.equal(zones.bidMarketCap, 750);
assert.equal(zones.spotMarketCap, 1000);
assert.ok(zones.askUsdt !== null && Math.abs(zones.askUsdt - 29.5) < 1e-9);
assert.ok(Math.abs((zones.zones.find((zone) => zone.id === "ask-10")?.usdt ?? 0) - 11) < 1e-9);
assert.ok(Math.abs((zones.zones.find((zone) => zone.id === "ask-25")?.usdt ?? 0) - 23) < 1e-9);
assert.equal(zones.zones.find((zone) => zone.id === "ask-50")?.usdt, null);
assert.equal(liquidityReadout({ bids: [], asks: [], last: null, mid: null, emitted: 10 }).bidMarketCap, null);
const mixed = `0x${"AB".repeat(32)}`;
assert.equal(normalizePaymentTx("ethereum", mixed), mixed.toLowerCase());
assert.equal(normalizePaymentTx("ethereum", "0xabc"), null);
assert.equal(normalizePaymentTx("solana", mixed), null);

const httpsPolicy = contentSecurityPolicy("abc+/=", "https:");
const scriptSrc = httpsPolicy.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src"));
assert.ok(scriptSrc?.includes("'nonce-abc+/='"));
assert.ok(scriptSrc?.includes("'strict-dynamic'"));
assert.equal(scriptSrc?.includes("unsafe-eval"), false);
assert.equal(scriptSrc?.includes("unsafe-inline"), false);
assert.match(httpsPolicy, /connect-src 'self'.*walletconnect\.com/);
assert.match(httpsPolicy, /frame-ancestors 'none'/);
assert.match(httpsPolicy, /upgrade-insecure-requests/);
assert.equal(contentSecurityPolicy("abc", "http:").includes("upgrade-insecure-requests"), false);
assert.match(httpsPolicy, /api\.mainnet-beta\.solana\.com/);

assert.equal(plainText("<b>hi</b>", 20), "bhi/b");
assert.equal(plainText("ok", 2), "ok");
assert.equal(tokenSymbol("BNT!"), null);
assert.equal(tokenSymbol("BNT"), "BNT");
assert.equal(normalizeAddress("ethereum", "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B"), "0xab5801a7d398351b8be11c439e05c5b3259aec9b");
assert.equal(normalizeAddress("solana", "0xabc"), null);
assert.equal(solFeeWallet(LISTING_FEE_SOL_WALLET), LISTING_FEE_SOL_WALLET);

const mintBytes = new Uint8Array(82);
mintBytes[44] = 6;
mintBytes[45] = 1;
new DataView(mintBytes.buffer).setBigUint64(36, 1000n, true);
const parsedMint = parseSplMint(mintBytes);
assert.equal(parsedMint?.decimals, 6);
assert.equal(parsedMint?.supply, 1000n);
assert.equal(parsedMint?.mintAuthority, null);
assert.equal(parsedMint?.freezeAuthority, null);

assert.equal(decodeAbiUint(`0x${"0".repeat(63)}1`), 1n);
const bntWord = Buffer.from("BNT").toString("hex").padEnd(64, "0");
assert.equal(decodeAbiText(`0x${"0".repeat(62)}20${"0".repeat(63)}3${bntWord}`), "BNT");

const bytecode = fixedSupplyDeployData("Test Token", "TEST", "1");
assert.equal(bytecode.startsWith("0x"), true);
assert.ok(bytecode.length > 200);

const blockHash = "a".repeat(64);
const parsedBlock = parseBlock({
  height: 10,
  reward: 200_000_000,
  fees: 0,
  difficulty: 1,
  inputs: 1,
  outputs: 2,
  timestamp: 1_700_000_000,
  hash: blockHash,
  txs: [[blockHash, 1, 1, 0, true], ["zz", 0, 0, 0, false], ["b".repeat(64), 1, 1, 0, false]],
}, 10);
assert.equal(parsedBlock.txCount, 3);
assert.deepEqual(blockTxHashes({ txs: parsedBlock ? [[blockHash], ["b".repeat(64)], ["c".repeat(64)], ["d".repeat(64)], ["e".repeat(64)]] : [] }), [blockHash, "b".repeat(64), "c".repeat(64), "d".repeat(64)]);
assert.equal(parseBlock({ ...{ height: 10, reward: 1, fees: 0, difficulty: 1, inputs: 1, outputs: 1, timestamp: 1_700_000_000, hash: blockHash } }, 10).txCount, null);

const evmBlock = parseEvmBlock({
  number: "0x10",
  timestamp: "0x65000000",
  hash: `0x${"ab".repeat(32)}`,
  transactions: [`0x${"11".repeat(32)}`, "nope"],
}, "ethereum", "Ethereum", "etherscan.io");
assert.equal(evmBlock?.height, 16);
assert.equal(evmBlock?.txCount, 2);
assert.equal(evmBlock?.sample.length, 1);
assert.equal(evmBlock?.explorer, "https://etherscan.io/block/16");
assert.equal(parseEvmBlock({ number: "latest" }, "base", "Base", "basescan.org"), null);

const solanaBlock = parseSolanaBlock(99, { blockhash: "DviMp9WSc2qeJWV5QDnJqww3NstyVyfoMHUQcvQq72tV", blockTime: 1_700_000_000, signatures: ["PQqV5meTHLCt69mdAVJGW2jB4nLgjARVZZzq2pK166MwqeaFXfK2vEgTPf5vfZxFBgNuiDNk5h5SDDVqWjicJKA"] });
assert.equal(solanaBlock?.height, 99);
assert.equal(solanaBlock?.txCount, 1);
assert.equal(solanaBlock?.time, 1_700_000_000_000);
assert.equal(parseSolanaBlock(4, null)?.txCount, null);
assert.equal(parseSolanaBlock(4, null)?.hash, null);
assert.equal(listingBookFull(500), true);
assert.equal(listingBookFull(499), false);

void (async () => {
  const { closeDb } = await import("../lib/server/db");
  const { claimPayment } = await import("../lib/server/payments");
  const { claimBlankListing, countListings, getListing, saveListing } = await import("../lib/server/listings-store");
  const address = `0x${randomBytes(20).toString("hex")}`;
  const safety = { checks: [], warnings: [], nameSource: "lister" as const };
  const created = await saveListing({
    chain: "ethereum",
    address,
    name: "Probe",
    symbol: "PRB",
    decimals: 18,
    supply: "1",
    category: "AI",
    description: "first",
    website: "",
    safety,
    listedBy: "",
    boosted: false,
  });
  assert.equal(created, "created");
  const again = await saveListing({
    chain: "ethereum",
    address,
    name: "Overwrite",
    symbol: "NO",
    decimals: 18,
    supply: "9",
    category: "Other",
    description: "second",
    website: "https://example.com",
    safety,
    listedBy: "0x0000000000000000000000000000000000000001",
    boosted: true,
  });
  assert.equal(again, "exists");
  const stored = await getListing("ethereum", address);
  assert.equal(stored?.name, "Probe");
  assert.equal(stored?.category, "AI");
  assert.equal(stored?.description, "first");
  assert.equal(stored?.boosted, false);
  const blankAddress = `0x${randomBytes(20).toString("hex")}`;
  assert.equal(await saveListing({
    chain: "ethereum",
    address: blankAddress,
    name: "Blank",
    symbol: "BLK",
    decimals: 18,
    supply: "1",
    category: "Other",
    description: "",
    website: "",
    safety,
    listedBy: "",
    boosted: false,
  }), "created");
  assert.equal(await claimBlankListing({ chain: "ethereum", address: blankAddress, category: "DeFi", description: "signed", website: "https://example.com/", listedBy: "0x0000000000000000000000000000000000000002" }), true);
  const claimed = await getListing("ethereum", blankAddress);
  assert.equal(claimed?.category, "DeFi");
  assert.equal(claimed?.description, "signed");
  assert.equal(claimed?.website, "https://example.com/");
  assert.equal(await claimBlankListing({ chain: "ethereum", address: blankAddress, category: "AI", description: "again", website: "", listedBy: "0x0000000000000000000000000000000000000003" }), false);
  assert.equal((await getListing("ethereum", blankAddress))?.description, "signed");
  assert.equal(await claimBlankListing({ chain: "ethereum", address, category: "DeFi", description: "nope", website: "", listedBy: "0x0000000000000000000000000000000000000004" }), false);
  assert.equal((await getListing("ethereum", address))?.description, "first");
  const tx = `0x${randomBytes(32).toString("hex")}`;
  const replay = normalizePaymentTx("ethereum", tx.toUpperCase().replace(/^0X/, "0x"));
  assert.equal(replay, tx);
  assert.equal(await claimPayment("ethereum", tx, "boost"), true);
  assert.equal(await claimPayment("ethereum", replay ?? tx, "featured"), false);
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const solanaTx = Array.from(randomBytes(88), (byte) => alphabet[byte % alphabet.length]).join("");
  assert.equal(await claimPayment("solana", solanaTx, "kit"), true);
  assert.equal(await claimPayment("solana", solanaTx, "boost"), false);

  await assert.rejects(
    () => quoteListed({ chain: "solana", token: "not-an-address", side: "buy", quote: "usdc", amount: "1", symbol: "NOPE", taker: null, dest: null, env: {} }),
    /rejected/,
  );

  const evmAccount = privateKeyToAccount(generatePrivateKey());
  const evmMessage = listingProofMessage({ chain: "ethereum", token: address, lister: evmAccount.address.toLowerCase(), category: "AI", description: "first", website: "" });
  const evmSignature = await evmAccount.signMessage({ message: evmMessage });
  assert.equal(await signatureMatches("ethereum", evmAccount.address.toLowerCase(), evmMessage, evmSignature), true);
  assert.equal(await signatureMatches("ethereum", evmAccount.address, `${evmMessage}\nno`, evmSignature), false);

  const solanaKeys = generateKeyPairSync("ed25519");
  const solanaDer = solanaKeys.publicKey.export({ format: "der", type: "spki" });
  const solanaAddress = new PublicKey(solanaDer.subarray(solanaDer.length - 32)).toBase58();
  const solanaMessage = listingProofMessage({ chain: "solana", token: solanaAddress, lister: solanaAddress, category: "Other", description: "", website: "" });
  const solanaSignature = sign(null, Buffer.from(solanaMessage, "utf8"), solanaKeys.privateKey).toString("base64");
  assert.equal(await signatureMatches("solana", solanaAddress, solanaMessage, solanaSignature), true);
  assert.equal(await signatureMatches("solana", solanaAddress, `${solanaMessage}\nno`, solanaSignature), false);
  const total = await countListings();
  assert.equal(Number.isInteger(total) && total >= 1, true);
  await closeDb();
  console.log("emission, parsers, book, yield, fee, refresh, listing, and limit checks passed");
})().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
