/**
 * A button label that switches between states (Copy / Copied, Create / Creating…)
 * without changing the button's width. Every label sits in the same grid cell and
 * the widest one sets the size; only the current one is visible.
 */
export function StableLabel({ current, labels }: { current: string; labels: string[] }) {
  return (
    <span style={{ display: "inline-grid" }}>
      {[current, ...labels.filter((label) => label !== current)].map((label, index) => (
        <span
          key={label}
          aria-hidden={index === 0 ? undefined : true}
          style={{ gridArea: "1 / 1", visibility: index === 0 ? undefined : "hidden" }}
        >
          {label}
        </span>
      ))}
    </span>
  );
}
