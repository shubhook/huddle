/** Two-letter initials: "maya" -> "MA", "ravi kumar" -> "RK". */
export function initials(name: string): string {
  const parts = name.replace(/[_.-]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/** A stable avatar colour (tone-2..tone-4) for a name. tone-1 is kept for "you". */
export function toneFor(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return (Math.abs(hash) % 3) + 2;
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const DAY_MS = 86_400_000;

function daysAgo(iso: string): number {
  return Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY_MS);
}

export function sameDay(a: string, b: string): boolean {
  return startOfDay(new Date(a)) === startOfDay(new Date(b));
}

/** Separator label in the feed: "Today", "Yesterday", "Monday, Oct 3". */
export function dayLabel(iso: string): string {
  const days = daysAgo(iso);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** "Ends in 45 min", "Ends in 3 h", "Ends in 2 days". For a workspace with an expiry. */
export function endsIn(iso: string, now = Date.now()): string {
  const left = new Date(iso).getTime() - now;
  if (left <= MINUTE_MS) return "Ending now";
  if (left < HOUR_MS) return `Ends in ${Math.ceil(left / MINUTE_MS)} min`;
  if (left < DAY_MS) return `Ends in ${Math.round(left / HOUR_MS)} h`;
  const days = Math.round(left / DAY_MS);
  return `Ends in ${days} ${days === 1 ? "day" : "days"}`;
}
