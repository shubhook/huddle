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
        title="Invite your team"
        lede={
          <>
            Share this link so people can join <b>{created.name}</b>.
          </>
        }
      >
        <CopyRow className="invite-box" url={inviteUrl} pending="Creating link…" />
        {inviteError ? (
          <FormError message={inviteError} />
        ) : (
          <p className="note">
            Anyone with the link can join every channel, with an account or as a guest. The link
            works for 7 days at most. {lifetimeNote(created.expiresIn)}
          </p>
        )}
        <PressButton type="button" className="btn btn--primary" onClick={() => onDone(created.id)}>
          Enter workspace
        </PressButton>
        <p className="fine">
          <button type="button" onClick={() => onDone(created.id)}>
            I’ll do this later
          </button>
        </p>
      </AccountLayout>
    );
  }

  return (
    <AccountLayout
      title="Name your workspace"
      lede="Something short, and how long it should last. You can invite people after this."
    >
      <form onSubmit={handleCreate}>
        <label className="f">
          Workspace name
          <input
            type="text"
            name="workspace"
            placeholder="Studio"
            autoComplete="off"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <label className="f">
          Ends after
          <select
            name="expiresIn"
            value={expiresIn}
            onChange={(event) => setExpiresIn(event.target.value as WorkspaceLifetime)}
          >
            {WORKSPACE_LIFETIMES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <small>When it ends, the workspace and every message in it are deleted for good.</small>
        </label>
        <FormError message={error} />
        <PressButton className="btn btn--primary" type="submit" disabled={busy || !name.trim()}>
          {busy ? "Creating…" : "Create workspace"}
        </PressButton>
      </form>
    </AccountLayout>
  );
}
