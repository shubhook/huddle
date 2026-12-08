import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { CopyRow } from "@/components/ui/CopyRow";
import { StableLabel } from "@/components/ui/StableLabel";

import "./dialogs.css";

function Modal({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="app-dialog__body">{children}</div>
    </dialog>
  );
}

/** "Design Crits" -> "design-crits". The leading # is added on display. */
export function channelSlug(value: string): string {
  return value.trim().replace(/^#+/, "").toLowerCase().replace(/\s+/g, "-");
}

interface NewChannelDialogProps {
  workspaceName: string;
  /** Resolve false to keep the dialog open, e.g. when the name is taken. */
  onCreate: (name: string) => Promise<boolean> | boolean;
  onClose: () => void;
  error?: string;
}

export function NewChannelDialog({
  workspaceName,
  onCreate,
  onClose,
  error,
}: NewChannelDialogProps) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const slug = channelSlug(name);

  return (
    <Modal labelledBy="new-channel-title" onClose={onClose}>
      <h2 id="new-channel-title">New channel</h2>
      <p>Choose a unique channel name for {workspaceName}. Everyone in the workspace can join.</p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!slug || busy) return;
          setBusy(true);
          try {
            if ((await onCreate(slug)) !== false) onClose();
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="app-dialog__field">
          <span>Channel name</span>
          <input
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "new-channel-error" : undefined}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="design"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="done"
            maxLength={80}
            required
          />
          <small>{slug ? `Preview: #${slug}` : "Spaces become hyphens. We’ll add the #."}</small>
        </label>
        {error && <p id="new-channel-error" className="app-dialog__error" role="alert">{error}</p>}
        <div className="app-dialog__actions">
          <button type="button" className="app-dialog__button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="app-dialog__button app-dialog__button--primary" disabled={!slug || busy}>
            <StableLabel current={busy ? "Creating…" : "Create channel"} labels={["Creating…", "Create channel"]} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface InviteDialogProps {
  workspaceName: string;
  /** Null while the link is being created. */
  url: string | null;
  error?: string;
  onClose: () => void;
}

export function InviteDialog({ workspaceName, url, error, onClose }: InviteDialogProps) {
  return (
    <Modal labelledBy="invite-title" onClose={onClose}>
      <h2 id="invite-title">Invite to {workspaceName}</h2>
      <p>Anyone with this link can join the workspace and its channels.</p>
      {error ? (
        <p className="app-dialog__error" role="alert">{error}</p>
      ) : (
        <>
          <CopyRow className="app-dialog__link" url={url} pending="Creating link…" />
          <p className="app-dialog__hint">Valid for up to 7 days</p>
        </>
      )}
      <div className="app-dialog__actions">
        <button type="button" className="app-dialog__button app-dialog__button--primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

interface ConfirmEndDialogProps {
  /** Resolve false to keep the dialog open, e.g. when the server refused. */
  onConfirm: () => Promise<boolean> | boolean;
  onClose: () => void;
  error?: string;
}

/** The shared shape of both "end" confirmations. Ending deletes for good, so the copy says so. */
function ConfirmEndDialog({
  titleId,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
  error,
}: ConfirmEndDialogProps & { titleId: string; title: string; body: string; confirmLabel: string }) {
  const [busy, setBusy] = useState(false);

  return (
    <Modal labelledBy={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      <p>{body}</p>
      {error && <p className="app-dialog__error" role="alert">{error}</p>}
      <div className="app-dialog__actions">
        <button type="button" className="app-dialog__button" onClick={onClose} autoFocus>
          Cancel
        </button>
        <button
          type="button"
          className="app-dialog__button app-dialog__button--danger"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            try {
              if ((await onConfirm()) !== false) onClose();
            } finally {
              setBusy(false);
            }
          }}
        >
          <StableLabel current={busy ? "Ending…" : confirmLabel} labels={["Ending…", confirmLabel]} />
        </button>
      </div>
    </Modal>
  );
}

export function DeleteChannelDialog({ channelName, ...props }: ConfirmEndDialogProps & { channelName: string }) {
  return (
    <ConfirmEndDialog
      {...props}
      titleId="end-channel-title"
      title={`End #${channelName}?`}
      body="This permanently deletes the channel and every message in it, for everyone. It cannot be undone or recovered."
      confirmLabel="End channel"
    />
  );
}

export function EndWorkspaceDialog({ workspaceName, ...props }: ConfirmEndDialogProps & { workspaceName: string }) {
  return (
    <ConfirmEndDialog
      {...props}
      titleId="end-workspace-title"
      title={`End ${workspaceName}?`}
      body="This permanently deletes the workspace, every channel and every message for everyone, and signs out its guests. It cannot be undone or recovered, including by you."
      confirmLabel="End workspace"
    />
  );
}
