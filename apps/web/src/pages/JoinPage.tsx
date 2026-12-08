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
  recoverGuest,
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
  if (!token) return <PasteInvite recover={props.currentUser ? undefined : props.onGuestJoined} />;
  return <JoinInvite {...props} token={token} />;
}

/** No token in the URL: ask for the link, then open it. */
function PasteInvite({ recover }: { recover?: JoinPageProps["onGuestJoined"] }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function handleRecovery(event: FormEvent) {
    event.preventDefault();
    if (!recover) return;
    setBusy(true);
    setError(undefined);
    try {
      const guest = await recoverGuest(code.trim());
      await recover(guest.workspaceId);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not restore access. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const [invite, setInvite] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const token = tokenFromInviteInput(invite);
    if (token) window.location.hash = `/join/${encodeURIComponent(token)}`;
  }

  return (
    <AccountLayout roomIcon="link" title="Join a huddle" lede="Open the link or invite code someone shared with you.">
      <form onSubmit={handleSubmit}>
        <label className="f">
          Invite link
          <input
            type="text"
            name="invite"
            placeholder="Paste a link or invite code"
            autoCapitalize="none"
            spellCheck={false}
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
      {recover && (
        <form onSubmit={handleRecovery}>
          <label className="f">
            Guest recovery code
            <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} required />
          </label>
          <FormError message={error} />
          <PressButton type="submit" className="btn btn--primary" disabled={busy || !code.trim()}>Return as guest</PressButton>
        </form>
      )}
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
  const [joined, setJoined] = useState<Awaited<ReturnType<typeof joinAsGuest>>>();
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
    // The same controls as the screen it turns into, disabled, so the card is
    // already its final size when the invite arrives.
    return (
      <AccountLayout roomIcon="join" title="Opening invite…" lede={<span role="status">Checking the invite link.</span>}>
        {currentUser ? (
          <PressButton type="button" className="btn btn--primary" disabled>
            Join
          </PressButton>
        ) : (
          <>
            <form aria-hidden>
              <label className="f">
                Display name
                <input type="text" placeholder="Sam" disabled tabIndex={-1} />
                <small>Everyone in the huddle will see this name.</small>
              </label>
              <PressButton className="btn btn--primary" type="button" disabled tabIndex={-1}>
                Join as a guest
              </PressButton>
            </form>
            <p className="room-entry__note">You’ll get a private recovery code when you join.</p>
            <p className="fine">
              <a href="#/join">Return with a guest recovery code</a>
            </p>
            <p className="fine">
              <button type="button" onClick={onSignIn}>
                Join with your account
              </button>
            </p>
          </>
        )}
      </AccountLayout>
    );
  }

  if (load.kind === "failed") {
    return (
      <AccountLayout roomIcon="wifiOff" title="Could not open this invite" lede="Check your connection and try again.">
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

  if (joined) {
    return (
      <AccountLayout roomIcon="join" title="Save your guest recovery code" lede="Keep this code private. Anyone with it can return as you while this huddle is open.">
        <label className="f">
          Recovery code
          <input readOnly value={joined.recoveryCode} onFocus={(e) => e.target.select()} />
          <small>Use it on the sign-in page after signing out or switching devices.</small>
        </label>
        <FormError message={error} />
        <PressButton type="button" className="btn btn--primary" disabled={busy}
          onClick={() => attempt(() => onGuestJoined(joined.workspaceId), "Could not open the workspace.")}>
          Open {workspaceName}
        </PressButton>
      </AccountLayout>
    );
  }

  if (currentUser && memberOf.includes(workspaceId)) {
    return (
      <AccountLayout roomIcon="check" title={workspaceName} lede="You’re already in this huddle.">
        <PressButton type="button" className="btn btn--primary" onClick={() => onOpenWorkspace(workspaceId)}>
          Open huddle
        </PressButton>
      </AccountLayout>
    );
  }

  if (currentUser?.isGuest) {
    return (
      <AccountLayout
        roomIcon="join"
        title={`Join ${workspaceName}`}
        lede="You’re a guest in another huddle. Save your recovery code from Profile before leaving if you want to return."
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
      <AccountLayout roomIcon="join" title={`Join ${workspaceName}`} lede="You'll join every channel in it.">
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
        setJoined(await joinAsGuest(token, cleaned));
      } catch (err) {
        const code = apiErrorCode(err);
        if (code === "name_taken") throw new Error("Someone in this huddle already uses that name. Try another.");
        if (code === "signed_in") throw new Error("This browser is already signed in. Reload the page.");
        throw err;
      }
    }, "Could not join. Try again.");
  }

  return (
    <AccountLayout roomIcon="join" title={workspaceName} lede="Choose a display name to join as a guest.">
      <form onSubmit={handleGuestJoin}>
        <label className="f">
          Display name
          <input
            type="text"
            name="displayName"
            placeholder="Sam"
            autoComplete="nickname"
            aria-describedby="guest-name-hint"
            aria-invalid={tooLong}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <small id="guest-name-hint">
            {tooLong
              ? `Use ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`
              : "Everyone in the huddle will see this name."}
          </small>
        </label>
        <FormError message={error} />
        <PressButton className="btn btn--primary" type="submit" disabled={busy || !cleaned || tooLong}>
          {busy ? "Joining…" : "Join as a guest"}
        </PressButton>
      </form>
      <p className="room-entry__note">You’ll get a private recovery code when you join.</p>
      <p className="fine">
        <a href="#/join">Return with a guest recovery code</a>
      </p>
      <p className="fine">
        <button type="button" onClick={onSignIn}>
          Join with your account
        </button>
      </p>
    </AccountLayout>
  );
}
