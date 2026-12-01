interface ClosingProps {
  onGetStarted?: () => void;
}

export function Closing({ onGetStarted }: ClosingProps) {
  return (
    <section className="section closing">
      <div className="reveal">
        <h2>Start a chat in a minute</h2>
        <p>Free, and it ends when you say so.</p>
        <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted}>
          Get started
        </button>
      </div>
    </section>
  );
}
