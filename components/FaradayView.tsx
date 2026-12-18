"use client";

import { useEffect, useState } from "react";
import { downloadShareCard } from "@/components/share-card";
import { formatDuration, formatFixed, formatUtc, formatUtcDate } from "@/lib/format";
import type { Derived } from "@/lib/types";

const STORAGE_KEY = "bnt-command-hub.faraday-checklist.v1";

const CHECKLIST = [
  { id: "identity", label: "I know this is Blocknet Privacy (BNT on SafeTrade), not Bancor and not legacy Block DX." },
  { id: "seed", label: "I have written down my current wallet seed and stored it offline." },
  { id: "custody", label: "My coins are in a wallet I control, or I have confirmed whether my exchange will migrate them." },
  { id: "read", label: "I have read the Faraday notes on blocknetcrypto.com." },
  { id: "deadline", label: "I have saved the migration deadline shown on this page." },
  { id: "software", label: "I can update the official GUI or CLI wallet when a Faraday-ready release is published." },
  { id: "address", label: "I understand the new receiving address is about 1,700 characters." },
  { id: "move", label: "I will move coins during the one-year window. Coins left behind become unspendable." },
  { id: "node-backup", label: "I have a local full-node backup, or I know which wallet file I would restore." },
  { id: "exchange", label: "If an exchange holds BNT, I have a reminder to withdraw to a wallet I control before the cutover." },
  { id: "pq-steps", label: "I have the post-quantum steps: create the new address, move coins during the one-year window, and treat coins left behind as unspendable." },
] as const;

type CheckId = (typeof CHECKLIST)[number]["id"];

function readChecks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as { v?: unknown; done?: unknown };
    if (record.v !== 1 || !record.done || typeof record.done !== "object") return {};
    const done = record.done as Record<string, unknown>;
    const next: Record<string, boolean> = {};
    for (const item of CHECKLIST) {
      if (done[item.id] === true) next[item.id] = true;
    }
    return next;
  } catch {
    return {};
  }
}

export function FaradayView({ derived, observedAt }: { derived: Derived; observedAt: number | null }) {
  const [now, setNow] = useState<number | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);
  const [cardReady, setCardReady] = useState(false);

  useEffect(() => {
    setChecks(readChecks());
    setReady(true);
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  function toggle(id: CheckId) {
    setChecks((current) => {
      const next = { ...current, [id]: !current[id] };
      const done: Record<string, boolean> = {};
      for (const item of CHECKLIST) done[item.id] = next[item.id] === true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, done }));
      return next;
    });
  }

  const doneCount = CHECKLIST.filter((item) => checks[item.id] === true).length;
  const remain = derived.faradayAt !== null && now !== null ? derived.faradayAt - now : null;

  return (
    <div className="stack">
      <section className="panel">
        <p className="kicker">Height {formatFixed(derived.faradayHeight, 0)}</p>
        <h2>Faraday countdown</h2>
        <p className="countdown" data-testid="faraday-blocks">
          {derived.blocksRemaining === null ? "—" : `${formatFixed(derived.blocksRemaining, 0)} blocks`}
        </p>
        <p className="countdown" data-testid="faraday-countdown">
          {remain === null ? "Clock starts in the browser" : remain <= 0 ? "Target height is due" : formatDuration(remain)}
        </p>
        <p>
          Estimated activation {derived.faradayAt ? `${formatUtcDate(derived.faradayAt)} · ${formatUtc(derived.faradayAt)}` : "—"}.
          The published window is about 16 Feb 2027. This estimate is the live tip plus remaining blocks times the 300 second target, measured from {observedAt ? formatUtc(observedAt) : "the latest explorer read"}.
        </p>
        <p className="sub">A slower or faster chain moves the date on the next refresh. The clock itself does not invent blocks.</p>
        <button
          className="preset"
          type="button"
          data-testid="faraday-card"
          data-card={cardReady ? "ready" : "idle"}
          onClick={() => {
            void downloadShareCard("FARADAY POST-QUANTUM COUNTDOWN", [
              derived.blocksRemaining === null ? "Blocks —" : `${formatFixed(derived.blocksRemaining, 0)} blocks to 103,680`,
              derived.faradayAt ? `Activation ${formatUtcDate(derived.faradayAt)}` : "Activation —",
              derived.migrationAt ? `Window closes ${formatUtcDate(derived.migrationAt)}` : "Window —",
              "Published window about 16 Feb 2027 to 16 Feb 2028",
            ], "bnt-faraday-countdown.png").then((ok) => {
              if (ok) setCardReady(true);
            });
          }}
        >
          Download Faraday countdown card (PNG)
        </button>
      </section>

      <section className="panel">
        <h2>Timeline</h2>
        <div className="meta-row">
          <span>Now {observedAt ? formatUtcDate(observedAt) : "—"}</span>
          <span>Height {formatFixed(derived.faradayHeight, 0)} · {derived.faradayAt ? formatUtcDate(derived.faradayAt) : "—"}</span>
          <span>One-year window closes {derived.migrationAt ? formatUtcDate(derived.migrationAt) : "—"}</span>
        </div>
        <p className="sub">The project publishes the activation near 16 Feb 2027 and the migration close near 16 Feb 2028. The dates above are the live tip plus remaining 300-second blocks, then one year.</p>
      </section>

      <section className="banner">
        <h2>Migration window</h2>
        <p>
          After Faraday, holders have one year to move coins to the new post-quantum addresses, about 1,700 characters long. Coins that are not migrated become unspendable.
        </p>
        <p>
          Live estimate of that deadline: {derived.migrationAt ? `${formatUtcDate(derived.migrationAt)} · ${formatUtc(derived.migrationAt)}` : "—"}. The published close of the window is about 16 Feb 2028.
        </p>
        <p>
          <a href="https://blocknetcrypto.com/#faraday">Faraday notes on blocknetcrypto.com</a>
        </p>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>Today and Faraday</h2>
          <p className="sub">From the project&apos;s published upgrade description</p>
        </div>
        <div className="table-wrap">
          <table className="compare">
            <thead>
              <tr>
                <th>Topic</th>
                <th>Today, pre-Faraday</th>
                <th>Faraday, post-quantum</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Anonymity</th>
                <td>Ring-16 Monero-style signatures, stealth addresses, Bulletproofs</td>
                <td>Plonky3 hash-based full-chain anonymity set and ~1,700-character post-quantum addresses</td>
              </tr>
              <tr>
                <th scope="row">Block interval</th>
                <td>5 minutes</td>
                <td>10 minutes</td>
              </tr>
              <tr>
                <th scope="row">Issuance</th>
                <td>Monthly reward step-down from miner.go</td>
                <td>2× block reward so daily emission stays flat</td>
              </tr>
              <tr>
                <th scope="row">Proof of work</th>
                <td>Current verification cost</td>
                <td>Lighter, faster PoW verification</td>
              </tr>
              <tr>
                <th scope="row">Atomic swaps</th>
                <td>No PQ VEIL swaps</td>
                <td>PQ VEIL atomic swaps</td>
              </tr>
              <tr>
                <th scope="row">Fees</th>
                <td>Burned</td>
                <td>Paid to miners</td>
              </tr>
              <tr>
                <th scope="row">Receiving cryptography</th>
                <td>Stealth addresses</td>
                <td>KEM candidates HQC-128, HQC-192, and FrodoKEM-640</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>Readiness checklist</h2>
          <p className="sub" data-testid="checklist">{ready ? `${doneCount} of ${CHECKLIST.length} saved in this browser` : "Loading this browser's list"}</p>
        </div>
        <p className="sub">Stored in localStorage on this device only. Nothing is uploaded.</p>
        <ul className="checks">
          {CHECKLIST.map((item) => (
            <li key={item.id}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={checks[item.id] === true}
                  onChange={() => toggle(item.id)}
                />
                <span>{item.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
