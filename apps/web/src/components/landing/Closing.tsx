interface ClosingProps {
  onGetStarted?: () => void;
}

export function Closing({ onGetStarted }: ClosingProps) {
  return (
    <section className="section closing">
      <div className="reveal">
        <h2>Create your first room</h2>
        <p>It&apos;s free, and it&apos;s gone when you&apos;re done.</p>
        <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted}>
          Create a room
        </button>
      </div>
    </section>
  );
}
