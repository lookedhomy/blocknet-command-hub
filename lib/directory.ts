export type DirectoryCategory = "wallets" | "mining" | "explorers" | "payments" | "developers" | "community";

export type DirectoryLink = {
  category: DirectoryCategory;
  name: string;
  href: string;
  note: string;
};

export const DIRECTORY: readonly DirectoryLink[] = [
  {
    category: "wallets",
    name: "Desktop GUI wallet",
    href: "https://github.com/blocknetprivacy/blocknet-gui/releases/latest",
    note: "Official graphical wallet releases.",
  },
  {
    category: "wallets",
    name: "Gyroid",
    href: "https://github.com/obselate/gyroid",
    note: "Wallet with a graphical interface and command-line tools.",
  },
  {
    category: "wallets",
    name: "Android preview",
    href: "https://github.com/crappyrules/blocknet-android",
    note: "Native Android wallet preview. Treat it as unfinished.",
  },
  {
    category: "wallets",
    name: "Paper wallet",
    href: "https://github.com/crappyrules/blocknet-paperwallet",
    note: "Offline paper-wallet generator.",
  },
  {
    category: "mining",
    name: "Seine Miner",
    href: "https://seineminer.com/",
    note: "CPU and GPU miner for Linux, Windows, and macOS. Argon2id threads need about 2 GB of RAM each.",
  },
  {
    category: "mining",
    name: "bntpool",
    href: "https://bntpool.com/",
    note: "0% fee, PPLNS and solo, with SafeTrade memo payouts. Live fee and stratum port are on the Mining tab.",
  },
  {
    category: "mining",
    name: "AFKPool",
    href: "https://afkpool.com/bnt",
    note: "Multi-coin pool that mines BNT.",
  },
  {
    category: "mining",
    name: "Gozero",
    href: "https://pool.gozero.trade/BNT",
    note: "BNT pool at pool.gozero.trade.",
  },
  {
    category: "explorers",
    name: "Blocknet Explorer",
    href: "https://explorer.blocknetcrypto.com/",
    note: "Blocks, difficulty, hashrate, and emission.",
  },
  {
    category: "explorers",
    name: "Node Map",
    href: "https://blocknetnodes.toxicrainbows.com/",
    note: "Public crawl of Blocknet nodes by country.",
  },
  {
    category: "payments",
    name: "BNTPay",
    href: "https://bntpay.com",
    note: "Resolver for blocknet:// payment links.",
  },
  {
    category: "payments",
    name: "blocknet.id",
    href: "https://blocknet.id",
    note: "Short-name service on Blocknet.",
  },
  {
    category: "developers",
    name: "Core daemon",
    href: "https://github.com/blocknetprivacy/core",
    note: "Consensus, miner, and daemon source. The emission curve on this hub is ported from miner.go.",
  },
  {
    category: "developers",
    name: "CLI / supervisor",
    href: "https://github.com/blocknetprivacy/blocknet/releases/latest",
    note: "Command-line node and supervisor releases.",
  },
  {
    category: "developers",
    name: "Daemon API docs",
    href: "https://blocknetcrypto.com/api",
    note: "HTTP API for a local Blocknet daemon.",
  },
  {
    category: "developers",
    name: "awesome-blocknet",
    href: "https://github.com/blocknetprivacy/awesome-blocknet",
    note: "Curated list of Blocknet projects.",
  },
  {
    category: "developers",
    name: "bntop",
    href: "https://github.com/blocknetprivacy/bntop",
    note: "Top-style monitor for the Blocknet daemon.",
  },
  {
    category: "community",
    name: "blocknetcrypto.com",
    href: "https://blocknetcrypto.com/",
    note: "Project site, including the Faraday notes.",
  },
  {
    category: "community",
    name: "SafeTrade BNT/USDT",
    href: "https://safetrade.com/crypto/bnt",
    note: "The BNT/USDT market this hub reads. Blocknet Privacy, not Bancor.",
  },
  {
    category: "community",
    name: "X",
    href: "https://x.com/blocknetprivacy",
    note: "@blocknetprivacy",
  },
  {
    category: "community",
    name: "Uproar",
    href: "https://uproar.chat/invite/blocknet",
    note: "Blocknet chat invite.",
  },
];

export function categoryLabel(category: DirectoryCategory): string {
  switch (category) {
    case "wallets":
      return "Wallets";
    case "mining":
      return "Mining & pools";
    case "explorers":
      return "Explorers & data";
    case "payments":
      return "Payments & identity";
    case "developers":
      return "Developers";
    case "community":
      return "Community & trading";
    default: {
      const never: never = category;
      return never;
    }
  }
}

export const DIRECTORY_CATEGORIES: readonly DirectoryCategory[] = [
  "wallets",
  "mining",
  "explorers",
  "payments",
  "developers",
  "community",
];
