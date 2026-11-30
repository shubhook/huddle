import { prisma } from "../db";
import { publishEvent } from "../socket/bus";

/** Why a workspace ended. Sent to clients, so they can word the ended screen. */
export type EndReason = "ended" | "expired";

export interface EndedWorkspace {
    workspaceId: string;
    reason: EndReason;
    /** Everyone who was a member, for the realtime event. */
    userIds: string[];
    channelIds: string[];
    /** Guests deleted with the workspace. Their sockets are closed. */
    guestUserIds: string[];
}

export interface EndedChannel {
    channelId: string;
    /** Everyone who was in the channel, for the realtime event. */
    userIds: string[];
}

/** A big workspace can take a while to cascade. Prisma's default of 5 s is too tight. */
const END_TIMEOUT_MS = 30_000;

/**
 * Permanently deletes a workspace and everything under it. There is no archive and no
 * soft delete: the cascades remove channels, messages, memberships, invites and direct
 * messages in the same statement.
 *
 * The row lock makes this safe to call twice at once, from a manual end and the sweep,
 * or from two processes. The second caller waits for the first, finds no row, and gets
 * null. Only the caller that deleted the row gets the details to broadcast.
 */
export async function endWorkspace(workspaceId: string, reason: EndReason): Promise<EndedWorkspace | null> {
    const ended = await deleteWorkspace(workspaceId, reason);

    // After the commit, so no client is told before the rows are really gone.
    if (ended) {
        await publishEvent({ kind: "workspace_ended", ...ended });
    }
    return ended;
}

async function deleteWorkspace(workspaceId: string, reason: EndReason): Promise<EndedWorkspace | null> {
    return prisma.$transaction(
        async (tx) => {
            const locked = await tx.$queryRaw<{ id: string }[]>`
                SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
            if (locked.length === 0) return null;

            const members = await tx.workspaceMember.findMany({ where: { workspaceId }, select: { userId: true } });
            const channels = await tx.channel.findMany({ where: { workspaceId }, select: { id: true } });
            const guests = await tx.user.findMany({
                where: { guestWorkspaceId: workspaceId, isGuest: true },
                select: { id: true },
            });
            const guestUserIds = guests.map((guest) => guest.id);

            // Cascades to channels, messages, memberships, invites and DMs. Guests' rows
            // point back here with SET NULL, so they survive this statement.
            await tx.workspace.delete({ where: { id: workspaceId } });

            // Then the guests, with their sessions and pictures (both cascade from User).
            // Their messages and memberships went with the workspace, so nothing blocks this.
            // If something did, the whole end rolls back and nothing is deleted.
            if (guestUserIds.length > 0) {
                await tx.user.deleteMany({ where: { id: { in: guestUserIds }, isGuest: true } });
            }

            return {
                workspaceId,
                reason,
                userIds: members.map((member) => member.userId),
                channelIds: channels.map((channel) => channel.id),
                guestUserIds,
            };
        },
        { timeout: END_TIMEOUT_MS },
    );
}

/**
 * Permanently deletes one channel with its messages and memberships (by cascade).
 * Returns null when the channel was already gone, so a racing second call does nothing.
 */
export async function endChannel(channelId: string): Promise<EndedChannel | null> {
    return prisma.$transaction(
        async (tx) => {
            const locked = await tx.$queryRaw<{ id: string }[]>`
                SELECT id FROM "Channel" WHERE id = ${channelId} FOR UPDATE`;
            if (locked.length === 0) return null;

            const members = await tx.channelMember.findMany({ where: { channelId }, select: { userId: true } });
            await tx.channel.delete({ where: { id: channelId } });

            return { channelId, userIds: members.map((member) => member.userId) };
        },
        { timeout: END_TIMEOUT_MS },
    );
}
