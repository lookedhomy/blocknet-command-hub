import type { FeedStatus, Via } from "@/lib/types";

export function feedLabel(status: FeedStatus): string {
  switch (status) {
    case "live":
      return "Live";
    case "stale":
      return "Stale";
    case "unavailable":
      return "No feed";
    default: {
      const never: never = status;
      return never;
    }
  }
}

export function FeedMark({ status, via }: { status: FeedStatus; via: Via | null }) {
  return (
    <span className={`mark mark-${status}`}>
      <span className="dot" aria-hidden="true" />
      {feedLabel(status)}
      {via === "relay" ? <span className="via">relay</span> : null}
    </span>
  );
}
