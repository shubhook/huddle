/** The name other people see: a guest's display name, or a registered user's username. */
export function publicName(user: { username: string; displayName: string | null }): string {
    return user.displayName ?? user.username;
}

/** Select this wherever a name is shown, so publicName() has what it needs. */
export const nameFields = { username: true, displayName: true } as const;
