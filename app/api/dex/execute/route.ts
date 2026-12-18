import { EXECUTE_LIMIT, RATE_WINDOW_MS, clientAddress, slidingWindow } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_TX = 16_000;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export async function POST(request: Request): Promise<NextResponse> {
  const limit = slidingWindow(`execute:${clientAddress(request.headers)}`, EXECUTE_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "too many swap submissions" },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "the execution body was not JSON" }, { status: 400 });
  }
  const row = asRecord(body);
  const signedTransaction = typeof row?.signedTransaction === "string" ? row.signedTransaction : "";
  const requestId = typeof row?.requestId === "string" ? row.requestId : "";
  if (!/^[A-Za-z0-9+/=]+$/.test(signedTransaction) || signedTransaction.length < 32 || signedTransaction.length > MAX_TX) {
    return NextResponse.json({ ok: false, error: "the signed transaction was rejected" }, { status: 400 });
  }
  if (!/^[0-9a-fA-F-]{16,80}$/.test(requestId)) {
    return NextResponse.json({ ok: false, error: "the Jupiter request id was rejected" }, { status: 400 });
  }
  try {
    const response = await fetch("https://api.jup.ag/swap/v2/execute", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ signedTransaction, requestId }),
    });
    const payload = (await response.json()) as unknown;
    const result = asRecord(payload);
    const signature = typeof result?.signature === "string" ? result.signature : null;
    const status = typeof result?.status === "string" ? result.status : null;
    const error = typeof result?.error === "string" ? result.error.slice(0, 180) : null;
    if (!response.ok || status === "Failed") {
      return NextResponse.json({ ok: false, error: error ?? `Jupiter execute HTTP ${response.status}`, signature }, { status: 502 });
    }
    return NextResponse.json({ ok: true, signature, status });
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 180) : "execute failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
