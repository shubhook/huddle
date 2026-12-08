import { useState, type FormEvent } from "react";

import { AccountLayout, FormError } from "@/components/account/AccountLayout";
import { CopyRow } from "@/components/ui/CopyRow";
import {
  createInvite,
  createWorkspace,
  getApiErrorMessage,
  WORKSPACE_LIFETIMES,
  type WorkspaceLifetime,
} from "@/lib/api";
import { clearPendingRoomName, readPendingRoomName } from "@/lib/pendingRoom";
import { PressButton } from "@/components/account/PressButton";

/** What the "Ends after" choice means once created, for the invite step. */
function lifetimeNote(expiresIn: WorkspaceLifetime): string {
  if (expiresIn === "never") return "It stays until you end it.";
  const label = WORKSPACE_LIFETIMES.find((option) => option.value === expiresIn)?.label ?? expiresIn;
  return `It ends for good after ${label}, with every message in it.`;
}

interface WorkspaceSetupPageProps {
  /** Called with the new workspace once the user is done with the invite step. */
  onDone: (workspaceId: string) => void;
}

/** Name a workspace, then share its invite link. */
export function WorkspaceSetupPage({ onDone }: WorkspaceSetupPageProps) {
  // A name typed on the landing page before sign-up, if there was one.
  const [name, setName] = useState(readPendingRoomName);
  // Huddles are temporary by default. Never is still one click away.
  const [expiresIn, setExpiresIn] = useState<WorkspaceLifetime>("24h");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [created, setCreated] = useState<{ id: string; name: string; expiresIn: WorkspaceLifetime } | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string>();

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(undefined);
    try {
      const { workspaceId } = await createWorkspace(trimmed, expiresIn);
      clearPendingRoomName();
      setCreated({ id: workspaceId, name: trimmed, expiresIn });
      createInvite(workspaceId)
        .then(({ token }) => setInviteUrl(`${window.location.origin}/#/join/${token}`))
        .catch((err) =>
          setInviteError(getApiErrorMessage(err, "Could not create an invite link.")),
        );
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not create the workspace."));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <AccountLayout
        roomIcon="link"
        title={created.name}
        lede="Your huddle is ready. Share the invite link to bring people in."
      >
        {inviteError ? (
          <FormError message={inviteError} />
        ) : (
          <>
            <CopyRow className="invite-box" url={inviteUrl} pending="Creating link…" />
            <p className="room-entry__note">Anyone with the link can join every channel. The link works for up to 7 days. {lifetimeNote(created.expiresIn)}</p>
          </>
        )}
        <PressButton type="button" className="btn btn--primary" onClick={() => onDone(created.id)}>
          Open huddle
        </PressButton>
      </AccountLayout>
    );
  }

  return (
    <AccountLayout
      roomIcon="plus"
      title="Start a huddle"
      lede="Give the conversation a name and choose when it ends."
    >
      <form onSubmit={handleCreate}>
        <label className="f">
          Huddle name
          <input
            type="text"
            name="workspace"
            placeholder="Studio"
            autoComplete="off"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
          />
        </label>
        <fieldset className="room-entry__lifetime" aria-describedby="lifetime-hint">
          <legend>Ends after</legend>
          <div className="room-entry__options">
            {WORKSPACE_LIFETIMES.map((option) => (
              <label key={option.value}>
                <input
                  type="radio"
                  name="expiresIn"
                  value={option.value}
                  checked={expiresIn === option.value}
                  onChange={() => setExpiresIn(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          <p id="lifetime-hint" className="room-entry__note">
            {expiresIn === "never"
              ? "This huddle stays open until you end it."
              : "When time runs out, the huddle and all its messages are deleted."}
          </p>
        </fieldset>
        <FormError message={error} />
        <PressButton className="btn btn--primary" type="submit" disabled={busy || !name.trim()}>
          {busy ? "Creating…" : "Create huddle"}
        </PressButton>
      </form>
    </AccountLayout>
  );
}
