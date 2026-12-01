// Temporary panel for trying the landing ideas one by one or together.
// Remove it, and the ?try= parameter, once a combination is chosen.

export const IDEAS = [
  { id: "chat", label: "1. Messages that dissolve" },
  { id: "board", label: "2. Departures board" },
  { id: "countdown", label: "3. Scroll countdown" },
  { id: "name", label: "4. Name your room" },
  { id: "ticket", label: "5. Invite ticket" },
  { id: "cards", label: "6. Occasion postcards" },
] as const;

export type IdeaId = (typeof IDEAS)[number]["id"];

export const RECOMMENDED: IdeaId[] = ["name", "chat", "countdown"];

export function readIdeas(): Set<IdeaId> {
  const raw = new URLSearchParams(window.location.search).get("try");
  if (raw === null) return new Set(RECOMMENDED);
  const ids = IDEAS.map((idea) => idea.id) as string[];
  return new Set(raw.split(",").filter((id): id is IdeaId => ids.includes(id)));
}

export function writeIdeas(ideas: Set<IdeaId>): void {
  const url = new URL(window.location.href);
  url.searchParams.set("try", [...ideas].join(","));
  window.history.replaceState(window.history.state, "", url);
}

interface TrySwitcherProps {
  ideas: Set<IdeaId>;
  onChange: (ideas: Set<IdeaId>) => void;
}

export function TrySwitcher({ ideas, onChange }: TrySwitcherProps) {
  const set = (next: Set<IdeaId>) => {
    writeIdeas(next);
    onChange(next);
  };

  return (
    <aside className="try" aria-label="Try landing ideas">
      <b>Try ideas</b>
      {IDEAS.map((idea) => (
        <label key={idea.id}>
          <input
            type="checkbox"
            checked={ideas.has(idea.id)}
            onChange={(e) => {
              const next = new Set(ideas);
              if (e.target.checked) next.add(idea.id);
              else next.delete(idea.id);
              set(next);
            }}
          />
          {idea.label}
        </label>
      ))}
      <div className="try__row">
        <button type="button" onClick={() => set(new Set(RECOMMENDED))}>
          Suggested
        </button>
        <button type="button" onClick={() => set(new Set(IDEAS.map((idea) => idea.id)))}>
          All
        </button>
        <button type="button" onClick={() => set(new Set())}>
          None
        </button>
      </div>
    </aside>
  );
}
