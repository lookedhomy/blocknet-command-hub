"use client";

import { useMemo, useState } from "react";
import { FeedMark } from "@/components/FeedMark";
import { formatCoins, formatFixed, formatHashrate, formatSignedPct, formatUsd } from "@/lib/format";
import { milestoneRows } from "@/lib/milestones";
import { minerCommands, parsePayout } from "@/lib/miner-command";
import { HARDWARE_PRESETS, dailyYield, projectYield, type YieldSegment } from "@/lib/mining";
import type { Derived, Feed, PoolData } from "@/lib/types";

function parseField(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function MiningView({
  pool,
  derived,
  height,
  emitted,
}: {
  pool: Feed<PoolData>;
  derived: Derived;
  height: number | null;
  emitted: number | null;
}) {
  const reportedFee = pool.data?.feePct;
  const [presetId, setPresetId] = useState(HARDWARE_PRESETS[0]?.id ?? "custom");
  const [hashrateText, setHashrateText] = useState(String(HARDWARE_PRESETS[0]?.hashrate ?? 10));
  const [wattsText, setWattsText] = useState(String(HARDWARE_PRESETS[0]?.watts ?? 120));
  const [kwhText, setKwhText] = useState("0.10");
  const [feeText, setFeeText] = useState(reportedFee === null || reportedFee === undefined ? "0" : String(reportedFee));
  const [payoutText, setPayoutText] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const hashrate = parseField(hashrateText);
  const watts = parseField(wattsText);
  const kwh = parseField(kwhText);
  const fee = parseField(feeText);
  const problems: string[] = [];
  if (hashrate === null || hashrate <= 0) problems.push("Enter a hashrate above 0 H/s.");
  if (watts === null || watts < 0 || watts > 100_000) problems.push("Enter power draw from 0 to 100,000 W.");
  if (kwh === null || kwh < 0 || kwh > 100) problems.push("Enter an electricity price from 0 to 100 $/kWh.");
  if (fee === null || fee < 0 || fee > 100) problems.push("Pool fee must be from 0 to 100%.");
  if (derived.networkHashrate === null || derived.blockReward === null) problems.push("Network hashrate or block reward is not loaded, so yield stays blank.");

  const price =
    derived.dailyEmissionUsd !== null && derived.dailyEmissionBnt !== null && derived.dailyEmissionBnt > 0
      ? derived.dailyEmissionUsd / derived.dailyEmissionBnt
      : null;
  const ready =
    problems.length === 0 &&
    hashrate !== null &&
    watts !== null &&
    kwh !== null &&
    fee !== null &&
    derived.networkHashrate !== null &&
    derived.blockReward !== null
      ? {
          hashrate,
          watts,
          kwh,
          feePct: fee,
          networkHashrate: derived.networkHashrate,
          price,
          reward: derived.blockReward,
        }
      : null;
  const yieldNow = ready ? dailyYield(ready) : null;
  const segments = ready && height !== null ? projectYield(ready, height, 180) : [];

  function choosePreset(id: string) {
    const preset = HARDWARE_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setPresetId(id);
    setHashrateText(preset.hashrate === null ? "" : String(preset.hashrate));
    setWattsText(preset.watts === null ? "" : String(preset.watts));
  }

  const payout = parsePayout(payoutText);
  const commands = payout ? minerCommands(payout, pool.data?.stratumPort ?? null) : null;
  const upside = milestoneRows(derived.impliedMarketCap, emitted).filter((row) => row.cap === 1_000_000 || row.cap === 3_000_000 || row.cap === 5_000_000);

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-h">
          <div>
            <p className="kicker">Yield</p>
            <h2>Mining calculator</h2>
          </div>
          <FeedMark status={pool.status} via={pool.via} />
        </div>
        <p className="sub">
          Seine presets set the hashrate. Watts are editable assumptions, not lab measurements. Each Argon2id thread needs about 2 GB of RAM. Yield is a proportional share of the next blocks at the current network hashrate, after the pool fee. It does not haircut orphans or PPLNS variance.
        </p>
        <div className="presets" role="group" aria-label="Hardware presets" style={{ marginTop: 12 }}>
          {HARDWARE_PRESETS.map((preset) => (
            <button key={preset.id} type="button" className="preset" aria-pressed={presetId === preset.id} onClick={() => choosePreset(preset.id)}>
              {preset.name}{preset.hashrate === null ? "" : ` · ${formatFixed(preset.hashrate, 1)} H/s`}
            </button>
          ))}
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <label className="field">
            <span>Hashrate (H/s)</span>
            <input inputMode="decimal" value={hashrateText} onChange={(event) => setHashrateText(event.target.value)} />
          </label>
          <label className="field">
            <span>Power draw (W)</span>
            <input inputMode="decimal" value={wattsText} onChange={(event) => setWattsText(event.target.value)} />
          </label>
          <label className="field">
            <span>Electricity ($/kWh)</span>
            <input inputMode="decimal" value={kwhText} onChange={(event) => setKwhText(event.target.value)} />
          </label>
          <label className="field">
            <span>Pool fee (%)</span>
            <input inputMode="decimal" value={feeText} onChange={(event) => setFeeText(event.target.value)} />
          </label>
        </div>
        {problems.map((problem) => (
          <p className="warn" key={problem}>{problem}</p>
        ))}
        {yieldNow && derived.networkHashrate !== null && hashrate !== null && hashrate > derived.networkHashrate ? (
          <p className="warn">That hashrate is above the reported network. The share exceeds 100%.</p>
        ) : null}
        <div className="outputs" style={{ marginTop: 12 }}>
          <article className="out"><p>Est. BNT/day</p><strong data-testid="bnt-day">{yieldNow ? formatCoins(yieldNow.bntPerDay, 4) : "—"}</strong></article>
          <article className="out"><p>Est. BNT/30d</p><strong>{yieldNow ? formatCoins(yieldNow.bntPerDay * 30, 2) : "—"}</strong></article>
          <article className="out"><p>Gross USD/day</p><strong>{yieldNow?.grossUsd === null || yieldNow?.grossUsd === undefined ? "—" : formatUsd(yieldNow.grossUsd, 4)}</strong></article>
          <article className="out"><p>Power cost/day</p><strong>{yieldNow ? formatUsd(yieldNow.powerUsd, 4) : "—"}</strong></article>
          <article className="out"><p>Net profit/day</p><strong data-testid="net-profit">{yieldNow?.netUsd === null || yieldNow?.netUsd === undefined ? "—" : formatUsd(yieldNow.netUsd, 4)}</strong></article>
          <article className="out"><p>Net profit/30d</p><strong>{yieldNow?.netMonth === null || yieldNow?.netMonth === undefined ? "—" : formatUsd(yieldNow.netMonth, 2)}</strong></article>
          <article className="out"><p>Break-even price</p><strong data-testid="break-even">{yieldNow?.breakEven === null || yieldNow?.breakEven === undefined ? "—" : formatUsd(yieldNow.breakEven, 6)}</strong></article>
          <article className="out"><p>Network share</p><strong>{yieldNow ? formatSignedPct(yieldNow.share * 100).replace("+", "") : "—"}</strong></article>
          <article className="out"><p>Block reward used</p><strong>{derived.blockReward === null ? "—" : formatCoins(derived.blockReward, 4)}</strong></article>
          {upside.map((row) => (
            <article className="out" key={row.cap}>
              <p>Daily BNT at {formatUsd(row.cap, 0)} MC</p>
              <strong>{yieldNow && row.price !== null ? formatUsd(yieldNow.bntPerDay * row.price, 2) : "—"}</strong>
            </article>
          ))}
        </div>
        <p className="note">The milestone values multiply today’s estimated BNT by milestone ÷ today’s emitted supply. They are not a forecast. GPU, multi-GPU, and Octominer presets start blank because this page does not store a Seine measurement for them.</p>
      </section>

      <section className="panel" data-testid="miner-command">
        <div className="panel-h">
          <h2>Seine and HiveOS command</h2>
          <p className="sub">Flags from the seine miner reference</p>
        </div>
        <p className="sub">Paste a wallet address or a SafeTrade string shaped like ADDRESS?memo=MEMO. The memo is copied into --payout-memo. This page does not invent a memo.</p>
        <label className="field">
          <span>Wallet or ADDRESS?memo=MEMO</span>
          <input value={payoutText} onChange={(event) => setPayoutText(event.target.value)} />
        </label>
        {payoutText && !payout ? <p className="warn">Use a base58 address or an @shortname, with an optional ?memo= of letters, numbers, dots, or dashes.</p> : null}
        {commands ? (
          <div className="stack">
            <p className="note">{commands.portSource === "live" ? "Pool port is the live bntpool stratum port." : "Pool feed has no stratum port, so this uses the documented seine default bntpool.com:3333."}</p>
            {!payout?.memo ? <p className="note">No memo was pasted. A SafeTrade deposit needs the memo from your own SafeTrade page. This hub does not create one.</p> : null}
            {(["linux", "powershell", "hiveos"] as const).map((kind) => (
              <div key={kind}>
                <p className="kicker">{kind}</p>
                <pre className="sub">{commands[kind]}</pre>
                <button className="preset" type="button" onClick={() => void navigator.clipboard.writeText(commands[kind]).then(() => setCopied(kind))}>{copied === kind ? "Copied" : "Copy"}</button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="panel" data-testid="pool-meter">
        <h2>Pool decentralization</h2>
        <p className="price">{derived.poolSharePct === null ? "—" : `${formatFixed(derived.poolSharePct, 1)}%`}</p>
        <div className={derived.poolConcentrated ? "meter is-hot" : "meter"} aria-hidden="true">
          <span className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, derived.poolSharePct ?? 0))}%` }} />
        </div>
        {derived.poolConcentrated === true ? <p className="warn">bntpool is above 50% of reported network hashrate. Point some hashrate at another pool or a solo node.</p> : null}
        {derived.poolConcentrated === false ? <p className="sub">bntpool is under half of reported network hashrate.</p> : null}
        <div className="presets">
          <a className="preset" href="https://afkpool.com/bnt">AFKPool</a>
          <a className="preset" href="https://pool.gozero.trade/BNT">Gozero</a>
          <a className="preset" href="https://github.com/blocknetprivacy/core">Solo node</a>
          <a className="preset" href="https://bntpool.com/">bntpool</a>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>Six-month emission path</h2>
          <p className="sub">Reward steps with miner.go. Hashrate, network, price, and power stay constant.</p>
        </div>
        <p className="sub">
          Faraday&apos;s height can fall inside this window. This path keeps today&apos;s 300-second blocks so the monthly step-down is visible on its own. The Faraday tab describes the planned 10-minute blocks with a doubled reward.
        </p>
        <YieldChart segments={segments} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th>Days</th>
                <th>Reward</th>
                <th>BNT/day</th>
                <th>BNT</th>
                <th>Net USD</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((segment) => (
                <tr key={`${segment.month}-${segment.fromHeight.toFixed(2)}`}>
                  <td>{segment.month}</td>
                  <td>{formatFixed(segment.days, 2)}</td>
                  <td>{formatCoins(segment.reward, 2)}</td>
                  <td>{formatFixed(segment.bntPerDay, 4)}</td>
                  <td>{formatFixed(segment.bnt, 2)}</td>
                  <td>{segment.netUsd === null ? "—" : formatUsd(segment.netUsd, 2)}</td>
                  <td>{segment.crossesFaraday ? "Crosses Faraday height" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>Hardware at your power price</h2>
          <p className="sub">Preset hashrates and assumed watts. Fee and $/kWh follow the inputs above.</p>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Rig</th>
                <th>H/s</th>
                <th>Watts</th>
                <th>BNT/day</th>
                <th>Gross/day</th>
                <th>Power/day</th>
                <th>Net/day</th>
                <th>Net/30d</th>
                <th>Break-even</th>
              </tr>
            </thead>
            <tbody>
              {HARDWARE_PRESETS.map((preset) => {
                const row = preset.hashrate !== null && preset.watts !== null && fee !== null && kwh !== null && derived.networkHashrate !== null && derived.blockReward !== null
                  ? dailyYield({
                      hashrate: preset.hashrate,
                      watts: preset.watts,
                      kwh,
                      feePct: fee,
                      networkHashrate: derived.networkHashrate,
                      price,
                      reward: derived.blockReward,
                    })
                  : null;
                return (
                  <tr key={preset.id}>
                    <td>{preset.name}</td>
                    <td>{preset.hashrate === null ? "—" : formatFixed(preset.hashrate, 1)}</td>
                    <td>{preset.watts === null ? "—" : formatFixed(preset.watts, 0)}</td>
                    <td>{row ? formatFixed(row.bntPerDay, 4) : "—"}</td>
                    <td>{row?.grossUsd === null || row?.grossUsd === undefined ? "—" : formatUsd(row.grossUsd, 2)}</td>
                    <td>{row ? formatUsd(row.powerUsd, 2) : "—"}</td>
                    <td>{row?.netUsd === null || row?.netUsd === undefined ? "—" : formatUsd(row.netUsd, 2)}</td>
                    <td>{row?.netMonth === null || row?.netMonth === undefined ? "—" : formatUsd(row.netMonth, 2)}</td>
                    <td>{row?.breakEven === null || row?.breakEven === undefined ? "—" : formatUsd(row.breakEven, 4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>bntpool board</h2>
          <p className="sub">{pool.fetchedAt ? `Fetched with the pool feed` : "Pool feed"}</p>
        </div>
        {pool.data ? (
          <div className="meta-row" style={{ marginTop: 0 }}>
            <span>Miners {formatFixed(pool.data.miners, 0)}</span>
            <span>Pool {formatHashrate(pool.data.hashrate)}</span>
            <span>Network {formatHashrate(pool.data.networkHashrate)}</span>
            <span>Fee {pool.data.feePct === null ? "—" : `${formatFixed(pool.data.feePct, 2)}%`}</span>
            <span>Stratum {pool.data.stratumPort === null ? "—" : formatFixed(pool.data.stratumPort, 0)}</span>
            <span>Min payout {pool.data.minPayout === null ? "—" : formatCoins(pool.data.minPayout, 2)}</span>
            <span>Memo min {pool.data.memoMinPayout === null ? "—" : formatCoins(pool.data.memoMinPayout, 2)}</span>
            <span>Memos {pool.data.payoutMemos === null ? "—" : pool.data.payoutMemos ? "on" : "off"}</span>
            <span>Orphan rate {pool.data.orphanRatePct === null ? "—" : `${formatFixed(pool.data.orphanRatePct, 2)}%`}</span>
            <span>Yield efficiency {pool.data.yieldEfficiencyPct === null ? "—" : `${formatFixed(pool.data.yieldEfficiencyPct, 2)}%`}</span>
            <span>Blocks found {pool.data.blocksFound === null ? "—" : formatFixed(pool.data.blocksFound, 0)}</span>
          </div>
        ) : (
          <p className="note">{pool.error ?? "bntpool is unavailable."}</p>
        )}
      </section>
    </div>
  );
}

function YieldChart({ segments }: { segments: YieldSegment[] }) {
  const geometry = useMemo(() => {
    if (segments.length === 0) return null;
    const width = 800;
    const height = 220;
    const padL = 48;
    const padR = 12;
    const padT = 12;
    const padB = 24;
    const rates = segments.map((segment) => segment.bntPerDay);
    const maxRate = Math.max(...rates);
    const minRate = Math.min(...rates);
    const span = Math.max(maxRate - minRate, maxRate * 0.08, 1e-9);
    const yMax = maxRate + span * 0.15;
    const yMin = Math.max(0, minRate - span * 0.2);
    const totalDays = segments.reduce((sum, segment) => sum + segment.days, 0) || 1;
    let cursor = 0;
    const commands: string[] = [];
    segments.forEach((segment, index) => {
      const x1 = padL + (cursor / totalDays) * (width - padL - padR);
      cursor += segment.days;
      const x2 = padL + (cursor / totalDays) * (width - padL - padR);
      const y = padT + (1 - (segment.bntPerDay - yMin) / (yMax - yMin)) * (height - padT - padB);
      commands.push(`${index === 0 ? "M" : "L"}${x1.toFixed(1)} ${y.toFixed(1)} L${x2.toFixed(1)} ${y.toFixed(1)}`);
    });
    return { width, height, commands: commands.join(" "), maxRate, minRate };
  }, [segments]);

  if (!geometry) return <p className="sub">Projection appears once hashrate and the network feed are both usable.</p>;
  return (
    <svg className="chart" viewBox={`0 0 ${geometry.width} ${geometry.height}`} role="img" aria-label="Projected BNT per day across emission months">
      <path d={geometry.commands} fill="none" stroke="#aaff00" strokeWidth="2" />
      <text x="8" y="20" fill="#8b9a86" fontSize="11">{formatFixed(geometry.maxRate, 2)}</text>
      <text x="8" y={geometry.height - 8} fill="#8b9a86" fontSize="11">{formatFixed(geometry.minRate, 2)}</text>
    </svg>
  );
}
