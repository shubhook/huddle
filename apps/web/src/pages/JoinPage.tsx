import { useEffect, useState, type FormEvent } from "react";
import { cleanDisplayName, MAX_DISPLAY_NAME_LENGTH } from "@huddle/protocol";
import axios from "axios";

import { AccountLayout, FormError } from "@/components/account/AccountLayout";
import {
  apiErrorCode,
  type CurrentUser,
  getApiErrorMessage,
  getInvitePreview,
  type InvitePreview,
  isGone,
  joinAsGuest,
} from "@/lib/api";
import { inviteCodeFromHash } from "@/lib/hashRoute";
import { HuddleEndedPage } from "@/pages/HuddleEndedPage";
import { PressButton } from "@/components/account/PressButton";

interface JoinPageProps {
  currentUser: CurrentUser | null;
  /** Workspaces the user is already in, so a member reopening a link goes straight in. */
  memberOf: string[];
  /** Join with the signed-in account. Rejects with the server's error. */
  onJoin: (inviteToken: string) => Promise<void>;
  /** A guest was created and its cookie set. */
  onGuestJoined: (workspaceId: string) => Promise<void>;
  onOpenWorkspace: (workspaceId: string) => void;
  onSignIn: () => void;
  onSignOut: () => Promise<void>;
  onLeaveEnded: () => void;
}

/** Accepts a bare token, a #/join/<token> link, or a /join/<token> URL. */
function tokenFromInviteInput(value: string): string {
  const trimmed = value.trim();
  const fromHash = inviteCodeFromHash(
    trimmed.includes("#") ? trimmed.slice(trimmed.indexOf("#")) : "",
  );
  if (fromHash) return fromHash;
  const joinIdx = trimmed.lastIndexOf("/join/");
  if (joinIdx >= 0) {
    return decodeURIComponent(trimmed.slice(joinIdx + "/join/".length));
  }
  return trimmed;
}

type Load = { kind: "loading" } | { kind: "failed" } | InvitePreview;

export function JoinPage(props: JoinPageProps) {
  const token = inviteCodeFromHash();
  if (!token) return <PasteInvite />;
  return <JoinInvite {...props} token={token} />;
}

/** No token in the URL: ask for the link, then open it. */
function PasteInvite() {
  const [invite, setInvite] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const token = tokenFromInviteInput(invite);
    if (token) window.location.hash = `/join/${encodeURIComponent(token)}`;
  }

  return (
    <AccountLayout title="Join a huddle" lede="Paste the invite link someone sent you.">
      <form onSubmit={handleSubmit}>
        <label className="f">
          Invite link
          <input
            type="text"
            name="invite"
            placeholder="huddle.app/#/join/…"
            autoComplete="off"
            value={invite}
            onChange={(event) => setInvite(event.target.value)}
            required
          />
        </label>
        <PressButton className="btn btn--primary" type="submit" disabled={!invite.trim()}>
          Open invite
        </PressButton>
      </form>
    </AccountLayout>
  );
}

function JoinInvite({
  token,
  currentUser,
  memberOf,
  onJoin,
  onGuestJoined,
  onOpenWorkspace,
  onSignIn,
  onSignOut,
  onLeaveEnded,
}: JoinPageProps & { token: string }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [name, setName] = useState("");

  useEffect(() => {
    let cancelled = false;
    getInvitePreview(token)
      .then((preview) => !cancelled && setLoad(preview))
      .catch(() => !cancelled && setLoad({ kind: "failed" }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const hasAccount = Boolean(currentUser && !currentUser.isGuest);

  if (gone || load.kind === "gone") {
    return <HuddleEndedPage hasAccount={hasAccount} onContinue={onLeaveEnded} />;
  }

  if (load.kind === "loading") {
    return (
      <AccountLayout title="Opening invite…" lede="One moment.">
        {null}
      </AccountLayout>
    );
  }

  if (load.kind === "failed") {
    return (
      <AccountLayout title="Could not open this invite" lede="Check your connection and try again.">
        <PressButton type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          Try again
        </PressButton>
      </AccountLayout>
    );
  }

  const { workspaceId, workspaceName } = load;

  // Wraps a join so a link that died meanwhile shows the ended screen, and anything else shows its message.
  async function attempt(run: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(undefined);
    try {
      await run();
    } catch (err) {
      if (isGone(err)) setGone(true);
      else if (axios.isAxiosError(err)) setError(getApiErrorMessage(err, fallback));
      else setError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  if (currentUser && memberOf.includes(workspaceId)) {
    return (
      <AccountLayout title={`You're already in ${workspaceName}`} lede="Pick up where you left off.">
        <PressButton type="button" className="btn btn--primary" onClick={() => onOpenWorkspace(workspaceId)}>
          Open {workspaceName}
        </PressButton>
      </AccountLayout>
    );
  }

  if (currentUser?.isGuest) {
    return (
      <AccountLayout
        title={`Join ${workspaceName}`}
        lede="You are a guest in another huddle. A guest belongs to one huddle, so you have to leave that one first. You cannot get back into it afterwards."
      >
        <FormError message={error} />
        <PressButton
          type="button"
          className="btn btn--primary"
          disabled={busy}
          onClick={() => attempt(onSignOut, "Could not sign out.")}
        >
          Leave and join this one
        </PressButton>
      </AccountLayout>
    );
  }

  if (currentUser) {
    return (
      <AccountLayout title={`Join ${workspaceName}`} lede="You'll join every channel in it.">
        <FormError message={error} />
        <PressButton
          type="button"
          className="btn btn--primary"
          disabled={busy}
          onClick={() => attempt(() => onJoin(token), "That invite did not work.")}
        >
          {busy ? "Joining…" : `Join as ${currentUser.username}`}
        </PressButton>
      </AccountLayout>
    );
  }

  const cleaned = cleanDisplayName(name);
  const tooLong = [...cleaned].length > MAX_DISPLAY_NAME_LENGTH;

  async function handleGuestJoin(event: FormEvent) {
    event.preventDefault();
    if (!cleaned || tooLong) return;
    await attempt(async () => {
      try {
        const joined = await joinAsGuest(token, cleaned);
        await onGuestJoined(joined.workspaceId);
      } catch (err) {
        const code = apiErrorCode(err);
        if (code === "name_taken") throw new Error("Someone in this huddle already uses that name. Try another.");
        if (code === "signed_in") throw new Error("This browser is already signed in. Reload the page.");
        throw err;
      }
    }, "Could not join. Try again.");
  }

  return (
    <AccountLayout title={`Join ${workspaceName}`} lede="Pick a name. No account needed.">
      <form onSubmit={handleGuestJoin}>
        <label className="f">
          Your name
          <input
            type="text"
            name="displayName"
            placeholder="Sam"
            autoComplete="nickname"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <small>
            {tooLong
              ? `Use ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`
              : "Shown to everyone here. As a guest you can't come back after signing out or after 7 days."}
          </small>
        </label>
        <FormError message={error} />
        <PressButton className="btn btn--primary" type="submit" disabled={busy || !cleaned || tooLong}>
          {busy ? "Joining…" : "Join as a guest"}
        </PressButton>
      </form>
      <p className="fine">
        Have an account?{" "}
        <button type="button" onClick={onSignIn}>
          Sign in to join with it
        </button>
      </p>
    </AccountLayout>
  );
}
