"use client";

import { useState } from "react";

export function ListingCardButton({ symbol, name, chain, path, flagship }: { symbol: string; name: string; chain: string; path: string; flagship: boolean }) {
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const pageUrl = typeof window === "undefined" ? path : `${window.location.origin}${path}`;

  async function download() {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#070908";
    ctx.fillRect(0, 0, 1600, 900);
    ctx.strokeStyle = "#aaff00";
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, 1528, 828);
    ctx.fillStyle = "#aaff00";
    ctx.font = "600 40px monospace";
    ctx.fillText("NOW LISTED ON BLOCKNET HUB DEX", 88, 180);
    ctx.font = "700 112px monospace";
    ctx.fillText(`$${symbol.replace(/[^\w]/g, "").slice(0, 12)}`, 88, 420);
    ctx.fillStyle = "#f4f7f1";
    ctx.font = "500 34px monospace";
    ctx.fillText(`${name.replace(/[<>]/g, "").slice(0, 40)} · ${chain}`, 88, 510);
    ctx.font = "400 28px monospace";
    ctx.fillText(pageUrl.slice(0, 80), 88, 620);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${symbol}-blocknet-hub.png`;
    link.click();
    URL.revokeObjectURL(url);
    setReady(true);
  }

  async function copyThread() {
    const lines = flagship
      ? [`$${symbol} is the flagship market on Blocknet Hub.`, pageUrl, "Native Blocknet Privacy is its own chain. It is not an ERC-20 or an SPL token."]
      : [`$${symbol} is now listed on Blocknet Hub DEX.`, pageUrl, `${name} on ${chain}. This is a community listing, not native Blocknet (BNT).`];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
  }

  return (
    <div className="presets" data-testid="listing-card" data-card={ready ? "ready" : "idle"}>
      <button className="preset" type="button" onClick={() => void download()}>Download 1600×900 card</button>
      <button className="preset" type="button" onClick={() => void copyThread()}>{copied ? "Announcement copied" : "Copy X announcement"}</button>
    </div>
  );
}
