// A room name typed on the landing page, carried through sign-up so the
// create screen opens with it filled in. Storage can be blocked, so every
// access is wrapped and a failure just means an empty field.

const KEY = "huddle:pending-room";

export function savePendingRoomName(name: string): void {
  try {
    sessionStorage.setItem(KEY, name.slice(0, 80));
  } catch {
    // Storage disabled: the user types the name again after sign-up.
  }
}

export function readPendingRoomName(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/** Called once the room exists, so a later visit starts empty. */
export function clearPendingRoomName(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
}
