import { PUBLIC_READ_LIMIT, RATE_WINDOW_MS, routeBucket, slidingWindow } from "@/lib/server/rate-limit";
import { NextResponse } from "next/server";

export function gate(request: Request, route: string, limit = PUBLIC_READ_LIMIT): NextResponse | null {
  const result = slidingWindow(routeBucket(request.headers, route), limit, RATE_WINDOW_MS);
  if (result.allowed) return null;
  return NextResponse.json(
    { ok: false, error: "too many requests" },
    { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(result.retryAfterSec) } },
  );
}
