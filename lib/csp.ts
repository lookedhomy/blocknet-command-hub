const WALLET_CONNECT = "https://*.walletconnect.com https://*.walletconnect.org wss://*.walletconnect.com wss://*.walletconnect.org";
const REOWN = "https://*.reown.com wss://*.reown.com";
const APPKIT_RPCS = [
  "https://ethereum.reth.rs",
  "https://mainnet.base.org",
  "https://mainnet-preconf.base.org",
  "https://arb1.arbitrum.io",
  "https://polygon.drpc.org",
  "https://mainnet.optimism.io",
  "https://56.rpc.thirdweb.com",
  "https://api.mainnet-beta.solana.com",
].join(" ");

/** Per-request policy. Next reads the nonce from script-src and stamps its own scripts. */
export function contentSecurityPolicy(nonce: string, protocol: string): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.walletconnect.com https://*.walletconnect.org https://*.reown.com`,
    "font-src 'self'",
    `connect-src 'self' ${WALLET_CONNECT} ${REOWN} https://api.web3modal.org https://api.web3modal.com https://pulse.walletconnect.org ${APPKIT_RPCS}`,
    "frame-src https://*.walletconnect.com https://*.walletconnect.org https://*.reown.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ];
  if (protocol === "https:") directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function cspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
