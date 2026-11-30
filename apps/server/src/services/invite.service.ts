import { z } from "zod";
import { prisma } from "../db";

/**
 * The one body for every link that no longer works: unknown token, revoked, expired, or a
 * workspace that ended or expired. Identical on purpose, so nobody holding an old link can
 * tell whether it ever pointed at anything.
 */
export const GONE_BODY = { status: "gone", message: "This huddle has ended or never existed." } as const;

/** Invites live at most this long, and never longer than their workspace. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const inviteToken = z.string().min(1).max(64);

/** When a new invite for this workspace should stop working. */
export function inviteExpiry(workspaceExpiresAt: Date | null, now = Date.now()): Date {
    const cap = now + INVITE_TTL_MS;
    if (workspaceExpiresAt === null) return new Date(cap);
    return new Date(Math.min(cap, workspaceExpiresAt.getTime()));
}

/** True when the workspace is past its expiry but the sweep has not ended it yet. */
export function isExpired(expiresAt: Date | null, now = Date.now()): boolean {
    return expiresAt !== null && expiresAt.getTime() <= now;
}

/**
 * The invite behind a token, with its workspace, or null when the link should show the
 * ended screen. A workspace past its expiry counts as gone even before the sweep runs.
 */
export async function findUsableInvite(rawToken: unknown) {
    const parsed = inviteToken.safeParse(rawToken);
    if (!parsed.success) return null;

    const invite = await prisma.workspaceInvites.findUnique({
        where: { token: parsed.data },
        include: { workspace: { select: { id: true, name: true, expiresAt: true } } },
    });

    if (!invite) return null;
    if (invite.expiresAt.getTime() <= Date.now()) return null;
    if (isExpired(invite.workspace.expiresAt)) return null;
    return invite;
}
