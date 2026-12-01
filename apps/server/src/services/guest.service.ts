import { createHash, randomBytes } from "node:crypto";
import { displayNameKey } from "@huddle/protocol";
import { prisma } from "../db";
import { findUsableInvite, isExpired } from "./invite.service";
import { startSession } from "./session.service";

function hashCode(code: string) {
    return createHash("sha256").update(code).digest("hex");
}

export async function replaceGuestCode(userId: string) {
    const code = randomBytes(24).toString("base64url");
    const result = await prisma.user.updateMany({
        where: { id: userId, isGuest: true, guestWorkspaceId: { not: null } },
        data: { guestRecoveryHash: hashCode(code) },
    });
    return result.count ? code : null;
}

export async function recoverGuest(code: string, userAgent?: string) {
    return prisma.$transaction(async (tx) => {
        const [guest] = await tx.$queryRaw<{ id: string; workspaceId: string; expiresAt: Date | null }[]>`
            SELECT u.id, w.id AS "workspaceId", w."expiresAt"
            FROM "User" u JOIN "Workspace" w ON w.id = u."guestWorkspaceId"
            JOIN "WorkspaceMember" m ON m."userId" = u.id AND m."workspaceId" = w.id
            WHERE u."isGuest" AND u."guestRecoveryHash" = ${hashCode(code)} FOR SHARE`;
        if (!guest || isExpired(guest.expiresAt)) return null;
        const token = await startSession(guest.id, userAgent, { client: tx, workspaceExpiry: guest.expiresAt });
        return { workspaceId: guest.workspaceId, token };
    });
}

export type GuestJoinError = "gone" | "name_taken";

export class GuestJoinFailure extends Error {
    constructor(public readonly code: GuestJoinError) {
        super(code === "gone" ? "This huddle has ended or never existed." : "Someone in this huddle already uses that name.");
        this.name = "GuestJoinFailure";
    }
}

/** Never shown. Guests are known by displayName; this only fills the unique username column. */
function guestUsername(): string {
    return `guest_${randomBytes(8).toString("hex")}`;
}

/**
 * Creates a guest for the workspace behind the invite: a user with no email or password,
 * a member of the workspace and all its channels.
 *
 * The name must be free among the workspace's guests (enforced by a unique index) and
 * among its registered members' usernames (checked here, inside the same transaction).
 */
export async function joinAsGuest(token: unknown, displayName: string, userAgent?: string) {
    const invite = await findUsableInvite(token);
    if (!invite) throw new GuestJoinFailure("gone");

    const workspaceId = invite.workspaceId;
    const nameKey = displayNameKey(displayName);

    try {
        return await prisma.$transaction(async (tx) => {
            // FOR SHARE waits for an end that holds FOR UPDATE, then finds the row gone.
            const rows = await tx.$queryRaw<{ expiresAt: Date | null }[]>`
                SELECT "expiresAt" FROM "Workspace" WHERE id = ${workspaceId} FOR SHARE`;
            const workspace = rows[0];
            if (!workspace || isExpired(workspace.expiresAt)) throw new GuestJoinFailure("gone");

            const clash = await tx.workspaceMember.findFirst({
                where: { workspaceId, user: { username: { equals: displayName, mode: "insensitive" } } },
                select: { id: true },
            });
            if (clash) throw new GuestJoinFailure("name_taken");

            const recoveryCode = randomBytes(24).toString("base64url");
            const user = await tx.user.create({
                data: {
                    username: guestUsername(),
                    isGuest: true,
                    guestWorkspaceId: workspaceId,
                    displayName,
                    guestNameKey: nameKey,
                    guestRecoveryHash: hashCode(recoveryCode),
                },
            });

            await tx.workspaceMember.create({ data: { userId: user.id, workspaceId, role: "member" } });

            const channels = await tx.channel.findMany({ where: { workspaceId }, select: { id: true } });
            await tx.channelMember.createMany({
                data: channels.map((channel) => ({ userId: user.id, channelId: channel.id })),
            });

            const sessionToken = await startSession(user.id, userAgent, { client: tx, workspaceExpiry: workspace.expiresAt });
            return { workspaceId, recoveryCode, sessionToken };
        });
    } catch (e) {
        // Two guests picking the same name at once: the unique index lets one through.
        if ((e as { code?: string }).code === "P2002") throw new GuestJoinFailure("name_taken");
        // The workspace was deleted under us.
        if ((e as { code?: string }).code === "P2003") throw new GuestJoinFailure("gone");
        throw e;
    }
}

/** Guests left without a workspace (the SET NULL fallback). The sweep calls this. */
export async function deleteOrphanGuests(): Promise<number> {
    const { count } = await prisma.user.deleteMany({ where: { isGuest: true, guestWorkspaceId: null } });
    return count;
}
