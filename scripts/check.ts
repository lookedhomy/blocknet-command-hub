import assert from "node:assert/strict";
import { fillAsks } from "../lib/bnt-fill";
import { isPsbtHex, isUnlimitedErc20Approval } from "../lib/dex/approval";
import { blockRewardBnt, emittedSupplyBnt, getBlockRewardAtomic, totalEmittedAtomic } from "../lib/emission";
import { configuredFeeBps, evmFeeWallet, feePlan, integratorName, safeTradeUrl, solFeeWallet, walletConnectProjectId } from "../lib/fees";
import { summarizeBook } from "../lib/market-math";
import { dailyYield, projectYield } from "../lib/mining";
import { parseExplorerStats, parseTicker } from "../lib/parse";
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
assert.equal(evmFeeWallet(undefined), null);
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
assert.equal(feePlan("lifi-evm", { feeBps: "100" }).label, "0% fee — integrator wallet not configured yet");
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

console.log("emission, parsers, book, yield, fee, and refresh checks passed");
