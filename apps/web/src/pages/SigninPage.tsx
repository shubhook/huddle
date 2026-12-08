import { useState, type FormEvent } from "react";

import { AccountLayout, FormError, GithubButton } from "@/components/account/AccountLayout";
import { PressButton } from "@/components/account/PressButton";

interface SigninPageProps {
  onSubmit: (values: { email: string; password: string }) => Promise<void>;
  onSignUp: () => void;
  error?: string;
}

export function SigninPage({ onSubmit, onSignUp, error }: SigninPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await onSubmit({ email, password });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountLayout title="Sign in" lede="Use your email or GitHub.">
      <GithubButton />
      <form onSubmit={handleSubmit}>
        <label className="f">
          Email
          <input
            type="email"
            name="email"
            placeholder="you@example.com"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label className="f">
          Password
          <input
            type="password"
            name="password"
            placeholder="••••••••"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <PressButton className="btn btn--primary" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </PressButton>
        {/* Below the button, so an error does not push it down as it arrives. */}
        <FormError message={error} />
      </form>
      <p className="fine">
        <a href="#/join">Return with a guest recovery code</a>
      </p>
      <p className="fine">
        New here?{" "}
        <button type="button" onClick={onSignUp}>
          Create an account
        </button>
      </p>
    </AccountLayout>
  );
}
