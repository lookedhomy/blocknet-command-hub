const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{20,120}$/;
const SHORTNAME = /^@[A-Za-z0-9_]{1,32}$/;
const MEMO = /^[A-Za-z0-9._-]{1,64}$/;

export type Payout = {
  address: string;
  memo: string | null;
};

export function parsePayout(raw: string): Payout | null {
  const value = raw.trim();
  const split = value.split("?memo=");
  if (split.length > 2) return null;
  const address = split[0] ?? "";
  const memo = split[1];
  if (!ADDRESS.test(address) && !SHORTNAME.test(address)) return null;
  if (memo === undefined) return { address, memo: null };
  if (!MEMO.test(memo)) return null;
  return { address, memo };
}

export function minerCommands(payout: Payout, stratumPort: number | null): { linux: string; powershell: string; hiveos: string; poolUrl: string; portSource: "live" | "documented-default" } {
  const livePort = stratumPort !== null && Number.isInteger(stratumPort) && stratumPort > 0 && stratumPort < 65536;
  const portSource = livePort ? "live" : "documented-default";
  const port = livePort ? stratumPort : 3333;
  const poolUrl = `stratum+tcp://bntpool.com:${port}`;
  const memoFlag = payout.memo ? ` --payout-memo '${payout.memo}'` : "";
  const memoFlagPs = payout.memo ? ` --payout-memo "${payout.memo}"` : "";
  const hiveMemo = payout.memo ? `--payout-memo ${payout.memo}` : "";
  return {
    poolUrl,
    portSource,
    linux: `./seine --pool-url '${poolUrl}' --address '${payout.address}'${memoFlag}`,
    powershell: `.\\seine.exe --pool-url "${poolUrl}" --address "${payout.address}"${memoFlagPs}`,
    hiveos: [`Wallet and worker template: ${payout.address}.%WORKER_NAME%`, `Pool URL: ${poolUrl}`, `Pass: empty`, hiveMemo ? `Extra config arguments: ${hiveMemo}` : "Extra config arguments: empty"].join("\n"),
  };
}
