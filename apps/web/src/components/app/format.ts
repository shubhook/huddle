/** Name suffixes that make poor initials: "Christopher Montgomery III" -> "CM", not "CI". */
const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "phd", "md"]);

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first user-perceived character, so an emoji or accented letter stays whole. */
function firstGrapheme(word: string): string {
  return graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? "";
}

/** Two-letter initials: "maya" -> "MA", "ravi kumar" -> "RK", "🦊 Fox" -> "🦊F". */
export function initials(name: string): string {
  const parts = name
    .replace(/[_.-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((part) => part && !SUFFIXES.has(part.toLowerCase().replace(/\.$/, "")));
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    const [first = "", second = ""] = Array.from(graphemes.segment(parts[0]!), (part) => part.segment);
    return (first + second).toUpperCase();
  }
  return (firstGrapheme(parts[0]!) + firstGrapheme(parts[parts.length - 1]!)).toUpperCase();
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
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    // A date from another year would otherwise read as this year's.
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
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

const counts = new Intl.NumberFormat("en-US");

/** "1,284" rather than "1284". */
export function formatCount(value: number): string {
  return counts.format(value);
}
