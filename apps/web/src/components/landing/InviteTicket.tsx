import { useEffect, useRef, useState } from "react";

// Idea 5. The invite as a paper ticket. Type a name, press Join, and the
// ticket gets stamped.

export function InviteTicket() {
  const [name, setName] = useState("");
  const [stamped, setStamped] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <section className="section ticket-sec">
      <div className="ticket-sec__copy reveal">
        <h2>Friends join with a name</h2>
        <p>No account and no app. Send the link, they type a name, they're in.</p>
      </div>
      <div className="ticket reveal">
        <div className="ticket__stub">
          <span className="ticket__label">Invite</span>
          <b>Maya's surprise party</b>
          <span>Friday, 8pm</span>
          <span className="ticket__ends">Room ends Saturday, 10am</span>
        </div>
        <form
          className="ticket__body"
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = name.trim();
            if (!trimmed) return;
            setStamped(trimmed);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => {
              setStamped(null);
              setName("");
            }, 3200);
          }}
        >
          <label htmlFor="ticket-name">Your name</label>
          <div className="ticket__row">
            <input
              id="ticket-name"
              value={name}
              maxLength={20}
              placeholder="Sam"
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="l-btn ticket__join">
              Join
            </button>
          </div>
          {stamped && (
            <span className="stamp" role="status">
              {stamped} is in
            </span>
          )}
        </form>
      </div>
    </section>
  );
}
