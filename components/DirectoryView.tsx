"use client";

import { useState } from "react";
import { DIRECTORY, DIRECTORY_CATEGORIES, categoryLabel } from "@/lib/directory";

export function DirectoryView() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = DIRECTORY.filter((link) => {
    if (!needle) return true;
    const haystack = `${link.name} ${link.note} ${categoryLabel(link.category)}`.toLowerCase();
    return haystack.includes(needle);
  });

  return (
    <div className="stack">
      <section className="callout" data-testid="disambiguation">
        <strong>Blocknet Privacy, ticker BNT on SafeTrade.</strong>
        <p>
          This directory is not Bancor (also ticker BNT) and not legacy Blocknet DX (ticker BLOCK). Links below are the Blocknet Privacy project, its pools, and community tools named by the project list.
        </p>
      </section>
      <label className="field">
        <span>Filter the directory</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Wallet, pool, explorer" />
      </label>
      {DIRECTORY_CATEGORIES.map((category) => {
        const links = visible.filter((link) => link.category === category);
        if (links.length === 0) return null;
        return (
          <section className="panel" key={category}>
            <h2>{categoryLabel(category)}</h2>
            <div className="dir-grid" style={{ marginTop: 10 }}>
              {links.map((link) => (
                <a key={link.href} className="link-card" href={link.href} target="_blank" rel="noreferrer noopener">
                  <strong>{link.name}</strong>
                  <span>{link.note}</span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
      {visible.length === 0 ? <p className="sub">No links match that filter.</p> : null}
    </div>
  );
}
