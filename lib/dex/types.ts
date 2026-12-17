export type UpstreamFee = {
  name: string;
  detail: string;
};

export type EvmCall = {
  to: string;
  data: string;
  value: string;
  chainId: number;
};

export type BtcPsbt = {
  to: string;
  data: string;
  value: string;
};

export type DexQuote = {
  rail: "jupiter" | "lifi";
  fromId: string;
  toId: string;
  inAmount: string;
  outAmount: string;
  inSymbol: string;
  outSymbol: string;
  inDecimals: number;
  outDecimals: number;
  priceImpact: string | null;
  routeLabels: string[];
  upstreamFees: UpstreamFee[];
  integratorBps: number;
  integratorRecipient: string | null;
  integratorLabel: string;
  executable: boolean;
  execution: "jupiter" | "evm" | "bitcoin" | "none";
  requestId: string | null;
  solanaTransaction: string | null;
  evmCall: EvmCall | null;
  btcPsbt: BtcPsbt | null;
  note: string | null;
};
