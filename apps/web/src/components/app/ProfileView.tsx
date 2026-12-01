import { useRef, useState } from "react";

import { Avatar } from "@/components/app/Avatar";
import { Icon } from "@/components/ui/Icon";
import type { Theme } from "@/components/app/useTheme";

import "./profile.css";

interface ProfileViewProps {
  username: string;
  /** Null for a guest, who has no account. */
  email: string | null;
  avatarUrl?: string;
  /** Resolves when saved, rejects with a message to show. Omit to hide photo controls. */
  onAvatarUpload?: (file: File) => Promise<void>;
  onAvatarRemove?: () => Promise<void>;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  workspaceName?: string;
  role?: string;
  channelCount?: number;
  onSignOut?: () => void;
}

/** "owner" -> "Owner". */
function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function ProfileView({
  username,
  email,
  avatarUrl,
  onAvatarUpload,
  onAvatarRemove,
  theme,
  onThemeChange,
  workspaceName,
  role,
  channelCount,
  onSignOut,
}: ProfileViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string>();

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setPhotoError(undefined);
    try {
      await action();
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Could not update your photo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="profile-page" aria-label="Profile">
      <div className="profile-page__content">
        <header className="profile-page__identity">
          <Avatar name={username} tone={1} src={avatarUrl} />
          <div>
            <h2>{username}</h2>
            <p>{email ?? "Guest in this workspace"}</p>
          </div>
        </header>

        {onAvatarUpload && (
          <section className="profile-page__section">
            <h3>Profile photo</h3>
            <div className="profile-page__actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                {busy ? "Saving…" : avatarUrl ? "Change photo" : "Upload photo"}
              </button>
              {avatarUrl && onAvatarRemove && (
                <button type="button" disabled={busy} onClick={() => run(onAvatarRemove)}>
                  Remove photo
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void run(() => onAvatarUpload(file));
                }}
              />
            </div>
            {photoError && <p className="profile-page__error" role="alert">{photoError}</p>}
          </section>
        )}

        <section className="profile-page__section">
          <h3 id="profile-theme">Appearance</h3>
          <div className="profile-page__themes" role="group" aria-labelledby="profile-theme">
            {(["dark", "light"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={theme === option}
                onClick={() => onThemeChange(option)}
              >
                <span className="profile-page__swatch" data-tone={option} aria-hidden="true" />
                {option === "dark" ? "Dark" : "Light"}
                {theme === option && <Icon name="check" />}
              </button>
            ))}
          </div>
        </section>

        {workspaceName && (
          <section className="profile-page__section">
            <h3>{workspaceName}</h3>
            <dl className="profile-page__facts">
              {role && <div><dt>Role</dt><dd>{roleLabel(role)}</dd></div>}
              {channelCount !== undefined && <div><dt>Channels</dt><dd>{channelCount}</dd></div>}
            </dl>
          </section>
        )}

        {(onSignOut || email === null) && (
          <footer className="profile-page__session">
            {email === null && <p>Signing out ends your guest access for good.</p>}
            {onSignOut && <button type="button" onClick={onSignOut}>Sign out</button>}
          </footer>
        )}
      </div>
    </section>
  );
}
